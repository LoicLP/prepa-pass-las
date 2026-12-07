import { GoogleGenerativeAI } from '@google/generative-ai';
import { alertAdmin } from '@/lib/alert';
import { admin, userFrom, readJson, writeJson, sectionsOf, qcmCoursPrompt, isPremium } from '@/lib/mesCours';
import { FREE_DAILY_QCM } from '@/lib/promo';

export const maxDuration = 180;

const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');
// Le modèle perd parfois l'apostrophe des élisions (« l anatomie », « qu il », « L ostéologie ») : on la remet.
const ELISION = /(^|[^\p{L}])(qu|jusqu|lorsqu|puisqu|Qu|L|[ldjmnstc]) (?=[aeiouyhàâäéèêëîïôöûüœ])/gu;
const clean = (s, max) => String(s || '').replace(/<[^>]+>/g, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').replace(ELISION, '$1$2’').trim().slice(0, max);
const COUNTS = [10, 20, 30, 40];
const PER_CALL = 20;      // au-delà, la rédaction est partagée entre plusieurs appels en parallèle (parties différentes)
const HISTORY_MAX = 400;  // énoncés déjà posés, gardés par cours pour ne pas reposer les mêmes questions
const AVOID_MAX = 100;    // dont les plus récents sont rappelés au modèle

async function load(request, params) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return { res: Response.json({ error: 'Connexion requise.' }, { status: 401 }) };
  if (!okId(id)) return { res: Response.json({ error: 'Cours introuvable.' }, { status: 404 }) };
  const sb = admin();
  const cours = await readJson(sb, `${user.id}/cours/${id}.json`, null);
  if (!cours) return { res: Response.json({ error: 'Cours introuvable.' }, { status: 404 }) };
  return { user, sb, cours, sections: sectionsOf(cours.html), historyPath: `${user.id}/cours/${id}/qcm-history.json` };
}

/* Parties du cours sur lesquelles s'entraîner. */
export async function GET(request, { params }) {
  const ctx = await load(request, params); if (ctx.res) return ctx.res;
  const history = await readJson(ctx.sb, ctx.historyPath, []);
  return Response.json({ sections: ctx.sections.map((s) => ({ i: s.i, title: s.title, chars: s.text.length })), counts: COUNTS, asked: Array.isArray(history) ? history.length : 0 });
}

/* Repartir de zéro : oublie les questions déjà posées sur ce cours. */
export async function DELETE(request, { params }) {
  const ctx = await load(request, params); if (ctx.res) return ctx.res;
  await writeJson(ctx.sb, ctx.historyPath, []);
  return Response.json({ asked: 0 });
}

// Sépare les parties en groupes de longueur proche (dans l'ordre du cours), un groupe par appel.
function splitSections(sections, groups) {
  const total = sections.reduce((t, s) => t + s.text.length, 0); const out = [[]]; let acc = 0;
  for (const s of sections) {
    if (out.length < groups && acc >= (total / groups) * out.length && out[out.length - 1].length) out.push([]);
    out[out.length - 1].push(s); acc += s.text.length;
  }
  return out;
}

