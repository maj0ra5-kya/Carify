// Foto dell'account (veicoli e profilo), come data URL JPEG. Serve l'accesso.
// GET    /api/photos?name=<nome>          → { data } o 404
// PUT    /api/photos?name=<nome> { data } → { ok }
// DELETE /api/photos?name=<nome>          → { ok }
import { sessionUser } from '../lib/auth.js';
import { cors, jsonBody } from '../lib/cors.js';
import { ensureSchema, sql } from '../lib/db.js';
import { MAX_ACCOUNT_PHOTOS, validPhotoData, validPhotoName } from '../lib/photo-rules.js';


export default async function handler(req, res) {
  if (cors(req, res, 'GET, PUT, DELETE')) return;
  try {
    await ensureSchema();
    const me = await sessionUser(req);
    if (!me) return res.status(401).json({ error: 'auth/user-token-expired' });
    const name = String(req.query?.name || '');
    if (!validPhotoName(name)) return res.status(400).json({ error: 'bad-name' });

    if (req.method === 'GET') {
      const [row] = await sql`SELECT data FROM photos WHERE user_id = ${me.id} AND name = ${name}`;
      if (!row) return res.status(404).json({ error: 'not-found' });
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.status(200).json({ data: row.data });
    }
    if (req.method === 'PUT') {
      const body = jsonBody(req) || {};
      if (!validPhotoData(body.data)) return res.status(400).json({ error: 'bad-photo' });
      const [{ n }] = await sql`SELECT count(*)::int AS n FROM photos WHERE user_id = ${me.id} AND name <> ${name}`;
      if (n >= MAX_ACCOUNT_PHOTOS) return res.status(413).json({ error: 'too-many-photos' });
      await sql`INSERT INTO photos (user_id, name, data) VALUES (${me.id}, ${name}, ${body.data})
                ON CONFLICT (user_id, name) DO UPDATE SET data = EXCLUDED.data`;
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE') {
      await sql`DELETE FROM photos WHERE user_id = ${me.id} AND name = ${name}`;
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    console.error('photos', e);
    return res.status(500).json({ error: 'server-error' });
  }
}
