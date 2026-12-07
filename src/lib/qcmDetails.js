/* Détail des QCM passés : un JSON privé par session, qcm-details/<uid>/<sessionId>.json. */
export const DETAILS_BUCKET = 'qcm-details';

let ready = false;
export async function ensureDetailsBucket(sb) {
  if (ready) return;
  const { data } = await sb.storage.getBucket(DETAILS_BUCKET);
  if (!data) {
    const { error } = await sb.storage.createBucket(DETAILS_BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw error;
  }
  ready = true;
}
