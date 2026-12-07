/* sharp (traitement d'image) n'est chargé qu'au moment de recadrer des schémas : un souci de chargement
   ne bloque ni la liste des cours ni un dépôt tel quel, et la mise en forme continue sans les schémas. */
let sharpMod = null;
const loadSharp = async () => (sharpMod ||= (await import('sharp')).default);

/* Recadrage précis d'une illustration dans une page.
   Le modèle donne un cadre approximatif ; on le corrige sur les pixels :
   la page est découpée en blocs d'encre (dessin, étiquettes, paragraphes), on garde les blocs
   qui appartiennent au cadre, on agrandit jusqu'à leurs bords (rien n'est coupé) et on efface
   les blocs voisins qui débordent dans l'image (texte du cours, titres, filets). */

const MW = 1000;      // largeur de travail
const DX = 4, DY = 1; // dilatation : soude les lettres d'un mot et une étiquette à son trait, sans souder les lignes d'un paragraphe
const BANNER = 0.6;   // une rangée pleine sur plus de 60 % de la largeur est un bandeau de titre
const RULE = 0.28;   // un trait fin plus long que 28 % de la page est un filet ou un cadre de mise en page
const GROW = 0.09;   // un bord ne s'écarte pas de plus de 9 % de la page du cadre du modèle

function dilate(src, w, h, r, ry) {
  const tmp = new Uint8Array(w * h); const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let run = 0; const o = y * w;
    for (let x = 0; x < w + r; x++) { if (x < w && src[o + x]) run = 2 * r + 1; if (run > 0) { const t = x - r; if (t >= 0 && t < w) tmp[o + t] = 1; run--; } }
  }
  for (let x = 0; x < w; x++) { let run = 0;
    for (let y = 0; y < h + ry; y++) { if (y < h && tmp[y * w + x]) run = 2 * ry + 1; if (run > 0) { const t = y - ry; if (t >= 0 && t < h) out[t * w + x] = 1; run--; } }
  }
  return out;
}

