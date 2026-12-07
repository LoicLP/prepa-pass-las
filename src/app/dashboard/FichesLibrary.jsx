'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { SUBJECT_ICONS } from '@/data/constants';

/* Page « Fiches et cours disponibles », variante bristol : même langage que l'accueil
   (HomeOverview), mais la matière choisie devient une grande capsule teintée de sa couleur,
   et chaque fiche y est une mini-fiche bristol (bandeau de couleur, papier crème, marge rouge). */

/* Logo de la matière (mêmes icônes que sur le reste du site), en blanc dans la pastille colorée */
function SubjectLogo({ id, size = 16 }) {
  const d = SUBJECT_ICONS[id]?.path;
  if (!d) return null;
  return (
    <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

const ACCENT_HEX = {
  indigo: '#4f46e5', primary: '#4f46e5', emerald: '#059669', violet: '#7c3aed', cyan: '#0891b2',
  amber: '#d97706', rose: '#e11d48', sky: '#0284c7', teal: '#0d9488', fuchsia: '#c026d3',
};
const ABBR = { anatomie: 'AN', chimie: 'CH', biocell: 'BC', biostats: 'BS', biophysique: 'BP', ssh: 'SH', physiologie: 'PH', medicament: 'MÉ', histo: 'HE' };
const SHORT = { chimie: 'Chimie', biocell: 'Biocell', biostats: 'Biostats', ssh: 'SSH', physiologie: 'Physio', histo: 'Histo-embryo' };
const PAGE = 9;
const PER_GROUP = 3; // fiches montrées par matière sur « Tout »
const ALL_RGB = '124,58,237';
const SEARCH_RGB = '20,20,20';

const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function FichesLibrary({
  fiches, subjects, readIds, readingTime,
  currentSubject, onSubject, search, onSearch,
  onOpen, onOpenCours, isEssentiel,
}) {
  const [seg, setSeg] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const [openGroups, setOpenGroups] = useState(() => new Set()); // matières dépliées sur « Tout »
  const toggleGroup = (id) => setOpenGroups((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  useEffect(() => { setLimit(PAGE); }, [currentSubject, search, seg]);
  useEffect(() => { setSeg('all'); }, [currentSubject]);

  const meta = useMemo(() => {
    const m = {};
    subjects.forEach((s) => {
      const hex = ACCENT_HEX[s.color] || ACCENT_HEX.primary;
      m[s.id] = { ...s, rgb: rgbOf(hex), abbr: ABBR[s.id] || s.name.slice(0, 2).toUpperCase(), total: 0, read: 0, list: [] };
    });
    fiches.forEach((f) => { const s = m[f.subject]; if (!s) return; s.total++; s.list.push(f); if (readIds.has(f.id)) s.read++; });
    return m;
  }, [subjects, fiches, readIds]);

  // « Tout » ou une matière.
  const total = fiches.length;
  const readTotal = fiches.filter((f) => readIds.has(f.id)).length;
  const subjId = meta[currentSubject] ? currentSubject : 'all';
  const isAll = subjId === 'all';
  const cur = isAll
    ? { id: 'all', name: 'Toutes les matières', abbr: '✦', rgb: ALL_RGB, total, read: readTotal, list: subjects.flatMap((s) => meta[s.id]?.list || []) }
    : meta[subjId];
  const q = norm(search.trim());
  const searching = q.length > 0;

  // En recherche : toutes les matières. Sinon : la matière ouverte. Numéro = rang dans sa matière.
  const cards = useMemo(() => {
    const pool = searching ? subjects.flatMap((s) => meta[s.id].list) : (cur?.list || []);
    return pool
      .filter((f) => seg === 'all' || (seg === 'done' ? readIds.has(f.id) : !readIds.has(f.id)))
      .filter((f) => !searching || norm(`${f.title} ${f.summary}`).includes(q))
      .map((f) => ({ f, m: meta[f.subject], n: meta[f.subject].list.indexOf(f) + 1 }));
  }, [searching, q, subjects, meta, cur, seg, readIds]);

  if (!cur) return null;
  const shown = searching ? cards.slice(0, limit) : cards; // matière choisie : toutes ses fiches d’un coup
  const rgb = searching ? SEARCH_RGB : cur.rgb;
  const [nameA, nameB] = isAll ? ['Toutes les', 'matières'] : cur.name.includes(' / ') ? [cur.name.split(' / ')[0] + ' /', cur.name.split(' / ')[1]] : [cur.name, ''];
  const nameColor = isAll ? '#7c3aed' : `rgb(${cur.rgb})`;
  const tag = (m, n) => (searching || isAll) ? `${m.name.toUpperCase()} · ${String(n).padStart(2, '0')}` : `FICHE ${String(n).padStart(2, '0')}`;
  const tabs = [{ id: 'all', name: 'Tout', full: 'Toutes les matières', rgb: ALL_RGB, read: readTotal, total }]
    .concat(subjects.map((s) => ({ id: s.id, name: SHORT[s.id] || s.name, full: s.name, rgb: meta[s.id].rgb, read: meta[s.id].read, total: meta[s.id].total })));

  const grouped = isAll && !searching;
  const de = (name) => (/^[aeiouyàâéèêîïôûh]/i.test(name) ? 'd’' : 'de ');
  const groups = grouped
    ? subjects.map((s) => ({ m: meta[s.id], items: cards.filter((c) => c.m.id === s.id) })).filter((g) => g.items.length)
    : [];

  // Une fiche = un mini-bristol. `label` : texte du bandeau.
  const renderCard = ({ f, m, n }, label) => {
    const read = readIds.has(f.id);
    return (
      <article key={f.id} role="button" tabIndex={0} onClick={() => onOpen(f)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(f); } }}
        className="group relative rounded-[14px] overflow-hidden flex flex-col cursor-pointer transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:-rotate-[0.6deg] hover:shadow-[0_1px_0_#fff_inset,0_28px_44px_-24px_rgba(66,50,10,.5),0_2px_6px_rgba(66,50,10,.08)]"
        style={{ background: '#fffdf6', boxShadow: '0 1px 0 #fff inset, 0 18px 34px -24px rgba(66,50,10,.45), 0 2px 6px rgba(66,50,10,.06)' }}>
        <div className="h-[30px] pl-[38px] pr-3 flex items-center justify-between text-white text-[10px] font-extrabold tracking-[.1em]" style={{ background: `rgb(${m.rgb})`, opacity: read ? 0.75 : 1 }}>
          <span className="truncate">{label}</span>
          {read && (
            <span className="inline-flex items-center gap-1 h-[18px] px-[7px] rounded-full bg-white/95 text-[10px] font-extrabold tracking-normal" style={{ color: '#047857' }}>
              <svg width="10" height="10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>Lue
            </span>
          )}
        </div>
        <span aria-hidden="true" className="absolute left-[26px] top-[30px] bottom-0 w-[1.5px]" style={{ background: '#f2b8b8' }} />
        <div className="flex-1 pt-2.5 pr-[18px] pl-[38px] flex flex-col" style={{ backgroundImage: 'repeating-linear-gradient(transparent 0, transparent 23px, #ebe6d6 23px, #ebe6d6 24px)', backgroundPosition: '0 9px' }}>
          <h3 className="m-0 font-jakarta text-base font-extrabold tracking-[-0.01em] leading-6 text-[#0f1020]">{f.title}</h3>
          <p className="m-0 text-[13px] leading-6 text-[#5f5d52] line-clamp-2 min-h-[48px]">{f.summary}</p>
        </div>
        <div className="pt-2.5 pb-3 pr-3.5 pl-[38px] flex items-center gap-2" style={{ background: '#fffdf6', borderTop: '1px dashed #ebe6d6' }}>
          <span className="text-xs font-semibold" style={{ color: '#8a8775' }}>{readingTime(f.content)} min</span>
          <span className="flex-1" />
          {isEssentiel ? (
            <button type="button" onClick={(e) => { e.stopPropagation(); onOpenCours(f); }}
              className="h-8 px-3 rounded-full inline-flex items-center text-[12.5px] font-bold hover:brightness-95"
              style={{ background: tint(m.rgb, 0.10), boxShadow: `inset 0 0 0 1px rgba(${m.rgb},.16)` }}>Cours</button>
          ) : (
            <Link href="/tarifs" onClick={(e) => e.stopPropagation()}
              className="h-8 px-3 rounded-full inline-flex items-center text-[12.5px] font-bold"
              style={{ background: '#fdf4e2', color: '#78350f', boxShadow: 'inset 0 0 0 1px #f4dcb0' }}>Cours · Premium</Link>
          )}
          <span className="h-8 px-3 rounded-full bg-[#141414] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 group-hover:bg-black/80 transition-colors">
            {read ? 'Relire' : 'Lire'}
            <svg className="transition-transform group-hover:translate-x-[3px]" width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-[1000px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]">
      {/* En-tête : titre à gauche, recherche en pastille à droite */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-medium text-[#6b6b73] m-0">{total} fiches · {subjects.length} matières · {readTotal} lue{readTotal > 1 ? 's' : ''}</p>
          <h1 className="font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-tight m-0">
            Fiches et cours <span className="transition-colors duration-300" style={{ color: nameColor }}>disponibles</span>
          </h1>
        </div>
        <label className="flex items-center gap-2.5 w-full sm:w-[320px] h-14 px-5 rounded-full cursor-text transition-shadow focus-within:!shadow-[inset_0_0_0_2px_#7c3aed]"
          style={{ background: tint('124,58,237', 0.08), boxShadow: 'inset 0 0 0 1px rgba(124,58,237,.12)' }}>
          <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="#6b6b73" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.2-5.2m0 0A7.5 7.5 0 1 0 5.2 5.2a7.5 7.5 0 0 0 10.6 10.6Z" /></svg>
          <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Chercher une notion, ex. Krebs" aria-label="Chercher une fiche"
            className="flex-1 min-w-0 border-0 bg-transparent outline-none text-[14.5px] font-medium placeholder:text-[#8a8a93] [&::-webkit-search-cancel-button]:hidden" />
          {search && <button type="button" onClick={() => onSearch('')} aria-label="Effacer la recherche" className="text-[#6b6b73] hover:text-[#0d0d0d] text-lg leading-none">×</button>}
        </label>
      </div>

      {/* Menu des matières : un rail unique ; l'onglet actif devient une pastille blanche,
          la progression est un petit anneau à la couleur de la matière */}
      <nav aria-label="Matières" className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto [scrollbar-width:none]">
        <div className="inline-flex lg:flex lg:justify-between gap-0 p-1 rounded-full min-w-max lg:min-w-0 w-full" style={{ background: 'hsl(0 0% 95%)', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.04)' }}>
          {tabs.map((t) => {
            const on = !searching && t.id === subjId;
            const pct = t.total ? t.read / t.total : 0;
            const C = 2 * Math.PI * 6;
            return (
              <button key={t.id} type="button" title={`${t.full} · ${t.read}/${t.total} lues`} aria-pressed={on}
                onClick={() => { if (searching) onSearch(''); onSubject(t.id); }}
                className={`shrink-0 h-10 pl-2 pr-2.5 rounded-full inline-flex items-center gap-[5px] text-[13px] font-bold transition-all ${on ? 'bg-white' : 'hover:bg-white/60'}`}
                style={on ? { boxShadow: `0 1px 0 rgba(0,0,0,.04), 0 10px 22px -16px rgba(${t.rgb},.9), inset 0 0 0 1px rgba(${t.rgb},.18)`, color: `rgb(${t.rgb})` } : { color: on ? undefined : '#45454d' }}>
                <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0 -rotate-90">
                  <circle cx="9" cy="9" r="6" fill="none" stroke={`rgba(${t.rgb},.18)`} strokeWidth="3" />
                  <circle cx="9" cy="9" r="6" fill="none" stroke={`rgb(${t.rgb})`} strokeWidth="3" strokeLinecap="round"
                    strokeDasharray={`${Math.max(pct * C, pct > 0 ? 2 : 0)} ${C}`} />
                </svg>
                <span className={on ? '' : 'text-[#0d0d0d]'}>{t.name}</span>
                {on && <span className="text-xs font-semibold opacity-60">{t.id === 'all' ? t.total : `${t.read}/${t.total}`}</span>}
              </button>
            );
          })}
        </div>
      </nav>

      {/* La matière : une grande capsule teintée, comme « À faire maintenant » sur l'accueil */}
      {!grouped && (
      <section aria-labelledby="fiches-subject" className="rounded-[28px] sm:rounded-[32px] overflow-hidden"
        style={{ background: tint(rgb, searching ? 0.05 : 0.10), boxShadow: `inset 0 0 0 1px rgba(${rgb},.12)` }}>
        <div className="px-5 pt-6 pb-5 sm:px-9 sm:pt-8 sm:pb-[26px] flex flex-wrap items-end justify-between gap-6">
          <div className="flex flex-col gap-3 min-w-0">
            <p className="m-0 inline-flex items-center gap-2.5 text-[13px] font-bold">
              <span className="w-[30px] h-[30px] rounded-[9px] grid place-items-center text-white font-jakarta text-[11px] font-extrabold" style={{ background: `rgb(${rgb})` }}>
                {searching
                  ? <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.2-5.2m0 0A7.5 7.5 0 1 0 5.2 5.2a7.5 7.5 0 0 0 10.6 10.6Z" /></svg>
                  : isAll ? <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" /></svg>
                  : <SubjectLogo id={cur.id} size={16} />}
              </span>
              {searching ? 'Recherche dans toutes les matières' : isAll ? `${total} fiches et leurs cours complets` : `${cur.total} fiches et leurs cours complets`}
            </p>
            <h2 id="fiches-subject" className="m-0 font-jakarta text-[28px] sm:text-[36px] font-extrabold tracking-[-0.035em] leading-[1.1]">
              {searching
                ? <>{cards.length} résultat{cards.length > 1 ? 's' : ''} <span className="text-[#6b6b73]">pour « {search.trim()} »</span></>
                : <>{nameA} {nameB && <span style={{ color: nameColor }}>{nameB}</span>}</>}
            </h2>
            {!searching && (
              <div className="flex items-center gap-3 text-sm text-[#45454d]">
                <span className="w-[140px] h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.08)' }}>
                  <span className="block h-1.5 rounded-full" style={{ width: `${cur.total ? (cur.read / cur.total) * 100 : 0}%`, background: isAll ? '#7c3aed' : `rgb(${cur.rgb})` }} />
                </span>
                <span><strong className="text-[#0d0d0d]">{cur.read} lue{cur.read > 1 ? 's' : ''}</strong> sur {cur.total} · {cur.total - cur.read} à lire</span>
              </div>
            )}
          </div>
          <div role="group" aria-label="Filtrer" className="flex gap-0.5 p-1 rounded-full bg-white/65" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' }}>
            {[['all', 'Toutes'], ['todo', 'À lire'], ['done', 'Lues']].map(([id, label]) => (
              <button key={id} type="button" onClick={() => setSeg(id)} aria-pressed={seg === id}
                className={`h-[34px] px-3.5 rounded-full text-[13px] font-bold transition-colors ${seg === id ? 'bg-[#141414] text-white' : 'text-[#6b6b73] hover:text-[#0d0d0d]'}`}>{label}</button>
            ))}
          </div>
        </div>

        {/* Les fiches : des mini-bristols (sur « Tout », elles sont rangées par matière plus bas) */}
        {!grouped && (shown.length === 0 ? (
          <p className="m-0 px-5 sm:px-9 pb-10 pt-2 text-center text-sm text-[#45454d]">
            {seg === 'done' && !searching ? 'Aucune fiche lue ici pour l’instant.' : 'Aucune fiche ne correspond. Essaie un autre mot, ou une autre matière.'}
          </p>
        ) : (
          <div className="px-4 sm:px-9 pt-1.5 pb-6 sm:pb-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px]">
            {shown.map((c) => renderCard(c, tag(c.m, c.n)))}
          </div>
        ))}
        {!grouped && cards.length > shown.length && (
          <div className="px-9 py-3.5 text-center" style={{ borderTop: `1px solid rgba(${rgb},.14)` }}>
            <button type="button" onClick={() => setLimit((l) => l + 18)} className="text-sm font-bold hover:opacity-70">
              Voir les {cards.length - shown.length} autres fiches{searching || isAll ? '' : ` ${de(cur.name)}${cur.name}`} →
            </button>
          </div>
        )}
      </section>
      )}

      {/* « Tout » : les matières à la suite, chacune dans sa capsule à sa couleur */}
      {grouped && (groups.length === 0 ? (
        <p className="m-0 py-6 text-center text-sm text-[#45454d]">{seg === 'done' ? 'Aucune fiche lue pour l’instant.' : 'Toutes les fiches sont lues. Bravo !'}</p>
      ) : groups.map(({ m, items }) => (
        <section key={m.id} aria-labelledby={`fiches-s-${m.id}`} className="rounded-[28px] sm:rounded-[32px] overflow-hidden"
          style={{ background: tint(m.rgb, 0.10), boxShadow: `inset 0 0 0 1px rgba(${m.rgb},.12)` }}>
          <div className="px-5 pt-5 pb-4 sm:px-9 sm:pt-7 sm:pb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 shrink-0 rounded-[11px] grid place-items-center text-white font-jakarta text-xs font-extrabold" style={{ background: `rgb(${m.rgb})` }}><SubjectLogo id={m.id} size={19} /></span>
              <div className="flex flex-col gap-1.5 min-w-0">
                <h2 id={`fiches-s-${m.id}`} className="m-0 font-jakarta text-[22px] sm:text-[26px] font-extrabold tracking-[-0.03em] leading-[1.1]">{m.name}</h2>
                <div className="flex items-center gap-2.5 text-[13px] text-[#45454d]">
                  <span className="w-[90px] h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.08)' }}>
                    <span className="block h-1.5 rounded-full" style={{ width: `${m.total ? (m.read / m.total) * 100 : 0}%`, background: `rgb(${m.rgb})` }} />
                  </span>
                  <span><strong className="text-[#0d0d0d]">{m.read}</strong> lue{m.read > 1 ? 's' : ''} sur {m.total}</span>
                </div>
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-9 pt-1 pb-6 sm:pb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px]">
            {(openGroups.has(m.id) ? items : items.slice(0, PER_GROUP)).map((c) => renderCard(c, `FICHE ${String(c.n).padStart(2, '0')}`))}
          </div>
          {items.length > PER_GROUP && (
            <div className="px-9 py-3.5 text-center" style={{ borderTop: `1px solid rgba(${m.rgb},.14)` }}>
              <button type="button" onClick={() => toggleGroup(m.id)} aria-expanded={openGroups.has(m.id)} className="text-sm font-bold hover:opacity-70">
                {openGroups.has(m.id) ? `Réduire ${m.name} ↑` : `Voir les ${items.length - PER_GROUP} autres fiches ${de(m.name)}${m.name} ↓`}
              </button>
            </div>
          )}
        </section>
      )))}
    </div>
  );
}
