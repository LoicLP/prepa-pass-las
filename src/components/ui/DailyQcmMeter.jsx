'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { FREE_DAILY_QCM } from '@/lib/promo';

/* Questions de QCM déjà utilisées aujourd'hui (plan gratuit).
   Même source et même date que la limite appliquée au lancement d'un QCM (QCMClient.startQuiz). */
export function useDailyQcm(userId, enabled, refreshKey) {
  const [used, setUsed] = useState(null);
  useEffect(() => {
    if (!enabled || !userId || !supabase) { setUsed(null); return; }
    let alive = true;
    const today = new Date().toISOString().split('T')[0];
    supabase.from('user_profiles').select('qcm_today_date, qcm_today_count').eq('id', userId).maybeSingle()
      .then(({ data }) => { if (alive) setUsed(data?.qcm_today_date === today ? (data.qcm_today_count || 0) : 0); })
      .catch(() => { if (alive) setUsed(0); });
    return () => { alive = false; };
  }, [userId, enabled, refreshKey]);
  return used;
}

/* Compteur « QCM du jour » des comptes gratuits. compact : une ligne, pour les en-têtes. */
export default function DailyQcmMeter({ used, compact = false }) {
  if (used == null) return null;
  const limit = FREE_DAILY_QCM;
  const n = Math.min(used, limit);
  const left = Math.max(0, limit - n);
  const done = left === 0;
  const rgb = done ? '225,29,72' : left <= 10 ? '217,119,6' : '79,70,229';
  const bar = (
    <div className="h-2 rounded-full overflow-hidden" style={{ background: `rgba(${rgb},.14)` }}>
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(n / limit) * 100}%`, background: `rgb(${rgb})` }} />
    </div>
  );

  if (compact) {
    return (
      <div className="flex items-center gap-3 rounded-[18px] bg-white/80 px-4 py-3" style={{ boxShadow: `inset 0 0 0 1px rgba(${rgb},.18)` }}>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-bold text-slate-800 whitespace-nowrap">QCM du jour</span>
            <span className="font-jakarta font-extrabold tabular-nums" style={{ color: `rgb(${rgb})` }}>{n}<span className="text-slate-400 font-bold">/{limit}</span></span>
          </div>
          <div className="mt-1.5">{bar}</div>
        </div>
        <Link href="/tarifs" className="shrink-0 whitespace-nowrap text-[12.5px] font-bold text-slate-500 hover:text-slate-900">{done ? 'Débloquer' : 'Illimité ?'}</Link>
      </div>
    );
  }

  return (
    <section aria-label="QCM du jour" className="rounded-[24px] bg-white px-5 py-4 md:px-6 flex flex-wrap items-center gap-x-6 gap-y-3" style={{ boxShadow: `inset 0 0 0 1px rgba(${rgb},.16)` }}>
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-[13px] grid place-items-center" style={{ background: `rgba(${rgb},.1)`, color: `rgb(${rgb})` }}>
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
        </span>
        <div>
          <p className="m-0 text-[13px] font-bold text-slate-500">QCM du jour</p>
          <p className="m-0 font-jakarta text-[24px] font-extrabold tracking-[-0.02em] leading-none tabular-nums text-slate-900">{n}<span className="text-slate-400 text-[17px]"> / {limit}</span></p>
        </div>
      </div>
      <div className="flex-[1_1_220px] min-w-0">
        {bar}
        <p className="m-0 mt-2 text-[13px] text-slate-500">
          {done
            ? <><strong className="text-slate-800">Tes {limit} QCM du jour sont faits.</strong> Reviens demain, ou passe en Premium pour continuer.</>
            : <>Il t&rsquo;en reste <strong className="text-slate-800">{left}</strong> aujourd&rsquo;hui avec le plan gratuit.</>}
        </p>
      </div>
      <Link href="/tarifs" className="shrink-0 h-10 px-4 rounded-full bg-[#141414] text-white text-[13px] font-bold grid place-items-center hover:bg-black/80 transition-colors">
        {done ? 'Passer en Premium' : 'QCM illimités'}
      </Link>
    </section>
  );
}
