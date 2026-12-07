/**
 * Export PDF d'un cours importé (« Mes cours »), avec la mise en forme de l'écran.
 *
 * Le contenu est recopié hors écran à largeur fixe, découpé en blocs (en-tête puis une
 * section par titre de niveau 1-2, pour garder chaque schéma flottant avec son texte),
 * chaque bloc est capturé à part puis empilé page après page. Les coupes tombent sur une
 * rangée de pixels uniforme (jamais au milieu d'une ligne de texte ni d'un schéma).
 * Les règles CSS `.mes-cours-content` viennent de la page de lecture, ouverte pendant l'export.
 */

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const MARGIN_TOP = 12;
const MARGIN_BOTTOM = 14; // place pour le pied de page
const WIDTH = 760;        // largeur de rendu en px CSS
const SCALE = 2;
const MAX_BLOCK = 6000;   // px CSS : au-delà, une section est découpée en plusieurs blocs

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function waitForLayout() {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 80);
  });
}

function waitForImages(root, timeout = 8000) {
  const imgs = [...root.querySelectorAll('img')];
  return Promise.all(imgs.map((img) => (img.complete && img.naturalWidth ? Promise.resolve() : new Promise((res) => {
    const t = setTimeout(res, timeout);
    img.addEventListener('load', () => { clearTimeout(t); res(); }, { once: true });
    img.addEventListener('error', () => { clearTimeout(t); res(); }, { once: true });
  }))));
}

/* Rangée de pixels uniforme la plus proche au-dessus de `target`. */
function safeCut(canvas, target, maxBack) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  for (let r = target; r > target - maxBack && r > 0; r -= 1) {
    const d = ctx.getImageData(0, r, w, 1).data;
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

/* html2canvas peint le fond d'un <mark> sur tout son rectangle : un passage surligné sur deux
   lignes recouvrait le texte voisin. Le surlignage est donc reporté mot par mot (un mot ne se
   coupe jamais), et le <mark> lui-même n'a plus de fond. */
function splitHighlights(root) {
  root.querySelectorAll('mark').forEach((mark) => {
    mark.style.background = 'none';
    mark.style.padding = '0';
    mark.style.margin = '0';
    const walker = document.createTreeWalker(mark, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach((t) => {
      const frag = document.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        const span = document.createElement('span');
        span.textContent = part;
        span.style.background = '#fde68a';
        frag.appendChild(span);
      });
      t.parentNode.replaceChild(frag, t);
    });
  });
}

function headBlock({ title, meta = '', subjectName = '', rgb, kicker = '' }) {
  const head = document.createElement('div');
  head.setAttribute('data-block', '');
  head.style.cssText = 'padding:4px 0 22px;';
  const pill = (txt, bg, fg) => `<div style="display:inline-block;margin-right:6px;padding:5px 12px;border-radius:999px;background:${bg};color:${fg};font:800 12px/1.2 var(--font-jakarta),sans-serif;letter-spacing:.05em;text-transform:uppercase;">${esc(txt)}</div>`;
  head.innerHTML = `
    ${subjectName ? pill(subjectName, `rgba(${rgb},.12)`, `rgb(${rgb})`) : ''}${kicker ? pill(kicker, '#141414', '#fff') : ''}
    <div style="margin-top:14px;font:800 32px/1.12 var(--font-jakarta),sans-serif;letter-spacing:-0.03em;color:#0d0d0d;">${esc(title)}</div>
    ${meta ? `<div style="margin-top:8px;font-size:12.5px;color:#6b6b73;">${esc(meta)}</div>` : ''}
    <div style="margin-top:18px;height:3px;width:56px;border-radius:3px;background:rgb(${rgb});"></div>`;
  return head;
}

