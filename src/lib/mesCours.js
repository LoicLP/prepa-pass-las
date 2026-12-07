/* « Mes cours » : cours importés par l'étudiant (photos ou fichier), mis en forme par l'IA.
   Stockage dans un bucket Supabase privé, une arborescence par utilisateur :
     <uid>/index.json          liste des cours (titre, date, source)
     <uid>/cours/<id>.json     contenu mis en forme (HTML restreint)
     <uid>/cours/<id>/fig-N.jpg schémas recadrés depuis les pages d'origine
     <uid>/tmp/<lot>/<n>       fichiers en cours d'import, supprimés après traitement
     <uid>/tmp/<lot>/pN.jpg    pages d'un PDF rendues en image par le navigateur (pour recadrer les schémas)
   Tout passe par les routes /api/mes-cours avec la clé de service : le bucket n'a aucune
   règle d'accès publique, un étudiant ne peut lire que son propre dossier. */
import { createClient } from '@supabase/supabase-js';
import { SUBJECTS } from '@/data/subjects';

export const BUCKET = 'mes-cours';
export const MAX_COURS = 70;                 // par étudiant Premium
export const MAX_COURS_FREE = 1;             // par étudiant en plan gratuit
export const MAX_FILES = 12;                 // photos par import
export const MAX_TOTAL_BYTES = 18 * 1024 * 1024; // limite d'une requête Gemini « inline » (20 Mo) avec marge
export const MAX_PDF_PAGES = 60;             // pages d'un PDF rendues en image pour y recadrer les schémas
export const MAX_PAGES_BYTES = 45 * 1024 * 1024;
export const MAX_FIGS = 40;                  // schémas par cours
export const ACCEPTED = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'text/markdown': 'md',
};

export function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}

/** Utilisateur connecté d'après l'en-tête Authorization, ou null. */
export async function userFrom(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  try {
    const { data: { user }, error } = await admin().auth.getUser(token);
    return error ? null : user;
  } catch { return null; }
}

/** Premium : abonnement payant uniquement (plus d'essai offert, même règle que PremiumContext). */
export async function isPremium(sb, user) {
  try {
    const { data } = await sb.from('user_profiles').select('tier').eq('id', user.id).single();
    if (data?.tier === 'essentiel' || data?.tier === 'premium+') return true;
  } catch {}
  return false;
}
/* Droit d'importer, selon l'offre.
   Premium (ou essai) : MAX_COURS cours gardés en même temps, une suppression libère une place.
   Plan gratuit : MAX_COURS_FREE import À VIE — supprimer le cours ne rend pas l'import.
   Le nombre d'imports déjà faits est tenu dans <uid>/imports.json (au moins le nombre de cours présents). */
const importsPath = (uid) => `${uid}/imports.json`;
async function importsDone(sb, uid, index) {
  const d = await readJson(sb, importsPath(uid), null);
  return Math.max(Number(d?.count) || 0, index.length);
}
export async function countImport(sb, uid, index) {
  await writeJson(sb, importsPath(uid), { count: (await importsDone(sb, uid, index)) + 1 });
}
export async function quota(sb, user) {
  const index = await readIndex(sb, user.id);
  if (await isPremium(sb, user)) return { index, max: MAX_COURS, free: false, spent: false, blocked: index.length >= MAX_COURS };
  const spent = (await importsDone(sb, user.id, index)) >= MAX_COURS_FREE;
  return { index, max: MAX_COURS_FREE, free: true, spent, blocked: spent };
}
export const limitMessage = (q) => q.free
  ? `Tu as déjà utilisé l’import inclus dans le plan gratuit. Passe en Premium pour importer jusqu’à ${MAX_COURS} cours.`
  : `Tu as atteint la limite de ${q.max} cours. Supprimes-en un pour en importer un nouveau.`;

let bucketReady = false;
export async function ensureBucket(sb) {
  if (bucketReady) return;
  const { data } = await sb.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await sb.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw error;
  }
  bucketReady = true;
}

