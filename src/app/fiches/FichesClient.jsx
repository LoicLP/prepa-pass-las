'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FICHES_DATA } from '@/data/fiches';
import { SUBJECTS } from '@/data/subjects';
import { useAuth } from '@/contexts/AuthContext';
import { getProfile, programFor } from '@/lib/profile';
import { FLUO_HEX, fluoStroke } from '@/components/fiches/BristolCard';

/* Teinte douce par UE (capsules, en-têtes de groupe) */
const TINT = {
  indigo: { bg: '#eef2ff', fg: '#4338ca' },
  primary: { bg: '#eef2ff', fg: '#4338ca' },
  emerald: { bg: '#ecfdf5', fg: '#047857' },
  violet: { bg: '#f5f3ff', fg: '#6d28d9' },
  cyan: { bg: '#ecfeff', fg: '#0e7490' },
  amber: { bg: '#fffbeb', fg: '#b45309' },
  rose: { bg: '#fff1f2', fg: '#be123c' },
  sky: { bg: '#f0f9ff', fg: '#0369a1' },
  teal: { bg: '#f0fdfa', fg: '#0f766e' },
  fuchsia: { bg: '#fdf4ff', fg: '#a21caf' },
};
const tintOf = (sub) => TINT[sub?.color] || TINT.primary;

const COUNT = FICHES_DATA.reduce((acc, f) => { acc[f.subject] = (acc[f.subject] || 0) + 1; return acc; }, {});

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const Arrow = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
  </svg>
);

/* ================================================================
   CARTE FICHE
   ================================================================ */
