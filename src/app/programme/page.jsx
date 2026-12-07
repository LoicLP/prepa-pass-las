import Link from 'next/link';
import { PROGRAMME_DATA } from '@/data/programme';
import { FICHES_DATA } from '@/data/fiches';
import { FAC_EXAMS } from '@/data/facExams';
import { subjectById, SubjectLogo } from '@/app/dashboard/subjectStyle';
import { FREE_DAILY_QCM } from '@/lib/promo';

export const metadata = {
  title: 'Programme PASS/LAS : les 9 UE du tronc commun',
  description: 'Les 9 UE du tronc commun PASS/LAS : anatomie, chimie et biochimie, biologie cellulaire, biostatistiques, biophysique, SSH, physiologie, médicament, histologie et embryologie. Thèmes, coefficients et volumes horaires indicatifs.',
  alternates: { canonical: '/programme' },
};

/* Facs dont les épreuves sont renseignées, et nombre de ces facs qui ont chaque UE au programme. */
const FACS_WITH_EXAMS = Object.values(FAC_EXAMS).filter((f) => f.exams?.length);
const facsFor = (subject) => FACS_WITH_EXAMS.filter((f) => f.exams.some((e) => e.subject === subject)).length;
const fichesFor = (subject) => FICHES_DATA.filter((f) => f.subject === subject).length;

const Arrow = () => (
  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
);

