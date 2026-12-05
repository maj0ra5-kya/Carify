/**
 * Accesso con Google tramite il server di Carify (push-server/api/google.js), con PKCE:
 * - sul web e nella PWA la pagina va su Google e torna qui con ?google_code=… (vedi takeGoogleReturn);
 * - nell'app per PC si apre il browser di Windows e il risultato torna all'app (desktop.googleSignIn).
 * Su iPhone nativo per ora non c'è (servirebbe un client Google per iOS).
 */
import { Platform } from 'react-native';
import { api, API_BASE, CloudError } from '@/lib/cloud';
import { desktop } from '@/lib/desktop';

export type GoogleIntent = 'login' | 'link';
export interface GoogleCode {
  code: string;
  verifier: string;
  intent: GoogleIntent;
}

const PENDING_KEY = 'carify/google-pending';
let config: Promise<boolean> | null = null;

// Il ritorno da Google arriva dopo il # (#google_code=…): si legge all'avvio e si toglie dall'indirizzo.
let bootReturn: URLSearchParams | null = null;
if (Platform.OS === 'web' && typeof location !== 'undefined' && !desktop) {
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.has('google_code') || params.has('google_error')) {
    bootReturn = params;
    history.replaceState(history.state, '', `${location.pathname}${location.search}`);
  }
}

const canUse = () => Platform.OS === 'web' && typeof crypto !== 'undefined' && !!crypto.subtle;

/** true se il server ha le chiavi di Google configurate (lo chiede una volta sola). */
export function googleEnabled(): Promise<boolean> {
  if (!canUse()) return Promise.resolve(false);
  config ??= api<{ enabled: boolean }>('/api/google/config')
    .then((r) => !!r.enabled)
    .catch(() => {
      config = null; // senza rete: si riprova la prossima volta
      return false;
    });
  return config;
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function pkce() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  return { verifier, challenge };
}

/**
 * Avvia l'accesso con Google.
 * PC: ritorna il codice da completare, o null se annullato.
 * Web: la pagina passa a Google; ritorna 'redirect' (il resto avviene al ritorno, con takeGoogleReturn).
 */
export async function startGoogle(intent: GoogleIntent): Promise<GoogleCode | null | 'redirect'> {
  const { verifier, challenge } = await pkce();
  const start = `${API_BASE}/api/google/start?challenge=${challenge}`;
  if (desktop?.googleSignIn) {
    const r = await desktop.googleSignIn(start);
    if (!r) return null;
    if ('error' in r) {
      if (r.error === 'cancelled') return null;
      throw new CloudError('carify/google-failed');
    }
    return { code: r.code, verifier, intent };
  }
  localStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, intent, at: Date.now() }));
  // si torna alla home (accesso) o alla pagina da cui si è partiti (collegamento dal profilo)
  const back = `${location.origin}${intent === 'login' ? '/' : location.pathname}`;
  location.assign(`${start}&hash=1&return=${encodeURIComponent(back)}`);
  return 'redirect';
}

/**
 * Al ritorno da Google (solo web): legge ?google_code / ?google_error, ripulisce l'indirizzo
 * e ritorna il codice da completare. null se non si sta tornando da Google.
 */
export function takeGoogleReturn(): GoogleCode | { error: string; intent: GoogleIntent } | null {
  if (!bootReturn) return null;
  const code = bootReturn.get('google_code');
  const error = bootReturn.get('google_error');
  bootReturn = null;
  let pending: { verifier?: string; intent?: GoogleIntent; at?: number } = {};
  try {
    pending = JSON.parse(localStorage.getItem(PENDING_KEY) || '{}');
  } catch {
    pending = {};
  }
  localStorage.removeItem(PENDING_KEY);
  // nessun accesso in corso da questo dispositivo: indirizzo vecchio o riaperto, si ignora
  if (!pending.verifier) return null;
  const intent: GoogleIntent = pending.intent === 'link' ? 'link' : 'login';
  if (error || !code) return { error: error === 'cancelled' ? 'cancelled' : 'carify/google-failed', intent };
  if (Date.now() - (pending.at ?? 0) > 15 * 60 * 1000) return { error: 'carify/google-expired', intent };
  return { code, verifier: pending.verifier, intent };
}
