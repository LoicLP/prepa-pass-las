import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FACS, MCC, facById } from '@/data/facs';
import { FAC_EXAMS, fmtMinutes } from '@/data/facExams';
import { SUBJECTS } from '@/data/subjects';
import { baremeById } from '@/lib/profile';
import { strategyFor, SCALES } from '@/lib/bareme';
import { facStats } from '@/lib/facStats';
import { regionOf } from '@/data/regions';

const siteUrl = 'https://www.prepa-pass-las.fr';
export const revalidate = 3600;

export async function generateStaticParams() {
  return FACS.filter((f) => f.id !== 'autre').map((f) => ({ id: f.id }));
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const f = facById(id); if (!f || id === 'autre') return {};
  const m = MCC[id]; const b = m?.bareme ? baremeById(m.bareme) : null;
  const title = `Barème des QCM PASS à ${f.name} : notation, épreuves, dates`;
  const description = b
    ? `À ${f.name}, les QCM sont notés « ${b.label.toLowerCase()} » (${b.desc.toLowerCase()}) d’après ${m.confidence === 'officiel' ? 'les MCC officielles' : 'les sources étudiantes'} ${m.year}. Épreuves, durées, coefficients et dates des partiels.`
    : `Format des épreuves PASS/LAS à ${f.name} d’après les MCC ${m?.year || '2025-2026'} : durées, coefficients, dates. Le barème des QCM n’est pas publié : voici ce qu’on sait.`;
  return { title, description, alternates: { canonical: `/facs/${id}` }, openGraph: { title, description, url: `${siteUrl}/facs/${id}` } };
}

const NO_PASS = { nice: 'LAS', caen: 'LAS', poitiers: 'LAS', reims: 'LAS', strasbourg: 'L1 SpS', upec: 'LSPS / LAS', angers: 'PluriPASS' };
const CONF = { officiel: ['MCC officielles', '5,150,105'], secondaire: ['sources non officielles (prépa, tutorat)', '217,119,6'], temoignage: ['témoignages d’étudiants', '217,119,6'] };
const FORMAT_LABEL = { qcm: 'QCM', qru: 'QRU · réponse unique', 'qcm+qr': 'QCM + rédactionnel', 'qcm+qroc': 'QCM + QROC', qroc: 'QROC' };
const ACCENT = { indigo: '#4f46e5', emerald: '#059669', violet: '#7c3aed', cyan: '#0891b2', amber: '#d97706', rose: '#e11d48', sky: '#0284c7', teal: '#0d9488', fuchsia: '#c026d3' };
const fmtDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const fr = (n) => String(n).replace('.', ',');

/* Exemple chiffré d'une question à 5 propositions selon le barème : ce que rapporte 0, 1, 2 ou 3 erreurs. */
function baremeExample(id) {
  if (SCALES[id]) return [0, 1, 2, 3].map((k) => ({ k, v: fr(SCALES[id][k] ?? 0) }));
  if (id === 'partiel') return [0, 1, 2, 3].map((k) => ({ k, v: fr(Math.round(((5 - k) / 5) * 100) / 100) }));
  if (id === 'negatif') return [0, 1, 2, 3].map((k) => ({ k, v: fr(Math.max(0, Math.round(((5 - 2 * k) / 5) * 100) / 100)) }));
  if (id === 'item_02_01') return [0, 1, 2, 3].map((k) => ({ k, v: fr(Math.max(0, Math.round(((2 * (5 - k) - k) / 10) * 100) / 100)) }));
  if (id === 'tout_ou_rien') return [0, 1, 2, 3].map((k) => ({ k, v: k === 0 ? '1' : '0' }));
  return null;
}

