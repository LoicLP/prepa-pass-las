import Link from 'next/link';
import QuestionDuJour from '@/components/home/QuestionDuJour';
import CoursSteps from '@/components/home/CoursSteps';
import RevealObserver from '@/components/home/RevealObserver';
import ScrollFx from '@/components/home/ScrollFx';
import Words from '@/components/home/Words';
import { SUBJECT_LIST, SubjectLogo } from '@/app/dashboard/subjectStyle';
import { FICHES_DATA } from '@/data/fiches';

/* Fiches mises en avant dans la tuile « fiches » de l'accueil (vrais titres de fiches). */
const FICHE_SAMPLES = [
  { s: 'biocell', t: 'Cycle cellulaire et mitose' },
  { s: 'biostats', t: 'Sensibilité, spécificité, VPP, VPN' },
  { s: 'anatomie', t: 'Membre inférieur détaillé' },
];
import HeroNueeCanvas from '@/components/home/HeroNueeTile';
import { NUEE_THEMES } from '@/components/home/nueeThemes';

// Régénération horaire : le bandeau promo disparaît de lui-même après l'échéance
export const revalidate = 3600;

export const metadata = {
  title: {
    absolute: 'Prépa PASS/LAS - Réussissez votre première année de médecine',
  },
  description:
    'Révise PASS/LAS sur tes propres cours : importe-les et entraîne-toi en QCM et fiches mémo. Plus des fiches sur les 9 UE, 50 QCM gratuits par jour et des examens blancs chronométrés.',
  alternates: { canonical: '/' },
};

/* ============================================================
   Briques visuelles (langage de l'accueil CRFPA, palette indigo)
============================================================ */
/* Tuile du hero : premier thème rendu côté serveur, mise à jour ensuite par la nuée. */
function NueeTile() {
  const t = NUEE_THEMES[0];
  return (
    <div data-nuee-tuile="true" className="w-[66%] aspect-square flex items-center justify-center opacity-0" style={{ borderRadius: '27.3%', background: `linear-gradient(145deg, ${t.fond[0]}, ${t.fond[1]})`, boxShadow: '0 28px 70px rgba(0,0,0,0.16)' }}>
      <svg className="w-1/2 h-1/2" viewBox="0 0 24 24" fill="none" stroke={t.encre} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={t.formes[0]} /></svg>
    </div>
  );
}

function CheckIcon({ className = 'w-4 h-4 text-emerald-500' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
    </svg>
  );
}

function ArrowIcon({ className = 'w-4 h-4' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
    </svg>
  );
}

