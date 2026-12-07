/* Taille maximale d'un cours mis en forme en une fois (partagé navigateur / serveur).
   La mise en forme recopie tout le cours : au-delà d'environ 90 000 caractères, elle dépasse
   la limite de réponse du modèle ou le temps alloué à la requête, et échoue après plusieurs minutes.
   On le détecte donc dès le choix du fichier, en mesurant le texte du PDF ou son nombre de pages. */
export const MAX_COURSE_CHARS = 90000;   // texte d'un PDF ou d'un fichier texte
export const MAX_SCANNED_PAGES = 30;     // PDF sans texte (scanné) : on compte les pages
const SCANNED_CHARS_PER_PAGE = 150;      // en dessous, la page est une image (scan, photo)

/** Mesure : { pages, chars }. Renvoie un message si le cours est trop long, sinon null. */
export function tooLongMessage({ pages = 0, chars = 0 } = {}) {
  const scanned = pages > 0 && chars < pages * SCANNED_CHARS_PER_PAGE;
  const fmt = (n) => n.toLocaleString('fr-FR');
  if (scanned && pages > MAX_SCANNED_PAGES) {
    return `Ce document fait ${pages} pages : c’est trop long pour une seule mise en forme (${MAX_SCANNED_PAGES} pages au maximum pour un document scanné). Découpe-le en plusieurs parties, par chapitre par exemple, et importe-les une par une.`;
  }
  if (!scanned && chars > MAX_COURSE_CHARS) {
    const per = pages ? chars / pages : 0;
    const maxPages = per ? Math.max(1, Math.floor(MAX_COURSE_CHARS / per)) : 0;
    return `Ce cours est trop long pour une seule mise en forme : environ ${fmt(Math.round(chars / 1000) * 1000)} caractères${pages ? ` sur ${pages} pages` : ''}, pour ${fmt(MAX_COURSE_CHARS)} au maximum${maxPages ? `, soit environ ${maxPages} pages comme les tiennes` : ''}. Découpe-le en plusieurs parties, par chapitre par exemple, et importe-les une par une.`;
  }
  return null;
}
