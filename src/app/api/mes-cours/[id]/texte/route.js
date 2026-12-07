import { GoogleGenerativeAI } from '@google/generative-ai';
import { alertAdmin } from '@/lib/alert';
import { admin, userFrom, readJson, writeJson, readIndex, writeIndex, BUCKET, textToHtml, TRANSCRIBE_PROMPT, splitTranscribed } from '@/lib/mesCours';

export const maxDuration = 300;
const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');

/* Cours déposé tel quel sans texte (photos, PDF scanné) : on lit son texte une fois,
   au premier passage en fiches mémo ou en QCM. Le cours affiché reste le document d'origine. */
export async function POST(request, { params }) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!okId(id)) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  if (!process.env.GEMINI_API_KEY) return Response.json({ error: 'Service indisponible.' }, { status: 503 });
  const sb = admin(); const path = `${user.id}/cours/${id}.json`;
  const c = await readJson(sb, path, null);
  if (!c) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  if (!c.raw || c.textReady) return Response.json({ html: c.html || '', textReady: !!c.textReady });
  try {
    const parts = [];
    for (const f of c.files || []) {
      const { data: blob, error } = await sb.storage.from(BUCKET).download(`${user.id}/cours/${id}/${f.path}`);
      if (error) throw error;
      parts.push({ inlineData: { mimeType: f.type, data: Buffer.from(await blob.arrayBuffer()).toString('base64') } });
    }
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: 'gemini-2.5-flash', generationConfig: { temperature: 0, maxOutputTokens: 65536, thinkingConfig: { thinkingBudget: 0 } } });
    const res = await model.generateContent([{ text: TRANSCRIBE_PROMPT }, ...parts]);
    const truncated = res.response.candidates?.[0]?.finishReason === 'MAX_TOKENS';
    const html = textToHtml(splitTranscribed(res.response.text() || ''));
    const chars = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    if (chars < 120) return Response.json({ error: 'Impossible de lire le texte de ce document. Vérifie qu’il est net, ou importe-le avec la mise en forme.' }, { status: 422 });
    const textReady = true;
    await writeJson(sb, path, { ...c, html, textReady, chars, updatedAt: new Date().toISOString() });
    await writeIndex(sb, user.id, (await readIndex(sb, user.id)).map((x) => (x.id === id ? { ...x, textReady, chars } : x)));
    return Response.json({ html, textReady, truncated });
  } catch (e) {
    const msg = String(e?.message || e);
    console.error('[mes-cours texte]', msg);
    if (/402|429|quota|credit|billing/i.test(msg)) alertAdmin('mes-cours-gemini', { subject: 'Mes cours : lecture du texte indisponible (Gemini)', lines: [msg.slice(0, 400)] }).catch(() => {});
    return Response.json({ error: 'La lecture de ton cours a échoué. Réessaie dans un instant.' }, { status: 502 });
  }
}
