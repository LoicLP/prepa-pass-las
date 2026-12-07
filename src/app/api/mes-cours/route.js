import { randomUUID } from 'crypto';
import { analysePage, cropFigure, detectFigures, layoutOf } from '@/lib/figureCrop';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { alertAdmin } from '@/lib/alert';
import { tooLongMessage } from '@/lib/mesCoursLimits';
import { admin, userFrom, quota, countImport, limitMessage, ensureBucket, readIndex, writeIndex, writeJson, sanitizeCourseHtml, BUCKET, ACCEPTED, MAX_FILES, MAX_TOTAL_BYTES, MAX_PDF_PAGES, MAX_FIGS, formatPrompt, normalizeColumns, textToHtml, detectSubject, validSubject, readJson, writeJson as saveJson } from '@/lib/mesCours';

export const maxDuration = 300; // la mise en forme d'un long cours prend plus d'une minute

const MIME_BY_EXT = Object.fromEntries(Object.entries(ACCEPTED).map(([m, e]) => [e, m]));

/* Liste des cours de l'étudiant. */
export async function GET(request) {
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  const sb = admin();
  try {
    await ensureBucket(sb);
    let index = await readIndex(sb, user.id);
    // Cours importés avant la détection de la matière : on la devine une fois, à partir du texte du cours.
    const todo = process.env.GEMINI_API_KEY ? index.filter((c) => c.subject === undefined).slice(0, 6) : [];
    if (todo.length) {
      const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      const found = {};
      await Promise.all(todo.map(async (c) => {
        try {
          const full = await readJson(sb, `${user.id}/cours/${c.id}.json`, null);
          const text = (full?.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 6000);
          found[c.id] = await detectSubject(genAI, { text, hint: c.title });
          if (full) await saveJson(sb, `${user.id}/cours/${c.id}.json`, { ...full, subject: found[c.id] });
        } catch (e) { console.error('[mes-cours matière]', e?.message); }
      }));
      if (Object.keys(found).length) {
        const fresh = await readIndex(sb, user.id);
        index = fresh.map((c) => (c.id in found ? { ...c, subject: found[c.id] } : c));
        await writeIndex(sb, user.id, index);
      }
    }
    const q = await quota(sb, user);
    return Response.json({ cours: index, max: q.max, spent: q.spent });
  }
  catch (e) { console.error('[mes-cours GET]', e?.message); return Response.json({ error: 'Impossible de charger tes cours.' }, { status: 500 }); }
}

