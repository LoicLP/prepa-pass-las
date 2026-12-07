/**
 * Export PDF d'un cours complet (même papier bristol que l'écran).
 *
 * Un cours peut dépasser 40 000 px de haut : une seule capture html2canvas
 * dépasserait la taille maximale d'un canvas. Le cours est donc rendu hors écran
 * en blocs (en-tête + un bloc par chapitre), chaque bloc est capturé à part,
 * puis les blocs sont empilés page après page dans le PDF. Quand un bloc doit
 * être coupé, la coupe est placée sur une ligne vide (jamais au milieu d'une
 * ligne de texte ni d'un schéma) ; un chapitre qui commencerait en bas de page
 * passe à la page suivante.
 */
import { sanitizeHtml } from '@/utils/sanitize';
import { ACCENT_HEX } from '@/components/fiches/BristolCard';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 12;
const MARGIN_TOP = 10;
const MARGIN_BOTTOM = 14; // place pour le pied de page
const WIDTH = 760;        // largeur de rendu en px CSS
const SCALE = 2;
const LINE = 32;
const CREAM = '#fffdf6';
// &quot; : la valeur est injectée dans un attribut style="…".
const RULES_BG = `url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="${LINE}"><rect x="0" y="${LINE - 1}" width="4" height="1" fill="#e6e2d3"/></svg>`)}&quot;)`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Mêmes règles que CoursBristol, limitées au conteneur d'export. */
function styles(accent) {
  const s = '[data-cours-pdf] .c';
  return `
    [data-cours-pdf] { font-family: Inter, Helvetica, Arial, sans-serif; color: #1f2030; }
    ${s} { font-size: 15px; line-height: ${LINE}px; color: #1f2030; }
    ${s} h3 { font-size: 20px; font-weight: 800; color: #0f1020; margin: 24px 0 8px; line-height: ${LINE}px; }
    ${s} h4 { font-size: 16px; font-weight: 700; color: ${accent}; margin: 16px 0 0; line-height: ${LINE}px; }
    ${s} p { margin: 0 0 8px; line-height: ${LINE}px; }
    ${s} ul { margin: 0 0 8px; padding-left: 20px; list-style: disc outside; }
    ${s} li { line-height: ${LINE}px; margin: 0; display: list-item; }
    ${s} strong { color: #0f1020; }
    ${s} sub, ${s} sup { line-height: 0; }
    ${s} div[class*="rounded-xl"] { background: #fff; border: 1px dashed ${accent}; border-radius: 12px; padding: 12px 16px; margin: 16px 0 8px; line-height: 24px; }
    ${s} div[class*="rounded-xl"] p { line-height: 24px; margin: 0; font-size: 14px; }
    ${s} figure { background: #fff; border: 1px solid #e6e2d3; border-radius: 12px; padding: 14px 16px; margin: 16px 0 12px; line-height: 20px; }
    ${s} figure figcaption { font-size: 10.5px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: ${accent}; margin-bottom: 10px; }
    ${s} figure p { font-size: 12.5px; line-height: 19px; color: #5f6280; margin: 10px 0 0; }
    ${s} figure svg { min-width: 0 !important; max-width: 100%; height: auto; }
    ${s} .overflow-x-auto { overflow: visible !important; background: #fff; border-radius: 12px; margin: 12px 0; }
    ${s} table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 19px; background: #fff; border: 1px solid #e6e2d3; }
    ${s} th { text-align: left; padding: 7px 9px; font-weight: 700; color: #0f1020; background: #f7f5ec; border-bottom: 1px solid #e6e2d3; }
    ${s} td { padding: 7px 9px; vertical-align: top; border-top: 1px solid #efece2; color: #1f2030; }
  `;
}

/* Un bloc de papier : fond crème ligné et marge rouge, sans bord (les blocs se suivent).
   La position des lignes est recalée après mise en page (voir alignRules) pour qu'elles se
   suivent d'un bloc à l'autre comme sur une seule feuille, exactement comme à l'écran. */
const block = (inner, { pad = '24px 28px 24px 74px', ruled = true } = {}) =>
  `<div data-block ${ruled ? 'data-ruled' : ''} style="position:relative;background:${CREAM};${ruled ? `background-image:${RULES_BG};background-repeat:repeat;` : ''}padding:${pad};">
    <div style="position:absolute;left:52px;top:0;bottom:0;width:2px;background:#f2b8b8;"></div>
    ${inner}
  </div>`;

function blocksMarkup(fiche, subject, cours, accent) {
  const sections = cours?.sections || [];
  const head = `
    <div data-block style="background:${accent};color:#fff;padding:12px 28px 12px 74px;">
      <table style="width:100%;border-collapse:collapse;"><tr>
        <td style="padding:0;font-size:11.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#fff;">${esc(subject?.name || 'Cours')} · Cours complet</td>
        <td style="padding:0;text-align:right;font-size:11.5px;font-weight:700;color:rgba(255,255,255,.9);">${cours?.readTime || 15} min · ${sections.length} section${sections.length > 1 ? 's' : ''}</td>
      </tr></table>
    </div>
    ${block(`
      <h1 style="font-size:28px;font-weight:800;letter-spacing:-0.6px;line-height:1.15;color:#0f1020;margin:0 0 8px;">${esc(fiche.title)}</h1>
      ${cours?.introduction ? `<p style="font-size:14.5px;font-style:italic;color:#6b6a5e;margin:0 0 16px;line-height:1.6;">${esc(cours.introduction)}</p>` : ''}
      ${sections.length > 1 ? `
        <div style="background:#fff;border:1px dashed ${accent};border-radius:12px;padding:10px 16px;line-height:24px;">
          <p style="font-size:10.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${accent};margin:0 0 4px;">Sommaire</p>
          <ol style="margin:0;padding:0;list-style:none;columns:${sections.length > 4 ? 2 : 1};column-gap:24px;">
            ${sections.map((sec, i) => `<li style="break-inside:avoid;font-size:13.5px;color:#1f2030;"><span style="color:${accent};font-weight:800;display:inline-block;min-width:22px;">${i + 1}.</span>${esc(sec.title)}</li>`).join('')}
          </ol>
        </div>` : ''}
    `, { pad: '26px 28px 8px 74px' })}`;
  const chapters = sections.map((sec, i) => block(`
    <div style="position:relative;line-height:${LINE}px;margin-bottom:4px;">
      <span style="position:absolute;left:-46px;top:3px;width:26px;height:26px;border-radius:50%;background:${accent};color:#fff;font-size:12px;font-weight:800;text-align:center;line-height:26px;">${i + 1}</span>
      <h2 style="font-size:20px;font-weight:800;color:#0f1020;margin:0;line-height:${LINE}px;letter-spacing:-0.3px;">${esc(sec.title)}</h2>
    </div>
    <div class="c">${sanitizeHtml(sec.content || '')}</div>
  `, { pad: `${i === 0 ? 12 : LINE}px 28px 8px 74px` }));
  return [head, ...chapters];
}

/* Lignes continues : même origine que la carte à l'écran (12 px sous le haut du papier). */
function alignRules(holder) {
  const ruled = [...holder.querySelectorAll('[data-ruled]')];
  if (!ruled.length) return;
  const y0 = ruled[0].offsetTop;
  ruled.forEach((el) => {
    const y = (((12 - (el.offsetTop - y0)) % LINE) + LINE) % LINE;
    el.style.backgroundPosition = `0 ${y}px`;
  });
}

function waitForLayout() {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 80);
  });
}

/* Cherche, en remontant depuis `target`, une rangée de pixels uniforme dans la zone de texte
   (ligne vide ou ligne de réglure) pour ne pas couper une ligne de texte ni un schéma. */
function safeCut(canvas, target, maxBack) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const x0 = 60 * SCALE; const w = canvas.width - x0 - 20 * SCALE;
  for (let r = target; r > target - maxBack && r > 0; r -= 1) {
    const d = ctx.getImageData(x0, r, w, 1).data;
    let min = 255; let max = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
      if (l < min) min = l; if (l > max) max = l;
      if (max - min > 14) break;
    }
    if (max - min <= 14) return r;
  }
  return target;
}

/**
 * Génère et télécharge le PDF d'un cours complet.
 * @param {object} fiche    la fiche du cours (id, title, subject)
 * @param {object} subject  la matière (nom, couleur)
 * @param {object} cours    { introduction, readTime, sections: [{ title, content }] }
 */
export async function downloadCoursPdf(fiche, subject, cours) {
  if (!fiche || !cours?.sections?.length) return;
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  const accent = ACCENT_HEX[subject?.color] || ACCENT_HEX.primary;

  const holder = document.createElement('div');
  holder.setAttribute('data-cours-pdf', '');
  holder.style.cssText = `position:fixed;left:-20000px;top:0;width:${WIDTH}px;background:#fff;z-index:-1;`;
  holder.innerHTML = `<style>${styles(accent)}</style>${blocksMarkup(fiche, subject, cours, accent).join('')}`;
  document.body.appendChild(holder);

  try {
    await waitForLayout();
    if (document.fonts?.ready) await document.fonts.ready;
    alignRules(holder);

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const contentW = PAGE_W - 2 * MARGIN_X;
    const pxPerMm = (WIDTH * SCALE) / contentW;
    const pageHpx = Math.floor((PAGE_H - MARGIN_TOP - MARGIN_BOTTOM) * pxPerMm);
    let y = 0; // px déjà occupés sur la page courante

    const place = (canvas, from, h) => {
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = h;
      const ctx = slice.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, slice.width, h);
      ctx.drawImage(canvas, 0, from, canvas.width, h, 0, 0, canvas.width, h);
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN_X, MARGIN_TOP + y / pxPerMm, contentW, h / pxPerMm);
      y += h;
    };
    const newPage = () => { pdf.addPage(); y = 0; };

    const blocks = [...holder.querySelectorAll('[data-block]')];
    for (let b = 0; b < blocks.length; b += 1) {
      const el = blocks[b];
      if (!el.offsetWidth || !el.offsetHeight) continue;
      const canvas = await html2canvas(el, { scale: SCALE, backgroundColor: '#ffffff', useCORS: true, logging: false, width: el.offsetWidth, height: el.offsetHeight });
      // Un chapitre ne commence pas dans les dernières lignes d'une page.
      const isChapter = b >= 2;
      if (isChapter && y > 0 && pageHpx - y < LINE * 6 * SCALE) newPage();
      let off = 0;
      while (off < canvas.height) {
        const room = pageHpx - y;
        if (room < LINE * SCALE) { newPage(); continue; }
        const rest = canvas.height - off;
        if (rest <= room) { place(canvas, off, rest); off = canvas.height; break; }
        let cut = safeCut(canvas, off + room, Math.min(room - LINE * SCALE, 260 * SCALE));
        if (cut <= off) cut = off + room;
        place(canvas, off, cut - off);
        off = cut;
        newPage();
      }
    }

    // Pied de page : titre, numéro de page, site.
    const total = pdf.getNumberOfPages();
    const short = fiche.title.length > 70 ? `${fiche.title.slice(0, 67)}…` : fiche.title;
    for (let p = 1; p <= total; p += 1) {
      pdf.setPage(p);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(150, 150, 160);
      pdf.text(`${short} · Prépa PASS/LAS · usage personnel`, MARGIN_X, PAGE_H - 6);
      pdf.text(`${p} / ${total}`, PAGE_W - MARGIN_X, PAGE_H - 6, { align: 'right' });
    }

    const slug = String(fiche.id || 'cours').replace(/[^a-z0-9-]/gi, '-');
    pdf.save(`cours-${slug}.pdf`);
  } finally {
    holder.remove();
  }
}
