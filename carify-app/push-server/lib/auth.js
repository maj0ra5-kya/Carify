// Account Carify: password con scrypt, sessioni con token casuali (nel database c'è solo la loro impronta),
// limite ai tentativi per email e per indirizzo IP.
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ensureSchema, sql } from './db.js';

const scrypt = promisify(scryptCb);
const N = 16384;
const SESSION_DAYS = 365;

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const newId = () => randomUUID();

export async function hashSecret(secret) {
  const salt = randomBytes(16);
  const key = await scrypt(secret, salt, 32, { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifySecret(secret, stored) {
  if (!stored || typeof secret !== 'string') return false;
  const [kind, n, salt, key] = stored.split('$');
  if (kind !== 'scrypt') return false;
  const expected = Buffer.from(key, 'base64');
  const got = await scrypt(secret, Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(expected, got);
}

/** Password o hash fittizio: anche con un'email inesistente il tempo di risposta è lo stesso. */
const DUMMY = 'scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
export const verifyOrDummy = (secret, stored) => verifySecret(secret, stored || DUMMY).then((ok) => ok && !!stored);

export const normEmail = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
export const validPassword = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 200;

/** Codice di recupero da mostrare una volta sola: 4 gruppi di 4 caratteri facili da leggere. */
export function newRecoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(16);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return chars.match(/.{4}/g).join('-');
}
export const normRecovery = (c) => (typeof c === 'string' ? c.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');

export async function createSession(userId) {
  const token = randomBytes(32).toString('base64url');
  await sql`INSERT INTO sessions (token_hash, user_id) VALUES (${sha256(token)}, ${userId})`;
  return token;
}

/** Utente della richiesta (intestazione Authorization: Bearer <token>), o null. */
export async function sessionUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token || token.length > 100) return null;
  await ensureSchema();
  const rows = await sql`
    UPDATE sessions SET last_used = now()
    WHERE token_hash = ${sha256(token)} AND created_at > now() - make_interval(days => ${SESSION_DAYS})
    RETURNING user_id, created_at > now() - interval '10 minutes' AS recent`;
  if (!rows.length) return null;
  const [u] = await sql`
    SELECT id, email, created_at, pass_hash <> '' AS has_password, google_sub IS NOT NULL AS has_google
    FROM users WHERE id = ${rows[0].user_id}`;
  // recent: accesso fatto da meno di 10 minuti (per gli account senza password vale come conferma)
  return u ? { ...u, recent: rows[0].recent, tokenHash: sha256(token) } : null;
}

/** Account per l'app; has_password / has_google mancanti = account con la sola password. */
export const publicUser = (u) => ({
  uid: u.id,
  email: u.email,
  methods: [...(u.has_password === false ? [] : ['password']), ...(u.has_google ? ['google'] : [])],
});

/**
 * Limite ai tentativi: `max` richieste ogni `minutes` minuti per chiave (es. "login:email", "ip:1.2.3.4").
 * Ritorna true se la richiesta è consentita.
 */
export async function allow(key, max, minutes) {
  const rows = await sql`
    INSERT INTO attempts (key, count, reset_at) VALUES (${key}, 1, now() + make_interval(mins => ${minutes}))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN attempts.reset_at < now() THEN 1 ELSE attempts.count + 1 END,
      reset_at = CASE WHEN attempts.reset_at < now() THEN now() + make_interval(mins => ${minutes}) ELSE attempts.reset_at END
    RETURNING count`;
  return rows[0].count <= max;
}
export const clearAttempts = (key) => sql`DELETE FROM attempts WHERE key = ${key}`;

export const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || 'unknown';