/* Import : lit les fichiers déjà envoyés dans <uid>/tmp/<lot>/, les fait mettre en forme, enregistre le cours. */
export async function POST(request) {
  const user = await userFrom(request);
  if (!user) return Response.json({ error: 'Connexion requise.' }, { status: 401 });
  if (!process.env.GEMINI_API_KEY) return Response.json({ error: 'Service de mise en forme indisponible.' }, { status: 503 });
  let body; try { body = await request.json(); } catch { return Response.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const lot = String(body?.lot || ''); const sourceName = String(body?.sourceName || '').slice(0, 120);
  if (!/^[0-9a-f-]{36}$/.test(lot)) return Response.json({ error: 'Import inconnu.' }, { status: 400 });

  const sb = admin(); const dir = `${user.id}/tmp/${lot}`;
  const cleanup = async (names) => { try { if (names?.length) await sb.storage.from(BUCKET).remove(names.map((n) => `${dir}/${n}`)); } catch {} };
  let names = [];
  try {
    const q = await quota(sb, user);
    if (q.blocked) { const { data: l } = await sb.storage.from(BUCKET).list(dir); await cleanup((l || []).map((f) => f.name)); return Response.json({ error: limitMessage(q) }, { status: q.free ? 403 : 400 }); }

    const { data: listed, error: le } = await sb.storage.from(BUCKET).list(dir, { limit: MAX_FILES + MAX_PDF_PAGES + 2 });
    if (le) throw le;
    const all = (listed || []).map((f) => f.name);
    const pageNames = all.filter((n) => /^p\d+\.jpg$/.test(n));           // pages de PDF en image
    const mainNames = all.filter((n) => /^\d+\./.test(n)).sort((a, b) => parseInt(a) - parseInt(b));
    names = all;
    if (!mainNames.length) return Response.json({ error: 'Fichiers introuvables. Relance l’import.' }, { status: 400 });
    if (mainNames.length > MAX_FILES) { await cleanup(names); return Response.json({ error: 'Trop de fichiers.' }, { status: 400 }); }

    // Dépôt tel quel : pas de mise en forme. Le document d'origine est gardé ; son texte (s'il en a) sert aux fiches et QCM.
    if (body?.raw) {
      const id = randomUUID(); const now = new Date().toISOString();
      const files = []; let kind = 'photo'; let pagesText = null; let paged = true;
      for (const [i, n] of mainNames.entries()) {
        const ext = n.split('.').pop(); const mime = MIME_BY_EXT[ext];
        if (!mime) continue;
        if (mime === 'application/pdf') kind = 'pdf';
        if (mime.startsWith('text/')) {
          kind = 'texte'; paged = false;
          const { data: blob } = await sb.storage.from(BUCKET).download(`${dir}/${n}`);
          pagesText = [blob ? await blob.text() : ''];
        }
        const dest = `${user.id}/cours/${id}/src/${i}.${ext}`;
        const { error: me } = await sb.storage.from(BUCKET).move(`${dir}/${n}`, dest);
        if (me) throw me;
        files.push({ path: `src/${i}.${ext}`, type: mime });
      }
      if (!files.length) { await cleanup(names); return Response.json({ error: 'Aucun fichier lisible.' }, { status: 400 }); }
      // Texte d'un PDF : extrait par le navigateur, page par page (un PDF scanné n'en a pas).
      if (kind === 'pdf' && Array.isArray(body?.pagesText)) {
        const t = body.pagesText.slice(0, 2000).map((x) => String(x || '').slice(0, 20000));
        if (t.join('').replace(/\s/g, '').length >= t.length * 40) pagesText = t;
      }
      const html = pagesText ? textToHtml(pagesText, { paged }) : '';
      const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const title = (String(body?.title || '').trim() || sourceName.replace(/\.[a-z0-9]+$/i, '') || 'Cours sans titre').slice(0, 120);
      let subject = validSubject(String(body?.subject || ''));
      if (!subject && plainText) subject = await detectSubject(new GoogleGenerativeAI(process.env.GEMINI_API_KEY), { text: plainText, hint: title }).catch(() => null);
      const pageCount = kind === 'photo' ? files.length : kind === 'pdf' ? (Array.isArray(body?.pagesText) ? body.pagesText.length : null) : null;
      const meta = { id, title, subject, createdAt: now, updatedAt: now, source: kind, raw: true, textReady: plainText.length >= 120, pages: pageCount, figs: 0, sourceName: sourceName || null, chars: plainText.length };
      await writeJson(sb, `${user.id}/cours/${id}.json`, { ...meta, files, html });
      const before = await readIndex(sb, user.id);
      await writeIndex(sb, user.id, [meta, ...before]);
      try { await countImport(sb, user.id, before); } catch (e) { console.error('[mes-cours compteur]', e?.message); }
      await cleanup(names.filter((x) => !mainNames.includes(x)));
      return Response.json({ cours: meta });
    }

    const parts = []; let total = 0; let kind = 'photo';
    const pageBufs = {}; // numéro de page (1…) → image où recadrer les schémas
    for (const n of mainNames) {
      const mime = MIME_BY_EXT[n.split('.').pop()];
      if (!mime) continue;
      const { data: blob, error: de } = await sb.storage.from(BUCKET).download(`${dir}/${n}`);
      if (de) throw de;
      const buf = Buffer.from(await blob.arrayBuffer()); total += buf.length;
      if (total > MAX_TOTAL_BYTES) { await cleanup(names); return Response.json({ error: 'Import trop volumineux (18 Mo au maximum). Découpe ton cours en plusieurs parties.' }, { status: 400 }); }
      if (mime.startsWith('text/')) { kind = 'texte'; parts.push({ text: `\n\n--- Contenu du fichier ---\n${buf.toString('utf8')}` }); }
      else {
        if (mime === 'application/pdf') kind = 'pdf'; else pageBufs[parts.length + 1] = buf;
        parts.push({ inlineData: { mimeType: mime, data: buf.toString('base64') } });
      }
    }
    if (!parts.length) { await cleanup(names); return Response.json({ error: 'Aucun fichier lisible.' }, { status: 400 }); }
    // Fichier texte : sa longueur se mesure directement, avant la mise en forme.
    const textChars = parts.reduce((a, p) => a + (p.text ? p.text.trim().length : 0), 0);
    const longMsg = kind === 'texte' ? tooLongMessage({ chars: textChars }) : null;
    if (longMsg) { await cleanup(names); return Response.json({ error: longMsg, code: 'too_long' }, { status: 413 }); }

    // Pages d'un PDF : les images rendues par le navigateur servent à repérer et découper les illustrations.
    if (kind === 'pdf') {
      await Promise.all(pageNames.map(async (n) => {
        try { const { data: pb } = await sb.storage.from(BUCKET).download(`${dir}/${n}`); if (pb) pageBufs[parseInt(n.slice(1))] = Buffer.from(await pb.arrayBuffer()); } catch {}
      }));
    }
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

    // 1) Repérage des illustrations, page par page.
    const pageNums = Object.keys(pageBufs).map(Number).sort((x, y) => x - y);
    const figList = pageNums.length ? await detectFigures(genAI, pageBufs, MAX_FIGS).catch((e) => { console.error('[mes-cours schémas]', e?.message); return []; }) : [];

    // 2) Retranscription et mise en forme ; le modèle place chaque illustration par son numéro.
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash', generationConfig: { temperature: 0, maxOutputTokens: 65536 } });
    const result = await model.generateContent([{ text: formatPrompt(pageNums.length ? figList : null, kind === 'pdf' && Array.isArray(body?.columns) ? body.columns.filter((c) => Number.isInteger(c?.page) && [2, 3].includes(c?.cols)).slice(0, 60) : []) }, ...parts]);
    const cand = result.response.candidates?.[0];
    const raw = (result.response.text() || '').replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
    if (cand?.finishReason === 'MAX_TOKENS') { await cleanup(names); return Response.json({ error: 'Ce cours est trop long pour être mis en forme en une fois. Importe-le en plusieurs parties (par chapitre, par exemple).' }, { status: 413 }); }

    const m = /^\s*TITRE\s*:\s*(.+)\s*$/im.exec(raw.split('\n').slice(0, 3).join('\n'));
    let html = normalizeColumns(sanitizeCourseHtml(m ? raw.replace(m[0], '') : raw));
    if (html.replace(/<[^>]+>/g, '').trim().length < 20) { await cleanup(names); return Response.json({ error: 'Impossible de lire ce document. Vérifie que la photo est nette et bien cadrée, puis réessaie.' }, { status: 422 }); }

    const id = randomUUID(); const now = new Date().toISOString();

    // 3) Illustrations : chaque balise [[SCHEMA n]] devient l'image découpée dans la page d'origine.
    const NOPE = '[Schéma non reproduit : voir ton document d’origine]';
    const analysed = {}; let figs = 0;
    const makeFig = async (f) => {
      try {
        if (!(f.page in analysed)) analysed[f.page] = await analysePage(pageBufs[f.page]).catch(() => null);
        const out = await cropFigure(pageBufs[f.page], f.box, analysed[f.page]);
        if (!out) return null;
        const k = figs + 1;
        const { error: fe } = await sb.storage.from(BUCKET).upload(`${user.id}/cours/${id}/fig-${k}.jpg`, out.buf, { contentType: 'image/jpeg', upsert: true });
        if (fe) throw fe;
        figs = k; const lay = layoutOf(out);
        return `[[FIG:${k}:${lay.side}:${lay.width}]]`; // côté et largeur d'origine, pour reproduire la disposition
      } catch (e) { console.error('[mes-cours figure]', e?.message); return null; }
    };
    const tags = [...html.matchAll(/\[\[\s*SCHEMA\s+(\d+)\s*\]\]/gi)]; const placed = new Set(); let rebuilt = ''; let last = 0;
    for (const t of tags) {
      const f = figList.find((x) => x.n === parseInt(t[1])); let rep = NOPE;
      if (f && placed.has(f.n)) rep = '';                       // déjà placée plus haut
      else if (f) { placed.add(f.n); const k = await makeFig(f); if (k) rep = k; }
      rebuilt += html.slice(last, t.index) + rep; last = t.index + t[0].length;
    }
    html = (rebuilt + html.slice(last)).replace(/\[\[\s*SCHEMA[^\]]*\]\]/gi, NOPE).replace(/<p>\s*<\/p>/g, '');
    // Illustration repérée mais oubliée par la mise en forme : on l'ajoute en fin de cours plutôt que de la perdre.
    const missing = figList.filter((f) => !placed.has(f.n)); let extra = '';
    for (const f of missing) { const k = await makeFig(f); if (k) extra += `\n<p>${k.replace(/:[lrc]:\d+/, ':c:60')}</p>`; }
    if (extra) html += `\n<hr>\n<h3>Autres illustrations du document</h3>${extra}`;
    const title = (String(body?.title || '').trim() || (m ? m[1].replace(/<[^>]+>/g, '').trim() : '') || sourceName.replace(/\.[a-z0-9]+$/i, '') || 'Cours sans titre').slice(0, 120);
    // Le titre est déjà affiché en tête de page : on ne le répète pas s'il ouvre aussi le contenu.
    const norm = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const first = /^\s*<(h[1-3])>([\s\S]*?)<\/\1>/.exec(html);
    if (first && norm(first[2]) === norm(title)) html = html.slice(first[0].length).trim();
    // Matière : celle choisie par l'étudiant à l'import, sinon devinée à partir du cours mis en forme.
    let subject = validSubject(String(body?.subject || ''));
    if (!subject) subject = await detectSubject(genAI, { text: html.replace(/\[\[\/?COLS?\]\]/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), hint: title }).catch(() => null);
    const meta = { id, title, subject, createdAt: now, updatedAt: now, source: kind, pages: kind === 'photo' ? parts.length : null, figs, sourceName: sourceName || null, chars: html.replace(/\[\[[^\]]*\]\]/g, '').replace(/<[^>]+>/g, '').length };
    await writeJson(sb, `${user.id}/cours/${id}.json`, { ...meta, html });
    const before = await readIndex(sb, user.id);
    await writeIndex(sb, user.id, [meta, ...before]);
    try { await countImport(sb, user.id, before); } catch (e) { console.error('[mes-cours compteur]', e?.message); }
    await cleanup(names);
    return Response.json({ cours: meta });
  } catch (e) {
    await cleanup(names);
    const msg = String(e?.message || e);
    console.error('[mes-cours POST]', msg);
    if (/402|429|quota|credit|billing/i.test(msg)) alertAdmin('mes-cours-gemini', { subject: 'Mes cours : mise en forme indisponible (Gemini)', lines: [msg.slice(0, 400)] }).catch(() => {});
    return Response.json({ error: 'La mise en forme a échoué. Réessaie dans un instant.' }, { status: 502 });
  }
}
