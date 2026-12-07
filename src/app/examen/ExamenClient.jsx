'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { getProfile, styleFor, BAREMES, programFor } from '@/lib/profile';
import { noteSur20, strategyFor, analyzeAnswers, BAREME_COMMUN } from '@/lib/bareme';
import { facById } from '@/data/facs';
import { fmtMinutes } from '@/data/facExams';
import Link from 'next/link';
import { useTimer } from '@/hooks/useTimer';
import { useSupabaseStats } from '@/hooks/useSupabaseStats';
import { SUBJECTS } from '@/data/subjects';
import { FICHES_DATA } from '@/data/fiches';
import { QUESTIONS } from '@/data/questions';
import { shuffleAllOptions } from '@/utils/shuffle';
import { SUBJECT_COLORS, SUBJECT_ICONS, getSubjectName } from '@/data/constants';
import { useGeminiQuestions } from '@/hooks/useGeminiQuestions';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { usePremium } from '@/contexts/PremiumContext';
import LoginRequiredModal from '@/components/ui/LoginRequiredModal';
import UpgradeModal from '@/components/ui/UpgradeModal';
import { subjectById, SubjectLogo } from '@/app/dashboard/subjectStyle';

const LOADING_TIPS = [
  { icon: '💡', text: 'Relisez vos erreurs après chaque épreuve pour progresser plus vite.' },
  { icon: '🎯', text: 'Visez 70\u00a0% de bonnes réponses avant de passer à un nouveau chapitre.' },
  { icon: '⏱️', text: 'En conditions réelles, comptez ~1\u00a0min\u00a030 par question.' },
  { icon: '📚', text: 'Alternez entre différentes matières pour renforcer la mémorisation.' },
  { icon: '🔁', text: 'La répétition espacée est la clé pour retenir sur le long terme.' },
  { icon: '🧠', text: 'Faire des QCM est plus efficace que relire ses cours passivement.' },
];

/* ========== HELPERS ========== */
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getColors(colorName) {
  return SUBJECT_COLORS[colorName] || SUBJECT_COLORS.primary;
}

function getIconPath(subjectId) {
  return SUBJECT_ICONS[subjectId]?.path || SUBJECT_ICONS.anatomie.path;
}

