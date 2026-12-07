'use client';

import { useState } from 'react';

/* Les 3 étapes « Mes cours » de l'accueil. Au survol (ou au tap sur mobile),
   un panneau « Dans le détail » monte sur la carte et liste ce que fait l'étape. */
export default function CoursSteps({ steps }) {
  const [open, setOpen] = useState(null);

  return (
    <div className="mt-12 grid md:grid-cols-3 gap-4 md:gap-5">
      {steps.map((step, i) => {
        const isOpen = open === i;
        const c = step.detail.c;
        return (
          <div
            key={step.n}
            data-reveal="scale"
            data-reveal-delay={i + 1}
            data-open={isOpen}
            onClick={() => setOpen(isOpen ? null : i)}
            className="group relative rounded-[28px] bg-white p-3 flex flex-col overflow-hidden cursor-pointer md:cursor-default"
            style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.07)' }}
          >
            <div className="rounded-[20px] p-4 h-[248px] overflow-hidden transition-transform duration-500 ease-out group-hover:scale-[0.97] group-data-[open=true]:scale-[0.97]" style={{ background: 'linear-gradient(rgba(124,58,237,.07),rgba(124,58,237,.07)), hsl(0 0% 96%)' }} aria-hidden="true">{step.mock}</div>
            <div className="px-3 pt-5 pb-3 flex-1 flex flex-col">
              <p className="m-0 flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#141414] text-white text-[12.5px] font-bold grid place-items-center shrink-0">{step.n}</span>
                <span className="font-jakarta text-[19px] font-extrabold tracking-[-0.02em] text-slate-900">{step.t}</span>
              </p>
              <p className="m-0 mt-2.5 text-[14.5px] text-slate-500 leading-relaxed">{step.d}</p>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : i); }}
                className="mt-auto pt-4 self-start inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-900"
              >
                Dans le détail
                <span className="w-5 h-5 rounded-full bg-slate-100 grid place-items-center" aria-hidden="true">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                </span>
              </button>
            </div>

            {/* Panneau « Dans le détail » */}
            <div
              className="absolute inset-3 rounded-[20px] p-5 flex flex-col overflow-y-auto scrollbar-hide translate-y-[calc(100%+16px)] opacity-0 transition-all duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:translate-y-0 group-hover:opacity-100 group-data-[open=true]:translate-y-0 group-data-[open=true]:opacity-100"
              style={{ background: `linear-gradient(${c}14, ${c}14), #fff`, boxShadow: `inset 0 0 0 1px ${c}33` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em]" style={{ color: c }}>{step.detail.k}</p>
                  <p className="m-0 mt-1.5 font-jakarta text-[18px] font-extrabold tracking-[-0.02em] leading-snug text-slate-900">{step.detail.t}</p>
                </div>
                <span className="md:hidden w-8 h-8 rounded-full bg-white grid place-items-center shrink-0" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }} aria-hidden="true">
                  <svg className="w-3.5 h-3.5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                </span>
              </div>
              <ul className="m-0 p-0 mt-4 flex flex-col gap-2.5 lg:gap-3 list-none">
                {step.detail.items.map(([b, d], j) => (
                  <li
                    key={b}
                    className="flex gap-2.5 text-[13px] lg:text-[14px] leading-relaxed text-slate-600 opacity-0 translate-y-2 transition-all duration-500 group-hover:opacity-100 group-hover:translate-y-0 group-data-[open=true]:opacity-100 group-data-[open=true]:translate-y-0"
                    style={{ transitionDelay: `${120 + j * 70}ms` }}
                  >
                    <svg className="w-4 h-4 mt-[3px] shrink-0" style={{ color: c }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
                    <span><strong className="text-slate-900 font-semibold">{b}</strong>{' '}{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </div>
  );
}
