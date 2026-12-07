import TarifsPage from './TarifsClient';

export const metadata = {
  title: 'Tarifs PASS/LAS - Gratuit ou Premium dès 9,99 €/mois',
  description: 'Un plan unique Premium \u00e0 19,99\u00a0\u20ac/mois, ou 9,99\u00a0\u20ac/mois en annuel\u00a0: QCM illimit\u00e9s par IA, examens blancs, cours complets, progression et objectifs. Sans engagement, 7 jours offerts \u00e0 l\u2019inscription.',
  alternates: { canonical: '/tarifs' },
};

export default function Page() {
  return <TarifsPage />;
}