export async function readJson(sb, path, fallback) {
  // Lecture directe avec un paramètre unique : le CDN du stockage peut sinon renvoyer l'ancienne
  // version d'un fichier pendant un moment après sa modification (cours corrigé, renommé…).
  try {
    const api = sb.storage.from(BUCKET);
    const res = await api.fetch(`${api.url}/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}?v=${Date.now()}`, { headers: api.headers, cache: 'no-store' });
    if (!res.ok) return fallback;
    return JSON.parse(await res.text());
  } catch { return fallback; }
}
export async function writeJson(sb, path, value) {
  const { error } = await sb.storage.from(BUCKET).upload(path, JSON.stringify(value), { contentType: 'application/json', upsert: true, cacheControl: '0' });
  if (error) throw error;
}
export const readIndex = (sb, uid) => readJson(sb, `${uid}/index.json`, []);
export const writeIndex = (sb, uid, list) => writeJson(sb, `${uid}/index.json`, list);

/** Supprime tout le dossier d'un étudiant (suppression de compte). */
export async function removeAllFor(sb, uid) {
  const walk = async (dir) => {
    const { data } = await sb.storage.from(BUCKET).list(dir, { limit: 1000 });
    for (const f of data || []) {
      if (f.id === null) await walk(`${dir}/${f.name}`);       // sous-dossier
      else await sb.storage.from(BUCKET).remove([`${dir}/${f.name}`]);
    }
  };
  try { await walk(uid); } catch (e) { console.error('[mes-cours removeAllFor]', e?.message); }
}

/* HTML restreint : seules ces balises survivent, sans aucun attribut (sauf colspan/rowspan). */
const ALLOWED = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'u', 'sub', 'sup', 'mark', 'br', 'hr', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'code', 'pre']);
export function sanitizeCourseHtml(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (_, close, tag, attrs) => {
      const t = tag.toLowerCase();
      if (!ALLOWED.has(t)) return '';
      if (close) return `</${t}>`;
      let keep = '';
      if (t === 'td' || t === 'th') {
        const c = /\bcolspan\s*=\s*["']?(\d{1,2})/i.exec(attrs); const r = /\browspan\s*=\s*["']?(\d{1,2})/i.exec(attrs);
        if (c) keep += ` colspan="${c[1]}"`; if (r) keep += ` rowspan="${r[1]}"`;
      }
      return `<${t}${keep}>`;
    })
    // En-tête de tableau vide (aucun texte) : on le retire plutôt que d'afficher un bandeau creux
    // …et une « ligne d'en-têtes » qui contient des cellules ordinaires est en réalité une ligne du tableau
    .replace(/<thead>([\s\S]*?)<\/thead>/gi, (m, inner) => (!inner.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim() ? '' : /<td\b/i.test(inner) ? inner : m))
    .trim();
}

