'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { QUESTIONS } from '@/data/questions';
import { subjectById, SubjectLogo } from '@/app/dashboard/subjectStyle';
import { useAuth } from '@/contexts/AuthContext';

/* Jour courant à Paris : la question change à minuit heure française,
   et le serveur comme le navigateur tombent sur la même question. */
const TZ = 'Europe/Paris';
function parisParts(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute };
}
const parisDayIndex = () => { const p = parisParts(); return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 86400000); };
function untilMidnight() {
  const p = parisParts();
  const left = 24 * 60 - (p.h * 60 + p.min);
  const h = Math.floor(left / 60), m = left % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

/* Questions entrelacées par matière : un jour anatomie, le lendemain chimie, etc. */
const ROTATION = (() => {
  const by = {}; const order = [];
  for (const q of QUESTIONS) { if (!by[q.subject]) { by[q.subject] = []; order.push(q.subject); } by[q.subject].push(q); }
  const out = []; const max = Math.max(...order.map((k) => by[k].length));
  for (let i = 0; i < max; i++) for (const k of order) if (by[k][i]) out.push(by[k][i]);
  return out;
})();

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const Arrow = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
);

export default function QuestionDuJour() {
  const { user } = useAuth();
  const moreHref = user ? '/dashboard?open=qcm' : '/inscription';

  const [q] = useState(() => ROTATION[parisDayIndex() % ROTATION.length]);
  const s = subjectById(q.subject) || { id: q.subject, name: '', rgb: '79,70,229' };
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [validated, setValidated] = useState(false);
  const [countdown, setCountdown] = useState(null);

  useEffect(() => {
    const tick = () => setCountdown(untilMidnight());
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, []);

  const correctIdx = q.options.findIndex((o) => o.correct);
  const isCorrect = validated && selectedIdx === correctIdx;

  const optionStyle = (i) => {
    if (validated && i === correctIdx) return { bg: 'rgba(5,150,105,.09)', ring: 'rgba(5,150,105,.55)', text: 'rgb(4,120,87)', badgeBg: 'rgb(5,150,105)', badgeText: '#fff', mark: '✓' };
    if (validated && i === selectedIdx) return { bg: 'rgba(225,29,72,.07)', ring: 'rgba(225,29,72,.5)', text: 'rgb(190,18,60)', badgeBg: 'rgb(225,29,72)', badgeText: '#fff', mark: '✕' };
    if (!validated && i === selectedIdx) return { bg: `rgba(${s.rgb},.08)`, ring: `rgba(${s.rgb},.6)`, text: `rgb(${s.rgb})`, badgeBg: `rgb(${s.rgb})`, badgeText: '#fff' };
    return { bg: '#fff', ring: 'rgba(15,23,42,.09)', text: 'rgb(51,65,85)', badgeBg: 'rgb(241,245,249)', badgeText: 'rgb(100,116,139)', faded: validated };
  };

  return (
    <div className="relative">
      {/* Cartes décoratives derrière */}
      <div aria-hidden="true" className="absolute inset-0 rounded-[28px] rotate-[3deg] translate-x-3 translate-y-2" style={{ background: `rgba(${s.rgb},.10)` }} />
      <div aria-hidden="true" className="absolute inset-0 rounded-[28px] -rotate-[2deg] -translate-x-2 translate-y-1" style={{ background: 'rgba(5,150,105,.07)' }} />

      <div className="relative rounded-[28px] bg-white p-5 sm:p-7 shadow-[0_24px_60px_-28px_rgba(15,23,42,.35)]" style={{ boxShadow: `0 24px 60px -28px rgba(15,23,42,.35), inset 0 0 0 1px rgba(${s.rgb},.14)` }}>
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 h-8 pl-1.5 pr-3 rounded-full text-[12.5px] font-bold" style={{ background: `rgba(${s.rgb},.09)`, color: `rgb(${s.rgb})` }}>
            <span className="w-5 h-5 rounded-full bg-white grid place-items-center"><SubjectLogo id={s.id} size={12} /></span>
            {s.name}
          </span>
          <span className="text-[12px] font-semibold text-slate-400 tabular-nums whitespace-nowrap" suppressHydrationWarning>
            {countdown ? <><span className="hidden sm:inline">Nouvelle question dans </span><span className="sm:hidden">Suivante dans </span>{countdown}</> : 'Question du jour'}
          </span>
        </div>

        <p className="m-0 mt-5 font-jakarta text-[18px] md:text-[20px] font-extrabold tracking-[-0.015em] leading-snug text-slate-900">{q.question}</p>

        <div className="mt-5 flex flex-col gap-2" role="radiogroup" aria-label="Propositions">
          {q.options.map((opt, i) => {
            const st = optionStyle(i);
            return (
              <button key={i} type="button" role="radio" aria-checked={selectedIdx === i} disabled={validated}
                onClick={() => !validated && setSelectedIdx(i)}
                className="group w-full flex items-center gap-3 text-left rounded-[16px] px-3.5 py-3 text-[15px] font-semibold transition-all enabled:hover:-translate-y-px"
                style={{ background: st.bg, color: st.text, boxShadow: `inset 0 0 0 ${st.ring.includes('.09') ? 1 : 2}px ${st.ring}`, opacity: st.faded ? 0.55 : 1 }}>
                <span className="w-7 h-7 shrink-0 rounded-full grid place-items-center text-[12px] font-extrabold transition-colors" style={{ background: st.badgeBg, color: st.badgeText }}>{st.mark || LETTERS[i]}</span>
                <span className="leading-snug">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {!validated ? (
          <>
            <button type="button" onClick={() => selectedIdx !== null && setValidated(true)} disabled={selectedIdx === null}
              className="mt-5 w-full h-[52px] rounded-full bg-[#141414] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-all hover:bg-black/80 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-default">
              {selectedIdx === null ? 'Choisis une réponse' : <>Valider ma réponse <Arrow /></>}
            </button>
            <p className="m-0 mt-3 text-center text-[13px] text-slate-400">
              Envie d&rsquo;en faire plus ?{' '}
              <Link href="/qcm" className="font-bold text-slate-700 hover:text-slate-900">Lancer un QCM</Link>
            </p>
          </>
        ) : (
          <div className="mt-5">
            <div className="rounded-[18px] p-4" style={{ background: isCorrect ? 'rgba(5,150,105,.08)' : 'rgba(225,29,72,.06)' }}>
              <p className="m-0 font-jakarta text-[16px] font-extrabold" style={{ color: isCorrect ? 'rgb(4,120,87)' : 'rgb(190,18,60)' }}>{isCorrect ? 'Bien joué !' : 'Pas cette fois.'}</p>
              <p className="m-0 mt-1 text-[14px] text-slate-600 leading-relaxed">{q.explanation}</p>
            </div>
            <Link href={moreHref} className="mt-4 w-full h-[52px] rounded-full bg-[#141414] text-white text-[15px] font-bold flex items-center justify-center gap-2 hover:bg-black/80 transition-colors">
              {user ? 'Continuer avec d’autres QCM' : 'Continuer gratuitement'} <Arrow />
            </Link>
            {!user && <p className="m-0 mt-2.5 text-center text-[12.5px] text-slate-500">Compte gratuit, sans carte bancaire : 50 QCM corrigés par jour.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
