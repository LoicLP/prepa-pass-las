/* ============================================================
   SÉRIE DE JOURS — dérivée des sessions existantes
   (qcm_stats/examen_stats) : aucun stockage supplémentaire.
   ============================================================ */

const dayKeyOf = (iso) => (iso || '').split('T')[0];

/* ---------- Streak avec jokers ----------
   2 jours « joker » par mois civil : un jour manqué ne casse pas la
   série tant qu'il reste des jokers pour le mois de ce jour. */
export function computeStreakWithJokers(sessions, todayKey, jokersPerMonth = 2) {
  const dateSet = new Set(sessions.map(s => dayKeyOf(s.date)).filter(Boolean));
  const used = {}; // 'YYYY-MM' -> jokers consommés
  const d = new Date(`${todayKey}T00:00:00Z`);
  let streak = 0;
  // Aujourd'hui non joué ne consomme pas de joker (la journée n'est pas finie)
  if (!dateSet.has(todayKey)) d.setUTCDate(d.getUTCDate() - 1);

  for (;;) {
    const key = d.toISOString().split('T')[0];
    if (dateSet.has(key)) {
      streak++;
    } else {
      const month = key.slice(0, 7);
      if ((used[month] || 0) < jokersPerMonth) used[month] = (used[month] || 0) + 1;
      else break;
    }
    d.setUTCDate(d.getUTCDate() - 1);
    if (streak > 3660) break; // garde-fou
  }

  const thisMonth = todayKey.slice(0, 7);
  return {
    streak,
    jokersLeft: Math.max(0, jokersPerMonth - (used[thisMonth] || 0)),
    jokersUsed: used,
  };
}

