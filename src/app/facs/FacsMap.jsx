'use client';

import { useState } from 'react';
import Link from 'next/link';

/* Carte de France stylisée : un point par faculté, placé à ses vraies coordonnées,
   coloré selon sa région. Paris (5 facs) et Lyon (2) sont regroupés en bulles
   qui mènent à la liste de leur région. Outre-mer en encarts. */

const W = 600, H = 580;
const px = (lon, lat) => [Math.round((lon + 5.3) * 40.02), Math.round((51.2 - lat) * 58)];

const COORDS = {
  lille: [3.06, 50.63], amiens: [2.3, 49.89], reims: [4.03, 49.26], nancy: [6.18, 48.69], strasbourg: [7.75, 48.58],
  dijon: [5.04, 47.32], besancon: [6.02, 47.24], nantes: [-1.55, 47.22], rennes: [-1.68, 48.11], brest: [-4.49, 48.39],
  angers: [-0.55, 47.47], tours: [0.69, 47.39], rouen: [1.1, 49.44], caen: [-0.37, 49.18], poitiers: [0.34, 46.58],
  bordeaux: [-0.58, 44.84], toulouse: [1.44, 43.6], limoges: [1.26, 45.83], montpellier: [3.88, 43.61],
  'saint-etienne': [4.39, 45.44], grenoble: [5.72, 45.19], clermont: [3.09, 45.78], marseille: [5.37, 43.3], nice: [7.26, 43.7],
};
const CLUSTERS = [
  { id: 'paris', label: 'Paris & Île-de-France', at: [2.35, 48.86], region: 'idf', ids: ['paris-cite', 'sorbonne', 'paris-saclay', 'upec', 'versailles'] },
  { id: 'lyon', label: 'Lyon', at: [4.84, 45.76], region: 'sud-est', ids: ['lyon-est', 'lyon-sud'] },
];
const INSETS = [
  { id: 'antilles', label: 'Antilles', x: 14, y: 476 },
  { id: 'reunion', label: 'La Réunion', x: 136, y: 476 },
];

const MAINLAND = [
  [2.55, 51.08], [1.6, 50.9], [1.58, 50.2], [1.0, 49.95], [0.2, 49.72], [0.1, 49.42], [-0.2, 49.3], [-1.1, 49.38], [-1.25, 49.7],
  [-1.95, 49.7], [-1.6, 49.2], [-1.55, 48.65], [-2.0, 48.65], [-2.8, 48.52], [-3.5, 48.85], [-4.5, 48.65], [-4.78, 48.35],
  [-4.3, 48.12], [-4.72, 47.97], [-4.2, 47.8], [-3.4, 47.7], [-2.8, 47.5], [-2.2, 47.25], [-2.1, 46.85], [-1.8, 46.5],
  [-1.2, 46.15], [-1.1, 45.6], [-1.25, 45.0], [-1.25, 44.3], [-1.45, 43.55], [-1.75, 43.35], [-1.0, 43.05], [0.0, 42.75],
  [1.0, 42.6], [1.75, 42.5], [2.6, 42.4], [3.17, 42.45], [3.05, 43.0], [3.5, 43.28], [4.1, 43.55], [4.8, 43.35], [5.35, 43.25],
  [6.0, 43.08], [6.7, 43.25], [7.25, 43.68], [7.5, 43.78], [7.65, 44.15], [6.9, 44.4], [7.0, 45.0], [6.8, 45.8], [6.1, 46.15],
  [6.1, 46.6], [6.9, 47.3], [7.55, 47.55], [7.6, 48.1], [8.2, 48.95], [7.5, 49.15], [6.7, 49.2], [6.0, 49.45], [5.4, 49.6],
  [4.85, 50.15], [4.2, 49.95], [3.6, 50.4], [2.95, 50.75],
];
const CORSICA = [[9.4, 43.0], [9.55, 42.6], [9.4, 41.4], [9.15, 41.38], [8.6, 41.9], [8.7, 42.55], [9.3, 42.7]];
const path = (pts) => 'M' + pts.map((p) => px(...p).join(',')).join('L') + 'Z';

