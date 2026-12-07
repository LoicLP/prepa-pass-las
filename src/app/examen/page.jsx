import Link from 'next/link';
import RedirectIfAuthed from '@/components/RedirectIfAuthed';

export const metadata = {
  title: 'Mode Examen PASS/LAS - Conditions réelles',
  description:
    'Simulez un examen PASS/LAS en conditions réelles : 40 questions, 60 minutes chronométrées, grille de réponses et correction détaillée.',
  alternates: { canonical: '/examen' },
};

const EXAM = '228,87,112';

const FORMATS = [
  { k: 'Examen complet', t: '40 QCM · 60 min', d: 'Toutes les UE mélangées, comme le jour J.', rgb: EXAM },
  { k: 'Une UE', t: '20 à 50 QCM', d: 'Tu choisis le nombre de questions et la durée, de 30 min à 1 h 30. Note sur 20.', rgb: '79,70,229' },
  { k: 'Tes propres cours', t: 'Un ou plusieurs', d: 'Une épreuve rédigée à partir de tes cours importés, mélangeables entre eux.', rgb: '14,116,144' },
];

const FEATURES = [
  ['Chrono visible.', 'Il passe à l’orange puis au rouge quand le temps file.'],
  ['Pas de correction pendant l’épreuve.', 'Tu réponds à tout, puis tu rends ta copie.'],
  ['Réponses multiples.', 'Une ou plusieurs bonnes réponses par question, comme au concours.'],
  ['Grille et drapeaux.', 'Saute d’une question à l’autre et marque celles à revoir avant de rendre.'],
  ['Mode focus sombre.', 'Un écran sans distraction, du début à la fin.'],
  ['Correction détaillée.', 'Ton score, puis chaque question expliquée.'],
];

const Arrow = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
  </svg>
);
const CheckIcon = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
  </svg>
);

