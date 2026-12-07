import { admin, userFrom } from '@/lib/mesCours';
import { DETAILS_BUCKET, ensureDetailsBucket } from '@/lib/qcmDetails';

/* Détail des QCM passés : les questions, la réponse donnée et la correction, pour pouvoir
   relire une session et la refaire. Un fichier JSON privé par session :
   qcm-details/<uid>/<sessionId>.json. On garde les 50 plus récents, comme l'historique. */
const KEEP = 50;
const MAX_BYTES = 400 * 1024;

const clean = (v, n) => String(v ?? '').slice(0, n);

export async function POST(request) {
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  let body; try { body = await request.json(); } catch { return Response.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const id = String(body?.id || '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: 'Session inconnue.' }, { status: 400 });
  const items = (Array.isArray(body?.items) ? body.items : []).slice(0, 100).map((it) => ({
    question: clean(it?.question, 2000),
    subject: clean(it?.subject, 40) || null,
    explanation: clean(it?.explanation, 3000) || null,
    options: (Array.isArray(it?.options) ? it.options : []).slice(0, 8).map((o) => ({ text: clean(o?.text, 600), correct: !!o?.correct })),
    selected: Number.isInteger(it?.selected) ? it.selected : null,
    picked: Array.isArray(it?.picked) ? it.picked.filter(Number.isInteger).slice(0, 8) : undefined, // examen : une ou plusieurs cases cochées
    multi: !!it?.multi,
    idk: !!it?.idk,
    correct: !!it?.correct,
  })).filter((it) => it.question && it.options.length >= 2);
  if (!items.length) return Response.json({ error: 'Aucune question.' }, { status: 400 });
  const doc = {
    id, savedAt: new Date().toISOString(),
    topic: body?.topic && typeof body.topic === 'object' ? {
      type: clean(body.topic.type, 20) || 'custom', subject: clean(body.topic.subject, 40) || null,
      subjectName: clean(body.topic.subjectName, 120), title: clean(body.topic.title, 200),
      ...(Number.isFinite(body.topic.durationMin) ? { durationMin: Math.max(1, Math.min(240, Math.round(body.topic.durationMin))) } : {}),
      ...(Number.isFinite(body.topic.count) ? { count: Math.round(body.topic.count) } : {}),
      ...(body.topic.exam ? { exam: true } : {}),
    } : null,
    items,
  };
  const json = JSON.stringify(doc);
  if (json.length > MAX_BYTES) return Response.json({ error: 'Session trop volumineuse.' }, { status: 413 });

  const sb = admin();
  try {
    await ensureDetailsBucket(sb);
    const { error } = await sb.storage.from(DETAILS_BUCKET).upload(`${user.id}/${id}.json`, Buffer.from(json), { contentType: 'application/json', upsert: true });
    if (error) throw error;
    // Ménage : on ne garde que les KEEP sessions les plus récentes.
    const { data: list } = await sb.storage.from(DETAILS_BUCKET).list(user.id, { limit: 200, sortBy: { column: 'created_at', order: 'desc' } });
    const old = (list || []).slice(KEEP).map((f) => `${user.id}/${f.name}`);
    if (old.length) await sb.storage.from(DETAILS_BUCKET).remove(old);
    return Response.json({ ok: true });
  } catch (e) {
    console.error('[qcm-details POST]', e?.message);
    return Response.json({ error: 'Enregistrement impossible.' }, { status: 500 });
  }
}
