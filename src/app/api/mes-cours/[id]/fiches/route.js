import { createHash } from 'crypto';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { alertAdmin } from '@/lib/alert';
import { admin, userFrom, readJson, writeJson, sectionsOf, ficheMemoPrompt } from '@/lib/mesCours';

export const maxDuration = 120;

const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');
// Texte brut ; seuls les ** ** (mots-clés) sont conservés, le lecteur les met en gras.
const clean = (s, max) => String(s || '').replace(/<[^>]+>/g, '').replace(/^\s*[-•*]\s+/, '').replace(/\s+/g, ' ').trim().slice(0, max);
const list = (a, max, len) => (Array.isArray(a) ? a : []).map((x) => clean(x, len)).filter((x) => x.length > 2).slice(0, max);

async function load(request, params) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return { res: Response.json({ error: 'Connexion requise.' }, { status: 401 }) };
  if (!okId(id)) return { res: Response.json({ error: 'Cours introuvable.' }, { status: 404 }) };
  const sb = admin();
  const cours = await readJson(sb, `${user.id}/cours/${id}.json`, null);
  if (!cours) return { res: Response.json({ error: 'Cours introuvable.' }, { status: 404 }) };
  // Une fiche = un fichier, nommé d'après le titre de sa partie : plusieurs fiches peuvent être rédigées en même temps sans s'écraser.
  const sections = sectionsOf(cours.html);
  const pathOf = (s) => `${user.id}/cours/${id}/fiches/${createHash('sha1').update(s.title).digest('hex').slice(0, 16)}.json`;
  return { user, sb, cours, sections, pathOf };
}

async function readAll(sb, sections, pathOf) {
  const out = {};
  await Promise.all(sections.map(async (s) => { const f = await readJson(sb, pathOf(s), null); if (f) out[s.i] = f; }));
  return out;
}

const view = (sections, fiches) => ({ sections: sections.map((s) => ({ i: s.i, title: s.title })), fiches });

/* Parties du cours + fiches mémo déjà rédigées. */
export async function GET(request, { params }) {
  const ctx = await load(request, params); if (ctx.res) return ctx.res;
  return Response.json(view(ctx.sections, await readAll(ctx.sb, ctx.sections, ctx.pathOf)));
}

/* Rédige (ou réécrit) la fiche mémo d'une partie. */
export async function POST(request, { params }) {
  const ctx = await load(request, params); if (ctx.res) return ctx.res;
  const { user, sb, cours, sections, pathOf } = ctx;
  if (!process.env.GEMINI_API_KEY) return Response.json({ error: 'Service indisponible.' }, { status: 503 });
  let body; try { body = await request.json(); } catch { body = {}; }
  const sec = sections.find((s) => s.i === Number(body?.section));
  if (!sec) return Response.json({ error: 'Partie introuvable.' }, { status: 400 });
  try {
    const strs = { type: 'array', items: { type: 'string' } };
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: 'gemini-3.8-flash', generationConfig: { temperature: 0.2, maxOutputTokens: 16384, responseMimeType: 'application/json', responseSchema: { type: 'object', properties: { essentiel: strs, definitions: { type: 'array', items: { type: 'object', properties: { terme: { type: 'string' }, definition: { type: 'string' } }, required: ['terme', 'definition'] } }, chiffres: strs, pieges: strs }, required: ['essentiel', 'definitions', 'chiffres', 'pieges'] } } });
    const r = await model.generateContent(ficheMemoPrompt(cours.title, sec.title, sec.text.slice(0, 60000)));
    const j = JSON.parse(r.response.text());
    const fiche = {
      essentiel: list(j?.essentiel, 8, 320),
      definitions: (Array.isArray(j?.definitions) ? j.definitions : []).map((d) => ({ t: clean(d?.terme, 80).replace(/\*\*/g, ''), d: clean(d?.definition, 320) })).filter((d) => d.t && d.d).slice(0, 12),
      chiffres: list(j?.chiffres, 12, 160),
      pieges: list(j?.pieges, 6, 320),
      createdAt: new Date().toISOString(),
    };
    if (!fiche.essentiel.length && !fiche.definitions.length) return Response.json({ error: 'Cette partie ne contient pas assez de notions pour en faire une fiche.' }, { status: 422 });
    await writeJson(sb, pathOf(sec), fiche);
    return Response.json({ i: sec.i, fiche });
  } catch (e) {
    const msg = String(e?.message || e);
    console.error('[mes-cours fiches]', msg);
    if (/402|429|quota|credit|billing/i.test(msg)) alertAdmin('mes-cours-gemini', { subject: 'Mes cours : fiches mémo indisponibles (Gemini)', lines: [msg.slice(0, 400)] }).catch(() => {});
    return Response.json({ error: 'La rédaction de la fiche a échoué. Réessaie dans un instant.' }, { status: 502 });
  }
}