const FORMAT_BASE = `Tu reçois le cours d'un étudiant en première année de santé (PASS/LAS) : photos de notes manuscrites ou de polycopiés, ou un fichier.
Ta seule mission : RETRANSCRIRE ce cours et le METTRE EN FORME proprement. Tu ne modifies pas son contenu.

RÈGLES DE FIDÉLITÉ (absolues) :
- Reprends tout le contenu, dans l'ordre du document. N'ajoute rien, ne retire rien, ne résume pas, ne reformule pas, ne corrige pas le fond.
- Aucune explication, exemple, définition ou commentaire de ta part. Aucune introduction ni conclusion ajoutée.
- Conserve les termes, chiffres, unités, formules, abréviations et exemples tels qu'ils sont écrits. Tu peux seulement corriger une faute de frappe ou d'orthographe évidente.
- Passage illisible ou coupé : écris [illisible] à cet endroit, n'invente jamais. Seulement quand du texte est bien présent mais que tu ne peux pas le lire (écriture, flou, page coupée) : une puce, une flèche, un tiret ou une ligne laissés vides dans le document ne sont pas des passages illisibles, ne les retranscris pas du tout.
- Schéma, figure, dessin, graphique, courbe, photographie ou image : ne le décris pas et ne retranscris pas les annotations écrites à l'intérieur. %%FIGURES%% Ne retranscris pas non plus la légende ou le titre placé sous l'illustration (« Figure 2 - … », « Tableau 1 - … ») : il est déjà dans l'image. Un tableau de texte n'est pas une illustration : retranscris-le en table.
- Plusieurs photos : ce sont les pages successives du même cours, dans l'ordre fourni. Enchaîne-les sans répéter ce qui se chevauche.

MISE EN FORME :
- Réponds uniquement en HTML, sans balise html/head/body, sans attribut, sans bloc de code Markdown.
- Balises autorisées : h2, h3, h4, p, ul, ol, li, strong, em, u, mark, sub, sup, br, hr, blockquote, table, thead, tbody, tr, th, td.
- Fais ressortir la structure déjà présente dans le cours : titres et sous-titres en h2/h3/h4, énumérations en listes, tableaux en table, mots soulignés ou encadrés par l'étudiant en strong.
- Surlignage : entoure de <mark>…</mark> les idées importantes à retenir pour le concours : définition d'une notion, règle ou convention, chiffre clé, exception, piège signalé par le professeur. Tu surlignes des mots du cours tels quels, sans en changer ni en ajouter un seul. Surligne le passage utile seulement (une proposition, 3 à 15 mots), jamais un paragraphe entier ni un titre, et pas plus d'un passage sur trois ou quatre phrases : si tout est surligné, plus rien ne ressort. N'imbrique pas mark et strong sur le même passage.
- Définition, remarque ou « à retenir » que le cours présente déjà comme tel (encadré, « Définition : », « NB », « Attention », « À retenir ») : mets ce bloc dans un blockquote, sans changer son texte.
- Tableaux : la ligne d'en-têtes, s'il y en a une dans le cours, va dans thead avec des th ; s'il n'y en a pas, n'écris pas de thead (jamais d'en-tête vide ou inventé). Quand la première colonne nomme chaque ligne (une notion, puis sa description), ses cellules sont des th. Une cellule qui contient une énumération utilise ul/li.
- Formules : texte simple avec sub et sup (H<sub>2</sub>O, 10<sup>-3</sup>).
- Colonnes : quand le document place du texte côte à côte, une partie à gauche et une autre à droite de la page (mise en page sur deux colonnes, ou deux blocs de texte voisins), garde cette disposition. Écris seule sur une ligne [[COLONNES]], puis le contenu de la colonne de gauche, puis seule sur une ligne [[COLONNE]], puis le contenu de la colonne de droite, puis seule sur une ligne [[/COLONNES]]. Chaque colonne contient son propre HTML complet (titres, paragraphes, listes), dans l'ordre où on la lit de haut en bas. Trois colonnes au plus : ajoute alors un second [[COLONNE]]. Une nouvelle page, ou un passage qui reprend sur toute la largeur, ouvre un nouveau bloc. N'utilise pas ces balises pour un tableau (écris une table) ni pour une illustration placée à côté du texte (la balise de l'illustration suffit), ni quand le texte occupe simplement toute la largeur de la page.

PREMIÈRE LIGNE de ta réponse, avant le HTML : « TITRE: » suivi du titre du cours tel qu'il apparaît dans le document (ou, s'il n'y en a pas, de son sujet en six mots au plus).`;


/* Colonnes : les balises [[COLONNES]] / [[COLONNE]] / [[/COLONNES]] écrites par le modèle deviennent
   [[COLS]] / [[COL]] / [[/COLS]], seules entre deux blocs (jamais à l'intérieur d'un paragraphe).
   Un bloc mal formé (pas de fermeture, une seule colonne, colonne vide) est remis en texte continu. */