/* Aperçu statique d'une épreuve en mode focus sombre */
function MockExam() {
  const opts = [['A', 'Le becquerel mesure l’activité d’une source', true], ['B', 'Les rayons α sont les plus pénétrants', false], ['C', 'La dose absorbée s’exprime en gray', true]];
  return (
    <div className="rounded-[28px] p-3 w-full max-w-md mx-auto lg:mr-0" style={{ background: `linear-gradient(rgba(${EXAM},.10),rgba(${EXAM},.10)), hsl(0 0% 96%)` }} aria-hidden="true">
      <div className="rounded-[20px] bg-[#141414] text-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-white/50">Examen complet</span>
          <span className="relative inline-grid place-items-center w-12 h-12">
            <svg viewBox="0 0 48 48" className="w-12 h-12 -rotate-90">
              <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" />
              <circle cx="24" cy="24" r="20" fill="none" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" strokeDasharray="126" strokeDashoffset="88" />
            </svg>
            <span className="absolute text-[10.5px] font-bold tabular-nums">18:40</span>
          </span>
        </div>
        <p className="m-0 mt-3 text-[12px] font-semibold text-white/50">Question 23 / 40 · Biophysique</p>
        <p className="m-0 mt-1.5 font-jakarta text-[16.5px] font-extrabold leading-snug">Concernant les rayonnements ionisants, quelles propositions sont exactes&nbsp;?</p>
        <div className="mt-4 flex flex-col gap-1.5">
          {opts.map(([l, t, on]) => (
            <span key={l} className="rounded-[14px] px-3 py-2.5 flex items-center gap-2.5 text-[13px]"
              style={on ? { background: 'rgba(167,139,250,.14)', boxShadow: 'inset 0 0 0 1.5px rgba(167,139,250,.7)' } : { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.12)', color: 'rgba(255,255,255,.65)' }}>
              <span className="w-6 h-6 rounded-[8px] grid place-items-center text-[11px] font-extrabold shrink-0" style={on ? { background: '#a78bfa', color: '#141414' } : { background: 'rgba(255,255,255,.08)' }}>
                {on ? <CheckIcon /> : l}
              </span>
              {t}
            </span>
          ))}
        </div>
        <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
          <div className="flex gap-1">
            {[...Array(8)].map((_, i) => (
              <span key={i} className="w-6 h-6 rounded-[7px] grid place-items-center text-[10px] font-bold"
                style={i < 2 ? { background: 'rgba(255,255,255,.85)', color: '#141414' } : i === 2 ? { background: '#a78bfa', color: '#141414' } : i === 4 ? { background: '#f59e0b', color: '#141414' } : { background: 'rgba(255,255,255,.08)', color: 'rgba(255,255,255,.45)' }}>
                {i + 21}
              </span>
            ))}
          </div>
          <span className="text-[11.5px] font-semibold text-white/50 whitespace-nowrap">2 à revoir</span>
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <>
      {/* Utilisateur connecté → dashboard, module examen ouvert */}
      <RedirectIfAuthed to="/dashboard?open=examen" />

      {/* ===== EN-TÊTE ===== */}
      <section className="pt-28 pb-14 md:pt-36 md:pb-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
          <div>
            <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em]" style={{ color: `rgb(${EXAM})` }}>Mode examen</p>
            <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-[#0d0d0d]">
              Le jour J, tu l&apos;auras déjà vécu.
            </h1>
            <p className="mt-5 text-[17px] md:text-lg text-slate-500 leading-relaxed max-w-xl">
              Des examens blancs en{' '}<strong className="text-slate-800">conditions réelles</strong>&nbsp;: chrono, aucune correction avant la fin, réponses multiples et ta note quand tu rends ta copie. Passe-en jusqu&apos;à ce que le format ne te fasse plus peur.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link href="/inscription" className="inline-flex items-center justify-center gap-2 h-[52px] px-7 rounded-full bg-[#141414] text-white text-[15px] font-bold hover:bg-black/80 transition-colors">
                Créer mon compte <Arrow />
              </Link>
              <Link href="/tarifs" className="inline-flex items-center justify-center h-[52px] px-6 rounded-full bg-white text-[15px] font-bold text-[#0d0d0d] hover:bg-slate-50 transition-colors" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.12)' }}>
                Voir les tarifs
              </Link>
            </div>
            <p className="mt-4 text-[13px] text-slate-500">Les examens blancs sont inclus dans Premium</p>
          </div>
          <MockExam />
        </div>
      </section>

      {/* ===== FORMATS + CE QUI EST REPRODUIT ===== */}
      <section className="py-16 md:py-24 bg-slate-50 border-t border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="m-0 font-jakarta text-[28px] md:text-[38px] font-extrabold tracking-[-0.03em] leading-tight text-[#0d0d0d]">Choisis ton épreuve.</h2>
          <div className="mt-8 grid md:grid-cols-3 gap-3 md:gap-4">
            {FORMATS.map((f) => (
              <div key={f.k} className="rounded-[24px] p-6" style={{ background: `linear-gradient(rgba(${f.rgb},.07),rgba(${f.rgb},.07)), #fff`, boxShadow: `inset 0 0 0 1px rgba(${f.rgb},.16)` }}>
                <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${f.rgb})` }}>{f.k}</p>
                <p className="m-0 mt-2 font-jakarta text-[24px] font-extrabold tracking-[-0.025em] text-[#0d0d0d]">{f.t}</p>
                <p className="m-0 mt-2 text-[14.5px] text-slate-500 leading-relaxed">{f.d}</p>
              </div>
            ))}
          </div>
          <p className="m-0 mt-4 text-[14px] text-slate-500">Tu peux aussi passer une épreuve sur une seule fiche, ou sur un thème libre rédigé par l&apos;IA.</p>

          <h2 className="m-0 mt-16 font-jakarta text-[28px] md:text-[38px] font-extrabold tracking-[-0.03em] leading-tight text-[#0d0d0d]">Tout le format du concours, sans l&apos;enjeu.</h2>
          <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
            {FEATURES.map(([b, d]) => (
              <li key={b} className="flex gap-3 text-[14.5px] leading-relaxed text-slate-500">
                <span className="w-6 h-6 rounded-full bg-[#141414] text-white grid place-items-center shrink-0 mt-0.5"><CheckIcon /></span>
                <span><strong className="text-slate-900 font-semibold">{b}</strong>{' '}{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>


      {/* ===== CTA ===== */}
      <section className="py-16 md:py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="rounded-[32px] bg-[#141414] text-white px-6 py-12 md:px-12 md:py-14 text-center">
            <h2 className="m-0 font-jakarta text-[30px] md:text-[44px] font-extrabold tracking-[-0.035em] leading-[1.06]">Prêt pour ton premier blanc&nbsp;?</h2>
            <p className="m-0 mt-4 text-[16px] text-white/60 max-w-xl mx-auto">Les examens blancs sont inclus dans Premium, à 19,99 € par mois ou 9,99 € par mois en annuel.</p>
            <Link href="/inscription" className="mt-8 inline-flex items-center justify-center gap-2 h-[52px] px-7 rounded-full bg-white text-[#141414] text-[15px] font-bold hover:bg-slate-100 transition-colors">
              Commencer gratuitement <Arrow />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
