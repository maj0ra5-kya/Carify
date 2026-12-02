// GET /api/cron — avviato da Vercel ogni mattina (vercel.json). Invia i promemoria arrivati a scadenza.
// Protetto da CRON_SECRET: Vercel lo manda da solo nell'intestazione Authorization.
import { sendPush } from '../lib/push.js';
import { deleteDevice, listDevices, readDevice, writeDevice } from '../lib/store.js';

// il cron del piano Hobby parte in un momento qualsiasi dell'ora indicata: prendi anche ciò che scade a breve
const AHEAD = 90 * 60000;
const LATE = 3 * 86400000; // promemoria più vecchi di 3 giorni non vengono più inviati
const IDLE = 400 * 86400000; // dispositivo mai più aggiornato e senza promemoria futuri: eliminato

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'unauthorized' });

  const now = Date.now();
  const report = { devices: 0, sent: 0, failed: 0, removed: 0 };

  for (const id of await listDevices()) {
    report.devices++;
    const dev = await readDevice(id);
    if (!dev?.subscription) continue;
    const jobs = Array.isArray(dev.jobs) ? dev.jobs : [];
    const sent = new Set(Array.isArray(dev.sent) ? dev.sent : []);

    if (now - (dev.updatedAt || 0) > IDLE && !jobs.some((j) => j.when > now)) {
      await deleteDevice(id);
      report.removed++;
      continue;
    }

    const due = jobs.filter((j) => j.when <= now + AHEAD && j.when > now - LATE && !sent.has(j.key)).sort((a, b) => a.when - b.when);
    if (!due.length) continue;

    let gone = false;
    // al massimo 5 notifiche per dispositivo nello stesso giorno: le più recenti
    for (const j of due.slice(-5)) {
      const r = await sendPush(dev.subscription, { title: j.title, body: j.body || '', url: j.url || '/', tag: j.key });
      if (r === 'ok') report.sent++;
      else report.failed++;
      if (r === 'gone') {
        gone = true;
        break;
      }
    }
    if (gone) {
      await deleteDevice(id);
      report.removed++;
      continue;
    }
    due.forEach((j) => sent.add(j.key));
    await writeDevice(id, { ...dev, sent: Array.from(sent).slice(-300) });
  }
  return res.status(200).json(report);
}
