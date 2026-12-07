'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Notice, SubmitButton, INPUT, LABEL } from '@/components/auth/AuthUI';

/* Gabarit : en-tête pleine largeur, puis le formulaire à gauche et l'aide à droite (dessous sur mobile). */
function ContactShell({ title, subtitle, aside = null, children }) {
  return (
    <section className="min-h-screen bg-white pt-28 pb-16 md:pt-36 md:pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <header className="max-w-2xl">
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Contact</p>
          <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-slate-900">{title}</h1>
          {subtitle && <p className="mt-4 text-[17px] text-slate-500 leading-relaxed">{subtitle}</p>}
        </header>
        <div className={`mt-10 md:mt-12 ${aside ? 'grid lg:grid-cols-[minmax(0,1fr)_300px] gap-12 lg:gap-16 items-start' : 'max-w-[560px]'}`}>
          <div className="min-w-0">{children}</div>
          {aside && <aside className="lg:sticky lg:top-32 lg:border-l lg:border-slate-100 lg:pl-10">{aside}</aside>}
        </div>
      </div>
    </section>
  );
}

/* Page Contact : même gabarit que Connexion / Inscription (formulaire + encadré à côté). */

const CATEGORIES = [
  { id: 'bug', label: 'Un bug', rgb: '225,29,72', icon: 'M12 12.75c1.148 0 2.278.08 3.383.237 1.037.146 1.866.966 1.866 2.013 0 3.728-2.35 6.75-5.25 6.75S6.75 18.728 6.75 15c0-1.046.83-1.867 1.866-2.013A24.204 24.204 0 0 1 12 12.75Zm0 0c2.883 0 5.647.508 8.207 1.44a23.91 23.91 0 0 1-1.152 6.06M12 12.75c-2.883 0-5.647.508-8.208 1.44.125 2.104.52 4.136 1.153 6.06M12 12.75a2.25 2.25 0 0 0 2.248-2.354M12 12.75a2.25 2.25 0 0 1-2.248-2.354M12 8.25c.995 0 1.971-.08 2.922-.236.403-.066.74-.358.795-.762a3.778 3.778 0 0 0-.399-2.25M12 8.25c-.995 0-1.97-.08-2.922-.236-.402-.066-.74-.358-.795-.762a3.734 3.734 0 0 1 .4-2.253M12 8.25a2.25 2.25 0 0 0-2.248 2.146M12 8.25a2.25 2.25 0 0 1 2.248 2.146M8.683 5a6.032 6.032 0 0 1-1.155-1.002c.07.63.27 1.222.57 1.749' },
  { id: 'suggestion', label: 'Une idée', rgb: '217,119,6', icon: 'M12 18v-5.25m0 0a6.01 6.01 0 0 0 1.5-.189m-1.5.189a6.01 6.01 0 0 1-1.5-.189m3.75 7.478a12.06 12.06 0 0 1-4.5 0m3.75 2.383a14.406 14.406 0 0 1-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 1 0-7.517 0c.85.493 1.509 1.333 1.509 2.316V18' },
  { id: 'question', label: 'Une question', rgb: '79,70,229', icon: 'M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z' },
  { id: 'autre', label: 'Autre chose', rgb: '13,148,136', icon: 'M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75' },
];

const PLACEHOLDERS = {
  bug: { subject: 'Ex. : un QCM ne se lance pas', message: 'Sur quelle page étais-tu, et qu’as-tu fait juste avant ? Décris ce que tu as vu à l’écran.' },
  suggestion: { subject: 'Ex. : des QCM sur une UE précise', message: 'Dis-nous ce qui te serait utile, et pourquoi.' },
  question: { subject: 'Ex. : comment importer un cours en PDF ?', message: 'Pose ta question, on te répond par e-mail.' },
  autre: { subject: 'De quoi s’agit-il ?', message: 'Ton message…' },
};

const LINKS = [
  { href: '/tarifs', t: 'Tarifs et plan gratuit', d: 'Ce qui est inclus, les prix, la résiliation.' },
  { href: '/facs', t: 'Ta faculté', d: 'Barème, épreuves et dates des partiels.' },
  { href: '/#faq', t: 'Questions fréquentes', d: '« Mes cours », PASS ou LAS, révisions.' },
];