export function normalizeColumns(html) {
  const tag = (name) => new RegExp(`(?:<p>\\s*)?\\[\\[\\s*${name}\\s*\\]\\](?:\\s*<br\\s*/?>)?(?:\\s*</p>)?`, 'gi');
  let out = String(html || '')
    .replace(tag('COLONNES'), '\u0001').replace(tag('/\\s*COLONNES'), '\u0002').replace(tag('COLONNE'), '\u0003');
  out = out.replace(/\u0001([^\u0001\u0002]*?)\u0002/g, (_, inner) => {
    const cols = inner.split('\u0003').map((c) => c.trim());
    if (cols.length < 2 || cols.length > 3 || cols.some((c) => !c.replace(/<[^>]+>/g, '').trim() && !/\[\[SCHEMA/i.test(c))) return cols.join('\n');
    return `\n[[COLS]]\n${cols.join('\n[[COL]]\n')}\n[[/COLS]]\n`;
  });
  return out.replace(/[\u0001\u0002\u0003]/g, '');
}

/* figs : illustrations repérées au préalable, [{ n, page, box, label }]. null = pas d'image de page disponible. */
export function formatPrompt(figs, columns = []) {
  const rule = figs && figs.length
    ? `Les illustrations du document ont déjà été repérées, elles sont numérotées dans la liste « ILLUSTRATIONS » ci-dessous. Pour chacune, écris seule sur une ligne la balise [[SCHEMA n]] avec son numéro, à l'endroit du cours où se trouve le HAUT de l'illustration : juste avant le premier texte situé à sa hauteur ou plus bas. Le texte placé à côté de l'illustration dans le document vient donc APRÈS la balise, et le texte placé au-dessus vient avant. Ne coupe jamais une phrase ni une liste pour placer une balise : mets-la avant le paragraphe ou la liste. Chaque numéro de la liste doit apparaître une fois et une seule, y compris les photographies et reproductions d'œuvres. N'invente aucun autre numéro.`
    : `À son emplacement, écris seule sur une ligne la balise [[SCHEMA 0]].`;
  let out = FORMAT_BASE.replace('%%FIGURES%%', rule);
  if (columns.length) {
    const pages = columns.map((c) => `page ${c.page} (${c.cols} colonnes)`).join(', ');
    out += `\n\nDISPOSITION EN COLONNES (repérée automatiquement, à respecter) : ${pages}. Sur ces pages, le texte est disposé côte à côte, à gauche et à droite. Reproduis cette disposition avec les balises de colonnes, OBLIGATOIREMENT, et ne lis pas la page ligne par ligne d'un bord à l'autre : lis chaque colonne de haut en bas. Exemple :\n[[COLONNES]]\n<h2>Titre de la colonne de gauche</h2>\n<p>Texte de gauche…</p>\n[[COLONNE]]\n<h2>Titre de la colonne de droite</h2>\n<p>Texte de droite…</p>\n[[/COLONNES]]\nCe qui s'étend sur toute la largeur de la page (titre principal, paragraphe sous les deux colonnes) reste hors du bloc.`;
  }
  if (figs && figs.length) out += `\n\nILLUSTRATIONS (numéro, page ou photo, position [haut, gauche, bas, droite] sur 1000, contenu) :\n` + figs.map((f) => `${f.n} : page ${f.page}, [${f.box.join(', ')}], ${f.label}`).join('\n');
  return out;
}

/* ───────── Fiches mémo ───────── */

const plain = (h) => String(h || '').replace(/\[\[FIG:[^\]]*\]\]/g, ' ').replace(/\[\[\/?MAIN\]\]/gi, '').replace(/\[\[\/?COLS?\]\]/g, '\n').replace(/<\/(p|li|h[1-4]|tr|blockquote)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, '’').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

/** Découpe un cours en sections à réviser : ses grandes parties (h2), à défaut ses sous-parties (h3), à défaut le cours entier. */
export function sectionsOf(html) {
  const src = String(html || '');
  for (const tag of ['h2', 'h3']) {
    const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'gi'); const heads = [...src.matchAll(re)];
    if (heads.length < 2) continue;
    const out = [];
    const intro = plain(src.slice(0, heads[0].index));
    if (intro.length >= 300) out.push({ title: 'Introduction', text: intro });
    heads.forEach((m, k) => {
      const text = plain(src.slice(m.index + m[0].length, k + 1 < heads.length ? heads[k + 1].index : src.length));
      const title = plain(m[1]).replace(/\n/g, ' ').slice(0, 120) || `Partie ${k + 1}`;
      if (text.length >= 120) out.push({ title, text });
    });
    if (out.length >= 2) return out.map((s, i) => ({ i, ...s }));
  }
  const text = plain(src);
  return text.length >= 120 ? [{ i: 0, title: 'Tout le cours', text }] : [];
}

