/**
 * Accesso con Google e Apple su iPhone.
 * - Apple: foglio nativo di iOS (expo-apple-authentication), poi il token va a Firebase.
 * - Google: Google non permette l'accesso dentro le app, quindi apriamo la pagina accedi.html
 *   (Firebase Hosting) in una sessione sicura di Safari; la pagina rimanda all'app il token di Google.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Auth, GoogleAuthProvider, OAuthProvider, reauthenticateWithCredential, signInWithCredential, User, UserCredential } from 'firebase/auth';
import { Platform } from 'react-native';
import { appleSignInEnabled, firebaseConfig } from './firebaseConfig';
import { SocialProvider, SocialResult } from './socialTypes';

export type { SocialResult } from './socialTypes';

export const SIGN_IN_PAGE = `https://${firebaseConfig.authDomain}/accedi.html`;

const fail = (code: string) => Object.assign(new Error(code), { code });

export async function socialAvailability() {
  const apple = appleSignInEnabled && Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync().catch(() => false));
  return { google: true, apple };
}

async function googleCredential() {
  const state = Crypto.randomUUID().replace(/-/g, '');
  const redirect = Linking.createURL('accesso-google');
  const url = `${SIGN_IN_PAGE}?provider=google&state=${state}&redirect=${encodeURIComponent(redirect)}`;
  const res = await WebBrowser.openAuthSessionAsync(url, redirect);
  if (res.type !== 'success') return null;
  const q = Linking.parse(res.url).queryParams ?? {};
  if (q.state !== state) throw fail('carify/state-mismatch');
  if (typeof q.error === 'string') {
    if (q.error === 'cancelled' || q.error === 'auth/popup-closed-by-user' || q.error === 'auth/user-cancelled') return null;
    throw fail(q.error);
  }
  if (typeof q.id_token !== 'string' || !q.id_token) throw fail('carify/social-failed');
  return GoogleAuthProvider.credential(q.id_token);
}

async function appleCredential() {
  const rawNonce = Crypto.randomUUID();
  const nonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const r = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce,
    });
    if (!r.identityToken) throw fail('carify/social-failed');
    // Apple dà il nome solo al primo accesso
    const name = [r.fullName?.givenName, r.fullName?.familyName].filter(Boolean).join(' ');
    return { credential: new OAuthProvider('apple.com').credential({ idToken: r.identityToken, rawNonce }), name };
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}

export async function signInWithGoogle(auth: Auth): Promise<SocialResult> {
  const credential = await googleCredential();
  return credential ? { result: await signInWithCredential(auth, credential) } : null;
}

export async function signInWithApple(auth: Auth): Promise<SocialResult> {
  if (!appleSignInEnabled) throw fail('carify/apple-unavailable');
  const r = await appleCredential();
  if (!r) return null;
  const result: UserCredential = await signInWithCredential(auth, r.credential);
  return { result, name: r.name };
}

/** Chiede di nuovo l'accesso (Firebase lo richiede prima di eliminare l'account). false se annullato. */
export async function reauthenticateSocial(user: User, provider: SocialProvider): Promise<boolean> {
  const credential = provider === 'google.com' ? await googleCredential() : (await appleCredential())?.credential;
  if (!credential) return false;
  await reauthenticateWithCredential(user, credential);
  return true;
}
