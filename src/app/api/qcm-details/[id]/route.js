import { admin, userFrom } from '@/lib/mesCours';
import { DETAILS_BUCKET } from '@/lib/qcmDetails';

/* Détail d'un QCM passé (questions, réponse donnée, correction). */
export async function GET(request, { params }) {
  const { id } = await params;
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return Response.json({ error: 'Session introuvable.' }, { status: 404 });
  try {
    const { data, error } = await admin().storage.from(DETAILS_BUCKET).download(`${user.id}/${id}.json`);
    if (error || !data) return Response.json({ error: 'Le détail de cette session n’est pas disponible.' }, { status: 404 });
    return Response.json({ detail: JSON.parse(await data.text()) });
  } catch (e) {
    console.error('[qcm-details GET]', e?.message);
    return Response.json({ error: 'Le détail de cette session n’est pas disponible.' }, { status: 404 });
  }
}
