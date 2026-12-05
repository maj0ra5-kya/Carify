import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { api, CloudError, cloudEnabled, cloudErrorMessage } from '@/lib/cloud';
import { notify } from '@/lib/confirm';
import { googleEnabled, type GoogleCode, startGoogle, takeGoogleReturn } from '@/lib/google';
import { clearSession, loadSession, saveSession } from '@/lib/sessionStore';

/**
 * Account Carify (email e password) sul server di Carify su Vercel: ha preso il posto di Firebase Authentication.
 * Il token della sessione resta su questo dispositivo; senza email, "password dimenticata" usa il codice di recupero
 * mostrato alla creazione dell'account. Si può entrare anche con Google (web, PWA e PC): vedi lib/google.ts.
 */

export type SignInMethod = 'password' | 'google';

/** 'redirect': sul web la pagina sta andando su Google, il resto avviene al ritorno */
export type GoogleOutcome = 'ok' | 'cancelled' | 'redirect';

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
  /** Accesso con Google disponibile (web/PC, server configurato) */
  google: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Crea l'account e ritorna il codice di recupero da mostrare una volta sola */
  signUp: (email: string, password: string) => Promise<string>;
  signInWithGoogle: () => Promise<GoogleOutcome>;
  /** Collega Google all'account con cui si è entrati (con la password) */
  linkGoogle: () => Promise<GoogleOutcome>;
  /** Password dimenticata: nuova password con il codice di recupero. Ritorna il nuovo codice. */
  resetPassword: (email: string, recoveryCode: string, password: string) => Promise<string>;
  /** Cambia password (chiude le altre sessioni). Per un account solo Google è la prima password: ritorna il codice di recupero. */
  changePassword: (current: string, password: string) => Promise<string | undefined>;
  /** Nuovo codice di recupero (con conferma della password) */
  newRecoveryCode: (password: string) => Promise<string>;
  /** Solo l'uscita dall'account: la pulizia dei dati locali la fa lo store */
  signOutRaw: () => Promise<void>;
  /** Conferma l'identità con la password prima di azioni delicate (account solo Google: accesso recente). */
  reauthenticate: (password?: string) => Promise<boolean>;
  /** Elimina account, dati e foto dal server (serve la password) */
  deleteUserRaw: (password?: string) => Promise<void>;
}

const Ctx = createContext<Auth | null>(null);
const fail = (code: string) => new CloudError(code);

/** Completa l'accesso (o il collegamento) con il codice tornato da Google: ritorna la sessione da salvare. */
async function finishGoogle(g: GoogleCode, current: Session | null): Promise<Session> {
  if (g.intent === 'link') {
    if (!current) throw fail('auth/user-token-expired');
    const r = await api<{ user: AccountUser }>('/api/google/finish', { body: { code: g.code, verifier: g.verifier, link: true }, token: current.token });
    return { token: current.token, user: r.user };
  }
  const r = await api<Session>('/api/google/finish', { body: { code: g.code, verifier: g.verifier } });
  return { token: r.token, user: r.user };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [google, setGoogle] = useState(false);

  const save = async (s: Session | null) => {
    setSession(s);
    if (s) await saveSession(JSON.stringify(s));
    else await clearSession();
  };

  useEffect(() => {
    googleEnabled().then(setGoogle);
  }, []);

  // all'avvio: riprende la sessione salvata e controlla (se c'è rete) che sia ancora valida
  useEffect(() => {
    (async () => {
      const fromGoogle = takeGoogleReturn();
      let saved: Session | null = null;
      try {
        const raw = await loadSession();
        saved = raw ? (JSON.parse(raw) as Session) : null;
      } catch {
        saved = null;
      }
      // di ritorno da Google (web): si completa l'accesso prima di mostrare l'app
      if (fromGoogle && 'code' in fromGoogle) {
        try {
          saved = await finishGoogle(fromGoogle, saved);
          await saveSession(JSON.stringify(saved));
          if (fromGoogle.intent === 'link') notify('Google collegato', "D'ora in poi puoi accedere a Carify anche con Google.");
        } catch (e) {
          notify('Accesso con Google', cloudErrorMessage(e));
        }
      } else if (fromGoogle && fromGoogle.error !== 'cancelled') notify('Accesso con Google', cloudErrorMessage(new CloudError(fromGoogle.error)));
      setSession(saved);
      setReady(true);
      if (!saved) return;
      try {
        const r = await api<{ user: AccountUser }>('/api/auth/me', { method: 'POST', body: {}, token: saved.token });
        // email o modi di accesso cambiati (es. Google collegato da un altro dispositivo)
        if (JSON.stringify(r.user) !== JSON.stringify({ ...saved.user, name: undefined })) await save({ token: saved.token, user: { ...r.user, name: saved.user.name } });
      } catch (e) {
        // sessione chiusa altrove (cambio password, account eliminato): si esce; senza rete si resta connessi
        if ((e as CloudError).status === 401) await save(null);
      }
    })();
  }, []);

  const runGoogle = async (intent: 'login' | 'link'): Promise<GoogleOutcome> => {
    const g = await startGoogle(intent);
    if (g === 'redirect') return 'redirect';
    if (!g) return 'cancelled';
    await save(await finishGoogle(g, session));
    return 'ok';
  };

  const value = useMemo<Auth>(() => {
    const token = session?.token ?? null;
    const hasPassword = session?.user.methods.includes('password') ?? true;
    const authed = <T,>(action: string, body: object) => {
      if (!token) throw fail('auth/user-token-expired');
      return api<T>(`/api/auth/${action}`, { body, token });
    };
    return {
      enabled: cloudEnabled,
      ready,
      user: session?.user ?? null,
      token,
      google,
      signIn: async (email, password) => {
        const r = await api<Session>('/api/auth/login', { body: { email: email.trim(), password } });
        await save({ token: r.token, user: r.user });
      },
      signUp: async (email, password) => {
        const r = await api<Session & { recoveryCode: string }>('/api/auth/signup', { body: { email: email.trim(), password } });
        await save({ token: r.token, user: r.user });
        return r.recoveryCode;
      },
      signInWithGoogle: () => runGoogle('login'),
      linkGoogle: () => runGoogle('link'),
      resetPassword: async (email, recoveryCode, password) => {
        if (!recoveryCode.trim()) throw fail('carify/missing-recovery');
        const r = await api<Session & { recoveryCode: string }>('/api/auth/reset', { body: { email: email.trim(), recoveryCode, password } });
        await save({ token: r.token, user: r.user });
        return r.recoveryCode;
      },
      changePassword: async (current, password) => {
        const r = await authed<Session & { recoveryCode?: string }>('password', { current, password });
        await save({ token: r.token, user: r.user });
        return r.recoveryCode;
      },
      newRecoveryCode: async (password) => (await authed<{ recoveryCode: string }>('recovery', { password })).recoveryCode,
      signOutRaw: async () => {
        if (token) await api('/api/auth/logout', { body: {}, token }).catch(() => {});
        await save(null);
      },
      reauthenticate: async (password) => {
        if (!password && hasPassword) throw fail('auth/missing-password');
        await authed('verify', { password });
        return true;
      },
      deleteUserRaw: async (password) => {
        if (!password && hasPassword) throw fail('auth/missing-password');
        await authed('delete', { password });
        await save(null);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, session, google]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth deve essere usato dentro <AuthProvider>');
  return a;
}