/* Prépare une page : masque d'encre + blocs connexes. Renvoie null si le fond n'est pas uni (photo). */
export async function analysePage(buf) {
  const sharp = await loadSharp();
  const base = sharp(buf).rotate();
  const { data, info } = await base.clone().resize({ width: MW }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, n = w * h;
  // Couleur de fond = teinte la plus fréquente
  const hist = new Map();
  for (let i = 0; i < n; i += 3) { const k = ((data[i * 3] >> 3) << 10) | ((data[i * 3 + 1] >> 3) << 5) | (data[i * 3 + 2] >> 3); hist.set(k, (hist.get(k) || 0) + 1); }
  let bk = 0, bc = 0; for (const [k, c] of hist) if (c > bc) { bc = c; bk = k; }
  // Moyenne réelle des pixels de cette teinte (un blanc reste blanc)
  const sum = [0, 0, 0]; let cnt = 0;
  for (let i = 0; i < n; i += 3) { const k = ((data[i * 3] >> 3) << 10) | ((data[i * 3 + 1] >> 3) << 5) | (data[i * 3 + 2] >> 3); if (k === bk) { sum[0] += data[i * 3]; sum[1] += data[i * 3 + 1]; sum[2] += data[i * 3 + 2]; cnt++; } }
  const bg = sum.map((v) => Math.round(v / cnt));
  const ink = new Uint8Array(n); let inkCount = 0;
  for (let i = 0; i < n; i++) { const d = Math.max(Math.abs(data[i * 3] - bg[0]), Math.abs(data[i * 3 + 1] - bg[1]), Math.abs(data[i * 3 + 2] - bg[2])); if (d > 22) { ink[i] = 1; inkCount++; } }
  if (inkCount / n > 0.45) return null; // fond non uni : photo, on ne sait pas séparer proprement
  // Filets et cadres : traits fins et longs. Ils ne soudent pas les blocs entre eux.
  const rules = []; const isRule = new Uint8Array(n); const T = 5;
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? ink[y * w + x] : 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!ink[y * w + x]) continue; let e = x; while (e < w && ink[y * w + e]) e++;
    const len = e - x;
    if (len >= RULE * w) { let a = 0, b = 0; for (let i = x; i < e; i++) { a += at(i, y - T); b += at(i, y + T); }
      // filet fin, ou bandeau de titre (rangée pleine sur plus de 60 % de la largeur de la page)
      if ((a < 0.3 * len && b < 0.3 * len) || len >= BANNER * w) { rules.push({ x0: x, x1: e - 1, y0: y, y1: y, len, hor: true }); for (let i = x; i < e; i++) isRule[y * w + i] = 1; } }
    x = e;
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    if (!ink[y * w + x]) continue; let e = y; while (e < h && ink[e * w + x]) e++;
    const len = e - y;
    if (len >= RULE * w) { let a = 0, b = 0; for (let i = y; i < e; i++) { a += at(x - T, i); b += at(x + T, i); } if (a < 0.3 * len && b < 0.3 * len) { rules.push({ x0: x, x1: x, y0: y, y1: e - 1, len, hor: false }); for (let i = y; i < e; i++) isRule[i * w + x] = 1; } }
    y = e;
  }
  for (let i = 0; i < n; i++) if (isRule[i]) ink[i] = 0;
  const dil = dilate(ink, w, h, DX, DY);
  const lab = new Int32Array(n); const comps = [null]; const stack = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (!dil[s] || lab[s]) continue;
    const id = comps.length; const c = { x0: w, y0: h, x1: 0, y1: 0, area: 0 }; comps.push(c);
    let sp = 0; stack[sp++] = s; lab[s] = id;
    while (sp) {
      const p = stack[--sp]; const x = p % w, y = (p - x) / w;
      c.area++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx; if (dil[q] && !lab[q]) { lab[q] = id; stack[sp++] = q; }
      }
    }
  }
  const { width: W, height: H } = await base.clone().toBuffer({ resolveWithObject: true }).then((r) => r.info);
  return { w, h, W, H, lab, comps, bg, rules, ink, isRule };
}

