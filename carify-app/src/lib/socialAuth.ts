/**
 * Accesso con Google e Apple sul web e nell'app per PC.
 * - Browser: finestra popup di Google (signInWithPopup).
 * - App per PC (Electron): i popup sono bloccati, quindi l'app apre accedi.html nel browser di sistema
 *   tramite il ponte carifyDesktop.googleSignIn() e riceve il token di Google.
 * - Apple sul web richiede un account Apple Developer (Services ID): per ora solo su iPhone.
 */
import { Auth, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, signInWithCredential, signInWithPopup, User } from 'firebase/auth';
import { desktop } from './desktop';
import { SocialProvider, SocialResult } from './socialTypes';

export type { SocialResult } from './socialTypes';

const fail = (code: string) => Object.assign(new Error(code), { code });
const cancelled = (e: unknown) => ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes((e as { code?: string })?.code ?? '');

/** Token di Google dall'app per PC: null se annullato, eccezione con il codice di Firebase se non riuscito */
async function desktopGoogleCredential() {
  const r = await desktop?.googleSignIn?.();
  if (!r) return null;
  if ('error' in r) {
    if (r.error === 'cancelled' || cancelled({ code: r.error })) return null;
    throw fail(r.error || 'carify/social-failed');
  }
  if (!r.idToken) throw fail('carify/social-failed');
  return GoogleAuthProvider.credential(r.idToken);
}

function googleProvider() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  return p;
}

export async function socialAvailability() {
  // nell'app per PC serve il ponte googleSignIn (le versioni vecchie non l'hanno)
  return { google: !desktop || typeof desktop.googleSignIn === 'function', apple: false };
}

export async function signInWithGoogle(auth: Auth): Promise<SocialResult> {
  if (desktop) {
    const credential = await desktopGoogleCredential();
    return credential ? { result: await signInWithCredential(auth, credential) } : null;
  }
  try {
    return { result: await signInWithPopup(auth, googleProvider()) };
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

export async function signInWithApple(_auth: Auth): Promise<SocialResult> {
  throw fail('carify/apple-unavailable');
}

/** Chiede di nuovo l'accesso (Firebase lo richiede prima di eliminare l'account). false se annullato. */
export async function reauthenticateSocial(user: User, provider: SocialProvider): Promise<boolean> {
  if (provider !== 'google.com') throw fail('carify/apple-unavailable');
  if (desktop) {
    const credential = await desktopGoogleCredential();
    if (!credential) return false;
    await reauthenticateWithCredential(user, credential);
    return true;
  }
  try {
    await reauthenticateWithPopup(user, googleProvider());
    return true;
  } catch (e) {
    if (cancelled(e)) return false;
    throw e;
  }
}
