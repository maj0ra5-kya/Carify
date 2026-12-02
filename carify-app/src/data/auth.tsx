import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { cloudEnabled, firebase } from '@/lib/firebase';
import { reauthenticateSocial, signInWithApple, signInWithGoogle, socialAvailability } from '@/lib/socialAuth';
import type { SocialProvider, SocialResult } from '@/lib/socialTypes';

/** Metodo con cui si accede all'account */
export type SignInMethod = 'password' | SocialProvider;

export interface AccountUser {
  uid: string;
  email: string;
  /** Nome dell'account Google / Apple, se c'è */
  name?: string;
  /** Metodi collegati all'account (email e password, Google, Apple) */
  methods: SignInMethod[];
}

interface Auth {
  /** false se non è configurato il server: l'app funziona solo in locale */
  enabled: boolean;
  ready: boolean;
  user: AccountUser | null;
  /** Quali accessi alternativi sono disponibili su questo dispositivo */
  social: { google: boolean; apple: boolean };
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  /** Accesso o registrazione con Google / Apple. false se l'utente ha annullato. */
  signInWithGoogle: () => Promise<boolean>;
  signInWithApple: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  /** Solo l'uscita da Firebase: la pulizia dei dati locali la fa lo store */
  signOutRaw: () => Promise<void>;
  /**
   * Conferma l'identità (richiesto da Firebase prima di eliminare l'account): con la password
   * se l'account ce l'ha, altrimenti chiedendo di nuovo l'accesso con Google / Apple. false se annullato.
   */
  reauthenticate: (password?: string) => Promise<boolean>;
  deleteUserRaw: () => Promise<void>;
}

const Ctx = createContext<Auth | null>(null);

const fail = (code: string) => Object.assign(new Error(code), { code });

const need = () => {
  const fb = firebase();
  if (!fb) throw fail('auth/configuration-not-found');
  return fb;
};

function toAccount(u: User): AccountUser {
  const methods = u.providerData.map((p) => p.providerId).filter((p): p is SignInMethod => p === 'password' || p === 'google.com' || p === 'apple.com');
  return { uid: u.uid, email: u.email ?? u.providerData.find((p) => p.email)?.email ?? '', name: u.displayName ?? undefined, methods };
}

/** "credenziale non valida" in un accesso con Google/Apple non riguarda la password: messaggio dedicato */
async function social(run: () => Promise<SocialResult>) {
  try {
    return await run();
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') throw fail('carify/social-failed');
    throw e;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [ready, setReady] = useState(!cloudEnabled);
  const [socialOk, setSocialOk] = useState({ google: false, apple: false });

  useEffect(() => {
    const fb = firebase();
    if (!fb) return;
    socialAvailability()
      .then(setSocialOk)
      .catch(() => {});
    return onAuthStateChanged(fb.auth, (u) => {
      setUser(u ? toAccount(u) : null);
      setReady(true);
    });
  }, []);

  const value = useMemo<Auth>(
    () => ({
      enabled: cloudEnabled,
      ready,
      user,
      social: socialOk,
      signIn: async (email, password) => {
        await signInWithEmailAndPassword(need().auth, email.trim(), password);
      },
      signUp: async (email, password) => {
        await createUserWithEmailAndPassword(need().auth, email.trim(), password);
      },
      signInWithGoogle: async () => !!(await social(() => signInWithGoogle(need().auth))),
      signInWithApple: async () => {
        const r = await social(() => signInWithApple(need().auth));
        if (!r) return false;
        // Apple dà il nome solo al primo accesso: lo salviamo nell'account
        if (r.name && !r.result.user.displayName) {
          await updateProfile(r.result.user, { displayName: r.name }).catch(() => {});
          setUser(toAccount(r.result.user));
        }
        return true;
      },
      resetPassword: async (email) => {
        const { auth } = need();
        auth.languageCode = 'it';
        await sendPasswordResetEmail(auth, email.trim());
      },
      signOutRaw: async () => {
        await fbSignOut(need().auth);
      },
      reauthenticate: async (password) => {
        const u = need().auth.currentUser;
        if (!u) throw fail('auth/user-not-found');
        const { methods, email } = toAccount(u);
        if (methods.includes('password') && password) {
          await reauthenticateWithCredential(u, EmailAuthProvider.credential(email, password));
          return true;
        }
        if (methods.includes('password') && !methods.some((m) => m !== 'password')) throw fail('auth/missing-password');
        const provider: SocialProvider = methods.includes('google.com') && socialOk.google ? 'google.com' : 'apple.com';
        try {
          return await reauthenticateSocial(u, provider);
        } catch (e) {
          if ((e as { code?: string })?.code === 'auth/invalid-credential') throw fail('carify/social-failed');
          throw e;
        }
      },
      deleteUserRaw: async () => {
        const u = need().auth.currentUser;
        if (u) await deleteUser(u);
      },
    }),
    [ready, user, socialOk],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth deve essere usato dentro <AuthProvider>');
  return a;
}
