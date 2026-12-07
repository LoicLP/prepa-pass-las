import { GoogleGenerativeAI } from '@google/generative-ai';
import { userFrom, detectSubject } from '@/lib/mesCours';

export const maxDuration = 30;

/* Propose une matière pour le cours qu'on s'apprête à importer.
   Le navigateur envoie un petit extrait : début du texte et/ou 1 à 2 pages réduites (JPEG base64). */
export async function POST(request) {
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!process.env.GEMINI_API_KEY) return Response.json({ subject: null });
  let body; try { body = await request.json(); } catch { return Response.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const text = String(body?.text || '').slice(0, 6000);
  const hint = String(body?.hint || '').slice(0, 120);
  const images = (Array.isArray(body?.images) ? body.images : [])
    .filter((x) => typeof x === 'string' && x.length < 1_500_000 && /^[A-Za-z0-9+/=]+$/.test(x)).slice(0, 2);
  if (!text.trim() && !images.length && !hint) return Response.json({ subject: null });
  try {
    const subject = await detectSubject(new GoogleGenerativeAI(process.env.GEMINI_API_KEY), { text, images, hint });
    return Response.json({ subject });
  } catch (e) {
    console.error('[mes-cours/detect]', e?.message);
    return Response.json({ subject: null }); // la détection est une aide : en cas d'échec, l'étudiant choisit lui-même
  }
}
