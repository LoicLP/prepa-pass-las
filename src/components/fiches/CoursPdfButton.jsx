'use client';

import { useState } from 'react';

const ICON = 'M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3';

/**
 * Bouton de téléchargement du cours complet en PDF.
 * - `cours` fourni : utilisé tel quel. Sinon, le cours est chargé au clic depuis `fiche.id`.
 * - `compact` : « PDF » seul sur mobile.
 * - `className` : remplace le style par défaut (bouton noir) ; `iconClassName` pour l'icône.
 * - `label` : texte au repos (défaut « Télécharger le PDF »).
 */
export default function CoursPdfButton({ fiche, subject, cours = null, compact = false, label = 'Télécharger le PDF', className = '', iconClassName = 'w-4 h-4', style }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const run = async () => {
    if (busy) return;
    setBusy(true); setError(false);
    try {
      let data = cours;
      if (!data) {
        const { loadCoursForFiche } = await import('@/data/cours');
        data = await loadCoursForFiche(fiche.id);
      }
      if (!data?.sections?.length) throw new Error('Pas de cours complet pour cette fiche');
      const { downloadCoursPdf } = await import('@/utils/coursPdf');
      await downloadCoursPdf(fiche, subject, data);
    } catch (e) {
      console.error('[cours pdf]', e);
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  if (!fiche) return null;
  if (cours && !cours.sections?.length) return null;

  const text = busy ? 'Préparation du PDF…' : error ? 'Réessayer' : label;
  const base = `inline-flex items-center gap-2 h-9 px-3.5 rounded-xl text-[13px] font-semibold transition-colors disabled:opacity-70 disabled:cursor-wait ${error ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-gray-900 text-white hover:bg-gray-700'}`;

  return (
    <button
      type="button"
      onClick={run}
      disabled={busy}
      aria-busy={busy}
      title={error ? 'Le PDF n’a pas pu être généré, réessaie.' : 'Télécharger le cours complet en PDF'}
      className={className || base}
      style={style}
    >
      {busy ? (
        <svg className={`${iconClassName} animate-spin shrink-0`} fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
          <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      ) : (
        <svg className={`${iconClassName} shrink-0`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d={ICON} />
        </svg>
      )}
      {compact ? (
        <>
          <span className="sm:hidden">{busy ? '…' : 'PDF'}</span>
          <span className="hidden sm:inline">{text}</span>
        </>
      ) : (
        <span>{text}</span>
      )}
    </button>
  );
}
