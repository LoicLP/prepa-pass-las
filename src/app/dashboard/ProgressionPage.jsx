'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDuration } from '@/utils/format';
import { subjectById, SubjectLogo } from './subjectStyle';

/* Page « Progression » : bilan, matières et historique des sessions sur une seule page,
   dans le même langage que « Fiches et cours » (capsules teintées sur gris neutre). */

const PG_HEX = '#2f6fed';
const PG_RGB = '47,111,237';
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const pctOf = (s) => (Number.isFinite(s.percentage) ? s.percentage : s.total > 0 ? Math.round((s.correct / s.total) * 100) : null);
const note20 = (pct) => String(Math.round(pct * 2) / 10).replace('.', ',');
const inkOf = (pct) => (pct >= 70 ? '#15803d' : pct >= 50 ? '#0d0d0d' : '#dc2626');
const fmtTot = (sec) => { if (!sec) return '0 min'; const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`; };
const relDate = (iso) => {
  const d = new Date(iso), now = new Date();
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (diff === 0) return 'Aujourd’hui';
  if (diff === 1) return 'Hier';
  if (diff < 7) return d.toLocaleDateString('fr-FR', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase());
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};
const timeOf = (iso) => { try { return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

const Arrow = ({ size = 13 }) => (
  <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
);

/* Courbe des dernières sessions : une ligne, des points, le 10/20 en pointillé. */
function ScoreCurve({ values }) {
  const W = 560, H = 170, P = 14;
  const n = values.length;
  const x = (i) => P + (n === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (n - 1));
  const y = (v) => P + ((100 - v) * (H - 2 * P)) / 100;
  const pts = values.map((v, i) => [x(i), y(v)]);
  const line = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ');
  const area = `${line} L${x(n - 1).toFixed(1)} ${H - P} L${x(0).toFixed(1)} ${H - P} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label={`Tes ${n} dernières sessions, de ${values[0]} % à ${values[n - 1]} %`}>
      <defs>
        <linearGradient id="pg-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={PG_HEX} stopOpacity=".22" /><stop offset="1" stopColor={PG_HEX} stopOpacity="0" /></linearGradient>
      </defs>
      {[25, 75].map((v) => <line key={v} x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke="rgba(0,0,0,.06)" />)}
      <line x1={P} x2={W - P} y1={y(50)} y2={y(50)} stroke="rgba(0,0,0,.28)" strokeDasharray="4 5" />
      <text x={W - P} y={y(50) - 6} textAnchor="end" fontSize="11" fontWeight="700" fill="rgba(0,0,0,.4)">10/20</text>
      {n > 1 && <path d={area} fill="url(#pg-area)" />}
      {n > 1 && <path d={line} fill="none" stroke={PG_HEX} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {pts.map(([a, b], i) => (
        <circle key={i} cx={a} cy={b} r={i === n - 1 ? 6 : 3.5} fill={i === n - 1 ? PG_HEX : '#fff'} stroke={PG_HEX} strokeWidth={i === n - 1 ? 3 : 2} />
      ))}
    </svg>
  );
}

