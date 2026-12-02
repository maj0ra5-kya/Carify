// Calendario sincronizzato di Carify (iscrizione webcal dal Calendario di Apple, Google o Outlook).
// GET  /cal/<id>.ics            → il calendario (lo legge l'app Calendario, che lo aggiorna da sola)
// POST /api/calendar { id, ics } → l'app aggiorna il calendario; ics: null lo elimina
// L'id è un codice casuale creato dall'app: chi lo conosce può leggere il calendario, come un link condiviso.
import { cors, jsonBody } from '../lib/cors.js';
import { deleteCalendar, readCalendar, writeCalendar } from '../lib/store.js';

const MAX = 400 * 1024;
const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(id);

export default async function handler(req, res) {
  if (cors(req, res, 'GET, POST')) return;

  if (req.method === 'GET' || req.method === 'HEAD') {
    const id = String(req.query?.id || '').replace(/\.ics$/, '');
    if (!validId(id)) return res.status(404).send('Calendario non trovato');
    const ics = await readCalendar(id);
    if (!ics) return res.status(404).send('Calendario non trovato');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="Carify.ics"');
    res.setHeader('Cache-Control', 'no-cache, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex');
    return req.method === 'HEAD' ? res.status(200).end() : res.status(200).send(ics);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const body = jsonBody(req);
  if (!body || !validId(body.id)) return res.status(400).json({ error: 'bad-id' });
  if (body.ics === null) {
    await deleteCalendar(body.id);
    return res.status(200).json({ ok: true, deleted: true });
  }
  const ics = body.ics;
  if (typeof ics !== 'string' || ics.length > MAX || !ics.startsWith('BEGIN:VCALENDAR') || !ics.trimEnd().endsWith('END:VCALENDAR')) {
    return res.status(400).json({ error: 'bad-ics' });
  }
  await writeCalendar(body.id, ics);
  return res.status(200).json({ ok: true });
}
