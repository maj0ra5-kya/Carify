import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { api, CloudError, cloudEnabled } from '@/lib/cloud';

/**
 * Account Carify (email e password) sul server di Carify su Vercel: ha preso il posto di Firebase Authentication.
 * Il token della sessione resta su questo dispositivo; senza email, "password dimenticata" usa il codice di recupero
 * mostrato alla creazione dell'account.
 */

export type SignInMethod = 'password';

export interface AccountUser {
  uid: string;
  email: string;
  name?: string;
  methods: SignInMethod[];
}

interface Session {
  token: string;
  user: AccountUser;
}

interface Auth {
  /** false se non è configurato il server: l'app funziona solo in locale */
  enabled: boolean;
  ready: boolean;
  user: AccountUser | null;
  /** Token per le chiamate al server (sincronizzazione, foto) */
  token: string | null;
  /** Accessi con Google / Apple: non più disponibili */
  social: { google: boolean; apple: boolean };
  signIn: (email: string, password: string) => Promise<void>;
  /** Crea l'account e ritorna il codice di recupero da mostrare una volta sola */
  signUp: (email: string, password: string) => Promise<string>;
  signInWithGoogle: () => Promise<boolean>;
  signInWithApple: () => Promise<boolean>;
  /** Password dimenticata: nuova password con il codice di recupero. Ritorna il nuovo codice. */
  resetPassword: (email: string, recoveryCode: string, password: string) => Promise<string>;
  /** Cambia password (chiude le altre sessioni) */
  changePassword: (current: string, password: string) => Promise<void>;
  /** Nuovo codice di recupero (con conferma della password) */
  newRecoveryCode: (password: string) => Promise<string>;
  /** Solo l'uscita dall'account: la pulizia dei dati locali la fa lo store */
  signOutRaw: () => Promise<void>;
  /** Conferma l'identità con la password prima di azioni delicate. false se manca la password. */
  reauthenticate: (password?: string) => Promise<boolean>;
  /** Elimina account, dati e foto dal server (serve la password) */
  deleteUserRaw: (password?: string) => Promise<void>;
}

const SESSION_KEY = 'carify/auth/v1';
const Ctx = createContext<Auth | null>(null);
const fail = (code: string) => new CloudError(code);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  const save = async (s: Session | null) => {
    setSession(s);
    if (s) await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else await AsyncStorage.removeItem(SESSION_KEY);
  };

  // all'avvio: riprende la sessione salvata e controlla (se c'è rete) che sia ancora valida
  useEffect(() => {
    (async () => {
      let saved: Session | null = null;
      try {
        const raw = await AsyncStorage.getItem(SESSION_KEY);
        saved = raw ? (JSON.parse(raw) as Session) : null;
      } catch {
        saved = null;
      }
      setSession(saved);
      setReady(true);
      if (!saved) return;
      try {
        const r = await api<{ user: AccountUser }>('/api/auth/me', { method: 'POST', body: {}, token: saved.token });
        if (r.user.email !== saved.user.email) await save({ token: saved.token, user: r.user });
      } catch (e) {
        // sessione chiusa altrove (cambio password, account eliminato): si esce; senza rete si resta connessi
        if ((e as CloudError).status === 401) await save(null);
      }
    })();
  }, []);

  const value = useMemo<Auth>(() => {
    const token = session?.token ?? null;
    const authed = <T,>(action: string, body: object) => {
      if (!token) throw fail('auth/user-token-expired');
      return api<T>(`/api/auth/${action}`, { body, token });
    };
    return {
      enabled: cloudEnabled,
      ready,
      user: session?.user ?? null,
      token,
      social: { google: false, apple: false },
      signIn: async (email, password) => {
        const r = await api<Session>('/api/auth/login', { body: { email: email.trim(), password } });
        await save({ token: r.token, user: r.user });
      },
      signUp: async (email, password) => {
        const r = await api<Session & { recoveryCode: string }>('/api/auth/signup', { body: { email: email.trim(), password } });
        await save({ token: r.token, user: r.user });
        return r.recoveryCode;
      },
      signInWithGoogle: async () => false,
      signInWithApple: async () => false,
      resetPassword: async (email, recoveryCode, password) => {
        if (!recoveryCode.trim()) throw fail('carify/missing-recovery');
        const r = await api<Session & { recoveryCode: string }>('/api/auth/reset', { body: { email: email.trim(), recoveryCode, password } });
        await save({ token: r.token, user: r.user });
        return r.recoveryCode;
      },
      changePassword: async (current, password) => {
        const r = await authed<Session>('password', { current, password });
        await save({ token: r.token, user: r.user });
      },
      newRecoveryCode: async (password) => (await authed<{ recoveryCode: string }>('recovery', { password })).recoveryCode,
      signOutRaw: async () => {
        if (token) await api('/api/auth/logout', { body: {}, token }).catch(() => {});
        await save(null);
      },
      reauthenticate: async (password) => {
        if (!password) throw fail('auth/missing-password');
        await authed('verify', { password });
        return true;
      },
      deleteUserRaw: async (password) => {
        if (!password) throw fail('auth/missing-password');
        await authed('delete', { password });
        await save(null);
      },
    };
  }, [ready, session]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth deve essere usato dentro <AuthProvider>');
  return a;
}
