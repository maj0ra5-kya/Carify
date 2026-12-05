// Accesso con Google (OAuth 2.0 / OpenID Connect con PKCE), senza Firebase.
//
//   GET  /api/google/config                         → { enabled }
//   GET  /api/google/start?challenge=…&return=…[&hash=1] → 302 alla pagina di Google
//   GET  /api/google/callback?code=…&state=…        → 302 a return?google_code=… (o ?google_error=…);
//                                                     con hash=1 (app web) dopo il # invece che nella query
//   POST /api/google/finish { code, verifier, link } → { token, user } (accesso) o { user } (collegamento)
//
// L'app crea un "verifier" segreto e manda a /start solo la sua impronta (challenge). Il codice che torna
// dall'accesso vale 5 minuti, una volta sola, e solo insieme al verifier: anche se finisse nelle mani di
// qualcun altro non servirebbe. "return" può essere solo il sito di Carify o 127.0.0.1/localhost (app per PC,
// prove locali), quindi il codice arriva sempre sul dispositivo di chi ha fatto l'accesso.
//
// Variabili su Vercel: GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (client OAuth "Applicazione web" nella
// Google Cloud Console, URI di reindirizzamento https://carifyapp.vercel.app/api/google/callback).
import { randomBytes } from 'node:crypto';
import { allow, clientIp, createSession, newId, normEmail, publicUser, sessionUser, sha256 } from '../lib/auth.js';
import { cors, jsonBody } from '../lib/cors.js';
import { ensureSchema, sql } from '../lib/db.js';

const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || 'https://carifyapp.vercel.app';
const REDIRECT_URI = `${PUBLIC_ORIGIN}/api/google/callback`;
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const enabled = () => !!(CLIENT_ID && CLIENT_SECRET);

const fail = (res, status, code) => res.status(status).json({ error: code });
const b64urlSha = (s) => Buffer.from(sha256(s), 'hex').toString('base64url');

/** Dove si può tornare dopo l'accesso: il sito di Carify, oppure questo computer (app per PC e prove locali). */
export function validReturn(raw) {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.username || u.password || u.hash) return null;
  const ownSite = u.origin === PUBLIC_ORIGIN || u.origin === 'https://carify-push.vercel.app';
  const loopback = u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  return ownSite || loopback ? u : null;
}

function page(res, title, text) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(400).send(`<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Carify</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#060606;color:#FAF7F7;font-family:system-ui,sans-serif}
.c{text-align:center;max-width:420px;padding:24px}h1{font-size:22px;margin:0 0 8px}p{color:#B2ACAD;margin:0}</style></head>
<body><div class="c"><h1>${title}</h1><p>${text}</p></div></body></html>`);
}

function back(res, target, params, hash) {
  // sul web dopo il #: il router dell'app non lo tocca e non finisce nei log del server
  if (hash) target.hash = new URLSearchParams(params).toString();
  else for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', target.toString());
  res.status(302).end();
}