export default function ProgressionPage({ sessions, data, streak = 0, locked = false, Gate, onWork, onStart, accessToken, onReplay, onRetheme, onExam, onReplayExam }) {
  const [filter, setFilter] = useState('all');
  const [openSession, setOpenSession] = useState(null);
  const [visible, setVisible] = useState(10);

  const history = useMemo(() => sessions.filter((s) => s.date && (filter === 'all' || (filter === 'qcm' ? s._type === 'QCM' : s._type !== 'QCM')))
    .sort((a, b) => new Date(b.date) - new Date(a.date)), [sessions, filter]);
  const qcmN = sessions.filter((s) => s._type === 'QCM').length;
  const examN = sessions.length - qcmN;

  const curve = useMemo(() => [...sessions].filter((s) => s.date && pctOf(s) != null)
    .sort((a, b) => new Date(a.date) - new Date(b.date)).slice(-20).map(pctOf), [sessions]);
  const subjects = Object.values(data.subjectStats || {}).filter((s) => s.count > 0).sort((a, b) => a.avg - b.avg);
  const has = data.hasAnySessions;
  const delta = data.last5Avg != null && data.prev5Avg != null ? data.last5Avg - data.prev5Avg : null;
  const trend = data.trend === 'up' ? ['En progression', '#047857', '↗'] : data.trend === 'down' ? ['En baisse', '#b91c1c', '↘'] : data.trend === 'stable' ? ['Stable', '#92400e', '→'] : null;
  const Wrap = locked && Gate ? Gate : ({ children }) => children;

  return (
    <div className="max-w-[1000px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-medium text-[#6b6b73] m-0">{sessions.length} session{sessions.length > 1 ? 's' : ''} · {fmtTot(data.totalTime)} d&rsquo;entra&icirc;nement</p>
          <h1 className="font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-tight m-0">Ta <span style={{ color: PG_HEX }}>progression</span></h1>
        </div>
        {has && trend && (
          <span className="h-11 px-4 rounded-full inline-flex items-center gap-2 text-sm font-bold bg-white" style={{ color: trend[1], boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }}>
            <span className="text-base leading-none">{trend[2]}</span>{trend[0]}
          </span>
        )}
      </div>

      {!has ? (
        <section className="rounded-[28px] sm:rounded-[32px] px-6 py-12 text-center flex flex-col items-center gap-3" style={{ background: tint(PG_RGB, 0.10), boxShadow: `inset 0 0 0 1px rgba(${PG_RGB},.12)` }}>
          <h2 className="m-0 font-jakarta text-[26px] font-extrabold tracking-[-0.03em]">Pas encore de session</h2>
          <p className="m-0 text-sm text-[#45454d] max-w-sm">Fais ton premier QCM : ta note, ta courbe et ton historique s&rsquo;afficheront ici.</p>
          <button type="button" onClick={onStart} className="mt-2 h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-black/80">Commencer un QCM <Arrow /></button>
        </section>
      ) : (
        <Wrap title="Progression détaillée" description="Ta moyenne, ta courbe et tes matières à travailler, en un coup d’œil.">
          <div className="flex flex-col gap-[22px]">
            {/* Bilan : la moyenne, la courbe, trois repères */}
            <section aria-labelledby="pg-bilan" className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-5 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-6"
              style={{ background: tint(PG_RGB, 0.10), boxShadow: `inset 0 0 0 1px rgba(${PG_RGB},.12)` }}>
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,240px)_1fr] gap-6 items-center">
                <div className="flex flex-col gap-2">
                  <p id="pg-bilan" className="m-0 text-[13px] font-bold">Ta moyenne</p>
                  <p className="m-0 font-jakarta font-extrabold tracking-[-0.04em] leading-none">
                    <span className="text-[64px]" style={{ color: inkOf(data.avgScore) === '#0d0d0d' ? PG_HEX : inkOf(data.avgScore) }}>{note20(data.avgScore)}</span>
                    <span className="text-[22px] text-[#6b6b73]"> /20</span>
                  </p>
                  <p className="m-0 text-sm text-[#45454d]">
                    {delta != null
                      ? <><strong style={{ color: delta >= 0 ? '#047857' : '#b91c1c' }}>{delta >= 0 ? '+' : ''}{delta} pts</strong> sur tes 5 derni&egrave;res sessions</>
                      : `${data.avgScore} % de bonnes réponses`}
                  </p>
                </div>
                <div className="rounded-[20px] bg-white/70 p-3 sm:p-4" style={{ boxShadow: `inset 0 0 0 1px rgba(${PG_RGB},.12)` }}>
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span className="text-[12px] font-bold text-[#45454d]">{curve.length} derni&egrave;re{curve.length > 1 ? 's' : ''} session{curve.length > 1 ? 's' : ''}</span>
                    <span className="text-[12px] font-semibold text-[#8a8a93]">en % de bonnes r&eacute;ponses</span>
                  </div>
                  <ScoreCurve values={curve} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  ['Sessions', sessions.length],
                  ['Temps total', fmtTot(data.totalTime)],
                  ['Série', `${streak} jour${streak > 1 ? 's' : ''}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-[18px] bg-white/70 px-4 py-3" style={{ boxShadow: `inset 0 0 0 1px rgba(${PG_RGB},.1)` }}>
                    <p className="m-0 text-[12px] font-semibold text-[#6b6b73]">{k}</p>
                    <p className="m-0 font-jakarta text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em]">{v}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Par matière : de la plus fragile à la plus solide */}
            {subjects.length > 0 && (
              <section aria-labelledby="pg-matieres" className="flex flex-col gap-3">
                <div className="flex items-end justify-between gap-3">
                  <h2 id="pg-matieres" className="m-0 font-jakarta text-[22px] sm:text-[26px] font-extrabold tracking-[-0.03em]">Par mati&egrave;re</h2>
                  <span className="text-[13px] text-[#6b6b73]">de la plus fragile &agrave; la plus solide</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {subjects.map((s, i) => {
                    const sj = subjectById(s.id);
                    const rgb = sj?.rgb || PG_RGB;
                    return (
                      <div key={s.id} className="rounded-[20px] px-4 py-3.5 flex items-center gap-3.5" style={{ background: tint(rgb, 0.08), boxShadow: `inset 0 0 0 1px rgba(${rgb},.12)` }}>
                        <span className="w-10 h-10 shrink-0 rounded-[12px] grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}><SubjectLogo id={s.id} size={18} /></span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-bold text-[14.5px] truncate">{s.name}</span>
                            <span className="shrink-0 font-jakarta text-[17px] font-extrabold" style={{ color: inkOf(s.avg) }}>{note20(s.avg)}<span className="text-[11px] font-semibold text-[#8a8a93]"> /20</span></span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2.5">
                            <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.08)' }}>
                              <span className="block h-1.5 rounded-full" style={{ width: `${s.avg}%`, background: `rgb(${rgb})` }} />
                            </span>
                            <span className="text-[12px] text-[#6b6b73] shrink-0">{s.count} session{s.count > 1 ? 's' : ''}</span>
                          </div>
                        </div>
                        {i < 2 && s.avg < 70 && (
                          <button type="button" onClick={() => onWork?.(s)} className="shrink-0 h-9 px-3.5 rounded-full bg-[#141414] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 hover:bg-black/80">
                            Travailler <Arrow size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </Wrap>
      )}

      {/* Historique des sessions (accessible à tous) */}
      {has && (
        <section aria-labelledby="pg-historique" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pg-historique" className="m-0 font-jakarta text-[22px] sm:text-[26px] font-extrabold tracking-[-0.03em]">Historique</h2>
            <div role="group" aria-label="Filtrer l’historique" className="inline-flex p-1 rounded-full" style={{ background: 'hsl(0 0% 95%)', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.04)' }}>
              {[['all', 'Tout', sessions.length], ['qcm', 'QCM', qcmN], ['examen', 'Examens', examN]].map(([id, label, n]) => {
                const on = filter === id;
                return (
                  <button key={id} type="button" aria-pressed={on} onClick={() => { setFilter(id); setVisible(10); }}
                    className={`h-9 px-3.5 rounded-full text-[13px] font-bold transition-all ${on ? 'bg-white' : 'hover:bg-white/60'}`}
                    style={on ? { color: PG_HEX, boxShadow: `0 10px 22px -16px rgba(${PG_RGB},.9), inset 0 0 0 1px rgba(${PG_RGB},.18)` } : undefined}>
                    {label} <span className="text-xs font-semibold opacity-60">{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {history.length === 0 ? (
            <p className="m-0 rounded-[22px] px-6 py-10 text-center text-sm text-[#45454d]" style={{ background: 'hsl(0 0% 96%)' }}>Aucune session pour ce filtre.</p>
          ) : (
            <div className="rounded-[24px] overflow-hidden" style={{ background: 'hsl(0 0% 96%)', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.04)' }}>
              <ul className="m-0 p-2 sm:p-2.5 list-none flex flex-col gap-1.5">
                {history.slice(0, visible).map((s, i) => {
                  const pct = pctOf(s);
                  const sj = subjectById(s.subject);
                  const rgb = sj?.rgb || PG_RGB;
                  const name = s.subjectName || sj?.name || 'QCM';
                  const exam = s._type !== 'QCM';
                  return (
                    <li key={i}>
                      <button type="button" onClick={() => setOpenSession(s)} title="Voir le détail et refaire"
                        className="group w-full text-left rounded-[16px] bg-white px-3 sm:px-3.5 py-3 flex items-center gap-2.5 sm:gap-4 transition-[box-shadow,transform] hover:-translate-y-px hover:shadow-[0_10px_24px_-16px_rgba(47,111,237,.7)]" style={{ boxShadow: '0 1px 0 rgba(0,0,0,.03)' }}>
                      <div className="w-[52px] sm:w-[92px] shrink-0">
                        <p className="m-0 text-[13px] font-bold leading-tight">{relDate(s.date)}</p>
                        <p className="m-0 text-[11.5px] text-[#8a8a93] tabular-nums">{timeOf(s.date)}</p>
                      </div>
                      <span className="hidden sm:grid w-9 h-9 shrink-0 rounded-[11px] place-items-center text-white" style={{ background: `rgb(${rgb})` }}>
                        {sj ? <SubjectLogo id={sj.id} size={16} /> : <span className="text-[11px] font-extrabold">QCM</span>}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="m-0 flex items-center gap-2 min-w-0">
                          <span className="sm:hidden w-2 h-2 shrink-0 rounded-full" style={{ background: `rgb(${rgb})` }} />
                          <span className="font-bold text-[14px] truncate">{name}</span>
                          {exam && <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-[.06em] px-1.5 py-[1px] rounded-full" style={{ background: '#f3edff', color: '#6d28d9' }}>Examen</span>}
                        </p>
                        <p className="m-0 text-[12px] text-[#6b6b73] truncate">
                          {[s.topic && s.topic !== name ? s.topic : null, s.total > 0 ? `${s.correct}/${s.total} bonnes réponses` : null, s.duration ? formatDuration(s.duration) : null].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <div className="hidden sm:block w-[110px] shrink-0">
                        {pct != null && (
                          <span className="block h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.08)' }}>
                            <span className="block h-1.5 rounded-full" style={{ width: `${pct}%`, background: inkOf(pct) === '#0d0d0d' ? `rgb(${rgb})` : inkOf(pct) }} />
                          </span>
                        )}
                      </div>
                      <p className="m-0 w-[54px] sm:w-[64px] shrink-0 text-right tabular-nums">
                        {pct == null ? <span className="text-[#c3c5d5]">&mdash;</span> : <><span className="font-jakarta text-[18px] font-extrabold" style={{ color: inkOf(pct) }}>{note20(pct)}</span><span className="text-[11px] text-[#8a8a93]"> /20</span></>}
                      </p>
                      <span className="hidden sm:grid w-8 h-8 shrink-0 rounded-full place-items-center text-[#8a8a93] group-hover:bg-[#141414] group-hover:text-white transition-colors"><Arrow size={12} /></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {visible < history.length && (
                <div className="px-6 py-3 text-center" style={{ borderTop: '1px solid rgba(0,0,0,.05)' }}>
                  <button type="button" onClick={() => setVisible((v) => v + 15)} className="text-sm font-bold hover:opacity-70">
                    Voir les {history.length - visible} sessions pr&eacute;c&eacute;dentes &darr;
                  </button>
                </div>
              )}
            </div>
          )}
          <p className="m-0 text-xs text-[#8a8a93]">Clique sur une session pour revoir ses questions et la refaire. Note sur 20 calcul&eacute;e depuis le pourcentage de bonnes r&eacute;ponses. En vert : 14/20 et plus, en rouge : sous la moyenne.</p>
        </section>
      )}

      {openSession && (
        <SessionDetail session={openSession} accessToken={accessToken} onClose={() => setOpenSession(null)}
          onReplay={(qs, topic) => { setOpenSession(null); (openSession._type !== 'QCM' ? onReplayExam : onReplay)?.(qs, topic); }}
          onRetheme={(sess) => { setOpenSession(null); onRetheme?.(sess); }}
          onExam={() => { setOpenSession(null); onExam?.(); }} />
      )}
    </div>
  );
}

/* ---------- Détail d'une session : la correction question par question, et « refaire » ---------- */
function SessionDetail({ session: s, accessToken, onClose, onReplay, onRetheme, onExam }) {
  const exam = s._type !== 'QCM';
  const [state, setState] = useState(s.id && s.detail ? 'loading' : 'none'); // loading | ready | none
  const [detail, setDetail] = useState(null);
  const [only, setOnly] = useState('all'); // all | errors

  useEffect(() => {
    if (state !== 'loading') return;
    let live = true;
    fetch(`/api/qcm-details/${s.id}`, { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!live) return; if (d?.detail?.items?.length) { setDetail(d.detail); setState('ready'); } else setState('none'); })
      .catch(() => live && setState('none'));
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const pct = pctOf(s);
  const sj = subjectById(s.subject);
  const rgb = sj?.rgb || PG_RGB;
  const name = s.subjectName || sj?.name || 'QCM';
  const items = detail?.items || [];
  const errors = items.filter((it) => !it.correct).length;
  const shown = only === 'errors' ? items.filter((it) => !it.correct) : items;
  const replay = (list) => onReplay(list.map((it) => ({ question: it.question, subject: it.subject || s.subject, options: it.options, explanation: it.explanation || '', ...(it.multi ? { multi: true } : {}) })),
    (() => {
      const t = detail?.topic || { type: 'custom', subject: sj ? s.subject : null, subjectName: name, title: s.topic || name };
      // Examen refait sur une partie des questions (ses erreurs) : durée au prorata.
      return t.durationMin && list.length < items.length ? { ...t, durationMin: Math.max(5, Math.round((t.durationMin * list.length) / items.length)) } : t;
    })());
  const canRetheme = !exam;
  const dateLong = new Date(s.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  // Rendu à la racine de la page : sinon la colonne principale (son propre empilement) laisse la mascotte passer devant.
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="pg-detail-title">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-[720px] max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white overflow-hidden shadow-[0_30px_80px_-20px_rgba(0,0,0,.45)]">
        {/* En-tête teinté à la couleur de la matière */}
        <div className="px-5 pt-5 pb-5 sm:px-7 sm:pt-6" style={{ background: tint(rgb, 0.10) }}>
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 shrink-0 rounded-[13px] grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>
              {sj ? <SubjectLogo id={sj.id} size={20} /> : <span className="text-[11px] font-extrabold">{exam ? 'EB' : 'QCM'}</span>}
            </span>
            <div className="flex-1 min-w-0">
              <p className="m-0 text-[12.5px] font-semibold text-[#6b6b73]">{dateLong.replace(/^./, (c) => c.toUpperCase())} · {timeOf(s.date)}{s.duration ? ` · ${formatDuration(s.duration)}` : ''}</p>
              <h2 id="pg-detail-title" className="m-0 font-jakarta text-[22px] sm:text-[26px] font-extrabold tracking-[-0.03em] leading-tight">{exam ? 'Examen blanc' : name}</h2>
              {s.topic && s.topic !== name && <p className="m-0 text-[13.5px] text-[#45454d] truncate">{s.topic}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-full bg-white/80 hover:bg-white grid place-items-center text-[#45454d]">
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <p className="m-0 font-jakarta font-extrabold tracking-[-0.04em] leading-none">
              {pct == null ? <span className="text-[40px] text-[#c3c5d5]">&mdash;</span> : <><span className="text-[44px]" style={{ color: inkOf(pct) === '#0d0d0d' ? `rgb(${rgb})` : inkOf(pct) }}>{note20(pct)}</span><span className="text-[18px] text-[#6b6b73]"> /20</span></>}
              {s.total > 0 && <span className="ml-3 font-sans text-[14px] font-semibold tracking-normal text-[#45454d]">{s.correct}/{s.total} bonnes r&eacute;ponses</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {state === 'ready' && errors > 0 && (
                <button type="button" onClick={() => replay(items.filter((it) => !it.correct))} className="h-11 px-4 rounded-full bg-white text-[13.5px] font-bold hover:brightness-95" style={{ boxShadow: `inset 0 0 0 1px rgba(${rgb},.25)`, color: `rgb(${rgb})` }}>
                  Refaire mes {errors} erreur{errors > 1 ? 's' : ''}
                </button>
              )}
              {state === 'ready' && (
                <button type="button" onClick={() => replay(items)} className="h-11 px-4 rounded-full bg-[#141414] text-white text-[13.5px] font-bold inline-flex items-center gap-2 hover:bg-black/80">
                  {exam ? 'Refaire cet examen' : 'Refaire ce QCM'} <Arrow />
                </button>
              )}
              {state === 'none' && canRetheme && (
                <button type="button" onClick={() => onRetheme(s)} className="h-11 px-4 rounded-full bg-[#141414] text-white text-[13.5px] font-bold inline-flex items-center gap-2 hover:bg-black/80">
                  Refaire un QCM sur ce th&egrave;me <Arrow />
                </button>
              )}
              {exam && state === 'none' && (
                <button type="button" onClick={onExam} className="h-11 px-4 rounded-full bg-[#141414] text-white text-[13.5px] font-bold inline-flex items-center gap-2 hover:bg-black/80">
                  Nouvel examen blanc <Arrow />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Corps : la correction */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-7 sm:py-5" style={{ background: 'hsl(0 0% 97%)' }}>
          {state === 'loading' && <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-[120px] rounded-[18px] bg-white animate-pulse" />)}</div>}
          {state === 'none' && (
            <p className="m-0 rounded-[18px] bg-white px-5 py-6 text-center text-sm text-[#45454d]">
              {exam ? 'Le détail des questions est enregistré pour les examens blancs passés à partir de maintenant. Pour celui-ci, tu peux lancer un nouvel examen blanc.'
                : 'Le détail des questions est enregistré pour les QCM passés à partir de maintenant. Pour celui-ci, tu peux refaire un QCM sur le même thème, avec de nouvelles questions.'}
            </p>
          )}
          {state === 'ready' && (
            <>
              <div className="flex items-center justify-between gap-3 mb-3">
                <p className="m-0 text-[13px] font-bold text-[#45454d]">{items.length} question{items.length > 1 ? 's' : ''} · {errors} erreur{errors > 1 ? 's' : ''}</p>
                {errors > 0 && errors < items.length && (
                  <div role="group" aria-label="Filtrer les questions" className="inline-flex p-1 rounded-full bg-white" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }}>
                    {[['all', 'Toutes'], ['errors', 'Mes erreurs']].map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(id)}
                        className={`h-8 px-3 rounded-full text-[12.5px] font-bold ${only === id ? 'bg-[#141414] text-white' : 'text-[#6b6b73] hover:text-[#0d0d0d]'}`}>{label}</button>
                    ))}
                  </div>
                )}
              </div>
              <ol className="m-0 p-0 list-none flex flex-col gap-3">
                {shown.map((it) => {
                  const n = items.indexOf(it) + 1;
                  return (
                    <li key={n} className="rounded-[18px] bg-white px-4 py-4 sm:px-5" style={{ boxShadow: `inset 3px 0 0 ${it.correct ? '#16a34a' : '#dc2626'}` }}>
                      <div className="flex items-start gap-2.5">
                        <span className="shrink-0 mt-0.5 text-[11px] font-extrabold px-2 py-0.5 rounded-full" style={it.correct ? { background: '#dcfce7', color: '#166534' } : { background: '#fee2e2', color: '#991b1b' }}>
                          {String(n).padStart(2, '0')} · {it.correct ? 'Juste' : it.idk ? (exam ? 'Sans réponse' : 'Je ne savais pas') : 'Faux'}
                        </span>
                      </div>
                      <p className="m-0 mt-2 font-bold text-[15px] leading-snug text-[#0f1020]">{it.question}</p>
                      {it.multi && <p className="m-0 mt-1 text-[12px] font-semibold text-[#6b6b73]">Plusieurs r&eacute;ponses possibles</p>}
                      <ul className="m-0 mt-3 p-0 list-none flex flex-col gap-1.5">
                        {it.options.map((o, k) => {
                          const mine = Array.isArray(it.picked) ? it.picked.includes(k) : it.selected === k;
                          const style = o.correct ? { background: '#ecfdf3', boxShadow: 'inset 0 0 0 1.5px #86efac' }
                            : mine ? { background: '#fef2f2', boxShadow: 'inset 0 0 0 1.5px #fca5a5' } : { background: 'hsl(0 0% 97%)' };
                          return (
                            <li key={k} className="rounded-[12px] px-3 py-2 flex items-center gap-2.5 text-[13.5px]" style={style}>
                              <span className="w-6 h-6 shrink-0 rounded-full grid place-items-center text-[11px] font-extrabold"
                                style={o.correct ? { background: '#16a34a', color: '#fff' } : mine ? { background: '#dc2626', color: '#fff' } : { background: '#fff', color: '#6b6b73', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }}>
                                {o.correct ? '✓' : mine ? '✗' : String.fromCharCode(65 + k)}
                              </span>
                              <span className="flex-1 text-[#1f1f27]">{o.text}</span>
                              {mine && <span className="shrink-0 text-[11px] font-bold text-[#6b6b73]">ta r&eacute;ponse</span>}
                            </li>
                          );
                        })}
                      </ul>
                      {it.explanation && (
                        <p className="m-0 mt-3 rounded-[12px] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#45454d]" style={{ background: tint(rgb, 0.07) }}>
                          <strong className="text-[#0d0d0d]">Correction · </strong>{it.explanation}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
