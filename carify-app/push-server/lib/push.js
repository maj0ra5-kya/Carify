// Invio delle notifiche con lo standard Web Push (chiavi VAPID generate per Carify, nessun servizio esterno).
import { sendNotification, setVapidDetails } from 'web-push';

let ready = false;
function setup() {
  if (ready) return;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) throw new Error('chiavi VAPID non impostate');
  setVapidDetails('https://carify-app-7k3m.web.app', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  ready = true;
}

/** Servizi push dei browser: si inviano notifiche solo a questi indirizzi. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^push\.services\.mozilla\.com$/];

export function validSubscription(s) {
  if (!s || typeof s !== 'object' || typeof s.endpoint !== 'string' || s.endpoint.length > 1000) return false;
  if (!s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return false;
  if (s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return false;
  try {
    const u = new URL(s.endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

/** Invia una notifica. Ritorna 'ok', 'gone' (iscrizione scaduta: da eliminare) o 'error'. */
export async function sendPush(subscription, payload) {
  setup();
  try {
    await sendNotification(
      { endpoint: subscription.endpoint, keys: subscription.keys },
      JSON.stringify(payload),
      { TTL: 2 * 86400, urgency: 'high' },
    );
    return 'ok';
  } catch (e) {
    return e && (e.statusCode === 404 || e.statusCode === 410) ? 'gone' : 'error';
  }
}
