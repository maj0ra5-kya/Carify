/**
 * Notifiche push per la versione web installata (PWA), anche ad app chiusa.
 * Il browser si iscrive con lo standard Web Push; i promemoria futuri vanno al server di Carify su Vercel
 * (push-server/), che ogni mattina invia quelli arrivati a scadenza. Non serve un account.
 */

/** Indirizzo del server push (push-server/ pubblicato su Vercel). Vuoto = push disattivate. */
export const PUSH_SERVER = 'https://carify-push.vercel.app';

export interface PushJob {
  key: string;
  when: number;
  title: string;
  body: string;
  url: string;
}

const LAST_KEY = 'carify/push/last';

/** Il browser può ricevere notifiche push (su iPhone solo con Carify aggiunta alla schermata Home). */
export const pushCapable =
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!PUSH_SERVER;

/** Su iPhone/iPad le notifiche esistono solo nell'app aggiunta alla Home, non in una scheda di Safari. */
export const needsInstall =
  typeof window !== 'undefined' &&
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  !('PushManager' in window) &&
  !(window as Window).matchMedia?.('(display-mode: standalone)').matches;

function base64ToBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function api(method: 'GET' | 'POST', payload?: object) {
  const res = await fetch(`${PUSH_SERVER}/api/register`, {
    method,
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!res.ok) throw new Error(`push ${res.status}`);
  return res.json();
}

/** Iscrizione push di questo dispositivo (la crea se manca e il permesso è concesso). */
async function subscription(create: boolean): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.ready;
  const current = await registration.pushManager.getSubscription();
  if (current || !create || Notification.permission !== 'granted') return current;
  const { publicKey } = await api('GET');
  if (!publicKey) return null;
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(publicKey) });
}

/** Invia al server i promemoria futuri, o toglie questo dispositivo se le notifiche sono spente. */
export async function syncPush(jobs: PushJob[], enabled: boolean) {
  if (!pushCapable) return;
  try {
    const on = enabled && Notification.permission === 'granted';
    const sub = await subscription(on);
    if (!sub) return;
    if (!on) {
      await api('POST', { subscription: sub.toJSON(), enabled: false });
      await sub.unsubscribe();
      localStorage.removeItem(LAST_KEY);
      return;
    }
    const upcoming = jobs
      .filter((j) => j.when > Date.now())
      .sort((a, b) => a.when - b.when)
      .slice(0, 60);
    // stesso contenuto già inviato nelle ultime 12 ore: niente da fare
    const fingerprint = JSON.stringify([sub.endpoint, upcoming]);
    const last = safeParse(localStorage.getItem(LAST_KEY));
    if (last && last.f === fingerprint && Date.now() - last.t < 12 * 3600000) return;
    await api('POST', { subscription: sub.toJSON(), enabled: true, jobs: upcoming });
    localStorage.setItem(LAST_KEY, JSON.stringify({ f: fingerprint, t: Date.now() }));
  } catch {
    // le notifiche non sono indispensabili: si riprova alla prossima modifica o apertura
  }
}

function safeParse(s: string | null): { f: string; t: number } | null {
  try {
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

export type TestPushResult = 'ok' | 'permission' | 'not-registered' | 'too-soon' | 'error';

/** Notifica di prova immediata (pulsante in Profilo). Prima registra il dispositivo con i promemoria attuali. */
export async function sendTestPush(jobs: PushJob[]): Promise<TestPushResult> {
  if (!pushCapable || Notification.permission !== 'granted') return 'permission';
  try {
    localStorage.removeItem(LAST_KEY);
    await syncPush(jobs, true);
    const sub = await subscription(false);
    if (!sub) return 'not-registered';
    const res = await fetch(`${PUSH_SERVER}/api/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    if (res.status === 404 || res.status === 410) return 'not-registered';
    if (res.status === 429) return 'too-soon';
    return res.ok ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

/** Numero sull'icona dell'app (iPhone con app installata, Chrome/Edge su PC). 0 lo toglie. */
export function setIconBadge(count: number) {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    // non supportato
  }
}