const MAX_SUBJECT = 200;   // mêmes limites que /api/contact
const MAX_MESSAGE = 5000;
const DRAFT_KEY = 'ppl-contact-draft';
const SLUG = { bug: 'bug', idee: 'suggestion', suggestion: 'suggestion', question: 'question', autre: 'autre' };

/* Infos techniques jointes à un signalement de bug (si l'étudiant laisse la case cochée). */
function techInfo() {
  try {
    const ref = document.referrer && new URL(document.referrer);
    const from = ref && ref.origin === location.origin ? ref.pathname : 'inconnue';
    return `\n\n— Infos techniques —\nPage précédente : ${from}\nNavigateur : ${navigator.userAgent}\nÉcran : ${window.innerWidth}×${window.innerHeight}`;
  } catch { return ''; }
}

const Arrow = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
);

export default function ContactPage() {
  const { user } = useAuth();
  const [category, setCategory] = useState('question');
  const [withTech, setWithTech] = useState(true);
  const [guestEmail, setGuestEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const userEmail = user?.email || guestEmail;

  // Catégorie passée dans l'adresse (/contact?sujet=bug) et brouillon conservé entre deux visites
  useEffect(() => {
    try {
      const sujet = new URLSearchParams(window.location.search).get('sujet');
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (d) { if (d.subject) setSubject(d.subject); if (d.message) setMessage(d.message); if (d.category) setCategory(d.category); }
      if (SLUG[sujet]) setCategory(SLUG[sujet]);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      if (subject || message) localStorage.setItem(DRAFT_KEY, JSON.stringify({ subject, message, category }));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [subject, message, category]);
  const ph = PLACEHOLDERS[category];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    const cat = CATEGORIES.find((c) => c.id === category);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail, category: cat?.label || category, subject, message: (message + (category === 'bug' && withTech ? techInfo() : '')).slice(0, MAX_MESSAGE) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur serveur');
      setSentTo(userEmail);
      try { localStorage.removeItem(DRAFT_KEY); } catch {}
    } catch (err) {
      setError(err.message || 'Une erreur est survenue. Réessaie dans un instant.');
    } finally {
      setSending(false);
    }
  };

  /* Colonne de gauche volontairement légère : pas de cartes, juste des liens et une phrase. */
  const aside = (
    <div>
      <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-slate-400">La réponse est peut-être ici</p>
      <ul className="m-0 p-0 mt-3 list-none border-t border-slate-100">
        {LINKS.map((l) => (
          <li key={l.href} className="border-b border-slate-100">
            <Link href={l.href} className="group flex items-center gap-3 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold text-slate-900">{l.t}</span>
                <span className="block mt-0.5 text-[13px] text-slate-500 leading-snug">{l.d}</span>
              </span>
              <Arrow className="w-4 h-4 shrink-0 text-slate-300 group-hover:text-slate-900 group-hover:translate-x-0.5 transition-all" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-6 flex gap-2.5 text-[13.5px] text-slate-500 leading-relaxed">
        <span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" aria-hidden="true" />
        <span>Sinon, écris-nous : une vraie personne te lit, et la réponse part à l&rsquo;adresse e-mail que tu indiques.</span>
      </p>
    </div>
  );

  if (sentTo) {
    return (
      <ContactShell title="Message envoyé." subtitle="Merci d’avoir pris le temps d’écrire.">
        <div className="rounded-[24px] p-5" style={{ background: 'rgba(5,150,105,.07)', boxShadow: 'inset 0 0 0 1px rgba(5,150,105,.2)' }}>
          <span className="w-10 h-10 rounded-full bg-emerald-600 text-white grid place-items-center" aria-hidden="true">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
          </span>
          <p className="m-0 mt-3 text-[15px] text-slate-700 leading-relaxed">
            On te répond à <strong className="text-slate-900 break-all">{sentTo}</strong>. Pense à jeter un œil à tes courriers indésirables.
          </p>
        </div>
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button type="button" onClick={() => { setSentTo(''); setSubject(''); setMessage(''); }}
            className="h-12 px-6 rounded-full bg-white text-[15px] font-bold text-slate-800 ring-1 ring-inset ring-slate-200 hover:ring-slate-400 transition-shadow">
            Écrire un autre message
          </button>
          <Link href="/" className="h-12 px-6 rounded-full bg-[#141414] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 hover:bg-black/80 transition-colors">
            Retour à l&rsquo;accueil <Arrow />
          </Link>
        </div>
      </ContactShell>
    );
  }

  return (
    <ContactShell
      title="Écris-nous."
      subtitle="Un bug, une idée ou une question : dis-nous tout."
      aside={aside}
    >
      {error && <Notice>{error}</Notice>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <span className={LABEL}>C&rsquo;est à propos de</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Catégorie">
            {CATEGORIES.map((c) => {
              const on = category === c.id;
              return (
                <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => setCategory(c.id)}
                  className={`flex items-center gap-2.5 h-12 px-3 rounded-[14px] text-left text-[14.5px] font-bold transition-colors ${on ? 'bg-[#141414] text-white' : 'bg-white text-slate-800 ring-1 ring-inset ring-slate-200 hover:ring-slate-400'}`}>
                  <span className="w-7 h-7 rounded-full grid place-items-center shrink-0" style={on ? { background: 'rgba(255,255,255,.14)', color: '#fff' } : { background: `rgba(${c.rgb},.1)`, color: `rgb(${c.rgb})` }} aria-hidden="true">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d={c.icon} /></svg>
                  </span>
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {user?.email ? (
          <p className="m-0 flex items-center gap-2 rounded-[14px] bg-slate-50 px-4 py-3 text-[14px] text-slate-600">
            <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" /></svg>
            <span className="min-w-0">Réponse à{' '}<strong className="text-slate-900 break-all">{user.email}</strong></span>
          </p>
        ) : null}

        {/* E-mail (visiteur) et sujet côte à côte dès la tablette */}
        <div className={user?.email ? '' : 'grid md:grid-cols-2 gap-5 md:gap-3'}>
          {!user?.email && (
            <div>
              <label htmlFor="guestEmail" className={LABEL}>Ton adresse e-mail</label>
              <input id="guestEmail" type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} required autoComplete="email" placeholder="ton@email.com" className={INPUT} />
            </div>
          )}
          <div>
            <label htmlFor="subject" className={LABEL}>Sujet</label>
            <input id="subject" type="text" value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={MAX_SUBJECT} placeholder={ph.subject} className={INPUT} />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="message" className={LABEL}>Message</label>
            {message.length > MAX_MESSAGE * 0.8 && <span className={`text-[12px] font-semibold tabular-nums ${message.length >= MAX_MESSAGE ? 'text-rose-600' : 'text-slate-400'}`}>{message.length} / {MAX_MESSAGE}</span>}
          </div>
          <textarea id="message" value={message} onChange={(e) => setMessage(e.target.value)} required rows={6} maxLength={MAX_MESSAGE} placeholder={ph.message}
            className="w-full px-4 py-3 rounded-[14px] bg-white text-[16px] text-slate-900 placeholder-slate-400 outline-none ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-slate-900 transition-shadow resize-y min-h-[150px] leading-relaxed" />
        </div>

        {category === 'bug' && (
          <label className="flex items-start gap-3 rounded-[14px] bg-slate-50 px-4 py-3 cursor-pointer">
            <input type="checkbox" checked={withTech} onChange={(e) => setWithTech(e.target.checked)} className="mt-0.5 w-[18px] h-[18px] accent-slate-900 shrink-0" />
            <span className="text-[13.5px] text-slate-600 leading-snug"><strong className="text-slate-900">Joindre les infos techniques</strong>{' '}: la page d&rsquo;où tu viens, ton navigateur et la taille de ton écran. Ça aide à reproduire le bug.</span>
          </label>
        )}

        <div className="pt-1">
          <SubmitButton loading={sending} loadingLabel="Envoi en cours…">Envoyer le message</SubmitButton>
        </div>
      </form>
    </ContactShell>
  );
}
