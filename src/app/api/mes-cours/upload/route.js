import { randomUUID } from 'crypto';
import { admin, userFrom, quota, limitMessage, ensureBucket, BUCKET, ACCEPTED, MAX_FILES, MAX_TOTAL_BYTES, MAX_PDF_PAGES, MAX_PAGES_BYTES } from '@/lib/mesCours';
import { tooLongMessage } from '@/lib/mesCoursLimits';

/* Prépare un import : renvoie une URL d'envoi signée par fichier. Les fichiers partent
   directement du navigateur vers le stockage (pas de limite de taille de requête côté serveur). */
export async function POST(request) {
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  let body; try { body = await request.json(); } catch { return Response.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const files = Array.isArray(body?.files) ? body.files : [];
  if (!files.length) return Response.json({ error: 'Aucun fichier.' }, { status: 400 });
  if (files.length > MAX_FILES) return Response.json({ error: `${MAX_FILES} fichiers au maximum par import.` }, { status: 400 });
  if (files.some((f) => !ACCEPTED[f?.type])) return Response.json({ error: 'Format non pris en charge. Utilise des photos (JPG, PNG), un PDF ou un fichier texte.' }, { status: 400 });
  const total = files.reduce((a, f) => a + (Number(f.size) || 0), 0);
  if (total > MAX_TOTAL_BYTES) return Response.json({ error: 'Import trop volumineux (18 Mo au maximum). Découpe ton cours en plusieurs parties.' }, { status: 400 });

  // Longueur mesurée par le navigateur au choix du fichier : un cours trop long est refusé avant tout envoi.
  const m = body?.measure;
  if (!body?.raw && m && typeof m === 'object') { // un dépôt tel quel n'est pas mis en forme : pas de limite de longueur
    const msg = tooLongMessage({ pages: Math.max(0, Number(m.pages) || 0), chars: Math.max(0, Number(m.chars) || 0) });
    if (msg) return Response.json({ error: msg, code: 'too_long' }, { status: 413 });
  }

  // Pages d'un PDF rendues en image par le navigateur : servent uniquement à recadrer les schémas.
  const pages = Array.isArray(body?.pages) ? body.pages : [];
  if (pages.length > MAX_PDF_PAGES || pages.reduce((a, p) => a + (Number(p?.size) || 0), 0) > MAX_PAGES_BYTES) return Response.json({ error: 'Trop de pages.' }, { status: 400 });

  const sb = admin();
  try {
    await ensureBucket(sb);
    const q = await quota(sb, user);
    if (q.blocked) return Response.json({ error: limitMessage(q) }, { status: 403 });
    const lot = randomUUID();
    const uploads = [];
    for (let i = 0; i < files.length; i++) {
      const path = `${user.id}/tmp/${lot}/${i}.${ACCEPTED[files[i].type]}`;
      const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      uploads.push({ path, token: data.token });
    }
    const pageUploads = [];
    for (let i = 0; i < pages.length; i++) {
      const path = `${user.id}/tmp/${lot}/p${i + 1}.jpg`;
      const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      pageUploads.push({ path, token: data.token });
    }
    return Response.json({ bucket: BUCKET, lot, uploads, pageUploads });
  } catch (e) {
    console.error('[mes-cours/upload]', e?.message);
    return Response.json({ error: 'Impossible de préparer l’import. Réessaie dans un instant.' }, { status: 500 });
  }
}
