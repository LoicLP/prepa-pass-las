'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { BLOG_ARTICLES } from '@/data/blog';

/* Teinte par catégorie (capsules, kicker) */
const CATEGORY_RGB = {
  'Orientation': '37,99,235',
  'Méthodologie': '124,58,237',
  'Conseils': '5,150,105',
  'Bien-être': '219,39,119',
  'Actualités': '217,119,6',
};
const rgbFor = (category) => CATEGORY_RGB[category] || '79,70,229';

const formatDate = (d) =>
  new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

const Arrow = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
  </svg>
);

function Meta({ a, className = '' }) {
  return (
    <p className={`m-0 text-[13px] text-slate-400 ${className}`}>
      {formatDate(a.date)}{a.readingTime ? ` · ${a.readingTime} min de lecture` : ''}
    </p>
  );
}

export default function BlogPage() {
  const [currentFilter, setCurrentFilter] = useState('all');

  const categories = [...new Set(BLOG_ARTICLES.map(a => a.category))];
  const countFor = (cat) => BLOG_ARTICLES.filter(a => a.category === cat).length;

  /* Tri par date décroissante ; le plus récent devient l'article à la une */
  const sorted = useMemo(
    () => [...BLOG_ARTICLES].sort((a, b) => new Date(b.date) - new Date(a.date)),
    []
  );
  const showFeatured = currentFilter === 'all';
  const featured = sorted[0];
  const gridArticles = showFeatured
    ? sorted.slice(1)
    : sorted.filter(a => a.category === currentFilter);
  const fRgb = rgbFor(featured?.category);

  return (
    <section className="pt-28 pb-16 md:pt-36 md:pb-24 bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        {/* ====== EN-TÊTE ====== */}
        <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Blog</p>
        <h1 className="mt-3 font-jakarta text-[36px] md:text-[54px] font-extrabold tracking-[-0.035em] leading-[1.04] text-slate-900 max-w-3xl">
          De quoi aborder ta première année avec un coup d&apos;avance.
        </h1>
        <p className="mt-4 text-[17px] text-slate-500 leading-relaxed max-w-2xl">
          Choix du parcours, méthodes de travail, gestion du stress et actualités de la réforme.
        </p>

        {/* ====== FILTRES ====== */}
        <div className="mt-8 flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
          <button
            onClick={() => setCurrentFilter('all')}
            className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13.5px] font-bold transition-colors ${currentFilter === 'all' ? 'bg-[#141414] text-white' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:ring-slate-400'}`}
          >
            Tous
            <span className={`text-[11.5px] font-semibold ${currentFilter === 'all' ? 'text-white/60' : 'text-slate-400'}`}>{BLOG_ARTICLES.length}</span>
          </button>
          {categories.map((cat) => {
            const active = currentFilter === cat;
            const rgb = rgbFor(cat);
            return (
              <button
                key={cat}
                onClick={() => setCurrentFilter(cat)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13.5px] font-bold transition-colors ${active ? 'bg-[#141414] text-white' : ''}`}
                style={active ? undefined : { background: `rgba(${rgb},.08)`, color: `rgb(${rgb})` }}
              >
                {cat}
                <span className={`text-[11.5px] font-semibold ${active ? 'text-white/60' : 'opacity-60'}`}>{countFor(cat)}</span>
              </button>
            );
          })}
        </div>

        {/* ====== ARTICLE À LA UNE ====== */}
        {showFeatured && featured && (
          <Link
            href={`/blog/${featured.slug}`}
            className="group mt-8 block rounded-[28px] p-6 md:p-10 transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(15,23,42,0.35)]"
            style={{ background: `linear-gradient(rgba(${fRgb},.07),rgba(${fRgb},.07)), #fff`, boxShadow: `inset 0 0 0 1px rgba(${fRgb},.16)` }}
          >
            <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${fRgb})` }}>
              À la une · {featured.category}
            </p>
            <h2 className="mt-3 font-jakarta text-[26px] md:text-[36px] font-extrabold tracking-[-0.03em] leading-[1.1] text-slate-900 max-w-3xl">
              {featured.title}
            </h2>
            <p className="mt-4 text-[16px] text-slate-600 leading-relaxed line-clamp-3 max-w-2xl">{featured.summary}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <span className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-[#141414] text-white text-[14px] font-bold">
                Lire l&apos;article <Arrow className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
              <Meta a={featured} />
            </div>
          </Link>
        )}

        {/* ====== ARTICLES ====== */}
        {gridArticles.length === 0 ? (
          <p className="mt-10 text-slate-500">Aucun article dans cette catégorie pour le moment.</p>
        ) : (
          <div className="mt-4 grid md:grid-cols-2 gap-4">
            {gridArticles.map((a) => {
              const rgb = rgbFor(a.category);
              return (
                <Link
                  key={a.id}
                  href={`/blog/${a.slug}`}
                  className="group flex flex-col rounded-[24px] bg-white p-6 ring-1 ring-inset ring-slate-200/80 hover:ring-slate-300 hover:shadow-[0_12px_28px_-18px_rgba(15,23,42,0.3)] transition-all"
                >
                  <article className="flex flex-col flex-1">
                    <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.07em]" style={{ color: `rgb(${rgb})` }}>{a.category}</p>
                    <h2 className="mt-2 font-jakarta text-[19px] font-extrabold tracking-[-0.015em] leading-snug text-slate-900">{a.title}</h2>
                    <p className="mt-2 text-[14.5px] text-slate-500 leading-relaxed line-clamp-2">{a.summary}</p>
                    <div className="mt-auto pt-5 flex items-center justify-between gap-3">
                      <Meta a={a} />
                      <Arrow className="w-4 h-4 shrink-0 text-slate-300 group-hover:text-slate-900 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </article>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
