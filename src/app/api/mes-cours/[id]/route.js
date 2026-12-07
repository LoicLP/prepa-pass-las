import { admin, userFrom, readIndex, writeIndex, readJson, writeJson, BUCKET, validSubject } from '@/lib/mesCours';

const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');

/* Contenu d'un cours. */
export async function GET(request, { params }) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!okId(id)) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  const c = await readJson(admin(), `${user.id}/cours/${id}.json`, null);
  if (!c) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  // Schémas : liens temporaires (2 h) vers les images recadrées, par numéro de figure.
  const figures = {};
  if (c.figs > 0) {
    const paths = Array.from({ length: c.figs }, (_, i) => `${user.id}/cours/${id}/fig-${i + 1}.jpg`);
    const { data } = await admin().storage.from(BUCKET).createSignedUrls(paths, 7200);
    (data || []).forEach((d, i) => { if (d?.signedUrl) figures[i + 1] = d.signedUrl; });
  }
  // Cours déposé tel quel : liens temporaires vers le document d'origine.
  let sources = [];
  if (c.raw && Array.isArray(c.files) && c.files.length) {
    const { data } = await admin().storage.from(BUCKET).createSignedUrls(c.files.map((f) => `${user.id}/cours/${id}/${f.path}`), 7200);
    sources = c.files.map((f, i) => ({ type: f.type, url: data?.[i]?.signedUrl || null }));
  }
  const { files, ...pub } = c; // eslint-disable-line no-unused-vars
  return Response.json({ cours: pub, figures, sources });
}

/* Renommer, changer de matière, ou compléter à la main un passage marqué [illisible]. */
export async function PATCH(request, { params }) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!okId(id)) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  let body; try { body = await request.json(); } catch { body = {}; }
  const patch = {};
  if (body?.title !== undefined) {
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) return Response.json({ error: 'Titre vide.' }, { status: 400 });
    patch.title = title;
  }
  if (body?.subject !== undefined) patch.subject = validSubject(String(body.subject || ''));
  const gap = body?.fillGap && typeof body.fillGap === 'object' ? body.fillGap : null;
  const fix = body?.editFill && typeof body.editFill === 'object' ? body.editFill : null;
  if (!Object.keys(patch).length && !gap && !fix) return Response.json({ error: 'Rien à modifier.' }, { status: 400 });
  const sb = admin(); const path = `${user.id}/cours/${id}.json`;
  const c = await readJson(sb, path, null);
  if (!c) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  // Texte tapé par l'étudiant : en texte brut, entouré de [[MAIN]]…[[/MAIN]] pour pouvoir le retrouver et le corriger.
  const typed = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\[\[\/?MAIN\]\]/gi, '');
  const conflict = () => Response.json({ error: 'Le cours a changé entre-temps : recharge la page.' }, { status: 409 });
  if (gap) {
    // Le n-ième [illisible] est remplacé par le texte saisi, ou retiré si le texte est vide.
    const index = Number(gap.index);
    const total = (String(c.html || '').match(/\[illisible\]/gi) || []).length;
    if (!Number.isInteger(index) || index < 0 || index >= total || (gap.total !== undefined && Number(gap.total) !== total)) return conflict();
    const text = typed(gap.text);
    let k = 0;
    patch.html = String(c.html).replace(/\[illisible\]/gi, (m) => (k++ === index ? (text ? `[[MAIN]]${text}[[/MAIN]]` : '') : m))
      .replace(/<(li|p)>\s*<\/\1>/g, ''); // puce ou paragraphe resté vide
  }
  if (fix) {
    // Correction d'un texte déjà tapé ; vide = on remet la marque [illisible].
    const index = Number(fix.index);
    const re = /\[\[MAIN\]\]([\s\S]*?)\[\[\/MAIN\]\]/gi;
    const total = (String(c.html || '').match(re) || []).length;
    if (!Number.isInteger(index) || index < 0 || index >= total || (fix.total !== undefined && Number(fix.total) !== total)) return conflict();
    const text = typed(fix.text);
    let k = 0;
    patch.html = String(c.html).replace(re, (m) => (k++ === index ? (text ? `[[MAIN]]${text}[[/MAIN]]` : '[illisible]') : m));
  }
  const updatedAt = new Date().toISOString();
  try {
    await writeJson(sb, path, { ...c, ...patch, updatedAt });
    const { html: _html, ...meta } = patch; // l'index ne garde pas le contenu
    const index = (await readIndex(sb, user.id)).map((x) => (x.id === id ? { ...x, ...meta, updatedAt } : x));
    await writeIndex(sb, user.id, index);
    return Response.json({ ok: true, ...patch });
  } catch (e) { console.error('[mes-cours PATCH]', e?.message); return Response.json({ error: 'Enregistrement impossible.' }, { status: 500 }); }
}

/* Supprimer. */
export async function DELETE(request, { params }) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!okId(id)) return Response.json({ error: 'Cours introuvable.' }, { status: 404 });
  const sb = admin();
  try {
    const c = await readJson(sb, `${user.id}/cours/${id}.json`, null);
    const figPaths = Array.from({ length: c?.figs || 0 }, (_, i) => `${user.id}/cours/${id}/fig-${i + 1}.jpg`);
    const { data: fl } = await sb.storage.from(BUCKET).list(`${user.id}/cours/${id}/fiches`, { limit: 200 });
    const fichePaths = (fl || []).map((f) => `${user.id}/cours/${id}/fiches/${f.name}`);
    const srcPaths = (Array.isArray(c?.files) ? c.files : []).map((f) => `${user.id}/cours/${id}/${f.path}`);
    await sb.storage.from(BUCKET).remove([...srcPaths, `${user.id}/cours/${id}.json`, `${user.id}/cours/${id}/fiches.json`, `${user.id}/cours/${id}/flashcards.json`, `${user.id}/cours/${id}/qcm-history.json`, ...figPaths, ...fichePaths]);
    await writeIndex(sb, user.id, (await readIndex(sb, user.id)).filter((x) => x.id !== id));
    return Response.json({ ok: true });
  } catch (e) { console.error('[mes-cours DELETE]', e?.message); return Response.json({ error: 'Suppression impossible.' }, { status: 500 }); }
}