export default async function FacPage({ params }) {
  const { id } = await params;
  const f = facById(id); if (!f || id === 'autre') notFound();
  const m = MCC[id] || null; const b = m?.bareme ? baremeById(m.bareme) : null;
  const ex = FAC_EXAMS[id] || null; const exams = ex?.exams || [];
  const strat = b ? strategyFor(b.id) : null;
  const example = b ? baremeExample(b.id) : null;
  let stats = null; try { stats = await facStats(id); } catch {}
  const confirmed = b && stats?.votes?.[b.id] ? stats.votes[b.id] : 0;
  const subj = (sid) => SUBJECTS.find((s) => s.id === sid);
  const subjName = (sid) => subj(sid)?.name || sid;
  const region = regionOf(id);
  const RC = region.color;
  const sameRegion = region.ids.filter((x) => x !== id).map(facById).filter(Boolean);
  const others = [...sameRegion, ...FACS.filter((x) => x.id !== id && x.id !== 'autre' && !region.ids.includes(x.id) && MCC[x.id]?.bareme)].slice(0, 10);
  const fmts = ex?.formats || {};
  const particularites = [
    fmts.propositions && fmts.propositions !== 4 && `QCM à ${fmts.propositions} propositions`,
    fmts.itemF && 'un item « toutes les propositions précédentes sont fausses »',
    fmts.qcd && 'des questions vrai/faux (QCD)',
    Array.isArray(fmts.qru) && fmts.qru.length > 0 && `réponse unique en ${fmts.qru.map(subjName).join(' et ')}`,
    Array.isArray(fmts.qroc) && fmts.qroc.length > 0 && `des QROC en ${fmts.qroc.map(subjName).join(', ')}`,
    Array.isArray(fmts.toutOuRien) && fmts.toutOuRien.length > 0 && `tout ou rien en ${fmts.toutOuRien.map(subjName).join(', ')}`,
  ].filter(Boolean);
  const minutes = exams.map((e) => e.minutes).filter(Boolean);
  const ueIds = [...new Set(exams.map((e) => e.subject))];
  const voie = NO_PASS[id] || 'PASS';
  const shortName = f.name.replace(/^Université (de |d’|d')?/i, '');
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Article', headline: `Barème des QCM PASS à ${f.name}`, url: `${siteUrl}/facs/${id}`, about: { '@type': 'CollegeOrUniversity', name: f.name, address: f.city }, ...(m ? { citation: m.source } : {}) };

  const exMax = example ? Math.max(...example.map((e) => parseFloat(e.v.replace(',', '.')) || 0), 1) : 1;
  const card = 'rounded-[28px] bg-white p-6 md:p-8';
  const ring = { boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.07)' };
  const Kicker = ({ children, color = RC }) => <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em]" style={{ color }}>{children}</p>;
  const H2 = ({ children }) => <h2 className="mt-2 font-jakarta text-[26px] md:text-[32px] font-extrabold tracking-[-0.03em] leading-[1.1] text-slate-900">{children}</h2>;

  const brief = [
    { label: 'Notation', value: b ? b.label : 'Non publiée', sub: b ? (confirmed > 0 ? `Confirmée par ${confirmed} étudiant${confirmed > 1 ? 's' : ''}` : (b.id === 'negatif' ? 'Points négatifs' : 'Jamais négatif')) : 'À vérifier sur l’intranet', icon: 'M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
    { label: 'Programme', value: ueIds.length ? `${ueIds.length} UE` : 'Tronc commun', sub: ueIds.length ? ueIds.slice(0, 3).map(subjName).join(', ') + (ueIds.length > 3 ? '…' : '') : 'Maquette non publiée', icon: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25' },
    { label: 'Épreuves', value: minutes.length ? `${fmtMinutes(Math.min(...minutes))}${Math.max(...minutes) !== Math.min(...minutes) ? ` à ${fmtMinutes(Math.max(...minutes))}` : ''}` : 'Durées non publiées', sub: minutes.length ? `${exams.length} épreuve${exams.length > 1 ? 's' : ''}${ex?.threshold ? ` · note-seuil ${ex.threshold}/20` : ''}` : (ex?.threshold ? `Note-seuil ${ex.threshold}/20` : null), icon: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
    { label: 'Partiels', value: ex?.dates?.s1 ? `S1 · ${fmtShort(ex.dates.s1)}` : 'Dates non publiées', sub: ex?.dates?.s2 ? `S2 · ${fmtShort(ex.dates.s2)}${ex.dates.approx ? ' · à confirmer' : ''}` : (ex?.dates?.s1 && ex.dates.approx ? 'À confirmer' : null), icon: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5' },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ====== EN-TÊTE ====== */}
      <section className="relative pt-28 pb-10 md:pt-36 md:pb-14 bg-white overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[460px] pointer-events-none" aria-hidden="true" style={{ background: `radial-gradient(55% 70% at 85% 0%, ${RC}1f, transparent 70%), radial-gradient(45% 60% at 5% 15%, rgba(79,70,229,.08), transparent 70%)` }} />
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6">
          <Link href="/facs" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-[13px] font-bold text-slate-600 hover:text-slate-900 transition-colors" style={ring}>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" /></svg>
            Toutes les facult&eacute;s
          </Link>
          <div className="mt-8"><Kicker>{region.name}</Kicker></div>
          <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-slate-900">{f.name}</h1>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center h-8 px-3.5 rounded-full bg-[#141414] text-white text-[13px] font-bold">{voie}</span>
            {f.city && (
              <span className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-[13px] font-bold" style={{ background: `${RC}14`, color: RC }}>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" /></svg>
                {f.city}
              </span>
            )}
            {m && (
              <span className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-[13px] font-bold" style={{ background: `rgba(${CONF[m.confidence][1]},.09)`, color: `rgb(${CONF[m.confidence][1]})` }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: `rgb(${CONF[m.confidence][1]})` }} />
                D&rsquo;apr&egrave;s les {CONF[m.confidence][0]} · {m.year}
              </span>
            )}
          </div>
          <p className="mt-6 text-[17px] md:text-[18px] text-slate-500 leading-relaxed max-w-2xl">
            {b
              ? <>Ici, une question de QCM vaut <strong className="text-slate-900">1 point sans erreur</strong>{example ? <>, <strong className="text-slate-900">{example[1].v}</strong>{' '}avec une seule erreur</> : null}. Voici comment on te note, ce que tu passes, et quand.</>
              : <>La facult&eacute; ne publie pas le d&eacute;tail de la notation des QCM. Voici ce qu&rsquo;on sait de ses &eacute;preuves, et ce qu&rsquo;il te reste &agrave; v&eacute;rifier sur ton intranet.</>}
          </p>
        </div>
      </section>

      <section className="pb-16 md:pb-24 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4">

          {/* ====== EN BREF ====== */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {brief.map((t) => (
              <div key={t.label} className="rounded-[22px] p-4 md:p-5" style={{ background: `linear-gradient(${RC}0d, ${RC}0d), #fff`, boxShadow: `inset 0 0 0 1px ${RC}26` }}>
                <span className="w-9 h-9 rounded-full bg-white grid place-items-center" style={{ color: RC }} aria-hidden="true">
                  <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d={t.icon} /></svg>
                </span>
                <p className="m-0 mt-3 text-[11.5px] font-extrabold uppercase tracking-[0.07em] text-slate-400">{t.label}</p>
                <p className="m-0 mt-1 font-jakarta text-[17px] md:text-[18px] font-extrabold tracking-[-0.015em] leading-tight text-slate-900">{t.value}</p>
                {t.sub && <p className="m-0 mt-1 text-[12.5px] text-slate-500 leading-snug">{t.sub}</p>}
              </div>
            ))}
          </div>

          {/* ====== NOTATION ====== */}
          <div className={card} style={ring}>
            <Kicker color="#4f46e5">Comment tes QCM sont not&eacute;s</Kicker>
            {b ? (
              <>
                <H2>{b.label}</H2>
                <p className="m-0 mt-2 text-[15.5px] text-slate-500 leading-relaxed">{b.desc}</p>

                {example && (
                  <div className="mt-7">
                    <p className="m-0 mb-3 text-[12.5px] font-bold text-slate-500">Sur une question &agrave; 5 propositions</p>
                    <div className="grid grid-cols-4 gap-2 sm:gap-3">
                      {example.map(({ k, v }) => {
                        const val = parseFloat(v.replace(',', '.')) || 0;
                        const col = k === 0 ? '5,150,105' : val === 0 ? '100,116,139' : val >= 0.5 ? '79,70,229' : '217,119,6';
                        return (
                          <div key={k} className="rounded-[18px] p-3 sm:p-4 flex flex-col" style={{ background: `rgba(${col},.07)`, boxShadow: `inset 0 0 0 1px rgba(${col},.16)` }}>
                            <span className="font-jakarta text-[22px] sm:text-[28px] font-extrabold tracking-[-0.03em] leading-none" style={{ color: `rgb(${col})` }}>{v}<span className="text-[13px] sm:text-[15px] font-bold ml-0.5">pt</span></span>
                            <span className="mt-3 h-1.5 rounded-full bg-white overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${(val / exMax) * 100}%`, background: `rgb(${col})` }} /></span>
                            <span className="mt-2 text-[11.5px] sm:text-[12.5px] font-semibold text-slate-500 leading-tight">{k === 0 ? 'sans erreur' : `${k} erreur${k > 1 ? 's' : ''}${k === 3 ? ' ou +' : ''}`}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {strat && (
                  <div className="mt-6 rounded-[22px] p-5 md:p-6" style={{ background: 'rgba(79,70,229,.06)', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.14)' }}>
                    <p className="m-0 font-jakarta text-[17px] font-extrabold tracking-[-0.015em] text-slate-900">{strat.title}</p>
                    <ul className="m-0 p-0 mt-3 list-none flex flex-col gap-2.5">
                      {strat.tips.map((t, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-[14.5px] text-slate-600 leading-relaxed">
                          <span className="mt-0.5 w-5 h-5 rounded-full bg-[#141414] text-white grid place-items-center shrink-0" aria-hidden="true"><svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg></span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <>
                <H2>Bar&egrave;me non publi&eacute;</H2>
                <p className="m-0 mt-2 text-[15.5px] text-slate-500 leading-relaxed">{m?.note || 'La faculté ne détaille pas la notation des QCM dans ses documents publics. Demande à ton tutorat ou vérifie les MCC sur ton intranet.'}</p>
              </>
            )}

            {m && (
              <details className="mt-6 group rounded-[18px] bg-slate-50 px-4 sm:px-5">
                <summary className="cursor-pointer select-none py-3.5 text-[13.5px] font-bold text-slate-700 list-none flex items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  Voir la source
                  <span className="w-7 h-7 rounded-full bg-white grid place-items-center transition-transform group-open:rotate-45" style={ring} aria-hidden="true"><svg className="w-3.5 h-3.5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg></span>
                </summary>
                <div className="pb-4">
                  <blockquote className="m-0 border-l-[3px] pl-4 text-[14px] text-slate-600 italic leading-relaxed" style={{ borderColor: `${RC}66` }}>« {m.quote} »</blockquote>
                  {b && m.note && <p className="m-0 mt-3 text-[13px] text-slate-500">{m.note}</p>}
                  <p className="m-0 mt-3 text-[12.5px] text-slate-400">Source&nbsp;: <a href={m.source} target="_blank" rel="noreferrer" className="font-bold text-slate-700 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-700">{m.sourceLabel}</a>. Les MCC changent chaque ann&eacute;e, v&eacute;rifie sur ton intranet.</p>
                </div>
              </details>
            )}
          </div>

          {/* ====== ÉPREUVES ====== */}
          {exams.length > 0 && (
            <div className={card} style={ring}>
              <Kicker color="#4f46e5">Ce que tu passes</Kicker>
              <H2>{`${ueIds.length} UE, ${exams.length} épreuve${exams.length > 1 ? 's' : ''}`}</H2>
              <p className="m-0 mt-2 text-[14.5px] text-slate-500">D&rsquo;apr&egrave;s les MCC {m?.year || '2025-2026'}. Indicatif, la maquette peut bouger d&rsquo;une ann&eacute;e sur l&rsquo;autre.</p>
              <ul className="m-0 p-0 mt-6 list-none flex flex-col gap-2">
                {exams.map((e, i) => {
                  const s2 = subj(e.subject); const col = ACCENT[s2?.color] || ACCENT.indigo;
                  const meta = [e.questions ? `${e.questions} QCM` : null, e.minutes ? fmtMinutes(e.minutes) : null, e.coeff ? `coef. ${e.coeff}` : null].filter(Boolean);
                  return (
                    <li key={i} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-[18px] px-4 py-3.5" style={{ background: `${col}0d` }}>
                      <span className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-1.5 self-stretch rounded-full shrink-0" style={{ background: col }} aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block text-[15px] font-bold text-slate-900 leading-tight">{e.label}</span>
                          <span className="block text-[12.5px] text-slate-500 mt-0.5">{s2?.name || e.subject}{e.format && e.format !== 'qcm' ? ` · ${FORMAT_LABEL[e.format] || e.format}` : ''}</span>
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-1.5 pl-[18px] sm:pl-0 shrink-0">
                        {meta.length ? meta.map((t) => <span key={t} className="inline-flex items-center h-7 px-2.5 rounded-full bg-white text-[12.5px] font-bold tabular-nums" style={{ color: col }}>{t}</span>) : <span className="text-[12.5px] text-slate-400">format non publi&eacute;</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {(particularites.length > 0 || ex?.threshold) && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {particularites.map((p) => <span key={p} className="inline-flex items-center h-8 px-3.5 rounded-full text-[13px] font-semibold text-slate-700 bg-slate-100">{p}</span>)}
                  {ex?.threshold && <span className="inline-flex items-center h-8 px-3.5 rounded-full text-[13px] font-bold" style={{ background: 'rgba(225,29,72,.08)', color: '#be123c' }}>Note-seuil {ex.threshold}/20 : &eacute;liminatoire en dessous</span>}
                </div>
              )}
            </div>
          )}

          {/* ====== PARTIELS ====== */}
          {ex?.dates && (ex.dates.s1 || ex.dates.s2) && (
            <div className={card} style={ring}>
              <Kicker color="#4f46e5">Quand</Kicker>
              <H2>Les partiels</H2>
              <p className="m-0 mt-2 text-[14.5px] text-slate-500">{ex.dates.approx ? 'Extrapolés du calendrier 2025-2026, à confirmer sur ton intranet.' : 'Calendrier officiel.'}</p>
              <div className="mt-6 grid sm:grid-cols-2 gap-3">
                {[['Semestre 1', ex.dates.s1, '124,58,237'], ['Semestre 2', ex.dates.s2, '8,145,178']].filter(([, d]) => d).map(([t, d, rgb]) => (
                  <div key={t} className="rounded-[20px] p-5 flex items-center gap-4" style={{ background: `rgba(${rgb},.07)`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.16)` }}>
                    <span className="w-14 h-14 rounded-[16px] bg-white flex flex-col items-center justify-center shrink-0" aria-hidden="true">
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.06em]" style={{ color: `rgb(${rgb})` }}>{new Date(d).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span>
                      <span className="font-jakarta text-[22px] font-extrabold leading-none text-slate-900">{new Date(d).getDate()}</span>
                    </span>
                    <span>
                      <span className="block text-[12px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${rgb})` }}>{t}</span>
                      <span className="block mt-0.5 font-jakarta text-[17px] font-extrabold tracking-[-0.015em] text-slate-900">Semaine du {fmtDate(d)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ====== CTA ====== */}
          <div className="relative overflow-hidden rounded-[32px] bg-[#141414] text-white p-7 md:p-10">
            <div className="absolute -top-24 -right-16 w-[420px] h-[300px] rounded-full blur-[100px] pointer-events-none" style={{ background: `${RC}55` }} aria-hidden="true" />
            <div className="relative">
              <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-white/50">Sur Pr&eacute;pa PASS/LAS</p>
              <h2 className="mt-2 font-jakarta text-[28px] md:text-[36px] font-extrabold tracking-[-0.03em] leading-[1.08]">Pr&eacute;pare-toi pour {shortName}.</h2>
              <div className="mt-6 grid sm:grid-cols-3 gap-3">
                {[
                  ['Examens blancs', 'Chronométrés : 40 QCM mélangés en 1 h, ou une UE de 20 à 50 QCM.'],
                  ['Un barème commun', b ? `Les QCM sont corrigés en points partiels, le même barème pour tous. Celui de ${shortName} est détaillé plus haut.` : 'Les QCM sont corrigés en points partiels, le même barème pour toutes les facs.'],
                  ['Tes propres cours', 'Importe les cours de ta fac : QCM et fiches mémo tirés de ce que ton prof a dit.'],
                ].map(([t, d]) => (
                  <div key={t} className="rounded-[20px] bg-white/[0.06] p-4 md:p-5" style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }}>
                    <p className="m-0 text-[14.5px] font-bold text-white">{t}</p>
                    <p className="m-0 mt-1.5 text-[13.5px] text-white/55 leading-snug">{d}</p>
                  </div>
                ))}
              </div>
              <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
                <Link href="/inscription" className="group inline-flex items-center justify-center gap-2 h-[52px] px-7 rounded-full bg-white text-slate-900 font-bold hover:bg-slate-100 transition-colors">
                  Cr&eacute;er mon compte
                  <svg className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
                </Link>
                <span className="text-[14px] text-white/50">Gratuit, sans carte bancaire : 50 QCM corrigés par jour.</span>
              </div>
            </div>
          </div>

          {/* ====== AUTRES FACS ====== */}
          {others.length > 0 && (
            <div className="pt-6">
              <p className="m-0 mb-3 text-[12px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Autres facult&eacute;s</p>
              <div className="flex flex-wrap gap-2">
                {others.map((o) => {
                  const c = regionOf(o.id).color;
                  return (
                    <Link key={o.id} href={`/facs/${o.id}`} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13.5px] font-bold transition-transform hover:-translate-y-0.5" style={{ background: `${c}12`, color: c }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />
                      {o.name.replace(/^Université (de |d’|d')?/i, '')}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