function FicheCard({ fiche, showSubject }) {
  const subject = SUBJECTS.find((s) => s.id === fiche.subject);
  const fluo = FLUO_HEX[subject?.color] || FLUO_HEX.primary;
  const tint = tintOf(subject);

  return (
    <Link
      href={`/fiches/${fiche.id}`}
      className="group flex flex-col bg-white rounded-2xl p-5 ring-1 ring-inset ring-slate-200/80 hover:ring-slate-300 hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)] transition-all"
    >
      {showSubject && (
        <span className="self-start mb-3 px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ background: tint.bg, color: tint.fg }}>
          {subject?.name}
        </span>
      )}
      <h3 className="font-jakarta text-[16px] font-extrabold tracking-[-0.01em] leading-[1.35] text-slate-900">
        <span style={{ backgroundImage: fluoStroke(fluo), backgroundSize: '100% 62%', backgroundRepeat: 'no-repeat', backgroundPosition: '0 70%', padding: '0 3px', margin: '0 -3px', borderRadius: 3, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>
          {fiche.title}
        </span>
      </h3>
      <p className="mt-2 text-[13.5px] leading-[1.55] text-slate-500 line-clamp-2">{fiche.summary}</p>
      <span className="mt-auto pt-4 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-900 group-hover:gap-2.5 transition-all">
        Lire la fiche <Arrow />
      </span>
    </Link>
  );
}

/* ================================================================
   PAGE
   ================================================================ */
export default function FichesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const orderedSubjects = useMemo(() => { const p = programFor(getProfile(user)); return [...p.subjects, ...p.others]; }, [user]); // UE de la fac d'abord

  // Page publique /fiches : un utilisateur connecté est redirigé vers son dashboard (section Fiches)
  useEffect(() => {
    if (user) router.replace('/dashboard?open=fiches');
  }, [user, router]);

  const [currentSubject, setCurrentSubject] = useState('all');
  const [search, setSearch] = useState('');

  const filteredFiches = useMemo(() => {
    let fiches = currentSubject === 'all' ? FICHES_DATA : FICHES_DATA.filter((f) => f.subject === currentSubject);
    const q = norm(search.trim());
    if (q) fiches = fiches.filter((f) => norm(f.title).includes(q) || norm(f.summary).includes(q));
    return fiches;
  }, [currentSubject, search]);

  const showGrouped = currentSubject === 'all' && !search.trim();
  const n = filteredFiches.length;

  const toList = (smooth = true) => {
    const top = document.getElementById('fiches-liste'); const y = top ? top.getBoundingClientRect().top + window.scrollY : 0;
    if (top && window.scrollY > y - 60) window.scrollTo({ top: Math.max(0, y - 60), behavior: smooth ? 'smooth' : 'auto' });
  };
  const pick = (id) => { setCurrentSubject(id); toList(); };

  return (
    <>
      {/* ====== EN-TÊTE ====== */}
      <section className="pt-28 pb-8 md:pt-32 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Fiches</p>
          <h1 className="mt-3 font-jakarta text-[34px] md:text-[52px] font-extrabold tracking-[-0.035em] leading-[1.05] text-slate-900 max-w-3xl">
            Tout le programme, en fiches claires.
          </h1>
          <p className="mt-4 text-[16px] md:text-[17px] leading-relaxed text-slate-600 max-w-2xl">
            {`${FICHES_DATA.length} fiches sur les ${SUBJECTS.length} UE du tronc commun`}, l&apos;essentiel surligné.
            Lis-les ici gratuitement, ou crée un compte pour suivre ce que tu as lu et{' '}
            <strong className="text-slate-900">t&apos;entraîner sur tes propres cours</strong>.
          </p>
        </div>
      </section>

      {/* ====== RECHERCHE + FILTRES (collants) ====== */}
      <div id="fiches-liste" aria-hidden="true" />
      <div className="sticky top-14 md:top-[92px] z-20 bg-white/85 backdrop-blur-md border-y border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col md:flex-row md:items-center gap-3">
          <label className="relative md:w-72 shrink-0">
            <span className="sr-only">Rechercher une fiche</span>
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); toList(false); }}
              placeholder="Rechercher une fiche…"
              className="w-full pl-10 pr-4 py-2.5 bg-white rounded-full ring-1 ring-inset ring-slate-200 text-[14px] text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 transition-shadow"
            />
          </label>
          <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
            <button
              onClick={() => pick('all')}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-bold transition-colors ${currentSubject === 'all' ? 'bg-[#141414] text-white' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:ring-slate-400'}`}
            >
              Toutes
              <span className={`text-[11px] font-semibold ${currentSubject === 'all' ? 'text-white/60' : 'text-slate-400'}`}>{FICHES_DATA.length}</span>
            </button>
            {orderedSubjects.map((sub) => {
              const active = currentSubject === sub.id;
              const tint = tintOf(sub);
              return (
                <button
                  key={sub.id}
                  onClick={() => pick(sub.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-bold transition-colors ${active ? 'bg-[#141414] text-white' : 'ring-1 ring-inset ring-transparent hover:ring-slate-300'}`}
                  style={active ? undefined : { background: tint.bg, color: tint.fg }}
                >
                  {sub.name}
                  <span className={`text-[11px] font-semibold ${active ? 'text-white/60' : 'opacity-60'}`}>{COUNT[sub.id] || 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ====== LISTE ====== */}
      <section className="pt-8 pb-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          {!showGrouped && (
            <p className="mb-4 text-[13px] font-medium text-slate-500">
              {n === 0 ? 'Aucune fiche trouvée' : `${n} fiche${n > 1 ? 's' : ''}`}
              {currentSubject !== 'all' && n > 0 ? ` en ${SUBJECTS.find((s) => s.id === currentSubject)?.name || ''}` : ''}
              {search.trim() && n > 0 ? ` pour « ${search.trim()} »` : ''}
            </p>
          )}

          {n === 0 ? (
            <div className="bg-white rounded-2xl ring-1 ring-inset ring-slate-200/80 py-14 px-6 text-center">
              <p className="font-jakarta text-[18px] font-extrabold text-slate-900">Rien pour « {search.trim()} »</p>
              <p className="mt-1 text-[14px] text-slate-500">Essaie un autre mot, ou cherche dans toutes les UE.</p>
              <button
                onClick={() => { setSearch(''); setCurrentSubject('all'); }}
                className="mt-5 inline-flex items-center px-4 py-2 rounded-full bg-[#141414] text-white text-[13px] font-bold hover:bg-black transition-colors"
              >
                Effacer la recherche
              </button>
            </div>
          ) : showGrouped ? (
            <div className="space-y-12">
              {orderedSubjects.map((sub, gi) => {
                const subFiches = filteredFiches.filter((f) => f.subject === sub.id);
                if (subFiches.length === 0) return null;
                const tint = tintOf(sub);
                return (
                  <div key={sub.id}>
                    <div className="flex items-baseline justify-between gap-4 mb-4">
                      <h2 className="flex items-center gap-2.5 font-jakarta text-[22px] font-extrabold tracking-[-0.02em] text-slate-900">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: tint.fg }} aria-hidden="true" />
                        {sub.name}
                      </h2>
                      <button onClick={() => pick(sub.id)} className="shrink-0 text-[13px] font-bold text-slate-500 hover:text-slate-900 transition-colors">
                        {subFiches.length} fiches
                      </button>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {subFiches.map((f) => <FicheCard key={f.id} fiche={f} />)}
                    </div>
                    {gi === 0 && !user && <SignupNudge />}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredFiches.map((f) => <FicheCard key={f.id} fiche={f} showSubject={currentSubject === 'all'} />)}
            </div>
          )}

          {!showGrouped && n > 0 && !user && <SignupNudge />}
        </div>
      </section>
    </>
  );
}

/* Bandeau compte gratuit, discret, entre deux groupes */
function SignupNudge() {
  return (
    <div className="mt-10 rounded-2xl bg-[#141414] text-white p-6 md:p-7 grid md:grid-cols-[1fr_auto] gap-5 md:items-center">
      <div>
        <p className="font-jakarta text-[20px] md:text-[22px] font-extrabold tracking-[-0.02em] leading-tight">
          Et si tu t&apos;entraînais sur tes propres cours ?
        </p>
        <p className="mt-2 text-[14px] leading-relaxed text-white/65 max-w-xl">
          Avec un compte, tes fiches lues sont marquées, et tu importes ton cours pour en tirer des QCM et des fiches mémo.
          Ton premier cours est offert.
        </p>
      </div>
      <div className="flex flex-col items-start md:items-end gap-2">
        <Link
          href="/inscription"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white text-[#141414] text-[14px] font-bold hover:bg-slate-100 transition-colors"
        >
          Créer mon compte gratuit <Arrow className="w-4 h-4" />
        </Link>
        <span className="text-[12px] text-white/50">Sans carte bancaire · 50 QCM corrigés par jour</span>
      </div>
    </div>
  );
}
