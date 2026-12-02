// POST /api/test { subscription } — invia subito una notifica di prova a un dispositivo già iscritto.
// Serve a controllare dall'app che le notifiche arrivino, senza aspettare il giro del mattino.
import { cors, jsonBody } from '../lib/cors.js';
import { sendPush, validSubscription } from '../lib/push.js';
import { deleteDevice, deviceId, readDevice, writeDevice } from '../lib/store.js';

const MIN_INTERVAL = 30 * 1000; // al massimo una prova ogni 30 secondi per dispositivo

export default async function handler(req, res) {
  if (cors(req, res, 'POST')) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const body = jsonBody(req);
  if (!body || !validSubscription(body.subscription)) return res.status(400).json({ error: 'bad-subscription' });
  const id = deviceId(body.subscription.endpoint);
  const dev = await readDevice(id);
  // solo dispositivi già registrati dall'app: il server non invia a indirizzi sconosciuti
  if (!dev?.subscription || dev.subscription.endpoint !== body.subscription.endpoint) return res.status(404).json({ error: 'not-registered' });
  if (dev.lastTest && Date.now() - dev.lastTest < MIN_INTERVAL) return res.status(429).json({ error: 'too-soon' });

  await writeDevice(id, { ...dev, lastTest: Date.now() });
  const result = await sendPush(dev.subscription, {
    title: 'Notifiche attive ✓',
    body: 'Carify ti avviserà qui delle prossime scadenze, anche con l’app chiusa.',
    url: '/profilo',
    tag: 'carify-test',
  });
  if (result === 'gone') {
    await deleteDevice(id);
    return res.status(410).json({ error: 'expired' });
  }
  return res.status(result === 'ok' ? 200 : 502).json({ ok: result === 'ok' });
}
