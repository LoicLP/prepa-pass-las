'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTimer } from '@/hooks/useTimer';
import { SUBJECTS } from '@/data/subjects';
import { FICHES_DATA } from '@/data/fiches';
import { QUESTIONS } from '@/data/questions';
import { shuffleAllOptions } from '@/utils/shuffle';
import { SUBJECT_COLORS, SUBJECT_ICONS, getSubjectName } from '@/data/constants';
import { useGeminiQuestions } from '@/hooks/useGeminiQuestions';
import { useAuth } from '@/contexts/AuthContext';
import { usePremium } from '@/contexts/PremiumContext';
import { supabase } from '@/lib/supabase';
import { track } from '@/lib/track';
import { getProfile, styleFor, VOIES, CONCOURS_DATES, programFor } from '@/lib/profile';
import { FACS, facById } from '@/data/facs';
import { strategyFor, BAREME_COMMUN } from '@/lib/bareme';
import { levelOf } from '@/lib/mastery';
import { useSupabaseStats } from '@/hooks/useSupabaseStats';
import LoginRequiredModal from '@/components/ui/LoginRequiredModal';
import UpgradeModal from '@/components/ui/UpgradeModal';
import { FREE_DAILY_QCM } from '@/lib/promo';
import DailyQcmMeter, { useDailyQcm } from '@/components/ui/DailyQcmMeter';
import { subjectById, SubjectLogo } from '@/app/dashboard/subjectStyle';

