'use client';
import { track } from '@/lib/track';

import { useState } from 'react';
import Link from 'next/link';
import { usePremium } from '@/contexts/PremiumContext';
import { useAuth } from '@/contexts/AuthContext';
import { PROMO, HEADLINE, isPromoActive, promoDaysLeft } from '@/lib/promo';

/* Page Tarifs : deux formules côte à côte (Découverte / Premium), le rythme de paiement
   se choisit d'un geste. Même langage que l'accueil : cartes blanches, carte noire, pastilles. */

const Check = ({ className = 'w-4 h-4' }) => (
  <svg className={`${className} shrink-0`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
);
const Cross = ({ className = 'w-4 h-4' }) => (
  <svg className={`${className} shrink-0`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
);
const Arrow = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
);

// Tarifs Premium (TTC). Annuel : 119,88 € (9,99 €/mois) au lieu de 12 × 19,99 € = 239,88 €, soit -50 %.
const PREMIUM_PRICING = {
  monthly: { display: '19,99', suffix: '/mois', note: 'Sans engagement, annulable à tout moment.' },
  yearly: { display: '9,99', suffix: '/mois', strike: '19,99', note: 'Facturé 119,88 € par an, soit 120 € d’économie.' },
};

const FREE_FEATURES = [
  [true, <><strong>50 QCM corrigés</strong>{' '}par jour</>],
  [true, <><strong>1 cours importé</strong>, avec ses QCM et ses fiches mémo</>],
  [true, <>Toutes les fiches de révision</>],
  [true, <>Tableau de bord, Pico et ta série</>],
  [true, <>Objectifs de la semaine</>],
  [false, <>Cours complets</>],
  [false, <>Examens blancs</>],
  [false, <>QCM illimités</>],
];

const PREMIUM_FEATURES = [
  <><strong>Jusqu&apos;à 70 cours importés</strong>, en photo ou en PDF</>,
  <><strong>QCM et fiches mémo</strong>{' '}tirés de tes cours</>,
  <><strong>QCM illimités</strong>{' '}sur les 9 UE</>,
  <><strong>Examens blancs</strong>{' '}chronométrés, notés sur 20</>,
  <>Pile « À consolider » de tes erreurs</>,
  <>Cours complets et fiches en PDF</>,
];

const FAQ = [
  ['Que comprend le plan gratuit ?', '50 QCM corrigés par jour, toutes les fiches de révision et un cours importé, sans limite de temps. Les cours complets, les examens blancs et les QCM illimités sont réservés à Premium.'],
  ['Le plan gratuit permet-il d’importer mes cours ?', 'Oui : tu peux importer un cours, et t’entraîner dessus avec ses QCM et ses fiches mémo. Ses QCM comptent dans tes 50 QCM du jour. Avec Premium, tu en gardes jusqu’à 70, et les QCM sont illimités.'],
  ['Puis-je passer du mensuel à l’annuel (et inversement) ?', 'Oui, à tout moment depuis « Gérer mon abonnement » dans ton tableau de bord. Le changement prend effet immédiatement et la facturation est ajustée au prorata.'],
  ['Y a-t-il un engagement de durée ?', 'Non, aucun engagement. Tu peux résilier en 2 clics depuis ton tableau de bord. Ton accès reste actif jusqu’à la fin de la période payée.'],
];

/* embedded : affichée dans le tableau de bord (section « Premium »), sans quitter l'espace élève. */
export default function TarifsPage({ embedded = false }) {
  const { tier, isLoaded } = usePremium();
  const { user, accessToken } = useAuth();
  // Évalué dès le rendu : évite d'afficher un instant le prix plein avant le prix promo
  const [promo] = useState(() => (isPromoActive() ? { days: promoDaysLeft() } : null));
  const [loadingPlan, setLoadingPlan] = useState(null);
  const [period, setPeriod] = useState('yearly');

  const handleSubscribe = async (plan, per) => {
    track('checkout_open', { plan, period: per, promo: !!promo, loggedIn: !!user });
    if (!user) {
      window.location.href = '/connexion?redirect=/tarifs';
      return;
    }
    setLoadingPlan(`${plan}-${per}`);
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
        body: JSON.stringify({ plan, period: per, from: embedded ? 'dashboard' : undefined }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else alert(data.error || 'Erreur lors de la création du paiement');
    } catch {
      alert('Erreur réseau, veuillez réessayer.');
    } finally {
      setLoadingPlan(null);
    }
  };

  const handlePortal = async () => {
    setLoadingPlan('portal');
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST', headers: { 'Authorization': `Bearer ${accessToken}` } });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {
      alert('Erreur réseau, veuillez réessayer.');
    } finally {
      setLoadingPlan(null);
    }
  };

  const isPaidTier = tier === 'essentiel' || tier === 'premium+';
  const pr = PREMIUM_PRICING[period];
  const loading = loadingPlan === `premium+-${period}`;

  return (
    <div className={embedded ? 'text-slate-900 rounded-[28px] bg-white overflow-hidden' : 'bg-white text-slate-900'}>
      {/* En-tête */}
      <section className={`${embedded ? 'pt-10 pb-8 md:pt-12' : 'pt-28 pb-10 md:pt-36 md:pb-12'} bg-gradient-to-b from-[#eef2ff] via-white to-white`}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">{embedded ? 'Premium' : 'Tarifs'}</p>
          {embedded ? (
            <h1 className="mt-3 font-jakarta text-[32px] sm:text-[42px] font-extrabold tracking-[-0.04em] leading-[1.06]">
              Passe à Premium,<br className="sm:hidden" /> révise sans limite.
            </h1>
          ) : (
          <h1 className="mt-3 font-jakarta text-[38px] sm:text-[52px] font-extrabold tracking-[-0.04em] leading-[1.04]">
            Gratuit pour commencer,<br className="sm:hidden" /> Premium pour tout.
          </h1>
          )}
          <p className="mt-5 text-[17px] text-slate-500 leading-relaxed max-w-xl mx-auto">
            Le plan gratuit te donne{' '}<strong className="text-slate-900">50 QCM corrigés par jour</strong>, sans carte bancaire. Premium se prend au mois ou à l&apos;année, sans engagement.
          </p>

          {promo && (
            <p className="mt-6 inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-full bg-[#141414] text-white pl-2 pr-5 py-2 text-[13.5px] font-semibold">
              <span className="rounded-full bg-amber-300 text-slate-900 px-3 py-1 text-[12px] font-extrabold">{PROMO.discountLabel}{' '}à vie</span>
              Dès {HEADLINE.perMonth} €/mois en annuel · jusqu&apos;au {PROMO.endsAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
            </p>
          )}

          {/* Rythme de paiement */}
          <div className="mt-8 inline-flex p-1 rounded-full bg-white" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.09)' }} role="group" aria-label="Rythme de paiement">
            {[['monthly', 'Mensuel'], ['yearly', 'Annuel']].map(([v, l]) => (
              <button key={v} onClick={() => setPeriod(v)} aria-pressed={period === v}
                className={`h-11 px-6 rounded-full text-[14px] font-bold inline-flex items-center gap-2 transition-colors ${period === v ? 'bg-[#141414] text-white' : 'text-slate-600 hover:text-slate-900'}`}>
                {l}
                {v === 'yearly' && <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-extrabold ${period === v ? 'bg-emerald-400 text-slate-900' : 'bg-emerald-100 text-emerald-700'}`}>-50 %</span>}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Formules */}
      <section id="formules" className={embedded ? 'pb-12' : 'pb-16 md:pb-20'}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 grid md:grid-cols-[0.85fr_1.15fr] gap-4 items-stretch">
          {/* Découverte */}
          <div className="rounded-[28px] bg-white p-7 sm:p-8 flex flex-col" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.09)' }}>
            <p className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em]">Découverte</p>
            <p className="m-0 mt-1 text-[14px] text-slate-500">Pour essayer, à ton rythme.</p>
            <p className="m-0 mt-6 font-jakarta text-[44px] font-extrabold tracking-[-0.04em] leading-none">0 €</p>
            <p className="m-0 mt-2 text-[13px] text-slate-500">Pour toujours.</p>
            <div className="mt-6">
              {isLoaded && tier === 'gratuit' ? (
                <span className="h-12 w-full rounded-full bg-slate-100 text-slate-500 text-[14px] font-bold inline-flex items-center justify-center gap-2"><Check /> Plan actuel</span>
              ) : (
                <Link href={isLoaded && user ? (embedded ? '/dashboard?section=account' : '/dashboard') : '/inscription'}
                  className="h-12 w-full rounded-full bg-white text-slate-900 text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.14)' }}>
                  {isLoaded && user ? (embedded ? 'Mon compte' : 'Mon tableau de bord') : 'Commencer gratuitement'} <Arrow />
                </Link>
              )}
            </div>
            <ul className="m-0 mt-7 p-0 list-none flex flex-col gap-3 text-[14px] leading-snug">
              {FREE_FEATURES.map(([ok, f], i) => (
                <li key={i} className={`flex items-start gap-2.5 ${ok ? 'text-slate-700 [&_strong]:text-slate-900' : 'text-slate-400'}`}>
                  <span className={`mt-px w-5 h-5 rounded-full grid place-items-center ${ok ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>{ok ? <Check className="w-3 h-3" /> : <Cross className="w-3 h-3" />}</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Premium */}
          <div className="relative max-md:order-first rounded-[28px] bg-[#141414] text-white p-7 sm:p-8 flex flex-col overflow-hidden">
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/30 blur-3xl pointer-events-none" aria-hidden="true" />
            <div className="relative flex flex-col flex-1">
              <div className="flex items-center justify-between gap-3">
                <p className="m-0 font-jakarta text-[20px] font-extrabold tracking-[-0.02em]">Premium</p>
                {period === 'yearly' && <span className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-bold text-white/80">Le plus économique</span>}
              </div>
              <p className="m-0 mt-1 text-[14px] text-white/55">{period === 'yearly' ? 'QCM illimités, jusqu’au concours.' : 'QCM illimités, mois par mois.'}</p>
              <p className="m-0 mt-6 flex items-baseline flex-wrap gap-x-2">
                {pr.strike && <span className="text-[20px] font-bold text-white/35 line-through">{pr.strike} €</span>}
                <span className="font-jakarta text-[44px] font-extrabold tracking-[-0.04em] leading-none">{pr.display} €</span>
                <span className="text-[15px] font-semibold text-white/55">{pr.suffix}</span>
              </p>
              <p className="m-0 mt-2 text-[13px] text-white/55">{pr.note}</p>

              <div className="mt-6">
                {isLoaded && isPaidTier ? (
                  <div className="flex flex-col gap-2">
                    <span className="h-12 w-full rounded-full bg-white/10 text-white text-[14px] font-bold inline-flex items-center justify-center gap-2"><Check /> Premium activé</span>
                    <button onClick={handlePortal} disabled={loadingPlan === 'portal'} className="h-10 text-[13px] font-semibold text-white/60 hover:text-white transition-colors disabled:opacity-50">
                      {loadingPlan === 'portal' ? 'Chargement…' : 'Gérer mon abonnement →'}
                    </button>
                  </div>
                ) : (
                  <button onClick={() => handleSubscribe('premium+', period)} disabled={loading}
                    className="h-12 w-full rounded-full bg-white text-slate-900 text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:bg-slate-100 transition-colors disabled:opacity-60 disabled:cursor-wait">
                    {loading ? 'Chargement…' : <>Passer Premium {period === 'yearly' ? 'à l’année' : 'au mois'} <Arrow /></>}
                  </button>
                )}
              </div>

              <ul className="m-0 mt-7 p-0 list-none flex flex-col gap-3 text-[14px] leading-snug text-white/75 [&_strong]:text-white">
                {PREMIUM_FEATURES.map((f, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-px w-5 h-5 rounded-full bg-emerald-400/15 text-emerald-300 grid place-items-center"><Check className="w-3 h-3" /></span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Réassurance */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-6 flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-[13.5px] text-slate-500">
          {['Paiement sécurisé par Stripe', 'Résiliable en 2 clics', 'Plan gratuit sans carte bancaire'].map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> {t}</span>
          ))}
        </div>

        {/* Pour situer */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-12">
          <div className="rounded-[24px] px-6 py-6 sm:px-8 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8" style={{ background: 'linear-gradient(rgba(79,70,229,.07),rgba(79,70,229,.07)), hsl(0 0% 97%)', boxShadow: 'inset 0 0 0 1px rgba(79,70,229,.12)' }}>
            <p className="m-0 shrink-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-indigo-600">Pour situer</p>
            <p className="m-0 text-[15.5px] text-slate-700 leading-relaxed">
              Une prépa privée coûte{' '}<strong className="text-slate-900">2 000 à 6 000 € l&apos;année</strong>. Premium, c&apos;est{' '}<strong className="text-slate-900">119,88 € l&apos;année</strong>, soit 9,99 € par mois.
            </p>
          </div>
        </div>

        {/* FAQ */}
        <div className={`max-w-3xl mx-auto px-4 sm:px-6 ${embedded ? 'mt-14' : 'mt-20'}`}>
          <h2 className="m-0 font-jakarta text-[28px] md:text-[34px] font-extrabold tracking-[-0.035em] text-center">Questions sur les tarifs</h2>
          <div className="mt-8 flex flex-col gap-2.5">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-[20px] bg-slate-50 px-5 sm:px-6 open:bg-white open:shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)] transition-colors">
                <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="text-[15.5px] font-bold text-slate-900">{q}</span>
                  <span className="w-8 h-8 rounded-full bg-white grid place-items-center shrink-0 transition-transform group-open:rotate-45" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }} aria-hidden="true">
                    <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                  </span>
                </summary>
                <p className="m-0 pb-5 -mt-1 text-[15px] text-slate-600 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
