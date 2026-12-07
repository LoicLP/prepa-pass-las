import { SUBJECTS } from '@/data/subjects';
import { SUBJECT_ICONS } from '@/data/constants';

/* Couleur et logo de chaque matière, comme sur « Fiches et cours ». */
const ACCENT_HEX = {
  indigo: '#4f46e5', primary: '#4f46e5', emerald: '#059669', violet: '#7c3aed', cyan: '#0891b2',
  amber: '#d97706', rose: '#e11d48', sky: '#0284c7', teal: '#0d9488', fuchsia: '#c026d3',
};
const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };

export const SUBJECT_LIST = SUBJECTS.map((s) => ({ id: s.id, name: s.name, rgb: rgbOf(ACCENT_HEX[s.color] || ACCENT_HEX.indigo) }));
export const subjectById = (id) => SUBJECT_LIST.find((s) => s.id === id) || null;

export function SubjectLogo({ id, size = 16 }) {
  const d = SUBJECT_ICONS[id]?.path;
  if (!d) return null;
  return (
    <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}
