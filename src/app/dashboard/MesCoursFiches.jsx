'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { subjectById, SubjectLogo } from './subjectStyle';

/* Fiches mémo d'un cours importé : une fiche par grande partie, le condensé à relire avant le concours.
   Rédigées à la demande, uniquement à partir du texte du cours. Même langage que la lecture du cours :
   en-tête teinté de la couleur de la matière, sommaire qui suit le défilement, cartes blanches.
   Les cartes utilisent de vraies bordures (pas d'ombres internes) : elles sont recopiées telles quelles dans le PDF. */

// Les mots-clés arrivent entourés de ** ** : on les met en gras, sans jamais injecter de HTML.
function Rich({ text }) {
  const parts = String(text || '').split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i} className="mc-k">{p}</strong> : <span key={i}>{p.replace(/\*\*/g, '')}</span>))}</>;
}

// Titres tout en capitales (fréquents dans les polys) : remis en minuscules, plus lisibles.
function calm(text) {
  if (!/[a-zà-ÿ]/i.test(text) || text !== text.toUpperCase()) return text;
  const m = text.match(/^((?:[IVXLC]+|[A-Z]|\d+)[.)]\s*)?(.*)$/s);
  const rest = (m[2] || '').toLowerCase();
  return (m[1] || '') + rest.charAt(0).toUpperCase() + rest.slice(1);
}

const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const Icon = ({ d, size = 16, sw = 2 }) => (
  <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
);
const I = {
  back: 'M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18',
  download: 'M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3',
  spark: 'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z',
  refresh: 'M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99',
  plus: 'M12 4.5v15m7.5-7.5h-15',
  warn: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z',
  eye: 'M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88',
  list: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z',
};
const Spinner = ({ size = 15 }) => (
  <svg width={size} height={size} className="animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
);
const pill = 'h-11 px-4 rounded-full bg-white text-[13px] font-bold inline-flex items-center gap-2 transition-colors hover:bg-[hsl(0_0%_97%)]';
const ring = (a) => ({ boxShadow: `inset 0 0 0 1px rgba(0,0,0,${a})` });
const iconBtn = 'shrink-0 h-9 px-2.5 rounded-full bg-white text-[12.5px] font-bold text-[#6b6b73] inline-flex items-center gap-1.5 hover:bg-[hsl(0_0%_96%)] hover:text-[#0d0d0d] transition-colors disabled:opacity-50';
const scrollerOf = () => [...document.querySelectorAll('main')].find((x) => x.style.overflowY === 'auto') || null;

