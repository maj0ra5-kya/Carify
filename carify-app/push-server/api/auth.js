// Account Carify (email + password), al posto di Firebase Authentication.
// POST /api/auth/<azione>, corpo JSON. Le azioni con account richiedono "Authorization: Bearer <token>".
//   signup   { email, password }                    → { token, user, recoveryCode }
//   login    { email, password }                    → { token, user }
//   me                                              → { user }
//   logout                                          → { ok }
//   verify   { password }                           → { ok }  (conferma prima di azioni delicate)
//   password { current, password }                  → { token, user }  (chiude le altre sessioni)
//   reset    { email, recoveryCode, password }      → { token, user, recoveryCode }  (password dimenticata)
//   recovery { password }                           → { recoveryCode }  (nuovo codice di recupero)
//   delete   { password }                           → { ok }  (account, dati e foto)
// Account creati con Google (senza password): verify, delete e password non chiedono la password ma
// un accesso fatto da meno di 10 minuti; "password" imposta la prima password e dà il codice di recupero.
import {
  allow,
  clearAttempts,
  clientIp,
  createSession,
  hashSecret,
  newId,
  newRecoveryCode,
  normEmail,
  normRecovery,
  publicUser,
  sessionUser,
  validEmail,
  validPassword,
  verifyOrDummy,
} from '../lib/auth.js';
import { cors, jsonBody } from '../lib/cors.js';
import { ensureSchema, sql } from '../lib/db.js';

const fail = (res, status, code) => res.status(status).json({ error: code });

export default async function handler(req, res) {
  if (cors(req, res, 'POST')) return;
  if (req.method !== 'POST') return fail(res, 405, 'method');
  const action = String(req.query?.action || '');
  const body = jsonBody(req) || {};
  try {
    await ensureSchema();
    const ip = clientIp(req);

    if (action === 'signup') {
      const email = normEmail(body.email);
      if (!validEmail(email)) return fail(res, 400, 'auth/invalid-email');
      if (!validPassword(body.password)) return fail(res, 400, 'auth/weak-password');
      if (!(await allow(`signup:${ip}`, 10, 60))) return fail(res, 429, 'auth/too-many-requests');
      const recoveryCode = newRecoveryCode();
      const id = newId();
      const rows = await sql`
        INSERT INTO users (id, email, pass_hash, recovery_hash)
        VALUES (${id}, ${email}, ${await hashSecret(body.password)}, ${await hashSecret(normRecovery(recoveryCode))})
        ON CONFLICT (email) DO NOTHING RETURNING id, email`;
      if (!rows.length) return fail(res, 409, 'auth/email-already-in-use');
      return res.status(200).json({ token: await createSession(id), user: publicUser(rows[0]), recoveryCode });
    }

    if (action === 'login' || action === 'reset') {
      const email = normEmail(body.email);
      if (!validEmail(email)) return fail(res, 400, 'auth/invalid-email');
      if (!(await allow(`${action}:${email}`, 8, 15)) || !(await allow(`${action}-ip:${ip}`, 40, 15))) return fail(res, 429, 'auth/too-many-requests');
      const [u] = await sql`SELECT id, email, pass_hash, recovery_hash, google_sub IS NOT NULL AS has_google FROM users WHERE email = ${email}`;
      if (action === 'login') {
        if (!(await verifyOrDummy(body.password, u?.pass_hash))) return fail(res, 401, 'auth/invalid-credential');
        await clearAttempts(`login:${email}`);
        return res.status(200).json({ token: await createSession(u.id), user: publicUser(u) });
      }
      if (!validPassword(body.password)) return fail(res, 400, 'auth/weak-password');
      if (!(await verifyOrDummy(normRecovery(body.recoveryCode), u?.recovery_hash))) return fail(res, 401, 'carify/invalid-recovery');
      // il codice si usa una volta: se ne crea uno nuovo, e le vecchie sessioni vengono chiuse
      const recoveryCode = newRecoveryCode();
      await sql`UPDATE users SET pass_hash = ${await hashSecret(body.password)}, recovery_hash = ${await hashSecret(normRecovery(recoveryCode))} WHERE id = ${u.id}`;
      await sql`DELETE FROM sessions WHERE user_id = ${u.id}`;
      await clearAttempts(`reset:${email}`);
      return res.status(200).json({ token: await createSession(u.id), user: publicUser(u), recoveryCode });
    }

    // da qui servono un accesso valido
    const me = await sessionUser(req);
    if (!me) return fail(res, 401, 'auth/user-token-expired');

    if (action === 'me') return res.status(200).json({ user: publicUser(me) });
    if (action === 'logout') {
      await sql`DELETE FROM sessions WHERE token_hash = ${me.tokenHash}`;
      return res.status(200).json({ ok: true });
    }

    // azioni che chiedono di nuovo la password (o, senza password, un accesso con Google recente)
    if (!['verify', 'password', 'recovery', 'delete'].includes(action)) return fail(res, 404, 'unknown-action');
    if (!(await allow(`confirm:${me.id}`, 8, 15))) return fail(res, 429, 'auth/too-many-requests');
    if (me.has_password) {
      const [u] = await sql`SELECT pass_hash FROM users WHERE id = ${me.id}`;
      const current = action === 'password' ? body.current : body.password;
      if (!(await verifyOrDummy(current, u?.pass_hash))) return fail(res, 401, 'auth/wrong-password');
      await clearAttempts(`confirm:${me.id}`);
    } else {
      if (action === 'recovery') return fail(res, 400, 'carify/no-password');
      if (!me.recent) return fail(res, 401, 'auth/requires-recent-login');
    }

    if (action === 'verify') return res.status(200).json({ ok: true });
    if (action === 'password') {
      if (!validPassword(body.password)) return fail(res, 400, 'auth/weak-password');
      // prima password di un account Google: insieme arriva il codice di recupero
      const recoveryCode = me.has_password ? undefined : newRecoveryCode();
      if (recoveryCode) await sql`UPDATE users SET pass_hash = ${await hashSecret(body.password)}, recovery_hash = ${await hashSecret(normRecovery(recoveryCode))} WHERE id = ${me.id}`;
      else await sql`UPDATE users SET pass_hash = ${await hashSecret(body.password)} WHERE id = ${me.id}`;
      await sql`DELETE FROM sessions WHERE user_id = ${me.id}`;
      return res.status(200).json({ token: await createSession(me.id), user: publicUser({ ...me, has_password: true }), recoveryCode });
    }
    if (action === 'recovery') {
      const recoveryCode = newRecoveryCode();
      await sql`UPDATE users SET recovery_hash = ${await hashSecret(normRecovery(recoveryCode))} WHERE id = ${me.id}`;
      return res.status(200).json({ recoveryCode });
    }
    if (action === 'delete') {
      // sessioni, dati e foto si cancellano insieme all'utente (ON DELETE CASCADE)
      await sql`DELETE FROM users WHERE id = ${me.id}`;
      return res.status(200).json({ ok: true });
    }
    return fail(res, 404, 'unknown-action');
  } catch (e) {
    console.error('auth', action, e);
    return fail(res, 500, 'server-error');
  }
}
