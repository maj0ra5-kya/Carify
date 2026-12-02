import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import { Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';
import { createAuth } from './firebaseAuth';
import { firebaseConfig } from './firebaseConfig';

/** true se è configurato un progetto Firebase: altrimenti l'app resta solo locale */
export const cloudEnabled = !!firebaseConfig.apiKey && !!firebaseConfig.projectId;

let cached: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

export function firebase() {
  if (!cloudEnabled) return null;
  if (!cached) {
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    const auth = createAuth(app);
    let db: Firestore;
    try {
      // long polling automatico: alcune reti mobili bloccano i WebSocket/streaming
      db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    } catch {
      db = getFirestore(app);
    }
    cached = { app, auth, db };
  }
  return cached;
}

/** Messaggi d'errore di Firebase Auth / Firestore tradotti */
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
    case 'auth/password-does-not-meet-requirements':
      return 'La password deve avere almeno 6 caratteri.';
    case 'auth/email-already-in-use':
      return 'Esiste già un account con questa email: prova ad accedere.';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email o password non corretti.';
    case 'auth/user-disabled':
      return 'Questo account è stato disattivato.';
    case 'auth/too-many-requests':
      return 'Troppi tentativi. Riprova tra qualche minuto.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'Nessuna connessione a Internet. Riprova quando sei online.';
    case 'auth/requires-recent-login':
      return 'Per sicurezza conferma di nuovo il tuo accesso.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'Questo metodo di accesso non è ancora attivo sul server di Carify.';
    case 'auth/account-exists-with-different-credential':
      return 'Esiste già un account Carify con questa email, creato in un altro modo (ad esempio con email e password). Accedi con quel metodo.';
    case 'auth/popup-blocked':
      return 'Il browser ha bloccato la finestra di Google: consenti i popup per questo sito e riprova.';
    case 'auth/unauthorized-domain':
      return "Questo indirizzo non è autorizzato per l'accesso con Google.";
    case 'auth/user-mismatch':
      return 'Hai scelto un account diverso da quello con cui sei connesso.';
    case 'carify/apple-unavailable':
      return "L'accesso con Apple per ora non è disponibile qui.";
    case 'carify/social-failed':
    case 'carify/state-mismatch':
      return 'Accesso non riuscito. Riprova tra poco.';
    case 'permission-denied':
      return 'Accesso ai dati negato dal server.';
    default:
      return code ? `Qualcosa è andato storto (${code}). Riprova.` : 'Qualcosa è andato storto. Riprova.';
  }
}