export const ficheMemoPrompt = (courseTitle, sectionTitle, text) => `Tu rédiges une FICHE MÉMO pour un étudiant en première année de santé (PASS/LAS), à partir d'une partie de SON cours. Une fiche mémo n'est pas un quiz : c'est le condensé à relire la veille du concours, ce qu'il faut absolument savoir de cette partie.

RÈGLES :
- Utilise uniquement ce qui est écrit dans le texte ci-dessous. N'ajoute aucune connaissance extérieure, aucun exemple, aucun moyen mnémotechnique qui n'y figure pas. Si le cours contient une erreur, tu la gardes : c'est son cours qui fait foi.
- Écris en français correct, avec tous les accents (é, è, à, ç, œ…), même si le texte source en manque.
- Condense, sans déformer : reprends les termes, chiffres et formulations du cours. Phrases courtes, style télégraphique accepté. Pas de phrase d'introduction, pas de commentaire.
- Entoure de ** ** les mots-clés à mémoriser (un à trois mots à chaque fois, pas des phrases entières). Aucune autre mise en forme : pas de HTML, pas de listes Markdown.
- Ne renvoie pas à un schéma ou à une image (« voir figure ») : la fiche se lit seule.

CHAMPS (laisse une liste vide quand la partie n'a rien à y mettre, n'invente pas pour remplir) :
- essentiel : les 3 à 8 idées à retenir de cette partie, dans l'ordre du cours. Une idée par élément, une à deux lignes au plus.
- definitions : les termes définis dans cette partie, avec leur définition telle que le cours la donne, en une ligne.
- chiffres : les nombres à connaître, chacun avec ce qu'il compte (« **206** os constants »).
- pieges : uniquement ce que le cours signale lui-même : exceptions, anciennes dénominations, « à ne pas confondre », points sur lesquels il insiste. N'imagine pas de confusion possible que le cours ne mentionne pas ; liste vide s'il n'y en a pas.

COURS : ${courseTitle}
PARTIE : ${sectionTitle}

TEXTE DE LA PARTIE :
${text}`;

/* ───────── Entraînement QCM sur le cours ───────── */

export const qcmCoursPrompt = (courseTitle, scope, text, n, avoid = []) => `Tu rédiges un entraînement de ${n} QCM pour un étudiant en première année de santé (PASS/LAS), portant sur SON cours et uniquement sur lui.

RÈGLE ABSOLUE : le texte ci-dessous est ta seule source.
- Chaque proposition vraie doit être affirmée par le texte. Chaque proposition fausse doit être contredite par le texte : fabrique-la en modifiant un élément du cours (un chiffre, un terme, une relation, une attribution inversée entre deux notions du cours), jamais en faisant appel à une connaissance extérieure.
- N'interroge sur rien qui ne figure pas dans le texte, même si c'est exact par ailleurs. Si le cours contient une erreur, c'est le cours qui fait foi.
- Aucune question qui oblige à voir un schéma ou une image.

FORMAT (celui du concours) :
- Exactement 4 options par question. Environ une question sur trois a PLUSIEURS propositions exactes (2 ou 3 vraies) : son énoncé commence alors par « Cochez la ou les propositions exactes » et "multi" vaut true. Les autres ont UNE seule proposition exacte et "multi" vaut false. Toujours au moins une proposition fausse.
- Énoncés et propositions courts et précis, sans ambiguïté, sans « selon le cours ». Pas de « toutes les réponses » ni « aucune des réponses ».
- Répartis les questions sur l'ensemble du texte, dans l'ordre du cours, en privilégiant ce qui tombe au concours : définitions, conventions, classifications, chiffres, oppositions de termes, exceptions.
- "explanation" : justifie en une à trois phrases, en citant ce que dit le cours, pourquoi les propositions vraies le sont et ce qui est faux dans les autres.
- "source" : le titre de la partie du cours d'où vient la question.
- Français correct avec tous les accents. Texte brut, sans HTML ni Markdown.
${avoid.length ? `\nL'étudiant a DÉJÀ fait ces questions sur ce cours : n'en repose aucune, même reformulée. Interroge d'autres notions, d'autres détails du texte, ou la même notion sous un angle vraiment différent (piège différent, autre chiffre, autre relation).\n${avoid.map((q) => `- ${q}`).join('\n')}\n` : ''}
COURS : ${courseTitle}
PORTÉE : ${scope}

TEXTE :
${text}`;

