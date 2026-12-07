/* Regroupement géographique des facultés (ordre d'affichage = ordre ci-dessous). */
export const REGIONS = [
  { id: 'idf', name: 'Île-de-France', color: '#4f46e5', ids: ['paris-cite', 'sorbonne', 'paris-saclay', 'upec', 'versailles'] },
  { id: 'nord-est', name: 'Nord & Est', color: '#0891b2', ids: ['lille', 'amiens', 'reims', 'nancy', 'strasbourg', 'dijon', 'besancon'] },
  { id: 'ouest', name: 'Ouest & Normandie', color: '#059669', ids: ['nantes', 'rennes', 'brest', 'angers', 'tours', 'rouen', 'caen', 'poitiers'] },
  { id: 'sud-ouest', name: 'Sud-Ouest & Occitanie', color: '#d97706', ids: ['bordeaux', 'toulouse', 'limoges', 'montpellier'] },
  { id: 'sud-est', name: 'Sud-Est & Centre', color: '#e11d48', ids: ['lyon-est', 'lyon-sud', 'saint-etienne', 'grenoble', 'clermont', 'marseille', 'nice'] },
  { id: 'outre-mer', name: 'Outre-mer', color: '#7c3aed', ids: ['antilles', 'reunion'] },
];
export const regionOf = (facId) => REGIONS.find((r) => r.ids.includes(facId)) || REGIONS[REGIONS.length - 1];
