'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { scoreAnswer, noteSur20, BAREME_COMMUN } from '@/lib/bareme';
import { subjectById, SubjectLogo } from './subjectStyle';

// C'est le <main> du tableau de bord qui défile, pas la fenêtre.
const scrollPageTop = () => { const m = [...document.querySelectorAll('main')].find((x) => x.style.overflowY === 'auto'); (m || window).scrollTo({ top: 0, behavior: 'instant' }); };

/* Entraînement QCM sur un cours importé : les questions sont rédigées à la demande, uniquement à partir du texte du cours.
   Même format et même barème que les QCM du site. Même langage visuel que la lecture du cours et ses fiches mémo :
   en-tête teinté de la couleur de la matière, cartes blanches, pastilles noires. */

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// Titres tout en capitales (fréquents dans les polys) : remis en minuscules, plus lisibles.
function calm(text) {
  const t = String(text || '');
  if (!/[a-zà-ÿ]/i.test(t) || t !== t.toUpperCase()) return t;
  const m = t.match(/^((?:[IVXLC]+|[A-Z]|\d+)[.)]\s*)?(.*)$/s);
  const rest = (m[2] || '').toLowerCase();
  return (m[1] || '') + rest.charAt(0).toUpperCase() + rest.slice(1);
}

const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const Icon = ({ d, size = 16, sw = 2 }) => (
  <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
);
const I = {
  back: 'M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18',
  arrow: 'M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3',
  close: 'M6 18 18 6M6 6l12 12',
  check: 'm4.5 12.75 6 6 9-13.5',
  spark: 'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z',
  refresh: 'M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99',
  book: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25',
  history: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
};
const pill = 'h-11 px-4 rounded-full bg-white text-[13px] font-bold inline-flex items-center gap-2 transition-colors hover:bg-[hsl(0_0%_97%)] disabled:opacity-50';
const black = 'h-12 px-6 rounded-full bg-[#141414] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors hover:bg-black/80 disabled:opacity-35 disabled:cursor-not-allowed';
const ring = (a) => ({ boxShadow: `inset 0 0 0 1px rgba(0,0,0,${a})` });
const kicker = 'm-0 text-[11.5px] font-extrabold uppercase tracking-[0.07em]';
const GOOD = '5,150,105'; const BAD = '220,38,38'; const PART = '217,119,6';
const toneOf = (s) => (s === 1 ? GOOD : s > 0 ? PART : BAD);
const Kbd = ({ children }) => <kbd className="hidden lg:inline-grid min-w-[20px] h-5 px-1 place-items-center rounded-[6px] text-[10.5px] font-bold text-[#8a8a93] bg-white font-sans" style={ring(0.12)}>{children}</kbd>;

