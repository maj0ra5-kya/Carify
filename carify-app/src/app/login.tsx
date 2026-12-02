import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Field, FormError, Input } from '@/components/form';
import { closeModal, ModalShell } from '@/components/ModalShell';
import { SocialButtons } from '@/components/SocialButtons';
import { Card, Icon, IconButton, IconName, T } from '@/components/ui';
import { useAuth } from '@/data/auth';
import { useStore } from '@/data/store';
import { notify } from '@/lib/confirm';
import { cloudErrorMessage } from '@/lib/firebase';
import { appleSignInEnabled } from '@/lib/firebaseConfig';
import { colors } from '@/theme';

type Mode = 'accedi' | 'registrati' | 'password' | 'elimina';

const TEXT: Record<Mode, { overline: string; title: string; save: string; icon: IconName }> = {
  accedi: { overline: 'ACCOUNT CARIFY', title: 'Accedi', save: 'Accedi', icon: 'login' },
  registrati: { overline: 'ACCOUNT CARIFY', title: 'Crea un account', save: 'Crea account', icon: 'account-plus-outline' },
  password: { overline: 'ACCOUNT CARIFY', title: 'Reimposta la password', save: 'Invia email', icon: 'email-fast-outline' },
  elimina: { overline: 'ACCOUNT', title: 'Elimina account', save: 'Elimina', icon: 'trash-can-outline' },
};

export default function AccessScreen() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const mode: Mode = params.mode && params.mode in TEXT ? params.mode : 'accedi';
  const auth = useAuth();
  const store = useStore();
  const [email, setEmail] = useState(auth.user?.email ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = TEXT[mode];
  const hasLocalData = store.vehicles.length > 0 || store.expenses.length > 0;
  const device = Platform.OS === 'web' ? 'questo computer' : 'questo telefono';
  // account creati con Google / Apple: niente password, si conferma accedendo di nuovo con quel servizio
  const methods = auth.user?.methods ?? [];
  const hasPassword = methods.includes('password');
  const socialName = methods.includes('google.com') ? 'Google' : methods.includes('apple.com') ? 'Apple' : '';

  const switchMode = (m: Mode) => {
    setError(null);
    setPassword('');
    router.setParams({ mode: m });
  };

  const submit = async () => {
    if (busy) return;
    setError(null);
    const mail = email.trim();
    if (mode !== 'elimina' && !/^\S+@\S+\.\S+$/.test(mail)) return setError("Inserisci un indirizzo email valido.");
    if (mode !== 'password' && !password && (mode !== 'elimina' || hasPassword)) return setError('Inserisci la password.');
    if (mode === 'registrati' && password.length < 6) return setError('La password deve avere almeno 6 caratteri.');
    setBusy(true);
    try {
      if (mode === 'accedi') await auth.signIn(mail, password);
      else if (mode === 'registrati') await auth.signUp(mail, password);
      else if (mode === 'password') {
        await auth.resetPassword(mail);
        notify('Email inviata', `Abbiamo inviato a ${mail} un link per scegliere una nuova password. Controlla anche la cartella spam.`);
        setBusy(false);
        return switchMode('accedi');
      } else {
        if (!(await store.deleteAccount(hasPassword ? password : undefined))) return setBusy(false);
        notify('Account eliminato', 'Il tuo account e i dati salvati nel cloud sono stati eliminati.');
      }
      closeModal();
    } catch (e) {
      setError(cloudErrorMessage(e));
    }
    setBusy(false);
  };

  const socialSignIn = async (which: 'google' | 'apple') => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const ok = which === 'google' ? await auth.signInWithGoogle() : await auth.signInWithApple();
      setBusy(false);
      if (ok) closeModal();
      return;
    } catch (e) {
      setError(cloudErrorMessage(e));
    }
    setBusy(false);
  };

  if (!auth.enabled) {
    return (
      <ModalShell overline="ACCOUNT CARIFY" title="Account non disponibili" onSave={closeModal} saveLabel="Chiudi">
        <T v="body" c={colors.ink2}>
          Questa versione di Carify non è collegata a un server: i dati restano su {device}.
        </T>
      </ModalShell>
    );
  }

  return (
    <ModalShell overline={t.overline} title={t.title} onSave={submit} saveLabel={busy ? 'Attendi…' : t.save} saveIcon={t.icon}>
      {mode === 'registrati' && (
        <T v="body" c={colors.ink2}>
          Con un account veicoli, spese e scadenze restano sincronizzati tra iPhone, web e PC, e non li perdi se cambi telefono.
        </T>
      )}
      {mode === 'password' && (
        <T v="body" c={colors.ink2}>
          Inserisci l&apos;email del tuo account: ti invieremo un link per scegliere una nuova password.
        </T>
      )}
      {(mode === 'accedi' || mode === 'registrati') && (
        <SocialButtons onGoogle={() => socialSignIn('google')} onApple={() => socialSignIn('apple')} disabled={busy} />
      )}
      {mode === 'elimina' && (
        <Card style={{ gap: 6, borderColor: '#4a1e22', backgroundColor: '#1c1011' }}>
          <T v="labelLg" c={colors.danger}>
            Operazione definitiva
          </T>
          <T v="bodySm" c={colors.ink2}>
            Verranno eliminati l&apos;account {auth.user?.email} e tutti i dati salvati nel cloud e su {device}: veicoli, spese, appuntamenti e foto. Non si può
            annullare.
          </T>
        </Card>
      )}

      {mode !== 'elimina' && (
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
            returnKeyType={mode === 'password' ? 'send' : 'next'}
            onSubmitEditing={mode === 'password' ? submit : undefined}
            autoFocus={!email}
          />
        </Field>
      )}

      {mode === 'elimina' && !hasPassword && (
        <T v="body" c={colors.ink2}>
          Per confermare ti chiederemo di accedere di nuovo con {socialName || 'il tuo account'}.
        </T>
      )}

      {mode !== 'password' && (mode !== 'elimina' || hasPassword) && (
        <Field label={mode === 'elimina' ? 'Conferma con la password' : 'Password'} icon="lock-outline" hint={mode === 'registrati' ? 'Almeno 6 caratteri.' : undefined}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                secureTextEntry={!show}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={mode === 'registrati' ? 'new-password' : 'current-password'}
                textContentType={mode === 'registrati' ? 'newPassword' : 'password'}
                returnKeyType="go"
                onSubmitEditing={submit}
                autoFocus={mode === 'elimina' || !!email}
              />
            </View>
            <IconButton name={show ? 'eye-off-outline' : 'eye-outline'} label={show ? 'Nascondi password' : 'Mostra password'} onPress={() => setShow((s) => !s)} />
          </View>
        </Field>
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
        </View>
      )}
      {mode === 'accedi' && appleSignInEnabled && Platform.OS === 'web' && (
        <T v="bodySm" c={colors.ink2}>
          Hai creato l&apos;account con Apple? Per ora puoi usarlo solo nell&apos;app per iPhone.
        </T>
      )}
      {mode === 'registrati' && <LinkText text="Hai già un account? Accedi" onPress={() => switchMode('accedi')} />}
      {mode === 'password' && <LinkText text="Torna all'accesso" onPress={() => switchMode('accedi')} />}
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