/* box = [ymin, xmin, ymax, xmax] en 0–1000. Renvoie { buf (JPEG), x0, x1 (place dans la page, 0–1), beside }. */
export async function cropFigure(buf, box, page) {
  const sharp = await loadSharp();
  const base = sharp(buf).rotate();
  const meta = page ? { width: page.W, height: page.H } : await base.clone().toBuffer({ resolveWithObject: true }).then((r) => r.info);
  const W = meta.width, H = meta.height;
  const [by0, bx0, by1, bx1] = box.map((v) => Math.min(1000, Math.max(0, Number(v) || 0)));
  let fx0 = Math.min(bx0, bx1) / 1000, fx1 = Math.max(bx0, bx1) / 1000, fy0 = Math.min(by0, by1) / 1000, fy1 = Math.max(by0, by1) / 1000;
  let overlay = null; let beside = false; const stuck = {};
  if (page) {
    // Un bord qui traverse de l'encre (étiquette, légende) recule jusqu'au premier blanc franc, dans la limite de 4 % de la page.
    const { w, h, ink } = page; const maxS = Math.round(0.04 * w); const GAP = 2;
    let x0 = Math.round(fx0 * w), x1 = Math.min(w - 1, Math.round(fx1 * w)), y0 = Math.round(fy0 * h), y1 = Math.min(h - 1, Math.round(fy1 * h));
    const colInk = (x) => { if (x < 0 || x >= w) return false; for (let y = y0; y <= y1; y++) if (ink[y * w + x]) return true; return false; };
    const rowInk = (y) => { if (y < 0 || y >= h) return false; for (let x = x0; x <= x1; x++) if (ink[y * w + x]) return true; return false; };
    const snap = (pos, dir, has, lim, side) => {
      if (!(has(pos) && has(pos + dir))) return pos;              // rien n'est coupé par ce bord
      let blank = 0;
      for (let k = 1; k <= maxS; k++) { const q = pos + dir * k; if (q < 0 || q > lim) return dir < 0 ? 0 : lim; if (has(q)) blank = 0; else if (++blank >= GAP) return q - dir; }
      stuck[side] = true; return pos;                               // pas de blanc à portée : c'est du texte courant collé au cadre, on ne bouge pas
    };
    for (let pass = 0; pass < 2; pass++) { x0 = snap(x0, -1, colInk, w - 1, 'l'); x1 = snap(x1, 1, colInk, w - 1, 'r'); y0 = snap(y0, -1, rowInk, h - 1, 't'); y1 = snap(y1, 1, rowInk, h - 1, 'b'); }
    fx0 = x0 / w; fx1 = (x1 + 1) / w; fy0 = y0 / h; fy1 = (y1 + 1) / h;
  }
  const bxm0 = fx0, bxm1 = fx1, bym0 = fy0, bym1 = fy1; // cadre du modèle, bords ajustés : rien n'y est effacé
  if (page) {
    const { w, h, lab, comps } = page;
    const px = Math.round(0.012 * w); // le cadre du modèle est élargi d'un rien pour juger l'appartenance
    const sx0 = Math.max(0, Math.floor(fx0 * w) - px), sx1 = Math.min(w - 1, Math.ceil(fx1 * w) + px), sy0 = Math.max(0, Math.floor(fy0 * h) - px), sy1 = Math.min(h - 1, Math.ceil(fy1 * h) + px);
    const inside = new Map(); let total = 0;
    for (let y = sy0; y <= sy1; y++) for (let x = sx0; x <= sx1; x++) { const id = lab[y * w + x]; if (id) { inside.set(id, (inside.get(id) || 0) + 1); total++; } }
    const keep = new Set(); const drop = new Set(); let kept = 0;
    const band = 0.05 * (sy1 - sy0);
    for (const [id, a] of inside) {
      const c = comps[id]; const cw0 = c.x1 - c.x0 + 1, ch0 = c.y1 - c.y0 + 1;
      // Ligne de texte du cours attrapée par le haut ou le bas du cadre : longue, basse, et qui dépasse du cadre sur un côté.
      const line = cw0 >= 0.22 * w && ch0 <= 0.022 * h && (c.x0 < sx0 - 3 || c.x1 > sx1 + 3) && (c.y1 <= sy0 + band + ch0 || c.y0 >= sy1 - band - ch0 || a / c.area < 0.5);
      // Bout de texte courant qui dépasse dans le cadre par un bord resté collé à du texte
      const sliver = a / c.area < 0.2 && ((stuck.l && c.x0 < sx0 - 3) || (stuck.r && c.x1 > sx1 + 3) || (stuck.t && c.y0 < sy0 - 3) || (stuck.b && c.y1 > sy1 + 3));
      if (line || sliver) { drop.add(id); continue; }
      const small = c.area < 0.004 * w * h && cw0 < 0.3 * w; // étiquette : mieux vaut la garder entière que la couper
      if (a / c.area >= (small ? 0.3 : 0.5)) { keep.add(id); kept += a; }
    }
    if (total && kept / total >= 0.6) {
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (const id of keep) { const c = comps[id]; x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1); }
      // Les blocs ont été mesurés sur l'encre épaissie : on retire cet épaississement, puis on laisse 3 px de blanc.
      const mx = 3 - DX, my = 3 - DY;
      const nx0 = Math.max(0, x0 - mx) / w, nx1 = Math.min(w, x1 + 1 + mx) / w, ny0 = Math.max(0, y0 - my) / h, ny1 = Math.min(h, y1 + 1 + my) / h;
      const lim = (v, ref) => (Math.abs(v - ref) > GROW ? ref : v); // bloc soudé à un élément lointain (bandeau de titre) : on s'en tient au bord repéré
      fx0 = Math.max(0, lim(nx0, fx0)); fx1 = Math.min(1, lim(nx1, fx1)); fy0 = Math.max(0, lim(ny0, fy0)); fy1 = Math.min(1, lim(ny1, fy1));
      // Liseré d'un élément voisin resté contre un bord (bord d'un tableau, d'un cadre) : bande étroite, haute, séparée du reste par un blanc.
      {
        const { ink, isRule } = page; const maxT = Math.round(0.015 * w);
        let ax0 = Math.floor(fx0 * w), ax1 = Math.min(w, Math.ceil(fx1 * w)) - 1, ay0 = Math.floor(fy0 * h), ay1 = Math.min(h, Math.ceil(fy1 * h)) - 1;
        const colFill = (x) => { if (x < 0 || x >= w) return 0; let c = 0; for (let y = ay0; y <= ay1; y++) c += ink[y * w + x] | isRule[y * w + x]; return c / (ay1 - ay0 + 1); };
        const rowFill = (y) => { if (y < 0 || y >= h) return 0; let c = 0; for (let x = ax0; x <= ax1; x++) c += ink[y * w + x] | isRule[y * w + x]; return c / (ax1 - ax0 + 1); };
        const trim = (start, dir, fill) => {
          let s0 = 0; while (s0 < 8 && fill(start + dir * s0) < 0.5) s0++;  // la bande peut être à quelques pixels du bord
          if (s0 >= 8) return start;
          let k = s0 + 1; while (k <= s0 + maxT && fill(start + dir * k) >= 0.5) k++;
          if (k > s0 + maxT) return start;                              // bande large : c'est l'illustration elle-même
          return fill(start + dir * k) === 0 && fill(start + dir * (k + 1)) === 0 ? start + dir * k : start;
        };
        ax1 = trim(ax1, -1, colFill); ax0 = trim(ax0, 1, colFill); ay1 = trim(ay1, -1, rowFill); ay0 = trim(ay0, 1, rowFill);
        fx0 = ax0 / w; fx1 = (ax1 + 1) / w; fy0 = ay0 / h; fy1 = (ay1 + 1) / h;
      }
      // Efface ce qui n'appartient pas à l'illustration
      const cx0 = Math.floor(fx0 * w), cx1 = Math.min(w, Math.ceil(fx1 * w)), cy0 = Math.floor(fy0 * h), cy1 = Math.min(h, Math.ceil(fy1 * h));
      const cw = cx1 - cx0, chh = cy1 - cy0;
      if (cw > 4 && chh > 4) {
        const a = Buffer.alloc(cw * chh * 4); let any = false;
        // À l'intérieur du cadre repéré par le modèle on n'efface rien (sauf une ligne de texte écartée) : seul ce qui déborde dans la marge ajoutée est nettoyé.
        const mx0 = Math.floor(bxm0 * w), mx1 = Math.ceil(bxm1 * w), my0 = Math.floor(bym0 * h), my1 = Math.ceil(bym1 * h);
        for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
          const gx = cx0 + x, gy = cy0 + y; const id = lab[gy * w + gx]; const o = (y * cw + x) * 4; a[o] = page.bg[0]; a[o + 1] = page.bg[1]; a[o + 2] = page.bg[2];
          if (id && !keep.has(id) && (drop.has(id) || gx < mx0 || gx > mx1 || gy < my0 || gy > my1)) { a[o + 3] = 255; any = true; }
        }
        // Filets : on efface ceux qui ne font que traverser l'image (cadre de section, soulignement de titre)
        for (const r of page.rules) {
          const ix0 = Math.max(r.x0, cx0), ix1 = Math.min(r.x1, cx1 - 1), iy0 = Math.max(r.y0, cy0), iy1 = Math.min(r.y1, cy1 - 1);
          if (ix0 > ix1 || iy0 > iy1) continue;
          const part = (r.hor ? ix1 - ix0 + 1 : iy1 - iy0 + 1) / r.len;
          const edge = r.hor ? Math.min(r.y0 - cy0, cy1 - 1 - r.y0) : Math.min(r.x0 - cx0, cx1 - 1 - r.x0);
          if (part >= 0.7 && edge > 5) continue; // trait qui tient dans l'image, loin du bord : il fait partie du schéma
          for (let y = Math.max(cy0, iy0 - 3); y <= Math.min(cy1 - 1, iy1 + 3); y++) for (let x = Math.max(cx0, ix0 - 3); x <= Math.min(cx1 - 1, ix1 + 3); x++) { if (r.hor ? true : true) { a[((y - cy0) * cw + (x - cx0)) * 4 + 3] = 255; any = true; } }
        }
        if (any) overlay = { data: a, w: cw, h: chh, fx0: cx0 / w, fy0: cy0 / h, fx1: cx1 / w, fy1: cy1 / h };
      }
    } else { const p = 0.004; fx0 = Math.max(0, fx0 - p); fx1 = Math.min(1, fx1 + p); fy0 = Math.max(0, fy0 - p); fy1 = Math.min(1, fy1 + p); }
  } else { const p = 0.035; fx0 = Math.max(0, fx0 - p); fx1 = Math.min(1, fx1 + p); fy0 = Math.max(0, fy0 - p); fy1 = Math.min(1, fy1 + p); }

  if (overlay) { fx0 = overlay.fx0; fy0 = overlay.fy0; fx1 = overlay.fx1; fy1 = overlay.fy1; }
  const left = Math.floor(fx0 * W), top = Math.floor(fy0 * H); const width = Math.min(W - left, Math.ceil((fx1 - fx0) * W)), height = Math.min(H - top, Math.ceil((fy1 - fy0) * H));
  if (width < 40 || height < 40) return null;
  let img = sharp(await base.clone().extract({ left, top, width, height }).toBuffer());
  if (overlay) {
    const ov = await sharp(overlay.data, { raw: { width: overlay.w, height: overlay.h, channels: 4 } }).resize(width, height, { fit: 'fill', kernel: 'nearest' }).png().toBuffer();
    img = sharp(await img.composite([{ input: ov }]).toBuffer());
  }
  // Y a-t-il du texte à côté de l'illustration dans la page ? (pour reproduire la disposition)
  if (page) {
    const { w, h, lab } = page; const ya = Math.floor(fy0 * h), yb = Math.min(h, Math.ceil(fy1 * h)), xa = Math.floor(fx0 * w), xb = Math.min(w, Math.ceil(fx1 * w)); let cnt = 0;
    for (let y = ya; y < yb; y++) for (let x = 0; x < w; x++) if ((x < xa || x >= xb) && lab[y * w + x]) cnt++;
    beside = cnt / Math.max(1, (yb - ya) * (w - (xb - xa))) > 0.03;
  }
  const out = await img.resize({ width: 1400, withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return { buf: out, x0: fx0, x1: fx1, beside };
}

/* Disposition à reproduire : { side: 'l' | 'r' | 'c', width: % de la largeur du texte }. */
export function layoutOf(r) {
  const wf = (r.x1 - r.x0) / 0.88;                      // la colonne de texte occupe environ 88 % de la page
  const width = Math.round(Math.min(100, Math.max(18, wf * 100)));
  const cx = (r.x0 + r.x1) / 2;
  if (!r.beside || width > 62) return { side: 'c', width: Math.max(width, 30) };
  return { side: cx < 0.5 ? 'l' : 'r', width: Math.min(width, 55) };
}

/* ───────── Repérage par le modèle ───────── */

const DETECT_PROMPT = `Cette image est une page d'un cours d'étudiant. Repère chaque illustration qui fait partie du contenu du cours : schéma, dessin, figure anatomique, graphique, courbe, photographie, reproduction d'œuvre.
Pour chacune, donne le cadre le plus serré qui la contient EN ENTIER : le dessin lui-même, toutes ses étiquettes et annotations (y compris celles reliées par un trait ou une flèche, et les repères d'orientation comme « Ht », « Avant », « Droite »), et sa légende du type « Figure 3 - … » ou « Tableau 1 - … » quand elle est placée juste dessous ou juste dessus. Aucune étiquette ne doit être coupée par un bord du cadre.
Le cadre ne contient QUE l'illustration. Il ne doit contenir aucun texte du cours : ni paragraphe, ni liste à puces, ni titre de partie, ni tableau placé à côté ou au-dessus. Si une liste ou un tableau jouxte l'illustration, arrête le cadre au bord de l'illustration.
Deux dessins voisins qui partagent une même légende forment une seule illustration.
Pour chaque élément, indique son type : "illustration" pour un vrai schéma, dessin, graphique ou photo du cours ; "texte" pour un tableau, un encadré ou une bulle qui ne contient que du texte ; "decor" pour un logo, l'image décorative d'une page de couverture, un en-tête, un pied de page ou un filet.
Réponds en JSON : une liste d'objets {"box_2d":[ymin,xmin,ymax,xmax],"type":"…","label":"contenu en quelques mots"} avec des coordonnées normalisées de 0 à 1000. Liste vide s'il n'y a rien.`;

const DETECT_MODEL = 'gemini-3.8-flash'; // nettement plus stable que 2.5 pour situer un cadre sur une page (essais du 5 déc. 2026)
const BOX = { type: 'array', items: { type: 'integer' } };
const okBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v));
const clampBox = (b) => { const v = b.map((x) => Math.min(1000, Math.max(0, Math.round(x)))); return [Math.min(v[0], v[2]), Math.min(v[1], v[3]), Math.max(v[0], v[2]), Math.max(v[1], v[3])]; };

