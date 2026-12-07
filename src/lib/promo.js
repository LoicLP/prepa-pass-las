// Tarifs Premium — source unique de vérité pour la home, la page Tarifs et les e-mails.
// Aucune offre en cours : `isPromoActive()` reste pour les anciens appels et renvoie toujours false.

export const PROMO = {
  id: 'rentree-2026',
  label: 'Offre de rentrée',
  discountLabel: '-50 %',
  // Offre clôturée (les anciens abonnés conservent leur tarif chez Stripe)
  endsAt: new Date('2026-09-20T00:00:00+02:00'),
  lifetime: true,
};

/** Aucune offre en cours. */
export function isPromoActive() {
  return false;
}

/** Jours restants avant la fin de l'offre (toujours 0). */
export function promoDaysLeft() {
  return 0;
}

/** Montants affichés (TTC). L'annuel est aussi ramené au mois pour la comparaison. */
export const HEADLINE = {
  perMonth: '9,99',       // équivalent mensuel de l'annuel (119,88 / 12)
  yearTotal: '119,88',    // montant réellement facturé par an
  yearFull: '119,88',
  monthlyPromo: '19,99',
  monthlyFull: '19,99',
};

export const PRICING = {
  monthly: { full: '19,99', promo: '19,99', suffix: '/mois', noteFull: 'sans engagement, annulable à tout moment', notePromo: 'sans engagement, annulable à tout moment' },
  yearly: { full: '9,99', promo: '9,99', suffix: '/mois', noteFull: 'facturé 119,88 € par an', notePromo: 'facturé 119,88 € par an', badge: '' },
};

/* Plan gratuit (Découverte) : questions de QCM corrigées par jour. */
export const FREE_DAILY_QCM = 50;