/* ---------- Matière d'un cours ----------
   Le modèle choisit parmi les matières du site à partir d'un extrait (texte et/ou 1 à 2 pages en image).
   Renvoie l'id de la matière, ou null s'il n'est pas sûr. */
export const SUBJECT_IDS = SUBJECTS.map((s) => s.id);
export const validSubject = (id) => (SUBJECT_IDS.includes(id) ? id : null);

export async function detectSubject(genAI, { text = '', images = [], hint = '' }) {
  const list = SUBJECTS.map((s) => `- ${s.id} : ${s.name} (${s.description})`).join('\n');
  const prompt = `Voici un extrait d'un cours de première année de santé (PASS/LAS)${hint ? `, intitulé « ${hint} »` : ''}.
Dans quelle matière ce cours se range-t-il ? Choisis UNE matière parmi cette liste :
${list}
Réponds uniquement par l'identifiant (le mot avant les deux-points), sans rien d'autre. Si aucune matière ne convient vraiment, réponds : aucune.`;
  const parts = [{ text: prompt }];
  if (text.trim()) parts.push({ text: `\n--- Extrait ---\n${text.slice(0, 6000)}` });
  for (const img of images.slice(0, 2)) parts.push({ inlineData: { mimeType: 'image/jpeg', data: img } });
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash', generationConfig: { temperature: 0, maxOutputTokens: 20, thinkingConfig: { thinkingBudget: 0 } } });
  const res = await model.generateContent(parts);
  const out = (res.response.text() || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  return validSubject(out);
}

/* ---------- Cours déposé tel quel (sans mise en forme) ----------
   Le document d'origine est gardé et affiché tel quel. Son texte brut, découpé en parties
   d'environ 6 000 caractères (« Pages 3 à 5 »), sert uniquement aux fiches mémo et aux QCM. */
const escHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function textToHtml(pages, { paged = true } = {}) {
  const list = (Array.isArray(pages) ? pages : [pages]).map((p) => String(p || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim());
  const groups = []; let cur = null;
  list.forEach((t, i) => {
    if (!cur || cur.len >= 6000) { cur = { from: i + 1, to: i + 1, texts: [], len: 0 }; groups.push(cur); }
    if (t) { cur.texts.push(t); cur.len += t.length; }
    cur.to = i + 1;
  });
  // Un seul long texte (fichier texte) : découpé à son tour en parties, aux sauts de paragraphe.
  if (!paged && groups.length === 1 && groups[0].len > 6000) {
    const paras = groups[0].texts.join('\n\n').split(/\n\s*\n/); const parts = [[]]; let len = 0;
    for (const p of paras) { if (len > 6000) { parts.push([]); len = 0; } parts[parts.length - 1].push(p); len += p.length; }
    return parts.map((ps, k) => `<h2>Partie ${k + 1}</h2>\n${ps.map((p) => `<p>${escHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('\n')}`).join('\n');
  }
  return groups.filter((g) => g.len).map((g) => {
    const head = !paged ? 'Tout le cours' : g.from === g.to ? `Page ${g.from}` : `Pages ${g.from} à ${g.to}`;
    return `<h2>${head}</h2>\n${g.texts.map((t) => t.split(/\n\s*\n/).map((p) => `<p>${escHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('\n')).join('\n')}`;
  }).join('\n');
}

export const TRANSCRIBE_PROMPT = `Tu reçois le cours d'un étudiant en première année de santé : photos de notes ou PDF scanné.
Retranscris fidèlement TOUT le texte, dans l'ordre de lecture, sans rien ajouter, résumer ni reformuler. Texte brut, sans HTML ni Markdown.
Ignore les schémas et les images (n'en décris aucun). Passage illisible : écris [illisible].
Avant le texte de chaque page ou photo, écris seule sur une ligne : === PAGE n === (n = numéro de la page ou de la photo, à partir de 1).`;

/** Découpe la sortie de TRANSCRIBE_PROMPT en textes de pages. */
export function splitTranscribed(raw) {
  const parts = String(raw || '').split(/^\s*=+\s*PAGE\s*\d+\s*=+\s*$/im).map((t) => t.trim());
  if (parts[0] === '') parts.shift();
  return parts.length ? parts : [String(raw || '')];
}
