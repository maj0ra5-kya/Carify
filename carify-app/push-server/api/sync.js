// Dati sincronizzati dell'account (al posto di Cloud Firestore). Serve l'accesso (Authorization: Bearer <token>).
// GET  /api/sync?since=<rev>   → { rev, data? }  (data solo se sul server c'è una revisione più nuova di `since`)
// PUT  /api/sync { expected, data, device }
//                              → { rev }  se la revisione sul server è ancora `expected` (0 = nessun dato)
//                              → 409 { conflict: { rev, data } }  se un altro dispositivo ha salvato prima
import { sessionUser } from '../lib/auth.js';
import { cors, jsonBody } from '../lib/cors.js';
import { ensureSchema, sql } from '../lib/db.js';

const MAX = 3 * 1024 * 1024;

export default async function handler(req, res) {
  if (cors(req, res, 'GET, PUT')) return;
  try {
    await ensureSchema();
    const me = await sessionUser(req);
    if (!me) return res.status(401).json({ error: 'auth/user-token-expired' });
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
      const since = Number(req.query?.since) || 0;
      const [row] = await sql`SELECT rev, data FROM states WHERE user_id = ${me.id}`;
      if (!row) return res.status(200).json({ rev: 0 });
      return res.status(200).json(row.rev > since ? { rev: row.rev, data: row.data } : { rev: row.rev });
    }

    if (req.method === 'PUT') {
      const body = jsonBody(req) || {};
      const expected = Number(body.expected);
      if (!Number.isInteger(expected) || expected < 0 || typeof body.data !== 'string' || body.data.length > MAX) {
        return res.status(400).json({ error: 'bad-request' });
      }
      try {
        JSON.parse(body.data);
      } catch {
        return res.status(400).json({ error: 'bad-json' });
      }
      const device = String(body.device || '').slice(0, 20);
      // scrittura condizionata: riesce solo se nessun altro ha salvato dopo la revisione `expected`
      const rows =
        expected === 0
          ? await sql`INSERT INTO states (user_id, data, rev, device) VALUES (${me.id}, ${body.data}, 1, ${device})
                      ON CONFLICT (user_id) DO NOTHING RETURNING rev`
          : await sql`UPDATE states SET data = ${body.data}, rev = rev + 1, device = ${device}, updated_at = now()
                      WHERE user_id = ${me.id} AND rev = ${expected} RETURNING rev`;
      if (rows.length) return res.status(200).json({ rev: rows[0].rev });
      const [cur] = await sql`SELECT rev, data FROM states WHERE user_id = ${me.id}`;
      return res.status(409).json({ conflict: cur ? { rev: cur.rev, data: cur.data } : { rev: 0, data: '{}' } });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    console.error('sync', e);
    return res.status(500).json({ error: 'server-error' });
  }
}