export default function FacsMap({ facs, regions, matches }) {
  const [hover, setHover] = useState(null);
  const [activeRegion, setActiveRegion] = useState(null);
  const color = Object.fromEntries(regions.map((r) => [r.id, r.color]));
  const byId = Object.fromEntries(facs.map((f) => [f.id, f]));
  const counts = Object.fromEntries(regions.map((r) => [r.id, facs.filter((f) => f.region === r.id).length]));
  const dim = (region, ids) => (activeRegion && activeRegion !== region) || (matches && !ids.some((id) => matches.has(id)));

  const points = [
    ...Object.entries(COORDS).filter(([id]) => byId[id]).map(([id, c]) => ({ key: id, ids: [id], at: px(...c), region: byId[id].region, href: `/facs/${id}`, title: byId[id].short, sub: byId[id].city })),
    ...CLUSTERS.map((c) => ({ key: c.id, ids: c.ids, at: px(...c.at), region: c.region, href: `#region-${c.region}`, title: c.label, sub: c.ids.map((id) => byId[id]?.short).filter(Boolean).join(' · '), n: c.ids.length })),
    ...INSETS.filter((i) => byId[i.id]).map((i) => ({ key: i.id, ids: [i.id], at: [i.x + 50, i.y + 52], region: byId[i.id].region, href: `/facs/${i.id}`, title: byId[i.id].short, sub: byId[i.id].city })),
  ];
  const tip = points.find((p) => p.key === hover);

  return (
    <div className="rounded-[28px] p-3 grid lg:grid-cols-[1fr_280px] gap-3" style={{ background: 'linear-gradient(140deg, rgba(79,70,229,.08), rgba(8,145,178,.07) 60%, rgba(5,150,105,.06))', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.12)' }}>
      {/* Carte */}
      <div className="relative rounded-[22px] bg-white/70 p-2 sm:p-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[520px] mx-auto block" role="img" aria-label="Carte des facultés de médecine en France">
          <defs>
            <pattern id="facs-dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.1" fill="rgba(79,70,229,.16)" /></pattern>
          </defs>
          <path d={path(MAINLAND)} fill="url(#facs-dots)" stroke="rgba(79,70,229,.35)" strokeWidth="2" strokeLinejoin="round" />
          <path d={path(MAINLAND)} fill="rgba(79,70,229,.05)" />
          <path d={path(CORSICA)} fill="url(#facs-dots)" stroke="rgba(79,70,229,.35)" strokeWidth="2" strokeLinejoin="round" />

          {INSETS.map((i) => (
            <g key={i.id}>
              <rect x={i.x} y={i.y} width="110" height="90" rx="16" fill="#fff" stroke="rgba(124,58,237,.25)" strokeDasharray="4 4" />
              <text x={i.x + 55} y={i.y + 22} textAnchor="middle" fontSize="13" fontWeight="700" fill="#7c3aed">{i.label}</text>
            </g>
          ))}

          {points.map((p) => {
            const c = color[p.region] || '#4f46e5';
            const isHover = hover === p.key;
            const faded = dim(p.region, p.ids);
            const r = p.n ? 15 : 8;
            return (
              <Link key={p.key} href={p.href} aria-label={`${p.title}${p.sub ? ` — ${p.sub}` : ''}`}
                onMouseEnter={() => setHover(p.key)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(p.key)} onBlur={() => setHover(null)}>
                <g style={{ opacity: faded ? 0.2 : 1, transition: 'opacity .25s' }}>
                  <circle cx={p.at[0]} cy={p.at[1]} r={r + 9} fill={c} opacity={isHover ? 0.22 : 0.12} style={{ transition: 'opacity .2s' }} />
                  <circle cx={p.at[0]} cy={p.at[1]} r={isHover ? r + 2 : r} fill={c} stroke="#fff" strokeWidth="3" style={{ transition: 'r .2s' }} />
                  {p.n && <text x={p.at[0]} y={p.at[1] + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff" style={{ pointerEvents: 'none' }}>{p.n}</text>}
                  <circle cx={p.at[0]} cy={p.at[1]} r={r + 12} fill="transparent" />
                </g>
              </Link>
            );
          })}
        </svg>

        {tip && (
          <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-[14px] bg-[#141414] text-white px-3 py-2 shadow-lg max-w-[240px]"
            style={{ left: `calc(${(tip.at[0] / W) * 100}% )`, top: `calc(${(tip.at[1] / H) * 100}% - 14px)` }}>
            <p className="m-0 text-[13px] font-bold leading-tight">{tip.title}</p>
            {tip.sub && <p className="m-0 mt-0.5 text-[11.5px] text-white/60 leading-snug">{tip.sub}</p>}
          </div>
        )}
      </div>

      {/* Légende par région */}
      <div className="rounded-[22px] bg-white p-5 flex flex-col">
        <p className="m-0 font-jakarta text-[18px] font-extrabold tracking-[-0.02em] text-slate-900">Trouve ta fac sur la carte</p>
        <p className="m-0 mt-1 text-[13.5px] text-slate-500 leading-snug"><span className="hidden md:inline">Survole</span><span className="md:hidden">Touche</span> un point, ou choisis ta région.</p>
        <ul className="m-0 p-0 mt-4 list-none flex flex-wrap lg:flex-col gap-1.5">
          {regions.map((r) => (
            <li key={r.id}>
              <a href={`#region-${r.id}`} onMouseEnter={() => setActiveRegion(r.id)} onMouseLeave={() => setActiveRegion(null)} onFocus={() => setActiveRegion(r.id)} onBlur={() => setActiveRegion(null)}
                className="flex items-center gap-2 lg:gap-2.5 rounded-full lg:rounded-[12px] px-3 py-1.5 lg:py-2 text-[13.5px] font-semibold text-slate-700 transition-colors"
                style={activeRegion === r.id ? { background: `${r.color}14`, color: r.color } : { background: `${r.color}0d` }}>
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color }} />
                <span className="lg:flex-1 min-w-0">{r.name}</span>
                <span className="text-[12px] font-bold" style={{ color: r.color }}>{counts[r.id]}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