/* ========== CONSTANTS ========== */
const LOADING_TIPS = [
  { icon: '\u{1F4A1}', text: 'Relisez vos erreurs apr\u00e8s chaque QCM pour progresser plus vite.' },
  { icon: '\u{1F3AF}', text: 'Visez 70% de bonnes r\u00e9ponses avant de passer \u00e0 un nouveau chapitre.' },
  { icon: '\u23F1\uFE0F', text: 'En conditions r\u00e9elles, comptez ~1min30 par question.' },
  { icon: '\u{1F4DA}', text: 'Alternez entre diff\u00e9rentes mati\u00e8res pour renforcer la m\u00e9morisation.' },
  { icon: '\u{1F501}', text: 'La r\u00e9p\u00e9tition espac\u00e9e est la cl\u00e9 pour retenir sur le long terme.' },
  { icon: '\u{1F9E0}', text: 'Faire des QCM est plus efficace que relire ses cours passivement.' },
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

/* ---------- Langage visuel commun (celui de « Fiches et cours » dans le tableau de bord) ----------
   Capsules teintées de la couleur du sujet, cartes blanches cerclées, pastilles blanches et noires. */
const hexRgb = (hex) => { const n = parseInt(String(hex || '#4f46e5').replace('#', ''), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const ring = (a = 0.08) => ({ boxShadow: `inset 0 0 0 1px rgba(0,0,0,${a})` });
const capsule = (rgb, a = 0.10) => ({ background: tint(rgb, a), boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` });
const PILL = 'h-11 px-4 rounded-full bg-white text-[13px] font-bold text-[#0d0d0d] inline-flex items-center justify-center gap-2 transition-colors hover:bg-[hsl(0_0%_97%)] disabled:opacity-50';
const BLACK = 'h-12 px-6 rounded-full bg-[#141414] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors hover:bg-black/80 disabled:opacity-40 disabled:cursor-not-allowed';
const KICK = 'm-0 text-[11.5px] font-extrabold uppercase tracking-[0.07em]';
const H1 = 'm-0 font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-[1.08] text-[#0d0d0d]';
const shell = (onBack) => `pb-16 bg-slate-50 text-[#0d0d0d] ${onBack ? 'pt-6 md:pt-10' : 'pt-24 md:pt-28 min-h-screen'}`;
const ArrowR = ({ className = 'w-4 h-4' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>;
const Spark = ({ className = 'w-4 h-4' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" /></svg>;
const Check = ({ className = 'w-4 h-4', sw = 2.6 }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>;
const Cross = ({ className = 'w-4 h-4', sw = 2.6 }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>;

const CoursIcon = ({ className = 'w-4 h-4' }) => <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>;

/* Pastille noire « Entraînement QCM » (ou autre) en tête des écrans. */
function BlackChip({ children, icon = null }) {
  return <span className="h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-bold bg-[#141414] text-white">{icon || <Check className="w-3.5 h-3.5" sw={2.4} />}{children}</span>;
}

/* Bouton retour commun aux écrans de préparation : pastille blanche cerclée, la flèche glisse au survol. */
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

/* Confirmation modal before starting a fiche-based QCM */
function StartConfirmModal({ fiche, subject, questionCount, onConfirm, onCancel }) {
  const meta = QCM_SUBJECT_DATA.find(m => m.id === subject?.id);
  const rgb = hexRgb(meta?.accent || '#4f46e5');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[rgba(15,16,32,.45)] backdrop-blur-[3px]" onClick={onCancel} />
      <div className="relative bg-white rounded-[28px] p-6 max-w-sm w-full animate-[modalEnter_0.25s_ease-out] flex flex-col gap-4" style={{ boxShadow: '0 30px 80px rgba(15,16,32,.25)' }}>
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-[14px] grid place-items-center text-white shrink-0" style={{ background: `rgb(${rgb})` }}>
            <SubjectIcon subjectId={subject?.id} className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className={KICK} style={{ color: `rgb(${rgb})` }}>{subject?.name || 'Sujet libre'}</p>
            <h3 className="m-0 font-jakarta font-extrabold text-[17px] tracking-[-0.015em] leading-snug">{fiche.title}</h3>
          </div>
        </div>
        {fiche.summary && <p className="m-0 text-[14px] text-[#45454d] leading-relaxed">{fiche.summary}</p>}
        <div className="flex items-center justify-between rounded-[16px] px-4 py-3" style={capsule(rgb, 0.07)}>
          <span className="text-[13px] font-semibold text-[#45454d]">Questions</span>
          <span className="font-jakarta text-[18px] font-extrabold">{questionCount}</span>
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className={`${PILL} flex-1`} style={ring(0.12)}>Annuler</button>
          <button onClick={onConfirm} className={`${BLACK} flex-1 h-11`}>Commencer <ArrowR /></button>
        </div>
      </div>
    </div>
  );
}

/* Quit confirmation modal */
function QuitModal({ answered, total, score, timerFormatted, onContinue, onQuit }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[rgba(15,16,32,.45)] backdrop-blur-[3px]" onClick={onContinue} />
      <div className="relative bg-white rounded-[28px] p-6 max-w-sm w-full animate-[modalEnter_0.25s_ease-out] flex flex-col gap-5" style={{ boxShadow: '0 30px 80px rgba(15,16,32,.25)' }}>
        <div>
          <h3 className="m-0 font-jakarta font-extrabold text-[22px] tracking-[-0.02em]">Quitter le QCM&nbsp;?</h3>
          <p className="m-0 mt-1 text-[14px] text-[#6b6b73]">Ta progression dans cette s&eacute;rie sera perdue.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[[`${answered}/${total}`, 'Répondues'], [score, 'Correctes'], [timerFormatted, 'Temps']].map(([v, l]) => (
            <div key={l} className="rounded-[16px] py-3 text-center" style={{ background: 'hsl(0 0% 96%)' }}>
              <p className="m-0 font-jakarta text-[18px] font-extrabold tabular-nums">{v}</p>
              <p className="m-0 text-[11.5px] font-semibold text-[#8a8a93]">{l}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={onContinue} className={`${BLACK} flex-1 h-11`}>Continuer</button>
          <button onClick={onQuit} className={`${PILL} flex-1 text-red-600`} style={{ boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.3)' }}>Quitter</button>
        </div>
      </div>
    </div>
  );
}

/* ========== À CONSOLIDER ==========
   Banque de toutes les réponses fausses. Dans n'importe quelle session :
   - bonne réponse à une question de la pile → elle en est retirée ;
   - mauvaise réponse → elle est ajoutée (ou conservée si déjà présente). */
const REVIEW_QUEUE_MAX = 200;

function updateReviewQueue(queue, answersList, topic) {
  const next = [...queue];
  const keyOf = q => q?.question; // le texte de la question sert d'identifiant (stable, y compris pour les questions IA)
  for (const a of answersList) {
    const key = keyOf(a.question);
    if (!key) continue;
    const idx = next.findIndex(e => keyOf(e.question) === key);
    if (a.correct) {
      if (idx !== -1) next.splice(idx, 1); // maîtrisée → on la retire
    } else if (idx === -1) {
      next.push({
        question: a.question,
        subject: topic?.subject || a.question.subject || 'custom',
        subjectName: topic?.subjectName || 'Sujet libre',
        addedAt: new Date().toISOString(),
      });
    }
  }
  return next.slice(-REVIEW_QUEUE_MAX);
}

/* ========== SUBJECT DATA (for subject picker view) ========== */
const QCM_SUBJECT_DATA = [
  { code: 'UE1', id: 'chimie',      name: 'Chimie / Biochimie',  accent: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  { code: 'UE2', id: 'biocell',     name: 'Biologie cellulaire', accent: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
  { code: 'UE3', id: 'biophysique', name: 'Biophysique',          accent: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  { code: 'UE4', id: 'biostats',    name: 'Biostatistiques',      accent: '#0891b2', bg: '#ecfeff', border: '#a5f3fc' },
  { code: 'UE5', id: 'anatomie',    name: 'Anatomie',             accent: '#4f46e5', bg: '#eef2ff', border: '#c7d2fe' },
  { code: 'UE6', id: 'ssh',         name: 'SSH / Éthique',        accent: '#e11d48', bg: '#fff1f2', border: '#fecdd3' },
  { code: 'UE7', id: 'physiologie', name: 'Physiologie',          accent: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  { code: 'UE8', id: 'medicament',  name: 'Médicament',           accent: '#0d9488', bg: '#f0fdfa', border: '#99f6e4' },
  { code: 'UE9', id: 'histo',       name: 'Histologie / Embryologie', accent: '#c026d3', bg: '#fdf4ff', border: '#f5d0fe' },
];

// Normalisation pour une recherche insensible à la casse et aux accents
const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/* ========== MAIN PAGE COMPONENT ========== */
export default function QCMPage({ initialConfig = null, onBack = null, onViewChange = null, onOpenCours = null }) {
  // ----- State machine -----
  const [view, setView] = useState('hero');
  const [questionCount, setQuestionCount] = useState(10);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [isValidated, setIsValidated] = useState(false);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [showQuitModal, setShowQuitModal] = useState(false);
  const [pendingFiche, setPendingFiche] = useState(null);
  const [customText, setCustomText] = useState('');
  const [customTopic, setCustomTopic] = useState('');
  const [launcherQuery, setLauncherQuery] = useState(''); // barre de recherche unifiée (mode « lanceur »)
  const [pendingLaunch, setPendingLaunch] = useState(null); // QCM choisi, en attente du choix du nombre de questions
  const [flashConfig, setFlashConfig] = useState(null); // config de la session éclair, en attente de confirmation
  const [flashSubjectId, setFlashSubjectId] = useState(null); // matière choisie pour la session éclair
  const [resultsFilter, setResultsFilter] = useState('all');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState('essentiel');
  const [welcomeExamDate, setWelcomeExamDate] = useState(null); // date choisie sur l'écran de bienvenue
  const [welcomeVoie, setWelcomeVoie] = useState(null);
  const [welcomeFac, setWelcomeFac] = useState('');
  const qStartRef = useRef(Date.now()); // départ du chrono de la question courante (analyse des erreurs)
  const [tipIndex, setTipIndex] = useState(0);
  const [correctionOpen, setCorrectionOpen] = useState(true);
  const [aiGenerated, setAiGenerated] = useState(false);
  const [reviewPool, setReviewPool] = useState([]); // pile « À consolider » en attente de choix du nombre
  const [reviewCountChoice, setReviewCountChoice] = useState(10); // nombre de questions choisi par l'utilisateur
  const pillsRef = useRef(null);

  // ----- Hooks -----
  const { user, accessToken } = useAuth();
  const { isEssentiel, isPremiumPlus } = usePremium();
  const dailyQcmUsed = useDailyQcm(user?.id, !!user && !isEssentiel, view);
  // Cours importés par l'étudiant (« Mes cours ») : on peut lancer un QCM rédigé à partir de l'un d'eux.
  const [myCours, setMyCours] = useState(null);
  const [coursQuery, setCoursQuery] = useState('');
  useEffect(() => {
    if (!onOpenCours || !accessToken || (view !== 'modeChoice' && view !== 'coursSelection') || myCours) return;
    let dead = false;
    fetch('/api/mes-cours', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(r => (r.ok ? r.json() : { cours: [] }))
      .then(d => { if (!dead) setMyCours(Array.isArray(d?.cours) ? d.cours : []); })
      .catch(() => { if (!dead) setMyCours([]); });
    return () => { dead = true; };
  }, [onOpenCours, accessToken, view, myCours]);
  const prog = useMemo(() => programFor(getProfile(user)), [user]); // UE de la fac d'abord
  const timer = useTimer({ mode: 'up' });
  const [stats, setStats] = useSupabaseStats(user?.id, 'qcm_stats');
  const { generateQuestions: generateAIQuestions, isGenerating } = useGeminiQuestions();
  const searchParams = useSearchParams();

  // Remonte la vue courante au parent (le dashboard masque la sidebar en mode immersif)
  useEffect(() => { onViewChange?.(view); }, [view, onViewChange]);

  // Page publique /qcm : un utilisateur connecté est redirigé vers son dashboard
  const router = useRouter();
  useEffect(() => {
    if (!onBack && user) router.replace('/dashboard?open=qcm');
  }, [onBack, user, router]);

  const totalDone = stats.sessions?.length || 0;
  const avgScore = totalDone > 0 ? Math.round(stats.sessions.reduce((a, s) => a + (s.percentage || s.score || 0), 0) / totalDone) : 0;
  const fichesCount = FICHES_DATA?.length || 0;

  // ----- Données d'accès rapide (matières récentes + pile à consolider) -----
  const reviewQueueCount = stats.reviewQueue?.length || 0;

  // ----- Static question selection (fallback) -----
  const generateStaticQuestions = useCallback((topic, count) => {
    let pool = [];
    if (topic.type === 'fiche') {
      pool = QUESTIONS.filter(q => q.subject === topic.subject);
    } else if (topic.type === 'custom') {
      if (topic.subject) {
        pool = QUESTIONS.filter(q => q.subject === topic.subject);
      } else {
        pool = [...QUESTIONS];
      }
    }
    const shuffled = shuffleArray(pool);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }, []);

  // ----- Helper to launch quiz with questions -----
  const launchWithQuestions = useCallback((qs) => {
    if (!qs || qs.length === 0) {
      setView('hero');
      return;
    }
    // Les propositions sont mélangées à chaque session : dans la banque statique
    // la bonne réponse est presque toujours en 2e/3e position.
    setQuestions(shuffleAllOptions(qs));
    setCurrentIndex(0);
    setScore(0);
    setAnswers(new Array(qs.length).fill(null));
    setIsValidated(false);
    setStreak(0);
    setMaxStreak(0);
    timer.reset();
    timer.start();
    setView('quiz');
  }, [timer]);

  // ----- Reprise d'une session interrompue -----
  const RESUME_KEY = 'qcm_resume';
  const clearResume = useCallback(() => { try { localStorage.removeItem(RESUME_KEY); } catch {} }, []);

  const resumeQuiz = useCallback((st) => {
    if (!st?.questions?.length) { setView('hero'); return; }
    setSelectedTopic(st.selectedTopic);
    setQuestions(st.questions);
    setAnswers(st.answers);
    setCurrentIndex(st.currentIndex);
    setScore(st.score);
    setStreak(st.streak);
    setMaxStreak(st.maxStreak);
    setAiGenerated(!!st.aiGenerated);
    setIsValidated(st.answers[st.currentIndex] != null);
    timer.reset();
    timer.start();
    setView('quiz');
  }, [timer]);

  // Sauvegarde continue de l'état du quiz (hors flash/consolidation, éphémères)
  useEffect(() => {
    if (view !== 'quiz' || !selectedTopic || selectedTopic.flash || selectedTopic.demo || selectedTopic.type === 'review') return;
    if (!questions.length) return;
    try {
      localStorage.setItem(RESUME_KEY, JSON.stringify({
        selectedTopic, questions, answers, currentIndex, score, streak, maxStreak, aiGenerated,
        savedAt: Date.now(),
      }));
    } catch {}
  }, [view, selectedTopic, questions, answers, currentIndex, score, streak, maxStreak, aiGenerated]);

  // ----- Start quiz (AI generation + static fallback) -----
  const startQuiz = useCallback(async (topic) => {
    if (!user) {
      setShowLoginModal(true);
      return;
    }
    // Plan gratuit : FREE_DAILY_QCM questions corrigées par jour (la série est raccourcie s'il en reste moins)
    let effectiveCount = topic.count || questionCount;
    if (!isEssentiel) {
      const today = new Date().toISOString().split('T')[0];
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('qcm_today_date, qcm_today_count')
        .eq('id', user.id)
        .single();

      const lastDate = profile?.qcm_today_date || '';
      const todayCount = lastDate === today ? (profile?.qcm_today_count || 0) : 0;

      const remaining = FREE_DAILY_QCM - todayCount;
      if (remaining <= 0) {
        track('daily_limit_reached', { todayCount });
        setUpgradeReason('daily');
        setShowUpgradeModal(true);
        return;
      }
      effectiveCount = Math.min(effectiveCount, remaining);

      await supabase.from('user_profiles').upsert({
        id: user.id,
        qcm_today_date: today,
        qcm_today_count: todayCount + effectiveCount,
        updated_at: new Date().toISOString(),
      });
    }
    setSelectedTopic(topic);
    setView('loading');

    // Try AI generation first
    const subjectName = topic.subject ? (topic.subjectName || getSubjectName(topic.subject)) : (topic.title || topic.subjectName);
    const ficheTopic = topic.title || null;
    const ficheContent = topic.content || null;


    if (topic.subject || ficheTopic) {
      const result = await generateAIQuestions(topic.subject, subjectName, effectiveCount, 'qcm', ficheTopic, ficheContent, styleFor(getProfile(user)));
      // result is either { questions, aiGenerated, topic } or null
      const aiQuestions = result?.questions ?? result;
      if (Array.isArray(aiQuestions) && aiQuestions.length > 0) {
        setAiGenerated(result?.aiGenerated === true);
        launchWithQuestions(aiQuestions);
        return;
      }
    }

    // Fallback to static questions
    setAiGenerated(false);
    const qs = generateStaticQuestions(topic, effectiveCount);
    launchWithQuestions(qs);
  }, [user, isEssentiel, questionCount, generateStaticQuestions, generateAIQuestions, launchWithQuestions]);

  // ----- Fiche selection flow -----
  const confirmFicheStart = useCallback(() => {
    if (!pendingFiche) return;
    const { fiche, subject } = pendingFiche;
    setPendingFiche(null);
    startQuiz({
      type: 'fiche',
      subject: fiche.subject,
      subjectName: subject?.name || '',
      title: fiche.title,
      summary: fiche.summary,
      content: fiche.content || null,
    });
  }, [pendingFiche, startQuiz]);

  // ----- Auto-start from URL param ?fiche=<id> -----
  useEffect(() => {
    const ficheId = searchParams?.get('fiche');
    if (!ficheId) return;
    const fiche = FICHES_DATA.find(f => f.id === ficheId);
    if (!fiche) return;
    const subject = SUBJECTS.find(s => s.id === fiche.subject);
    // Show the confirmation modal (same flow as selecting from the list)
    setPendingFiche({ fiche, subject });
    setView('hero');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // ----- Auto-start from URL param ?subject=<id>&count=<n> -----
  useEffect(() => {
    const subjectId = searchParams?.get('subject');
    if (!subjectId) return;
    const subject = SUBJECTS.find(s => s.id === subjectId);
    if (!subject) return;
    const countParam = parseInt(searchParams?.get('count') || '', 10);
    const count = [5, 10, 15, 20, 30].includes(countParam) ? countParam : undefined;
    startQuiz({
      type: 'custom',
      subject: subject.id,
      subjectName: subject.name,
      title: subject.name,
      count,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // ----- Auto-filter from URL param ?ue=<id> (depuis onboarding dashboard) -----
  useEffect(() => {
    const ueId = searchParams?.get('ue');
    if (!ueId) return;
    const subject = SUBJECTS.find(s => s.id === ueId);
    if (!subject) return;
    // Préfiltre la liste des fiches sur cette matière, sans lancer de quiz
    setSubjectFilter(ueId);
    setView('hero');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // ----- Auto-start from URL param ?topic=<text> (depuis onboarding dashboard) -----
  useEffect(() => {
    const topicText = searchParams?.get('topic');
    if (!topicText?.trim()) return;
    startQuiz({
      type: 'custom',
      subject: null,
      subjectName: 'Sujet libre',
      title: topicText.trim().length > 60 ? topicText.trim().substring(0, 57) + '...' : topicText.trim(),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // ----- Auto-start/navigate from initialConfig prop (mode embarqué dashboard) -----
  useEffect(() => {
    if (!initialConfig) return;
    if (initialConfig.initialView) {
      // Navigation vers une vue spécifique (ex: fichesSelection avec filtre matière)
      if (initialConfig.initialSubjectFilter) setSubjectFilter(initialConfig.initialSubjectFilter);
      setView(initialConfig.initialView);
    } else if (initialConfig.type === 'review') {
      // Session de consolidation depuis la pile « À consolider »
      startReviewQuiz(initialConfig);
    } else if (initialConfig.type === 'replay' && initialConfig.questions?.length) {
      // Refaire un QCM passé, avec exactement les mêmes questions (propositions remélangées)
      setSelectedTopic({ ...(initialConfig.topic || {}), type: initialConfig.topic?.type === 'review' ? 'custom' : (initialConfig.topic?.type || 'custom'), replay: true });
      setAiGenerated(false);
      launchWithQuestions(initialConfig.questions);
    } else if (initialConfig.type === 'resume' && initialConfig.resumeState) {
      // Reprise d'une session interrompue
      resumeQuiz(initialConfig.resumeState);
    } else if (initialConfig.welcome) {
      // Premier QCM de bienvenue (nouvel inscrit) : écran d'intro dédié
      setView('welcomeIntro');
    } else if (initialConfig.askCount) {
      // Sujet déjà choisi (ex. cours complet) : on demande seulement le nombre de questions
      const { askCount, askLabel, askSub, backLabel, ...topic } = initialConfig;
      setPendingLaunch({ topic, label: askLabel || topic.title, sub: askSub || topic.subjectName, direct: true, backLabel });
      setView('countChoice');
    } else if (initialConfig.flash) {
      // Session éclair : on affiche d'abord l'écran d'intro
      setFlashConfig(initialConfig);
      setFlashSubjectId(initialConfig.subject || null);
      setView('flashIntro');
    } else {
      // Lancement direct du quiz
      startQuiz(initialConfig);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- Session de consolidation (révisions espacées) -----
  // Lance une consolidation sur un sous-ensemble aléatoire de `count` questions (ou toutes si null)
  const launchReviewWith = useCallback((entries, count) => {
    setSelectedTopic({ type: 'review', subject: 'review', subjectName: 'À consolider', title: 'À consolider' });
    setAiGenerated(false);
    const shuffled = shuffleArray(entries.map(e => e.question));
    launchWithQuestions(count ? shuffled.slice(0, count) : shuffled);
  }, [launchWithQuestions]);

  const startReviewQuiz = useCallback((cfg) => {
    if (!user) { setShowLoginModal(true); return; }
    const entries = cfg.reviewQuestions || [];
    if (entries.length === 0) { setView('hero'); return; }
    setReviewPool(entries);
    // On demande systématiquement combien de questions travailler (sauf s'il n'y en a qu'une)
    if (entries.length > 1) { setReviewCountChoice(Math.min(10, entries.length)); setView('reviewCount'); return; }
    // Pas de génération IA ni de limite quotidienne : on rejoue des questions déjà vues
    launchReviewWith(entries, null);
  }, [user, launchReviewWith]);

  // ----- Démo découverte (page publique, sans compte) -----
  // 5 questions de la banque statique, aucune sauvegarde ni limite : un avant-goût avant inscription.
  const launchDemo = useCallback(() => {
    setSelectedTopic({ type: 'custom', subject: null, subjectName: 'Démo découverte', title: 'Démo découverte', demo: true });
    setAiGenerated(false);
    launchWithQuestions(shuffleArray([...QUESTIONS]).slice(0, 5));
    if (!onBack) window.scrollTo(0, 0);
  }, [launchWithQuestions, onBack]);

  // ----- Custom quiz start -----
  const startCustomQuiz = useCallback(() => {
    if (!customText.trim()) return;
    startQuiz({
      type: 'custom',
      subject: null,
      subjectName: 'Sujet libre',
      title: customText.trim().length > 60 ? customText.trim().substring(0, 57) + '...' : customText.trim(),
    });
  }, [customText, startQuiz]);

  useEffect(() => { qStartRef.current = Date.now(); }, [currentIndex, view]);
  const qElapsed = () => Math.max(1, Math.round((Date.now() - qStartRef.current) / 1000));

  // Écran de bienvenue : date, voie, faculté, heures → métadonnées du compte (best effort)
  const saveWelcomeProfile = async (extra = {}) => {
    if (!supabase || !user) return;
    const prev = getProfile(user);
    const profile = { ...prev, ...(welcomeVoie ? { voie: welcomeVoie } : {}), ...(welcomeFac ? { fac: welcomeFac } : {}), ...extra };
    const data = { profile, ...(welcomeExamDate ? { exam_date: welcomeExamDate } : {}) };
    try { await supabase.auth.updateUser({ data }); } catch {}
  };

  // ----- « Je ne sais pas » : comptée ratée (→ À consolider), streak intact -----
  const answerDontKnow = useCallback(() => {
    if (isValidated) return;
    const q = questions[currentIndex];
    const correctIndex = q.options.findIndex(o => o.correct);
    const newAnswers = [...answers];
    newAnswers[currentIndex] = { question: q, selected: null, correct: false, correctIndex, idk: true, t: qElapsed() };
    setAnswers(newAnswers);
    setIsValidated(true);
  }, [isValidated, questions, currentIndex, answers]);

  // ----- Answer a question (instant feedback) -----
  const answerQuestion = useCallback((optionIndex) => {
    if (isValidated) return;
    const q = questions[currentIndex];
    const correctIndex = q.options.findIndex(o => o.correct);
    const isCorrect = optionIndex === correctIndex;

    const newScore = isCorrect ? score + 1 : score;
    setScore(newScore);

    const newStreak = isCorrect ? streak + 1 : 0;
    setStreak(newStreak);
    if (newStreak > maxStreak) setMaxStreak(newStreak);

    const newAnswers = [...answers];
    newAnswers[currentIndex] = { question: q, selected: optionIndex, correct: isCorrect, correctIndex, t: qElapsed() };
    setAnswers(newAnswers);
    setIsValidated(true);
  }, [isValidated, questions, currentIndex, score, streak, maxStreak, answers, selectedTopic]);

  // ----- Navigation -----
  const findNextUnanswered = useCallback(() => {
    for (let i = 0; i < answers.length; i++) {
      if (answers[i] === null) return i;
    }
    return answers.length;
  }, [answers]);

  const nextQuestion = useCallback(() => {
    const next = findNextUnanswered();
    if (next < questions.length) {
      setCurrentIndex(next);
      setIsValidated(false);
    } else {
      showResults();
    }
  }, [findNextUnanswered, questions.length]);

  const goToQuestion = useCallback((index) => {
    if (answers[index] !== null || index === findNextUnanswered()) {
      setCurrentIndex(index);
      setIsValidated(!!answers[index]);
    }
  }, [answers, findNextUnanswered]);

  // ----- Show results -----
  const showResults = useCallback(() => {
    timer.stop();
    clearResume();
    const validAnswers = answers.filter(a => a !== null);
    const correctCount = validAnswers.filter(a => a.correct).length;
    const pct = validAnswers.length > 0 ? Math.round((correctCount / validAnswers.length) * 100) : 0;

    // Nature des erreurs : réponse rapide et fausse → lecture ; fausse au rythme normal → connaissance ; « je ne sais pas » → idk
    const ts = validAnswers.map(a => a.t).filter(Number.isFinite).sort((a, b) => a - b);
    const medianT = ts.length ? ts[Math.floor(ts.length / 2)] : 0;
    const avgT = ts.length ? Math.round(ts.reduce((a, b) => a + b, 0) / ts.length) : null;
    const errNature = validAnswers.reduce((acc, a) => {
      if (a.correct) return acc;
      if (a.idk) acc.idk += 1; else if (Number.isFinite(a.t) && a.t < Math.max(6, medianT * 0.45)) acc.lecture += 1; else acc.connaissance += 1;
      return acc;
    }, { lecture: 0, connaissance: 0, idk: 0 });

    // Positionnement : score par matière enregistré dans le profil (jamais affiché comme une note)
    if (selectedTopic?.placement && supabase && user) {
      const per = {};
      validAnswers.forEach(a => { const sub = a.question?.subject; if (!sub) return; (per[sub] ||= { c: 0, n: 0 }); per[sub].n += 1; if (a.correct) per[sub].c += 1; });
      const placement = Object.fromEntries(Object.entries(per).map(([k, v]) => [k, Math.round((v.c / v.n) * 100)]));
      const profile = { ...getProfile(user), placement, placementAt: new Date().toISOString(), level: 'positionne' };
      supabase.auth.updateUser({ data: { profile } }).catch(() => {});
    }

    // Save session + mise à jour de la file de révisions espacées (jamais en mode démo)
    const isReviewSession = selectedTopic?.type === 'review';
    // Identifiant de session : relie la ligne de l'historique au détail des questions (relecture, « refaire »).
    const sessionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : null;
    if (!selectedTopic?.demo && sessionId && supabase && user) {
      const items = validAnswers.map(a => ({
        question: a.question?.question, subject: a.question?.subject || selectedTopic?.subject || null,
        explanation: a.question?.explanation || null,
        options: (a.question?.options || []).map(o => ({ text: o.text, correct: !!o.correct })),
        selected: Number.isInteger(a.selected) ? a.selected : null, idk: !!a.idk, correct: !!a.correct,
      }));
      supabase.auth.getSession().then(({ data }) => {
        const token = data?.session?.access_token;
        if (!token) return;
        return fetch('/api/qcm-details', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ id: sessionId, topic: { type: selectedTopic?.type, subject: selectedTopic?.subject || null, subjectName: selectedTopic?.subjectName || '', title: selectedTopic?.title || '' }, items }),
        });
      }).catch(() => {}); // le détail est un bonus : la session reste enregistrée sans lui
    }
    if (!selectedTopic?.demo) setStats(prev => {
      const newSession = {
        ...(sessionId ? { id: sessionId, detail: true } : {}),
        subject: selectedTopic?.subject || 'custom',
        subjectName: selectedTopic?.subjectName || 'Sujet libre',
        topic: selectedTopic?.title || '',
        correct: correctCount,
        total: validAnswers.length,
        percentage: pct,
        duration: timer.seconds,
        date: new Date().toISOString(),
        ...(selectedTopic?.flash ? { flash: true } : {}),
        ...(selectedTopic?.placement ? { placement: true } : {}),
        errNature, avgT,
      };
      const sessions = [newSession, ...(prev.sessions || [])].slice(0, 50);
      const reviewQueue = updateReviewQueue(prev.reviewQueue || [], validAnswers, selectedTopic);
      return { ...prev, sessions, reviewQueue, totalCorrect: (prev.totalCorrect || 0) + correctCount, totalAnswered: (prev.totalAnswered || 0) + validAnswers.length };
    });

    setView('results');
    setResultsFilter('all');
  }, [timer, answers, selectedTopic, setStats]);

  // ----- Session éclair : fin automatique à 5 minutes -----
  useEffect(() => {
    if (view !== 'quiz' || !selectedTopic?.flash) return;
    if (timer.seconds >= 300) showResults();
  }, [view, selectedTopic, timer.seconds, showResults]);

  // Tell nextQuestion about showResults
  const handleNextOrResults = useCallback(() => {
    const answeredCount = answers.filter(a => a !== null).length;
    if (answeredCount >= questions.length) {
      showResults();
    } else {
      nextQuestion();
    }
  }, [answers, questions.length, showResults, nextQuestion]);

  // ----- Quit -----
  const confirmQuit = useCallback(() => {
    timer.stop();
    clearResume(); // abandon volontaire → pas de bannière de reprise
    setShowQuitModal(false);
    if (onBack) {
      onBack();
    } else {
      setView('hero');
    }
  }, [timer, onBack]);

  // ----- Keyboard shortcuts -----
  useEffect(() => {
    if (view !== 'quiz') return;
    const handler = (e) => {
      if (showQuitModal) return;
      const key = e.key.toUpperCase();
      if (!isValidated) {
        const map = { A: 0, B: 1, C: 2, D: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
        if (key in map) { e.preventDefault(); answerQuestion(map[key]); return; }
      }
      if (isValidated && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); handleNextOrResults(); return;
      }
      if (e.key === 'Escape') { e.preventDefault(); setShowQuitModal(true); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [view, isValidated, showQuitModal, answerQuestion, handleNextOrResults]);

  // ----- Loading tips rotation -----
  useEffect(() => {
    if (view !== 'loading') return;
    const interval = setInterval(() => {
      setTipIndex(prev => (prev + 1) % LOADING_TIPS.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [view]);

  // ----- Auto-scroll active pill into view -----
  useEffect(() => {
    if (view !== 'quiz' || !pillsRef.current) return;
    const active = pillsRef.current.children[currentIndex];
    if (active) {
      active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [view, currentIndex]);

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

  // En mode embarqué (dashboard), on saute le hero — on attend le démarrage auto.
  // Les modales (connexion / limite quotidienne) doivent quand même s'afficher,
  // sinon l'utilisateur bloqué voit un overlay vide.
  if (view === 'hero' && initialConfig && !initialConfig.initialView) {
    return (
      <>
        {showLoginModal && <LoginRequiredModal onClose={() => { setShowLoginModal(false); onBack?.(); }} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => { setShowUpgradeModal(false); onBack?.(); }} />}
      </>
    );
  }

  // ===== HERO VIEW (page publique /qcm, visiteurs) =====
  if (view === 'hero') {
    const DOORS = [
      { t: 'Une matière', s: `${QCM_SUBJECT_DATA.length} UE du tronc commun`, rgb: '79,70,229', d: 'M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342' },
      { t: 'Une fiche', s: `${fichesCount} fiches du programme`, rgb: '5,150,105', d: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25' },
      { t: 'Un thème libre', s: 'Tu écris le sujet, l’IA rédige les questions', rgb: '124,58,237', d: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125' },
    ];
    const PLUS = [
      ['Comme au concours.', 'Une ou plusieurs bonnes réponses, et une note à la fin de la série.'],
      ['Corrigé tout de suite.', 'Chaque question est expliquée dès que tu valides.'],
      ['Tes erreurs reviennent.', 'Les questions ratées sont mises de côté pour les rejouer plus tard.'],
    ];
    const opts = [['A', '4 ATP', 'off'], ['B', '2 ATP', 'good'], ['C', '36 ATP', 'bad'], ['D', '38 ATP', 'off']];
    return (
      <>
        <section className="pt-28 pb-14 md:pt-36 md:pb-20 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
            <div>
              <p className={`${KICK} text-indigo-600`}>QCM</p>
              <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-[#0d0d0d]">
                Entraîne-toi comme le jour du concours.
              </h1>
              <p className="mt-5 text-[17px] md:text-lg text-slate-500 leading-relaxed max-w-xl">
                Choisis une matière, une fiche ou un thème et lance une série. Chaque question est{' '}<strong className="text-slate-800">corrigée et expliquée</strong>{' '}aussitôt, et tes erreurs reviennent jusqu&apos;à ce que tu les maîtrises.
              </p>
              {user ? (
                <div className="mt-8">
                  <button onClick={() => setView('modeChoice')} className={`${BLACK} h-[52px] px-7`}>Commencer un QCM <ArrowR /></button>
                </div>
              ) : (
                <>
                  <div className="mt-8 flex flex-col sm:flex-row gap-3">
                    <Link href="/inscription" className={`${BLACK} h-[52px] px-7`}>Commencer gratuitement <ArrowR /></Link>
                    <button onClick={launchDemo} className={`${PILL} h-[52px] px-6 text-[14px]`} style={ring(0.12)}>Essayer 5 questions sans compte</button>
                  </div>
                  <p className="mt-4 text-[13px] text-slate-500">Sans carte bancaire · 50 QCM corrigés par jour</p>
                </>
              )}
            </div>

            {/* Aperçu d'une question corrigée */}
            <div className="rounded-[28px] p-3 max-w-md w-full mx-auto lg:mr-0" style={{ background: tint('5,150,105', 0.08) }} aria-hidden="true">
              <div className="rounded-[20px] bg-white p-5" style={ring(0.06)}>
                <div className="flex items-center justify-between">
                  <span className="h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-extrabold" style={{ background: 'rgba(5,150,105,.1)', color: '#047857' }}>Chimie / Biochimie</span>
                  <span className="text-[12px] font-bold text-slate-400 tabular-nums">3 / 10</span>
                </div>
                <div className="mt-3 flex gap-[3px]">{[1, 1, 0, 2, 2, 2, 2, 2, 2, 2].map((v, i) => <span key={i} className="flex-1 h-1.5 rounded-full" style={{ background: v === 1 ? '#059669' : v === 0 ? '#e11d48' : 'rgba(0,0,0,.08)' }} />)}</div>
                <p className="m-0 mt-4 font-jakarta text-[17px] font-extrabold leading-snug text-[#0d0d0d]">Quel est le bilan net en ATP de la glycolyse&nbsp;?</p>
                <div className="mt-3 flex flex-col gap-1.5">
                  {opts.map(([l, t, st]) => (
                    <span key={l} className="rounded-[14px] px-3 py-2.5 flex items-center gap-2.5 text-[13.5px]"
                      style={st === 'good' ? { background: 'rgba(5,150,105,.07)', boxShadow: 'inset 0 0 0 1.5px rgba(5,150,105,.55)', color: '#065f46', fontWeight: 600 }
                        : st === 'bad' ? { background: 'rgba(225,29,72,.05)', boxShadow: 'inset 0 0 0 1.5px rgba(225,29,72,.4)', color: '#9f1239' }
                        : { boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)', color: '#6b6b73' }}>
                      <span className="w-6 h-6 rounded-[8px] grid place-items-center text-[11px] font-extrabold shrink-0"
                        style={st === 'good' ? { background: '#059669', color: '#fff' } : st === 'bad' ? { background: '#e11d48', color: '#fff' } : { background: 'hsl(0 0% 95%)' }}>
                        {st === 'good' ? <Check className="w-3.5 h-3.5" /> : st === 'bad' ? <Cross className="w-3.5 h-3.5" /> : l}
                      </span>
                      {t}
                    </span>
                  ))}
                </div>
                <p className="m-0 mt-3 rounded-[14px] px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-700" style={{ background: 'rgba(5,150,105,.07)' }}>
                  <strong className="text-slate-900">Correction :</strong> la glycolyse produit 4 ATP mais en consomme 2, soit un bilan net de 2 ATP.
                </p>
              </div>
              {totalDone > 0 && (
                <p className="m-0 mt-3 px-2 text-[13px] text-slate-600">
                  {totalDone} série{totalDone > 1 ? 's' : ''} faite{totalDone > 1 ? 's' : ''} · score moyen <strong className="text-slate-900">{avgScore}&nbsp;%</strong>
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="py-16 md:py-24 bg-slate-50 border-t border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <h2 className="m-0 font-jakarta text-[28px] md:text-[38px] font-extrabold tracking-[-0.03em] leading-tight text-[#0d0d0d]">Sur quoi tu veux t&apos;entraîner&nbsp;?</h2>
            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              {DOORS.map(d => (
                <Link key={d.t} href={user ? '/dashboard?open=qcm' : '/inscription'} className="block rounded-[24px] bg-white p-5 transition-transform hover:-translate-y-0.5" style={ring(0.07)}>
                  <span className="w-11 h-11 rounded-[14px] grid place-items-center" style={{ background: `rgba(${d.rgb},.1)`, color: `rgb(${d.rgb})` }}>
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d.d} /></svg>
                  </span>
                  <p className="m-0 mt-4 font-jakarta text-[18px] font-extrabold tracking-[-0.02em] text-[#0d0d0d]">{d.t}</p>
                  <p className="m-0 mt-1 text-[14px] text-slate-500 leading-relaxed">{d.s}</p>
                </Link>
              ))}
              <Link href="/#tes-cours" className="group rounded-[24px] bg-[#141414] text-white p-5 flex flex-col">
                <span className="w-11 h-11 rounded-[14px] grid place-items-center bg-white/10"><CoursIcon className="w-5 h-5" /></span>
                <p className="m-0 mt-4 font-jakarta text-[18px] font-extrabold tracking-[-0.02em]">Tes propres cours</p>
                <p className="m-0 mt-1 text-[14px] text-white/60 leading-relaxed">Importe ton poly : les QCM sont tirés de ce que ton prof a dit.</p>
                <span className="mt-auto pt-4 inline-flex items-center gap-1.5 text-[13px] font-bold group-hover:gap-2.5 transition-all">Voir comment <ArrowR className="w-3.5 h-3.5" /></span>
              </Link>
            </div>

            <ul className="mt-10 grid md:grid-cols-3 gap-4 md:gap-8">
              {PLUS.map(([b, d]) => (
                <li key={b} className="flex gap-3 text-[14.5px] leading-relaxed text-slate-500">
                  <span className="w-6 h-6 rounded-full bg-[#141414] text-white grid place-items-center shrink-0 mt-0.5"><Check className="w-3.5 h-3.5" /></span>
                  <span><strong className="text-slate-900 font-semibold">{b}</strong>{' '}{d}</span>
                </li>
              ))}
            </ul>

            {!user && (
              <p className="m-0 mt-10 text-[14px] text-slate-500">
                Gratuit : {FREE_DAILY_QCM} QCM corrigés par jour. Avec Premium : QCM illimités et examens blancs.{' '}
                <Link href="/tarifs" className="font-bold text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900">Voir les tarifs</Link>
              </p>
            )}
          </div>
        </section>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </>
    );
  }

  // ===== MODE CHOICE VIEW (« lanceur » — barre de recherche unifiée) =====
  if (view === 'modeChoice') {
    const q = launcherQuery.trim();
    const nq = norm(q);

    const subjectMatches = q ? QCM_SUBJECT_DATA.filter(s => norm(s.name).includes(nq) || norm(s.code).includes(nq)) : [];
    const ficheMatches = q ? FICHES_DATA.filter(f => norm(f.title).includes(nq)).slice(0, 4) : [];
    const coursMatches = q && myCours ? myCours.filter(c => norm(c.title || '').includes(nq)).slice(0, 3) : [];

    const askCount = (topic, meta) => { setLauncherQuery(''); setPendingLaunch({ topic, ...meta }); setView('countChoice'); };
    const launchSubject = (s) => askCount({ type: 'custom', subject: s.id, subjectName: s.name, title: s.name }, { label: s.name, sub: `Matière · ${s.code}`, accent: s.accent, bg: s.bg });
    const launchFiche = (f) => {
      const subj = SUBJECTS.find(x => x.id === f.subject);
      const m = subjectMeta(f.subject);
      askCount({ type: 'fiche', subject: f.subject, subjectName: subj?.name || '', title: f.title, summary: f.summary, content: f.content || null }, { label: f.title, sub: `Fiche${m ? ` · ${m.code}` : ''}`, accent: m?.accent || '#d97706', bg: m?.bg || '#fffbeb' });
    };
    const launchFree = () => { if (!q) return; askCount({ type: 'custom', subject: null, subjectName: q, title: q }, { label: q, sub: 'Sujet libre', accent: '#7c3aed', bg: '#f5f3ff' }); };
    const launchBest = () => { if (subjectMatches.length) launchSubject(subjectMatches[0]); else if (ficheMatches.length) launchFiche(ficheMatches[0]); else launchFree(); };
    const onLauncherKey = (e) => { if (e.key === 'Enter' && q) launchBest(); };
    const subjectMeta = (id) => QCM_SUBJECT_DATA.find(s => s.id === id);

    const nCours = myCours?.length || 0;
    const MODES = [
      { key: 'subjectSelection', rgb: '79,70,229', title: 'Une matière', sub: `${QCM_SUBJECT_DATA.length} UE`, d: 'M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5' },
      { key: 'fichesSelection', rgb: '5,150,105', title: 'Une fiche', sub: `${fichesCount} fiches`, d: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25' },
      ...(onOpenCours ? [{ key: 'coursSelection', rgb: '14,116,144', title: 'Mes cours', sub: myCours === null ? 'Tes cours importés' : nCours ? `${nCours} cours importé${nCours > 1 ? 's' : ''}` : 'Importe le tien', cours: true }] : []),
      { key: 'customSelection', rgb: '124,58,237', title: 'Un thème libre', sub: 'Rédigé par l’IA', d: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10' },
    ];
    const openMode = (m) => { if (m.cours && myCours && !myCours.length) { onOpenCours(null); return; } if (m.key === 'fichesSelection') { setSubjectFilter('all'); setSearchQuery(''); } if (m.cours) setCoursQuery(''); setView(m.key); };
    const kindChip = (label, rgb) => <span className="shrink-0 h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-extrabold uppercase tracking-[0.04em]" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>{label}</span>;
    const row = 'w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-left hover:bg-[hsl(0_0%_96.5%)] transition-colors';

    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4 md:pt-6">
          {onBack && <BackButton onClick={onBack} className="md:hidden self-start">Tableau de bord</BackButton>}

          {/* En-tête : une question, une barre de recherche */}
          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-7 pb-6 sm:px-9 sm:pt-10 sm:pb-9 flex flex-col gap-5" style={capsule('79,70,229', 0.09)}>
            <h1 className={H1}>Que veux-tu travailler&nbsp;?</h1>
            {user && !isEssentiel && <DailyQcmMeter used={dailyQcmUsed} compact />}
            <div className="relative">
              <div className="flex items-center gap-3 rounded-[22px] bg-white pl-5 pr-2 h-[62px] transition-shadow focus-within:shadow-[inset_0_0_0_2px_rgba(79,70,229,.55),0_0_0_5px_rgba(79,70,229,.10)]" style={ring(0.1)}>
                <svg className="w-5 h-5 text-[#4f46e5] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
                <input
                  type="text"
                  autoFocus
                  value={launcherQuery}
                  onChange={e => setLauncherQuery(e.target.value)}
                  onKeyDown={onLauncherKey}
                  placeholder="Une matière, une fiche, un thème…"
                  className="flex-1 min-w-0 text-[16px] text-[#0d0d0d] placeholder-[#9a9aa3] outline-none bg-transparent"
                />
                {q && <button onClick={launchBest} className={`${BLACK} h-11 px-5 shrink-0`}>Lancer <ArrowR /></button>}
              </div>

              {/* Suggestions pendant la frappe */}
              {q && (
                <div className="mt-2 rounded-[22px] bg-white p-1.5 flex flex-col" style={{ boxShadow: '0 18px 50px rgba(15,16,32,.12), inset 0 0 0 1px rgba(0,0,0,.06)' }}>
                  {coursMatches.map(c => {
                    const su = subjectById(c.subject); const rgb = su?.rgb || '14,116,144';
                    return (
                      <button key={`c-${c.id}`} onClick={() => onOpenCours(c.id)} className={row}>
                        <span className="w-9 h-9 rounded-[11px] grid place-items-center shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>{su ? <SubjectLogo id={su.id} size={18} /> : <CoursIcon className="w-[18px] h-[18px]" />}</span>
                        <span className="flex-1 min-w-0 text-[14.5px] font-semibold truncate">{c.title}</span>
                        {kindChip('Mon cours', rgb)}
                      </button>
                    );
                  })}
                  {subjectMatches.map(s => (
                    <button key={`s-${s.id}`} onClick={() => launchSubject(s)} className={row}>
                      <span className="w-9 h-9 rounded-[11px] grid place-items-center shrink-0 text-white" style={{ background: s.accent }}><SubjectIcon subjectId={s.id} className="w-[18px] h-[18px]" /></span>
                      <span className="flex-1 min-w-0 text-[14.5px] font-bold truncate">{s.name}</span>
                      {kindChip(`Matière · ${s.code}`, hexRgb(s.accent))}
                    </button>
                  ))}
                  {ficheMatches.map(f => {
                    const m = subjectMeta(f.subject); const rgb = hexRgb(m?.accent || '#d97706');
                    return (
                      <button key={`f-${f.id}`} onClick={() => launchFiche(f)} className={row}>
                        <span className="w-9 h-9 rounded-[11px] grid place-items-center shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>
                          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" /></svg>
                        </span>
                        <span className="flex-1 min-w-0 text-[14.5px] font-semibold truncate">{f.title}</span>
                        {kindChip(`Fiche${m ? ` · ${m.code}` : ''}`, rgb)}
                      </button>
                    );
                  })}
                  <button onClick={launchFree} className={row}>
                    <span className="w-9 h-9 rounded-[11px] grid place-items-center shrink-0" style={{ background: 'rgba(124,58,237,.1)', color: '#7c3aed' }}><Spark className="w-[18px] h-[18px]" /></span>
                    <span className="flex-1 min-w-0 text-[14.5px] text-[#2b2b31] truncate">G&eacute;n&eacute;rer un QCM sur «&nbsp;<strong className="text-[#0d0d0d]">{q}</strong>&nbsp;»</span>
                    {kindChip('Sujet libre', '124,58,237')}
                  </button>
                </div>
              )}
            </div>
          </header>

          {!q && (
            <>
              {/* Les 4 portes d'entrée, en tuiles compactes */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {MODES.map(m => (
                  <button key={m.key} onClick={() => openMode(m)}
                    className="group rounded-[22px] bg-white p-4 flex flex-col items-start gap-3 text-left transition-transform hover:-translate-y-0.5" style={ring(0.08)}>
                    <span className="w-10 h-10 rounded-[13px] grid place-items-center shrink-0" style={{ background: `rgba(${m.rgb},.1)`, color: `rgb(${m.rgb})` }}>
                      {m.cours ? <CoursIcon className="w-5 h-5" /> : <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9"><path strokeLinecap="round" strokeLinejoin="round" d={m.d} /></svg>}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-tight">{m.title}</span>
                      <span className="block text-[12.5px] text-[#8a8a93] mt-0.5 truncate">{m.sub}</span>
                    </span>
                  </button>
                ))}
              </div>

              {/* Reprise : questions ratées, sur une ligne */}
              {reviewQueueCount > 0 && (
                <button onClick={() => startReviewQuiz({ reviewQuestions: stats.reviewQueue })}
                  className="group w-full rounded-full bg-white h-14 pl-2 pr-2 flex items-center gap-3 text-left" style={ring(0.08)}>
                  <span className="w-10 h-10 rounded-full grid place-items-center shrink-0 text-white" style={{ background: '#d97706' }}>
                    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
                  </span>
                  <span className="flex-1 min-w-0 text-[14px] text-[#45454d] truncate"><strong className="text-[#0d0d0d]">{reviewQueueCount} question{reviewQueueCount > 1 ? 's' : ''} rat&eacute;e{reviewQueueCount > 1 ? 's' : ''}</strong><span className="hidden sm:inline"> &agrave; consolider</span></span>
                  <span className="h-10 px-4 rounded-full bg-[#141414] text-white text-[13px] font-bold inline-flex items-center gap-1.5 shrink-0">Rejouer <ArrowR className="w-3.5 h-3.5" /></span>
                </button>
              )}
            </>
          )}
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== MES COURS (cours importés → QCM rédigé à partir du cours) =====
  if (view === 'coursSelection' && onOpenCours) {
    const cq = norm(coursQuery.trim());
    const coursShown = (myCours || []).filter(c => !cq || norm(c.title || '').includes(cq) || norm(subjectById(c.subject)?.name || '').includes(cq));
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setView('modeChoice')} className="self-start">Retour</BackButton>
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-1.5" style={capsule('14,116,144', 0.09)}>
            <h1 className={H1}>Mes cours</h1>
            <p className="m-0 text-[15px] text-[#45454d]">Des QCM r&eacute;dig&eacute;s uniquement &agrave; partir de ton cours.</p>
            <div className="mt-3.5 flex items-center gap-3 rounded-[22px] bg-white pl-5 pr-2 h-[58px] transition-shadow focus-within:shadow-[inset_0_0_0_2px_rgba(14,116,144,.55),0_0_0_5px_rgba(14,116,144,.10)]" style={ring(0.1)}>
              <svg className="w-5 h-5 text-[#0e7490] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
              <input type="text" autoFocus value={coursQuery} onChange={e => setCoursQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && coursShown.length) onOpenCours(coursShown[0].id); }}
                placeholder="Rechercher un cours ou une matière…" aria-label="Rechercher un cours"
                className="flex-1 min-w-0 text-[16px] placeholder-[#9a9aa3] outline-none bg-transparent" />
              {coursQuery && <button onClick={() => setCoursQuery('')} aria-label="Effacer" className="w-10 h-10 rounded-full grid place-items-center text-[#8a8a93] hover:bg-black/[0.04]"><Cross className="w-4 h-4" /></button>}
            </div>
          </header>
          {myCours === null ? (
            <div className="flex flex-col gap-2.5">{[0, 1, 2].map(i => <div key={i} className="h-[76px] rounded-[22px] bg-white animate-pulse" style={ring(0.06)} />)}</div>
          ) : (
            <div className="rounded-[24px] bg-white p-1.5 flex flex-col" style={ring(0.08)}>
              {cq && !coursShown.length && <p className="m-0 px-4 py-5 text-[14px] text-[#6b6b73]">Aucun cours ne correspond &agrave; «&nbsp;{coursQuery.trim()}&nbsp;».</p>}
              {coursShown.map(c => {
                const su = subjectById(c.subject); const rgb = su?.rgb || '14,116,144';
                return (
                  <button key={c.id} onClick={() => onOpenCours(c.id)} className="group w-full flex items-center gap-3.5 px-3 py-3 rounded-[18px] text-left hover:bg-[hsl(0_0%_97%)] transition-colors">
                    <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>{su ? <SubjectLogo id={su.id} size={20} /> : <CoursIcon className="w-5 h-5" />}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-snug truncate">{c.title}</span>
                      <span className="block text-[12.5px] text-[#8a8a93] truncate">{su?.name || 'Matière non précisée'}</span>
                    </span>
                    <span className="w-9 h-9 rounded-full grid place-items-center shrink-0 bg-[hsl(0_0%_95%)] text-[#2b2b31] transition-colors group-hover:bg-[#141414] group-hover:text-white"><ArrowR /></span>
                  </button>
                );
              })}
              {!cq && <button onClick={() => onOpenCours(null)} className="w-full flex items-center gap-3.5 px-3 py-3 rounded-[18px] text-left text-[#45454d] hover:bg-[hsl(0_0%_97%)] transition-colors">
                <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ border: '1.5px dashed rgba(0,0,0,.18)' }}>
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                </span>
                <span className="text-[14px] font-bold">Importer un autre cours</span>
              </button>}
            </div>
          )}
        </div>
      </section>
    );
  }

  // ===== WELCOME INTRO VIEW (premier QCM d'un nouvel inscrit) =====
  if (view === 'welcomeIntro') {
    const needDate = !user?.user_metadata?.exam_date;
    const needProfile = !user?.user_metadata?.profile?.voie || !user?.user_metadata?.profile?.fac;
    const KICK = 'm-0 text-[12px] font-extrabold uppercase tracking-[0.08em]';
    const Choice = ({ on, onClick, title, sub }) => (
      <button type="button" onClick={onClick} aria-pressed={on}
        className="relative rounded-[16px] px-4 py-3 text-left transition-all hover:-translate-y-px"
        style={on ? { background: 'rgba(79,70,229,.07)', boxShadow: 'inset 0 0 0 2px rgb(79,70,229)' } : { background: '#fff', boxShadow: 'inset 0 0 0 1px rgba(15,23,42,.1)' }}>
        <span className="block font-jakarta text-[16px] font-extrabold tracking-[-0.01em] text-slate-900">{title}</span>
        <span className="block mt-0.5 text-[12.5px] text-slate-500">{sub}</span>
        {on && (
          <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-indigo-600 text-white grid place-items-center">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
          </span>
        )}
      </button>
    );
    const stepNo = (k) => [needDate && 'date', needProfile && 'voie', needProfile && 'fac'].filter(Boolean).indexOf(k) + 1;
    const renderStep = (n, title, hint, children) => (
      <div>
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#141414] text-white grid place-items-center text-[12px] font-extrabold">{n}</span>
          <p className="m-0 text-[14.5px] font-bold text-slate-900">{title}</p>
        </div>
        <div className="mt-3">{children}</div>
        {hint && <p className="m-0 mt-2 text-[12.5px] text-slate-400">{hint}</p>}
      </div>
    );
    const PERKS = [
      ['Ta série de révisions démarre à ton premier QCM', '217,119,6', 'M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z M12 18a3.75 3.75 0 0 0 .495-7.468 5.99 5.99 0 0 0-1.925 3.547 5.975 5.975 0 0 1-2.133-1.001A3.75 3.75 0 0 0 12 18Z'],
      ['Tes statistiques se construisent dès ta première session', '5,150,105', 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z'],
    ];
    return (
      <section className={`pb-16 bg-[#f6f5fb] flex items-center justify-center ${onBack ? 'pt-8 min-h-[70vh]' : 'pt-24 min-h-screen'}`}>
        <div className="w-full max-w-[920px] px-4 sm:px-6">
          <div className="rounded-[32px] bg-white overflow-hidden grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]" style={{ boxShadow: '0 30px 80px -40px rgba(49,46,129,.35), inset 0 0 0 1px rgba(79,70,229,.1)' }}>
            {/* Colonne d'accroche */}
            <div className="relative p-7 sm:p-9 overflow-hidden" style={{ background: 'linear-gradient(150deg, rgba(79,70,229,.12), rgba(124,58,237,.07) 55%, rgba(5,150,105,.05))' }}>
              <div aria-hidden="true" className="absolute -top-16 -right-16 w-56 h-56 rounded-full" style={{ background: 'radial-gradient(circle, rgba(124,58,237,.18), transparent 70%)' }} />
              <p className={`${KICK} text-indigo-600 relative`}>Bienvenue</p>
              <h2 className="relative m-0 mt-3 font-jakarta text-[32px] sm:text-[38px] font-extrabold tracking-[-0.035em] leading-[1.05] text-slate-900">On y va&nbsp;?</h2>
              <p className="relative m-0 mt-3 text-[15.5px] text-slate-600 leading-relaxed">Trois réponses rapides pour adapter ton tableau de bord à ton concours et à ta fac.</p>
              <ul className="relative m-0 mt-7 p-0 list-none flex flex-col gap-3">
                {PERKS.map(([t, rgb, d]) => (
                  <li key={t} className="flex items-center gap-3 text-[14px] font-semibold text-slate-700 leading-snug">
                    <span className="w-9 h-9 shrink-0 rounded-[11px] bg-white grid place-items-center" style={{ color: `rgb(${rgb})`, boxShadow: `0 6px 16px -8px rgba(${rgb},.6)` }}>
                      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Formulaire */}
            <div className="p-7 sm:p-9 flex flex-col">
              <div className="flex flex-col gap-7">
                {needDate && (
                  renderStep(stepNo('date'), 'Ton concours, c’est quand ?', 'Modifiable à tout moment depuis ton tableau de bord.', (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[['2026-12-14', 'Déc. 2026', 'Écrits du S1'], ['2027-05-17', 'Mai 2027', 'Écrits du S2']].map(([d, l, sub]) => (
                        <Choice key={d} on={welcomeExamDate === d} onClick={() => setWelcomeExamDate(welcomeExamDate === d ? null : d)} title={l} sub={sub} />
                      ))}
                    </div>
                  ))
                )}
                {needProfile && (
                  renderStep(stepNo('voie'), 'Ta voie', null, (
                    <div className="grid grid-cols-2 gap-2.5">
                      {VOIES.map(v => (
                        <Choice key={v.id} on={welcomeVoie === v.id} onClick={() => setWelcomeVoie(welcomeVoie === v.id ? null : v.id)} title={v.label} sub={v.desc} />
                      ))}
                    </div>
                  ))
                )}
                {needProfile && (
                  renderStep(stepNo('fac'), 'Ta faculté', null, (
                    <div className="relative">
                      <select value={welcomeFac} onChange={e => setWelcomeFac(e.target.value)}
                        className="w-full h-[52px] appearance-none rounded-[16px] bg-white pl-4 pr-11 text-[16px] text-slate-800 outline-none transition-shadow"
                        style={{ boxShadow: welcomeFac ? 'inset 0 0 0 2px rgb(79,70,229)' : 'inset 0 0 0 1px rgba(15,23,42,.1)' }}>
                        <option value="">Choisir ma faculté…</option>
                        {FACS.map(f => <option key={f.id} value={f.id}>{f.name}{f.city ? ` — ${f.city}` : ''}</option>)}
                      </select>
                      <svg className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100">
                <button
                  onClick={async () => { await saveWelcomeProfile(); onBack ? onBack() : setView('hero'); }}
                  className="group w-full h-[54px] rounded-full bg-[#141414] text-white text-[16px] font-bold hover:bg-black/80 transition-colors flex items-center justify-center gap-2"
                >
                  C&apos;est parti
                  <svg className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
                </button>
                <p className="m-0 mt-3 text-center text-[12.5px] text-slate-400">Tu peux passer ces questions : tout se modifie depuis ton tableau de bord.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // ===== FLASH INTRO VIEW (écran avant de lancer une session éclair) =====
  if (view === 'flashIntro') {
    const flashSubj = QCM_SUBJECT_DATA.find(s => s.id === flashSubjectId);
    const flashName = flashSubj?.name || flashConfig?.subjectName || 'Session éclair';
    const flashCount = flashConfig?.count || 8;
    const rgb = '217,119,6';
    const goFlash = () => {
      const t = { type: 'custom', subject: flashSubjectId, subjectName: flashName, title: flashName, count: flashCount, flash: true };
      setFlashConfig(null);
      startQuiz(t);
    };
    const ordered = [...prog.subjects, ...prog.others].map(su => ({ ...(QCM_SUBJECT_DATA.find(m => m.id === su.id) || {}), facLabel: su.facLabel })).filter(m => m.id);
    const facts = [[`${flashCount}`, 'questions'], ['5 min', 'environ'], ['100 %', 'corrigé']];
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-[22px]">
          {onBack
            ? <BackButton onClick={onBack} className="md:hidden self-start">Tableau de bord</BackButton>
            : <BackButton onClick={() => { setFlashConfig(null); setView('hero'); }} className="self-start" />}

          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-5" style={capsule(rgb, 0.11)}>
            <div className="flex flex-wrap items-center gap-2">
              <BlackChip icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" /></svg>}>Session &eacute;clair</BlackChip>
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>Un sprint de {flashCount}&nbsp;questions</h1>
              <p className="m-0 text-[15px] text-[#45454d]">Parfait entre deux cours. Chrono de 5 minutes, correction apr&egrave;s chaque question.</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {facts.map(([big, small]) => (
                <div key={small} className="rounded-[18px] bg-white/80 py-3.5 text-center" style={{ boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` }}>
                  <span className="font-jakarta block text-[22px] font-extrabold leading-none">{big}</span>
                  <span className="block text-[12px] text-[#6b6b73] mt-1.5">{small}</span>
                </div>
              ))}
            </div>
          </header>

          <section className="rounded-[28px] bg-white p-3 sm:p-4 flex flex-col gap-1" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
            <p className={`${KICK} px-3 pt-2 pb-2 text-[#6b6b73]`}>Mati&egrave;re</p>
            {ordered.map(m => {
              const active = flashSubjectId === m.id; const mr = hexRgb(m.accent);
              return (
                <button key={m.id} onClick={() => setFlashSubjectId(m.id)} aria-pressed={active}
                  className={`w-full flex items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition-colors ${active ? '' : 'hover:bg-[hsl(0_0%_97%)]'}`}
                  style={active ? { background: `rgba(${mr},.08)`, boxShadow: `inset 0 0 0 1.5px rgba(${mr},.5)` } : undefined}>
                  <span className="w-9 h-9 rounded-[11px] grid place-items-center shrink-0 text-white" style={{ background: m.accent }}><SubjectIcon subjectId={m.id} className="w-[18px] h-[18px]" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-bold leading-tight" style={active ? { color: m.accent } : undefined}>{m.name}</span>
                    {m.facLabel && m.facLabel !== m.name && <span className="hidden sm:block text-[12px] text-[#8a8a93] truncate">{m.facLabel}</span>}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#8a8a93] shrink-0">{m.code}</span>
                  <span className="w-[18px] h-[18px] rounded-full shrink-0" style={{ boxShadow: `inset 0 0 0 ${active ? '5.5px' : '1.5px'} ${active ? m.accent : 'rgba(0,0,0,.25)'}` }} />
                </button>
              );
            })}
          </section>

          <button onClick={goFlash} className={`${BLACK} h-14 w-full text-[15px]`}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" /></svg>
            Lancer la session &eacute;clair &middot; {flashName}
          </button>
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== COUNT CHOICE VIEW (après le lanceur : « combien de questions ? ») =====
  if (view === 'countChoice') {
    if (!pendingLaunch) { setView('modeChoice'); return null; }
    const { topic, label, sub, accent = '#4f46e5', direct = false, backLabel = null } = pendingLaunch;
    const rgb = hexRgb(accent);
    const go = () => { const t = { ...topic, count: questionCount }; setPendingLaunch(null); startQuiz(t); };
    const back = () => { if (direct && onBack) { onBack(); return; } const from = pendingLaunch?.from; setPendingLaunch(null); setView(from || 'modeChoice'); };
    const COUNTS = [{ n: 5, min: 3 }, { n: 10, min: 6 }, { n: 20, min: 12 }, { n: 30, min: 18 }];
    const icon = topic?.subject ? <SubjectIcon subjectId={topic.subject} className="w-3.5 h-3.5" /> : <Spark className="w-3.5 h-3.5" />;
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-[22px]">
          <BackButton onClick={back} className="self-start">{direct && onBack ? (backLabel || 'Retour') : 'Changer de sujet'}</BackButton>

          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-4" style={capsule(rgb, 0.10)}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-9 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.04em] bg-white/80" style={{ color: `rgb(${rgb})`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.2)` }}>
                <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>{icon}</span>{sub}
              </span>
              <BlackChip>QCM</BlackChip>
            </div>
            <h1 className={H1}>{label}</h1>
          </header>

          <section className="rounded-[28px] bg-white px-4 py-5 sm:px-7 sm:py-7 flex flex-col gap-5" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
            <p className={`${KICK} px-1`} style={{ color: `rgb(${rgb})` }}>Combien de questions&nbsp;?</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {COUNTS.map(({ n, min }) => {
                const active = questionCount === n;
                return (
                  <button key={n} onClick={() => setQuestionCount(n)} aria-pressed={active}
                    className={`rounded-[20px] py-4 text-center transition-colors ${active ? 'bg-[#141414] text-white' : 'bg-white hover:bg-[hsl(0_0%_97.5%)]'}`}
                    style={active ? undefined : ring(0.1)}>
                    <span className="font-jakarta block text-[28px] font-extrabold leading-none tabular-nums">{n}</span>
                    <span className={`block text-[12px] mt-1.5 ${active ? 'text-white/70' : 'text-[#8a8a93]'}`}>&asymp; {min} min</span>
                  </button>
                );
              })}
            </div>
            <button onClick={go} className={`${BLACK} h-14 w-full text-[15px]`}>Lancer le QCM &middot; {questionCount} questions <ArrowR /></button>
            <p className="m-0 text-[12.5px] text-[#8a8a93] text-center">Correction et explication apr&egrave;s chaque question.</p>
          </section>
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== SUBJECT SELECTION VIEW =====
  if (view === 'subjectSelection') {
    const pick = (m) => { setPendingLaunch({ topic: { type: 'custom', subject: m.id, subjectName: m.name, title: m.name }, label: m.name, sub: `Matière · ${m.code}`, accent: m.accent, bg: m.bg, from: 'subjectSelection' }); setView('countChoice'); };
    // Moyenne /20 par UE
    const perUE = {};
    for (const x of (stats.sessions || [])) {
      if (!x.subject) continue;
      const pct = Number.isFinite(x.percentage) ? x.percentage : (x.total > 0 ? Math.round((x.correct / x.total) * 100) : null);
      const e = (perUE[x.subject] ||= { sum: 0, k: 0 }); if (pct != null) { e.sum += pct; e.k++; }
    }
    const noteOf = (id) => { const e = perUE[id]; return e && e.k ? Math.round((e.sum / e.k) * 2) / 10 : null; };
    const ink = (n) => (n >= 14 ? '#15803d' : n >= 10 ? '#45454d' : '#dc2626');
    const meta = (id) => QCM_SUBJECT_DATA.find(m => m.id === id);
    const main = (prog.known ? prog.subjects : SUBJECTS).map(su => ({ ...meta(su.id), facLabel: su.facLabel })).filter(m => m.id);
    const others = prog.known ? prog.others.map(su => meta(su.id)).filter(m => m && m.id) : [];
    const Row = (m) => {
      const note = noteOf(m.id);
      return (
        <button key={m.id} onClick={() => pick(m)} className="group w-full flex items-center gap-3.5 px-3 py-3 rounded-[18px] text-left hover:bg-[hsl(0_0%_97%)] transition-colors">
          <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: `rgba(${hexRgb(m.accent)},.1)`, color: m.accent }}><SubjectIcon subjectId={m.id} className="w-5 h-5" /></span>
          <span className="flex-1 min-w-0">
            <span className="block font-jakarta text-[15.5px] font-extrabold tracking-[-0.015em] leading-snug truncate">{m.name}</span>
            <span className="block text-[12.5px] text-[#8a8a93] truncate">{m.code}{m.facLabel && m.facLabel !== m.name ? ` · ${m.facLabel}` : ''}</span>
          </span>
          {note != null && <span className="text-[13px] font-extrabold tabular-nums shrink-0" style={{ color: ink(note) }}>{String(note).replace('.', ',')}<span className="text-[11px] font-semibold text-[#9a9aa3]">/20</span></span>}
          <span className="w-9 h-9 rounded-full grid place-items-center shrink-0 bg-[hsl(0_0%_95%)] text-[#2b2b31] transition-colors group-hover:bg-[#141414] group-hover:text-white"><ArrowR /></span>
        </button>
      );
    };
    const facName = facById(prog.fac)?.name?.replace(/^Université (de |d’|d')?/i, '');
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setView('modeChoice')} className="self-start" />
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-1.5" style={capsule('79,70,229', 0.09)}>
            <h1 className={H1}>Une mati&egrave;re</h1>
            <p className="m-0 text-[15px] text-[#45454d]">{prog.known && facName ? `Le programme de ${facName}` : 'Le QCM couvre toute l’UE'}.</p>
          </header>
          <div className="rounded-[24px] bg-white p-1.5 grid grid-cols-1 sm:grid-cols-2" style={ring(0.08)}>{main.map(Row)}</div>
          {others.length > 0 && (
            <details className="group/o">
              <summary className="list-none cursor-pointer px-1 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#6b6b73] hover:text-[#0d0d0d]">
                Hors programme de ta fac ({others.length})
                <svg className="w-3.5 h-3.5 transition-transform group-open/o:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4"><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
              </summary>
              <div className="mt-3 rounded-[24px] bg-white p-1.5 grid grid-cols-1 sm:grid-cols-2" style={ring(0.08)}>{others.map(Row)}</div>
            </details>
          )}
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== FICHES SELECTION VIEW =====
  // Sans recherche : la liste des matières ; une matière choisie : ses fiches ; une recherche : les fiches trouvées.
  if (view === 'fichesSelection') {
    const filteredFiches = getFilteredFiches();
    const pickFiche = (f) => {
      const subj = SUBJECTS.find(x => x.id === f.subject); const m = QCM_SUBJECT_DATA.find(x => x.id === f.subject);
      setPendingLaunch({ topic: { type: 'fiche', subject: f.subject, subjectName: subj?.name || '', title: f.title, summary: f.summary, content: f.content || null }, label: f.title, sub: `Fiche${m ? ` · ${m.code}` : ''}`, accent: m?.accent || '#4f46e5', bg: m?.bg || '#eef2ff', from: 'fichesSelection' });
      setView('countChoice');
    };
    const orderedSubjects = [...prog.subjects, ...prog.others];
    const countOf = (id) => FICHES_DATA.filter(f => f.subject === id).length;
    const accentOf = (id) => QCM_SUBJECT_DATA.find(m => m.id === id)?.accent || '#4f46e5';
    const nameOf = (id) => SUBJECTS.find(s => s.id === id)?.name || '';
    const sel = subjectFilter !== 'all' ? orderedSubjects.find(s => s.id === subjectFilter) || { id: subjectFilter, name: nameOf(subjectFilter) } : null;
    const rgb = sel ? hexRgb(accentOf(sel.id)) : '5,150,105';
    const back = () => { if (sel) { setSubjectFilter('all'); setSearchQuery(''); } else setView('modeChoice'); };
    const arrow = <span className="w-9 h-9 rounded-full grid place-items-center shrink-0 bg-[hsl(0_0%_95%)] text-[#2b2b31] transition-colors group-hover:bg-[#141414] group-hover:text-white"><ArrowR /></span>;
    const rowCls = 'group w-full flex items-center gap-3.5 px-3 py-3 rounded-[18px] text-left hover:bg-[hsl(0_0%_97%)] transition-colors';
    const FicheRow = (f) => {
      const acc = accentOf(f.subject);
      return (
        <button key={f.id} onClick={() => pickFiche(f)} className={rowCls}>
          <span className="w-1.5 self-stretch rounded-full shrink-0 my-1" style={{ background: acc, opacity: 0.55 }} />
          <span className="flex-1 min-w-0">
            <span className="block text-[14.5px] font-bold leading-snug text-[#0d0d0d] line-clamp-2 sm:truncate">{f.title}</span>
            <span className="block text-[12.5px] text-[#8a8a93] truncate">{sel ? f.summary : nameOf(f.subject)}</span>
          </span>
          {arrow}
        </button>
      );
    };
    const searching = !!searchQuery.trim();
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={back} className="self-start">{sel ? 'Toutes les matières' : 'Retour'}</BackButton>
          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-5" style={capsule(rgb, 0.09)}>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>{sel ? sel.name : 'Une fiche'}</h1>
              <p className="m-0 text-[15px] text-[#45454d]">{sel ? `${countOf(sel.id)} fiches · le QCM porte uniquement sur la fiche.` : `${fichesCount} fiches · le QCM porte uniquement sur la fiche.`}</p>
            </div>
            <div className="flex items-center gap-3 rounded-[22px] bg-white pl-5 pr-2 h-[58px] transition-shadow focus-within:shadow-[inset_0_0_0_2px_rgba(var(--r),.55),0_0_0_5px_rgba(var(--r),.10)]" style={{ ...ring(0.1), '--r': rgb }}>
              <svg className="w-5 h-5 shrink-0" style={{ color: `rgb(${rgb})` }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
              <input type="text" placeholder={sel ? `Rechercher en ${sel.name}…` : 'Rechercher une fiche…'} className="flex-1 min-w-0 text-[16px] placeholder-[#9a9aa3] outline-none bg-transparent" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              {searchQuery && <button onClick={() => setSearchQuery('')} aria-label="Effacer" className="w-10 h-10 rounded-full grid place-items-center text-[#8a8a93] hover:bg-black/[0.04]"><Cross className="w-4 h-4" /></button>}
            </div>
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
                <div className="rounded-[24px] bg-white p-1.5 flex flex-col" style={ring(0.08)}>{filteredFiches.map(FicheRow)}</div>
              </div>
            )
          ) : (
            <div className="rounded-[24px] bg-white p-1.5 grid grid-cols-1 sm:grid-cols-2" style={ring(0.08)}>
              {orderedSubjects.map(s => {
                const n = countOf(s.id); if (!n) return null; const acc = accentOf(s.id); const outside = prog.known && !prog.has(s.id);
                return (
                  <button key={s.id} onClick={() => setSubjectFilter(s.id)} className={rowCls} style={outside ? { opacity: 0.65 } : undefined} title={outside ? 'Hors programme de ta fac' : undefined}>
                    <span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: `rgba(${hexRgb(acc)},.1)`, color: acc }}><SubjectIcon subjectId={s.id} className="w-5 h-5" /></span>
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
        {/* Démarrage direct depuis ?fiche=<id> */}
        {pendingFiche && (
          <StartConfirmModal
            fiche={pendingFiche.fiche}
            subject={pendingFiche.subject}
            questionCount={questionCount}
            onConfirm={confirmFicheStart}
            onCancel={() => setPendingFiche(null)}
          />
        )}
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== CUSTOM SELECTION VIEW =====
  if (view === 'customSelection') {
    const t = customTopic.trim();
    const goTopic = (topic) => { const v = (topic || '').trim(); if (!v) return; setCustomTopic(''); setPendingLaunch({ topic: { type: 'custom', subject: null, subjectName: v, title: v }, label: v, sub: 'Thème libre', accent: '#7c3aed', bg: '#f5f3ff', from: 'customSelection' }); setView('countChoice'); };
    const EXAMPLES = ['Cycle de Krebs', 'Loi normale', 'Pharmacocinétique', 'Liaisons chimiques'];
    const rgb = '124,58,237';
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 flex flex-col gap-4">
          <BackButton onClick={() => setView('modeChoice')} className="self-start" />
          <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-5" style={capsule(rgb, 0.09)}>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>Un th&egrave;me libre</h1>
              <p className="m-0 text-[15px] text-[#45454d]">Une notion pr&eacute;cise donne de meilleures questions qu&rsquo;une mati&egrave;re enti&egrave;re.</p>
            </div>
            <div className="flex items-center gap-3 rounded-[22px] bg-white pl-5 pr-2 h-[62px] transition-shadow focus-within:shadow-[inset_0_0_0_2px_rgba(124,58,237,.55),0_0_0_5px_rgba(124,58,237,.10)]" style={ring(0.1)}>
              <Spark className="w-5 h-5 text-[#7c3aed] shrink-0" />
              <input
                type="text"
                autoFocus
                value={customTopic}
                onChange={e => setCustomTopic(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') goTopic(customTopic); }}
                placeholder="Ex. « Potentiel d’action »"
                aria-label="Ton sujet"
                className="flex-1 min-w-0 text-[16px] placeholder-[#9a9aa3] outline-none bg-transparent"
              />
              {t && <button onClick={() => goTopic(customTopic)} className={`${BLACK} h-11 px-5 shrink-0`}>Continuer <ArrowR /></button>}
            </div>
          </header>

          {!t && (
            <div className="flex flex-wrap items-center gap-1.5 px-1">
              <span className="text-[12.5px] font-semibold text-[#8a8a93] mr-1">Id&eacute;es&nbsp;:</span>
              {EXAMPLES.map(ex => (
                <button key={ex} onClick={() => goTopic(ex)} className="h-9 px-3.5 rounded-full bg-white text-[12.5px] font-bold text-[#2b2b31] transition-colors hover:text-white hover:bg-[#141414]" style={ring(0.08)}>{ex}</button>
              ))}
            </div>
          )}
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== CHOIX DU NOMBRE (pile « À consolider » > 10) =====
  if (view === 'reviewCount') {
    const n = reviewPool.length;
    const count = Math.min(Math.max(1, reviewCountChoice), n);
    const rgb = '217,119,6';
    const stepBtn = 'w-11 h-11 shrink-0 rounded-full bg-white text-[20px] font-bold grid place-items-center hover:bg-[hsl(0_0%_97%)] transition-colors';
    return (
      <section className={shell(onBack)}>
        <div className="max-w-[640px] mx-auto px-4 sm:px-6 flex flex-col gap-[22px]">
          <BackButton onClick={() => { onBack ? onBack() : setView('hero'); }} className="self-start">Annuler</BackButton>
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-5" style={capsule(rgb, 0.11)}>
            <div className="flex flex-wrap items-center gap-2"><BlackChip>&Agrave; consolider</BlackChip></div>
            <div className="flex flex-col gap-1.5">
              <h1 className={H1}>{n} questions &agrave; consolider</h1>
              <p className="m-0 text-[15px] text-[#45454d]">Sur combien veux-tu t&rsquo;entra&icirc;ner&nbsp;? Elles seront tir&eacute;es au hasard dans ta pile.</p>
            </div>
          </header>
          <section className="rounded-[28px] bg-white px-5 py-6 sm:px-8 sm:py-7 flex flex-col gap-5" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
            <div className="flex items-baseline justify-center gap-2">
              <span className="font-jakarta text-[60px] font-extrabold tracking-[-0.04em] leading-none tabular-nums" style={{ color: `rgb(${rgb})` }}>{count}</span>
              <span className="text-[15px] font-semibold text-[#8a8a93]">/ {n} question{n > 1 ? 's' : ''}</span>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setReviewCountChoice(Math.max(1, count - 1))} className={stepBtn} style={ring(0.1)} aria-label="Une question de moins">&minus;</button>
              <input type="range" min="1" max={n} value={count} onChange={(e) => setReviewCountChoice(Number(e.target.value))} className="flex-1 accent-[#d97706] cursor-pointer" aria-label="Nombre de questions" />
              <button onClick={() => setReviewCountChoice(Math.min(n, count + 1))} className={stepBtn} style={ring(0.1)} aria-label="Une question de plus">+</button>
            </div>
            <button onClick={() => launchReviewWith(reviewPool, count)} className={`${BLACK} h-14 w-full text-[15px]`}>Commencer avec {count} question{count > 1 ? 's' : ''} <ArrowR /></button>
          </section>
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  // ===== LOADING VIEW =====
  if (view === 'loading') {
    const subject = selectedTopic?.subject ? SUBJECTS.find(s => s.id === selectedTopic.subject) : null;
    const meta = selectedTopic?.subject ? QCM_SUBJECT_DATA.find(m => m.id === selectedTopic.subject) : null;
    const accent = selectedTopic?.flash ? '#d97706' : (meta?.accent || (selectedTopic?.type === 'fiche' ? '#d97706' : selectedTopic?.type === 'custom' && !selectedTopic?.subject ? '#7c3aed' : '#4f46e5'));
    const rgb = hexRgb(accent);
    const count = selectedTopic?.count || questionCount;
    const title = selectedTopic?.flash ? 'Pico prépare ta session éclair' : 'Pico prépare ton QCM';
    const line = `${count} question${count > 1 ? 's' : ''}${selectedTopic?.title || selectedTopic?.subjectName ? ` · ${selectedTopic?.title || selectedTopic?.subjectName}` : ''}`;
    const tip = LOADING_TIPS[tipIndex];
    const cancel = () => { onBack ? onBack() : setView('hero'); };
    return (
      <div className={`bg-slate-50 text-[#0d0d0d] flex items-center justify-center ${onBack ? 'min-h-[70vh]' : 'min-h-screen pt-16'}`}>
        <div className="max-w-[560px] mx-auto px-4 w-full flex flex-col gap-3">
          <div className="rounded-[28px] sm:rounded-[32px] px-6 py-9 sm:px-9 text-center flex flex-col items-center" style={capsule(rgb, 0.10)}>
            {/* Icône entourée d'un anneau qui tourne */}
            <div className="relative w-24 h-24 mb-5">
              <svg className="absolute inset-0 w-full h-full animate-spin" style={{ animationDuration: '1.6s' }} viewBox="0 0 96 96" fill="none" aria-hidden="true">
                <circle cx="48" cy="48" r="44" stroke={`rgba(${rgb},.16)`} strokeWidth="5" />
                <path d="M48 4a44 44 0 0 1 44 44" stroke={`rgb(${rgb})`} strokeWidth="5" strokeLinecap="round" />
              </svg>
              <span className="absolute inset-[16px] rounded-[18px] grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>
                {subject ? <SubjectIcon subjectId={subject.id} className="w-7 h-7" /> : <Spark className="w-7 h-7" />}
              </span>
            </div>
            <h2 className="m-0 font-jakarta text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] leading-tight">{title}</h2>
            <p className="m-0 mt-1.5 text-[14.5px] text-[#45454d]">{line}</p>
            <div className="w-full max-w-[320px] h-1.5 rounded-full overflow-hidden mt-6" style={{ background: `rgba(${rgb},.14)` }}>
              <div className="h-full rounded-full loading-progress" style={{ background: `rgb(${rgb})` }} />
            </div>
          </div>

          {/* Conseil qui tourne */}
          <div className="rounded-[22px] bg-white px-5 py-4 min-h-[68px] flex items-center gap-3.5 text-left" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
            <span className="text-[22px] shrink-0">{tip.icon}</span>
            <p key={tipIndex} className="m-0 text-[13.5px] text-[#45454d] leading-snug tip-fade">{tip.text}</p>
          </div>

          <button onClick={cancel} className={`${PILL} self-center mt-1`} style={ring(0.1)}><Cross className="w-3.5 h-3.5" /> Annuler</button>
        </div>
      </div>
    );
  }

  // ===== QUIZ VIEW =====
  if (view === 'quiz') {
    const q = questions[currentIndex];
    if (!q) return null;
    const total = questions.length;
    const answeredCount = answers.filter(a => a !== null).length;
    const progressPct = (answeredCount / total) * 100;
    const subject = selectedTopic?.subject ? SUBJECTS.find(s => s.id === selectedTopic.subject) : null;
    const meta = selectedTopic?.subject ? QCM_SUBJECT_DATA.find(m => m.id === selectedTopic.subject) : null;
    const rgb = hexRgb(selectedTopic?.flash ? '#d97706' : meta?.accent || (selectedTopic?.type === 'custom' && !selectedTopic?.subject ? '#7c3aed' : '#4f46e5'));
    const badgeText = subject?.name || 'Sujet libre';
    const alreadyAnswered = answers[currentIndex];
    const correctIndex = q.options.findIndex(o => o.correct);
    const GOOD = '5,150,105'; const BAD = '220,38,38';

    return (
      <div className={`bg-slate-50 text-[#0d0d0d] flex flex-col overflow-hidden ${onBack ? 'h-[100dvh] pt-4 pb-4' : 'h-[100dvh] pt-20 pb-4'}`}>
        <div className="max-w-[780px] mx-auto px-4 w-full flex-1 min-h-0 flex flex-col">
          {/* Barre du haut : quitter, progression, chrono, compteur */}
          <div className="flex items-center gap-3 mb-3 shrink-0">
            <button onClick={() => setShowQuitModal(true)} className={`${PILL} pl-3 shrink-0`} style={ring(0.08)} aria-label="Quitter le QCM">
              <Cross className="w-3.5 h-3.5" /><span className="hidden sm:inline">Quitter</span>
            </button>
            <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.07)' }}>
              <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${progressPct}%`, background: `rgb(${rgb})` }} />
            </div>
            {streak >= 2 && (
              <span key={streak} className={`flame-pop h-9 px-3 rounded-full inline-flex items-center gap-1 text-[12.5px] font-extrabold shrink-0 ${streak >= 5 ? 'bg-orange-500 text-white' : 'text-amber-800'}`} style={streak >= 5 ? undefined : { background: 'rgba(217,119,6,.12)' }}>
                <span className="text-sm">&#x1F525;</span>{streak}{streak >= 5 && <span className="hidden sm:inline">&nbsp;en feu&nbsp;!</span>}
              </span>
            )}
            {selectedTopic?.flash ? (() => {
              const remaining = Math.max(0, 300 - timer.seconds); const urgent = remaining <= 60;
              return (
                <span className={`h-9 px-3 rounded-full inline-flex items-center gap-1.5 shrink-0 text-[13px] font-extrabold tabular-nums ${urgent ? 'text-red-600' : 'text-amber-800'}`} style={{ background: urgent ? 'rgba(220,38,38,.09)' : 'rgba(217,119,6,.12)' }}>
                  &#x26A1; {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
                </span>
              );
            })() : (
              <span className="h-9 px-3 rounded-full bg-white inline-flex items-center gap-1.5 shrink-0 text-[13px] font-bold tabular-nums text-[#45454d]" style={ring(0.08)}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>
                {timer.formatted}
              </span>
            )}
            <span className="text-[14px] font-extrabold tabular-nums shrink-0">{currentIndex + 1}<span className="text-[#8a8a93] font-bold">/{total}</span></span>
          </div>

          {/* Pastilles des questions — défilement horizontal sur mobile */}
          <div ref={pillsRef} className="flex gap-1.5 mb-3 overflow-x-auto pb-1 scrollbar-hide snap-x shrink-0">
            {questions.map((_, i) => {
              const cur = i === currentIndex; const done = answers[i] !== null;
              const c = cur ? null : done ? (answers[i].correct ? GOOD : BAD) : null;
              const canClick = done || cur;
              return (
                <button key={i} onClick={() => canClick && goToQuestion(i)} disabled={!canClick}
                  className="w-8 h-8 shrink-0 rounded-[10px] text-[11.5px] font-extrabold transition-colors snap-center"
                  style={cur ? { background: '#141414', color: '#fff' } : c ? { background: `rgba(${c},.12)`, color: `rgb(${c})` } : { background: 'rgba(0,0,0,.05)', color: '#9a9aa3' }}>{i + 1}</button>
              );
            })}
          </div>

          {/* Carte de la question */}
          <div key={currentIndex} className="question-in rounded-[28px] bg-white min-h-0 flex flex-col overflow-hidden" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
            <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6 shrink-0" style={{ background: tint(rgb, 0.08), borderBottom: `1px solid rgba(${rgb},.12)` }}>
              <div className="flex items-center justify-between gap-3">
                <p className={KICK} style={{ color: `rgb(${rgb})` }}>Question {currentIndex + 1}</p>
                <span className="h-7 px-2.5 rounded-full bg-white/85 inline-flex items-center text-[11.5px] font-bold truncate max-w-[60%]" style={{ color: `rgb(${rgb})`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.18)` }}>{selectedTopic?.title || badgeText}</span>
              </div>
              <p className="m-0 mt-2 font-jakarta text-[17px] md:text-[20px] font-extrabold tracking-[-0.015em] leading-snug">{q.question}</p>
            </div>

            {/* Propositions : seule zone qui défile si l'écran est trop petit */}
            <div className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-7 sm:py-5">
              {q.options.map((opt, i) => {
                let c = null; let fade = false; let icon = null; let animClass = '';
                if (alreadyAnswered) {
                  if (i === correctIndex) { c = GOOD; icon = <Check className="w-3.5 h-3.5" />; if (alreadyAnswered.correct) animClass = 'answer-good'; }
                  else if (i === alreadyAnswered.selected && !alreadyAnswered.correct) { c = BAD; icon = <Cross className="w-3.5 h-3.5" />; animClass = 'answer-bad'; }
                  else fade = true;
                }
                return (
                  <button key={i} onClick={() => answerQuestion(i)} disabled={!!alreadyAnswered}
                    className={`w-full text-left px-3.5 py-3 rounded-[18px] flex items-center gap-3.5 transition-[background,box-shadow,opacity] ${!alreadyAnswered ? 'option-slide-in hover:bg-[rgba(var(--q),.05)] hover:shadow-[inset_0_0_0_1.5px_rgba(var(--q),.45)]' : ''} ${fade ? 'opacity-50' : ''} ${animClass}`}
                    style={{ '--q': rgb, background: c ? `rgba(${c},.07)` : '#fff', boxShadow: `inset 0 0 0 ${c ? '1.5px' : '1px'} ${c ? `rgba(${c},.55)` : 'rgba(0,0,0,.09)'}`, ...(!alreadyAnswered ? { animationDelay: `${i * 80}ms` } : {}) }}>
                    <span className="w-8 h-8 rounded-[10px] grid place-items-center text-[13px] font-extrabold shrink-0" style={{ background: c ? `rgb(${c})` : 'rgba(0,0,0,.05)', color: c ? '#fff' : '#45454d' }}>{icon || String.fromCharCode(65 + i)}</span>
                    <span className="flex-1 text-[14.5px] md:text-[15px] leading-snug text-[#2b2b31]">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            <div className="shrink-0 px-4 pb-4 sm:px-7 sm:pb-5 flex flex-col gap-2.5">
              {/* « Je ne sais pas » : honnêteté récompensée, la question part en consolidation */}
              {!isValidated && (
                <button onClick={answerDontKnow} className="w-full h-11 rounded-full text-[13px] font-semibold text-[#6b6b73] hover:text-[#0d0d0d] hover:bg-black/[0.03] transition-colors" style={{ border: '1.5px dashed rgba(0,0,0,.16)' }}>
                  🤷 Je ne sais pas — voir la r&eacute;ponse
                </button>
              )}

              {/* Explication */}
              {isValidated && alreadyAnswered && (() => {
                const c = alreadyAnswered.correct ? GOOD : alreadyAnswered.idk ? rgb : BAD;
                return (
                  <div className="px-4 py-3 rounded-[18px] text-[13.5px] leading-relaxed text-[#2b2b31] max-h-[26vh] overflow-y-auto" style={{ background: `rgba(${c},.07)`, boxShadow: `inset 0 0 0 1px rgba(${c},.2)` }}>
                    <strong style={{ color: `rgb(${c})` }}>{alreadyAnswered.correct ? 'Bonne réponse !' : alreadyAnswered.idk ? 'Bien vu de ne pas deviner — elle part dans ta pile « À consolider ».' : 'Mauvaise réponse.'}</strong>{' '}
                    {q.explanation}
                  </div>
                );
              })()}

              {isValidated && (
                <button onClick={handleNextOrResults} className={`${BLACK} w-full`}>
                  {answeredCount >= total ? 'Voir les résultats' : 'Question suivante'} <ArrowR />
                </button>
              )}

              {/* Raccourcis clavier */}
              <div className="hidden md:flex items-center justify-center gap-4 text-[11px] text-[#9a9aa3]">
                <span><kbd className="px-1.5 py-0.5 bg-black/[0.05] rounded-md text-[#6b6b73] font-mono text-[10px]">A-D</kbd> Choisir</span>
                <span><kbd className="px-1.5 py-0.5 bg-black/[0.05] rounded-md text-[#6b6b73] font-mono text-[10px]">Entr&eacute;e</kbd> Suivante</span>
                <span><kbd className="px-1.5 py-0.5 bg-black/[0.05] rounded-md text-[#6b6b73] font-mono text-[10px]">Esc</kbd> Quitter</span>
              </div>
            </div>
          </div>
        </div>

        {showQuitModal && (
          <QuitModal
            answered={answeredCount}
            total={total}
            score={score}
            timerFormatted={timer.formatted}
            onContinue={() => setShowQuitModal(false)}
            onQuit={confirmQuit}
          />
        )}
      </div>
    );
  }

  // ===== RESULTS VIEW =====
  if (view === 'results') {
    const validAnswers = answers.filter(a => a !== null);
    const correctCount = validAnswers.filter(a => a.correct).length;
    const pct = validAnswers.length > 0 ? Math.round((correctCount / validAnswers.length) * 100) : 0;
    const totalSeconds = timer.seconds;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const circumference = 2 * Math.PI * 56;
    const offset = circumference - (pct / 100) * circumference;
    const color = pct >= 70 ? '#059669' : pct >= 50 ? '#d97706' : '#dc2626';
    const subject = selectedTopic?.subject ? SUBJECTS.find(s => s.id === selectedTopic.subject) : null;
    const meta = selectedTopic?.subject ? QCM_SUBJECT_DATA.find(m => m.id === selectedTopic.subject) : null;
    const rgb = hexRgb(meta?.accent || (selectedTopic?.type === 'custom' && !selectedTopic?.subject ? '#7c3aed' : '#4f46e5'));
    const incorrectCount = validAnswers.filter(a => !a.correct).length;
    const GOOD = '5,150,105'; const BAD = '220,38,38';

    // Compare with last session on same topic
    const lastSame = stats.sessions?.find((s, i) => i > 0 && s.topic === selectedTopic?.title);
    let comparisonEl = null;
    if (lastSame) {
      const diff = pct - (lastSame.percentage || 0);
      if (diff !== 0) {
        const up = diff > 0;
        comparisonEl = (
          <span className="h-8 px-3 rounded-full inline-flex items-center gap-1 text-[12px] font-extrabold" style={{ background: `rgba(${up ? GOOD : BAD},.1)`, color: `rgb(${up ? GOOD : BAD})` }}>
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d={up ? 'M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25' : 'M19.5 4.5l-15 15m0 0h11.25m-11.25 0V8.25'} /></svg>
            {up ? '+' : ''}{diff}% vs dernier essai
          </span>
        );
      }
    }

    const filteredResults = resultsFilter === 'incorrect' ? validAnswers.filter(a => !a.correct) : validAnswers;

    const isPlacement = !!selectedTopic?.placement;
    const scoreMessage = isPlacement ? 'Ton point de départ' : pct >= 90 ? 'Excellent !' : pct >= 70 ? 'Très bien !' : pct >= 50 ? 'Pas mal !' : 'Courage !';
    const showConfetti = !isPlacement && pct >= 70;
    const placementMap = isPlacement ? prog.subjects.map(sub => {
      const qs = validAnswers.filter(a => a.question?.subject === sub.id);
      const score = qs.length ? Math.round(qs.filter(a => a.correct).length / qs.length * 100) : null;
      return { sub, score, level: levelOf(score) };
    }) : [];
    const facts = [[subject?.name || 'Libre', 'Matière'], [`${minutes}m ${seconds.toString().padStart(2, '0')}s`, 'Durée'], [validAnswers.length, 'Questions'], ...(maxStreak >= 2 ? [[`🔥 ${maxStreak}`, 'Meilleure série']] : [])];
    const fbtn = (on) => `h-9 px-3.5 rounded-full text-[12.5px] font-bold transition-colors ${on ? 'bg-[#141414] text-white' : 'bg-white text-[#45454d] hover:bg-[hsl(0_0%_97%)]'}`;

    return (
      <section className={`bg-slate-50 text-[#0d0d0d] ${onBack ? 'py-8' : 'py-24 md:py-28 min-h-screen'}`}>
        {/* Confettis */}
        {showConfetti && (
          <div className="fixed inset-0 pointer-events-none z-50" aria-hidden="true">
            {Array.from({ length: 20 }).map((_, i) => (
              <div
                key={i}
                className="absolute w-2.5 h-2.5 rounded-sm"
                style={{
                  left: `${Math.random() * 100}%`,
                  top: '-5%',
                  backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'][i % 6],
                  animation: `confettiFall ${2 + Math.random() * 2}s ease-in ${Math.random() * 1.5}s forwards`,
                }}
              />
            ))}
          </div>
        )}

        <div className="max-w-[860px] mx-auto px-4 sm:px-6 flex flex-col gap-[22px]">
          {/* En-tête : sujet + score */}
          <header className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-col gap-5" style={capsule(rgb, 0.10)}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-9 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.04em] bg-white/80" style={{ color: `rgb(${rgb})`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.2)` }}>
                <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>{subject ? <SubjectIcon subjectId={subject.id} className="w-3.5 h-3.5" /> : <Spark className="w-3.5 h-3.5" />}</span>
                {subject?.name || 'Sujet libre'}
              </span>
              <BlackChip>R&eacute;sultats</BlackChip>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-8">
              {!isPlacement && (
                <div className={`relative shrink-0 self-center sm:self-auto ${showConfetti ? 'celebrate-pulse' : ''}`}>
                  <svg className="w-32 h-32 sm:w-36 sm:h-36" viewBox="0 0 140 140">
                    <circle cx="70" cy="70" r="56" fill="none" stroke="rgba(0,0,0,.07)" strokeWidth="12" />
                    <circle cx="70" cy="70" r="56" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
                      strokeDasharray={circumference} strokeDashoffset={offset}
                      style={{ transition: 'stroke-dashoffset 1s ease', transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-jakarta text-[30px] sm:text-[34px] font-extrabold tracking-[-0.03em] leading-none" style={{ color }}>{pct}%</span>
                    <span className="text-[12px] font-semibold text-[#6b6b73] mt-1">{correctCount}/{validAnswers.length}</span>
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-2 min-w-0 text-center sm:text-left items-center sm:items-start">
                <p className={KICK} style={{ color: isPlacement ? `rgb(${rgb})` : color }}>{scoreMessage}</p>
                <h1 className="m-0 font-jakarta text-[26px] md:text-[34px] font-extrabold tracking-[-0.03em] leading-[1.12]">{selectedTopic?.title || 'Sujet libre'}</h1>
                {comparisonEl}
              </div>
            </div>
          </header>

          {/* Chiffres de la session */}
          <div className={`grid ${facts.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-2.5`}>
            {facts.map(([v, l]) => (
              <div key={l} className="rounded-[20px] bg-white px-4 py-3.5 text-center" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
                <p className="m-0 font-jakarta text-[16px] font-extrabold truncate">{v}</p>
                <p className="m-0 text-[12px] font-semibold text-[#8a8a93]">{l}</p>
              </div>
            ))}
          </div>

          {/* À consolider : information sur la pile de réponses fausses */}
          {(selectedTopic?.type === 'review' || incorrectCount > 0) && (
            <div className="rounded-[22px] px-5 py-4 flex items-start gap-3.5" style={capsule('217,119,6', 0.10)}>
              <span className="w-10 h-10 rounded-[12px] grid place-items-center shrink-0 text-white" style={{ background: '#d97706' }}>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
              </span>
              <div className="min-w-0">
                <p className="m-0 text-[14px] font-bold text-[#3b2a12]">
                  {selectedTopic?.type === 'review'
                    ? <>{correctCount > 0 && `${correctCount} maîtrisée${correctCount > 1 ? 's' : ''} et retirée${correctCount > 1 ? 's' : ''} de ta pile`}{correctCount > 0 && incorrectCount > 0 && ' · '}{incorrectCount > 0 && `${incorrectCount} encore à revoir`}</>
                    : isPlacement
                      ? `${incorrectCount} question${incorrectCount > 1 ? 's' : ''} gardée${incorrectCount > 1 ? 's' : ''} au chaud dans ta pile « À consolider »`
                      : `${incorrectCount} question${incorrectCount > 1 ? 's' : ''} ajoutée${incorrectCount > 1 ? 's' : ''} à ta pile « À consolider »`}
                </p>
                <p className="m-0 mt-0.5 text-[12.5px] text-[#6b5a3d]">
                  {selectedTopic?.type === 'review' ? 'Réponds juste à une question pour la sortir de ta pile « À consolider ».' : isPlacement ? 'Tu les reverras après avoir lu les fiches — sans pression, à ton rythme.' : 'Retrouve-les sur ton tableau de bord — réponds juste pour les retirer.'}
                </p>
              </div>
            </div>
          )}

          {isPlacement && (
            <section className="rounded-[28px] bg-white px-5 py-5 sm:px-7 sm:py-6 flex flex-col gap-4" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
              <div>
                <p className="m-0 font-jakarta text-[18px] font-extrabold tracking-[-0.015em]">Voici par o&ugrave; on commence</p>
                <p className="m-0 mt-0.5 text-[13px] text-[#6b6b73]">Ce n&apos;est pas une note : c&apos;est la carte de ton point de d&eacute;part. Elle bougera &agrave; chaque session.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {placementMap.map(({ sub, level }) => {
                  const tone = { rose: '225,29,72', amber: '217,119,6', emerald: '5,150,105' }[level.tone] || '79,70,229';
                  return (
                    <div key={sub.id} className="rounded-[16px] px-3.5 py-2.5" style={{ background: `rgba(${tone},.08)`, boxShadow: `inset 0 0 0 1px rgba(${tone},.18)` }}>
                      <span className="block text-[11.5px] font-semibold text-[#45454d] truncate">{sub.name}</span>
                      <span className="block text-[14px] font-extrabold" style={{ color: `rgb(${tone})` }}>{level.label}</span>
                    </div>
                  );
                })}
              </div>
              <p className="m-0 text-[12.5px] text-[#6b6b73]">Pico va commencer par les mati&egrave;res en <strong className="text-[#0d0d0d]">D&eacute;couverte</strong> — deux questions par mati&egrave;re, c&apos;est un premier rep&egrave;re, pas un verdict.</p>
            </section>
          )}

          {/* Conseil de stratégie au barème commun — après un QCM à réponses multiples */}
          {!isPlacement && questions.some(q => q.multi) && (() => {
            const st = strategyFor(BAREME_COMMUN);
            return (
              <div className="rounded-[22px] px-5 py-4" style={capsule('79,70,229', 0.07)}>
                <p className="m-0 text-[13.5px] font-bold">{st.title}</p>
                <p className="m-0 mt-0.5 text-[12.5px] text-[#45454d]">{st.tips[0]}</p>
              </div>
            );
          })()}

          {/* Fin de démo : invitation à créer un compte (aversion à la perte) */}
          {selectedTopic?.demo && (
            <section className="rounded-[28px] px-5 py-6 sm:px-8 sm:py-7 text-center flex flex-col items-center gap-4" style={capsule('79,70,229', 0.10)}>
              <div className="text-3xl">🦉</div>
              <h3 className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em] max-w-lg">
                {correctCount > 0
                  ? <>Tu viens de r&eacute;ussir <span className="text-[#4f46e5]">{correctCount} question{correctCount > 1 ? 's' : ''}</span>&hellip; mais ce r&eacute;sultat ne sera pas sauvegard&eacute;.</>
                  : <>Cette s&eacute;rie &eacute;tait cors&eacute;e — c&apos;est exactement pour &ccedil;a qu&apos;on r&eacute;vise.</>}
              </h3>
              <div className="flex flex-col gap-2 w-full max-w-md text-left">
                {incorrectCount > 0 && (
                  <div className="flex items-start gap-2.5 bg-white/85 rounded-[16px] px-3.5 py-2.5">
                    <span className="text-base leading-none mt-0.5">🔁</span>
                    <p className="m-0 text-[13px] text-[#45454d] leading-snug">Tes <strong className="text-[#0d0d0d]">{incorrectCount} erreur{incorrectCount > 1 ? 's' : ''}</strong>{' '}auraient rejoint ta pile «&nbsp;&Agrave; consolider&nbsp;» pour &ecirc;tre retravaill&eacute;es jusqu&apos;&agrave; la ma&icirc;trise.</p>
                  </div>
                )}
                <div className="flex items-start gap-2.5 bg-white/85 rounded-[16px] px-3.5 py-2.5">
                  <span className="text-base leading-none mt-0.5">🔥</span>
                  <p className="m-0 text-[13px] text-[#45454d] leading-snug">Ta <strong className="text-[#0d0d0d]">s&eacute;rie de r&eacute;visions</strong>{' '}aurait commenc&eacute; aujourd&apos;hui — avec Pico, tes stats et des QCM illimit&eacute;s par IA.</p>
                </div>
              </div>
              <Link href="/connexion" className={BLACK}>Cr&eacute;er mon compte gratuit <ArrowR /></Link>
              <p className="m-0 text-[11.5px] text-[#8a8a93]">Gratuit · sans carte bancaire · <strong className="text-[#7c3aed]">50 QCM corrigés par jour</strong></p>
            </section>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 justify-center">
            {incorrectCount > 0 && !selectedTopic?.demo && (
              <button onClick={() => launchReviewWith(validAnswers.filter(a => !a.correct).map(a => ({ question: a.question })), null)} className={BLACK}>
                Rejouer mes {incorrectCount} erreur{incorrectCount > 1 ? 's' : ''} maintenant <ArrowR />
              </button>
            )}
            <button
              onClick={() => selectedTopic?.demo
                ? launchDemo()
                : selectedTopic?.type === 'review'
                  ? launchReviewWith(questions.map(q => ({ question: q })), null)
                  : startQuiz(selectedTopic)}
              className={incorrectCount > 0 && !selectedTopic?.demo ? `${PILL} h-12 px-5` : BLACK}
              style={incorrectCount > 0 && !selectedTopic?.demo ? ring(0.1) : undefined}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182" /></svg>
              Recommencer
            </button>
            {onBack ? (
              <button onClick={onBack} className={`${PILL} h-12 px-5`} style={ring(0.1)}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1"><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" /></svg>
                Retour au tableau de bord
              </button>
            ) : (
              <button onClick={() => setView('hero')} className={`${PILL} h-12 px-5`} style={ring(0.1)}>Nouveau QCM</button>
            )}
          </div>

          {/* Correction */}
          <section className="rounded-[28px] bg-white px-4 py-5 sm:px-7 sm:py-6" style={{ border: '1px solid rgba(0,0,0,.08)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button onClick={() => setCorrectionOpen(!correctionOpen)} className="flex items-center gap-2 group">
                <h3 className="m-0 font-jakarta text-[19px] font-extrabold tracking-[-0.02em]">Correction d&eacute;taill&eacute;e</h3>
                <svg className={`w-5 h-5 text-[#8a8a93] transition-transform duration-300 ${correctionOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
              </button>
              <div className="flex gap-1.5">
                <button onClick={() => setResultsFilter('all')} className={fbtn(resultsFilter === 'all')} style={resultsFilter === 'all' ? undefined : ring(0.1)}>Toutes ({validAnswers.length})</button>
                {incorrectCount > 0 && <button onClick={() => setResultsFilter('incorrect')} className={fbtn(resultsFilter === 'incorrect')} style={resultsFilter === 'incorrect' ? undefined : ring(0.1)}>Erreurs ({incorrectCount})</button>}
              </div>
            </div>
            <div className={`correction-collapse ${correctionOpen ? 'open' : ''}`}>
              <div className="flex flex-col gap-2.5 pt-4">
                {filteredResults.map((a, i) => {
                  const qIdx = answers.indexOf(a);
                  const num = qIdx >= 0 ? qIdx + 1 : i + 1;
                  const c = a.correct ? GOOD : BAD;
                  return (
                    <div key={i} className="rounded-[20px] px-4 py-3.5 flex items-start gap-3" style={{ background: `rgba(${c},.05)`, boxShadow: `inset 0 0 0 1px rgba(${c},.18)` }}>
                      <span className="w-7 h-7 rounded-[9px] grid place-items-center shrink-0 text-white mt-0.5" style={{ background: `rgb(${c})` }}>{a.correct ? <Check className="w-3.5 h-3.5" sw={3} /> : <Cross className="w-3.5 h-3.5" sw={3} />}</span>
                      <div className="flex-1 min-w-0">
                        <p className="m-0 text-[14px] font-bold leading-snug"><span className="text-[#8a8a93]">Q{num}.</span> {a.question.question}</p>
                        <p className="m-0 mt-1 text-[13px]" style={{ color: `rgb(${a.correct ? '6,95,70' : '153,27,27'})` }}>
                          Ta r&eacute;ponse : <strong>{a.selected != null ? a.question.options[a.selected].text : '🤷 Je ne sais pas'}</strong>
                          {!a.correct && <> &mdash; Bonne r&eacute;ponse : <strong>{a.question.options[a.correctIndex].text}</strong></>}
                        </p>
                        {a.question.explanation && <p className="m-0 mt-2 text-[12.5px] text-[#45454d] leading-relaxed">{a.question.explanation}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
        {showLoginModal && <LoginRequiredModal onClose={() => setShowLoginModal(false)} />}
        {showUpgradeModal && <UpgradeModal requiredTier={upgradeReason} onClose={() => setShowUpgradeModal(false)} />}
      </section>
    );
  }

  return null;
}