export default function Home() {
  return (
    <div className="bg-white">
      <RevealObserver />
      <ScrollFx />

      {/* Bandeau offre de rentrée — rendu serveur, s'éteint seul à l'échéance */}

      {/* ================================================================
          HERO — centré, grille de fond, typographie serrée
      ================================================================ */}
      <section id="accueil" className="relative z-[1] pt-28 pb-10 md:pt-[150px] md:pb-14 overflow-hidden bg-gradient-to-b from-[#eef2ff] via-white to-[#f5f3ff]">
        <div className="px-fast absolute top-10 right-[-8%] w-[400px] h-[400px] bg-violet-300/[0.14] rounded-full blur-3xl pointer-events-none" aria-hidden="true" />
        <div className="px-slow absolute top-32 left-[-6%] w-[350px] h-[350px] bg-indigo-300/[0.14] rounded-full blur-3xl pointer-events-none" aria-hidden="true" />
        {/* Nuée : calque plein-section */}
        <HeroNueeCanvas />

        <div className="px-content relative z-10 max-w-6xl mx-auto px-5 sm:px-6 grid place-items-center sm:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] sm:gap-5 lg:gap-10">
          {/* Tuile (à droite sur desktop, au-dessus sur mobile) */}
          <div className="grid place-items-center w-full sm:order-2">
            <div aria-hidden="true" className="grid place-items-center w-[170px] h-[160px] sm:w-full sm:h-[200px] md:h-[235px] lg:h-[350px]">
              <NueeTile />
            </div>
            <p className="m-0 mt-1 inline-flex items-center gap-2 text-[13px] font-semibold text-slate-500">
              <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full animate-ping opacity-60" style={{ background: 'rgb(var(--nuee-rgb, 79,70,229))' }} /><span className="relative w-2 h-2 rounded-full" style={{ background: 'rgb(var(--nuee-rgb, 79,70,229))', transition: 'background .25s' }} /></span>
              9 UE au programme ·{' '}<span data-nuee-nom="true" className="font-bold" style={{ color: 'rgb(var(--nuee-rgb, 79,70,229))', transition: 'color .25s' }}>{SUBJECT_LIST[0].name}</span>
            </p>
            <Link href="/facs" className="group mt-4 inline-flex items-center gap-2 max-w-full rounded-full bg-white/80 backdrop-blur-sm px-3.5 py-2 text-[13px] text-slate-700 shadow-[0_6px_20px_-10px_rgba(79,70,229,.45)] ring-1 ring-indigo-600/15 hover:ring-indigo-600/30 transition">
              <span className="w-6 h-6 shrink-0 rounded-full bg-indigo-600 text-white grid place-items-center">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342" /></svg>
              </span>
              <span className="truncate">Les règles de <strong className="text-indigo-700">33 facultés</strong> décryptées</span>
              <ArrowIcon className="w-3.5 h-3.5 shrink-0 text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
            </Link>          </div>

          {/* Texte */}
          <div data-nuee-texte="true" className="grid place-items-center sm:place-items-start text-center sm:text-left sm:order-1">
            <p className="m-0 mb-5 hidden sm:inline-flex items-center gap-2 h-8 pl-1.5 pr-3.5 rounded-full bg-white/80 backdrop-blur-sm ring-1 ring-slate-900/[0.06] text-[12.5px] font-bold text-slate-700 shadow-sm">
              <span className="h-5 px-2 rounded-full bg-[#141414] text-white text-[10.5px] font-extrabold uppercase tracking-[0.06em] grid place-items-center">PASS · LAS</span>
              Ta prépa en ligne, à ton rythme
            </p>
            <h1 className="mt-5 sm:mt-0 font-jakarta text-[2.7rem] sm:text-[2.3rem] md:text-[2.75rem] lg:text-[3.7rem] xl:text-[4.4rem] font-extrabold tracking-[-0.035em] leading-[1.02] max-w-4xl text-slate-900">
              Réussis <br className="hidden sm:block" />le concours <br />
              <span aria-label="PASS/LAS">
                {'PASS/LAS'.split('').map((ch, i) => <span key={i} data-lettre="true" aria-hidden="true" style={{ color: '#4f46e5', transition: 'color 0.25s ease' }}>{ch}</span>)}
              </span>
            </h1>
            <p className="mt-6 text-[17px] md:text-lg text-slate-500 max-w-xl leading-relaxed">
              Importe <strong className="text-slate-800">tes propres cours</strong>{' '}et entraîne-toi dessus : QCM au format du concours et <strong className="text-slate-800">fiches mémo</strong>{' '}tirés de ce que ton prof a dit. Plus tout le programme, les examens blancs et tes erreurs à revoir.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
              <Link href="/inscription" className="group inline-flex items-center justify-center gap-2 h-[52px] px-7 bg-[#141414] text-white font-semibold rounded-full hover:bg-black/80 transition-colors shadow-lg shadow-slate-900/15">
                Commencer gratuitement
                <ArrowIcon className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link href="#tes-cours" className="inline-flex items-center justify-center h-[52px] px-7 bg-white text-slate-900 font-semibold rounded-full border border-slate-200 hover:border-slate-300 transition-colors">
                Voir comment ça marche
              </Link>
            </div>
            <ul className="m-0 mt-6 p-0 list-none flex flex-wrap items-center justify-center sm:justify-start gap-2">
              {[['50 QCM gratuits par jour', '79,70,229'], ['Sans carte bancaire', '5,150,105'], ['Ton premier cours offert', '217,119,6']].map(([t, rgb]) => (
                <li key={t} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-semibold" style={{ background: `rgba(${rgb},.09)`, color: `rgb(${rgb})` }}>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative z-10 mt-10 md:mt-12 flex justify-center">
          <svg className="w-6 h-6 text-slate-300 hero-cue" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
        </div>
      </section>

      {/* ================================================================
          TES COURS — importer ses propres cours, en tirer QCM et fiches mémo
      ================================================================ */}
      <section id="tes-cours" className="py-20 md:py-28 bg-slate-50 border-t border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div data-reveal="words" className="max-w-2xl">
            <p className="seq m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Mes cours</p>
            <h2 className="mt-3 font-jakarta text-[34px] md:text-[48px] font-extrabold tracking-[-0.035em] leading-[1.05] text-slate-900">
              <Words lines={['Tes cours à toi,', 'transformés en entraînement.']} />
            </h2>
            <p className="seq mt-5 text-[17px] md:text-lg text-slate-500 leading-relaxed" style={{ '--d': '420ms' }}>
              Prends ton poly en photo ou dépose le PDF de ta fac. Tu t&apos;entraînes ensuite sur des QCM et des fiches mémo rédigés{' '}<strong className="text-slate-800">uniquement à partir de ton cours</strong>{' '}: ce que ton prof a dit, rien d&apos;autre.
            </p>
          </div>

          <CoursSteps steps={[
            { n: '1', t: 'Importe ton cours', d: 'Photos ou PDF : il est remis au propre mot pour mot, avec ses schémas et un sommaire.', mock: <MockImport />, detail: COURS_DETAILS[0] },
            { n: '2', t: 'Entraîne-toi en QCM', d: 'Au format du concours, corrigés avec le passage de ton cours qui donne la réponse.', mock: <MockCoursQcm />, detail: COURS_DETAILS[1] },
            { n: '3', t: 'Révise tes fiches mémo', d: 'L’essentiel, les définitions, les chiffres clés et les pièges de chaque partie. Cache les réponses pour te tester.', mock: <MockFicheMemo />, detail: COURS_DETAILS[2] },
          ]} />

          <div data-reveal className="mt-10 flex flex-col sm:flex-row sm:items-center gap-4">
            <Link href="/inscription" className="group inline-flex items-center justify-center gap-2 h-[52px] px-7 bg-[#141414] text-white font-semibold rounded-full hover:bg-black/80 transition-colors">
              Importer mon premier cours
              <ArrowIcon className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
            <p className="m-0 text-sm text-slate-500">Ton premier cours est offert.</p>
          </div>
        </div>
      </section>

      {/* ================================================================
          TOUT LE PROGRAMME — l'essentiel de la plateforme, en quatre tuiles
      ================================================================ */}
      <section id="methode" className="relative py-20 md:py-28 bg-white overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(45% 55% at 92% 8%, rgba(14,116,144,.08), transparent 70%), radial-gradient(40% 50% at 4% 70%, rgba(228,87,112,.06), transparent 70%)' }} />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          <div data-reveal="words" className="grid lg:grid-cols-[1fr_340px] gap-6 lg:gap-12 lg:items-end">
            <div>
              <p className="seq m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Et tout le programme</p>
              <h2 className="mt-3 font-jakarta text-[34px] md:text-[48px] font-extrabold tracking-[-0.035em] leading-[1.05] text-slate-900">
                <Words lines="Les 9 UE du tronc commun, prêtes à réviser." />
              </h2>
            </div>
            <p className="seq m-0 text-[16px] text-slate-500 leading-relaxed" style={{ '--d': '380ms' }}>
              Pas encore de cours à importer ? Tout le tronc commun est déjà là, en QCM et en fiches.{' '}
              <Link href="/programme" className="font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900">Voir le programme</Link>
            </p>
          </div>

          {/* Bento */}
          <div className="mt-10 grid lg:grid-cols-3 gap-4">
            {/* QCM */}
            <Link href="/qcm" data-reveal="scale" data-reveal-delay="1" className="group lg:col-span-2 rounded-[28px] p-6 md:p-8 grid md:grid-cols-[1fr_1.05fr] gap-6 md:gap-8 items-center transition-transform hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, rgba(79,70,229,.16), rgba(124,58,237,.07) 60%, rgba(79,70,229,.03))', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.18)' }}>
              <div className="flex flex-col h-full">
                <span className="pop w-12 h-12 rounded-[14px] bg-indigo-600 text-white grid place-items-center shadow-[0_8px_20px_rgba(79,70,229,.35)]" style={{ '--d': '350ms' }}>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
                </span>
                <h3 className="mt-5 font-jakarta text-[26px] md:text-[30px] font-extrabold tracking-[-0.03em] leading-tight text-slate-900"><span data-count="50" className="tabular-nums">50</span> QCM par jour, gratuits</h3>
                <p className="mt-2 text-[15px] text-slate-600 leading-relaxed flex-1">Corrigés en détail, par matière, par fiche ou sur un thème. Illimités avec Premium.</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-bold text-indigo-700">Lancer un QCM <ArrowIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" /></span>
              </div>
              <div className="rounded-[20px] bg-white p-4 shadow-[0_18px_40px_-18px_rgba(79,70,229,.45)]" aria-hidden="true">
                <p className="seq m-0 text-[11px] font-extrabold uppercase tracking-[0.08em] text-indigo-600" style={{ '--d': '300ms' }}>Anatomie · Question 7</p>
                <p className="seq m-0 mt-1.5 text-[14px] font-bold text-slate-900 leading-snug" style={{ '--d': '360ms' }}>Avec quel os la tête du fémur s&rsquo;articule-t-elle ?</p>
                <div className="mt-3 flex flex-col gap-1.5">
                  {[['A', 'Le sacrum', 0], ['B', 'L’os coxal', 1], ['C', 'Le tibia', 0], ['D', 'La patella', 0]].map(([l, t, ok], j) => (
                    <div key={l} className="seq flex items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-[13px]" style={{ '--d': `${440 + j * 70}ms`, background: ok ? 'rgba(5,150,105,.10)' : 'rgb(248,250,252)', color: ok ? 'rgb(4,120,87)' : 'rgb(71,85,105)', fontWeight: ok ? 700 : 500 }}>
                      <span className="w-5 h-5 rounded-full grid place-items-center text-[11px] font-extrabold" style={{ background: ok ? 'rgb(5,150,105)' : '#fff', color: ok ? '#fff' : 'rgb(100,116,139)', boxShadow: ok ? 'none' : 'inset 0 0 0 1px rgba(15,23,42,.1)' }}>{ok ? '✓' : l}</span>
                      {t}
                    </div>
                  ))}
                </div>
                <p className="seq m-0 mt-3 text-[12px] text-slate-500 leading-snug" style={{ '--d': '760ms' }}><strong className="text-slate-700">Correction :</strong> la tête fémorale s&rsquo;emboîte dans l&rsquo;acétabulum de l&rsquo;os coxal.</p>
              </div>
            </Link>

            {/* Examens blancs */}
            <Link href="/examen" data-reveal="scale" data-reveal-delay="2" className="group rounded-[28px] p-6 md:p-7 flex flex-col transition-transform hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(160deg, rgba(228,87,112,.15), rgba(228,87,112,.04))', boxShadow: 'inset 0 0 0 1px rgba(228,87,112,.2)' }}>
              <div className="flex items-start justify-between gap-3">
                <span className="pop w-12 h-12 rounded-[14px] bg-[#e45770] text-white grid place-items-center shadow-[0_8px_20px_rgba(228,87,112,.35)]" style={{ '--d': '420ms' }}>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>
                </span>
                <span className="inline-flex items-center h-7 px-3 rounded-full bg-white text-[12px] font-bold text-[#c23a55]">Premium</span>
              </div>
              <div className="my-6 flex items-center gap-4" aria-hidden="true">
                <svg viewBox="0 0 80 80" className="w-[84px] h-[84px] -rotate-90 shrink-0">
                  <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(228,87,112,.15)" strokeWidth="8" />
                  <circle cx="40" cy="40" r="32" fill="none" stroke="#e45770" strokeWidth="8" strokeLinecap="round" strokeDasharray="201" strokeDashoffset="62" />
                </svg>
                <div>
                  <p className="m-0 font-jakarta text-[26px] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums">41:20</p>
                  <p className="m-0 text-[12.5px] text-slate-500">restantes · question 13/40</p>
                </div>
              </div>
              <h3 className="font-jakarta text-[22px] font-extrabold tracking-[-0.02em] text-slate-900">Examens blancs</h3>
              <p className="mt-1.5 text-[14.5px] text-slate-600 leading-relaxed flex-1">Chronométrés : 40 QCM mélangés en 1 h, ou une UE de 20 à 50 QCM.</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-bold text-[#c23a55]">Passer un examen <ArrowIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" /></span>
            </Link>

            {/* À consolider */}
            <Link href="/inscription" data-reveal="scale" data-reveal-delay="1" className="group rounded-[28px] p-6 md:p-7 flex flex-col transition-transform hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(160deg, rgba(217,119,6,.15), rgba(217,119,6,.04))', boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.2)' }}>
              <span className="pop w-12 h-12 rounded-[14px] bg-amber-600 text-white grid place-items-center shadow-[0_8px_20px_rgba(217,119,6,.35)]" style={{ '--d': '380ms' }}>
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
              </span>
              <div className="my-6 flex flex-col gap-2.5" aria-hidden="true">
                {[['Biophysique', '217,119,6', '30%'], ['Biostatistiques', '8,145,178', '62%'], ['Anatomie', '79,70,229', '100%']].map(([n, rgb, w]) => (
                  <div key={n} className="rounded-[12px] bg-white px-3 py-2.5">
                    <div className="flex items-center justify-between text-[12.5px] font-bold text-slate-700"><span>{n}</span><span style={{ color: `rgb(${rgb})` }}>{w === '100%' ? 'Maîtrisé' : 'À revoir'}</span></div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="anim-bar h-full rounded-full" style={{ width: w, background: `rgb(${rgb})` }} /></div>
                  </div>
                ))}
              </div>
              <h3 className="font-jakarta text-[22px] font-extrabold tracking-[-0.02em] text-slate-900">À consolider</h3>
              <p className="mt-1.5 text-[14.5px] text-slate-600 leading-relaxed flex-1">Chaque erreur revient au bon moment, jusqu&rsquo;à ce que tu la maîtrises.</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-bold text-amber-700">Créer mon compte <ArrowIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" /></span>
            </Link>

            {/* Fiches */}
            <Link href="/fiches" data-reveal="scale" data-reveal-delay="2" className="group lg:col-span-2 rounded-[28px] p-6 md:p-8 grid md:grid-cols-[1fr_1.05fr] gap-6 md:gap-8 items-center transition-transform hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, rgba(14,116,144,.16), rgba(5,150,105,.07) 60%, rgba(14,116,144,.03))', boxShadow: 'inset 0 0 0 1px rgba(14,116,144,.2)' }}>
              <div className="flex flex-col h-full">
                <span className="pop w-12 h-12 rounded-[14px] bg-cyan-700 text-white grid place-items-center shadow-[0_8px_20px_rgba(14,116,144,.35)]" style={{ '--d': '420ms' }}>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" /></svg>
                </span>
                <h3 className="mt-5 font-jakarta text-[26px] md:text-[30px] font-extrabold tracking-[-0.03em] leading-tight text-slate-900"><span data-count={FICHES_DATA.length} className="tabular-nums">{FICHES_DATA.length}</span> fiches en accès libre</h3>
                <p className="mt-2 text-[15px] text-slate-600 leading-relaxed flex-1">Synthétiques et illustrées, sur les 9 UE. Les cours complets sont inclus dans Premium.</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-bold text-cyan-800">Parcourir les fiches <ArrowIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" /></span>
              </div>
              <div className="relative h-[262px]" aria-hidden="true">
                {FICHE_SAMPLES.map((f, j) => {
                  const s = SUBJECT_LIST.find((x) => x.id === f.s);
                  return (
                    <div key={f.s} className="seq absolute w-[74%] rounded-[18px] bg-white p-4 shadow-[0_14px_34px_-16px_rgba(15,23,42,.35)]"
                      style={{ left: `${j * 13}%`, top: `${j * 72}px`, transform: `rotate(${(j - 1) * 2}deg)`, zIndex: j, '--d': `${380 + j * 110}ms` }}>
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-[9px] grid place-items-center" style={{ background: `rgba(${s.rgb},.12)`, color: `rgb(${s.rgb})` }}><SubjectLogo id={s.id} size={14} /></span>
                        <span className="text-[11px] font-extrabold uppercase tracking-[0.06em]" style={{ color: `rgb(${s.rgb})` }}>{s.name}</span>
                      </div>
                      <p className="m-0 mt-2.5 text-[14px] font-bold text-slate-900 leading-snug truncate">{f.t}</p>
                      <div className="mt-3 flex flex-col gap-1.5">
                        <span className="h-1.5 rounded-full bg-slate-100 w-full" /><span className="h-1.5 rounded-full bg-slate-100 w-[82%]" /><span className="h-1.5 rounded-full w-[55%]" style={{ background: `rgba(${s.rgb},.25)` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Link>
          </div>

        </div>
      </section>

      {/* ================================================================
          QUESTION DU JOUR — outil gratuit, sans inscription
      ================================================================ */}
      <section id="question-du-jour" className="relative py-20 md:py-28 bg-slate-50 border-t border-slate-100 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(45% 60% at 80% 50%, rgba(79,70,229,.08), transparent 70%), radial-gradient(35% 50% at 10% 20%, rgba(5,150,105,.08), transparent 70%)' }} />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 grid md:grid-cols-[0.9fr_1.1fr] gap-12 md:gap-16 items-center">
          <div data-reveal="words">
            <p className="seq m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-emerald-600">Gratuit · sans inscription</p>
            <h2 className="mt-3 font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-[1.08] text-slate-900"><Words lines="Une question de concours chaque jour." /></h2>
            <p className="seq mt-4 text-[17px] text-slate-500 leading-relaxed" style={{ '--d': '380ms' }}>Trente secondes pour savoir où tu en es. Nouvelle question à minuit, correction immédiate.</p>
            <ul className="m-0 mt-7 p-0 list-none flex flex-col gap-3">
              {[
                ['Une matière différente selon les jours', '79,70,229', 'M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z'],
                ['La correction expliquée, tout de suite', '5,150,105', 'M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
                ['Sans compte, sans rien installer', '217,119,6', 'M13.5 10.5V6.75a4.5 4.5 0 1 1 9 0v3.75M3.75 21.75h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H3.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z'],
              ].map(([t, rgb, d], i) => (
                <li key={t} className="seq flex items-center gap-3 text-[15px] font-semibold text-slate-700" style={{ '--d': `${480 + i * 90}ms` }}>
                  <span className="pop w-9 h-9 shrink-0 rounded-[11px] grid place-items-center" style={{ background: `rgba(${rgb},.12)`, color: `rgb(${rgb})`, '--d': `${520 + i * 90}ms` }}>
                    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div data-reveal="right" data-reveal-delay="2"><QuestionDuJour /></div>
        </div>
      </section>

      {/* ================================================================
          FAQ — courte, sans script
      ================================================================ */}
      <section id="faq" className="py-20 md:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h2 data-reveal="words" className="font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] text-slate-900 text-center"><Words lines="Questions fréquentes" /></h2>
          <div className="mt-10 flex flex-col gap-2.5">
            {FAQ.map(([q, a], i) => (
              <details key={q} data-reveal data-reveal-delay={Math.min(i + 1, 6)} className="group rounded-[20px] bg-slate-50 px-5 sm:px-6 open:bg-white open:shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)] transition-colors">
                <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="text-[15.5px] font-bold text-slate-900">{q}</span>
                  <span className="w-8 h-8 rounded-full bg-white grid place-items-center shrink-0 transition-transform group-open:rotate-45" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }} aria-hidden="true">
                    <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                  </span>
                </summary>
                <p className="m-0 pb-5 -mt-1 text-[15px] text-slate-600 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================
          CTA FINAL
      ================================================================ */}
      <section id="tarifs" className="px-4 sm:px-6 pb-20 md:pb-28 pt-4 bg-white">
        <div data-reveal="grow" className="max-w-6xl mx-auto rounded-[32px] bg-[#141414] px-6 py-16 md:py-20 text-center relative overflow-hidden">
          <div className="glow absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[320px] bg-indigo-600/25 rounded-full blur-[110px] pointer-events-none" aria-hidden="true" />
          <div className="relative">
            <h2 className="font-jakarta text-[34px] md:text-[52px] font-extrabold tracking-[-0.035em] leading-[1.05] text-white"><Words lines="Commence avec ton premier cours." /></h2>
            <p className="seq mt-4 text-[17px] text-white/60 max-w-lg mx-auto leading-relaxed" style={{ '--d': '450ms' }}>Importe-le, fais ta première série de QCM, et garde tes fiches mémo pour le jour J.</p>
            <div className="seq mt-8 flex flex-col sm:flex-row gap-3 justify-center" style={{ '--d': '600ms' }}>
              <Link href="/inscription" className="group inline-flex items-center justify-center gap-2 h-[52px] px-7 bg-white text-slate-900 font-semibold rounded-full hover:bg-slate-100 transition-colors">
                Commencer gratuitement <ArrowIcon className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link href="/tarifs" className="inline-flex items-center justify-center h-[52px] px-7 border border-white/20 text-white font-semibold rounded-full hover:bg-white/10 transition-colors">
                Voir les tarifs
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-white/50">
              <span className="inline-flex items-center gap-1.5"><CheckIcon className="w-4 h-4 text-emerald-400" /> 50 QCM gratuits par jour</span>
              <span className="inline-flex items-center gap-1.5"><CheckIcon className="w-4 h-4 text-emerald-400" /> Sans carte bancaire</span>
              <span className="inline-flex items-center gap-1.5"><CheckIcon className="w-4 h-4 text-emerald-400" /> Sans engagement</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* « Dans le détail » : ce que « Mes cours » fait vraiment, colonne par colonne */
const COURS_DETAILS = [
  {
    k: 'Lire', c: '#4f46e5', t: 'Ton cours, remis au propre',
    items: [
      ['Photos ou PDF.', 'Jusqu’à 12 pages d’un coup, prises avec ton téléphone ou exportées de ta fac.'],
      ['Mot pour mot.', 'Le texte de ton prof est retranscrit fidèlement, sans résumé ni ajout.'],
      ['Mis en forme.', 'Titres, listes, mots importants en gras et schémas recadrés à leur place.'],
      ['Facile à parcourir.', 'Un sommaire cliquable pour sauter d’une partie à l’autre, sur ordi comme sur téléphone.'],
    ],
  },
  {
    k: 'S’entraîner', c: '#7c3aed', t: 'Des QCM sur ce que tu as vraiment appris',
    items: [
      ['À ton rythme.', 'Tout le cours ou une seule partie, et le nombre de questions que tu veux.'],
      ['Format concours.', 'Une ou plusieurs bonnes réponses, notées au barème, avec ta note sur 20.'],
      ['Corrigés par ton cours.', 'Chaque réponse cite le passage du cours qui la justifie.'],
      ['Tes erreurs d’abord.', 'Revois seulement les questions ratées, puis relance une série.'],
    ],
  },
  {
    k: 'Retenir', c: '#0d9488', t: 'Des fiches mémo pour fixer l’essentiel',
    items: [
      ['Une fiche par partie.', 'L’essentiel, les définitions, les chiffres clés et les pièges classiques.'],
      ['Mode « Se tester ».', 'Les réponses sont cachées : tu les révèles une à une pour vérifier que tu sais.'],
      ['En PDF.', 'Télécharge tes fiches pour les relire hors ligne ou les imprimer.'],
      ['À ta main.', 'Une fiche ne te convient pas ? Recrée-la en un clic.'],
    ],
  },
];

const FAQ = [
  ['Comment marche « Mes cours » ?', 'Tu prends ton cours en photo (jusqu’à 12 pages à la fois) ou tu déposes un PDF. Il est remis au propre mot pour mot, avec ses schémas. Tu peux ensuite le relire, t’entraîner en QCM et générer ses fiches mémo, rédigés uniquement à partir de son contenu.'],
  ['Qu’est-ce qui est gratuit ?', '50 QCM corrigés par jour, toutes les fiches de révision et un cours importé, sans limite de temps ni carte bancaire. Les cours complets, les examens blancs et les QCM illimités sont réservés à Premium : 19,99 € par mois, ou 9,99 € par mois en annuel.'],
  ['Combien de cours puis-je importer ?', 'Ton premier cours est offert avec le plan gratuit. Avec Premium, tu peux en garder jusqu’à 70.'],
  ['La plateforme est-elle adaptée à ma fac ?', 'Oui. Le programme couvre le tronc commun des 9 UE de PASS et de LAS, et les règles de 33 facultés (barème, épreuves, coefficients, note-seuil) sont détaillées sur la page Facultés.'],
  ['Quelle différence entre PASS et LAS ?', 'Le PASS est une année centrée sur la santé, sans redoublement possible. La LAS est une licence avec une option santé, qui permet de candidater deux fois. Les deux mènent aux mêmes filières : médecine, pharmacie, maïeutique, odontologie et kinésithérapie.'],
  ['Comment fonctionnent les révisions « À consolider » ?', 'Chaque question ratée rejoint ta pile « À consolider ». Tu la rejoues en sessions courtes, et elle en sort quand tu y réponds juste : c’est la répétition espacée.'],
];

/* ============================================================
   MINI-ÉCRANS « Mes cours » — même langage que le tableau de bord
============================================================ */
const V = '124,58,237';

function MockImport() {
  const parts = ['I. Préambule', 'II. Position anatomique', 'III. Les plans', 'IV. Les mouvements'];
  return (
    <div className="h-full flex flex-col gap-2.5">
      <div className="rounded-[16px] bg-white p-3.5 flex items-center gap-3" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }}>
        <span className="w-9 h-9 rounded-[11px] grid place-items-center text-white shrink-0" style={{ background: `rgb(${V})` }}>
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" /></svg>
        </span>
        <div className="min-w-0">
          <p className="m-0 text-[13px] font-extrabold text-slate-900 truncate">Anatomie générale</p>
          <p className="m-0 text-[11px] text-slate-500">Photos · 8 pages · remis au propre</p>
        </div>
        <span className="pop ml-auto w-6 h-6 rounded-full bg-emerald-500 text-white grid place-items-center shrink-0" style={{ '--d': '900ms' }}><CheckIcon className="w-3.5 h-3.5 text-white" /></span>
      </div>
      <div className="rounded-[16px] bg-white p-3.5 flex-1" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }}>
        <p className="m-0 text-[10px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${V})` }}>Sommaire</p>
        <div className="mt-2 flex flex-col gap-1">
          {parts.map((t, i) => (
            <span key={t} className="seq rounded-[9px] px-2 py-1.5 text-[11.5px] font-semibold flex items-center gap-2" style={{ '--d': `${450 + i * 110}ms`, ...(i === 1 ? { background: `rgba(${V},.09)`, color: `rgb(${V})` } : { color: '#45454d' }) }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: i <= 1 ? `rgb(${V})` : '#d4d4d8' }} />{t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MockCoursQcm() {
  const opts = [['A', 'Est vertical, parallèle au front', 'good'], ['B', 'Sépare la droite de la gauche', 'off'], ['C', 'Réalise une coupe antéro-postérieure', 'good']];
  return (
    <div className="h-full rounded-[16px] bg-white p-3.5 flex flex-col" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }}>
      <div className="flex gap-[3px]">{[1, 1, 0.5, 0, 0, 0].map((v, i) => <span key={i} className="anim-bar flex-1 h-1.5 rounded-full" style={{ transitionDelay: `${400 + i * 90}ms`, background: v === 1 ? '#059669' : v ? `rgba(${V},.55)` : 'rgba(0,0,0,.08)' }} />)}</div>
      <p className="m-0 mt-2.5 text-[10px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${V})` }}>III. Les plans</p>
      <p className="m-0 mt-1 text-[13px] font-extrabold text-slate-900 leading-snug">Le plan frontal (ou coronal) :</p>
      <div className="mt-2 flex flex-col gap-1">
        {opts.map(([l, t, st], i) => (
          <span key={l} className="seq rounded-[11px] px-2.5 py-1.5 flex items-center gap-2 text-[11px]" style={{ '--d': `${550 + i * 120}ms`, ...(st === 'good' ? { background: 'rgba(5,150,105,.07)', boxShadow: 'inset 0 0 0 1.5px rgba(5,150,105,.5)', color: '#065f46', fontWeight: 600 } : { boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)', color: '#6b6b73' }) }}>
            <span className="w-5 h-5 rounded-[6px] grid place-items-center text-[10px] font-extrabold shrink-0" style={st === 'good' ? { background: '#059669', color: '#fff' } : { background: 'hsl(0 0% 95%)' }}>{st === 'good' ? <CheckIcon className="w-3 h-3 text-white" /> : l}</span>
            <span className="truncate">{t}</span>
          </span>
        ))}
      </div>
      <p className="seq m-0 mt-auto pt-2 rounded-[11px] px-2.5 pb-2 text-[10.5px] leading-snug text-slate-700" style={{ background: 'rgba(5,150,105,.07)', '--d': '950ms' }}><strong className="text-slate-900">Ton cours :</strong> le plan frontal est parallèle au front.</p>
    </div>
  );
}

function MockFicheMemo() {
  return (
    <div className="h-full rounded-[16px] bg-white p-3.5 flex flex-col gap-2.5" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }}>
      <div>
        <p className="m-0 text-[10px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${V})` }}>Fiche 03</p>
        <p className="m-0 mt-0.5 text-[14px] font-extrabold text-slate-900">Les plans</p>
        <span className="anim-bar block mt-1.5 w-6 h-[3px] rounded-full" style={{ background: `rgb(${V})` }} />
      </div>
      <div className="flex flex-col gap-1.5 text-[11px] text-slate-700 leading-snug">
        <span className="seq flex gap-2" style={{ '--d': '500ms' }}><span className="mt-[5px] w-1 h-1 rounded-full shrink-0" style={{ background: `rgb(${V})` }} /><span>Le <strong className="text-slate-900">plan sagittal</strong> sépare la droite et la gauche.</span></span>
        <span className="seq flex gap-2" style={{ '--d': '620ms' }}><span className="mt-[5px] w-1 h-1 rounded-full shrink-0" style={{ background: `rgb(${V})` }} /><span>Les coupes sont vues <span className="rounded px-6" style={{ background: `rgba(${V},.14)` }} /> .</span></span>
      </div>
      <div className="seq grid grid-cols-2 gap-1.5" style={{ '--d': '760ms' }}>
        <span className="rounded-[10px] px-2 py-1.5 text-[10.5px] text-slate-700" style={{ background: `rgba(${V},.06)`, boxShadow: `inset 0 0 0 1px rgba(${V},.14)` }}><strong className="text-slate-900">3 plans</strong> de référence</span>
        <span className="rounded-[10px] px-2 py-1.5 text-[10.5px] text-slate-700" style={{ background: `rgba(${V},.06)`, boxShadow: `inset 0 0 0 1px rgba(${V},.14)` }}><strong className="text-slate-900">1 axe</strong> du corps</span>
      </div>
      <p className="pop m-0 mt-auto rounded-[11px] px-2.5 py-2 text-[10.5px] leading-snug origin-left" style={{ background: 'rgba(217,119,6,.08)', color: '#78350f', '--d': '900ms' }}><strong>Piège :</strong> en France, on dessine le côté droit.</p>
    </div>
  );
}