async function pool(items, size, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }

/* pageBufs : { numéro de page: Buffer image }. Renvoie [{ n, page, box:[ymin,xmin,ymax,xmax], label }] dans l'ordre du document. */
export async function detectFigures(genAI, pageBufs, max = 40) {
  const sharp = await loadSharp();
  const cfg = { temperature: 0, responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } };
  const detector = genAI.getGenerativeModel({ model: DETECT_MODEL, generationConfig: { ...cfg, responseSchema: { type: 'array', items: { type: 'object', properties: { box_2d: BOX, type: { type: 'string', enum: ['illustration', 'texte', 'decor'] }, label: { type: 'string' } }, required: ['box_2d', 'type', 'label'] } } } });
  const pages = Object.keys(pageBufs).map(Number).sort((a, b) => a - b);
  const norm = {}; const found = {};
  await pool(pages, 8, async (pg) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        norm[pg] = norm[pg] || await sharp(pageBufs[pg]).rotate().resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true });
        const r = await detector.generateContent([{ text: DETECT_PROMPT }, { inlineData: { mimeType: 'image/jpeg', data: norm[pg].data.toString('base64') } }]);
        const arr = JSON.parse(r.response.text());
        found[pg] = (Array.isArray(arr) ? arr : []).filter((f) => f?.type === 'illustration' && okBox(f.box_2d))
          .map((f) => ({ box: clampBox(f.box_2d), label: String(f.label || '').replace(/[\[\]\n«»]/g, ' ').slice(0, 80) }))
          .filter((f) => f.box[2] - f.box[0] >= 40 && f.box[3] - f.box[1] >= 40)
          .sort((a, b) => a.box[0] - b.box[0]);
        return;
      } catch (e) { if (attempt) console.error('[figures repérage]', pg, e?.message); }
    }
  });
  const list = [];
  for (const pg of pages) for (const f of found[pg] || []) if (list.length < max) list.push({ n: list.length + 1, page: pg, ...f });

  return list;
}