export default function MesCoursFiches({ cours, api, onBack, backLabel = 'Retour au cours' }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState({});
  const sj = subjectById(cours.subject);
  const rgb = sj?.rgb || '79,70,229';

  useEffect(() => {
    let off = false;
    api(`/api/mes-cours/${cours.id}/fiches`).then((d) => { if (!off) setData(d); }).catch((e) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, [api, cours.id]);

  const create = useCallback(async (i) => {
    setCreating((c) => ({ ...c, [i]: true })); setError(null);
    try { const r = await api(`/api/mes-cours/${cours.id}/fiches`, { method: 'POST', body: JSON.stringify({ section: i }) }); setData((d) => ({ ...d, fiches: { ...d.fiches, [r.i]: r.fiche } })); return true; }
    catch (e) { setError(e.message); return false; }
    finally { setCreating((c) => { const n = { ...c }; delete n[i]; return n; }); }
  }, [api, cours.id]);

  const createAll = async () => {
    // Quatre fiches à la fois : une fiche prend une vingtaine de secondes à rédiger.
    const todo = data.sections.filter((s) => !data.fiches[s.i]).map((s) => s.i); let stop = false;
    await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => { while (todo.length && !stop) { if (!(await create(todo.shift()))) stop = true; } }));
  };

  const sections = data?.sections || [];
  const total = sections.length;
  const done = data ? sections.filter((s) => data.fiches[s.i]).length : 0;
  const missing = total - done;
  const busy = Object.keys(creating).length > 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const listRef = useRef(null);
  // Téléchargement : 'all' (toutes les fiches) ou l'index d'une fiche ; une seule génération à la fois.
  const [pdfBusy, setPdfBusy] = useState(null);
  const [pdfError, setPdfError] = useState(null);
  const download = async (which, label) => {
    if (pdfBusy !== null) return;
    const sel = which === 'all' ? '.mc-fiche' : `.mc-fiche[data-fiche="${which}"]`;
    const fiches = [...(listRef.current?.querySelectorAll(sel) || [])];
    if (!fiches.length) return;
    setPdfBusy(which); setPdfError(null);
    try {
      const { downloadFichesMemoPdf } = await import('@/utils/mesCoursPdf');
      await downloadFichesMemoPdf(which === 'all'
        ? { title: cours.title, subjectName: sj?.name || '', rgb, fiches }
        : { title: cours.title, subjectName: sj?.name || '', rgb, fiches, kicker: `Fiche mémo n° ${label.num}`, meta: 'Rédigée à partir de ton cours', fileTitle: `${cours.title} ${label.num} ${label.title}` });
    } catch (e) { console.error('[fiches memo pdf]', e); setPdfError(which); }
    finally { setPdfBusy(null); }
  };
  const allBusy = pdfBusy === 'all';

  // Mode « Se tester » : définitions et mots-clés cachés, un appui les révèle un par un.
  const [quiz, setQuiz] = useState(false);
  const [shown, setShown] = useState(() => new Set());
  const toggleQuiz = () => { setQuiz((q) => !q); setShown(new Set()); };
  const reveal = (key) => setShown((s) => { const n = new Set(s); n.add(key); return n; });
  const hidden = (key) => quiz && key !== null && !shown.has(key);

  // Fiche en cours : suivie au défilement, comme le sommaire de la lecture.
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (!total) return;
    const scroller = scrollerOf() || window;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const top = scroller === window ? 0 : scroller.getBoundingClientRect().top;
      const vh = scroller === window ? window.innerHeight : scroller.clientHeight;
      const line = top + Math.min(180, vh * 0.3);
      let cur = 0;
      sections.forEach((s, k) => { const el = document.getElementById(`mf-${s.i}`); if (el && el.getBoundingClientRect().top <= line) cur = k; });
      setActive(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { scroller.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [total, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const [listOpen, setListOpen] = useState(false);
  // Position absolue, recalculée une fois le défilement arrêté (la hauteur des fiches peut bouger).
  const goTo = (k) => {
    setActive(k); setListOpen(false);
    const id = `mf-${sections[k].i}`;
    const scroller = scrollerOf();
    const go = (behavior) => {
      const el = document.getElementById(id); if (!el) return;
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      const d = el.getBoundingClientRect().top - top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
      if (Math.abs(d) < 2) return;
      const y = scroller ? scroller.scrollTop : window.scrollY;
      (scroller || window).scrollTo({ top: Math.max(0, y + d), behavior });
    };
    requestAnimationFrame(() => go('smooth'));
    let last = -1, n = 0;
    const tick = () => { const y = scroller ? scroller.scrollTop : window.scrollY; n = y === last ? n + 1 : 0; last = y; if (n >= 3) go('auto'); else setTimeout(tick, 80); };
    setTimeout(tick, 150);
  };

  // Numéros : seulement pour les fiches rédigées, dans l'ordre du cours.
  const nums = {}; let n = 0;
  sections.forEach((s) => { if (data.fiches[s.i]) { n += 1; nums[s.i] = String(n).padStart(2, '0'); } });

  const indexList = sections.map((s, k) => {
    const on = active === k; const ready = !!data.fiches[s.i]; const loading = !!creating[s.i];
    return (
      <button key={s.i} onClick={() => goTo(k)} aria-current={on ? 'location' : undefined}
        className={`w-full text-left rounded-[12px] pl-2 pr-3 py-[7px] flex items-start gap-2.5 text-[13px] leading-snug transition-colors ${on ? 'font-bold' : `font-medium hover:bg-[hsl(0_0%_96%)] ${ready ? 'text-[#45454d]' : 'text-[#a1a1aa]'}`}`}
        style={on ? { background: `rgba(${rgb},.09)`, color: `rgb(${rgb})` } : undefined}>
        <span className="w-6 shrink-0 pt-px text-[11px] font-extrabold tabular-nums text-center" style={{ color: ready ? `rgb(${rgb})` : '#c4c4cc' }}>
          {loading ? <Spinner size={11} /> : ready ? nums[s.i] : '—'}
        </span>
        <span className="min-w-0">{calm(s.title)}</span>
      </button>
    );
  });

  return (
    <div className="mc-fiches max-w-[1100px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]" style={{ '--sj': rgb }}>
      {/* Barre d'actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBack} className={`${pill} pl-3`} style={ring(0.08)}><Icon d={I.back} /> {backLabel}</button>
        {done > 0 && (
          <div className="flex items-center gap-2">
            <button onClick={toggleQuiz} aria-pressed={quiz} className={pill} title="Cacher définitions et mots-clés pour te tester"
              style={quiz ? { background: '#141414', color: '#fff' } : ring(0.08)}>
              <Icon d={I.eye} /> <span>{quiz ? 'Tout afficher' : 'Se tester'}</span>
            </button>
            <button onClick={() => download('all')} disabled={pdfBusy !== null || busy} aria-busy={allBusy}
              title={pdfError === 'all' ? 'Le PDF n’a pas pu être généré, réessaie.' : busy ? 'Attends la fin de la rédaction des fiches' : 'Télécharger toutes les fiches en PDF'}
              className={`${pill} disabled:opacity-60 disabled:cursor-wait`}
              style={pdfError === 'all' ? { boxShadow: 'inset 0 0 0 1px rgba(220,38,38,.3)', color: '#b91c1c' } : ring(0.08)}>
              {allBusy ? <Spinner size={16} /> : <Icon d={I.download} />}
              <span className="hidden sm:inline">{allBusy ? 'Préparation…' : pdfError === 'all' ? 'Réessayer' : done > 1 ? 'Tout télécharger' : 'Télécharger'}</span>
            </button>
          </div>
        )}
      </div>

      {/* En-tête : capsule teintée de la matière */}
      <header className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-6 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-4"
        style={{ background: tint(rgb, 0.10), boxShadow: `inset 0 0 0 1px rgba(${rgb},.14)` }}>
        <span className="self-start h-9 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.04em] bg-white/80"
          style={{ color: `rgb(${rgb})`, boxShadow: `inset 0 0 0 1px rgba(${rgb},.2)` }}>
          <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: `rgb(${rgb})` }}>{sj ? <SubjectLogo id={sj.id} size={13} /> : <Icon d={I.spark} size={13} />}</span>
          {sj ? sj.name : 'Mon cours'}
        </span>
        <div className="flex flex-col gap-1.5 min-w-0">
          <p className="m-0 text-[11.5px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${rgb})` }}>Fiches m&eacute;mo</p>
          <h1 className="m-0 font-jakarta text-[28px] sm:text-[40px] font-extrabold tracking-[-0.035em] leading-[1.1]">{cours.title}</h1>
          <p className="m-0 text-[13px] text-[#6b6b73]">
            {data && total > 0 ? <>{done === total ? `${total} fiche${total > 1 ? 's' : ''}` : `${done} fiche${done > 1 ? 's' : ''} sur ${total}`} &middot; </> : null}
            L&rsquo;essentiel de chaque partie, r&eacute;dig&eacute; uniquement &agrave; partir de ton cours.
          </p>
        </div>

        {data && missing > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <button onClick={createAll} disabled={busy} className="h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-black/80 disabled:opacity-70 disabled:cursor-wait">
              {busy ? <><Spinner /> R&eacute;daction&hellip; {done}/{total}</> : <><Icon d={I.spark} /> {done === 0 ? `Créer les ${total} fiches` : `Créer les ${missing} fiche${missing > 1 ? 's' : ''} restante${missing > 1 ? 's' : ''}`}</>}
            </button>
            {done > 0 && (
              <span className="flex items-center gap-2.5 text-[12.5px] font-semibold text-[#6b6b73]">
                <span className="w-[120px] h-1.5 rounded-full overflow-hidden" style={{ background: `rgba(${rgb},.16)` }}>
                  <span className="block h-1.5 rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: `rgb(${rgb})` }} />
                </span>
                {pct}&nbsp;%
              </span>
            )}
          </div>
        )}
      </header>

      {error && <p className="m-0 rounded-2xl px-4 py-3 text-sm font-semibold text-red-700" style={{ background: 'rgba(220,38,38,.07)' }}>{error}</p>}
      {!data && !error && (
        <div className="flex flex-col gap-3" aria-hidden="true">
          {[0, 1].map((k) => <div key={k} className="h-40 rounded-[28px] bg-white animate-pulse" style={ring(0.06)} />)}
        </div>
      )}
      {data && total === 0 && (
        <p className="m-0 rounded-[24px] bg-white px-6 py-8 text-center text-sm text-[#45454d]" style={ring(0.07)}>Ce cours est trop court pour en tirer des fiches m&eacute;mo.</p>
      )}

      {data && total > 0 && (
        <div className={total > 1 ? 'lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-[22px] lg:items-start' : ''}>
          {/* Liste des fiches (grand écran) : suit la lecture */}
          {total > 1 && (
            <nav aria-label="Fiches du cours" className="hidden lg:flex flex-col sticky top-6 rounded-[24px] bg-white max-h-[calc(100vh-48px)] overflow-hidden" style={ring(0.07)}>
              <div className="px-4 pt-4 pb-3 flex items-baseline justify-between gap-2" style={{ borderBottom: '1px solid rgba(0,0,0,.06)' }}>
                <p className="m-0 text-[13px] font-extrabold">Fiches</p>
                <span className="text-[12px] font-bold tabular-nums" style={{ color: `rgb(${rgb})` }}>{Math.min(active + 1, total)}/{total}</span>
              </div>
              <div className="p-2 overflow-y-auto">{indexList}</div>
            </nav>
          )}

          <div className="min-w-0 flex flex-col gap-3">
            {/* Mobile : quelle fiche, et la liste en un geste */}
            {total > 1 && (
              <button onClick={() => setListOpen(true)} className="lg:hidden sticky top-2 z-20 w-full rounded-full bg-white/95 backdrop-blur pl-2 pr-2 h-12 flex items-center gap-3 text-left" style={{ boxShadow: '0 10px 30px rgba(15,16,32,.10), inset 0 0 0 1px rgba(0,0,0,.07)' }} aria-label="Voir toutes les fiches">
                <span className="w-8 h-8 shrink-0 rounded-full grid place-items-center text-[11.5px] font-extrabold tabular-nums text-white" style={{ background: `rgb(${rgb})` }}>{nums[sections[active]?.i] || '—'}</span>
                <span className="flex-1 min-w-0 text-[13.5px] font-bold truncate">{calm(sections[active]?.title || '')}</span>
                <span className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12px] font-bold shrink-0" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}><Icon d={I.list} size={13} /> {Math.min(active + 1, total)}/{total}</span>
              </button>
            )}

            {quiz && (
              <p className="m-0 rounded-[18px] px-4 py-3 text-[13px] font-semibold text-[#45454d] bg-white" style={ring(0.07)}>
                Mode test : les d&eacute;finitions et les mots-cl&eacute;s sont cach&eacute;s. Retrouve-les de t&ecirc;te, puis touche-les pour v&eacute;rifier.
              </p>
            )}

            <div ref={listRef} className="flex flex-col gap-4">
              {sections.map((s) => {
                const f = data.fiches[s.i]; const loading = !!creating[s.i];
                if (!f) {
                  return (
                    <div key={s.i} id={`mf-${s.i}`} className="mf-anchor rounded-[24px] px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                      style={{ border: `1.5px dashed rgba(${rgb},${loading ? '.45' : '.22'})`, background: loading ? `rgba(${rgb},.05)` : 'rgba(255,255,255,.6)' }}>
                      <div className="min-w-0">
                        <p className="m-0 font-jakarta font-extrabold text-[16px] tracking-[-0.01em] leading-snug">{calm(s.title)}</p>
                        <p className="m-0 mt-0.5 text-[12.5px] text-[#6b6b73]">{loading ? 'Rédaction de la fiche à partir de ton cours…' : 'Pas encore de fiche'}</p>
                      </div>
                      <button onClick={() => create(s.i)} disabled={loading} className={`${pill} h-10 disabled:opacity-70`} style={ring(0.1)}>
                        {loading ? <><Spinner /> R&eacute;daction&hellip;</> : <><Icon d={I.plus} size={14} /> Cr&eacute;er la fiche</>}
                      </button>
                    </div>
                  );
                }
                const num = nums[s.i];
                const title = calm(s.title);
                const oneBusy = pdfBusy === s.i; const oneErr = pdfError === s.i;
                return (
                  <article key={s.i} id={`mf-${s.i}`} data-fiche={s.i} className={`mc-fiche mf-anchor rounded-[28px] bg-white overflow-hidden${quiz ? ' mf-quiz' : ''}`} style={{ border: '1px solid rgba(0,0,0,.08)' }}>
                    {/* Titre de la partie : numéro discret, actions à droite */}
                    <div className="mc-fiche-head flex items-start justify-between gap-3 px-5 sm:px-8 pt-6 sm:pt-7 pb-1">
                      <div className="min-w-0">
                        <p className="m-0 text-[11.5px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${rgb})` }}>Fiche {num}</p>
                        <h2 className="m-0 mt-1 font-jakarta text-[21px] sm:text-[25px] font-extrabold tracking-[-0.025em] leading-[1.2]">{title}</h2>
                        <span className="block mt-3 w-9 h-[3px] rounded-full" style={{ background: `rgb(${rgb})` }} aria-hidden="true" />
                      </div>
                      <div className="flex items-center gap-0.5 -mr-2 sm:-mr-3" data-no-pdf>
                        <button onClick={() => download(s.i, { num, title })} disabled={pdfBusy !== null || loading} aria-busy={oneBusy}
                          title={oneErr ? 'Le PDF n’a pas pu être généré, réessaie.' : 'Télécharger cette fiche en PDF'} aria-label="Télécharger cette fiche en PDF"
                          className={`${iconBtn} disabled:cursor-wait`} style={oneErr ? { color: '#b91c1c' } : undefined}>
                          {oneBusy ? <Spinner size={14} /> : <Icon d={I.download} size={15} />}
                          <span className="hidden sm:inline">{oneErr ? 'Réessayer' : 'PDF'}</span>
                        </button>
                        <button onClick={() => create(s.i)} disabled={busy} title="Réécrire cette fiche à partir du cours" aria-label="Recréer cette fiche" className={iconBtn}>
                          {loading ? <Spinner size={14} /> : <Icon d={I.refresh} size={15} />}
                          <span className="hidden sm:inline">{loading ? 'Rédaction…' : 'Recréer'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="px-5 sm:px-8 pt-5 pb-7 flex flex-col gap-7">
                      {f.essentiel?.length > 0 && (
                        <section>
                          <h3 className="mc-h">L&rsquo;essentiel</h3>
                          <ul className="m-0 p-0 list-none flex flex-col gap-3">
                            {f.essentiel.map((x, k) => {
                              // Une phrase sans mot-clé n'a rien à cacher.
                              const key = /\*\*.+?\*\*/.test(x) ? `${s.i}-e${k}` : null;
                              return (
                                <li key={k} className={`flex gap-3 text-[15.5px] leading-[1.7] text-[#2b2b31]${hidden(key) ? ' mf-hide' : ''}`} onClick={hidden(key) ? () => reveal(key) : undefined}>
                                  <span className="mt-[.72em] w-1.5 h-1.5 rounded-full shrink-0" style={{ background: `rgb(${rgb})` }} />
                                  <span><Rich text={x} /></span>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      )}

                      {f.definitions?.length > 0 && (
                        <section>
                          <h3 className="mc-h">D&eacute;finitions</h3>
                          <dl className="m-0 flex flex-col">
                            {f.definitions.map((d, k) => {
                              const key = `${s.i}-d${k}`;
                              return (
                                <div key={k} className={`grid sm:grid-cols-[minmax(0,12rem)_1fr] gap-x-5 gap-y-1 py-3${hidden(key) ? ' mf-hide' : ''}`}
                                  style={{ borderTop: k ? '1px solid rgba(0,0,0,.07)' : 'none' }} onClick={hidden(key) ? () => reveal(key) : undefined}>
                                  <dt className="font-bold text-[14.5px] leading-relaxed" style={{ color: `rgb(${rgb})` }}>{d.t}</dt>
                                  <dd className="mf-def m-0 text-[14.5px] leading-relaxed text-[#2b2b31]"><Rich text={d.d} /></dd>
                                </div>
                              );
                            })}
                          </dl>
                        </section>
                      )}

                      {f.chiffres?.length > 0 && (
                        <section>
                          <h3 className="mc-h">Chiffres cl&eacute;s</h3>
                          <ul className="m-0 p-0 list-none grid sm:grid-cols-2 gap-2">
                            {f.chiffres.map((x, k) => {
                              const key = `${s.i}-c${k}`;
                              return (
                                <li key={k} className={`mc-chip px-4 py-3 rounded-[16px] text-[14px] leading-snug text-[#2b2b31]${hidden(key) ? ' mf-hide' : ''}`}
                                  style={{ background: `rgba(${rgb},.06)`, border: `1px solid rgba(${rgb},.14)` }} onClick={hidden(key) ? () => reveal(key) : undefined}><Rich text={x} /></li>
                              );
                            })}
                          </ul>
                        </section>
                      )}

                      {f.pieges?.length > 0 && (
                        <section className="mc-pieges rounded-[20px] px-4 sm:px-5 py-4" style={{ background: 'rgba(217,119,6,.07)', border: '1px solid rgba(217,119,6,.2)' }}>
                          <h3 className="mc-h !mb-2.5 inline-flex items-center gap-1.5" style={{ color: '#b45309' }}><Icon d={I.warn} size={14} /> Pi&egrave;ges &agrave; &eacute;viter</h3>
                          <ul className="m-0 p-0 list-none flex flex-col gap-2">
                            {f.pieges.map((x, k) => (
                              <li key={k} className="flex gap-2.5 text-[14px] leading-relaxed text-[#3b2a12]">
                                <span className="w-5 h-5 mt-[.15em] shrink-0 rounded-full grid place-items-center text-[11px] font-black text-white" style={{ background: '#d97706' }}>!</span>
                                <span><Rich text={x} /></span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <p className="m-0 px-2 text-[12px] text-[#8a8a93]">Fiches r&eacute;dig&eacute;es automatiquement &agrave; partir de ton cours. En cas de doute, ton cours fait foi.</p>
          </div>
        </div>
      )}

      {/* Liste des fiches en feuille (mobile) */}
      {listOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end lg:hidden" style={{ background: 'rgba(15,16,32,0.4)' }} onClick={() => setListOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Fiches du cours" onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[78vh] rounded-t-[28px] bg-white flex flex-col animate-[sheetUp_.22s_ease-out] text-[#0d0d0d]" style={{ boxShadow: '0 -20px 60px rgba(15,16,32,.2)' }}>
            <div className="px-5 pt-3 pb-3" style={{ borderBottom: '1px solid rgba(0,0,0,.06)' }}>
              <span className="block mx-auto mb-3 w-10 h-1 rounded-full bg-black/15" aria-hidden="true" />
              <div className="flex items-baseline justify-between">
                <p className="m-0 font-jakarta text-[19px] font-extrabold tracking-[-0.02em]">Fiches</p>
                <span className="text-[12.5px] font-bold" style={{ color: `rgb(${rgb})` }}>{done}/{total} r&eacute;dig&eacute;e{done > 1 ? 's' : ''}</span>
              </div>
            </div>
            <div className="p-2 pb-6 overflow-y-auto">{indexList}</div>
          </div>
        </div>,
        document.body,
      )}

      <style>{`
        .mc-fiches .mc-h { font-size: 11.5px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: rgb(var(--sj)); margin: 0 0 .85rem; }
        .mc-fiches strong { font-weight: 700; color: #0d0d0d; }
        .mc-fiches .mc-pieges strong { color: #92400e; }
        .mc-fiches .mf-anchor { scroll-margin-top: 24px; }
        @media (max-width: 1023px) { .mc-fiches .mf-anchor { scroll-margin-top: 140px; } }
        /* Mode test : la réponse est voilée jusqu'au toucher. */
        .mc-fiches .mf-hide { cursor: pointer; }
        .mc-fiches .mf-hide .mc-k, .mc-fiches .mf-hide.mc-chip, .mc-fiches .mf-hide .mf-def {
          color: transparent !important; border-radius: 6px; background: rgba(var(--sj), .13); box-decoration-break: clone; -webkit-box-decoration-break: clone;
          transition: background-color .15s;
        }
        .mc-fiches .mf-hide.mc-chip { background: rgba(var(--sj), .13) !important; }
        .mc-fiches .mf-hide:hover .mc-k, .mc-fiches .mf-hide:hover .mf-def, .mc-fiches .mf-hide.mc-chip:hover { background: rgba(var(--sj), .2) !important; }
        @keyframes sheetUp { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
      `}</style>
    </div>
  );
}
