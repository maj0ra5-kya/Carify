// Trasloco dei dati dal vecchio indirizzo (carify-app-7k3m.web.app) al nuovo: i dati salvati in un browser
// appartengono al suo indirizzo, quindi la vecchia pagina li consegna qui e la nuova li ritira con un codice monouso.
// POST /api/transfer { state }                 → { code }   (valido 1 ora)
// PUT  /api/transfer?code=&name= { data }      → { ok }     (una foto alla volta)
// GET  /api/transfer?code=                     → { state, photos }  e il trasloco viene cancellato
import { randomBytes } from 'node:crypto';
import { allow, clientIp, sha256 } from '../lib/auth.js';
import { cors, jsonBody } from '../lib/cors.js';
import { ensureSchema, sql } from '../lib/db.js';
import { MAX_TRANSFER_BYTES, MAX_TRANSFER_PHOTOS, validPhotoData, validPhotoName } from '../lib/photo-rules.js';

const MAX_STATE = 3 * 1024 * 1024;
const validCode = (c) => typeof c === 'string' && /^[A-Za-z0-9_-]{30,60}$/.test(c);

export default async function handler(req, res) {
  if (cors(req, res, 'GET, POST, PUT')) return;
  try {
    await ensureSchema();
    await sql`DELETE FROM transfers WHERE expires_at < now()`;
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'POST') {
      if (!(await allow(`transfer:${clientIp(req)}`, 20, 60))) return res.status(429).json({ error: 'too-many-requests' });
      const body = jsonBody(req) || {};
      if (typeof body.state !== 'string' || body.state.length > MAX_STATE) return res.status(400).json({ error: 'bad-state' });
      try {
        JSON.parse(body.state);
      } catch {
        return res.status(400).json({ error: 'bad-json' });
      }
      const code = randomBytes(24).toString('base64url');
      await sql`INSERT INTO transfers (code_hash, state, expires_at) VALUES (${sha256(code)}, ${body.state}, now() + interval '1 hour')`;
      return res.status(200).json({ code });
    }

    const code = String(req.query?.code || '');
    if (!validCode(code)) return res.status(404).json({ error: 'not-found' });

    if (req.method === 'PUT') {
      if (!(await allow(`transfer-photo:${clientIp(req)}`, 120, 60))) return res.status(429).json({ error: 'too-many-requests' });
      const name = String(req.query?.name || '');
      const body = jsonBody(req) || {};
      if (!validPhotoName(name) || !validPhotoData(body.data)) return res.status(400).json({ error: 'bad-photo' });
      // al massimo MAX_TRANSFER_PHOTOS foto e MAX_TRANSFER_BYTES in tutto per trasloco
      const rows = await sql`
        UPDATE transfers SET photos = photos || jsonb_build_object(${name}::text, ${body.data}::text)
        WHERE code_hash = ${sha256(code)}
          AND (SELECT count(*) FROM jsonb_object_keys(photos)) < ${MAX_TRANSFER_PHOTOS}
          AND length(state) + length(photos::text) + ${body.data.length} <= ${MAX_TRANSFER_BYTES}
        RETURNING 1`;
      return rows.length ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'not-found' });
    }

    if (req.method === 'GET') {
      const rows = await sql`DELETE FROM transfers WHERE code_hash = ${sha256(code)} RETURNING state, photos`;
      if (!rows.length) return res.status(404).json({ error: 'not-found' });
      return res.status(200).json({ state: rows[0].state, photos: rows[0].photos || {} });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    console.error('transfer', e);
    return res.status(500).json({ error: 'server-error' });
  }
}
