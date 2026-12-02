// POST /api/register — l'app (PWA) iscrive questo dispositivo e invia i suoi promemoria futuri.
// Corpo: { subscription: { endpoint, keys: { p256dh, auth } }, enabled, jobs: [{ key, when, title, body, url }] }
//   enabled: false toglie il dispositivo (notifiche disattivate o uscita dall'account)
// GET /api/register — chiave pubblica VAPID, che il browser usa per iscriversi.
import { cors, jsonBody } from '../lib/cors.js';
import { validSubscription } from '../lib/push.js';
import { deleteDevice, deviceId, readDevice, writeDevice } from '../lib/store.js';

const MAX_JOBS = 60;
const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;

function cleanJobs(jobs) {
  if (!Array.isArray(jobs)) return null;
  const now = Date.now();
  const out = [];
  for (const j of jobs.slice(0, MAX_JOBS)) {
    if (!j || !str(j.key, 200) || !str(j.title, 200) || typeof j.when !== 'number' || !Number.isFinite(j.when)) return null;
    if (j.body !== undefined && typeof j.body !== 'string') return null;
    if (j.when < now - 3 * 86400000 || j.when > now + 3 * 366 * 86400000) continue;
    const url = typeof j.url === 'string' && j.url.startsWith('/') && !j.url.startsWith('//') && j.url.length <= 300 ? j.url : '/';
    out.push({ key: j.key, when: Math.round(j.when), title: j.title, body: (j.body || '').slice(0, 300), url });
  }
  return out;
}

export default async function handler(req, res) {
  if (cors(req, res, 'GET, POST')) return;
  if (req.method === 'GET') return res.status(200).json({ publicKey: process.env.VAPID_PUBLIC_KEY || null });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const body = jsonBody(req);
  if (!body || !validSubscription(body.subscription)) return res.status(400).json({ error: 'bad-subscription' });
  const id = deviceId(body.subscription.endpoint);

  if (body.enabled === false) {
    await deleteDevice(id);
    return res.status(200).json({ ok: true, enabled: false });
  }

  const jobs = cleanJobs(body.jobs);
  if (!jobs) return res.status(400).json({ error: 'bad-jobs' });
  const previous = await readDevice(id);
  const keep = new Set(jobs.map((j) => j.key));
  const sent = (previous?.sent || []).filter((k) => keep.has(k));
  const { endpoint, keys } = body.subscription;
  await writeDevice(id, { subscription: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, jobs, sent, updatedAt: Date.now() });
  return res.status(200).json({ ok: true, jobs: jobs.length });
}
