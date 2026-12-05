import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Field, FormError, Input } from '@/components/form';
import { closeModal, ModalShell } from '@/components/ModalShell';
import { Button, Card, Icon, IconButton, IconName, T } from '@/components/ui';
import { useAuth } from '@/data/auth';
import { useStore } from '@/data/store';
import { cloudErrorMessage } from '@/lib/cloud';
import { notify } from '@/lib/confirm';
import { colors, radius } from '@/theme';

type Mode = 'accedi' | 'registrati' | 'password' | 'cambia' | 'codice' | 'elimina';

const TEXT: Record<Mode, { overline: string; title: string; save: string; icon: IconName }> = {
  accedi: { overline: 'ACCOUNT CARIFY', title: 'Accedi', save: 'Accedi', icon: 'login' },
  registrati: { overline: 'ACCOUNT CARIFY', title: 'Crea un account', save: 'Crea account', icon: 'account-plus-outline' },
  password: { overline: 'ACCOUNT CARIFY', title: 'Password dimenticata', save: 'Salva password', icon: 'lock-reset' },
  cambia: { overline: 'ACCOUNT', title: 'Cambia password', save: 'Salva password', icon: 'lock-reset' },
  codice: { overline: 'ACCOUNT', title: 'Nuovo codice di recupero', save: 'Crea codice', icon: 'key-variant' },
  elimina: { overline: 'ACCOUNT', title: 'Elimina account', save: 'Elimina', icon: 'trash-can-outline' },
};

