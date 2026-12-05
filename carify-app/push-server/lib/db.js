// Database Postgres (Neon, collegato al progetto Vercel): account, sessioni, dati sincronizzati, foto, trasferimenti.
// La variabile DATABASE_URL la imposta Vercel quando il database Neon è collegato al progetto.
import { neon } from '@neondatabase/serverless';

let sqlFn;
let ready;

/** Esegue una query (template SQL con parametri). */
export function sql(strings, ...values) {
  if (!sqlFn) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error('DATABASE_URL non impostata');
    sqlFn = neon(url);
  }
  return sqlFn(strings, ...values);
}

/** Crea le tabelle la prima volta (una volta per istanza del server). */
export function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS users (
        id text PRIMARY KEY,
        email text NOT NULL UNIQUE,
        pass_hash text NOT NULL,
        recovery_hash text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS sessions (
        token_hash text PRIMARY KEY,
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        last_used timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`;
      await sql`CREATE TABLE IF NOT EXISTS states (
        user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data text NOT NULL,
        rev integer NOT NULL,
        device text,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS photos (
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name text NOT NULL,
        data text NOT NULL,
        PRIMARY KEY (user_id, name)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS attempts (
        key text PRIMARY KEY,
        count integer NOT NULL,
        reset_at timestamptz NOT NULL
      )`;
      await sql`CREATE TABLE IF NOT EXISTS transfers (
        code_hash text PRIMARY KEY,
        state text NOT NULL,
        photos jsonb NOT NULL DEFAULT '{}'::jsonb,
        expires_at timestamptz NOT NULL
      )`;
      // accesso con Google: l'account collegato (sub di Google), e i passaggi brevi dell'accesso
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub text`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users(google_sub)`;
      await sql`CREATE TABLE IF NOT EXISTS oauth_states (
        state_hash text PRIMARY KEY,
        challenge text NOT NULL,
        return_url text NOT NULL,
        hash boolean NOT NULL DEFAULT false,
        expires_at timestamptz NOT NULL
      )`;
      await sql`CREATE TABLE IF NOT EXISTS oauth_codes (
        code_hash text PRIMARY KEY,
        challenge text NOT NULL,
        sub text NOT NULL,
        email text NOT NULL,
        name text,
        expires_at timestamptz NOT NULL
      )`;
    })().catch((e) => {
      ready = undefined;
      throw e;
    });
  }
  return ready;
}