/* ========== SUB-COMPONENTS ========== */
/* ---------- Langage visuel commun (celui des QCM et de « Fiches et cours ») ----------
   Capsules teintées, cartes blanches cerclées, pastilles blanches et noires. */
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const ring = (a = 0.08) => ({ boxShadow: `inset 0 0 0 1px rgba(0,0,0,${a})` });
const capsule = (rgb, a = 0.10) => ({ background: tint(rgb, a), boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` });
const PILL = 'h-11 px-4 rounded-full bg-white text-[13px] font-bold text-[#0d0d0d] inline-flex items-center justify-center gap-2 transition-colors hover:bg-[hsl(0_0%_97%)] disabled:opacity-50';
const BLACK = 'h-12 px-6 rounded-full bg-[#141414] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors hover:bg-black/80 disabled:opacity-40 disabled:cursor-not-allowed';
const KICK = 'm-0 text-[11.5px] font-extrabold uppercase tracking-[0.07em]';
const H1 = 'm-0 font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-[1.08] text-[#0d0d0d]';
const shell = (onBack) => `pb-16 bg-slate-50 text-[#0d0d0d] ${onBack ? 'pt-6 md:pt-10' : 'pt-24 md:pt-28 min-h-screen'}`;
const EXAM = '228,87,112';      // rose « Examen blanc » du tableau de bord
const COURS = '14,116,144';
const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const ArrowR = ({ className = 'w-4 h-4' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>;
const Spark = ({ className = 'w-4 h-4' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" /></svg>;
const Check = ({ className = 'w-4 h-4', sw = 2.6 }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>;
const Cross = ({ className = 'w-4 h-4', sw = 2.6 }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>;
const CoursIcon = ({ className = 'w-4 h-4' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>;
const ICON = {
  cap: 'M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5',
  clock: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  book: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25',
  pen: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10',
};
const Ico = ({ d, className = 'w-5 h-5', sw = 1.9 }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>;

/* Trois chiffres clés (questions, chrono, correction). */
function Facts({ items, dark = false }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map(([big, small]) => (
        <div key={small} className="rounded-[18px] py-3.5 text-center" style={{ background: dark ? 'rgba(255,255,255,.05)' : 'hsl(0 0% 96%)' }}>
          <span className={`block font-jakarta text-[19px] sm:text-[21px] font-extrabold tracking-[-0.02em] leading-none ${dark ? 'text-white' : ''}`}>{big}</span>
          <span className={`block text-[11.5px] font-semibold mt-1.5 ${dark ? 'text-white/50' : 'text-[#8a8a93]'}`}>{small}</span>
        </div>
      ))}
    </div>
  );
}

/* Choix d'une valeur (nombre de questions, durée) : pastille noire quand choisie. */
function Choice({ active, onClick, big, small }) {
  return (
    <button onClick={onClick} className="rounded-[18px] py-3.5 text-center transition-colors" style={active ? { background: '#141414', color: '#fff' } : { background: '#fff', ...ring(0.1) }}>
      <span className="block font-jakarta text-[16px] sm:text-[20px] font-extrabold tracking-[-0.02em] leading-none whitespace-nowrap">{big}</span>
      {small && <span className={`block text-[11.5px] font-semibold mt-1.5 ${active ? 'text-white/65' : 'text-[#8a8a93]'}`}>{small}</span>}
    </button>
  );
}

/* Bouton retour commun : pastille blanche cerclée, la flèche glisse au survol. */
function BackButton({ onClick, children = 'Retour', className = '' }) {
  return (
    <button onClick={onClick} className={`group ${PILL} pl-3 ${className}`} style={ring(0.08)}>
      <svg className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" /></svg>
      {children}
    </button>
  );
}

function SubjectIcon({ subjectId, className = 'w-5 h-5' }) {
  const path = getIconPath(subjectId);
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  );
}

/* Fenêtre de confirmation commune (quitter, rendre la copie). */
function Modal({ onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[rgba(15,16,32,.45)] backdrop-blur-[3px]" onClick={onClose} />
      <div className="relative bg-white text-[#0d0d0d] rounded-[28px] p-6 max-w-sm w-full animate-[modalEnter_0.25s_ease-out] flex flex-col gap-5" style={{ boxShadow: '0 30px 80px rgba(15,16,32,.25)' }}>{children}</div>
    </div>
  );
}

/* Quit confirmation modal */
function QuitModal({ answered, total, timerFormatted, onContinue, onQuit }) {
  return (
    <Modal onClose={onContinue}>
      <div>
        <h3 className="m-0 font-jakarta font-extrabold text-[22px] tracking-[-0.02em]">Quitter l&rsquo;&eacute;preuve&nbsp;?</h3>
        <p className="m-0 mt-1 text-[14px] text-[#6b6b73]">Ta copie ne sera pas corrig&eacute;e.</p>
      </div>
      <Facts items={[[`${answered}/${total}`, 'Répondues'], [timerFormatted, 'Restant'], ['—', 'Note']]} />
      <div className="flex gap-2">
        <button onClick={onContinue} className={`${BLACK} flex-1 h-11`}>Continuer</button>
        <button onClick={onQuit} className={`${PILL} flex-1 text-red-600`} style={{ boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.3)' }}>Quitter</button>
      </div>
    </Modal>
  );
}

/* Finish confirmation modal */
function FinishModal({ unanswered, onConfirm, onCancel }) {
  return (
    <Modal onClose={onCancel}>
      <div>
        <h3 className="m-0 font-jakarta font-extrabold text-[22px] tracking-[-0.02em]">Rendre ta copie&nbsp;?</h3>
        <p className="m-0 mt-1 text-[14px] text-[#6b6b73]">
          {unanswered > 0
            ? <>Il te reste <strong className="text-amber-700">{unanswered} question{unanswered > 1 ? 's' : ''}</strong> sans r&eacute;ponse.</>
            : <>Tu as r&eacute;pondu &agrave; toutes les questions.</>}
        </p>
      </div>
      <div className="flex gap-2">
        <button onClick={onCancel} className={`${PILL} flex-1`} style={ring(0.12)}>Continuer</button>
        <button onClick={onConfirm} className={`${BLACK} flex-1 h-11`}>Rendre <Check className="w-4 h-4" /></button>
      </div>
    </Modal>
  );
}

/* ========== CHRONO CIRCULAIRE ========== */
function ExamTimerRing({ seconds, totalSeconds, dark = false }) {
  const R = 26;
  const C = 2 * Math.PI * R;
  const frac = totalSeconds > 0 ? Math.max(0, Math.min(1, seconds / totalSeconds)) : 0;
  const urgent = seconds <= 60;
  const low = seconds <= 300;
  const color = urgent ? '#e45770' : low ? '#f59e0b' : (dark ? '#a78bfa' : '#7c3aed');
  const trackColor = urgent ? (dark ? '#3a2030' : '#fee2e2') : (dark ? 'rgba(255,255,255,0.12)' : '#eef0f7');
  const mm = Math.floor(seconds / 60);
  const ss = String(seconds % 60).padStart(2, '0');
  return (
    <div className={`relative shrink-0 ${urgent ? 'ring-urgent' : ''}`} style={{ width: 62, height: 62 }}>
      <svg width="62" height="62" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="31" cy="31" r={R} fill="none" stroke={trackColor} strokeWidth="6" />
        <circle cx="31" cy="31" r={R} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 1s linear, stroke .3s' }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center font-mono font-bold" style={{ fontSize: 12.5, color: urgent ? '#e45770' : (dark ? '#fff' : '#0f1020'), fontVariantNumeric: 'tabular-nums' }}>
        {mm}:{ss}
      </div>
    </div>
  );
}

/* ========== MAIN PAGE COMPONENT ========== */
export default function ExamenPage({ onBack = null, onViewChange = null, initialConfig = null, onOpenMesCours = null }) {
  // ----- State machine -----
  const [view, setView] = useState('hero');
  const [ueSubject, setUeSubject] = useState(null);
  const [ueCount, setUeCount] = useState(30);
  const [ueDuration, setUeDuration] = useState(45);
  // Remonte la vue courante au parent (le dashboard masque la sidebar pendant l'épreuve)
  useEffect(() => { onViewChange?.(view); }, [view, onViewChange]);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [examDuration, setExamDuration] = useState(30);
  const [examQuestionCount, setExamQuestionCount] = useState(20);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [showQuitModal, setShowQuitModal] = useState(false);
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [pendingFiche, setPendingFiche] = useState(null);
  const [customText, setCustomText] = useState('');
  const [customTopic, setCustomTopic] = useState('');
  const [startTime, setStartTime] = useState(null);
  const [flags, setFlags] = useState([]); // questions marquées 🚩 « à revoir »
  const [showGrid, setShowGrid] = useState(false); // grille de réponses
  const [darkFocus, setDarkFocus] = useState(false); // mode focus sombre
  const [pendingQuestions, setPendingQuestions] = useState(null); // épreuve prête, en attente de « Prêt ? »
  const [finishing, setFinishing] = useState(false); // écran « Copie rendue »
  const questionTimesRef = useRef([]); // secondes passées par question
  const lastSwitchRef = useRef(Date.now());
  const currentQRef = useRef(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [correctionOpen, setCorrectionOpen] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeTier, setUpgradeTier] = useState('essentiel');
  const pillsRef = useRef(null);

  // ----- Auth & Premium -----
  const { user, accessToken } = useAuth();
  const { isEssentiel, isPremiumPlus } = usePremium();
  // Épreuve à partir des cours importés (« Mes cours ») : un ou plusieurs, questions mélangées.
  const [myCours, setMyCours] = useState(null);
  const [coursQuery, setCoursQuery] = useState('');
  const [coursSel, setCoursSel] = useState([]);
  const [coursCount, setCoursCount] = useState(20);
  const [coursError, setCoursError] = useState(null);
  useEffect(() => {
    if (!accessToken || (view !== 'modeChoice' && view !== 'coursSelection') || myCours) return;
    let dead = false;
    fetch('/api/mes-cours', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(r => (r.ok ? r.json() : { cours: [] }))
      .then(d => { if (!dead) setMyCours(Array.isArray(d?.cours) ? d.cours : []); })
      .catch(() => { if (!dead) setMyCours([]); });
    return () => { dead = true; };
  }, [accessToken, view, myCours]);
  const prog = useMemo(() => programFor(getProfile(user)), [user]); // UE de la fac d'abord

  // ----- Finish ref for timer callback -----
  const finishRef = useRef(null);

  // ----- Finish exam function -----
  const finishExam = useCallback(() => {
    // Créditer le temps passé sur la question affichée au moment du rendu
    const idx = currentQRef.current;
    if (questionTimesRef.current[idx] != null) {
      questionTimesRef.current[idx] += Math.round((Date.now() - lastSwitchRef.current) / 1000);
    }
    lastSwitchRef.current = Date.now();
    // Écran « Copie rendue » avant la correction
    setFinishing(true);
    setTimeout(() => { setFinishing(false); setView('results'); }, 1800);
  }, []);

  // Keep finishRef in sync
  useEffect(() => {
    finishRef.current = finishExam;
  }, [finishExam]);

  // Mode focus sombre : préférence persistée
  useEffect(() => {
    try { if (localStorage.getItem('exam_dark_focus') === '1') setDarkFocus(true); } catch {}
  }, []);
  const toggleDarkFocus = useCallback(() => {
    setDarkFocus(d => { try { localStorage.setItem('exam_dark_focus', d ? '0' : '1'); } catch {} return !d; });
  }, []);

  // ----- Timer hook: countdown -----
  const timer = useTimer({
    mode: 'down',
    durationMinutes: examDuration,
    onExpire: () => finishRef.current?.(),
  });

  // ----- Gemini AI -----
  const { generateQuestions: generateAIQuestions, isGenerating } = useGeminiQuestions();

  // ----- Stats -----
  const [stats, setStats] = useSupabaseStats(user?.id, 'examen_stats');

  const totalDone = stats.sessions?.length || 0;
  const avgScore = totalDone > 0 ? Math.round(stats.sessions.reduce((a, s) => a + (s.percentage || 0), 0) / totalDone) : 0;
  const fichesCount = FICHES_DATA?.length || 0;

  // ----- Static question selection (fallback) -----
  const generateStaticQuestions = useCallback((source, count) => {
    let pool = [];
    if (source.type === 'fiche') {
      pool = QUESTIONS.filter(q => q.subject === source.subject);
    } else if (source.type === 'custom') {
      if (source.subject) {
        pool = QUESTIONS.filter(q => q.subject === source.subject);
      } else {
        pool = [...QUESTIONS];
      }
    } else if (source.type === 'mixed') {
      pool = QUESTIONS.filter(q => prog.has(q.subject));
    } else if (source.subjectId) {
      pool = QUESTIONS.filter(q => q.subject === source.subjectId);
    } else {
      pool = [...QUESTIONS];
    }
    const shuffled = shuffleArray(pool);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }, [prog]);

  // ----- Helper to launch exam with questions -----
  const startWithQuestions = useCallback((qs) => {
    if (!qs || qs.length === 0) {
      setView('hero');
      return;
    }
    // Propositions mélangées (voir utils/shuffle)
    setQuestions(shuffleAllOptions(qs));
    setAnswers(new Array(qs.length).fill(null));
    setFlags(new Array(qs.length).fill(false));
    questionTimesRef.current = new Array(qs.length).fill(0);
    lastSwitchRef.current = Date.now();
    currentQRef.current = 0;
    setShowGrid(false);
    setCurrentQ(0);
    timer.reset();
    setView('ready'); // écran « Prêt ? » avant de lancer le chrono
  }, [timer]);

  // Démarre réellement l'épreuve (chrono) depuis l'écran « Prêt ? »
  const beginExam = useCallback(() => {
    lastSwitchRef.current = Date.now();
    setStartTime(Date.now());
    timer.reset();
    setTimeout(() => timer.start(), 50);
    setView('exam');
  }, [timer]);

  // ----- Launch exam (AI generation + static fallback) -----
  const launchExam = useCallback(async (source) => {
    if (!user) {
      setShowLoginModal(true);
      return;
    }
    // Examen complet (40q) et épreuve sur ses cours = Premium+ requis
    if (source.type === 'mixed' || source.type === 'cours') {
      if (!isPremiumPlus) {
        setUpgradeTier('premium+');
        setShowUpgradeModal(true);
        return;
      }
    } else {
      // Examen classique = Essentiel requis
      if (!isEssentiel) {
        setUpgradeTier('essentiel');
        setShowUpgradeModal(true);
        return;
      }
    }
    setSelectedTopic(source);

    let duration = 30;
    let qCount = 20;
    if (source.type === 'mixed') {
      duration = 60;
      qCount = 40;
    } else if (source.type === 'ue' || source.type === 'cours') {
      // Épreuve par UE : format choisi par l'étudiant, noté au barème commun
      duration = source.duration || 45;
      qCount = source.count || 30;
    }
    setExamDuration(duration);
    setExamQuestionCount(qCount);
    setView('loading');

    // Épreuve sur ses cours : chaque cours rédige sa part (depuis son seul contenu), puis tout est mélangé.
    if (source.type === 'cours') {
      const k = source.ids.length; const base = Math.floor(qCount / k); let rest = qCount % k;
      const want = source.ids.map(() => base + (rest-- > 0 ? 1 : 0));
      const res = await Promise.allSettled(source.ids.map((id, i) =>
        fetch(`/api/mes-cours/${id}/qcm`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ section: 'all', n: want[i] + 2 }) })
          .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'La rédaction des questions a échoué.'); return (d.questions || []).slice(0, want[i]).map(q => ({ ...q, subject: source.subjects[i] || null, coursTitle: k > 1 ? source.titles[i] : null })); })));
      const qs = res.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
      if (qs.length < 2) {
        const err = res.find(r => r.status === 'rejected');
        setCoursError(err?.reason?.message || 'Impossible de rédiger cette épreuve. Réessaie dans un instant.');
        setView('coursSelection');
        return;
      }
      // Cours courts : moins de questions que demandé → le chrono suit (1 min 30 par question).
      if (qs.length < qCount) {
        setExamDuration(Math.max(5, Math.round(qs.length * 1.5)));
        setExamQuestionCount(qs.length);
        setSelectedTopic(t => ({ ...t, count: qs.length, asked: qCount }));
      }
      startWithQuestions(k > 1 ? shuffleArray(qs) : qs);
      return;
    }

    // Try AI generation first
    const subjectId = source.subject || source.subjectId || null;
    const subjectName = subjectId
      ? (source.subjectName || getSubjectName(subjectId))
      : (source.title || source.subjectName || 'Toutes les matières PASS/LAS');
    const ficheTopic = source.type === 'mixed' ? null : (source.title || null);

    const aiResult = await generateAIQuestions(subjectId, subjectName, qCount, 'examen', ficheTopic, null, styleFor(getProfile(user)));
    if (aiResult?.questions?.length > 0) {
      startWithQuestions(aiResult.questions.slice(0, qCount));
      return;
    }

    // Fallback to static questions
    const qs = generateStaticQuestions(source, qCount);
    startWithQuestions(qs);
  }, [user, accessToken, isEssentiel, isPremiumPlus, generateStaticQuestions, generateAIQuestions, startWithQuestions, timer]);

  // ----- Fiche selection -----
  const selectFiche = useCallback((ficheId) => {
    const fiche = FICHES_DATA.find(f => f.id === ficheId);
    if (!fiche) return;
    const subject = SUBJECTS.find(s => s.id === fiche.subject);
    setPendingFiche({ fiche, subject });
    setView('ficheConfirm');
  }, []);

  const confirmFicheStart = useCallback(() => {
    if (!pendingFiche) return;
    const { fiche, subject } = pendingFiche;
    setPendingFiche(null);
    launchExam({
      type: 'fiche',
      subject: fiche.subject,
      subjectName: subject?.name || '',
      title: fiche.title,
      summary: fiche.summary,
    });
  }, [pendingFiche, launchExam]);

  // ----- Custom exam start -----
  const startCustomExam = useCallback(() => {
    if (!customText.trim()) return;
    launchExam({
      type: 'custom',
      subject: null,
      subjectName: 'Sujet libre',
      title: customText.trim().length > 60 ? customText.trim().substring(0, 57) + '...' : customText.trim(),
    });
  }, [customText, launchExam]);

  // ----- Helpers réponses (mono ou multi) -----
  const isAnswered = (a) => Array.isArray(a) ? a.length > 0 : a !== null;
  const answerLabel = (a) => !isAnswered(a) ? '—' : (Array.isArray(a) ? [...a].sort((x, y) => x - y).map(i => String.fromCharCode(65 + i)).join('') : String.fromCharCode(65 + a));
  const isAnswerCorrect = (q, a) => {
    const correctIdx = q.options.map((o, i) => o.correct ? i : -1).filter(i => i >= 0);
    if (q.multi) {
      if (!Array.isArray(a) || a.length === 0) return false;
      const sel = [...a].sort().join(',');
      return sel === correctIdx.sort().join(',');
    }
    return a === correctIdx[0];
  };

  // ----- Exam interactions (NO instant feedback) -----
  const selectOption = useCallback((optionIndex) => {
    const q = questions[currentQ];
    const newAnswers = [...answers];
    if (q?.multi) {
      const cur = Array.isArray(newAnswers[currentQ]) ? newAnswers[currentQ] : [];
      newAnswers[currentQ] = cur.includes(optionIndex) ? cur.filter(i => i !== optionIndex) : [...cur, optionIndex];
    } else {
      newAnswers[currentQ] = optionIndex;
    }
    setAnswers(newAnswers);
  }, [answers, currentQ, questions]);

  // Créditer le temps passé sur la question courante avant d'en changer
  const switchQuestion = useCallback((index) => {
    const prev = currentQRef.current;
    if (questionTimesRef.current[prev] != null) {
      questionTimesRef.current[prev] += Math.round((Date.now() - lastSwitchRef.current) / 1000);
    }
    lastSwitchRef.current = Date.now();
    currentQRef.current = index;
    setCurrentQ(index);
  }, []);

  const goToQuestion = useCallback((index) => {
    switchQuestion(index);
  }, [switchQuestion]);

  const prevQuestion = useCallback(() => {
    if (currentQ > 0) switchQuestion(currentQ - 1);
  }, [currentQ, switchQuestion]);

  const nextQuestion = useCallback(() => {
    if (currentQ < questions.length - 1) switchQuestion(currentQ + 1);
  }, [currentQ, questions.length, switchQuestion]);

  const toggleFlag = useCallback(() => {
    setFlags(f => f.map((v, i) => i === currentQ ? !v : v));
  }, [currentQ]);

  // ----- Confirm finish -----
  const confirmFinish = useCallback(() => {
    const unanswered = answers.filter(a => !(Array.isArray(a) ? a.length > 0 : a !== null)).length;
    if (unanswered > 0) {
      setShowFinishModal(true);
    } else {
      timer.stop();
      finishExam();
    }
  }, [answers, timer, finishExam]);

  const doFinish = useCallback(() => {
    setShowFinishModal(false);
    timer.stop();
    finishExam();
  }, [timer, finishExam]);

  // ----- Quit -----
  const confirmQuit = useCallback(() => {
    timer.stop();
    setShowQuitModal(false);
    if (onBack) { onBack(); } else { setView('hero'); }
  }, [timer, onBack]);

  // ----- Refaire une épreuve passée (depuis Progression) : mêmes questions, même durée -----
  useEffect(() => {
    if (initialConfig?.type !== 'replay' || !initialConfig.questions?.length) return;
    const t = initialConfig.topic || {};
    setSelectedTopic({ ...t, type: t.type === 'ue' ? 'ue' : (t.type || 'custom'), replay: true });
    setExamDuration(t.durationMin || Math.max(5, Math.round(initialConfig.questions.length * 1.5)));
    setExamQuestionCount(initialConfig.questions.length);
    startWithQuestions(initialConfig.questions);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- Save stats on results -----
  useEffect(() => {
    if (view !== 'results' || questions.length === 0) return;

    const elapsed = startTime ? Math.round((Date.now() - startTime) / 1000) : 0;

    let correct = 0;
    questions.forEach((q, i) => {
      if (isAnswerCorrect(q, answers[i])) correct++;
    });

    const pct = Math.round((correct / questions.length) * 100);

    let subjectId = selectedTopic?.subject || 'custom';
    let subjectName = selectedTopic?.subjectName || 'Sujet libre';
    if (selectedTopic?.type === 'mixed') {
      subjectId = 'mixed';
      subjectName = 'Examen complet';
    }

    const profileBareme = BAREME_COMMUN; // même barème pour tous
    const note20 = selectedTopic?.type === 'ue' ? noteSur20(questions, answers, profileBareme) : null;
    // Détail de l'épreuve (questions, cases cochées, correction) : relecture et « refaire » depuis Progression.
    const sessionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : null;
    if (sessionId && supabase && user) {
      const items = questions.map((q, i) => {
        const a = answers[i];
        const picked = Array.isArray(a) ? a : (Number.isInteger(a) ? [a] : []);
        return {
          question: q.question, subject: q.subject || selectedTopic?.subject || null, explanation: q.explanation || null,
          options: (q.options || []).map(o => ({ text: o.text, correct: !!o.correct })),
          picked, multi: !!q.multi, selected: !q.multi && Number.isInteger(a) ? a : null,
          idk: picked.length === 0, correct: isAnswerCorrect(q, a),
        };
      });
      supabase.auth.getSession().then(({ data }) => {
        const token = data?.session?.access_token;
        if (!token) return;
        return fetch('/api/qcm-details', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ id: sessionId, topic: { type: selectedTopic?.type || 'custom', subject: selectedTopic?.subject || null, subjectName, title: selectedTopic?.title || subjectName, durationMin: examDuration, count: questions.length, exam: true }, items }),
        });
      }).catch(() => {}); // le détail est un bonus : l'épreuve reste enregistrée sans lui
    }
    setStats(prev => {
      const newSession = {
        ...(sessionId ? { id: sessionId, detail: true } : {}),
        subject: subjectId,
        subjectName,
        correct,
        total: questions.length,
        percentage: pct,
        duration: elapsed,
        date: new Date().toISOString(),
        ...(note20 != null ? { ue: true, note20, bareme: profileBareme } : {}),
      };
      const sessions = [newSession, ...(prev.sessions || [])].slice(0, 50);
      return { ...prev, sessions, totalCorrect: (prev.totalCorrect || 0) + correct, totalAnswered: (prev.totalAnswered || 0) + questions.length };
    });
    // Only run once when entering results
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // ----- Loading tips rotation -----
  useEffect(() => {
    if (view !== 'loading') return;
    const interval = setInterval(() => setTipIndex(prev => (prev + 1) % LOADING_TIPS.length), 3500);
    return () => clearInterval(interval);
  }, [view]);

  // ----- Auto-scroll active pill -----
  useEffect(() => {
    if (view !== 'exam' || !pillsRef.current) return;
    const active = pillsRef.current.children[currentQ];
    if (active) active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [currentQ, view]);

  // ----- Filtered fiches -----
  const getFilteredFiches = useCallback(() => {
    let fiches = FICHES_DATA || [];
    if (subjectFilter !== 'all') fiches = fiches.filter(f => f.subject === subjectFilter);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      fiches = fiches.filter(f => f.title.toLowerCase().includes(q) || f.summary.toLowerCase().includes(q));
    }
    return fiches;
  }, [subjectFilter, searchQuery]);

  // ==================== RENDER VIEWS ====================

  // En mode embarqué (dashboard), on saute le hero → modeChoice directement
  if (view === 'hero' && onBack) {
    setView('modeChoice');
    return null;
  }

  // ===== HERO VIEW =====
  if (view === 'hero') {
    return (
      <>
        <section className="gradient-hero noise-overlay dot-grid pt-28 pb-14 md:pt-36 md:pb-20 relative overflow-hidden">
          <div className="blob-1" />
          <div className="blob-2" />
          <div className="absolute w-[280px] h-[280px] bg-violet-300/10 rounded-full blur-[80px] top-1/3 left-1/2 -translate-x-1/2 pointer-events-none" />
          <div className="geo-circle-light w-40 h-40 top-24 right-[10%] hidden lg:block" />
          <div className="geo-ring-light w-64 h-64 -bottom-16 left-[5%] hidden lg:block" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
              {/* Left: Text */}
              <div>
                <div className="inline-flex items-center gap-2 bg-white/80 backdrop-blur px-4 py-2 rounded-full border border-primary-200 mb-6">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                  </span>
                  <span className="text-sm font-semibold text-primary-700">Conditions r&eacute;elles</span>
                </div>
                <h1 className="text-4xl sm:text-5xl font-black text-gray-900 leading-[1.1] mb-5">
                  Entra&icirc;nez-vous en{' '}
                  <span className="bg-gradient-to-r from-primary-600 via-violet-600 to-primary-500 bg-clip-text text-transparent">
                    conditions r&eacute;elles
                  </span>
                </h1>
                <p className="text-lg text-gray-600 leading-relaxed mb-8 max-w-xl">
                  Des questions de niveau concours, un chronomètre et une{' '}
                  <strong className="text-gray-900">correction d&eacute;taill&eacute;e</strong> &agrave; la fin.
                  &Eacute;preuve classique de 20 questions en 30 min ou{' '}
                  <strong className="text-gray-900">examen complet</strong> de 40 questions en 60 min.
                </p>
                {/* Stats row */}
                <div className="flex flex-wrap items-center gap-5 sm:gap-6 mb-8">
                  <div className="flex items-center gap-3 transition-transform hover:-translate-y-0.5">
                    <div className="w-11 h-11 bg-violet-100 rounded-xl flex items-center justify-center">
                      <svg className="w-5 h-5 text-violet-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" /></svg>
                    </div>
                    <div>
                      <div className="text-xl font-black text-gray-900">&infin;</div>
                      <div className="text-xs font-medium text-gray-500">Questions</div>
                    </div>
                  </div>
                  <div className="w-px h-10 bg-gray-200/60 hidden sm:block" />
                  <div className="flex items-center gap-3 transition-transform hover:-translate-y-0.5">
                    <div className="w-11 h-11 bg-amber-100 rounded-xl flex items-center justify-center">
                      <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>
                    </div>
                    <div>
                      <div className="text-xl font-black text-gray-900">30-60 min</div>
                      <div className="text-xs font-medium text-gray-500">Par &eacute;preuve</div>
                    </div>
                  </div>
                  <div className="w-px h-10 bg-gray-200/60 hidden sm:block" />
                  <div className="flex items-center gap-3 transition-transform hover:-translate-y-0.5">
                    <div className="w-11 h-11 bg-emerald-100 rounded-xl flex items-center justify-center">
                      <svg className="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5" /></svg>
                    </div>
                    <div>
                      <div className="text-xl font-black text-gray-900">6</div>
                      <div className="text-xs font-medium text-gray-500">Mati&egrave;res</div>
                    </div>
                  </div>
                </div>
                {/* CTA */}
                <button
                  onClick={() => setView('modeChoice')}
                  className="group px-8 py-4 bg-gray-900 text-white font-bold rounded-2xl hover:bg-gray-800 transition-all shadow-lg shadow-gray-900/20 flex items-center gap-3 text-lg"
                >
                  Commencer une &eacute;preuve
                  <svg className="w-5 h-5 transition-transform group-hover:translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
                </button>
              </div>

              {/* Right: Mock exam preview */}
              <div className="flex justify-center lg:justify-end">
                <div className="w-full max-w-sm">
                  <div className="animate-[mockFloat_5s_ease-in-out_infinite] bg-white rounded-2xl shadow-xl shadow-primary-500/10 border border-gray-100 p-5 mb-4">
                    <div className="flex items-center justify-between mb-4">
                      <span className="px-3 py-1 bg-primary-100 text-primary-700 text-xs font-bold rounded-full">Anatomie</span>
                      <div className="flex items-center gap-1.5 bg-gray-100 px-3 py-1.5 rounded-lg">
                        <svg className="w-3.5 h-3.5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>
                        <span className="text-sm font-mono font-bold text-gray-700">24:37</span>
                      </div>
                    </div>
                    <p className="text-sm font-bold text-gray-900 mb-3 leading-relaxed">Quel muscle est responsable de la flexion de l&apos;avant-bras sur le bras ?</p>
                    <div className="space-y-2">
                      <div className="px-4 py-2.5 rounded-xl border-2 border-gray-200 text-xs font-medium text-gray-600 flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500">A</span>
                        Triceps brachial
                      </div>
                      <div className="px-4 py-2.5 rounded-xl border-2 border-primary-500 bg-primary-50 text-xs font-medium text-primary-700 flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-primary-100 flex items-center justify-center text-[10px] font-bold text-primary-700">B</span>
                        Biceps brachial
                      </div>
                      <div className="px-4 py-2.5 rounded-xl border-2 border-gray-200 text-xs font-medium text-gray-600 flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500">C</span>
                        Delto&iuml;de
                      </div>
                    </div>
                    <div className="flex justify-center gap-1.5 mt-4">
                      {[1, 2, 3, 4, 5].map(n => (
                        <span key={n} className={`w-5 h-5 rounded text-[9px] font-bold flex items-center justify-center ${n === 3 ? 'bg-primary-500 text-white shadow-sm' : n <= 2 ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-400'}`}>{n}</span>
                      ))}
                      <span className="text-[9px] text-gray-400 flex items-center">...</span>
                      <span className="w-5 h-5 rounded bg-gray-100 text-gray-400 text-[9px] font-bold flex items-center justify-center">20</span>
                    </div>
                  </div>
                  {totalDone > 0 ? (
                    <div className="animate-[mockFloat_5s_ease-in-out_infinite_1.5s] bg-white rounded-2xl shadow-lg shadow-primary-500/5 border border-gray-100 p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center">
                          <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" /></svg>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">{totalDone} &eacute;preuve{totalDone > 1 ? 's' : ''}</p>
                          <p className="text-xs text-gray-500">Score moyen : <strong className={avgScore >= 70 ? 'text-emerald-600' : avgScore >= 50 ? 'text-amber-600' : 'text-red-600'}>{avgScore}%</strong></p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="animate-[mockFloat_5s_ease-in-out_infinite_1.5s] bg-gradient-to-br from-primary-600 to-violet-600 rounded-2xl shadow-lg shadow-primary-500/20 p-4 text-white">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" /></svg>
                        </div>
                        <div>
                          <p className="text-sm font-bold">Correction &agrave; la fin</p>
                          <p className="text-xs text-white/70">Explications d&eacute;taill&eacute;es pour chaque question</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  // ===== MODE CHOICE VIEW =====
  // Couleur de l'épreuve en cours : matière, cours importés, thème libre ou examen complet.
  const topicRgb = (t = selectedTopic) => {
    if (!t) return EXAM;
    if (t.type === 'mixed') return EXAM;
    if (t.subject && subjectById(t.subject)) return subjectById(t.subject).rgb;
    if (t.type === 'cours') return COURS;
    if (t.type === 'custom') return '124,58,237';
    return '79,70,229';
  };
  const topicLabel = selectedTopic?.type === 'mixed' ? 'Examen complet' : (selectedTopic?.title || selectedTopic?.subjectName || 'Épreuve');
  const modals = (
    <>
      {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
      {showUpgradeModal && <UpgradeModal requiredTier={upgradeTier} onClose={() => setShowUpgradeModal(false)} />}
    </>
  );
  const rowCls = 'group w-full flex items-center gap-3.5 px-3 py-3 rounded-[18px] text-left hover:bg-[hsl(0_0%_97%)] transition-colors';
  const arrow = <span className="w-9 h-9 rounded-full grid place-items-center shrink-0 bg-[hsl(0_0%_95%)] text-[#2b2b31] transition-colors group-hover:bg-[#141414] group-hover:text-white"><ArrowR /></span>;
  const searchBox = ({ value, onChange, placeholder, rgb, onEnter, autoFocus = false }) => (
    <div className="flex items-center gap-3 rounded-[22px] bg-white pl-5 pr-2 h-[58px] transition-shadow focus-within:shadow-[inset_0_0_0_2px_rgba(var(--r),.55),0_0_0_5px_rgba(var(--r),.10)]" style={{ ...ring(0.1), '--r': rgb }}>
      <svg className="w-5 h-5 shrink-0" style={{ color: `rgb(${rgb})` }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
      <input type="text" autoFocus={autoFocus} value={value} onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onEnter?.(); }} placeholder={placeholder} aria-label={placeholder}
        className="flex-1 min-w-0 text-[16px] placeholder-[#9a9aa3] outline-none bg-transparent" />
      {value && <button onClick={() => onChange('')} aria-label="Effacer" className="w-10 h-10 rounded-full grid place-items-center text-[#8a8a93] hover:bg-black/[0.04]"><Cross className="w-4 h-4" /></button>}
    </div>
  );

  // ===== LANCEUR : quelle épreuve ? =====
  if (view === 'modeChoice') {
    const nCours = myCours?.length || 0;
    const TILES = [
      { key: 'ue', rgb: '79,70,229', title: 'Une UE', sub: 'Format concours', icon: <Ico d={ICON.clock} />, go: () => { setUeSubject(null); setView('ueSelection'); } },
      { key: 'fiche', rgb: '5,150,105', title: 'Une fiche', sub: `${fichesCount} fiches`, icon: <Ico d={ICON.book} />, go: () => { setSubjectFilter('all'); setSearchQuery(''); setView('fichesSelection'); } },
      { key: 'cours', rgb: COURS, title: 'Mes cours', sub: myCours === null ? 'Un ou plusieurs' : nCours ? `${nCours} cours, mélangeables` : 'Importe le tien', icon: <CoursIcon className="w-5 h-5" />, go: () => { setCoursQuery(''); setCoursError(null); setView('coursSelection'); } },
      { key: 'custom', rgb: '124,58,237', title: 'Un thème libre', sub: 'Rédigé par l’IA', icon: <Ico d={ICON.pen} />, go: () => setView('customSelection') },
    ];
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4 md:pt-6">
          {onBack ? <BackButton onClick={onBack} className="md:hidden self-start">Tableau de bord</BackButton> : <BackButton onClick={() => setView('hero')} className="self-start" />}

          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-7 pb-6 sm:px-9 sm:pt-10 sm:pb-9 flex flex-col gap-1.5" style={capsule(EXAM, 0.09)}>
            <h1 className={H1}>Quelle &eacute;preuve veux-tu passer&nbsp;?</h1>
            <p className="m-0 text-[15px] text-[#45454d]">Chrono, pas de correction pendant l&rsquo;&eacute;preuve, note &agrave; la fin.</p>
          </header>

          {/* Examen complet : l'épreuve phare */}
          <button onClick={() => setView('mixedConfirm')} className="group w-full rounded-[24px] bg-white p-4 sm:p-5 flex items-center gap-4 text-left transition-transform hover:-translate-y-0.5" style={ring(0.08)}>
            <span className="w-12 h-12 rounded-[15px] grid place-items-center shrink-0 text-white" style={{ background: `rgb(${EXAM})` }}><Ico d={ICON.cap} className="w-6 h-6" /></span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2 flex-wrap">
                <span className="font-jakarta text-[17px] sm:text-[18px] font-extrabold tracking-[-0.02em] leading-tight">Examen complet</span>
                {!isPremiumPlus && <span className="h-6 px-2 rounded-full inline-flex items-center text-[10.5px] font-extrabold uppercase tracking-[0.04em] bg-amber-100 text-amber-800">Premium</span>}
              </span>
              <span className="block text-[13px] text-[#6b6b73] mt-0.5">40 questions &middot; 60 min &middot; tout le programme</span>
            </span>
            <span className="hidden sm:block shrink-0"><span className={`${BLACK} h-11 px-5`}>Commencer <ArrowR /></span></span>
            <span className="sm:hidden w-10 h-10 rounded-full bg-[#141414] text-white grid place-items-center shrink-0"><ArrowR /></span>
          </button>

          <p className={`${KICK} px-1 mt-1 text-[#6b6b73]`}>Ou une &eacute;preuve cibl&eacute;e</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {TILES.map(m => (
              <button key={m.key} onClick={m.go} className="group rounded-[22px] bg-white p-4 flex flex-col items-start gap-3 text-left transition-transform hover:-translate-y-0.5" style={ring(0.08)}>
                <span className="w-10 h-10 rounded-[13px] grid place-items-center shrink-0" style={{ background: `rgba(${m.rgb},.1)`, color: `rgb(${m.rgb})` }}>{m.icon}</span>
                <span className="min-w-0">
                  <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-tight">{m.title}</span>
                  <span className="block text-[12.5px] text-[#8a8a93] mt-0.5 truncate">{m.sub}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        {modals}
      </section>
    );
  }

  // ===== CONFIRMATION DE L'EXAMEN COMPLET =====
  if (view === 'mixedConfirm') {
    const facName = facById(getProfile(user).fac)?.name?.replace(/^Université (de |d’|d')?/i, '');
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setView('modeChoice')} className="self-start" />
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-1.5" style={capsule(EXAM, 0.09)}>
            <h1 className={H1}>Examen complet</h1>
            <p className="m-0 text-[15px] text-[#45454d]">40 questions m&eacute;lang&eacute;es sur {prog.known && facName ? `le programme de ${facName}` : 'tout le tronc commun'}, comme le jour J.</p>
          </header>
          <div className="rounded-[28px] bg-white p-5 sm:p-7 flex flex-col gap-5" style={ring(0.08)}>
            <Facts items={[['40', 'questions'], ['60 min', 'chrono'], ['À la fin', 'correction']]} />
            <div>
              <p className={`${KICK} text-[#8a8a93]`}>Mati&egrave;res tir&eacute;es</p>
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {prog.subjects.map(su => (
                  <span key={su.id} className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#2b2b31]" style={{ background: 'hsl(0 0% 96%)' }}>
                    <span className="w-2 h-2 rounded-full" style={{ background: `rgb(${subjectById(su.id)?.rgb || '79,70,229'})` }} />{su.name}
                  </span>
                ))}
              </div>
            </div>
            <button onClick={() => launchExam({ type: 'mixed' })} className={`${BLACK} w-full`}>Lancer l&rsquo;examen complet <ArrowR /></button>
            <p className="m-0 -mt-2 text-center text-[12.5px] text-[#8a8a93]">Pr&eacute;vois une heure au calme. Si tu quittes, l&rsquo;&eacute;preuve n&rsquo;est pas compt&eacute;e.</p>
          </div>
        </div>
        {modals}
      </section>
    );
  }

  // ===== ÉPREUVE PAR UE =====
  if (view === 'ueSelection') {
    const bar = BAREMES.find(b => b.id === BAREME_COMMUN) || BAREMES[0];
    const chosen = ueSubject ? SUBJECTS.find(x => x.id === ueSubject) : null;
    const pickSubject = (id) => { setUeSubject(id); setUeCount(30); setUeDuration(45); };
    const rgbOf = (id) => subjectById(id)?.rgb || '79,70,229';

    if (!chosen) {
      return (
        <section className={shell(onBack)}>
          <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
            <BackButton onClick={() => setView('modeChoice')} className="self-start" />
            <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-1.5" style={capsule('79,70,229', 0.09)}>
              <h1 className={H1}>Une UE</h1>
              <p className="m-0 text-[15px] text-[#45454d]">Format concours, note sur 20. Tu choisis ensuite la dur&eacute;e.</p>
            </header>
            <div className="rounded-[24px] bg-white p-1.5 grid grid-cols-1 sm:grid-cols-2" style={ring(0.08)}>
              {[...prog.subjects, ...prog.others].map(sub => {
                const rgb = rgbOf(sub.id);
                return (
                  <button key={sub.id} onClick={() => pickSubject(sub.id)} className={rowCls}>
                    <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}><SubjectIcon subjectId={sub.id} className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-snug truncate">{sub.name}</span>
                      {sub.facLabel && sub.facLabel !== sub.name && <span className="block text-[12.5px] text-[#8a8a93] truncate">{sub.facLabel}</span>}
                    </span>
                    {arrow}
                  </button>
                );
              })}
            </div>
          </div>
          {modals}
        </section>
      );
    }

    const rgb = rgbOf(chosen.id);
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setUeSubject(null)} className="self-start">Changer d&rsquo;UE</BackButton>
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex items-center gap-4" style={capsule(rgb, 0.1)}>
            <span className="w-14 h-14 rounded-[17px] grid place-items-center shrink-0 text-white" style={{ background: `rgb(${rgb})` }}><SubjectIcon subjectId={chosen.id} className="w-6 h-6" /></span>
            <div className="min-w-0 flex flex-col gap-1">
              <h1 className={H1}>{chosen.name}</h1>
              <p className="m-0 text-[14.5px] text-[#45454d]">Note sur 20 au bar&egrave;me {bar.label.toLowerCase()}.</p>
            </div>
          </header>
          <div className="rounded-[28px] bg-white p-5 sm:p-7 flex flex-col gap-5" style={ring(0.08)}>
            <div>
              <p className={KICK} style={{ color: `rgb(${rgb})` }}>Questions</p>
              <div className="grid grid-cols-4 gap-2 mt-2.5">{[20, 30, 40, 50].map(n => <Choice key={n} active={ueCount === n} onClick={() => setUeCount(n)} big={n} small="QCM" />)}</div>
            </div>
            <div>
              <p className={KICK} style={{ color: `rgb(${rgb})` }}>Dur&eacute;e</p>
              <div className="grid grid-cols-4 gap-2 mt-2.5">{[30, 45, 60, 90].map(n => <Choice key={n} active={ueDuration === n} onClick={() => setUeDuration(n)} big={fmtMinutes(n)} />)}</div>
            </div>
            <button onClick={() => launchExam({ type: 'ue', subject: chosen.id, subjectName: chosen.name, title: chosen.name, count: ueCount, duration: ueDuration })} className={`${BLACK} w-full`}>
              Lancer &middot; {ueCount} QCM &middot; {fmtMinutes(ueDuration)} <ArrowR />
            </button>
          </div>
        </div>
        {modals}
      </section>
    );
  }

  // ===== UNE FICHE : matières → fiches, ou recherche directe =====
  if (view === 'fichesSelection') {
    const filteredFiches = getFilteredFiches();
    const orderedSubjects = [...prog.subjects, ...prog.others];
    const countOf = (id) => FICHES_DATA.filter(f => f.subject === id).length;
    const rgbOf = (id) => subjectById(id)?.rgb || '79,70,229';
    const nameOf = (id) => SUBJECTS.find(s => s.id === id)?.name || '';
    const sel = subjectFilter !== 'all' ? (orderedSubjects.find(s => s.id === subjectFilter) || { id: subjectFilter, name: nameOf(subjectFilter) }) : null;
    const rgb = sel ? rgbOf(sel.id) : '5,150,105';
    const back = () => { if (sel) { setSubjectFilter('all'); setSearchQuery(''); } else setView('modeChoice'); };
    const searching = !!searchQuery.trim();
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={back} className="self-start">{sel ? 'Toutes les matières' : 'Retour'}</BackButton>
          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-5" style={capsule(rgb, 0.09)}>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>{sel ? sel.name : 'Une fiche'}</h1>
              <p className="m-0 text-[15px] text-[#45454d]">20 questions en 30 min, sur le contenu de la fiche.</p>
            </div>
            {searchBox({ value: searchQuery, onChange: setSearchQuery, placeholder: sel ? `Rechercher en ${sel.name}…` : 'Rechercher une fiche…', rgb })}
          </header>

          {searching || sel ? (
            filteredFiches.length === 0 ? (
              <div className="rounded-[24px] bg-white px-6 py-10 text-center" style={ring(0.08)}>
                <p className="m-0 font-jakarta text-[16px] font-extrabold">Aucune fiche trouv&eacute;e</p>
                <p className="m-0 mt-1 text-[13.5px] text-[#6b6b73]">Essaie un autre terme{sel ? ' ou une autre matière' : ''}.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {searching && <p className="m-0 px-1 text-[12.5px] font-semibold text-[#8a8a93]">{filteredFiches.length} fiche{filteredFiches.length > 1 ? 's' : ''}</p>}
                <div className="rounded-[24px] bg-white p-1.5 flex flex-col" style={ring(0.08)}>
                  {filteredFiches.map(f => (
                    <button key={f.id} onClick={() => selectFiche(f.id)} className={rowCls}>
                      <span className="w-1.5 self-stretch rounded-full shrink-0 my-1" style={{ background: `rgb(${rgbOf(f.subject)})`, opacity: 0.55 }} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14.5px] font-bold leading-snug line-clamp-2 sm:truncate">{f.title}</span>
                        <span className="block text-[12.5px] text-[#8a8a93] truncate">{sel ? f.summary : nameOf(f.subject)}</span>
                      </span>
                      {arrow}
                    </button>
                  ))}
                </div>
              </div>
            )
          ) : (
            <div className="rounded-[24px] bg-white p-1.5 grid grid-cols-1 sm:grid-cols-2" style={ring(0.08)}>
              {orderedSubjects.map(s => {
                const n = countOf(s.id); if (!n) return null; const c = rgbOf(s.id); const outside = prog.known && !prog.has(s.id);
                return (
                  <button key={s.id} onClick={() => setSubjectFilter(s.id)} className={rowCls} style={outside ? { opacity: 0.65 } : undefined}>
                    <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: `rgba(${c},.1)`, color: `rgb(${c})` }}><SubjectIcon subjectId={s.id} className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-snug truncate">{s.name}</span>
                      <span className="block text-[12.5px] text-[#8a8a93]">{n} fiche{n > 1 ? 's' : ''}{outside ? ' · hors programme' : ''}</span>
                    </span>
                    {arrow}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {modals}
      </section>
    );
  }

  // ===== CONFIRMATION D'UNE FICHE =====
  if (view === 'ficheConfirm') {
    if (!pendingFiche) { setView('fichesSelection'); return null; }
    const { fiche, subject } = pendingFiche;
    const rgb = subjectById(subject?.id)?.rgb || '79,70,229';
    const back = () => { setPendingFiche(null); setView('fichesSelection'); };
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={back} className="self-start">Changer de fiche</BackButton>
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-2" style={capsule(rgb, 0.1)}>
            <p className={KICK} style={{ color: `rgb(${rgb})` }}>Fiche &middot; {subject?.name}</p>
            <h1 className={H1}>{fiche.title}</h1>
            {fiche.summary && <p className="m-0 text-[14.5px] text-[#45454d] leading-relaxed">{fiche.summary}</p>}
          </header>
          <div className="rounded-[28px] bg-white p-5 sm:p-7 flex flex-col gap-5" style={ring(0.08)}>
            <Facts items={[['20', 'questions'], ['30 min', 'chrono'], ['À la fin', 'correction']]} />
            <button onClick={confirmFicheStart} className={`${BLACK} w-full`}>Lancer l&rsquo;&eacute;preuve <ArrowR /></button>
          </div>
        </div>
        {modals}
      </section>
    );
  }

  // ===== UN THÈME LIBRE =====
  if (view === 'customSelection') {
    const t = customTopic.trim();
    const go = (topic) => { const v = (topic || '').trim(); if (!v) return; setCustomTopic(''); launchExam({ type: 'custom', subject: null, subjectName: v, title: v }); };
    const EXAMPLES = ['Cycle de Krebs', 'Loi normale', 'Pharmacocinétique', 'Liaisons chimiques'];
    const rgb = '124,58,237';
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setView('modeChoice')} className="self-start" />
          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-5" style={capsule(rgb, 0.09)}>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>Un th&egrave;me libre</h1>
              <p className="m-0 text-[15px] text-[#45454d]">20 questions en 30 min. Une notion pr&eacute;cise donne de meilleures questions.</p>
            </div>
            <div className="flex items-center gap-3 rounded-[22px] bg-white pl-5 pr-2 h-[62px] transition-shadow focus-within:shadow-[inset_0_0_0_2px_rgba(124,58,237,.55),0_0_0_5px_rgba(124,58,237,.10)]" style={ring(0.1)}>
              <Spark className="w-5 h-5 text-[#7c3aed] shrink-0" />
              <input type="text" autoFocus value={customTopic} onChange={e => setCustomTopic(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go(customTopic); }}
                placeholder="Ex. « Potentiel d’action »" aria-label="Ton sujet" className="flex-1 min-w-0 text-[16px] placeholder-[#9a9aa3] outline-none bg-transparent" />
              {t && <button onClick={() => go(customTopic)} className={`${BLACK} h-11 px-5 shrink-0`}>Lancer <ArrowR /></button>}
            </div>
          </header>
          {!t && (
            <div className="flex flex-wrap items-center gap-1.5 px-1">
              <span className="text-[12.5px] font-semibold text-[#8a8a93] mr-1">Id&eacute;es&nbsp;:</span>
              {EXAMPLES.map(ex => (
                <button key={ex} onClick={() => go(ex)} className="h-9 px-3.5 rounded-full bg-white text-[12.5px] font-bold text-[#2b2b31] transition-colors hover:text-white hover:bg-[#141414]" style={ring(0.08)}>{ex}</button>
              ))}
            </div>
          )}
        </div>
        {modals}
      </section>
    );
  }

  // ===== MES COURS : un ou plusieurs cours, questions mélangées =====
  if (view === 'coursSelection') {
    const list = myCours || [];
    const cq = norm(coursQuery.trim());
    const shown = list.filter(c => !cq || norm(c.title).includes(cq) || norm(subjectById(c.subject)?.name).includes(cq));
    const sel = coursSel.filter(id => list.some(c => c.id === id));
    const toggle = (id) => { setCoursError(null); setCoursSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id])); };
    // Un cours court ne porte pas beaucoup de questions (≈ 1 pour 180 caractères, comme côté serveur).
    const capOf = (c) => (Number.isFinite(c?.chars) ? Math.max(3, Math.round(c.chars / 180)) : Infinity);
    const cap = sel.reduce((t, id) => t + capOf(list.find(c => c.id === id)), 0);
    const expected = Math.min(coursCount, cap);
    const dur = Math.max(5, Math.round(expected * 1.5));
    const launch = () => {
      if (!sel.length) return;
      const picked = sel.map(id => list.find(c => c.id === id));
      const subs = [...new Set(picked.map(c => c.subject).filter(Boolean))];
      const name = picked.length === 1 ? picked[0].title : `${picked.length} cours mélangés`;
      launchExam({ type: 'cours', ids: sel, titles: picked.map(c => c.title), subjects: picked.map(c => c.subject || null), subject: subs.length === 1 ? subs[0] : null, subjectName: name, title: name, count: expected, duration: dur });
    };
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setView('modeChoice')} className="self-start" />
          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-5" style={capsule(COURS, 0.09)}>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>Mes cours</h1>
              <p className="m-0 text-[15px] text-[#45454d]">Coche un ou plusieurs cours&nbsp;: les questions sont m&eacute;lang&eacute;es, comme le jour J.</p>
            </div>
            {list.length > 0 && searchBox({ value: coursQuery, onChange: setCoursQuery, placeholder: 'Rechercher un cours ou une matière…', rgb: COURS, onEnter: () => { if (shown.length === 1) toggle(shown[0].id); } })}
          </header>

          {coursError && (
            <div className="rounded-[20px] px-4 py-3 text-[13.5px] text-red-700" style={{ background: 'rgba(220,38,38,.07)', boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.2)' }}>{coursError}</div>
          )}

          {myCours === null ? (
            <div className="flex flex-col gap-2.5 animate-pulse">{[0, 1, 2].map(i => <div key={i} className="h-[72px] rounded-[22px] bg-white" style={ring(0.06)} />)}</div>
          ) : !list.length ? (
            <div className="rounded-[24px] bg-white px-6 py-8 flex flex-col items-center text-center gap-3" style={ring(0.08)}>
              <span className="w-12 h-12 rounded-[15px] grid place-items-center" style={{ background: `rgba(${COURS},.1)`, color: `rgb(${COURS})` }}><CoursIcon className="w-6 h-6" /></span>
              <div>
                <p className="m-0 font-jakarta text-[17px] font-extrabold">Aucun cours import&eacute;</p>
                <p className="m-0 mt-1 text-[13.5px] text-[#6b6b73]">Importe un cours de ta fac (PDF ou photos)&nbsp;: Pico en tire une &eacute;preuve sur mesure.</p>
              </div>
              {onOpenMesCours && <button onClick={onOpenMesCours} className={`${BLACK} h-11 px-5`}>Importer un cours <ArrowR /></button>}
            </div>
          ) : (
            <div className="rounded-[24px] bg-white p-1.5 flex flex-col" style={ring(0.08)}>
              {cq && !shown.length && <p className="m-0 px-4 py-5 text-[14px] text-[#6b6b73]">Aucun cours ne correspond &agrave; «&nbsp;{coursQuery.trim()}&nbsp;».</p>}
              {shown.map(c => {
                const su = subjectById(c.subject); const rgb = su?.rgb || COURS; const on = sel.includes(c.id);
                return (
                  <button key={c.id} onClick={() => toggle(c.id)} aria-pressed={on} className="w-full flex items-center gap-3.5 px-3 py-3 rounded-[18px] text-left transition-colors hover:bg-[hsl(0_0%_97%)]" style={on ? { background: `rgba(${COURS},.07)` } : undefined}>
                    <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>{su ? <SubjectLogo id={su.id} size={20} /> : <CoursIcon className="w-5 h-5" />}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-snug truncate">{c.title}</span>
                      <span className="block text-[12.5px] text-[#8a8a93] truncate">{su?.name || 'Matière non précisée'}</span>
                    </span>
                    <span className="w-7 h-7 rounded-[9px] grid place-items-center shrink-0 transition-colors" style={on ? { background: '#141414', color: '#fff' } : { boxShadow: 'inset 0 0 0 1.5px rgba(0,0,0,.2)' }}>{on && <Check className="w-4 h-4" />}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Barre de lancement, toujours visible */}
          {list.length > 0 && (
            <div className="sticky bottom-3 z-10 mt-1 rounded-[24px] bg-white p-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3" style={{ boxShadow: '0 18px 50px rgba(15,16,32,.14), inset 0 0 0 1px rgba(0,0,0,.07)' }}>
              <div className="flex items-center gap-1.5 sm:pl-1">
                <span className="text-[12.5px] font-semibold text-[#8a8a93] mr-1">Questions</span>
                {[20, 30, 40].map(n => (
                  <button key={n} onClick={() => setCoursCount(n)} className="h-10 w-12 rounded-full text-[13.5px] font-extrabold transition-colors" style={coursCount === n ? { background: '#141414', color: '#fff' } : { background: 'hsl(0 0% 95%)', color: '#2b2b31' }}>{n}</button>
                ))}
              </div>
              <button onClick={launch} disabled={!sel.length} className={`${BLACK} sm:ml-auto`}>
                {sel.length ? <>Lancer &middot; {expected} questions &middot; {fmtMinutes(dur)} <ArrowR /></> : 'Coche au moins un cours'}
              </button>
              {sel.length > 0 && cap < coursCount && <p className="m-0 sm:basis-full sm:order-last text-[12px] text-[#8a8a93] sm:pl-1">{sel.length > 1 ? 'Ces cours sont courts' : 'Ce cours est court'}&nbsp;: environ {cap} questions possibles. Ajoute d&rsquo;autres cours pour une &eacute;preuve plus longue.</p>}
            </div>
          )}
        </div>
        {modals}
      </section>
    );
  }

  // ===== CHARGEMENT =====
  if (view === 'loading') {
    const rgb = topicRgb();
    const subject = selectedTopic?.subject ? SUBJECTS.find(s => s.id === selectedTopic.subject) : null;
    const count = selectedTopic?.type === 'mixed' ? 40 : (selectedTopic?.count || 20);
    const line = `${count} questions · ${selectedTopic?.type === 'mixed' ? 'Tout le programme' : topicLabel}`;
    const tip = LOADING_TIPS[tipIndex];
    const cancel = () => { onBack ? onBack() : setView('hero'); };
    return (
      <div className={`bg-slate-50 text-[#0d0d0d] flex items-center justify-center ${onBack ? 'min-h-[70vh]' : 'min-h-screen pt-16'}`}>
        <div className="max-w-[560px] mx-auto px-4 w-full flex flex-col gap-3">
          <div className="rounded-[28px] sm:rounded-[32px] px-6 py-9 sm:px-9 text-center flex flex-col items-center" style={capsule(rgb, 0.10)}>
            <div className="relative w-24 h-24 mb-5">
              <svg className="absolute inset-0 w-full h-full animate-spin" style={{ animationDuration: '1.6s' }} viewBox="0 0 96 96" fill="none" aria-hidden="true">
                <circle cx="48" cy="48" r="44" stroke={`rgba(${rgb},.16)`} strokeWidth="5" />
                <path d="M48 4a44 44 0 0 1 44 44" stroke={`rgb(${rgb})`} strokeWidth="5" strokeLinecap="round" />
              </svg>
              <span className="absolute inset-[16px] rounded-[18px] grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>
                {selectedTopic?.type === 'mixed' ? <Ico d={ICON.cap} className="w-7 h-7" /> : selectedTopic?.type === 'cours' && !subject ? <CoursIcon className="w-7 h-7" /> : subject ? <SubjectIcon subjectId={subject.id} className="w-7 h-7" /> : <Spark className="w-7 h-7" />}
              </span>
            </div>
            <h2 className="m-0 font-jakarta text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] leading-tight">Pico pr&eacute;pare ton &eacute;preuve</h2>
            <p className="m-0 mt-1.5 text-[14.5px] text-[#45454d]">{line}</p>
            <div className="w-full max-w-[320px] h-1.5 rounded-full overflow-hidden mt-6" style={{ background: `rgba(${rgb},.14)` }}>
              <div className="h-full rounded-full loading-progress" style={{ background: `rgb(${rgb})` }} />
            </div>
          </div>
          <div className="rounded-[22px] bg-white px-5 py-4 min-h-[68px] flex items-center gap-3.5 text-left" style={ring(0.08)}>
            <span className="text-[22px] shrink-0">{tip.icon}</span>
            <p key={tipIndex} className="m-0 text-[13.5px] text-[#45454d] leading-snug tip-fade">{tip.text}</p>
          </div>
          <button onClick={cancel} className={`${PILL} self-center mt-1`} style={ring(0.1)}><Cross className="w-3.5 h-3.5" /> Annuler</button>
        </div>
      </div>
    );
  }

  // ===== ÉCRAN « PRÊT ? » (avant de lancer le chrono) =====
  if (view === 'ready') {
    const dk = darkFocus;
    const rgb = topicRgb();
    const rules = [
      ['Le chrono ne s’arrête pas', 'Il démarre quand tu cliques et tourne jusqu’à la fin.'],
      ['Pas de correction pendant l’épreuve', 'Tu peux revenir sur une question tant que tu n’as pas rendu ta copie.'],
      ['Note à la fin', 'Score, note sur 20 et correction détaillée.'],
    ];
    return (
      <div className={`flex items-center justify-center ${onBack ? 'min-h-[100dvh]' : 'min-h-screen pt-16'} ${dk ? 'bg-[#0f1020]' : 'bg-slate-50'} text-[#0d0d0d]`}>
        <div className="max-w-[560px] mx-auto px-4 w-full py-8 flex flex-col gap-3">
          <div className="rounded-[28px] sm:rounded-[32px] px-6 py-8 sm:px-9 flex flex-col gap-5" style={dk ? { background: '#171830', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' } : capsule(rgb, 0.09)}>
            <div className="text-center">
              <p className={`${KICK} truncate`} style={{ color: dk ? '#a5b4fc' : `rgb(${rgb})` }}>{topicLabel}</p>
              <h1 className={`m-0 mt-1 font-jakarta text-[40px] md:text-[48px] font-extrabold tracking-[-0.04em] leading-none ${dk ? 'text-white' : ''}`}>Pr&ecirc;t&nbsp;?</h1>
            </div>
            <Facts dark={dk} items={[[String(questions.length), 'questions'], [`${examDuration} min`, 'chrono'], ['À la fin', 'correction']]} />
          </div>
          <ul className="m-0 rounded-[24px] px-5 py-4 flex flex-col gap-3.5" style={dk ? { background: '#171830', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' } : { background: '#fff', ...ring(0.08) }}>
            {rules.map(([t, d]) => (
              <li key={t} className="flex items-start gap-3">
                <span className="mt-0.5 w-6 h-6 rounded-full grid place-items-center shrink-0" style={{ background: dk ? 'rgba(165,180,252,.15)' : `rgba(${rgb},.12)`, color: dk ? '#a5b4fc' : `rgb(${rgb})` }}><Check className="w-3.5 h-3.5" /></span>
                <span className="min-w-0">
                  <span className={`block text-[14px] font-bold leading-tight ${dk ? 'text-white' : ''}`}>{t}</span>
                  <span className={`block text-[12.5px] mt-0.5 leading-snug ${dk ? 'text-white/55' : 'text-[#6b6b73]'}`}>{d}</span>
                </span>
              </li>
            ))}
          </ul>
          <button onClick={beginExam} className={dk ? 'h-12 px-6 rounded-full bg-white text-[#0d0d0d] text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:bg-white/90' : `${BLACK} w-full`}>Commencer l&rsquo;&eacute;preuve <ArrowR /></button>
          <button onClick={toggleDarkFocus} className={`self-center h-10 px-4 rounded-full inline-flex items-center gap-2 text-[12.5px] font-bold transition-colors ${dk ? 'text-white/70 hover:bg-white/5' : 'bg-white text-[#45454d] hover:bg-[hsl(0_0%_97%)]'}`} style={dk ? { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.15)' } : ring(0.08)}>
            {dk ? '☀️ Mode clair' : '🌙 Mode focus sombre'}
          </button>
        </div>
      </div>
    );
  }

  // ===== ÉCRAN « COPIE RENDUE » (transition avant la correction) =====
  if (finishing) {
    const elapsed = startTime ? Math.round((Date.now() - startTime) / 1000) : 0;
    const em = Math.floor(elapsed / 60), es = elapsed % 60;
    const nbAnswered = answers.filter(isAnswered).length;
    return (
      <div className={`flex items-center justify-center ${onBack ? 'min-h-[100dvh]' : 'min-h-screen'} ${darkFocus ? 'bg-[#0f1020]' : 'bg-slate-50'}`}>
        <div className="text-center px-4 question-in">
          <div className="text-5xl mb-3 flame-pop">✍️</div>
          <h2 className={`m-0 font-jakarta text-[28px] font-extrabold tracking-[-0.03em] ${darkFocus ? 'text-white' : 'text-[#0d0d0d]'}`}>Copie rendue&nbsp;!</h2>
          <p className={`m-0 mt-1 text-[14px] ${darkFocus ? 'text-white/55' : 'text-[#6b6b73]'}`}>{nbAnswered} réponse{nbAnswered > 1 ? 's' : ''} en {em} min {String(es).padStart(2, '0')} s</p>
          <div className={`mt-5 inline-flex items-center gap-2 text-[12.5px] font-semibold ${darkFocus ? 'text-white/60' : 'text-[#45454d]'}`}>
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            Pr&eacute;paration de ta correction&hellip;
          </div>
        </div>
      </div>
    );
  }

  // ===== ÉPREUVE (sans correction immédiate) =====
  if (view === 'exam') {
    const q = questions[currentQ];
    if (!q) return null;
    const total = questions.length;
    const answered = answers.filter(isAnswered).length;
    const dk = darkFocus;
    const rgb = dk ? '167,139,250' : topicRgb();
    const badgeText = q.coursTitle || (selectedTopic?.type === 'mixed' ? (subjectById(q.subject)?.name || 'Examen complet') : topicLabel);
    const chip = dk ? { background: 'rgba(255,255,255,.06)', color: '#e5e7eb', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.1)' } : { background: '#fff', ...ring(0.08) };
    return (
      <div className={`flex flex-col overflow-hidden h-[100dvh] text-[#0d0d0d] ${onBack ? 'pt-4 pb-4' : 'pt-20 pb-4'} ${dk ? 'bg-[#0f1020]' : 'bg-slate-50'}`}>
        <div className="max-w-[780px] mx-auto px-4 w-full flex-1 min-h-0 flex flex-col">
          {/* Barre du haut */}
          <div className="flex items-center gap-2.5 mb-3 shrink-0">
            <button onClick={() => setShowQuitModal(true)} className="h-10 px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-bold shrink-0" style={chip} aria-label="Quitter l'épreuve">
              <Cross className="w-3.5 h-3.5" /><span className="hidden sm:inline">Quitter</span>
            </button>
            <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: dk ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.07)' }}>
              <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(answered / total) * 100}%`, background: `rgb(${rgb})` }} />
            </div>
            <button onClick={toggleDarkFocus} title={dk ? 'Mode clair' : 'Mode focus sombre'} className="w-10 h-10 rounded-full grid place-items-center shrink-0" style={chip}>{dk ? '☀️' : '🌙'}</button>
            <button onClick={() => setShowGrid(true)} className="h-10 px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-bold shrink-0" style={chip}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25h-2.25a2.25 2.25 0 0 1-2.25-2.25v-2.25Z" /></svg>
              <span className="tabular-nums">{answered}/{total}</span>
            </button>
            <ExamTimerRing seconds={timer.seconds} totalSeconds={examDuration * 60} dark={dk} />
          </div>

          {/* Pastilles des questions */}
          <div ref={pillsRef} className="flex gap-1.5 mb-3 overflow-x-auto scrollbar-hide snap-x pb-1 shrink-0">
            {questions.map((_, i) => {
              const cur = i === currentQ; const done = isAnswered(answers[i]);
              const st = cur ? (dk ? { background: '#fff', color: '#0f1020' } : { background: '#141414', color: '#fff' })
                : done ? { background: `rgba(${rgb},.16)`, color: dk ? '#ddd6fe' : `rgb(${rgb})` }
                : { background: dk ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)', color: dk ? '#6b7280' : '#9a9aa3' };
              return (
                <button key={i} onClick={() => goToQuestion(i)} className="relative w-8 h-8 shrink-0 rounded-[10px] text-[11.5px] font-extrabold transition-colors snap-center" style={st}>
                  {i + 1}
                  {flags[i] && <span className="absolute -top-1 -right-1 text-[9px]">🚩</span>}
                </button>
              );
            })}
          </div>

          {/* Carte de la question */}
          <div key={currentQ} className="question-in rounded-[28px] min-h-0 flex flex-col overflow-hidden" style={dk ? { background: '#171830', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' } : { background: '#fff', border: '1px solid rgba(0,0,0,.08)' }}>
            <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6 shrink-0" style={dk ? { background: 'rgba(255,255,255,.03)', borderBottom: '1px solid rgba(255,255,255,.06)' } : { background: tint(rgb, 0.08), borderBottom: `1px solid rgba(${rgb},.12)` }}>
              <div className="flex items-center justify-between gap-2">
                <p className={KICK} style={{ color: dk ? '#a5b4fc' : `rgb(${rgb})` }}>
                  Question {currentQ + 1}/{total}
                  {selectedTopic?.type === 'ue' && q.multi && <span className="hidden sm:inline normal-case tracking-normal font-semibold"> &middot; {strategyFor(BAREME_COMMUN).title}</span>}
                </p>
                <div className="flex items-center gap-1.5 min-w-0">
                  <button onClick={toggleFlag} title={flags[currentQ] ? 'Retirer le marquage' : 'Marquer pour y revenir'}
                    className="h-7 px-2.5 rounded-full text-[11.5px] font-bold shrink-0 transition-colors"
                    style={flags[currentQ] ? { background: 'rgba(217,119,6,.14)', color: '#b45309' } : (dk ? { color: '#9ca3af', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.12)' } : { background: 'rgba(255,255,255,.85)', color: '#8a8a93' })}>
                    🚩 {flags[currentQ] ? 'Marquée' : 'À revoir'}
                  </button>
                  <span className="hidden sm:inline-flex h-7 px-2.5 rounded-full items-center text-[11.5px] font-bold truncate max-w-[220px]" style={dk ? { color: '#c4b5fd', background: 'rgba(167,139,250,.12)' } : { color: `rgb(${rgb})`, background: 'rgba(255,255,255,.85)', boxShadow: `inset 0 0 0 1px rgba(${rgb},.18)` }}>{badgeText}</span>
                </div>
              </div>
              <p className={`m-0 mt-2 font-jakarta text-[17px] md:text-[20px] font-extrabold tracking-[-0.015em] leading-snug ${dk ? 'text-white' : ''}`}>{q.question}</p>
              {q.multi && <p className={`m-0 mt-2 text-[12px] font-bold ${dk ? 'text-violet-300' : ''}`} style={dk ? undefined : { color: `rgb(${rgb})` }}>Plusieurs r&eacute;ponses possibles &mdash; coche toutes les propositions exactes.</p>}
            </div>

            {/* Propositions : seule zone qui défile si l'écran est trop petit */}
            <div className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-7 sm:py-5">
              {q.options.map((opt, i) => {
                const cur = answers[currentQ];
                const on = q.multi ? (Array.isArray(cur) && cur.includes(i)) : cur === i;
                return (
                  <button key={i} onClick={() => selectOption(i)}
                    className="w-full text-left px-3.5 py-3 rounded-[18px] flex items-center gap-3.5 transition-[background,box-shadow] hover:shadow-[inset_0_0_0_1.5px_rgba(var(--q),.45)]"
                    style={{ '--q': rgb, background: on ? `rgba(${rgb},${dk ? '.18' : '.08'})` : (dk ? 'transparent' : '#fff'), boxShadow: on ? `inset 0 0 0 1.5px rgba(${rgb},.65)` : `inset 0 0 0 1px ${dk ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.09)'}` }}>
                    <span className={`w-8 h-8 ${q.multi ? 'rounded-[8px]' : 'rounded-[10px]'} grid place-items-center text-[13px] font-extrabold shrink-0`} style={{ background: on ? `rgb(${rgb})` : (dk ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'), color: on ? '#fff' : (dk ? '#9ca3af' : '#45454d') }}>
                      {q.multi && on ? <Check className="w-4 h-4" /> : String.fromCharCode(65 + i)}
                    </span>
                    <span className={`flex-1 text-[14.5px] md:text-[15px] leading-snug ${dk ? 'text-gray-100' : 'text-[#2b2b31]'}`}>{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Navigation */}
            <div className="shrink-0 px-4 pb-4 sm:px-7 sm:pb-5 flex items-center justify-between gap-3">
              <button onClick={prevQuestion} disabled={currentQ === 0} className={`h-12 px-5 rounded-full text-[14px] font-bold inline-flex items-center gap-2 ${currentQ === 0 ? 'invisible' : ''}`} style={chip}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" /></svg>
                <span className="hidden sm:inline">Pr&eacute;c&eacute;dente</span>
              </button>
              {currentQ === total - 1 ? (
                <button onClick={confirmFinish} className={dk ? 'h-12 px-6 rounded-full bg-white text-[#0d0d0d] text-[14px] font-bold inline-flex items-center gap-2' : BLACK}>Rendre la copie <Check className="w-4 h-4" /></button>
              ) : (
                <button onClick={nextQuestion} className={dk ? 'h-12 px-6 rounded-full bg-white text-[#0d0d0d] text-[14px] font-bold inline-flex items-center gap-2' : BLACK}>Suivante <ArrowR /></button>
              )}
            </div>
          </div>
        </div>

        {/* Grille de réponses — vue d'ensemble type concours */}
        {showGrid && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-label="Grille de réponses">
            <div className="absolute inset-0 bg-[rgba(15,16,32,.45)] backdrop-blur-[3px]" onClick={() => setShowGrid(false)} />
            <div className="relative bg-white text-[#0d0d0d] rounded-[28px] w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden" style={{ boxShadow: '0 30px 80px rgba(15,16,32,.25)' }}>
              <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4">
                <div>
                  <h3 className="m-0 font-jakarta font-extrabold text-[20px] tracking-[-0.02em]">Grille de r&eacute;ponses</h3>
                  <p className="m-0 mt-0.5 text-[12.5px] text-[#6b6b73]">{answered}/{total} r&eacute;pondues &middot; {flags.filter(Boolean).length} marqu&eacute;e{flags.filter(Boolean).length > 1 ? 's' : ''} 🚩</p>
                </div>
                <button onClick={() => setShowGrid(false)} className="w-9 h-9 rounded-full grid place-items-center text-[#8a8a93] hover:bg-black/[0.04]" aria-label="Fermer la grille"><Cross className="w-4 h-4" /></button>
              </div>
              <div className="px-6 overflow-y-auto grid grid-cols-5 gap-2 pb-4">
                {questions.map((_, i) => {
                  const done = isAnswered(answers[i]); const cur = i === currentQ;
                  return (
                    <button key={i} onClick={() => { setShowGrid(false); goToQuestion(i); }} className="relative rounded-[14px] py-2 text-center transition-colors"
                      style={cur ? { background: '#141414', color: '#fff' } : done ? { background: 'hsl(0 0% 96%)' } : { boxShadow: 'inset 0 0 0 1.5px rgba(0,0,0,.12)' }}>
                      <span className={`block text-[10px] font-bold ${cur ? 'text-white/60' : 'text-[#9a9aa3]'}`}>Q{i + 1}</span>
                      <span className={`block text-[14px] font-extrabold ${!done && !cur ? 'text-[#c4c4ca]' : ''}`}>{answerLabel(answers[i])}</span>
                      {flags[i] && <span className="absolute -top-1.5 -right-1 text-[10px]">🚩</span>}
                    </button>
                  );
                })}
              </div>
              <div className="px-6 py-4" style={{ borderTop: '1px solid rgba(0,0,0,.06)' }}>
                <button onClick={() => { setShowGrid(false); confirmFinish(); }} className={`${BLACK} w-full`}>Rendre la copie <Check className="w-4 h-4" /></button>
              </div>
            </div>
          </div>
        )}

        {showQuitModal && <QuitModal answered={answered} total={total} timerFormatted={timer.formatted} onContinue={() => setShowQuitModal(false)} onQuit={confirmQuit} />}
        {showFinishModal && <FinishModal unanswered={answers.filter(a => !isAnswered(a)).length} onConfirm={doFinish} onCancel={() => setShowFinishModal(false)} />}
      </div>
    );
  }

  // ===== RÉSULTATS =====
  if (view === 'results') {
    const elapsed = startTime ? Math.round((Date.now() - startTime) / 1000) : 0;
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    const subjectName = selectedTopic?.type === 'mixed' ? 'Examen complet' : (selectedTopic?.subjectName || 'Sujet libre');
    const rgb = topicRgb();
    const details = questions.map((q, i) => {
      const sel = answers[i];
      const correctIndices = q.options.map((o, j) => o.correct ? j : -1).filter(j => j >= 0);
      return { question: q, selected: sel, correctIndices, isCorrect: isAnswerCorrect(q, sel) };
    });
    const correct = details.filter(d => d.isCorrect).length;
    const pct = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;
    const circumference = 2 * Math.PI * 56;
    const offset = circumference - (pct / 100) * circumference;
    const color = pct >= 70 ? '#059669' : pct >= 50 ? '#d97706' : '#dc2626';
    const answeredTotal = answers.filter(isAnswered).length;
    const scoreMessage = pct >= 90 ? 'Excellent !' : pct >= 70 ? 'Très bien !' : pct >= 50 ? 'Pas mal !' : 'Courage !';
    const showConfetti = pct >= 70;
    const GOOD = '5,150,105'; const BAD = '220,38,38';
    const fmt = (x) => String(x).replace('.', ',');
    const isUe = selectedTopic?.type === 'ue';
    const bar = BAREMES.find(b => b.id === BAREME_COMMUN) || BAREMES[0];
    const n20 = isUe ? noteSur20(questions, answers, bar.id) : null;
    const strat = isUe ? strategyFor(bar.id) : null;
    const an = isUe ? analyzeAnswers(questions, answers, bar.id) : null;
    const fmtT = (s) => (s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}` : `${s}s`);

    return (
      <section className={`bg-slate-50 text-[#0d0d0d] ${onBack ? 'pt-6 md:pt-10 pb-16' : 'py-24 md:py-28 min-h-screen'}`}>
        {showConfetti && (
          <div className="fixed inset-0 pointer-events-none z-50" aria-hidden="true">
            {Array.from({ length: 20 }).map((_, i) => (
              <div key={i} className="absolute w-2.5 h-2.5 rounded-sm" style={{ left: `${Math.random() * 100}%`, top: '-5%', backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'][i % 6], animation: `confettiFall ${2 + Math.random() * 2}s ease-in ${Math.random() * 1.5}s forwards` }} />
            ))}
          </div>
        )}
        <div className="max-w-[860px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          {/* En-tête : score */}
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-7 sm:px-9 sm:py-8 flex flex-col sm:flex-row items-center gap-5 sm:gap-7" style={capsule(rgb, 0.1)}>
            <div className={`relative shrink-0 ${showConfetti ? 'celebrate-pulse' : ''}`}>
              <svg className="w-32 h-32 sm:w-36 sm:h-36" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r="56" fill="none" stroke="rgba(255,255,255,.85)" strokeWidth="12" />
                <circle cx="70" cy="70" r="56" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: 'stroke-dashoffset 1s ease', transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-jakarta text-[30px] sm:text-[34px] font-extrabold tracking-[-0.03em] leading-none" style={{ color }}>{isUe ? fmt(n20) : `${pct}%`}</span>
                <span className="text-[12px] font-semibold text-[#6b6b73] mt-1">{isUe ? 'sur 20' : `${correct}/${questions.length}`}</span>
              </div>
            </div>
            <div className="min-w-0 text-center sm:text-left flex flex-col gap-1.5">
              <p className={`${KICK} truncate`} style={{ color: `rgb(${rgb})` }}>{subjectName} &middot; &Eacute;preuve</p>
              <h1 className={H1}>{scoreMessage}</h1>
              <p className="m-0 text-[14.5px] text-[#45454d]">{correct} bonne{correct > 1 ? 's' : ''} r&eacute;ponse{correct > 1 ? 's' : ''} sur {questions.length}{isUe ? ` (${pct} %)` : ''} &middot; {minutes} min {String(seconds).padStart(2, '0')} s &middot; {answeredTotal}/{questions.length} r&eacute;pondues</p>
            </div>
          </header>

          {/* Note au barème (épreuve par UE) */}
          {isUe && (
            <div className="rounded-[24px] bg-white p-5 sm:p-6 flex flex-col gap-4" style={ring(0.08)}>
              <p className="m-0 text-[13px] text-[#6b6b73]"><strong className="text-[#0d0d0d]">Bar&egrave;me {bar.label.toLowerCase()}.</strong> {bar.desc} Le pourcentage compte les questions enti&egrave;rement justes.</p>
              {an.multi > 0 && (an.over > 0 || an.missed > 0) && (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div className="rounded-[18px] px-4 py-3" style={{ background: 'rgba(220,38,38,.06)' }}>
                    <p className="m-0 text-[14px] font-bold text-red-800">{an.over} case{an.over > 1 ? 's' : ''} coch&eacute;e{an.over > 1 ? 's' : ''} en trop</p>
                    <p className="m-0 mt-0.5 text-[12.5px] text-red-700">{an.lostToOver > 0 ? <>Sans elles, <strong>+{fmt(an.lostToOver)} pt{an.lostToOver > 1 ? 's' : ''}</strong> sur {questions.length}.</> : <>Sans effet sur ta note ici.</>}</p>
                  </div>
                  <div className="rounded-[18px] px-4 py-3" style={{ background: 'rgba(217,119,6,.08)' }}>
                    <p className="m-0 text-[14px] font-bold text-amber-800">{an.missed} proposition{an.missed > 1 ? 's' : ''} juste{an.missed > 1 ? 's' : ''} oubli&eacute;e{an.missed > 1 ? 's' : ''}</p>
                    <p className="m-0 mt-0.5 text-[12.5px] text-amber-700">{an.lostToMissed > 0 ? <>En les cochant, <strong>+{fmt(an.lostToMissed)} pt{an.lostToMissed > 1 ? 's' : ''}</strong>.</> : <>Sans effet sur ta note ici.</>}</p>
                  </div>
                </div>
              )}
              <div className="rounded-[18px] px-4 py-3.5" style={{ background: `rgba(${rgb},.07)` }}>
                <p className="m-0 text-[13.5px] font-bold" style={{ color: `rgb(${rgb})` }}>{strat.title}</p>
                <ul className="m-0 mt-1.5 space-y-1 text-[13px] text-[#45454d] list-disc pl-5">{strat.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button onClick={() => setView('modeChoice')} className={`${BLACK} sm:flex-1`}><Spark /> Nouvelle &eacute;preuve</button>
            {onBack
              ? <button onClick={onBack} className={`${PILL} h-12 sm:flex-1`} style={ring(0.1)}>Retour au tableau de bord</button>
              : <button onClick={() => setView('hero')} className={`${PILL} h-12 sm:flex-1`} style={ring(0.1)}>Retour &agrave; l&rsquo;accueil</button>}
          </div>

          {/* Correction */}
          <div className="rounded-[28px] bg-white p-5 sm:p-6" style={ring(0.08)}>
            <button onClick={() => setCorrectionOpen(!correctionOpen)} className="w-full flex items-center justify-between gap-3 text-left">
              <span>
                <span className="block font-jakarta text-[19px] font-extrabold tracking-[-0.02em]">Correction d&eacute;taill&eacute;e</span>
                <span className="block text-[12.5px] text-[#8a8a93] mt-0.5">{correct} juste{correct > 1 ? 's' : ''} &middot; {questions.length - correct} &agrave; revoir</span>
              </span>
              <span className="w-9 h-9 rounded-full grid place-items-center shrink-0 bg-[hsl(0_0%_95%)]">
                <svg className={`w-4 h-4 transition-transform duration-300 ${correctionOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3"><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
              </span>
            </button>
            <div className={`correction-collapse ${correctionOpen ? 'open' : ''}`}>
              <div className="flex flex-col gap-2.5 pt-4">
                {details.map((d, i) => {
                  const c = d.isCorrect ? GOOD : BAD;
                  const goodTxt = d.correctIndices.map(j => d.question.options[j].text).join(' + ');
                  const yourTxt = Array.isArray(d.selected)
                    ? (d.selected.length ? d.selected.map(j => d.question.options[j].text).join(' + ') : null)
                    : (d.selected != null ? d.question.options[d.selected].text : null);
                  const tsec = questionTimesRef.current[i];
                  return (
                    <div key={i} className="rounded-[20px] p-4" style={{ background: `rgba(${c},.05)`, boxShadow: `inset 0 0 0 1px rgba(${c},.18)` }}>
                      <div className="flex items-start gap-3">
                        <span className="w-7 h-7 rounded-[9px] grid place-items-center shrink-0 text-white" style={{ background: `rgb(${c})` }}>{d.isCorrect ? <Check className="w-3.5 h-3.5" /> : <Cross className="w-3.5 h-3.5" />}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="m-0 text-[14px] font-bold leading-snug">Q{i + 1}. {d.question.question}</p>
                            {tsec != null && <span className="shrink-0 h-6 px-2 rounded-full inline-flex items-center text-[10.5px] font-bold text-[#8a8a93] bg-white" title="Temps passé sur cette question">⏱ {fmtT(tsec)}</span>}
                          </div>
                          {(d.question.coursTitle || d.question.source) && <p className="m-0 mt-1 text-[11.5px] font-semibold text-[#8a8a93] truncate">{[d.question.coursTitle, d.question.source].filter(Boolean).join(' · ')}</p>}
                          <p className="m-0 mt-1.5 text-[12.5px]" style={{ color: yourTxt != null ? `rgb(${c})` : '#6b6b73' }}>
                            {d.question.multi && <span className="inline-block bg-white rounded px-1.5 py-0.5 text-[9.5px] font-bold mr-1 align-middle" style={{ boxShadow: 'inset 0 0 0 1px currentColor' }}>R&Eacute;PONSES MULTIPLES</span>}
                            {yourTxt != null ? <>Ta r&eacute;ponse&nbsp;: <strong>{yourTxt}</strong>{!d.isCorrect && <> &mdash; Bonne r&eacute;ponse&nbsp;: <strong>{goodTxt}</strong></>}</> : <>Non r&eacute;pondue &mdash; Bonne r&eacute;ponse&nbsp;: <strong>{goodTxt}</strong></>}
                          </p>
                          {d.question.explanation && <p className="m-0 mt-2 text-[12.5px] text-[#45454d] leading-relaxed">{d.question.explanation}</p>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return null;
}