/* Rédige un entraînement : { section: numéro de partie | 'all', n: 5 | 10 | 20, avoid: [énoncés déjà posés] }. */
export async function POST(request, { params }) {
  const ctx = await load(request, params); if (ctx.res) return ctx.res;
  const { user, sb, cours, sections } = ctx;
  if (!process.env.GEMINI_API_KEY) return Response.json({ error: 'Service indisponible.' }, { status: 503 });
  let body; try { body = await request.json(); } catch { body = {}; }
  if (!sections.length) return Response.json({ error: 'Ce cours est trop court pour en tirer des QCM.' }, { status: 422 });
  const all = body?.section === 'all' || body?.section == null;
  const sec = all ? null : sections.find((s) => s.i === Number(body.section));
  if (!all && !sec) return Response.json({ error: 'Partie introuvable.' }, { status: 400 });
  // 10, 20, 30, 40 depuis l'entraînement ; n'importe quelle part (2 à 40) quand un examen répartit ses questions entre plusieurs cours.
  let n = Number.isFinite(Number(body?.n)) ? Math.max(2, Math.min(40, Math.round(Number(body.n)))) : 10;
  // Plan gratuit : ces QCM comptent dans les FREE_DAILY_QCM questions du jour (même compteur que QCMClient.startQuiz).
  const premium = await isPremium(sb, user);
  const today = new Date().toISOString().split('T')[0];
  let usedToday = 0;
  if (!premium) {
    const { data: prof } = await sb.from('user_profiles').select('qcm_today_date, qcm_today_count').eq('id', user.id).maybeSingle();
    usedToday = prof?.qcm_today_date === today ? (prof.qcm_today_count || 0) : 0;
    const remaining = FREE_DAILY_QCM - usedToday;
    if (remaining <= 0) return Response.json({ error: `Tes ${FREE_DAILY_QCM} QCM du jour sont faits. Reviens demain, ou passe en Premium pour continuer.`, code: 'daily_limit' }, { status: 429 });
    n = Math.min(n, remaining);
  }
  const toText = (list) => list.map((s) => `### ${s.title}\n${s.text}`).join('\n\n').slice(0, 90000);
  const text = toText(all ? sections : [sec]);
  n = Math.min(n, Math.max(3, Math.round(text.length / 180))); // une partie courte ne porte pas 40 questions sans se répéter
  const stored = await readJson(sb, ctx.historyPath, []);
  const history = Array.isArray(stored) ? stored : [];
  const avoid = [...new Set([...history.slice(-AVOID_MAX), ...(Array.isArray(body?.avoid) ? body.avoid : [])].map((q) => clean(q, 200)).filter(Boolean))].slice(-AVOID_MAX);
  // Plus de PER_CALL questions sur tout le cours : plusieurs appels en parallèle, chacun sur un groupe de parties.
  const groups = all && n > PER_CALL ? splitSections(sections, Math.min(Math.ceil(n / PER_CALL), sections.length)) : [all ? sections : [sec]];
  const share = (k) => Math.round((n * groups[k].reduce((t, s) => t + s.text.length, 0)) / Math.max(1, groups.reduce((t, g) => t + g.reduce((u, s) => u + s.text.length, 0), 0)));
  try {
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: 'gemini-3.8-flash', generationConfig: { temperature: 0.6, maxOutputTokens: 32768, responseMimeType: 'application/json', responseSchema: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, multi: { type: 'boolean' }, options: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, correct: { type: 'boolean' } }, required: ['text', 'correct'] } }, explanation: { type: 'string' }, source: { type: 'string' } }, required: ['question', 'multi', 'options', 'explanation', 'source'] } } } });
    const scopeOf = (g) => (!all ? `la partie « ${sec.title} »` : groups.length > 1 ? `les parties ${g.map((s) => `« ${s.title} »`).join(', ')}` : 'tout le cours');
    const results = await Promise.allSettled(groups.map((g, k) => model.generateContent(qcmCoursPrompt(cours.title, scopeOf(g), toText(g), Math.max(2, groups.length > 1 ? share(k) : n), avoid))
      .then((r) => JSON.parse(r.response.text()))));
    const failed = results.find((r) => r.status === 'rejected');
    if (results.every((r) => r.status === 'rejected')) throw failed.reason;
    const arr = results.flatMap((r) => (r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : []));
    const questions = arr.map((q) => {
      const options = (Array.isArray(q?.options) ? q.options : []).map((o) => ({ text: clean(o?.text, 300), correct: !!o?.correct })).filter((o) => o.text).slice(0, 5);
      const nb = options.filter((o) => o.correct).length;
      // Question bancale (aucune bonne réponse, ou toutes vraies) : on l'écarte plutôt que de la poser.
      if (options.length < 3 || nb === 0 || nb === options.length) return null;
      return { question: clean(q?.question, 400), multi: nb > 1, options, explanation: clean(q?.explanation, 900), source: clean(q?.source, 120).replace(/^[#\s]+/, '') || (sec ? sec.title : '') };
    }).filter((q) => q && q.question.length > 8).slice(0, n);
    if (questions.length < Math.min(2, n)) return Response.json({ error: 'Impossible de rédiger des QCM sur cette partie. Réessaie, ou choisis une partie plus longue.' }, { status: 422 });
    if (!premium) {
      await sb.from('user_profiles').upsert({ id: user.id, qcm_today_date: today, qcm_today_count: usedToday + questions.length, updated_at: new Date().toISOString() })
        .then(({ error }) => { if (error) console.error('[mes-cours qcm quota]', error.message); });
    }
    const asked = [...history, ...questions.map((q) => q.question)].slice(-HISTORY_MAX);
    await writeJson(sb, ctx.historyPath, asked).catch((e) => console.error('[mes-cours qcm history]', e?.message || e));
    return Response.json({ questions, scope: all ? 'Tout le cours' : sec.title, asked: asked.length });
  } catch (e) {
    const msg = String(e?.message || e);
    console.error('[mes-cours qcm]', msg);
    if (/402|429|quota|credit|billing/i.test(msg)) alertAdmin('mes-cours-gemini', { subject: 'Mes cours : QCM indisponibles (Gemini)', lines: [msg.slice(0, 400)] }).catch(() => {});
    return Response.json({ error: 'La rédaction des QCM a échoué. Réessaie dans un instant.' }, { status: 502 });
  }
}
