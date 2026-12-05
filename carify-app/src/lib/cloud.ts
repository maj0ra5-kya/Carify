/**
 * Server di Carify su Vercel (cartella push-server/): account, sincronizzazione, foto, notifiche, calendario.
 * Ha preso il posto di Firebase. L'app web è ospitata sullo stesso server; iPhone e PC lo chiamano all'indirizzo completo.
 */
import { Platform } from 'react-native';

export const SERVER = 'https://carifyapp.vercel.app';
// localhost:8095: prova locale con il server (vedi push-server/README.md)
const SAME_ORIGIN = ['https://carifyapp.vercel.app', 'https://carify-push.vercel.app', 'http://localhost:8095'];

/** Indirizzo per le chiamate al server: sul sito di Carify stesso basta il percorso. */
export const API_BASE = Platform.OS === 'web' && typeof location !== 'undefined' && SAME_ORIGIN.includes(location.origin) ? '' : SERVER;

/** Gli account sono sempre disponibili (c'è un server). */
export const cloudEnabled = true;

export class CloudError extends Error {
  constructor(
    public code: string,
    public status = 0,
    public body?: unknown,
  ) {
    super(code);
  }
}

/** Chiamata al server: JSON in entrata e in uscita, con il token dell'account se c'è. Errori come CloudError. */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new CloudError('unavailable');
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // risposta senza JSON
  }
  if (!res.ok) {
    const code = (body as { error?: string } | null)?.error || (res.status >= 500 ? 'server-error' : `http-${res.status}`);
    throw new CloudError(code, res.status, body);
  }
  return body as T;
}

export const isOfflineError = (e: unknown) => (e as { code?: string })?.code === 'unavailable';

/** Messaggi d'errore del server tradotti */
export function cloudErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return "L'indirizzo email non è valido.";
    case 'auth/missing-email':
      return "Inserisci l'indirizzo email.";
    case 'auth/missing-password':
      return 'Inserisci la password.';
    case 'auth/weak-password':
      return 'La password deve avere almeno 6 caratteri.';
    case 'auth/email-already-in-use':
      return 'Esiste già un account con questa email: prova ad accedere.';
    case 'auth/invalid-credential':
      return 'Email o password non corretti.';
    case 'auth/wrong-password':
      return 'La password non è corretta.';
    case 'carify/invalid-recovery':
      return 'Email o codice di recupero non corretti.';
    case 'carify/missing-recovery':
      return 'Inserisci il codice di recupero.';
    case 'auth/too-many-requests':
      return 'Troppi tentativi. Riprova tra qualche minuto.';
    case 'carify/google-not-linked':
      return "Esiste già un account Carify con questa email. Accedi con email e password, poi tocca «Collega Google» nel Profilo: da lì in poi potrai entrare con Google.";
    case 'carify/google-in-use':
      return 'Questo account Google è già collegato a un altro account Carify.';
    case 'carify/google-expired':
      return "L'accesso con Google è scaduto. Riprova.";
    case 'carify/google-failed':
      return 'Accesso con Google non riuscito. Riprova.';
    case 'carify/google-disabled':
      return "L'accesso con Google non è ancora attivo.";
    case 'carify/no-password':
      return 'Il tuo account non ha ancora una password: impostala dal Profilo.';
    case 'auth/requires-recent-login':
      return 'Per sicurezza esci, accedi di nuovo con Google e riprova entro 10 minuti.';
    case 'auth/user-token-expired':
      return 'La sessione è scaduta: accedi di nuovo.';
    case 'unavailable':
      return 'Nessuna connessione a Internet. Riprova quando sei online.';
    case 'server-error':
      return 'Il server di Carify non risponde. Riprova tra poco.';
    default:
      return code ? `Qualcosa è andato storto (${code}). Riprova.` : 'Qualcosa è andato storto. Riprova.';
  }
}