export default function AccessScreen() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const mode: Mode = params.mode && params.mode in TEXT ? params.mode : 'accedi';
  const auth = useAuth();
  const store = useStore();
  const [email, setEmail] = useState(auth.user?.email ?? '');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recovery, setRecovery] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Codice di recupero da mostrare una volta sola (dopo la registrazione o un nuovo codice) */
  const [shownCode, setShownCode] = useState<string | null>(null);
  // account creato con Google: niente password da confermare (basta un accesso recente)
  const noPassword = !!auth.user && !auth.user.methods.includes('password');
  const t = mode === 'cambia' && noPassword ? { ...TEXT.cambia, title: 'Imposta una password' } : TEXT[mode];
  const showGoogle = auth.google && (mode === 'accedi' || mode === 'registrati');
  const hasLocalData = store.vehicles.length > 0 || store.expenses.length > 0;
  const device = Platform.OS === 'web' ? 'questo dispositivo' : 'questo telefono';
  const needsEmail = mode === 'accedi' || mode === 'registrati' || mode === 'password';
  const choosesPassword = mode === 'registrati' || mode === 'password' || mode === 'cambia';

  const switchMode = (m: Mode) => {
    setError(null);
    setPassword('');
    setNewPassword('');
    router.setParams({ mode: m });
  };

  const submit = async () => {
    if (busy) return;
    setError(null);
    const mail = email.trim();
    if (needsEmail && !/^\S+@\S+\.\S+$/.test(mail)) return setError('Inserisci un indirizzo email valido.');
    if (mode === 'password' && !recovery.trim()) return setError('Inserisci il codice di recupero.');
    if (mode !== 'password' && !password && !noPassword) return setError(mode === 'accedi' || mode === 'registrati' ? 'Inserisci la password.' : 'Inserisci la password attuale.');
    const chosen = mode === 'registrati' ? password : newPassword;
    if (choosesPassword && chosen.length < 6) return setError('La nuova password deve avere almeno 6 caratteri.');
    setBusy(true);
    try {
      if (mode === 'accedi') await auth.signIn(mail, password);
      else if (mode === 'registrati') {
        setShownCode(await auth.signUp(mail, password));
        return setBusy(false);
      } else if (mode === 'password') {
        setShownCode(await auth.resetPassword(mail, recovery, newPassword));
        return setBusy(false);
      } else if (mode === 'cambia') {
        const code = await auth.changePassword(password, newPassword);
        if (code) {
          // prima password di un account Google: ora serve anche il codice di recupero
          setShownCode(code);
          return setBusy(false);
        }
        notify('Password cambiata', 'Gli altri dispositivi dovranno accedere di nuovo con la nuova password.');
      } else if (mode === 'codice') {
        setShownCode(await auth.newRecoveryCode(password));
        return setBusy(false);
      } else {
        if (!(await store.deleteAccount(password))) return setBusy(false);
        notify('Account eliminato', 'Il tuo account e i dati salvati sul server sono stati eliminati.');
      }
      closeModal();
    } catch (e) {
      setError(cloudErrorMessage(e));
    }
    setBusy(false);
  };

  const google = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const r = await auth.signInWithGoogle();
      if (r === 'redirect') return; // la pagina sta andando su Google
      if (r === 'ok') return closeModal();
    } catch (e) {
      setError(cloudErrorMessage(e));
    }
    setBusy(false);
  };

  if (shownCode) return <RecoveryCode code={shownCode} afterReset={mode === 'password'} />;

  return (
    <ModalShell overline={t.overline} title={t.title} onSave={submit} saveLabel={busy ? 'Attendi…' : t.save} saveIcon={t.icon}>
      {mode === 'registrati' && (
        <T v="body" c={colors.ink2}>
          Con un account veicoli, spese e scadenze restano sincronizzati tra iPhone, web e PC, e non li perdi se cambi telefono.
        </T>
      )}
      {mode === 'password' && (
        <T v="body" c={colors.ink2}>
          Usa il codice di recupero che Carify ti ha mostrato quando hai creato l&apos;account (16 caratteri, es. ABCD-EFGH-…).
        </T>
      )}
      {mode === 'codice' && (
        <T v="body" c={colors.ink2}>
          Il codice di recupero serve se dimentichi la password. Creandone uno nuovo, quello vecchio non vale più.
        </T>
      )}
      {mode === 'elimina' && (
        <Card style={{ gap: 6, borderColor: '#4a1e22', backgroundColor: '#1c1011' }}>
          <T v="labelLg" c={colors.danger}>
            Operazione definitiva
          </T>
          <T v="bodySm" c={colors.ink2}>
            Verranno eliminati l&apos;account {auth.user?.email} e tutti i dati salvati sul server e su {device}: veicoli, spese, appuntamenti e foto. Non si può
            annullare.
          </T>
        </Card>
      )}

      {showGoogle && (
        <>
          <Button label="Continua con Google" icon="google" variant="secondary" size="lg" disabled={busy} onPress={google} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
            <T v="technical" c={colors.ink3}>
              {mode === 'accedi' ? 'OPPURE CON EMAIL E PASSWORD' : 'OPPURE CON EMAIL'}
            </T>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
          </View>
        </>
      )}

      {mode === 'cambia' && noPassword && (
        <T v="body" c={colors.ink2}>
          Hai creato l&apos;account con Google. Scegli una password per accedere anche con email e password; riceverai anche un codice di recupero.
        </T>
      )}

      {needsEmail && (
        <Field label="Email" icon="email-outline">
          <Input
            value={email}
            onChangeText={setEmail}
            placeholder="nome@esempio.it"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType={mode === 'registrati' ? 'username' : 'emailAddress'}
            returnKeyType="next"
            autoFocus={!email}
          />
        </Field>
      )}

      {mode === 'password' && (
        <Field label="Codice di recupero" icon="key-variant">
          <Input value={recovery} onChangeText={setRecovery} placeholder="XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoCorrect={false} autoFocus={!!email} />
        </Field>
      )}

      {mode === 'elimina' && noPassword && (
        <T v="bodySm" c={colors.ink2}>
          Per sicurezza serve un accesso con Google fatto da meno di 10 minuti: se te lo chiede, esci, accedi di nuovo con Google e riprova.
        </T>
      )}

      {mode !== 'password' && !(noPassword && mode !== 'accedi' && mode !== 'registrati') && (
        <PasswordField
          label={mode === 'elimina' || mode === 'codice' ? 'Conferma con la password' : mode === 'cambia' ? 'Password attuale' : 'Password'}
          value={password}
          onChange={setPassword}
          show={show}
          onToggle={() => setShow((s) => !s)}
          isNew={mode === 'registrati'}
          hint={mode === 'registrati' ? 'Almeno 6 caratteri.' : undefined}
          onSubmit={choosesPassword && mode !== 'registrati' ? undefined : submit}
          autoFocus={mode !== 'accedi' && mode !== 'registrati' ? true : !!email}
        />
      )}
      {(mode === 'password' || mode === 'cambia') && (
        <PasswordField label="Nuova password" value={newPassword} onChange={setNewPassword} show={show} onToggle={() => setShow((s) => !s)} isNew hint="Almeno 6 caratteri." onSubmit={submit} />
      )}

      <FormError message={error} />

      {(mode === 'accedi' || mode === 'registrati') && hasLocalData && (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Icon name="cloud-sync-outline" size={18} color={colors.tertiary} />
          <T v="bodySm" c={colors.ink2} style={{ flex: 1 }}>
            {mode === 'registrati'
              ? `I veicoli e le spese già presenti su ${device} verranno salvati nel nuovo account.`
              : `I dati già presenti su ${device} verranno uniti a quelli del tuo account.`}
          </T>
        </View>
      )}

      {mode === 'accedi' && (
        <View style={{ gap: 14, marginTop: 4 }}>
          <LinkText text="Password dimenticata?" onPress={() => switchMode('password')} />
          <LinkText text="Non hai un account? Creane uno" onPress={() => switchMode('registrati')} />
          <T v="bodySm" c={colors.ink3}>
            Avevi un account Carify prima del passaggio al nuovo server? Crea un nuovo account con la stessa email: i dati presenti su {device} verranno salvati lì.
          </T>
        </View>
      )}
      {mode === 'registrati' && <LinkText text="Hai già un account? Accedi" onPress={() => switchMode('accedi')} />}
      {mode === 'password' && <LinkText text="Torna all'accesso" onPress={() => switchMode('accedi')} />}
    </ModalShell>
  );
}