async function renderPdf(holder, title, prefix) {
  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
    await waitForLayout();
    if (document.fonts?.ready) await document.fonts.ready;
    await waitForImages(holder);
    await waitForLayout();

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const contentW = PAGE_W - 2 * MARGIN_X;
    const pxPerMm = (WIDTH * SCALE) / contentW;
    const pageHpx = Math.floor((PAGE_H - MARGIN_TOP - MARGIN_BOTTOM) * pxPerMm);
    const minLine = 28 * SCALE;
    let y = 0;

    const place = (canvas, from, h) => {
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = h;
      const ctx = slice.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, slice.width, h);
      ctx.drawImage(canvas, 0, from, canvas.width, h, 0, 0, canvas.width, h);
      pdf.addImage(slice.toDataURL('image/jpeg', 0.9), 'JPEG', MARGIN_X, MARGIN_TOP + y / pxPerMm, contentW, h / pxPerMm);
      y += h;
    };
    const newPage = () => { pdf.addPage(); y = 0; };

    const blocks = [...holder.querySelectorAll('[data-block]')];
    for (let b = 0; b < blocks.length; b += 1) {
      const el = blocks[b];
      if (!el.offsetWidth || !el.offsetHeight) continue;
      // Une très longue section est capturée par tranches (taille maximale d'un canvas).
      const rect = el.getBoundingClientRect();
      for (let top = 0; top < el.offsetHeight; top += MAX_BLOCK) {
        const h = Math.min(MAX_BLOCK, el.offsetHeight - top);
        const opts = { scale: SCALE, backgroundColor: '#ffffff', useCORS: true, logging: false, width: el.offsetWidth, height: h };
        if (top > 0) { opts.x = rect.left + window.scrollX; opts.y = rect.top + window.scrollY + top; }
        const canvas = await html2canvas(el, opts);
        // Une section ne commence pas dans les dernières lignes d'une page.
        if (b >= 2 && top === 0 && y > 0 && pageHpx - y < minLine * 5) newPage();
        // Bloc « insécable » (une fiche) : il passe entier à la page suivante s'il y tient.
        if (el.hasAttribute('data-keep') && top === 0 && y > 0 && canvas.height <= pageHpx && canvas.height > pageHpx - y) newPage();
        let off = 0;
        while (off < canvas.height) {
          const room = pageHpx - y;
          if (room < minLine) { newPage(); continue; }
          const rest = canvas.height - off;
          if (rest <= room) { place(canvas, off, rest); break; }
          let cut = safeCut(canvas, off + room, Math.min(room - minLine, 260 * SCALE));
          if (cut <= off) cut = off + room;
          place(canvas, off, cut - off);
          off = cut;
          newPage();
        }
      }
    }

    const total = pdf.getNumberOfPages();
    const short = title.length > 70 ? `${title.slice(0, 67)}…` : title;
    for (let p = 1; p <= total; p += 1) {
      pdf.setPage(p);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(150, 150, 160);
      pdf.text(`${short} · Prépa PASS/LAS · usage personnel`, MARGIN_X, PAGE_H - 6);
      pdf.text(`${p} / ${total}`, PAGE_W - MARGIN_X, PAGE_H - 6, { align: 'right' });
    }

    const slug = title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 70).replace(/^-|-$/g, '') || 'cours';
    pdf.save(`${prefix}${slug}.pdf`);
  } finally {
    holder.remove();
  }
}

/**
 * Fiches mémo d'un cours importé : chaque fiche affichée à l'écran est recopiée telle quelle
 * (sans ses boutons) et ne se coupe pas d'une page à l'autre quand elle tient sur une page.
 * @param {object} o
 * @param {string} o.title         titre du cours
 * @param {string} [o.subjectName] nom de la matière
 * @param {string} o.rgb           couleur de la matière « r,g,b »
 * @param {Element[]} o.fiches     les fiches affichées (éléments .mc-fiche)
 */
