'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import MesCoursFiches from './MesCoursFiches';
import MesCoursQcm from './MesCoursQcm';
import { supabase } from '@/lib/supabase';
import { SUBJECT_LIST, subjectById, SubjectLogo } from './subjectStyle';
import { tooLongMessage } from '@/lib/mesCoursLimits';

// C'est le <main> du tableau de bord qui défile, pas la fenêtre.
const scrollPageTop = () => { const m = [...document.querySelectorAll('main')].find((x) => x.style.overflowY === 'auto'); (m || window).scrollTo({ top: 0, behavior: 'instant' }); };

/* ============================================================
   MES COURS — importer ses cours (photos ou fichier), les faire
   mettre en forme sans en changer le contenu, les retrouver ici.
   ============================================================ */

const MAX_FILES = 12;
const MAX_TOTAL = 18 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'text/plain', 'text/markdown'];
const fmtDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`);

/* Réduit une photo (2000 px de grand côté, JPEG) : envoi plus rapide, lecture identique. */
async function shrinkImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}

/* Rend les pages d'un PDF en images (dans le navigateur) : le serveur y recadre les schémas.
   En cas d'échec ou de PDF trop long, renvoie [] : le cours est importé sans ses schémas. */
const MAX_PDF_PAGES = 60;
async function pdfPagesToImages(file) {
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    if (doc.numPages > MAX_PDF_PAGES) return [];
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2.5, 1500 / base.width) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      // intent 'print' : le rendu ne dépend pas de requestAnimationFrame, il continue donc si l'onglet passe en arrière-plan
      await page.render({ canvasContext: ctx, canvas, viewport, intent: 'print' }).promise;
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.82));
      if (!blob) return [];
      out.push(blob);
      canvas.width = 0; canvas.height = 0;
    }
    return out;
  } catch (e) { console.warn('[mes-cours] rendu des pages PDF impossible', e); return []; }
}

/* Longueur d'un fichier (pages, caractères de texte) : mesurée dès qu'il est choisi,
   pour refuser tout de suite un cours trop long au lieu d'échouer après la mise en forme. */
async function measureDoc(file) {
  if (file.type.startsWith('text/')) return { pages: 0, chars: (await file.text()).trim().length };
  if (file.type !== 'application/pdf') return null;
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let chars = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const tc = await (await doc.getPage(n)).getTextContent();
      chars += tc.items.reduce((a, it) => a + (it.str ? it.str.trim().length : 0), 0);
    }
    return { pages: doc.numPages, chars };
  } catch { return null; } // PDF illisible ici : le serveur fera la vérification
}

/* Pages d'un PDF dont le texte est sur plusieurs colonnes, d'après la position des lignes de texte :
   une page compte si plusieurs lignes ont du texte à la fois dans la moitié gauche et dans la moitié droite,
   séparées par une marge verticale. Renvoie [{ page, cols }] (cols = 2 ou 3). */
async function pdfColumnPages(file) {
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const out = [];
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
      const page = await doc.getPage(n);
      const W = page.getViewport({ scale: 1 }).width;
      const tc = await page.getTextContent();
      const lines = {};
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const y = Math.round(it.transform[5] / 3); const x0 = it.transform[4] / W; const x1 = (it.transform[4] + (it.width || 0)) / W;
        (lines[y] ||= []).push([x0, x1]);
      }
      const all = Object.values(lines); let split2 = 0, split3 = 0;
      for (const segs of all) {
        segs.sort((a, b) => a[0] - b[0]);
        // Blocs d'une même ligne séparés par un vrai blanc (> 4 % de la largeur)
        const blocks = []; for (const s of segs) { const b = blocks[blocks.length - 1]; if (b && s[0] - b[1] < 0.04) b[1] = Math.max(b[1], s[1]); else blocks.push([...s]); }
        if (blocks.length >= 2 && blocks[0][0] < 0.45 && blocks[blocks.length - 1][0] > 0.45) split2++;
        if (blocks.length >= 3) split3++;
      }
      if (all.length && split2 >= 3 && split2 >= all.length * 0.3) out.push({ page: n, cols: split3 >= split2 * 0.6 ? 3 : 2 });
    }
    return out;
  } catch { return []; }
}

/* Texte d'un PDF, page par page (dépôt tel quel : sert aux fiches mémo et aux QCM). */
async function pdfPagesText(file) {
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const tc = await (await doc.getPage(n)).getTextContent();
      out.push(tc.items.map((it) => (it.str || '') + (it.hasEOL ? '\n' : '')).join('').replace(/\n{3,}/g, '\n\n'));
    }
    return out;
  } catch { return null; }
}

/* Petit extrait du cours, envoyé pour deviner sa matière : début du texte et/ou 1 à 2 pages réduites. */
async function toJpegB64(source, maxSide = 1000) {
  try {
    const bmp = source instanceof HTMLCanvasElement ? source : await createImageBitmap(source);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7).split(',')[1] || null;
  } catch { return null; }
}
async function sampleForSubject(files) {
  const f = files[0];
  if (!f) return null;
  if (f.type.startsWith('text/')) return { text: (await f.text()).slice(0, 6000) };
  if (f.type === 'application/pdf') {
    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
      let text = '';
      for (let n = 1; n <= Math.min(3, doc.numPages); n++) {
        const tc = await (await doc.getPage(n)).getTextContent();
        text += ' ' + tc.items.map((it) => it.str).join(' ');
      }
      if (text.trim().length > 200) return { text: text.slice(0, 6000) };
      // PDF scanné : on regarde la première page.
      const page = await doc.getPage(1);
      const vp = page.getViewport({ scale: 1000 / page.getViewport({ scale: 1 }).width });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp, intent: 'print' }).promise;
      const img = await toJpegB64(c);
      return img ? { images: [img] } : null;
    } catch { return null; }
  }
  const imgs = (await Promise.all(files.slice(0, 2).map((x) => toJpegB64(x)))).filter(Boolean);
  return imgs.length ? { images: imgs } : null;
}

const SOURCE_LABEL = { photo: 'Photos', pdf: 'PDF', texte: 'Fichier texte' };
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function Icon({ d, size = 20 }) {
  return <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>;
}
/* Couleurs, même système que « Fiches et cours » : capsules teintées sur un gris neutre */
const MC_HEX = '#4f46e5';
const MC_RGB = '79,70,229';
const SOURCE_RGB = { photo: '79,70,229', pdf: '124,58,237', texte: '5,150,105' };
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;

const I = {
  camera: 'M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316ZM16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z',
  file: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m6.75 12-3-3m0 0-3 3m3-3v6m-1.5-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  plus: 'M12 4.5v15m7.5-7.5h-15',
  back: 'M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18',
  trash: 'm14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0',
  pen: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125',
  x: 'M6 18 18 6M6 6l12 12',
  arrow: 'M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3',
  lock: 'M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z',
  download: 'M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3',
  book: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25',
};

export default function MesCours({ accessToken, locked = false }) {
  const [list, setList] = useState(null);       // null = chargement
  const [max, setMax] = useState(locked ? 1 : 50);
  const [spent, setSpent] = useState(false);    // plan gratuit : import à vie déjà utilisé
  const [error, setError] = useState(null);
  const [view, setView] = useState('list');     // list | import | read
  const [current, setCurrent] = useState(null); // cours ouvert (avec html)
  const [opening, setOpening] = useState(null);
  // Réouverture du cours de l'URL après un rafraîchissement : signalée au tableau de bord (data-restoring)
  // pour qu'il attende avant de remettre la position de défilement.
  const [resuming, setResuming] = useState(() => typeof window !== 'undefined' && !!new URLSearchParams(window.location.search).get('cours'));
  const [startMode, setStartMode] = useState(null); // ouverture directe en QCM / fiches
  const [pending, setPending] = useState(null);     // fichiers choisis depuis la liste
  const [query, setQuery] = useState('');
  const [drag, setDrag] = useState(false);
  const photoRef = useRef(null); const fileRef = useRef(null);

  const api = useCallback(async (path, options = {}) => {
    const res = await fetch(path, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${accessToken}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Une erreur est survenue.');
    return data;
  }, [accessToken]);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try { const d = await api('/api/mes-cours'); setList(d.cours || []); setMax(d.max || (locked ? 1 : 50)); setSpent(!!d.spent); setError(null); }
    catch (e) { setList([]); setError(e.message); }
  }, [api, accessToken]);
  useEffect(() => { load(); }, [load]);

  // mode : null (lecture) | 'qcm' | 'fiches' — ouvre directement l'entraînement depuis la liste.
  // resume : réouverture après un rafraîchissement (la vue est rétablie, le retour mène à la lecture).
  const [resumeMode, setResumeMode] = useState(null);
  const [readMode, setReadMode] = useState(null);
  const open = async (c, mode = null, resume = false) => {
    setOpening(c.id); setError(null);
    try { const d = await api(`/api/mes-cours/${c.id}`); setCurrent({ ...d.cours, figures: d.figures || {}, sources: d.sources || [] }); setStartMode(resume ? null : mode); setResumeMode(resume ? mode : null); setReadMode(mode); setView('read'); if (!resume) scrollPageTop(); }
    catch (e) { setError(e.message); }
    finally { setOpening(null); restoring.current = false; setResuming(false); }
  };

  // Le cours ouvert et sa vue vivent dans l'URL (?section=mescours&cours=…&vue=fiches|qcm).
  const restored = useRef(false);
  const restoring = useRef(false);
  useEffect(() => {
    if (restored.current || !accessToken) return;
    restored.current = true;
    const p = new URLSearchParams(window.location.search);
    const id = p.get('cours'); const vue = p.get('vue');
    if (!id) setResuming(false);
    if (id) { restoring.current = true; open({ id }, vue === 'fiches' || vue === 'qcm' ? vue : null, true); }
  }, [accessToken]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!restored.current || restoring.current) return;
    const p = new URLSearchParams(window.location.search);
    const id = view === 'read' && current ? current.id : null;
    if (id) { p.set('cours', id); if (readMode) p.set('vue', readMode); else p.delete('vue'); }
    else { p.delete('cours'); p.delete('vue'); }
    if (!p.get('section')) p.set('section', 'mescours');
    const next = `/dashboard?${p.toString()}`;
    if (next !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, '', next);
  }, [view, current?.id, readMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const startImport = (files) => { setPending(files && files.length ? Array.from(files) : null); setView('import'); scrollPageTop(); };

  if (view === 'import') {
    return <ImportPanel api={api} initialFiles={pending} onCancel={() => { setPending(null); setView('list'); }} onDone={(meta) => { setPending(null); if (locked) setSpent(true); setList((l) => [meta, ...(l || [])]); open(meta); }} />;
  }
  if (view === 'read' && current) {
    const backToList = () => { setView('list'); setCurrent(null); setStartMode(null); setResumeMode(null); setReadMode(null); };
    return (
      <Reader
        key={current.id}
        cours={current}
        api={api}
        initialMode={startMode}
        resumeMode={resumeMode}
        onModeChange={setReadMode}
        onBack={backToList}
        free={locked}
        onPatched={(patch) => { setCurrent((c) => ({ ...c, ...patch })); setList((l) => (l || []).map((x) => (x.id === current.id ? { ...x, ...patch } : x))); }}
        onDeleted={() => { setList((l) => (l || []).filter((x) => x.id !== current.id)); backToList(); }}
      />
    );
  }

  // Réouverture d'un cours depuis l'URL (rafraîchissement, lien du lanceur QCM) : on n'affiche pas
  // la liste le temps du chargement, sinon elle apparaît une fraction de seconde avant le cours.
  if (resuming) {
    return (
      <div className="max-w-[1000px] mx-auto flex flex-col gap-[22px] animate-pulse" data-restoring="" aria-busy="true" aria-label="Chargement du cours">
        <div className="h-11 w-40 rounded-full bg-white" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }} />
        <div className="h-[180px] rounded-[32px]" style={{ background: 'hsl(0 0% 93%)' }} />
        <div className="h-[260px] rounded-[28px] bg-white" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }} />
      </div>
    );
  }

  const full = spent || (list?.length || 0) >= max;
  const canImport = !full;
  const all = list || [];
  const q = norm(query.trim());
  const shown = all.filter((c) => !q || norm(c.title).includes(q));
  const pick = (ref) => () => ref.current?.click();
  const onPicked = (e) => { const f = e.target.files; if (f?.length) startImport(f); e.target.value = ''; };

  return (
    <div className="max-w-[1000px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]" data-restoring={resuming ? '' : undefined}>
      {/* En-tête : même langage que « Fiches et cours » — titre à gauche, recherche en pastille à droite */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-medium text-[#6b6b73] m-0">
            {list === null ? 'Chargement…' : `${all.length} cours importé${all.length > 1 ? 's' : ''} · ${spent ? 0 : Math.max(0, max - all.length)} place${!spent && max - all.length > 1 ? 's' : ''} libre${!spent && max - all.length > 1 ? 's' : ''}`}
          </p>
          <h1 className="font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-tight m-0">
            Mes <span style={{ color: MC_HEX }}>cours</span>
          </h1>
        </div>
        {all.length > 1 && (
          <label className="flex items-center gap-2.5 w-full sm:w-[320px] h-14 px-5 rounded-full cursor-text transition-shadow focus-within:!shadow-[inset_0_0_0_2px_#4f46e5]"
            style={{ background: tint(MC_RGB, 0.08), boxShadow: `inset 0 0 0 1px rgba(${MC_RGB},.12)` }}>
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="#6b6b73" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.2-5.2m0 0A7.5 7.5 0 1 0 5.2 5.2a7.5 7.5 0 0 0 10.6 10.6Z" /></svg>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un de tes cours" aria-label="Rechercher un cours"
              className="flex-1 min-w-0 border-0 bg-transparent outline-none text-[14.5px] font-medium placeholder:text-[#8a8a93] [&::-webkit-search-cancel-button]:hidden" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche" className="text-[#6b6b73] hover:text-[#0d0d0d] text-lg leading-none">×</button>}
          </label>
        )}
      </div>

      {error && <p className="m-0 rounded-2xl px-5 py-3.5 text-sm font-medium" style={{ background: '#fdecec', color: '#9f1d1d', boxShadow: 'inset 0 0 0 1px #f6caca' }}>{error}</p>}

      {/* Import : une capsule teintée, comme la matière ouverte sur « Fiches et cours » (ou l'offre Premium) */}
      {locked && full ? (
        <section className="rounded-[28px] sm:rounded-[32px] px-5 py-6 sm:px-9 sm:py-8 flex flex-wrap items-center justify-between gap-6"
          style={{ background: tint('217,119,6', 0.10), boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.14)' }}>
          <div className="flex flex-col gap-3 max-w-[560px]">
            <p className="m-0 inline-flex items-center gap-2.5 text-[13px] font-bold">
              <span className="w-[30px] h-[30px] rounded-[9px] grid place-items-center text-white" style={{ background: '#d97706' }}><Icon d={I.lock} size={15} /></span>
              Plan gratuit : {max} import inclus
            </p>
            <h2 className="m-0 font-jakarta text-[26px] sm:text-[32px] font-extrabold tracking-[-0.035em] leading-[1.1]">Importe jusqu&rsquo;&agrave; <span style={{ color: '#d97706' }}>70 cours</span></h2>
            <p className="m-0 text-sm text-[#45454d] leading-relaxed">Tu as utilis&eacute; l&rsquo;import inclus dans le plan gratuit. Avec Premium, importe tous tes cours : photos ou PDF, remis au propre mot pour mot, avec leurs QCM et fiches m&eacute;mo.{all.length > 0 ? ' Ton cours déjà importé reste accessible.' : ''}</p>
          </div>
          <Link href="/tarifs" className="h-12 px-6 rounded-full bg-[#141414] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-black/80 transition-colors">
            Voir les offres Premium <Icon d={I.arrow} size={15} />
          </Link>
        </section>
      ) : (
        <section
          aria-labelledby="mc-import"
          onDragOver={(e) => { if (!canImport) return; e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (canImport) startImport(e.dataTransfer.files); }}
          className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-5 sm:px-9 sm:pt-8 sm:pb-9 flex flex-col gap-6 transition-shadow"
          style={{ background: tint(MC_RGB, drag ? 0.18 : 0.10), boxShadow: drag ? `inset 0 0 0 2px rgb(${MC_RGB})` : `inset 0 0 0 1px rgba(${MC_RGB},.12)` }}
        >
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="flex flex-col gap-3 min-w-0">
              <p className="m-0 inline-flex items-center gap-2.5 text-[13px] font-bold">
                <span className="w-[30px] h-[30px] rounded-[9px] grid place-items-center text-white" style={{ background: MC_HEX }}><Icon d={I.plus} size={16} /></span>
                Photo ou fichier, mis au propre mot pour mot
              </p>
              <h2 id="mc-import" className="m-0 font-jakarta text-[28px] sm:text-[36px] font-extrabold tracking-[-0.035em] leading-[1.1]">Importer <span style={{ color: MC_HEX }}>un cours</span></h2>
            </div>
            {all.length > 0 && (
              <div className="flex items-center gap-3 text-sm text-[#45454d]">
                <span className="w-[140px] h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.08)' }} role="progressbar" aria-label="Cours importés" aria-valuenow={all.length} aria-valuemin={0} aria-valuemax={max}>
                  <span className="block h-1.5 rounded-full" style={{ width: `${Math.min(100, (all.length / max) * 100)}%`, background: full ? '#d97706' : MC_HEX }} />
                </span>
                <span><strong className="text-[#0d0d0d]">{all.length}</strong> sur {max} cours</span>
              </div>
            )}
          </div>

          {full ? (
            <p className="m-0 rounded-[18px] bg-white/70 px-5 py-4 text-sm font-medium" style={{ color: '#78350f', boxShadow: 'inset 0 0 0 1px #f4dcb0' }}>Tu as atteint la limite de {max} cours. Supprimes-en un pour en importer un nouveau.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[18px]">
              {[
                { ref: photoRef, icon: I.camera, title: 'En photo', text: <>Notes manuscrites, polycopi&eacute;, tableau. Jusqu&rsquo;&agrave; {MAX_FILES} pages, dans l&rsquo;ordre.</>, bg: MC_HEX, fg: '#fff' },
                { ref: fileRef, icon: I.file, title: 'En fichier', text: <>PDF ou texte, 18&nbsp;Mo au maximum. Glisse-le directement ici.</>, bg: '#141414', fg: '#fff' },
              ].map((t) => (
                <button key={t.title} type="button" onClick={pick(t.ref)}
                  className="group text-left rounded-[20px] bg-white/75 hover:bg-white p-4 sm:p-5 flex items-center gap-4 transition-[background,transform,box-shadow] duration-200 hover:-translate-y-0.5"
                  style={{ boxShadow: `inset 0 0 0 1.5px rgba(${MC_RGB},.22), 0 14px 30px -24px rgba(${MC_RGB},.9)` }}>
                  <span className="w-12 h-12 shrink-0 rounded-[14px] grid place-items-center" style={{ background: t.bg, color: t.fg }}><Icon d={t.icon} size={22} /></span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-jakarta text-[17px] font-extrabold tracking-[-0.01em]">{t.title}</span>
                    <span className="block text-[13px] text-[#5f5d6b] mt-0.5 leading-snug">{t.text}</span>
                  </span>
                  <span className="hidden sm:grid w-9 h-9 shrink-0 rounded-full place-items-center bg-[#141414] text-white transition-transform group-hover:translate-x-[3px]"><Icon d={I.arrow} size={15} /></span>
                </button>
              ))}
              <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" multiple hidden onChange={onPicked} />
              <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" hidden onChange={onPicked} />
            </div>
          )}
          <ol className="hidden sm:flex flex-wrap gap-x-6 gap-y-2 m-0 p-0 list-none">
            {['Photo ou fichier de ton cours', 'Mis en page, contenu inchangé', 'QCM et fiches mémo tirés de ton cours'].map((t, i) => (
              <li key={t} className="flex items-center gap-2 text-[13px] font-medium text-[#45454d]">
                <span className="w-[22px] h-[22px] rounded-full bg-white text-[11px] font-extrabold grid place-items-center" style={{ color: MC_HEX, boxShadow: `inset 0 0 0 1px rgba(${MC_RGB},.2)` }}>{i + 1}</span>{t}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Bibliothèque : filtre par source en rail (comme les matières), puis les cours en mini-bristols */}
      {list === null ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px]">{[0, 1, 2].map((i) => <div key={i} className="h-[190px] rounded-[14px] animate-pulse" style={{ background: 'hsl(0 0% 95%)' }} />)}</div>
      ) : all.length === 0 ? (
        <div className="rounded-[28px] px-6 py-10 text-center" style={{ background: 'hsl(0 0% 96%)', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.04)' }}>
          <div className="w-12 h-12 mx-auto rounded-[14px] grid place-items-center mb-3 text-white" style={{ background: MC_HEX }}><Icon d={I.book} size={22} /></div>
          <p className="m-0 font-jakarta font-extrabold text-lg">Aucun cours pour l&rsquo;instant</p>
          <p className="m-0 text-sm text-[#6b6b73] mt-1">Ton premier cours importé apparaîtra ici.</p>
        </div>
      ) : (
        <section aria-labelledby="mc-biblio" className="flex flex-col gap-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="mc-biblio" className="m-0 font-jakarta text-[22px] sm:text-[26px] font-extrabold tracking-[-0.03em]">Tes cours</h2>
          </div>
          {shown.length === 0 ? (
            <p className="m-0 rounded-[22px] px-6 py-10 text-center text-sm text-[#45454d]" style={{ background: 'hsl(0 0% 96%)' }}>Aucun cours ne correspond &agrave; ta recherche.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px]">
              {shown.map((c) => <CoursCard key={c.id} c={c} busy={opening === c.id} onOpen={(mode) => open(c, mode)} />)}
            </div>
          )}
        </section>
      )}

      <p className="m-0 text-xs text-[#8a8a93]">Mise en forme automatique : le contenu de tes cours n&rsquo;est jamais modifi&eacute;. En cas de doute, ton document d&rsquo;origine fait foi.</p>
    </div>
  );
}

/* ---------- Carte d'un cours : une mini-fiche bristol, comme sur « Fiches et cours » ---------- */
function CoursCard({ c, busy, onOpen }) {
  const sj = subjectById(c.subject);
  const rgb = sj ? sj.rgb : MC_RGB;
  const meta = (sj ? sj.name : 'Matière non précisée').toUpperCase();
  return (
    <article role="button" tabIndex={0} aria-busy={busy} onClick={() => !busy && onOpen(null)}
      onKeyDown={(e) => { if (!busy && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(null); } }}
      className={`group relative rounded-[14px] overflow-hidden flex flex-col cursor-pointer transition-[transform,box-shadow,opacity] duration-200 hover:-translate-y-1 hover:-rotate-[0.6deg] hover:shadow-[0_1px_0_#fff_inset,0_28px_44px_-24px_rgba(66,50,10,.5),0_2px_6px_rgba(66,50,10,.08)] ${busy ? 'opacity-60 cursor-wait' : ''}`}
      style={{ background: '#fffdf6', boxShadow: '0 1px 0 #fff inset, 0 18px 34px -24px rgba(66,50,10,.45), 0 2px 6px rgba(66,50,10,.06)' }}>
      <div className="h-[30px] pl-[38px] pr-3 flex items-center justify-between gap-2 text-white text-[10px] font-extrabold tracking-[.1em]" style={{ background: `rgb(${rgb})` }}>
        <span className="truncate inline-flex items-center gap-1.5">{sj && <SubjectLogo id={sj.id} size={12} />}{meta}</span>
        <span className="shrink-0 inline-flex items-center h-[18px] px-[7px] rounded-full bg-white/95 text-[10px] font-extrabold tracking-normal" style={{ color: `rgb(${rgb})` }}>{c.raw ? 'Tel quel' : 'Mon cours'}</span>
      </div>
      <span aria-hidden="true" className="absolute left-[26px] top-[30px] bottom-0 w-[1.5px]" style={{ background: '#f2b8b8' }} />
      <div className="flex-1 pt-2.5 pr-[18px] pl-[38px] flex flex-col" style={{ backgroundImage: 'repeating-linear-gradient(transparent 0, transparent 23px, #ebe6d6 23px, #ebe6d6 24px)', backgroundPosition: '0 9px' }}>
        <h3 className="m-0 font-jakarta text-base font-extrabold tracking-[-0.01em] leading-6 text-[#0f1020] line-clamp-2 min-h-[48px]">{c.title}</h3>
        <p className="m-0 text-[13px] leading-6 text-[#5f5d52]">{busy ? 'Ouverture…' : `Importé le ${fmtDate(c.createdAt)}`}</p>
      </div>
      <div className="pt-2.5 pb-3 pr-3.5 pl-[38px] flex items-center gap-2" style={{ background: '#fffdf6', borderTop: '1px dashed #ebe6d6' }}>
        {[['qcm', 'QCM'], ['fiches', 'Fiches mémo']].map(([mode, label]) => (
          <button key={mode} type="button" disabled={busy} onClick={(e) => { e.stopPropagation(); onOpen(mode); }}
            className="h-8 px-3 rounded-full inline-flex items-center text-[12.5px] font-bold hover:brightness-95 disabled:opacity-60"
            style={{ background: tint(rgb, 0.10), boxShadow: `inset 0 0 0 1px rgba(${rgb},.16)` }}>{label}</button>
        ))}
        <span className="flex-1" />
        <span className="h-8 px-3 rounded-full bg-[#141414] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 group-hover:bg-black/80 transition-colors">
          Lire
          <svg className="transition-transform group-hover:translate-x-[3px]" width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
        </span>
      </div>
    </article>
  );
}