function PasswordField(p: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  isNew?: boolean;
  hint?: string;
  onSubmit?: () => void;
  autoFocus?: boolean;
}) {
  return (
    <Field label={p.label} icon="lock-outline" hint={p.hint}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Input
            value={p.value}
            onChangeText={p.onChange}
            placeholder="Password"
            secureTextEntry={!p.show}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={p.isNew ? 'new-password' : 'current-password'}
            textContentType={p.isNew ? 'newPassword' : 'password'}
            returnKeyType={p.onSubmit ? 'go' : 'next'}
            onSubmitEditing={p.onSubmit}
            autoFocus={p.autoFocus}
          />
        </View>
        <IconButton name={p.show ? 'eye-off-outline' : 'eye-outline'} label={p.show ? 'Nascondi password' : 'Mostra password'} onPress={p.onToggle} />
      </View>
    </Field>
  );
}

/** Codice di recupero mostrato una volta sola: serve a scegliere una nuova password senza email. */
function RecoveryCode({ code, afterReset }: { code: string; afterReset: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      notify('Codice di recupero', code);
    }
  };
  return (
    <ModalShell overline="ACCOUNT CARIFY" title="Il tuo codice di recupero" onSave={closeModal} saveLabel="Ho salvato il codice" saveIcon="check">
      <T v="body" c={colors.ink2}>
        {afterReset ? 'Password cambiata. ' : 'Account creato. '}
        Se dimentichi la password, questo codice è l&apos;unico modo per sceglierne una nuova: Carify non usa l&apos;email. Salvalo nelle Note o in un
        gestore di password.
      </T>
      <View style={{ padding: 18, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.surface, alignItems: 'center' }}>
        <T v="headlineSm" selectable style={{ letterSpacing: 2, fontVariant: ['tabular-nums'] }}>
          {code}
        </T>
      </View>
      {Platform.OS === 'web' && <Button label={copied ? 'Copiato' : 'Copia codice'} icon={copied ? 'check' : 'content-copy'} variant="secondary" onPress={copy} />}
      {afterReset && (
        <T v="bodySm" c={colors.ink3}>
          Il codice che hai appena usato non vale più: d&apos;ora in poi serve questo.
        </T>
      )}
    </ModalShell>
  );
}

function LinkText({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
      <T v="labelLg" c={colors.primaryLight}>
        {text}
      </T>
    </Pressable>
  );
}
