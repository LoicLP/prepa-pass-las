'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import FacsMap from './FacsMap';

/* Liste des facultés par région, avec recherche instantanée. Données pré-calculées côté serveur. */
const CONF_RGB = { officiel: '5,150,105', secondaire: '217,119,6', temoignage: '217,119,6' };
/* Monogramme de la ville (ou du nom court) pour la pastille colorée */
const mono = (f) => norm(f.city || f.short).replace(/[^a-z]/g, '').slice(0, 2).toUpperCase() || '?';
const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function FacsList({ facs, regions }) {
  const [q, setQ] = useState('');
  const nq = norm(q.trim());
  const groups = useMemo(() => regions.map((r) => ({
    ...r,
    items: facs.filter((f) => f.region === r.id && (!nq || norm(f.name).includes(nq) || norm(f.city).includes(nq) || norm(f.short).includes(nq))),
  })).filter((g) => g.items.length > 0), [facs, regions, nq]);
  const total = groups.reduce((a, g) => a + g.items.length, 0);

  const matches = useMemo(() => (nq ? new Set(groups.flatMap((g) => g.items.map((f) => f.id))) : null), [groups, nq]);

  return (
    <>
      <FacsMap facs={facs} regions={regions} matches={matches} />

      <label className="relative block max-w-xl mt-10">
        <span className="sr-only">Chercher une faculté</span>
        <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ta fac ou ta ville…"
          className="w-full h-[52px] pl-11 pr-4 rounded-full bg-white text-[15px] text-slate-900 placeholder-slate-400 outline-none ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-slate-900 transition-shadow" />
      </label>

      {total === 0 ? (
        <p className="mt-10 text-slate-500">Aucune faculté ne correspond. Essaie le nom de la ville.</p>
      ) : (
        <div className="mt-10 space-y-10">
          {groups.map((g) => (
            <section key={g.id} id={`region-${g.id}`} className="scroll-mt-28">
              <h2 className="m-0 mb-3 flex items-center gap-2.5 font-jakarta text-[18px] font-extrabold tracking-[-0.015em] text-slate-900">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} aria-hidden="true" />
                {g.name}<span className="text-[13px] font-bold" style={{ color: g.color }}>{g.items.length}</span>
              </h2>
              <ul className="rounded-[22px] divide-y md:grid md:grid-cols-2 md:divide-y-0 overflow-hidden" style={{ background: `linear-gradient(${g.color}0a, ${g.color}0a), #fff`, boxShadow: `inset 0 0 0 1px ${g.color}26` }}>
                {g.items.map((f, i) => (
                  <li key={f.id} className={`${i >= 2 ? 'md:border-t' : ''} ${i % 2 === 0 ? 'md:border-r' : ''}`} style={{ borderColor: `${g.color}1f` }}>
                    <Link href={`/facs/${f.id}`} className="group flex items-center gap-3.5 px-4 sm:px-5 py-4 hover:bg-white/80 transition-colors" style={{ '--rc': g.color }}>
                      <span className="w-10 h-10 rounded-[12px] grid place-items-center shrink-0 text-[13px] font-extrabold tracking-[0.02em] transition-transform group-hover:scale-105" style={{ background: `${g.color}1a`, color: g.color }} aria-hidden="true">{mono(f)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-[15px] text-slate-900 truncate">{f.short}</span>
                        <span className="mt-0.5 flex flex-col sm:flex-row sm:items-center gap-x-1.5 gap-y-0.5 text-[13px] text-slate-500 min-w-0">
                          <span className="truncate">{f.city ? `${f.city} · ` : ''}{f.voie}</span>
                          <span className="hidden sm:inline text-slate-300">·</span>
                          {f.bareme ? (
                            <span className="self-start sm:self-auto inline-flex items-center gap-1.5 min-w-0 max-w-full px-2 py-0.5 rounded-full text-[12px] font-semibold" title={f.confLabel}
                              style={CONF_RGB[f.conf] ? { background: `rgba(${CONF_RGB[f.conf]},.09)`, color: `rgb(${CONF_RGB[f.conf]})` } : { background: '#f1f5f9', color: '#64748b' }}>
                              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: CONF_RGB[f.conf] ? `rgb(${CONF_RGB[f.conf]})` : '#cbd5e1' }} />
                              <span className="truncate">{f.bareme}</span>
                            </span>
                          ) : <span className="text-slate-400">barème non publié</span>}
                        </span>
                      </span>
                      <svg className="w-4 h-4 shrink-0 text-slate-300 group-hover:text-[color:var(--rc)] group-hover:translate-x-0.5 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