/* ---------- Import ---------- */
function ImportPanel({ api, initialFiles, onCancel, onDone }) {
  const [items, setItems] = useState([]); // { file, url? }
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(null);     // matière retenue
  const [proposed, setProposed] = useState(null);   // matière devinée
  const [detecting, setDetecting] = useState(false);
  const touched = useRef(false);                    // l'étudiant a choisi lui-même : on ne remplace plus son choix
  const [step, setStep] = useState(null); // null | 'prepare' | 'upload' | 'format'
  const [error, setError] = useState(null);
  const [drag, setDrag] = useState(false);
  const photoRef = useRef(null); const cameraRef = useRef(null); const fileRef = useRef(null);

  useEffect(() => () => { items.forEach((it) => it.url && URL.revokeObjectURL(it.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isDoc = items.length === 1 && FILE_TYPES.includes(items[0].file.type);
  // Fichier trop long : repéré dès le choix du fichier (quelques secondes au plus).
  const [measure, setMeasure] = useState(null); // { pages, chars } | 'busy' | null
  const docKey = isDoc ? `${items[0].file.name}:${items[0].file.size}` : '';
  useEffect(() => {
    if (!docKey) { setMeasure(null); return; }
    let live = true;
    setMeasure('busy');
    measureDoc(items[0].file).then((m) => { if (live) setMeasure(m); });
    return () => { live = false; };
  }, [docKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const tooLong = measure && measure !== 'busy' ? tooLongMessage(measure) : null;
  const total = useMemo(() => items.reduce((a, it) => a + it.file.size, 0), [items]);

  const add = async (fileList) => {
    setError(null);
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const docs = incoming.filter((f) => FILE_TYPES.includes(f.type) || /\.(pdf|txt|md)$/i.test(f.name));
    const images = incoming.filter((f) => f.type.startsWith('image/'));
    if (!docs.length && !images.length) { setError('Format non pris en charge. Utilise des photos (JPG, PNG), un PDF ou un fichier texte.'); return; }
    if (docs.length) {
      // Un fichier = un cours : il remplace la sélection en cours.
      const f = docs[0];
      const type = f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : /\.md$/i.test(f.name) ? 'text/markdown' : 'text/plain');
      const file = f.type ? f : new File([f], f.name, { type });
      items.forEach((it) => it.url && URL.revokeObjectURL(it.url));
      setItems([{ file }]);
      if (docs.length > 1 || images.length) setError('Un seul fichier par cours : seul le premier a été gardé.');
      return;
    }
    setStep('prepare');
    const shrunk = await Promise.all(images.map(shrinkImage));
    setStep(null);
    setItems((prev) => {
      const base = prev.filter((it) => it.file.type.startsWith('image/'));
      const next = [...base, ...shrunk.map((file) => ({ file, url: URL.createObjectURL(file) }))];
      if (next.length > MAX_FILES) setError(`${MAX_FILES} photos au maximum par cours : les suivantes ont été ignorées.`);
      return next.slice(0, MAX_FILES);
    });
  };
  // Fichiers déjà choisis depuis la liste (zones « En photo » / « En fichier » ou glisser-déposer).
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !initialFiles?.length) return;
    seeded.current = true;
    add(initialFiles);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Dès qu'un cours est choisi, on devine sa matière et on la propose (l'étudiant peut en choisir une autre).
  const sampleKey = items.slice(0, 2).map((it) => `${it.file.name}:${it.file.size}`).join('|');
  useEffect(() => {
    if (!items.length) { setProposed(null); if (!touched.current) setSubject(null); return; }
    let live = true;
    (async () => {
      setDetecting(true);
      try {
        const sample = await sampleForSubject(items.map((it) => it.file));
        if (!sample || !live) return;
        const { subject: found } = await api('/api/mes-cours/detect', { method: 'POST', body: JSON.stringify({ ...sample, hint: isDoc ? items[0].file.name.replace(/\.[a-z0-9]+$/i, '') : '' }) });
        if (!live) return;
        setProposed(found || null);
        if (!touched.current) setSubject(found || null);
      } catch { /* la détection n'est qu'une aide */ }
      finally { if (live) setDetecting(false); }
    })();
    return () => { live = false; };
  }, [sampleKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (id) => { touched.current = true; setSubject((cur) => (cur === id ? null : id)); };

  const remove = (i) => setItems((prev) => { const it = prev[i]; if (it?.url) URL.revokeObjectURL(it.url); return prev.filter((_, j) => j !== i); });
  const move = (i, d) => setItems((prev) => { const j = i + d; if (j < 0 || j >= prev.length) return prev; const n = [...prev]; [n[i], n[j]] = [n[j], n[i]]; return n; });

  // raw : dépôt tel quel, sans mise en forme (immédiat, et sans limite de longueur).
  const submit = async (raw = false) => {
    if (!items.length || step) return;
    if (total > MAX_TOTAL) { setError('Import trop volumineux (18 Mo au maximum). Découpe ton cours en plusieurs parties.'); return; }
    if (tooLong && !raw) return;
    setError(null);
    try {
      setStep('upload');
      const isPdf = isDoc && items[0].file.type === 'application/pdf';
      const pages = isPdf && !raw ? await pdfPagesToImages(items[0].file) : [];
      const pagesText = isPdf && raw ? await pdfPagesText(items[0].file) : null;
      const columns = isPdf && !raw ? await pdfColumnPages(items[0].file) : [];
      const prep = await api('/api/mes-cours/upload', { method: 'POST', body: JSON.stringify({ raw, files: items.map((it) => ({ type: it.file.type, size: it.file.size })), pages: pages.map((b) => ({ size: b.size })), measure: measure && measure !== 'busy' ? measure : null }) });
      for (let i = 0; i < items.length; i++) {
        const { error: upErr } = await supabase.storage.from(prep.bucket).uploadToSignedUrl(prep.uploads[i].path, prep.uploads[i].token, items[i].file, { contentType: items[i].file.type });
        if (upErr) throw new Error('L’envoi du fichier a échoué. Vérifie ta connexion et réessaie.');
      }
      for (let i = 0; i < pages.length; i++) {
        // Une page qui ne part pas n'empêche pas l'import : seuls ses schémas manqueront.
        await supabase.storage.from(prep.bucket).uploadToSignedUrl(prep.pageUploads[i].path, prep.pageUploads[i].token, pages[i], { contentType: 'image/jpeg' }).catch(() => {});
      }
      setStep(raw ? 'save' : 'format');
      const done = await api('/api/mes-cours', { method: 'POST', body: JSON.stringify({ lot: prep.lot, title: title.trim(), subject, sourceName: isDoc ? items[0].file.name : '', raw, pagesText, columns }) });
      onDone(done.cours);
    } catch (e) { setError(e.message); setStep(null); }
  };

  const busy = step === 'upload' || step === 'format' || step === 'save';
  if (busy) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl border border-gray-100 shadow-sm px-6 py-14 text-center">
        <div className="w-14 h-14 mx-auto mb-5 rounded-full border-4 border-indigo-100 border-t-indigo-600 animate-spin" />
        <h2 className="text-lg font-black text-gray-900 mb-1.5">{step === 'upload' ? 'Envoi de ton cours…' : step === 'save' ? 'Enregistrement de ton cours…' : 'Mise en forme en cours…'}</h2>
        <p className="text-sm text-gray-500 max-w-sm mx-auto">{step === 'upload' || step === 'save' ? 'Quelques secondes.' : 'Ton cours est retranscrit mot pour mot, puis structuré. Cela peut prendre une à deux minutes pour un long cours : garde cette page ouverte.'}</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <button onClick={onCancel} className="inline-flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-indigo-600 mb-5"><Icon d={I.back} size={16} /> Mes cours</button>
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8">
        <h1 className="font-jakarta text-2xl font-black text-gray-900 tracking-tight">Importer un cours</h1>
        <p className="text-sm text-gray-500 mt-1.5 mb-6">Ton cours est remis au propre (titres, listes, tableaux, sch&eacute;mas repris tels quels) <strong className="text-gray-800">sans que son contenu soit modifi&eacute;</strong>.</p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
          className={`grid sm:grid-cols-2 gap-3 rounded-2xl transition-colors ${drag ? 'bg-indigo-50 outline outline-2 outline-dashed outline-indigo-400 outline-offset-4' : ''}`}
        >
          <div className="rounded-2xl border border-gray-200 bg-slate-50 p-4">
            <span className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 grid place-items-center mb-3"><Icon d={I.camera} /></span>
            <p className="text-[15px] font-bold text-gray-900">En photo</p>
            <p className="text-xs text-gray-500 mt-0.5 mb-3">Notes manuscrites, polycopi&eacute;, tableau. Jusqu&rsquo;&agrave; {MAX_FILES} pages.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => cameraRef.current?.click()} className="sm:hidden px-3.5 py-2 rounded-full bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700">Prendre une photo</button>
              <button type="button" onClick={() => photoRef.current?.click()} className="px-3.5 py-2 rounded-full bg-white border border-gray-300 text-gray-800 text-xs font-bold hover:border-indigo-400">Choisir des photos</button>
            </div>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-slate-50 p-4">
            <span className="w-10 h-10 rounded-xl bg-violet-100 text-violet-600 grid place-items-center mb-3"><Icon d={I.file} /></span>
            <p className="text-[15px] font-bold text-gray-900">En fichier</p>
            <p className="text-xs text-gray-500 mt-0.5 mb-3">PDF ou fichier texte, 18&nbsp;Mo au maximum. Tu peux aussi le glisser ici.</p>
            <button type="button" onClick={() => fileRef.current?.click()} className="px-3.5 py-2 rounded-full bg-white border border-gray-300 text-gray-800 text-xs font-bold hover:border-indigo-400">Choisir un fichier</button>
          </div>
        </div>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />

        {step === 'prepare' && <p className="text-xs text-gray-500 mt-4">Pr&eacute;paration des photos…</p>}

        {items.length > 0 && (
          <div className="mt-6">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2.5">{isDoc ? 'Fichier' : `${items.length} page${items.length > 1 ? 's' : ''}, dans l’ordre de lecture`}</p>
            {isDoc ? (
              <div className="flex items-center gap-3 rounded-xl border border-gray-200 px-3.5 py-3">
                <span className="text-violet-600"><Icon d={I.file} /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900 truncate">{items[0].file.name}</span><span className="block text-xs text-gray-500">{fmtSize(items[0].file.size)}{measure === 'busy' ? ' · vérification de la longueur…' : measure?.pages ? ` · ${measure.pages} page${measure.pages > 1 ? 's' : ''}` : ''}</span></span>
                <button type="button" onClick={() => remove(0)} aria-label="Retirer le fichier" className="text-gray-400 hover:text-red-600 p-1"><Icon d={I.x} size={16} /></button>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {items.map((it, i) => (
                  <div key={it.url} className="relative rounded-xl overflow-hidden border border-gray-200 bg-slate-100 aspect-[3/4]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.url} alt={`Page ${i + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-black/65 text-white text-[10px] font-bold px-1.5 py-0.5">{i + 1}</span>
                    <button type="button" onClick={() => remove(i)} aria-label={`Retirer la page ${i + 1}`} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/65 text-white grid place-items-center hover:bg-red-600"><Icon d={I.x} size={12} /></button>
                    {items.length > 1 && (
                      <div className="absolute bottom-1 inset-x-1 flex justify-between">
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Avancer la page" className="w-6 h-6 rounded-full bg-black/65 text-white text-xs font-bold disabled:opacity-0">‹</button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Reculer la page" className="w-6 h-6 rounded-full bg-black/65 text-white text-xs font-bold disabled:opacity-0">›</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <fieldset className="mt-6 border-0 p-0 m-0">
              <legend className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2.5">
                Mati&egrave;re
                <span className="font-medium normal-case tracking-normal">
                  {detecting ? '· détection…' : proposed ? `· proposée : ${subjectById(proposed)?.name}` : '· choisis-la dans la liste'}
                </span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_LIST.map((sj) => {
                  const on = subject === sj.id;
                  return (
                    <button key={sj.id} type="button" onClick={() => choose(sj.id)} aria-pressed={on}
                      className={`h-10 pl-1.5 pr-3.5 rounded-full inline-flex items-center gap-2 text-[13px] font-bold transition-all ${on ? '' : 'hover:brightness-95'}`}
                      style={on
                        ? { background: `rgb(${sj.rgb})`, color: '#fff', boxShadow: `0 10px 22px -14px rgba(${sj.rgb},.9)` }
                        : { background: `rgba(${sj.rgb},.08)`, color: '#1f1f27', boxShadow: `inset 0 0 0 1px rgba(${sj.rgb},.18)` }}>
                      <span className="w-7 h-7 rounded-full grid place-items-center" style={on ? { background: 'rgba(255,255,255,.2)' } : { background: `rgb(${sj.rgb})`, color: '#fff' }}>
                        <SubjectLogo id={sj.id} size={14} />
                      </span>
                      {sj.name}
                      {proposed === sj.id && <span className={`text-[10px] font-extrabold uppercase tracking-wide ${on ? 'opacity-80' : ''}`} style={on ? undefined : { color: `rgb(${sj.rgb})` }}>{on ? '✓' : 'proposée'}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="block mt-5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Titre du cours <span className="font-medium normal-case tracking-normal">(facultatif, sinon repris du document)</span></span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Ex. Le cycle de Krebs" className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
            </label>
          </div>
        )}

        {tooLong && <p className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">{tooLong} Tu peux aussi le <strong>d&eacute;poser tel quel</strong>, sans mise en forme : pas de limite de longueur.</p>}
        {error && <p className="mt-4 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <button onClick={() => submit(false)} disabled={!items.length || step === 'prepare' || measure === 'busy' || !!tooLong} className="inline-flex items-center px-6 py-3 bg-indigo-600 text-white text-sm font-bold rounded-full hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">Mettre en forme mon cours</button>
          <button onClick={() => submit(true)} disabled={!items.length || step === 'prepare'} title="Ton document est gardé tel quel, sans mise en forme. Fiches mémo et QCM restent disponibles." className="inline-flex items-center px-5 py-3 bg-white text-gray-900 text-sm font-bold rounded-full border border-gray-300 hover:border-indigo-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">D&eacute;poser tel quel</button>
          <button onClick={onCancel} className="text-sm font-semibold text-gray-500 hover:text-gray-800">Annuler</button>
        </div>
        <p className="text-xs text-gray-500 mt-4"><strong className="text-gray-700">D&eacute;poser tel quel</strong> garde ton document sans mise en forme, en quelques secondes : tu le lis comme il est, et les fiches m&eacute;mo et QCM restent disponibles.</p>
        <p className="text-xs text-gray-400 mt-1.5">Pour une bonne lecture : photo nette, bien &agrave; plat, sans ombre, une page par photo.</p>
      </div>
    </div>
  );
}

/* ---------- Lecture ---------- */
/* Sommaire : un titre tout en capitales passe en minuscules, numérotation (I., II., A.) conservée. */
/* PDF d'origine rendu page par page dans la page (un PDF dans un cadre ne s'affiche pas partout, sur iPhone notamment). */
function RawPdf({ url, title }) {
  const box = useRef(null);
  const [state, setState] = useState({ done: 0, total: 0, error: false });
  useEffect(() => {
    let live = true; let doc = null;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        doc = await pdfjs.getDocument({ url }).promise;
        if (!live) return;
        setState({ done: 0, total: doc.numPages, error: false });
        const width = Math.min(1600, (box.current?.clientWidth || 800) * Math.min(2, window.devicePixelRatio || 1));
        for (let n = 1; n <= doc.numPages && live; n++) {
          const page = await doc.getPage(n);
          const vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
          const c = document.createElement('canvas');
          c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          c.className = 'block w-full h-auto rounded-[14px] bg-white';
          c.style.boxShadow = '0 0 0 1px rgba(0,0,0,.08)';
          c.setAttribute('aria-label', `Page ${n}`); c.setAttribute('role', 'img');
          await page.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp, intent: 'print' }).promise;
          if (!live) return;
          box.current?.appendChild(c);
          setState((st) => ({ ...st, done: n }));
        }
      } catch (e) { console.warn('[mes-cours] affichage du PDF', e); if (live) setState((st) => ({ ...st, error: true })); }
    })();
    return () => { live = false; doc?.destroy?.(); if (box.current) box.current.innerHTML = ''; }; // eslint-disable-line react-hooks/exhaustive-deps
  }, [url]);
  return (
    <div className="flex flex-col gap-3">
      <div ref={box} className="flex flex-col gap-3" aria-label={title} />
      {state.error ? <p className="m-0 text-sm text-[#6b6b73]">Ton PDF n&rsquo;a pas pu &ecirc;tre affich&eacute; ici.</p>
        : state.done < state.total || !state.total ? <p className="m-0 text-[13px] text-[#8a8a93]">{state.total ? `Chargement des pages… ${state.done}/${state.total}` : 'Chargement du PDF…'}</p> : null}
      <a href={url} target="_blank" rel="noopener noreferrer" className="self-start text-[13px] font-bold text-indigo-600 hover:text-indigo-800">Ouvrir le PDF d&rsquo;origine</a>
    </div>
  );
}

/* Cours déposé tel quel : le document d'origine, sans mise en forme. */
function RawDocument({ cours }) {
  const src = cours.sources || [];
  if (!src.length || src.some((x) => !x.url)) return <p className="m-0 text-sm text-[#6b6b73]">Ton document n&rsquo;a pas pu &ecirc;tre charg&eacute;. Rouvre le cours dans un instant.</p>;
  if (src[0].type === 'application/pdf') return <RawPdf url={src[0].url} title={cours.title} />;
  if (src[0].type.startsWith('text/')) {
    return <div className="mes-cours-content whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(cours.html || '', { ALLOWED_TAGS: ['h2', 'p', 'br'] }).replace(/<h2>[^<]*<\/h2>/g, '') }} />;
  }
  return (
    <div className="flex flex-col gap-4">
      {src.map((x, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={x.url} alt={`Page ${i + 1} du cours`} loading="lazy" className="block w-full h-auto rounded-[16px]" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,.07)' }} />
      ))}
    </div>
  );
}

function tocLabel(text) {
  if (!/[a-zà-ÿ]/i.test(text) || text !== text.toUpperCase()) return text;
  const m = text.match(/^((?:[IVXLC]+|[A-Z]|\d+)[.)]\s*)?(.*)$/s);
  const rest = (m[2] || '').toLowerCase();
  return (m[1] || '') + rest.charAt(0).toUpperCase() + rest.slice(1);
}

function Reader({ cours, api, free = false, initialMode = null, resumeMode = null, onModeChange, onBack, onPatched, onDeleted }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(cours.title);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [hl, setHl] = useState(true); // surlignage des idées importantes
  const [cards, setCards] = useState(initialMode === 'fiches' || resumeMode === 'fiches'); // vue fiches mémo
  const [qcm, setQcm] = useState(initialMode === 'qcm' || resumeMode === 'qcm'); // vue entraînement QCM
  useEffect(() => { onModeChange?.(qcm ? 'qcm' : cards ? 'fiches' : null); }, [qcm, cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const [active, setActive] = useState(0); // section visible (sommaire)
  const contentRef = useRef(null);
  const [error, setError] = useState(null);
  const html = useMemo(() => DOMPurify.sanitize(cours.html || '', { ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'u', 'mark', 'sub', 'sup', 'br', 'hr', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'code', 'pre'], ALLOWED_ATTR: ['colspan', 'rowspan'] })
    // Schémas : la balise [[FIG:n]] laissée par le serveur devient l'image recadrée (lien signé fourni par notre API).
    .replace(/(?:<p>\s*)?\[\[FIG:(\d+)(?::([lrc]):(\d+))?\]\](?:\s*<\/p>)?/g, (_, n, side, width) => {
      const src = cours.figures?.[n];
      // Disposition d'origine : image à gauche ou à droite du texte, à sa largeur relative ; centrée sinon.
      const w = Math.min(100, Math.max(18, parseInt(width) || 0));
      const cls = side === 'l' ? 'fig-l' : side === 'r' ? 'fig-r' : 'fig-c';
      return src && /^https:\/\//.test(src)
        ? `<figure class="${cls}"${width ? ` style="--fw:${w}%"` : ''}><img src="${src.replace(/"/g, '&quot;')}" alt="Schéma ${n} du cours" loading="lazy" /></figure>`
        : '<p>[Schéma indisponible]</p>';
    })
    // Colonnes du document d'origine (texte à gauche et à droite de la page) : gardées côte à côte.
    .replace(/(?:<p>\s*)?\[\[COLS\]\](?:\s*<\/p>)?([\s\S]*?)(?:<p>\s*)?\[\[\/COLS\]\](?:\s*<\/p>)?/g, (_, inner) => {
      const cols = inner.split(/(?:<p>\s*)?\[\[COL\]\](?:\s*<\/p>)?/);
      return `<div class="mc-cols" style="--n:${cols.length}">${cols.map((c) => `<div class="mc-col">${c}</div>`).join('')}</div>`;
    })
    .replace(/\[\[\/?COLS?\]\]/g, ''), [cours.html, cours.figures]);
  // Sommaire : les titres de niveau 1-2 reçoivent une ancre.
  const { body, toc, gaps, fills } = useMemo(() => {
    const entries = [];
    const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const decode = (t) => t.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    // Titres tout en capitales (fréquents dans les polys) : remis en minuscules, plus lisibles.
    const calm = (h) => h.replace(/<(h[1-3])>([^<]+)<\/\1>/g, (m, tag, inner) => { const t = decode(inner); const c = tocLabel(t); return c === t ? m : `<${tag}>${esc(c)}</${tag}>`; });
    const out = calm(html).replace(/<(h[12])>([\s\S]*?)<\/\1>/g, (_, tag, inner) => {
      const text = decode(inner);
      const id = `mc-sec-${entries.length}`;
      if (!text) return `<${tag}>${inner}</${tag}>`;
      entries.push({ id, text, level: tag === 'h1' ? 1 : 2 });
      return `<${tag} id="${id}">${inner}</${tag}>`;
    });
    // Passages que la lecture n'a pas pu déchiffrer : repérés dans le texte pour que l'étudiant les retrouve.
    let gaps = 0;
    const marked = out.replace(/\[illisible\]/gi, () => `<span class="mc-gap" id="mc-gap-${gaps++}" role="button" tabindex="0" title="Compléter ce passage à la main">illisible</span>`);
    // Texte ajouté à la main par l'étudiant : discret mais repérable, et cliquable pour le corriger.
    let fills = 0;
    const filled = marked.replace(/\[\[MAIN\]\]([\s\S]*?)\[\[\/MAIN\]\]/gi, (_, t) => `<span class="mc-filled" id="mc-fill-${fills++}" role="button" tabindex="0" title="Texte ajouté par toi : clique pour le corriger">${t}</span>`);
    return { body: filled, toc: entries, gaps, fills };
  }, [html]);
  // Objet stable : React 19 réécrit le HTML dès que l'objet change, ce qui recréerait
  // tout le cours (titres, images) à chaque défilement.
  const bodyHtml = useMemo(() => ({ __html: body }), [body]);
  // Section en cours et progression de lecture : suivies au défilement du conteneur qui défile
  // (le <main> du tableau de bord, ou la fenêtre ailleurs).
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const root = contentRef.current;
    if (!root || qcm || cards) return;
    const scroller = [...document.querySelectorAll('main')].find((x) => x.style.overflowY === 'auto') || window;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const top = scroller === window ? 0 : scroller.getBoundingClientRect().top;
      const vh = scroller === window ? window.innerHeight : scroller.clientHeight;
      const line = top + Math.min(160, vh * 0.25);
      let cur = 0;
      toc.forEach((t, i) => { const el = root.querySelector(`#${t.id}`); if (el && el.getBoundingClientRect().top <= line) cur = i; });
      setActive(cur);
      const r = root.getBoundingClientRect();
      const span = Math.max(1, r.height - vh * 0.6);
      setProgress(Math.max(0, Math.min(1, (top + vh * 0.4 - r.top) / span)));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { scroller.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [toc, qcm, cards, body]);
  const [tocOpen, setTocOpen] = useState(false); // sommaire en feuille (mobile)
  // Les schémas chargés en différé repoussent la cible pendant le défilement :
  // on les force à charger, puis on recale une fois la mise en page stable.
  const goTo = (i) => {
    setActive(i); setTocOpen(false);
    // Le contenu peut être re-rendu entre-temps : on relit l'élément à chaque fois.
    const id = toc[i].id;
    const el = document.getElementById(id);
    if (!el) return;
    const scroller = [...document.querySelectorAll('main')].find((x) => x.style.overflowY === 'auto');
    const delta = () => {
      const h = document.getElementById(id);
      if (!h) return 0;
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      return h.getBoundingClientRect().top - top - (parseFloat(getComputedStyle(h).scrollMarginTop) || 0);
    };
    // Position absolue (et non relative) : deux appels successifs visent le même point au lieu de s'additionner.
    const go = (behavior) => { const d = delta(); if (Math.abs(d) < 2) return; const y = scroller ? scroller.scrollTop : window.scrollY; (scroller || window).scrollTo({ top: Math.max(0, y + d), behavior }); };
    const imgs = [...(contentRef.current?.querySelectorAll('img[loading="lazy"]') || [])].filter((im) => im.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    imgs.forEach((im) => { im.loading = 'eager'; });
    requestAnimationFrame(() => go('smooth'));
    // Recalage une fois le défilement arrêté et les schémas chargés (sinon la cible a bougé).
    const loaded = Promise.all(imgs.filter((im) => !im.complete).map((im) => new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); setTimeout(r, 2500); })));
    const idle = () => new Promise((r) => { let last = -1, n = 0; const tick = () => { const y = scroller ? scroller.scrollTop : window.scrollY; n = y === last ? n + 1 : 0; last = y; if (n >= 3) r(); else setTimeout(tick, 80); }; setTimeout(tick, 120); });
    loaded.then(idle).then(() => go('auto'));
  };
  // Taille du texte : trois crans, mémorisés sur l'appareil.
  const FS = [15, 16.5, 18.5];
  const [fs, setFs] = useState(1);
  useEffect(() => { try { const v = Number(localStorage.getItem('mc-fs')); if ([0, 1, 2].includes(v)) setFs(v); } catch {} }, []);
  const changeFs = (d) => setFs((v) => { const n = Math.max(0, Math.min(2, v + d)); try { localStorage.setItem('mc-fs', String(n)); } catch {} return n; });
  // Venu de la liste directement en QCM / fiches : le retour ramène à la liste.
  const leave = (close) => () => { if (initialMode) onBack(); else { close(false); scrollPageTop(); } };
  const startQcm = () => { setQcm(true); scrollPageTop(); };
  const startCards = () => { setCards(true); scrollPageTop(); };
  const hasGap = !cours.raw && gaps > 0;
  const [gapAt, setGapAt] = useState(-1);
  const [gapTick, setGapTick] = useState(0);
  const [gapEdit, setGapEdit] = useState(null); // { index, before, after, text, saving, error }
  const onContentClick = (e) => {
    const el = e.target.closest?.('.mc-gap, .mc-filled');
    if (!el || !contentRef.current?.contains(el)) return;
    const kind = el.classList.contains('mc-filled') ? 'fill' : 'gap';
    const index = Number(el.id.replace(/^mc-(gap|fill)-/, ''));
    // Contexte : le texte du paragraphe ou de la puce autour de la marque.
    const block = el.closest('li, p, td, th, blockquote, h1, h2, h3, h4') || el.parentElement;
    let before = ''; let after = ''; let seen = false;
    const walk = (n) => {
      if (n === el) { seen = true; return; }
      if (n.nodeType === 3) { if (seen) after += n.nodeValue; else before += n.nodeValue; return; }
      n.childNodes.forEach(walk);
    };
    walk(block);
    let prev = block.previousElementSibling?.textContent?.trim() || '';
    if (!before.trim() && prev) before = `${prev}\n`;
    const current = kind === 'fill' ? el.textContent : '';
    setGapEdit({ kind, index, before: before.trimStart().slice(-220), after: after.trimEnd().slice(0, 160), text: current, original: current, saving: false, error: null });
  };
  const saveGap = async (text) => {
    if (!gapEdit) return;
    setGapEdit((g) => ({ ...g, saving: true, error: null }));
    try {
      const r = await api(`/api/mes-cours/${cours.id}`, { method: 'PATCH', body: JSON.stringify(gapEdit.kind === 'fill' ? { editFill: { index: gapEdit.index, total: fills, text } } : { fillGap: { index: gapEdit.index, total: gaps, text } }) });
      if (r?.html !== undefined) onPatched({ html: r.html });
      setGapEdit(null); setGapAt(-1);
    } catch (e) { setGapEdit((g) => ({ ...g, saving: false, error: e.message || 'Enregistrement impossible.' })); }
  };
  useEffect(() => {
    if (!gapEdit) return;
    const esc = (e) => { if (e.key === 'Escape' && !gapEdit.saving) setGapEdit(null); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  }, [gapEdit]);
  const nextGap = () => { setGapAt((g) => (g + 1) % gaps); setGapTick((t) => t + 1); };
  useEffect(() => {
    if (gapAt < 0) return;
    const el = contentRef.current?.querySelector(`#mc-gap-${gapAt}`);
    if (!el) return;
    // Saut direct, puis recalage : les schémas chargés en chemin décalent la page.
    el.scrollIntoView({ block: 'center' });
    const t = setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 450);
    el.classList.remove('mc-gap-flash'); void el.offsetWidth; el.classList.add('mc-gap-flash');
    return () => clearTimeout(t);
  }, [gapAt, gapTick]);


  const rename = async () => {
    const t = draft.trim();
    if (!t || t === cours.title) { setEditing(false); setDraft(cours.title); return; }
    setBusy(true); setError(null);
    try { await api(`/api/mes-cours/${cours.id}`, { method: 'PATCH', body: JSON.stringify({ title: t }) }); onPatched({ title: t }); setEditing(false); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const [pdfState, setPdfState] = useState(null); // null | 'busy' | 'error'
  const download = async () => {
    if (pdfState === 'busy') return;
    setPdfState('busy');
    try {
      const { downloadMesCoursPdf } = await import('@/utils/mesCoursPdf');
      const s = subjectById(cours.subject);
      await downloadMesCoursPdf({
        title: cours.title,
        meta: `Importé le ${fmtDate(cours.createdAt)}`,
        subjectName: s?.name || '',
        rgb: s?.rgb || MC_RGB,
        html: body,
        highlight: hl,
      });
      setPdfState(null);
    } catch (e) { console.error('[mes cours pdf]', e); setPdfState('error'); }
  };
  const [subjOpen, setSubjOpen] = useState(false);
  const subjRef = useRef(null);
  useEffect(() => {
    if (!subjOpen) return;
    const close = (e) => { if (subjRef.current && !subjRef.current.contains(e.target)) setSubjOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setSubjOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [subjOpen]);
  const setSubject = async (id) => {
    setSubjOpen(false);
    if (id === (cours.subject || null)) return;
    setError(null);
    try { await api(`/api/mes-cours/${cours.id}`, { method: 'PATCH', body: JSON.stringify({ subject: id }) }); onPatched({ subject: id }); }
    catch (e) { setError(e.message); }
  };
  const del = async () => {
    setBusy(true); setError(null);
    try { await api(`/api/mes-cours/${cours.id}`, { method: 'DELETE' }); onDeleted(); }
    catch (e) { setError(e.message); setBusy(false); }
  };

  // Cours déposé tel quel sans texte (photos, scan) : son texte est lu une fois, au premier passage en QCM ou fiches.
  const needText = (qcm || cards) && cours.raw && !cours.textReady;
  const [textErr, setTextErr] = useState(null);
  useEffect(() => {
    if (!needText) return;
    let live = true; setTextErr(null);
    api(`/api/mes-cours/${cours.id}/texte`, { method: 'POST' })
      .then((r) => { if (live) onPatched({ html: r.html, textReady: true }); })
      .catch((e) => { if (live) setTextErr(e.message); });
    return () => { live = false; };
  }, [needText]); // eslint-disable-line react-hooks/exhaustive-deps
  if (needText) {
    return (
      <div className="max-w-[640px] mx-auto rounded-[28px] bg-white px-6 py-12 text-center flex flex-col items-center gap-3" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.07)' }}>
        {textErr ? (
          <>
            <p className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em]">Lecture impossible</p>
            <p className="m-0 text-[14px] text-[#45454d] max-w-sm">{textErr}</p>
            <button onClick={() => { setQcm(false); setCards(false); if (initialMode) onBack(); }} className="mt-2 h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-black/80">Retour au cours</button>
          </>
        ) : (
          <>
            <svg width="28" height="28" className="animate-spin text-indigo-600" fill="none" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
            <p className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em]">Lecture de ton cours…</p>
            <p className="m-0 text-[14px] text-[#45454d] max-w-sm">On lit le texte de ton document une seule fois, pour en tirer tes {qcm ? 'QCM' : 'fiches mémo'}. Cela peut prendre une minute pour un long cours.</p>
          </>
        )}
      </div>
    );
  }
  if (qcm) return <MesCoursQcm cours={cours} api={api} onBack={leave(setQcm)} backLabel={initialMode ? 'Mes cours' : undefined} />;
  if (cards) return <MesCoursFiches cours={cours} api={api} onBack={leave(setCards)} backLabel={initialMode ? 'Mes cours' : undefined} />;

  const hasToc = !cours.raw && toc.length >= 2;
  const sj = subjectById(cours.subject);
  const rgb = sj?.rgb || MC_RGB;
  const ring = (a) => ({ boxShadow: `inset 0 0 0 1px rgba(0,0,0,${a})` });
  const pill = 'h-11 px-4 rounded-full bg-white text-[13px] font-bold inline-flex items-center gap-2 transition-colors hover:bg-[hsl(0_0%_97%)]';
  const pct = Math.round(progress * 100);
  const meta = [SOURCE_LABEL[cours.source] || 'Import', cours.raw ? 'déposé tel quel' : null, cours.pages ? `${cours.pages} page${cours.pages > 1 ? 's' : ''}` : null, `importé le ${fmtDate(cours.createdAt)}`].filter(Boolean).join(' · ');
  // Liste du sommaire, partagée entre la colonne (grand écran) et la feuille (mobile).
  const tocList = toc.map((t, i) => {
    const on = active === i; const done = i < active;
    return (
      <button key={t.id} onClick={() => goTo(i)} aria-current={on ? 'location' : undefined}
        className={`relative block w-full text-left rounded-[12px] pr-3 py-[7px] leading-snug transition-colors ${t.level === 2 && toc.some((x) => x.level === 1) ? 'pl-7 text-[12.5px]' : 'pl-5 text-[13px]'} ${on ? 'font-bold' : `font-medium hover:bg-[hsl(0_0%_96%)] ${done ? 'text-[#8a8a93]' : 'text-[#45454d]'}`}`}
        style={on ? { background: `rgba(${rgb},.09)`, color: `rgb(${rgb})` } : undefined}>
        <span className={`absolute top-[0.95em] w-1.5 h-1.5 rounded-full ${t.level === 2 && toc.some((x) => x.level === 1) ? 'left-[18px]' : 'left-2'}`} style={{ background: on || done ? `rgb(${rgb})` : '#d4d4d8', opacity: done && !on ? 0.45 : 1 }} aria-hidden="true" />
        {tocLabel(t.text)}
      </button>
    );
  });
  const progressBar = (
    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: `rgba(${rgb},.14)` }}>
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: `rgb(${rgb})` }} />
    </div>
  );
  return (
    <div className="max-w-[1100px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]" style={{ '--sj': rgb }}>
      {/* Barre d'actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button onClick={onBack} className={`${pill} pl-3`} style={ring(0.08)}><Icon d={I.back} size={16} /> Mes cours</button>
        <div className="flex flex-wrap items-center gap-2">
          {/* Taille du texte */}
          {!cours.raw && <span className="h-11 rounded-full bg-white inline-flex items-center p-1" style={ring(0.08)} role="group" aria-label="Taille du texte">
            <button onClick={() => changeFs(-1)} disabled={fs === 0} aria-label="Texte plus petit" className="w-9 h-9 rounded-full grid place-items-center text-[13px] font-extrabold hover:bg-[hsl(0_0%_95%)] disabled:opacity-30">A</button>
            <span className="w-px h-5 bg-black/10" aria-hidden="true" />
            <button onClick={() => changeFs(1)} disabled={fs === 2} aria-label="Texte plus grand" className="w-9 h-9 rounded-full grid place-items-center text-[17px] font-extrabold hover:bg-[hsl(0_0%_95%)] disabled:opacity-30">A</button>
          </span>}
          {!cours.raw && /<mark>/.test(html) && (
            <button onClick={() => setHl((v) => !v)} aria-pressed={hl} className={pill} title="Surligner les idées importantes"
              style={hl ? { background: tint('217,119,6', 0.12), color: '#92400e', boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.28)' } : { ...ring(0.08), color: '#45454d' }}>
              <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: hl ? '#f59e0b' : '#d4d4d8' }} aria-hidden="true" /><span className="hidden sm:inline">Surlignage</span>
            </button>
          )}
          {cours.raw ? (cours.sources?.[0]?.url && (
            <a href={cours.sources[0].url} target="_blank" rel="noopener noreferrer" className={pill} style={ring(0.08)} title="Ouvrir ton document d’origine">
              <Icon d={I.download} size={16} /><span className="hidden sm:inline">{cours.sources.length > 1 ? 'Ouvrir la 1re page' : 'Ouvrir l’original'}</span>
            </a>
          )) : (
          <button onClick={download} disabled={pdfState === 'busy'} aria-busy={pdfState === 'busy'} className={`${pill} disabled:cursor-wait`}
            title={pdfState === 'error' ? 'Le PDF n’a pas pu être généré, réessaie.' : 'Télécharger ce cours en PDF'}
            style={pdfState === 'error' ? { boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.3)', color: '#b91c1c' } : ring(0.08)}>
            {pdfState === 'busy' ? (
              <svg width="16" height="16" className="animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
            ) : <Icon d={I.download} size={16} />}
            <span className="hidden sm:inline">{pdfState === 'busy' ? 'Préparation…' : pdfState === 'error' ? 'Réessayer' : 'Télécharger'}</span>
          </button>
          )}
          {confirmDel ? (
            <span className="h-11 pl-4 pr-1.5 rounded-full bg-white inline-flex items-center gap-1.5" style={{ boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.25)' }}>
              <span className="text-[13px] font-semibold text-[#45454d]">{free ? 'Supprimer ? Ton import gratuit ne sera pas rendu.' : 'Supprimer ?'}</span>
              <button onClick={() => setConfirmDel(false)} className="h-8 px-3 rounded-full text-[13px] font-bold text-[#6b6b73] hover:bg-black/[0.04]">Annuler</button>
              <button onClick={del} disabled={busy} className="h-8 px-3.5 rounded-full bg-red-600 text-white text-[13px] font-bold hover:bg-red-700 disabled:opacity-50">Supprimer</button>
            </span>
          ) : (
            <button onClick={() => setConfirmDel(true)} aria-label="Supprimer ce cours" className="w-11 h-11 rounded-full bg-white text-[#8a8a93] grid place-items-center hover:text-red-600 hover:bg-red-50 transition-colors" style={ring(0.08)}><Icon d={I.trash} size={17} /></button>
          )}
        </div>
      </div>
      {error && <p className="m-0 rounded-2xl px-4 py-3 text-sm font-semibold text-red-700" style={{ background: 'rgba(220,38,38,.07)' }}>{error}</p>}

      {/* En-tête du cours : capsule teintée de la couleur de la matière */}
      <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-4 print:p-0 print:bg-none print:shadow-none"
        style={{ background: tint(rgb, 0.10), boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` }}>
        <div ref={subjRef} className="relative self-start">
          <button type="button" onClick={() => setSubjOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={subjOpen} title="Changer la matière"
            className="h-9 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.04em] bg-white/80 hover:bg-white print:hidden"
            style={{ color: `rgb(${rgb})`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.2)` }}>
            <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>{sj ? <SubjectLogo id={sj.id} size={13} /> : <Icon d={I.book} size={13} />}</span>
            {sj ? sj.name : 'Matière non précisée'}
            <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
          </button>
          {subjOpen && (
            <ul role="listbox" className="absolute z-30 left-0 mt-2 w-[260px] max-h-[320px] overflow-y-auto rounded-[20px] bg-white p-1.5 m-0 list-none" style={{ boxShadow: '0 18px 50px rgba(15,16,32,.16), inset 0 0 0 1px rgba(0,0,0,.06)' }}>
              {SUBJECT_LIST.map((o) => {
                const sel = o.id === cours.subject;
                return (
                  <li key={o.id} role="option" aria-selected={sel} onClick={() => setSubject(o.id)}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer text-sm font-semibold hover:bg-[hsl(0_0%_96%)]">
                    <span className="w-7 h-7 rounded-[9px] grid place-items-center text-white shrink-0" style={{ background: `rgb(${o.rgb})` }}><SubjectLogo id={o.id} size={14} /></span>
                    <span className="flex-1 min-w-0 truncate" style={sel ? { color: `rgb(${o.rgb})` } : undefined}>{o.name}</span>
                    {sel && <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke={`rgb(${o.rgb})`} strokeWidth="2.6"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-1.5 min-w-0">
          {editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} onKeyDown={(e) => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') { setEditing(false); setDraft(cours.title); } }}
                className="flex-1 min-w-[220px] h-14 rounded-2xl bg-white px-4 font-jakarta text-[22px] font-extrabold tracking-[-0.02em] outline-none" style={{ boxShadow: `inset 0 0 0 2px rgba(${rgb},.5)` }} />
              <button onClick={() => { setEditing(false); setDraft(cours.title); }} className="h-11 px-4 rounded-full bg-white/80 text-[13px] font-bold">Annuler</button>
              <button onClick={rename} disabled={busy} className="h-11 px-5 rounded-full bg-[#141414] text-white text-[13px] font-bold hover:bg-black/80 disabled:opacity-50">Enregistrer</button>
            </div>
          ) : (
            <h1 className="m-0 font-jakarta text-[28px] sm:text-[40px] font-extrabold tracking-[-0.035em] leading-[1.1]">
              {cours.title}
              <button onClick={() => setEditing(true)} aria-label="Renommer le cours" className="ml-2.5 align-middle w-9 h-9 rounded-full inline-grid place-items-center text-[#8a8a93] bg-white/70 hover:bg-white hover:text-[#0d0d0d] print:hidden"><Icon d={I.pen} size={15} /></button>
            </h1>
          )}
          <p className="m-0 text-[13px] text-[#6b6b73] truncate" title={cours.sourceName || undefined}>{meta}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button onClick={startQcm} className="h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-black/80">S&rsquo;entra&icirc;ner en QCM <Icon d={I.arrow} size={15} /></button>
          <button onClick={startCards} className="h-11 px-5 rounded-full bg-white text-sm font-bold hover:bg-[hsl(0_0%_97%)]" style={{ boxShadow: `inset 0 0 0 1px rgba(${rgb},.22)` }}>Fiches m&eacute;mo</button>
        </div>
      </header>

      <div className={`${hasToc ? 'lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-[22px] lg:items-start' : ''} print:block`}>
        {/* Sommaire (grand écran) : suit la lecture */}
        {hasToc && (
          <nav aria-label="Sommaire du cours" className="hidden lg:flex flex-col sticky top-6 rounded-[24px] bg-white max-h-[calc(100vh-48px)] print:hidden overflow-hidden" style={ring(0.07)}>
            <div className="px-4 pt-4 pb-3 flex flex-col gap-2.5" style={{ borderBottom: '1px solid rgba(0,0,0,.06)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="m-0 text-[13px] font-extrabold">Sommaire</p>
                <span className="text-[12px] font-bold tabular-nums" style={{ color: `rgb(${rgb})` }}>{pct}&nbsp;%</span>
              </div>
              {progressBar}
            </div>
            <div className="p-2 overflow-y-auto">{tocList}</div>
          </nav>
        )}

        <div className="min-w-0 flex flex-col gap-3">
          {/* Mobile : où j'en suis, et le sommaire en un geste */}
          {hasToc && (
            <button onClick={() => setTocOpen(true)} className="lg:hidden sticky top-2 z-20 w-full rounded-full bg-white/95 backdrop-blur pl-4 pr-2 h-12 flex items-center gap-3 text-left print:hidden" style={{ boxShadow: '0 10px 30px rgba(15,16,32,.10), inset 0 0 0 1px rgba(0,0,0,.07)' }} aria-label="Ouvrir le sommaire">
              <svg width="26" height="26" viewBox="0 0 26 26" className="shrink-0 -rotate-90" aria-hidden="true">
                <circle cx="13" cy="13" r="10" fill="none" stroke={`rgba(${rgb},.18)`} strokeWidth="3.5" />
                <circle cx="13" cy="13" r="10" fill="none" stroke={`rgb(${rgb})`} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 10} strokeDashoffset={2 * Math.PI * 10 * (1 - progress)} />
              </svg>
              <span className="flex-1 min-w-0 text-[13.5px] font-bold truncate">{tocLabel(toc[active]?.text || '')}</span>
              <span className="h-8 px-3 rounded-full inline-flex items-center gap-1 text-[12px] font-bold shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>Sommaire</span>
            </button>
          )}

          <article className="rounded-[28px] bg-white px-5 py-7 sm:px-12 sm:py-11 print:p-0 print:shadow-none" style={ring(0.07)}>
            {hasGap && (
              <div className="mb-7 rounded-[18px] pl-4 pr-2 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] leading-relaxed print:hidden" style={{ background: tint('217,119,6', 0.10), color: '#78350f', boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.18)' }}>
                <p className="m-0 py-1">
                  <strong>{gaps === 1 ? '1 passage' : `${gaps} passages`}</strong> n&rsquo;{gaps === 1 ? 'a' : 'ont'} pas pu &ecirc;tre lu{gaps === 1 ? '' : 's'} : {gaps === 1 ? 'il est marqué' : 'ils sont marqués'} <span className="mc-gap">illisible</span> dans le cours. Compare avec ton document d&rsquo;origine, puis clique sur une marque pour taper le texte toi-m&ecirc;me.
                </p>
                <button type="button" onClick={nextGap} className="h-9 px-3.5 rounded-full bg-white text-[12.5px] font-bold hover:bg-[hsl(0_0%_98%)]" style={{ color: '#92400e', boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.25)' }}>
                  {gaps === 1 ? 'Voir le passage' : gapAt < 0 ? 'Voir le 1er passage' : `Passage suivant (${((gapAt + 1) % gaps) + 1}/${gaps})`}
                </button>
              </div>
            )}
            {cours.raw ? <RawDocument cours={cours} /> : (
            <div ref={contentRef} onClick={onContentClick} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && (e.target.classList?.contains('mc-gap') || e.target.classList?.contains('mc-filled'))) { e.preventDefault(); onContentClick(e); } }} className={`mes-cours-content${hl ? '' : ' no-hl'}`} style={{ fontSize: FS[fs] }} dangerouslySetInnerHTML={bodyHtml} />
            )}
          </article>

          {/* Fin du cours : passer à l'entraînement */}
          <div className="rounded-[28px] px-5 py-6 sm:px-9 sm:py-7 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 print:hidden" style={{ background: tint(rgb, 0.09), boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` }}>
            <div className="flex-1 min-w-0">
              <p className="m-0 text-[11.5px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${rgb})` }}>Fin du cours</p>
              <p className="m-0 mt-1 font-jakarta text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] leading-snug">V&eacute;rifie ce que tu as retenu.</p>
              <p className="m-0 mt-1 text-[13px] text-[#45454d]">QCM et fiches r&eacute;dig&eacute;s uniquement &agrave; partir de ce cours.</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button onClick={startQcm} className="h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-black/80">S&rsquo;entra&icirc;ner en QCM <Icon d={I.arrow} size={15} /></button>
              <button onClick={startCards} className="h-11 px-5 rounded-full bg-white text-sm font-bold hover:bg-[hsl(0_0%_97%)]" style={{ boxShadow: `inset 0 0 0 1px rgba(${rgb},.22)` }}>Fiches m&eacute;mo</button>
            </div>
          </div>
          {!cours.raw && <p className="m-0 px-2 text-[12px] text-[#8a8a93] print:hidden">Mise en forme automatique : le contenu de ton cours n&rsquo;est pas modifi&eacute;. En cas de doute sur un mot ou un chiffre, ton document d&rsquo;origine fait foi.</p>}
        </div>
      </div>

      {/* Sommaire en feuille (mobile) */}
      {tocOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end lg:hidden" style={{ background: 'rgba(15,16,32,0.4)' }} onClick={() => setTocOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Sommaire" onClick={(e) => e.stopPropagation()} className="w-full max-h-[78vh] rounded-t-[28px] bg-white text-[#0d0d0d] flex flex-col" style={{ boxShadow: '0 -20px 60px rgba(15,16,32,.2)' }}>
            <div className="px-5 pt-3 pb-3 flex flex-col gap-2.5" style={{ borderBottom: '1px solid rgba(0,0,0,.06)' }}>
              <span className="self-center w-10 h-1 rounded-full bg-black/15" aria-hidden="true" />
              <div className="flex items-center justify-between gap-2">
                <p className="m-0 font-jakarta text-[18px] font-extrabold tracking-[-0.02em]">Sommaire</p>
                <span className="text-[12.5px] font-bold tabular-nums" style={{ color: `rgb(${rgb})` }}>{pct}&nbsp;% lu</span>
              </div>
              {progressBar}
            </div>
            <div className="p-2 pb-6 overflow-y-auto">{tocList}</div>
          </div>
        </div>,
        document.body,
      )}

      {gapEdit && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] grid place-items-center p-4" style={{ background: 'rgba(15,16,32,0.45)', backdropFilter: 'blur(3px)' }} onClick={() => !gapEdit.saving && setGapEdit(null)}>
          <form role="dialog" aria-modal="true" aria-labelledby="mc-gap-title" onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); if (gapEdit.text.trim() && gapEdit.text.trim() !== gapEdit.original) saveGap(gapEdit.text); }}
            className="w-[min(520px,100%)] rounded-[28px] bg-white px-6 py-6 flex flex-col gap-4 text-[#0d0d0d]" style={{ boxShadow: '0 30px 80px rgba(15,16,32,.25)' }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="mc-gap-title" className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em]">{gapEdit.kind === 'fill' ? <>Corriger ton texte</> : <>Compl&eacute;ter le passage</>}</h3>
                <p className="m-0 mt-0.5 text-[13px] text-[#6b6b73]">{gapEdit.kind === 'fill' ? <>C&rsquo;est le texte que tu as ajout&eacute; &agrave; la main. Modifie-le si tu t&rsquo;es tromp&eacute;.</> : <>Recopie le texte depuis ton document d&rsquo;origine. Il remplacera la marque dans ton cours.</>}</p>
              </div>
              <button type="button" onClick={() => setGapEdit(null)} disabled={gapEdit.saving} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-full grid place-items-center text-[#8a8a93] hover:bg-black/[0.04]"><Icon d={I.x} size={16} /></button>
            </div>
            {(gapEdit.before || gapEdit.after) && (
              <p className="m-0 rounded-[16px] px-4 py-3 text-[13.5px] leading-relaxed text-[#45454d] whitespace-pre-line" style={{ background: 'hsl(0 0% 96%)' }}>
                {gapEdit.before && <>{gapEdit.before.length >= 220 ? '…' : ''}{gapEdit.before}</>}
                {gapEdit.text.trim() ? <span className="mc-filled">{gapEdit.text.trim()}</span> : <span className="mc-gap">illisible</span>}
                {gapEdit.after}{gapEdit.after.length >= 160 ? '…' : ''}
              </p>
            )}
            <textarea autoFocus rows={3} maxLength={2000} value={gapEdit.text} onChange={(e) => setGapEdit((g) => ({ ...g, text: e.target.value }))}
              onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (gapEdit.text.trim() && gapEdit.text.trim() !== gapEdit.original) saveGap(gapEdit.text); } }}
              placeholder="Le texte manquant…" className="w-full rounded-2xl bg-white px-4 py-3 text-[15px] leading-relaxed outline-none resize-y"
              style={{ boxShadow: `inset 0 0 0 ${gapEdit.text ? 2 : 1}px ${gapEdit.text ? `rgba(${rgb},.5)` : 'rgba(0,0,0,.12)'}` }} />
            {gapEdit.error && <p className="m-0 text-[13px] font-semibold text-red-600">{gapEdit.error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => saveGap('')} disabled={gapEdit.saving} title={gapEdit.kind === 'fill' ? 'Effacer ton texte et remettre la marque « illisible »' : 'Rien ne manquait à cet endroit : retirer la marque'}
                className="h-10 px-3 rounded-full text-[13px] font-bold text-[#6b6b73] hover:bg-black/[0.04] disabled:opacity-50">{gapEdit.kind === 'fill' ? 'Effacer, remettre « illisible »' : 'Rien ne manque, retirer la marque'}</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setGapEdit(null)} disabled={gapEdit.saving} className="h-11 px-4 rounded-full bg-white text-sm font-bold hover:bg-black/[0.03]" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.12)' }}>Annuler</button>
                <button type="submit" disabled={gapEdit.saving || !gapEdit.text.trim() || gapEdit.text.trim() === gapEdit.original} className="h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-black/80 disabled:opacity-40">{gapEdit.saving ? 'Enregistrement…' : 'Enregistrer'}</button>
              </div>
            </div>
          </form>
        </div>,
        document.body,
      )}

      <style>{`
        .mes-cours-content { color: #2b2b31; font-size: 16.5px; line-height: 1.8; overflow-wrap: anywhere; }
        .mes-cours-content h1, .mes-cours-content h2 { font-family: var(--font-jakarta), sans-serif; font-weight: 800; color: #0d0d0d; line-height: 1.25; letter-spacing: -0.025em; }
        .mes-cours-content h1 { font-size: 1.6em; margin: 2.4em 0 .7em; padding-top: 1.1em; border-top: 1px solid rgba(0,0,0,.07); }
        .mes-cours-content h2 { font-size: 1.32em; margin: 2.1em 0 .6em; }
        .mes-cours-content > h1:first-child, .mes-cours-content > h2:first-child { border-top: 0; padding-top: 0; }
        .mes-cours-content h1::before, .mes-cours-content h2::before { content: ''; display: block; width: 1.6em; height: 4px; margin-bottom: .55em; border-radius: 4px; background: rgb(var(--sj)); }
        .mes-cours-content h2::before { width: 1.1em; height: 3px; opacity: .7; }
        .mes-cours-content h1 + h2 { margin-top: 1em; }
        .mes-cours-content h3 { font-family: var(--font-jakarta), sans-serif; font-size: 1.12em; font-weight: 800; letter-spacing: -0.01em; color: rgb(var(--sj)); margin: 1.7em 0 .5em; }
        .mes-cours-content h4 { font-size: 1em; font-weight: 800; color: #0d0d0d; margin: 1.2em 0 .35em; }
        .mes-cours-content h4::before { content: ''; display: inline-block; width: .45em; height: .45em; margin-right: .5em; border-radius: 50%; background: rgba(var(--sj), .55); vertical-align: .12em; }
        /* Idées importantes : effet surligneur, qui suit le texte sur plusieurs lignes */
        .mes-cours-content mark { color: inherit; background: linear-gradient(transparent 12%, #fde68a 12%, #fde68a 90%, transparent 90%); padding: 0 .18em; margin: 0 -.05em; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .mes-cours-content mark strong { color: inherit; }
        .mes-cours-content.no-hl mark { background: none; padding: 0; margin: 0; }
        .mc-gap { display: inline-block; padding: 0 .55em; border-radius: 999px; font-size: .82em; font-weight: 700; line-height: 1.6; color: #92400e; background: rgba(217,119,6,.12); box-shadow: inset 0 0 0 1px rgba(217,119,6,.28); vertical-align: .05em; scroll-margin: 120px; }
        .mes-cours-content .mc-gap { cursor: pointer; transition: background .15s; }
        .mes-cours-content .mc-gap:hover { background: rgba(217,119,6,.22); }
        .mes-cours-content .mc-gap::after { content: ' ✎'; font-weight: 600; }
        .mc-filled { color: inherit; background: rgba(var(--sj, 79,70,229), .07); border-bottom: 1.5px dashed rgba(var(--sj, 79,70,229), .55); border-radius: 3px; padding: 0 .12em; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
        .mes-cours-content .mc-filled { cursor: pointer; transition: background .15s; }
        .mes-cours-content .mc-filled:hover { background: rgba(var(--sj, 79,70,229), .15); }
        .mc-gap-flash { animation: mcGapFlash 1.4s ease-out; }
        @keyframes mcGapFlash { 0%, 30% { box-shadow: inset 0 0 0 1px rgba(217,119,6,.5), 0 0 0 6px rgba(245,158,11,.35); } 100% { box-shadow: inset 0 0 0 1px rgba(217,119,6,.28), 0 0 0 0 rgba(245,158,11,0); } }
        .mes-cours-content > :first-child { margin-top: 0; }
        .mes-cours-content h1, .mes-cours-content h2, .mes-cours-content h3 { scroll-margin-top: 24px; }
        @media (max-width: 1023px) { .mes-cours-content h1, .mes-cours-content h2, .mes-cours-content h3 { scroll-margin-top: 144px; } }
        .mes-cours-content p { margin: 0 0 .8em; }
        .mes-cours-content ul, .mes-cours-content ol { margin: 0 0 .9em; padding-left: 1.4em; }
        .mes-cours-content ul { list-style: disc; } .mes-cours-content ol { list-style: decimal; }
        .mes-cours-content li { margin: .2em 0; } .mes-cours-content li > ul, .mes-cours-content li > ol { margin: .2em 0; }
        .mes-cours-content strong { color: #0d0d0d; font-weight: 700; }
        .mes-cours-content ul > li::marker { color: rgb(var(--sj)); }
        .mes-cours-content blockquote { margin: .2em 0 1em; padding: .8em 1.1em; background: hsl(0 0% 96.5%); box-shadow: inset 3px 0 0 rgb(var(--sj)); border-radius: 6px 16px 16px 6px; }
        .mes-cours-content blockquote > :last-child { margin-bottom: 0; }
        .mes-cours-content figure { margin: 1.1em auto 1.3em; text-align: center; clear: both; }
        .mes-cours-content figure img { display: block; margin: 0 auto; max-width: 100%; height: auto; border: 0; box-shadow: 0 0 0 1px rgba(0,0,0,.07); border-radius: 16px; background: #fff; }
        .mes-cours-content figure.fig-c { width: var(--fw, auto); max-width: 100%; }
        .mes-cours-content figure.fig-c img { max-height: 640px; width: auto; }
        .mes-cours-content figure.fig-l, .mes-cours-content figure.fig-r { width: var(--fw, 40%); margin-top: .3em; margin-bottom: .9em; }
        .mes-cours-content figure.fig-l { float: left; clear: left; margin-right: 1.5em; margin-left: 0; }
        .mes-cours-content figure.fig-r { float: right; clear: right; margin-left: 1.5em; margin-right: 0; }
        .mes-cours-content figure.fig-l img, .mes-cours-content figure.fig-r img { width: 100%; }
        .mes-cours-content h2, .mes-cours-content h3, .mes-cours-content hr { clear: both; }
        .mes-cours-content ul, .mes-cours-content ol, .mes-cours-content blockquote { overflow: hidden; } /* à côté d'une image : les puces restent dans leur colonne */
        .mes-cours-content::after { content: ''; display: block; clear: both; }
        @media (max-width: 640px) {
          .mes-cours-content figure.fig-l, .mes-cours-content figure.fig-r { float: none; width: auto; max-width: min(100%, 420px); margin: 1.1em auto 1.3em; }
          .mes-cours-content figure.fig-c { width: auto; }
        }
        /* Colonnes du document d'origine : côte à côte, séparées d'un filet ; empilées sur téléphone */
        .mes-cours-content .mc-cols { display: grid; grid-template-columns: repeat(var(--n, 2), minmax(0, 1fr)); gap: 0; margin: .4em 0 1.2em; clear: both; }
        .mes-cours-content .mc-col { min-width: 0; padding: 0 1.1em; }
        .mes-cours-content .mc-col:first-child { padding-left: 0; }
        .mes-cours-content .mc-col:last-child { padding-right: 0; }
        .mes-cours-content .mc-col + .mc-col { border-left: 1px solid rgba(0,0,0,.07); }
        .mes-cours-content .mc-col > :first-child { margin-top: 0; }
        .mes-cours-content .mc-col > :last-child { margin-bottom: 0; }
        .mes-cours-content .mc-col figure.fig-l, .mes-cours-content .mc-col figure.fig-r { float: none; width: auto; margin: .8em auto; }
        @media (max-width: 640px) {
          .mes-cours-content .mc-cols { grid-template-columns: minmax(0, 1fr); }
          .mes-cours-content .mc-col { padding: 0; }
          .mes-cours-content .mc-col + .mc-col { border-left: 0; margin-top: 1em; padding-top: 1em; border-top: 1px solid rgba(0,0,0,.07); }
        }
        .mes-cours-content hr { border: 0; border-top: 1px solid rgba(0,0,0,.08); margin: 1.6em 0; }
        /* Tableaux : carte arrondie, en-têtes marqués, lignes alternées */
        .mes-cours-content table { display: block; width: fit-content; max-width: 100%; overflow-x: auto; border-collapse: separate; border-spacing: 0; margin: .4em 0 1.3em; font-size: .93em; line-height: 1.55; border: 1px solid rgba(0,0,0,.08); border-radius: 18px; box-shadow: none; background: #fff; }
        .mes-cours-content th, .mes-cours-content td { padding: .65em .9em; text-align: left; vertical-align: top; border-bottom: 1px solid rgba(0,0,0,.06); border-right: 1px solid rgba(0,0,0,.05); overflow-wrap: normal; word-break: normal; hyphens: none; }
        .mes-cours-content tr > :last-child { border-right: 0; }
        .mes-cours-content tbody tr:last-child > *, .mes-cours-content table > tr:last-child > * { border-bottom: 0; }
        .mes-cours-content thead th { background: rgb(var(--sj)); color: #fff; font-weight: 700; font-size: .92em; letter-spacing: .01em; border-bottom: 0; border-right-color: rgba(255, 255, 255, .18); white-space: nowrap; }
        .mes-cours-content thead:not(:has(th:not(:empty))) { display: none; } /* en-tête vide d'un ancien import */
        .mes-cours-content tbody th { background: rgba(var(--sj), .08); color: #0d0d0d; font-weight: 700; min-width: 7.5em; border-right-color: rgba(var(--sj), .14); }
        .mes-cours-content tbody tr:nth-child(even) td { background: hsl(0 0% 98.5%); }
        .mes-cours-content td > :last-child, .mes-cours-content th > :last-child { margin-bottom: 0; }
        .mes-cours-content td ul, .mes-cours-content td ol { padding-left: 1.15em; margin-bottom: .3em; }
        .mes-cours-content thead th strong, .mes-cours-content thead th mark { color: inherit; background: none; }
        @media print { .mes-cours-content table { box-shadow: none; } .mes-cours-content thead th, .mes-cours-content tbody th, .mes-cours-content h2 { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
        .mes-cours-content pre, .mes-cours-content code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .9em; }
        .mes-cours-content pre { overflow-x: auto; background: #f6f7fb; padding: .8em 1em; border-radius: 10px; margin: 0 0 .9em; }
      `}</style>
    </div>
  );
}
