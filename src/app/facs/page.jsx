import Link from 'next/link';
import { FACS, MCC } from '@/data/facs';
import { FAC_EXAMS, fmtMinutes } from '@/data/facExams';
import { SUBJECTS } from '@/data/subjects';
import { baremeById } from '@/lib/profile';
import { REGIONS } from '@/data/regions';

export const metadata = {
  title: 'Les facultés PASS/LAS : programme, barème, épreuves — 2026-2027',
  description: 'Pour chaque faculté de médecine : programme et UE, barème de notation des QCM, durée et format des épreuves, note-seuil, dates de partiels. D’après les MCC officielles, avec les sources.',
  alternates: { canonical: '/facs' },
};

const siteUrl = 'https://www.prepa-pass-las.fr';
const NO_PASS = { nice: 'LAS', caen: 'LAS', poitiers: 'LAS', reims: 'LAS', strasbourg: 'L1 SpS', upec: 'LSPS / LAS', angers: 'PluriPASS' };
const CONF = { officiel: ['MCC officielles', 'bg-emerald-50 text-emerald-700'], secondaire: ['prépa / tutorat', 'bg-amber-50 text-amber-700'], temoignage: ['témoignages', 'bg-amber-50 text-amber-700'] };
const subjName = (id) => SUBJECTS.find((s) => s.id === id)?.name || id;
const fmtDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/* Résumé structuré d'une fac, calculé à partir des données MCC et épreuves. */
function describe(f) {
  const m = MCC[f.id]; const ex = FAC_EXAMS[f.id]; const exams = ex?.exams || [];
  const b = m?.bareme ? baremeById(m.bareme) : null;
  const conf = m ? CONF[m.confidence] : null;
  const order = []; for (const e of exams) if (!order.includes(e.subject)) order.push(e.subject);
  const minutes = exams.map((e) => e.minutes).filter(Boolean);
  const questions = exams.map((e) => e.questions).filter(Boolean);
  const fm = ex?.formats || {};
  const particularites = [
    fm.propositions && fm.propositions !== 4 ? `${fm.propositions} propositions` : null,
    fm.itemF ? 'item F « toutes fausses »' : null,
    fm.qcd ? 'vrai / faux (QCD)' : null,
    Array.isArray(fm.qru) && fm.qru.length ? `réponse unique en ${fm.qru.map(subjName).join(', ')}` : null,
    Array.isArray(fm.qroc) && fm.qroc.length ? 'QROC' : null,
    Array.isArray(fm.toutOuRien) && fm.toutOuRien.length ? `tout ou rien en ${fm.toutOuRien.map(subjName).join(', ')}` : null,
    exams.some((e) => /qr$/.test(e.format || '')) ? 'partie rédactionnelle' : null,
    ex?.threshold ? `note-seuil ${ex.threshold}/20` : null,
  ].filter(Boolean);
  return { m, b, conf, order, minutes, questions, particularites, dates: ex?.dates || null, exams };
}

import FacsList from './FacsList';

const SHORT_BAREME = { differences: 'Dégressif 1 · 0,7 · 0,1', degressif: 'Dégressif 1 · 0,5 · 0,2', degressif75: 'Dégressif 1 · 0,75 · 0,5', degressif50: 'Dégressif 1 · 0,5 · 0', degressif80: 'Dégressif 1 · 0,8 · 0,25', item_02_01: '+0,2 / −0,1 par item', negatif: 'Points négatifs', tout_ou_rien: 'Tout ou rien', partiel: 'Points partiels' };
const CONF_LABEL = { officiel: 'MCC officielles', secondaire: 'prépa / tutorat', temoignage: 'témoignages' };

export default function FacsIndexPage() {
  const facs = FACS.filter((f) => f.id !== 'autre').sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const jsonLd = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Facultés PASS/LAS : programme, barème et épreuves', url: `${siteUrl}/facs`, itemListElement: facs.map((f, i) => ({ '@type': 'ListItem', position: i + 1, url: `${siteUrl}/facs/${f.id}`, name: f.name })) };

  // Données plates pour la liste cliente
  const rows = facs.map((f) => {
    const d = describe(f);
    return {
      id: f.id, name: f.name, short: f.name.replace(/^Université (de |d’|d')?/i, ''), city: f.city || '', voie: NO_PASS[f.id] || 'PASS',
      conf: d.m ? d.m.confidence : null, confLabel: d.m ? CONF_LABEL[d.m.confidence] : 'non documentée',
      bareme: d.b ? (SHORT_BAREME[d.b.id] || d.b.label) : null,
      epreuves: d.minutes.length ? `${d.minutes.length} épreuve${d.minutes.length > 1 ? 's' : ''} · ${fmtMinutes(Math.min(...d.minutes))}${Math.max(...d.minutes) !== Math.min(...d.minutes) ? ` à ${fmtMinutes(Math.max(...d.minutes))}` : ''}` : null,
      ue: d.order.length, partiels: d.dates?.s1 ? fmtDate(d.dates.s1) : null,
      region: (REGIONS.find((r) => r.ids.includes(f.id)) || REGIONS[REGIONS.length - 1]).id,
    };
  });

  const nOfficiel = rows.filter((f) => f.conf === 'officiel').length;
  const nBareme = rows.filter((f) => f.bareme).length;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="relative pt-28 pb-16 md:pt-36 md:pb-24 bg-white overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[520px] pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(60% 70% at 85% 0%, rgba(124,58,237,.10), transparent 70%), radial-gradient(50% 60% at 10% 10%, rgba(8,145,178,.09), transparent 70%), radial-gradient(40% 50% at 55% 30%, rgba(245,158,11,.07), transparent 70%)' }} />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6">
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Facultés</p>
          <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-slate-900">Ta fac, ses règles.</h1>
          <p className="mt-4 text-[17px] text-slate-500 leading-relaxed max-w-2xl">Comment tes QCM sont notés, combien de temps durent les épreuves, quand tombent les partiels. Pour {facs.length} facultés, d&rsquo;après ce qu&rsquo;elles publient, avec la source.</p>
          <div className="mt-6 mb-8 flex flex-wrap gap-2">
            {[
              [`${facs.length} facultés`, '79,70,229'],
              [`${nBareme} barèmes détaillés`, '8,145,178'],
              [`${nOfficiel} d’après les MCC officielles`, '5,150,105'],
            ].map(([t, rgb]) => (
              <span key={t} className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-[13px] font-bold" style={{ background: `rgba(${rgb},.09)`, color: `rgb(${rgb})` }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: `rgb(${rgb})` }} />{t}
              </span>
            ))}
          </div>

          <FacsList facs={rows} regions={REGIONS.map(({ id, name, color }) => ({ id, name, color }))} />

          <p className="mt-6 text-[12.5px] text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> MCC officielles de l&rsquo;université</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> prépa, tutorat ou témoignages : à confirmer</span>
          </p>

          <div className="mt-14 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[24px] px-6 py-5" style={{ background: 'linear-gradient(100deg, rgba(79,70,229,.10), rgba(124,58,237,.08) 55%, rgba(8,145,178,.08))', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.16)' }}>
            <p className="m-0 text-[15px] text-slate-600"><strong className="text-slate-900">Entraîne-toi sur les 9 UE.</strong>{' '}QCM, examens blancs et tes propres cours.</p>
            <Link href="/inscription" className="shrink-0 inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#141414] text-white text-[14px] font-bold hover:bg-black/80 transition-colors">Créer mon compte</Link>
          </div>
        </div>
      </section>
    </>
  );
}