export default function ProgrammePage() {
  const nFacs = FACS_WITH_EXAMS.length;
  const ues = PROGRAMME_DATA.map((ue) => ({ ...ue, rgb: subjectById(ue.id)?.rgb || '79,70,229', facs: facsFor(ue.id), fiches: fichesFor(ue.id) }));

  return (
    <>
      <section className="relative pt-28 pb-16 md:pt-36 md:pb-24 bg-white overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[560px] pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(55% 70% at 88% 0%, rgba(5,150,105,.09), transparent 70%), radial-gradient(50% 60% at 8% 8%, rgba(79,70,229,.10), transparent 70%), radial-gradient(40% 50% at 55% 28%, rgba(225,29,72,.06), transparent 70%)' }} />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6">
          {/* En-tête */}
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Programme</p>
          <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-slate-900">Le tronc commun,<br className="hidden sm:block" /> UE par UE.</h1>
          <p className="mt-4 text-[17px] text-slate-500 leading-relaxed max-w-2xl">Les 9 unités d&rsquo;enseignement de la première année de santé : ce qu&rsquo;on y apprend, les grands thèmes, et dans combien de facs elles tombent au concours.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {[
              ['9 UE', '79,70,229'],
              [`${FICHES_DATA.length} fiches de révision`, '5,150,105'],
              [`épreuves de ${nFacs} facs étudiées`, '8,145,178'],
            ].map(([t, rgb]) => (
              <span key={t} className="inline-flex items-center h-8 px-3.5 rounded-full text-[13px] font-bold" style={{ background: `rgba(${rgb},.09)`, color: `rgb(${rgb})` }}>{t}</span>
            ))}
          </div>

          {/* Sommaire : les 9 UE */}
          <nav aria-label="Les 9 UE" className="mt-10 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {ues.map((ue) => (
              <a key={ue.id} href={`#ue-${ue.id}`} className="group flex items-center gap-2.5 sm:gap-3 rounded-[18px] bg-white p-2.5 sm:p-3 sm:pr-4 transition-transform hover:-translate-y-0.5" style={{ boxShadow: `inset 0 0 0 1px rgba(${ue.rgb},.18)`, background: `linear-gradient(135deg, rgba(${ue.rgb},.07), #fff 70%)` }}>
                <span className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-[10px] sm:rounded-[12px] flex items-center justify-center" style={{ background: `rgba(${ue.rgb},.12)`, color: `rgb(${ue.rgb})` }}><SubjectLogo id={ue.id} size={19} /></span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] sm:text-[14.5px] font-bold text-slate-900 leading-tight [overflow-wrap:anywhere]">{ue.name}</span>
                  <span className="block mt-0.5 text-[12px] text-slate-500">{ue.facs}/{nFacs} facs</span>
                </span>
              </a>
            ))}
          </nav>

          {/* Avertissement : chiffres indicatifs */}
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-[18px] bg-amber-50/70 px-5 py-4" style={{ boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.18)' }}>
            <p className="m-0 flex-1 text-[14px] text-slate-600 leading-relaxed"><strong className="text-slate-900">Coefficients et volumes horaires : des ordres de grandeur.</strong>{' '}Chaque fac fixe les siens, et certaines n&rsquo;ont pas toutes les UE au programme.</p>
            <Link href="/facs" className="shrink-0 inline-flex items-center gap-1.5 text-[14px] font-bold text-amber-700 hover:text-amber-800">Voir ceux de ta fac <Arrow /></Link>
          </div>

          {/* Les UE */}
          <div className="mt-14 space-y-5">
            {ues.map((ue, i) => (
              <article key={ue.id} id={`ue-${ue.id}`} className="scroll-mt-28 rounded-[28px] bg-white p-6 md:p-8" style={{ boxShadow: `inset 0 0 0 1px rgba(${ue.rgb},.16), 0 1px 2px rgba(15,23,42,.03)` }}>
                <div className="flex items-start gap-4">
                  <span className="w-14 h-14 shrink-0 rounded-[16px] flex items-center justify-center" style={{ background: `rgba(${ue.rgb},.11)`, color: `rgb(${ue.rgb})` }}><SubjectLogo id={ue.id} size={26} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em]" style={{ color: `rgb(${ue.rgb})` }}>UE {i + 1}</p>
                    <h2 className="m-0 mt-1 font-jakarta text-[24px] md:text-[28px] font-extrabold tracking-[-0.025em] leading-tight text-slate-900">{ue.name}</h2>
                  </div>
                </div>

                <p className="mt-4 mb-0 text-[15.5px] text-slate-600 leading-relaxed max-w-3xl">{ue.description}</p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {[
                    `Au programme de ${ue.facs} facs sur ${nFacs}`,
                    `Coeff. ≈ ${ue.coeff}`,
                    `≈ ${ue.hours} h de cours`,
                    `${ue.fiches} fiche${ue.fiches > 1 ? 's' : ''}`,
                  ].map((t) => (
                    <span key={t} className="inline-flex items-center h-7 px-3 rounded-full bg-slate-50 text-[12.5px] font-semibold text-slate-600" style={{ boxShadow: 'inset 0 0 0 1px rgba(15,23,42,.06)' }}>{t}</span>
                  ))}
                </div>

                <div className="mt-6 rounded-[20px] p-5" style={{ background: `rgba(${ue.rgb},.05)` }}>
                  <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-slate-500">Thèmes abordés</p>
                  <ul className="m-0 mt-3 p-0 list-none grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
                    {ue.topics.map((t) => (
                      <li key={t} className="flex items-start gap-2.5 text-[14.5px] text-slate-700 leading-snug">
                        <span className="mt-[7px] w-1.5 h-1.5 shrink-0 rounded-full" style={{ background: `rgb(${ue.rgb})` }} />
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap gap-2">
                  <Link href={`/qcm?ue=${ue.id}`} className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-[#141414] text-white text-[14px] font-bold hover:bg-black/80 transition-colors">
                    S&rsquo;entraîner en {ue.name} <Arrow />
                  </Link>
                  <Link href="/fiches" className="inline-flex items-center h-11 px-5 rounded-full text-[14px] font-bold transition-colors" style={{ background: `rgba(${ue.rgb},.09)`, color: `rgb(${ue.rgb})` }}>
                    Voir les fiches
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {/* Bandeau final */}
          <div className="mt-14 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[24px] px-6 py-5" style={{ background: 'linear-gradient(100deg, rgba(79,70,229,.10), rgba(124,58,237,.08) 55%, rgba(8,145,178,.08))', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.16)' }}>
            <div>
              <p className="m-0 font-jakarta text-[19px] font-extrabold tracking-[-0.02em] text-slate-900">Teste-toi sur chaque UE.</p>
              <p className="m-0 mt-1 text-[14.5px] text-slate-500">Gratuit, sans carte bancaire : {FREE_DAILY_QCM} QCM corrigés par jour.</p>
            </div>
            <Link href="/qcm" className="shrink-0 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-[#141414] text-white text-[14px] font-bold hover:bg-black/80 transition-colors">Commencer un QCM <Arrow /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