export async function downloadFichesMemoPdf({ title, subjectName = '', rgb, fiches, kicker = 'Fiches mémo', meta, fileTitle }) {
  const holder = document.createElement('div');
  holder.className = 'mc-fiches';
  holder.style.cssText = `position:fixed;left:-20000px;top:0;width:${WIDTH}px;background:#fff;z-index:-1;font-family:inherit;color:#2b2b31;`;
  holder.appendChild(headBlock({ title, subjectName, rgb, kicker, meta: meta ?? `${fiches.length} fiche${fiches.length > 1 ? 's' : ''} rédigée${fiches.length > 1 ? 's' : ''} à partir de ton cours` }));
  fiches.forEach((f) => {
    const wrap = document.createElement('div');
    wrap.setAttribute('data-block', '');
    wrap.setAttribute('data-keep', '');
    wrap.style.cssText = 'padding:0 0 16px;';
    const clone = f.cloneNode(true);
    clone.querySelectorAll('button, [data-no-pdf]').forEach((n) => n.remove());
    // Mode « Se tester » : le PDF garde toujours les réponses visibles.
    clone.querySelectorAll('.mf-hide').forEach((n) => n.classList.remove('mf-hide'));
    clone.style.boxShadow = 'none';
    wrap.appendChild(clone);
    holder.appendChild(wrap);
  });
  document.body.appendChild(holder);
  await renderPdf(holder, fileTitle || title, 'fiches-memo-');
}

/**
 * @param {object} o
 * @param {string} o.title        titre du cours
 * @param {string} [o.meta]       ligne sous le titre (date, fichier)
 * @param {string} [o.subjectName] nom de la matière
 * @param {string} o.rgb          couleur de la matière « r,g,b »
 * @param {string} o.html         HTML du cours, déjà nettoyé (celui affiché à l'écran)
 * @param {boolean} [o.highlight] garder le surlignage
 */
export async function downloadMesCoursPdf({ title, meta = '', subjectName = '', rgb, html, highlight = true }) {
  // Sections : un nouveau bloc à chaque titre de niveau 1-2.
  const src = document.createElement('div');
  src.innerHTML = html.replace(/\sloading="lazy"/g, '');
  const sections = [];
  let cur = [];
  [...src.childNodes].forEach((n) => {
    if (n.nodeType === 1 && /^H[12]$/.test(n.tagName) && cur.length) { sections.push(cur); cur = []; }
    cur.push(n);
  });
  if (cur.length) sections.push(cur);

  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-20000px;top:0;width:${WIDTH}px;background:#fff;z-index:-1;--sj:${rgb};font-family:inherit;color:#2b2b31;`;
  holder.setAttribute('data-mcpdf', '');
  // html2canvas rend mal les ombres internes : bordures classiques pour l'export.
  const fix = document.createElement('style');
  fix.textContent = `
    [data-mcpdf] .mes-cours-content h1, [data-mcpdf] .mes-cours-content h2 { box-shadow: none; border: 1px solid rgba(${rgb}, .14); }
    [data-mcpdf] .mes-cours-content blockquote { box-shadow: none; border-left: 3px solid rgb(${rgb}); }
    [data-mcpdf] .mes-cours-content .mc-gap::after { content: none; }
    [data-mcpdf] .mes-cours-content .mc-filled { background: none; border: 0; padding: 0; }
    [data-mcpdf] .mes-cours-content figure img { box-shadow: none; border: 1px solid rgba(0,0,0,.08); }`;
  holder.appendChild(fix);
  holder.appendChild(headBlock({ title, meta, subjectName, rgb }));
  sections.forEach((nodes) => {
    const block = document.createElement('div');
    block.setAttribute('data-block', '');
    block.className = `mes-cours-content${highlight ? '' : ' no-hl'}`;
    block.style.cssText = 'padding:2px 0 6px;';
    nodes.forEach((n) => block.appendChild(n));
    holder.appendChild(block);
  });
  document.body.appendChild(holder);
  if (highlight) splitHighlights(holder);

  await renderPdf(holder, title, '');
}