export default function MesCoursQcm({ cours, api, onBack, backLabel = 'Retour au cours' }) {
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [section, setSection] = useState('all');
  const [count, setCount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [quiz, setQuiz] = useState(null);       // { scope, questions }
  const [answers, setAnswers] = useState([]);   // par question : index, ou tableau d'index (question à plusieurs réponses)
  const [pos, setPos] = useState(0);
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState(false);
  const [onlyMissed, setOnlyMissed] = useState(false);
  const asked = useRef([]);                     // énoncés déjà posés pendant cette visite : le serveur en propose d'autres
  const sj = subjectById(cours.subject);
  const rgb = sj?.rgb || '79,70,229';

  useEffect(() => {
    let off = false;
    api(`/api/mes-cours/${cours.id}/qcm`).then((d) => { if (!off) setMeta(d); }).catch((e) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, [api, cours.id]);

  // n : nombre de questions (par défaut celui choisi) — « Encore 20 questions » depuis les résultats.
  const start = useCallback(async (n) => {
    const want = typeof n === 'number' ? n : count;
    if (typeof n === 'number') setCount(n);
    setLoading(want); setError(null);
    try {
      const d = await api(`/api/mes-cours/${cours.id}/qcm`, { method: 'POST', body: JSON.stringify({ section, n: want, avoid: asked.current.slice(-40) }) });
      const questions = d.questions.map((q) => ({ ...q, options: shuffle(q.options) }));
      asked.current = [...asked.current, ...questions.map((q) => q.question)];
      if (typeof d.asked === 'number') setMeta((m) => (m ? { ...m, asked: d.asked } : m));
      setQuiz({ scope: d.scope, questions }); setAnswers(questions.map((q) => (q.multi ? [] : null))); setPos(0); setChecked(false); setFinished(false); setOnlyMissed(false);
      scrollPageTop();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [api, cours.id, section, count]);

  const q = quiz?.questions[pos];
  const a = answers[pos];
  const hasAnswer = q ? (q.multi ? a.length > 0 : a != null) : false;
  const pick = (i) => {
    if (checked) return;
    setAnswers((all) => all.map((v, k) => (k !== pos ? v : q.multi ? (v.includes(i) ? v.filter((x) => x !== i) : [...v, i]) : i)));
  };
  const [resetting, setResetting] = useState(false);
  const resetHistory = async () => {
    setResetting(true); setError(null);
    try { await api(`/api/mes-cours/${cours.id}/qcm`, { method: 'DELETE' }); asked.current = []; setMeta((m) => ({ ...m, asked: 0 })); }
    catch (e) { setError(e.message); }
    finally { setResetting(false); }
  };
  // Même plafond que le serveur (≈ 1 question pour 180 caractères) : on ne propose pas 40 questions sur une partie courte.
  const scopeChars = meta ? (section === 'all' ? meta.sections.reduce((t, x) => t + (x.chars || 0), 0) : meta.sections.find((x) => x.i === section)?.chars || 0) : 0;
  const allCounts = meta?.counts || [10, 20, 30, 40];
  const counts = allCounts.filter((n, k) => k === 0 || n <= Math.round(scopeChars / 180) + 5);
  useEffect(() => { if (meta && !counts.includes(count)) setCount(counts[counts.length - 1]); }, [section, meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => { if (pos + 1 >= quiz.questions.length) setFinished(true); else { setPos(pos + 1); setChecked(false); } scrollPageTop(); };

  // Clavier (grand écran) : A–E ou 1–5 pour cocher, Entrée pour valider puis passer à la suite.
  const keyRef = useRef(null);
  keyRef.current = { q, checked, hasAnswer, pick, next, validate: () => setChecked(true) };
  useEffect(() => {
    if (!quiz || finished) return;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      const k = keyRef.current; if (!k.q) return;
      const key = e.key.toUpperCase();
      const idx = LETTERS.indexOf(key) >= 0 ? LETTERS.indexOf(key) : /^[1-5]$/.test(key) ? Number(key) - 1 : -1;
      if (idx >= 0 && idx < k.q.options.length && !k.checked) { e.preventDefault(); k.pick(idx); }
      else if (e.key === 'Enter') { e.preventDefault(); if (k.checked) k.next(); else if (k.hasAnswer) k.validate(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quiz, finished]);

  const root = (children) => <div className="max-w-[860px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]">{children}</div>;
  const errorBox = error && <p className="m-0 rounded-2xl px-4 py-3 text-sm font-semibold text-red-700" style={{ background: `rgba(${BAD},.07)` }}>{error}{/QCM du jour/.test(error) && <>{' '}<a href="/tarifs" className="underline underline-offset-2 text-red-800">Voir Premium</a></>}</p>;
  const subjectChip = (
    <span className="self-start h-9 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.04em] bg-white/80"
      style={{ color: `rgb(${rgb})`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.2)` }}>
      <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>{sj ? <SubjectLogo id={sj.id} size={13} /> : <Icon d={I.book} size={13} />}</span>
      {sj ? sj.name : 'Mon cours'}
    </span>
  );
  const capsule = { background: tint(rgb, 0.10), boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` };

  /* ----- Chargement ----- */
  if (loading) {
    const big = typeof loading === 'number' && loading > 20;
    return root(
      <div className="rounded-[28px] sm:rounded-[32px] px-6 py-14 sm:py-16 text-center flex flex-col items-center" style={capsule}>
        <div className="relative w-16 h-16 mb-6">
          <div className="absolute inset-0 rounded-full" style={{ boxShadow: `inset 0 0 0 5px rgba(${rgb},.15)` }} />
          <div className="absolute inset-0 rounded-full animate-spin" style={{ border: '5px solid transparent', borderTopColor: `rgb(${rgb})` }} />
          <span className="absolute inset-0 grid place-items-center" style={{ color: `rgb(${rgb})` }}><Icon d={I.spark} size={22} /></span>
        </div>
        <p className={kicker} style={{ color: `rgb(${rgb})` }}>{calm(cours.title)}</p>
        <h2 className="m-0 mt-2 font-jakarta text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em]">R&eacute;daction de {typeof loading === 'number' ? `${loading} QCM` : 'tes QCM'}&hellip;</h2>
        <p className="m-0 mt-2 text-[14px] text-[#45454d] max-w-md">
          &Eacute;crits &agrave; partir de ton cours, et de lui seul{meta?.asked ? ', sans reprendre les questions déjà posées' : ''}. Cela prend {big ? '1 à 2 minutes' : '20 à 60 secondes'} : garde cette page ouverte.
        </p>
      </div>
    );
  }

  /* ----- Résultats ----- */
  if (quiz && finished) {
    const note = noteSur20(quiz.questions, answers, BAREME_COMMUN);
    const scores = quiz.questions.map((qq, i) => scoreAnswer(qq, answers[i], BAREME_COMMUN));
    const good = scores.filter((s) => s === 1).length;
    const part = scores.filter((s) => s > 0 && s < 1).length;
    const bad = scores.length - good - part;
    const tone = note >= 14 ? GOOD : note >= 10 ? PART : BAD;
    const verdict = note >= 16 ? 'Excellent, ce cours est acquis.' : note >= 14 ? 'Très bien, encore quelques détails.' : note >= 10 ? 'C’est en bonne voie.' : 'Relis ce cours, puis retente.';
    const R = 52; const C = 2 * Math.PI * R;
    const shown = quiz.questions.map((qq, i) => i).filter((i) => !onlyMissed || scores[i] < 1);
    return root(
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button onClick={onBack} className={`${pill} pl-3`} style={ring(0.08)}><Icon d={I.back} /> {backLabel}</button>
          <button onClick={() => { setQuiz(null); setFinished(false); scrollPageTop(); }} className={pill} style={ring(0.08)}>Changer de partie</button>
        </div>

        {/* Note : anneau + verdict */}
        <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-6" style={capsule}>
          {subjectChip}
          <div className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8">
            <div className="relative w-[132px] h-[132px] shrink-0 self-center sm:self-auto">
              <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90" aria-hidden="true">
                <circle cx="66" cy="66" r={R} fill="none" stroke="rgba(255,255,255,.85)" strokeWidth="12" />
                <circle cx="66" cy="66" r={R} fill="none" stroke={`rgb(${tone})`} strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - note / 20)} style={{ transition: 'stroke-dashoffset .8s ease' }} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <p className="m-0 font-jakarta font-extrabold tracking-[-0.04em] leading-none tabular-nums text-[34px]" style={{ color: `rgb(${tone})` }}>
                  {String(note).replace('.', ',')}
                  <span className="block mt-1 text-[12.5px] font-bold tracking-normal text-[#8a8a93]">sur 20</span>
                </p>
              </div>
            </div>
            <div className="min-w-0 flex-1 flex flex-col gap-3 text-center sm:text-left">
              <div>
                <p className={kicker} style={{ color: `rgb(${rgb})` }}>{calm(quiz.scope)} &middot; {quiz.questions.length} QCM</p>
                <h1 className="m-0 mt-1.5 font-jakarta text-[24px] sm:text-[30px] font-extrabold tracking-[-0.03em] leading-[1.15]">{verdict}</h1>
              </div>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                {[[good, 'juste', GOOD], [part, 'partiel', PART], [bad, 'faux', BAD]].map(([v, l, c]) => (
                  <span key={l} className="h-8 px-3 rounded-full bg-white/85 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#45454d]">
                    <span className="w-2 h-2 rounded-full" style={{ background: `rgb(${c})` }} aria-hidden="true" />
                    <strong className="text-[#0d0d0d] tabular-nums">{v}</strong> {l}{v > 1 && l !== 'faux' ? 's' : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Résultat par question">
            {scores.map((s, i) => (
              <a key={i} href={`#mcq-c-${i}`} onClick={() => setOnlyMissed(false)} title={`Question ${i + 1} : ${s === 1 ? 'juste' : s > 0 ? 'partiel' : 'faux'}`}
                className="w-8 h-8 rounded-[10px] grid place-items-center text-[11.5px] font-extrabold text-white no-underline transition-transform hover:-translate-y-0.5"
                style={{ background: `rgb(${toneOf(s)})` }}>{i + 1}</a>
            ))}
          </div>
        </header>

        {/* Encore des questions */}
        <section className="rounded-[28px] bg-white px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={ring(0.07)}>
          <div className="min-w-0">
            <p className="m-0 font-jakarta text-[17px] font-extrabold tracking-[-0.015em]">Encore des QCM sur {quiz.scope === 'Tout le cours' ? 'ce cours' : 'cette partie'}</p>
            <p className="m-0 mt-0.5 text-[13px] text-[#6b6b73]">De nouvelles questions, diff&eacute;rentes de celles d&eacute;j&agrave; pos&eacute;es{meta?.asked ? ` (${meta.asked} jusqu’ici)` : ''}.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {counts.map((n) => (
              <button key={n} onClick={() => start(n)}
                className={n === count ? 'h-11 px-4 rounded-full bg-[#141414] text-white text-[13px] font-bold hover:bg-black/80' : pill}
                style={n === count ? undefined : ring(0.1)}>+{n}{counts.length < 3 ? ' questions' : ''}</button>
            ))}
          </div>
        </section>
        {errorBox}

        {/* Correction */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="m-0 font-jakarta text-[19px] font-extrabold tracking-[-0.02em]">Correction</p>
            {good < scores.length && good > 0 && (
              <span className="h-10 p-1 rounded-full bg-white inline-flex" style={ring(0.08)} role="group" aria-label="Questions affichées">
                {[[false, 'Toutes'], [true, `À revoir · ${scores.length - good}`]].map(([v, l]) => (
                  <button key={l} onClick={() => setOnlyMissed(v)} aria-pressed={onlyMissed === v}
                    className={`h-8 px-3.5 rounded-full text-[12.5px] font-bold transition-colors ${onlyMissed === v ? 'bg-[#141414] text-white' : 'text-[#6b6b73] hover:text-[#0d0d0d]'}`}>{l}</button>
                ))}
              </span>
            )}
          </div>
          {shown.map((i) => {
            const qq = quiz.questions[i];
            const s = scores[i]; const sel = qq.multi ? answers[i] : [answers[i]];
            const st = toneOf(s);
            return (
              <article key={i} id={`mcq-c-${i}`} className="rounded-[24px] bg-white px-5 py-5 sm:px-7 sm:py-6 scroll-mt-6 max-lg:scroll-mt-[96px]" style={ring(0.07)}>
                <div className="flex items-center justify-between gap-3">
                  <p className={kicker} style={{ color: `rgb(${rgb})` }}>Question {i + 1}{qq.source ? <span className="text-[#8a8a93] normal-case tracking-normal font-semibold"> &middot; {calm(qq.source)}</span> : null}</p>
                  <span className="shrink-0 h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[12px] font-extrabold" style={{ background: `rgba(${st},.1)`, color: `rgb(${st})` }}>
                    {s === 1 ? <Icon d={I.check} size={12} sw={2.8} /> : s > 0 ? null : <Icon d={I.close} size={12} sw={2.8} />}{s === 1 ? 'Juste' : s > 0 ? 'Partiel' : 'Faux'}
                  </span>
                </div>
                <p className="m-0 mt-2 font-jakarta text-[16.5px] font-extrabold tracking-[-0.01em] leading-snug">{qq.question}</p>
                <ul className="m-0 mt-3.5 p-0 list-none flex flex-col gap-1.5">
                  {qq.options.map((o, k) => {
                    const mine = sel.includes(k);
                    const c = o.correct ? GOOD : mine ? BAD : null;
                    return (
                      <li key={k} className="flex items-start gap-2.5 rounded-[12px] px-3 py-2 text-[14px] leading-relaxed"
                        style={{ background: c ? `rgba(${c},.06)` : 'transparent', color: c ? `rgb(${c === GOOD ? '6,95,70' : '153,27,27'})` : '#6b6b73' }}>
                        <span className={`shrink-0 w-5 h-5 mt-[.15em] grid place-items-center text-[11px] font-extrabold ${qq.multi ? 'rounded-[6px]' : 'rounded-full'}`}
                          style={{ background: c ? `rgb(${c})` : 'rgba(0,0,0,.06)', color: c ? '#fff' : '#6b6b73' }}>{LETTERS[k]}</span>
                        <span className={`flex-1 ${!o.correct && mine ? 'line-through decoration-red-300' : ''} ${o.correct ? 'font-semibold' : ''}`}>{o.text}</span>
                        {mine && <span className="shrink-0 text-[11.5px] font-bold opacity-80">ta r&eacute;ponse</span>}
                      </li>
                    );
                  })}
                </ul>
                {qq.explanation && (
                  <p className="m-0 mt-3.5 rounded-[14px] px-4 py-3 text-[13.5px] leading-relaxed text-[#2b2b31]" style={{ background: `rgba(${rgb},.06)` }}>
                    <span className="font-bold" style={{ color: `rgb(${rgb})` }}>Ton cours&nbsp;: </span>{qq.explanation}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </>
    );
  }

  /* ----- Question ----- */
  if (quiz && q) {
    const sel = q.multi ? a : [a];
    const total = quiz.questions.length;
    const last = pos + 1 >= total;
    return root(
      <>
        {/* Où j'en suis : une case par question, colorée une fois corrigée */}
        <div className="flex items-center gap-3 sm:gap-4">
          <button onClick={() => { setQuiz(null); scrollPageTop(); }} aria-label="Quitter la série" className={`${pill} max-sm:w-11 max-sm:px-0 justify-center sm:pl-3 shrink-0`} style={ring(0.08)}><Icon d={I.close} /> <span className="hidden sm:inline">Quitter</span></button>
          <div className="flex-1 flex gap-[3px] sm:gap-1" aria-hidden="true">
            {quiz.questions.map((qq, i) => {
              const done = i < pos || (i === pos && checked);
              const bg = done ? `rgb(${toneOf(scoreAnswer(qq, answers[i], BAREME_COMMUN))})` : i === pos ? `rgba(${rgb},.55)` : 'rgba(0,0,0,.08)';
              return <span key={i} className="flex-1 h-2 rounded-full transition-colors" style={{ background: bg }} />;
            })}
          </div>
          <p className="m-0 shrink-0 text-[14px] font-extrabold tabular-nums">{pos + 1}<span className="text-[#8a8a93] font-bold"> / {total}</span></p>
        </div>

        <article className="rounded-[28px] sm:rounded-[32px] bg-white" style={ring(0.07)}>
          <div className="px-5 pt-6 sm:px-9 sm:pt-8">
            <p className={kicker} style={{ color: `rgb(${rgb})` }}>{calm(q.source || quiz.scope)}</p>
            <h2 className="m-0 mt-2.5 font-jakarta text-[20px] sm:text-[24px] font-extrabold tracking-[-0.02em] leading-[1.3]">{q.question}</h2>
            <p className="m-0 mt-3 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px] font-bold text-[#6b6b73]" style={{ background: 'hsl(0 0% 96%)' }}>
              <span className={`w-3 h-3 ${q.multi ? 'rounded-[3px]' : 'rounded-full'}`} style={{ boxShadow: 'inset 0 0 0 1.5px currentColor' }} />
              {q.multi ? 'Plusieurs réponses possibles' : 'Une seule réponse'}
            </p>
          </div>

          <div className="px-4 pt-5 pb-5 sm:px-9 sm:pb-8 flex flex-col gap-2.5">
            {q.options.map((o, i) => {
              const on = sel.includes(i);
              const state = !checked ? (on ? 'on' : 'off') : o.correct ? 'good' : on ? 'bad' : 'off';
              const c = { on: '20,20,20', good: GOOD, bad: BAD }[state];
              return (
                <button key={i} onClick={() => pick(i)} disabled={checked} aria-pressed={on}
                  className={`w-full text-left flex items-start gap-3.5 rounded-[18px] px-4 py-3.5 transition-[background,box-shadow] ${!checked && !on ? 'hover:bg-[hsl(0_0%_97.5%)]' : ''} ${checked && state === 'off' ? 'opacity-50' : ''}`}
                  style={{ background: state === 'on' ? 'hsl(0 0% 97%)' : c ? `rgba(${c},.07)` : '#fff', boxShadow: `inset 0 0 0 ${c ? '1.5px' : '1px'} ${state === 'on' ? '#141414' : c ? `rgba(${c},.55)` : 'rgba(0,0,0,.09)'}` }}>
                  <span className={`shrink-0 w-7 h-7 grid place-items-center text-[12.5px] font-extrabold transition-colors ${q.multi ? 'rounded-[8px]' : 'rounded-full'}`}
                    style={{ background: c ? `rgb(${c})` : 'hsl(0 0% 95%)', color: c ? '#fff' : '#45454d' }}>
                    {state === 'good' ? <Icon d={I.check} size={14} sw={2.6} /> : state === 'bad' ? <Icon d={I.close} size={14} sw={2.6} /> : LETTERS[i]}
                  </span>
                  <span className="flex-1 pt-[3px] text-[15px] leading-relaxed text-[#2b2b31]">{o.text}</span>
                  {checked && (o.correct || on) && (
                    <span className="shrink-0 pt-[5px] text-[12px] font-extrabold" style={{ color: `rgb(${o.correct ? GOOD : BAD})` }}>{o.correct ? (on ? 'Juste' : 'À cocher') : 'Faux'}</span>
                  )}
                </button>
              );
            })}

            {checked && (() => {
              const s = scoreAnswer(q, a, BAREME_COMMUN); const st = toneOf(s);
              return (
                <div className="mt-2 rounded-[20px] px-4 py-4 sm:px-5" style={{ background: tint(st, 0.07), boxShadow: `inset 0 0 0 1px rgba(${st},.18)` }}>
                  <p className="m-0 inline-flex items-center gap-2 font-jakarta text-[16px] font-extrabold" style={{ color: `rgb(${st})` }}>
                    <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: `rgb(${st})` }}>{s === 1 ? <Icon d={I.check} size={13} sw={2.8} /> : s > 0 ? <span className="text-[13px] leading-none">~</span> : <Icon d={I.close} size={13} sw={2.8} />}</span>
                    {s === 1 ? 'Bonne réponse' : s > 0 ? 'Presque : réponse partielle' : 'Pas tout à fait'}
                  </p>
                  {q.explanation && (
                    <p className="m-0 mt-2.5 text-[14px] leading-relaxed text-[#2b2b31]"><span className="font-bold text-[#0d0d0d]">Ce que dit ton cours&nbsp;: </span>{q.explanation}</p>
                  )}
                </div>
              );
            })()}

            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="m-0 hidden lg:inline-flex items-center gap-1.5 text-[12px] text-[#8a8a93]">
                {checked ? <><Kbd>Entr&eacute;e</Kbd> pour continuer</> : <><Kbd>A</Kbd>&ndash;<Kbd>{LETTERS[q.options.length - 1]}</Kbd> pour cocher &middot; <Kbd>Entr&eacute;e</Kbd> pour valider</>}
              </p>
              {checked
                ? <button onClick={next} className={`${black} max-sm:w-full ml-auto`}>{last ? 'Voir ma note' : 'Question suivante'} <Icon d={I.arrow} /></button>
                : <button onClick={() => setChecked(true)} disabled={!hasAnswer} className={`${black} max-sm:w-full ml-auto`}>Valider</button>}
            </div>
          </div>
        </article>
      </>
    );
  }

  /* ----- Choix de la partie ----- */
  const totalChars = meta ? meta.sections.reduce((t, x) => t + (x.chars || 0), 0) : 0;
  const options = meta ? [{ i: 'all', title: 'Tout le cours', chars: totalChars }, ...(meta.sections.length > 1 ? meta.sections : [])] : [];
  const scopeTitle = options.find((o) => o.i === section)?.title || 'Tout le cours';
  const scopeCap = Math.max(3, Math.round(scopeChars / 180)); // plafond du serveur
  return root(
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBack} className={`${pill} pl-3`} style={ring(0.08)}><Icon d={I.back} /> {backLabel}</button>
      </div>

      <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-4" style={capsule}>
        {subjectChip}
        <div className="flex flex-col gap-1.5 min-w-0">
          <p className={kicker} style={{ color: `rgb(${rgb})` }}>Entra&icirc;nement QCM</p>
          <h1 className="m-0 font-jakarta text-[28px] sm:text-[40px] font-extrabold tracking-[-0.035em] leading-[1.1]">{cours.title}</h1>
          <p className="m-0 text-[13px] text-[#6b6b73]">Format et bar&egrave;me du concours &middot; questions r&eacute;dig&eacute;es uniquement &agrave; partir de ton cours.</p>
        </div>
        {meta?.asked > 0 && (
          <p className="m-0 text-[13px] leading-relaxed text-[#45454d]">
            <span className="inline-block align-[-3px] mr-1.5" style={{ color: `rgb(${rgb})` }}><Icon d={I.history} size={15} /></span>
            <strong className="text-[#0d0d0d]">{meta.asked} question{meta.asked > 1 ? 's' : ''}</strong> d&eacute;j&agrave; pos&eacute;e{meta.asked > 1 ? 's' : ''}, les prochaines seront diff&eacute;rentes.{' '}
            <button onClick={resetHistory} disabled={resetting} className="font-bold underline underline-offset-2 decoration-black/20 hover:decoration-black/60 disabled:opacity-50 whitespace-nowrap">
              {resetting ? 'Un instant…' : 'Repartir de zéro'}
            </button>
          </p>
        )}
      </header>

      {errorBox}
      {!meta && !error && (
        <div className="flex flex-col gap-3" aria-hidden="true">
          {[0, 1].map((k) => <div key={k} className="h-32 rounded-[28px] bg-white animate-pulse" style={ring(0.06)} />)}
        </div>
      )}
      {meta && meta.sections.length === 0 && (
        <p className="m-0 rounded-[24px] bg-white px-6 py-8 text-center text-sm text-[#45454d]" style={ring(0.07)}>Ce cours est trop court pour en tirer des QCM.</p>
      )}

      {meta && meta.sections.length > 0 && (
        <>
          <section className="flex flex-col gap-3">
            <p className="m-0 px-1 font-jakarta text-[19px] font-extrabold tracking-[-0.02em]">Sur quoi veux-tu t&rsquo;entra&icirc;ner&nbsp;?</p>
            <div className="rounded-[24px] bg-white p-2 flex flex-col gap-1" style={ring(0.07)}>
              {options.map((s) => {
                const on = section === s.i; const isAll = s.i === 'all';
                const est = Math.max(3, Math.round((s.chars || 0) / 180));
                return (
                  <button key={s.i} onClick={() => setSection(s.i)} aria-pressed={on}
                    className={`w-full text-left flex items-center gap-3 rounded-[16px] px-3.5 py-3 transition-colors ${on ? '' : 'hover:bg-[hsl(0_0%_97%)]'} ${isAll && options.length > 1 ? 'mb-1' : ''}`}
                    style={on ? { background: `rgba(${rgb},.08)`, boxShadow: `inset 0 0 0 1.5px rgba(${rgb},.45)` } : undefined}>
                    <span className="w-[18px] h-[18px] rounded-full shrink-0 grid place-items-center transition-shadow" style={{ boxShadow: `inset 0 0 0 ${on ? '5.5px' : '1.5px'} ${on ? `rgb(${rgb})` : 'rgba(0,0,0,.25)'}` }} />
                    <span className={`flex-1 min-w-0 leading-snug ${isAll ? 'font-jakarta text-[15.5px] font-extrabold' : 'text-[14px] font-semibold text-[#2b2b31]'}`}>{isAll ? s.title : calm(s.title)}</span>
                    <span className="shrink-0 text-[12px] font-semibold text-[#8a8a93] tabular-nums">
                      {isAll ? `${meta.sections.length} partie${meta.sections.length > 1 ? 's' : ''}` : s.chars ? `jusqu’à ${est} QCM` : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Lancement : nombre de questions + bouton, toujours à portée */}
          <section className="sticky bottom-3 max-md:bottom-16 z-10 rounded-[24px] bg-white/95 backdrop-blur pl-4 pr-2.5 py-2.5 sm:pl-6 sm:pr-3 sm:py-3 flex items-center gap-3 sm:gap-5" style={{ boxShadow: '0 14px 40px rgba(15,16,32,.12), inset 0 0 0 1px rgba(0,0,0,.07)' }}>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[12px] font-semibold text-[#8a8a93] truncate">
                {calm(scopeTitle)}{scopeCap < count ? <> &middot; <span className="text-[#45454d]">environ {scopeCap} QCM</span></> : null}
              </p>
              <div className="mt-1 flex items-center gap-1" role="group" aria-label="Nombre de questions">
                {counts.map((n) => (
                  <button key={n} onClick={() => setCount(n)} aria-pressed={count === n}
                    className={`h-9 min-w-[44px] sm:min-w-[52px] px-2.5 rounded-full text-[13.5px] font-bold transition-colors ${count === n ? 'bg-[#141414] text-white' : 'bg-white hover:bg-[hsl(0_0%_96%)]'}`}
                    style={count === n ? undefined : ring(0.1)}>{n}</button>
                ))}
                <span className="ml-1 text-[12.5px] font-semibold text-[#6b6b73] max-sm:hidden">questions</span>
              </div>
            </div>
            <button onClick={() => start()} className={`${black} shrink-0 max-sm:px-5`}>Commencer <Icon d={I.arrow} /></button>
          </section>
          <p className="m-0 -mt-2 px-2 text-[12px] text-[#8a8a93]">Sur une partie courte, il peut y avoir moins de questions que demand&eacute;. Tu pourras en g&eacute;n&eacute;rer d&rsquo;autres &agrave; la fin de chaque s&eacute;rie. En cas de doute sur une correction, ton cours fait foi.</p>
        </>
      )}
    </>
  );
}