/** Legge l'id_token ricevuto direttamente da Google (via HTTPS) e ne controlla destinatario, emittente e scadenza. */
export function readIdToken(idToken, clientId, now = Date.now()) {
  const part = String(idToken || '').split('.')[1];
  if (!part) return null;
  let p;
  try {
    p = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const issOk = p.iss === 'https://accounts.google.com' || p.iss === 'accounts.google.com';
  if (!issOk || p.aud !== clientId || !p.sub || !(p.exp * 1000 > now)) return null;
  if (!p.email || (p.email_verified !== true && p.email_verified !== 'true')) return null;
  return { sub: String(p.sub), email: normEmail(p.email), name: typeof p.name === 'string' ? p.name.slice(0, 100) : '' };
}

export default async function handler(req, res) {
  const step = String(req.query?.step || '');
  if (cors(req, res, step === 'finish' ? 'POST' : 'GET')) return;
  try {
    if (step === 'config') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ enabled: enabled() });
    }
    if (!enabled()) return fail(res, 503, 'carify/google-disabled');
    await ensureSchema();

    if (step === 'start') {
      const target = validReturn(req.query.return);
      const challenge = String(req.query.challenge || '');
      if (!target || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return page(res, 'Richiesta non valida', "Apri l'accesso con Google dall'app Carify.");
      if (!(await allow(`google-start:${clientIp(req)}`, 30, 15))) return page(res, 'Troppi tentativi', 'Riprova tra qualche minuto.');
      const state = randomBytes(24).toString('base64url');
      await sql`DELETE FROM oauth_states WHERE expires_at < now()`;
      await sql`INSERT INTO oauth_states (state_hash, challenge, return_url, hash, expires_at)
        VALUES (${sha256(state)}, ${challenge}, ${target.toString()}, ${req.query.hash === '1'}, now() + interval '10 minutes')`;
      const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      google.search = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      }).toString();
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Location', google.toString());
      return res.status(302).end();
    }

    if (step === 'callback') {
      const state = String(req.query.state || '');
      const [row] = state ? await sql`DELETE FROM oauth_states WHERE state_hash = ${sha256(state)} AND expires_at > now() RETURNING challenge, return_url, hash` : [];
      if (!row) return page(res, 'Accesso scaduto', "Torna a Carify e tocca di nuovo «Continua con Google».");
      const target = new URL(row.return_url);
      if (req.query.error) return back(res, target, { google_error: req.query.error === 'access_denied' ? 'cancelled' : 'failed' }, row.hash);
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: String(req.query.code || ''), client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' }),
      });
      const tokens = tokenRes.ok ? await tokenRes.json() : null;
      const who = readIdToken(tokens?.id_token, CLIENT_ID);
      if (!who) {
        console.error('google token', tokenRes.status);
        return back(res, target, { google_error: 'failed' }, row.hash);
      }
      const code = randomBytes(24).toString('base64url');
      await sql`DELETE FROM oauth_codes WHERE expires_at < now()`;
      await sql`INSERT INTO oauth_codes (code_hash, challenge, sub, email, name, expires_at)
        VALUES (${sha256(code)}, ${row.challenge}, ${who.sub}, ${who.email}, ${who.name}, now() + interval '5 minutes')`;
      return back(res, target, { google_code: code }, row.hash);
    }

    if (step === 'finish') {
      if (req.method !== 'POST') return fail(res, 405, 'method');
      const body = jsonBody(req) || {};
      const code = String(body.code || '');
      const [g] = code ? await sql`DELETE FROM oauth_codes WHERE code_hash = ${sha256(code)} AND expires_at > now() RETURNING challenge, sub, email, name` : [];
      if (!g || typeof body.verifier !== 'string' || b64urlSha(body.verifier) !== g.challenge) return fail(res, 400, 'carify/google-expired');

      if (body.link) {
        // collega Google all'account con cui si è già entrati
        const me = await sessionUser(req);
        if (!me) return fail(res, 401, 'auth/user-token-expired');
        const [other] = await sql`SELECT id FROM users WHERE google_sub = ${g.sub} AND id <> ${me.id}`;
        if (other) return fail(res, 409, 'carify/google-in-use');
        await sql`UPDATE users SET google_sub = ${g.sub} WHERE id = ${me.id}`;
        return res.status(200).json({ user: publicUser({ ...me, has_google: true }) });
      }

      const user = (u) => ({ ...publicUser(u), name: g.name || undefined });
      const [linked] = await sql`SELECT id, email, pass_hash <> '' AS has_password, true AS has_google FROM users WHERE google_sub = ${g.sub}`;
      if (linked) return res.status(200).json({ token: await createSession(linked.id), user: user(linked) });
      // un account con questa email esiste già (creato con la password): Google si collega solo dal Profilo,
      // dopo aver fatto l'accesso con la password, così nessuno entra in un account che non ha creato lui
      const [byEmail] = await sql`SELECT id FROM users WHERE email = ${g.email}`;
      if (byEmail) return fail(res, 409, 'carify/google-not-linked');
      const id = newId();
      const rows = await sql`INSERT INTO users (id, email, pass_hash, google_sub) VALUES (${id}, ${g.email}, '', ${g.sub})
        ON CONFLICT DO NOTHING RETURNING id, email, false AS has_password, true AS has_google`;
      if (!rows.length) return fail(res, 409, 'carify/google-not-linked');
      return res.status(200).json({ token: await createSession(id), user: user(rows[0]), created: true });
    }

    return fail(res, 404, 'unknown-action');
  } catch (e) {
    console.error('google', step, e);
    return fail(res, 500, 'server-error');
  }
}
