import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormError } from '@/components/form';
import { ProfileForm, ProfileFormState } from '@/components/ProfileForm';
import { Button, Icon, IconName, T } from '@/components/ui';
import { initialVehicleForm, toVehicleInput, VehicleForm } from '@/components/VehicleForm';
import { useStore } from '@/data/store';
import { requestNotificationPermission } from '@/lib/notifications';
import { colors, radius } from '@/theme';

export default function WelcomeScreen() {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<ProfileFormState>({ name: '', email: '', phone: '' });
  const [vehicle, setVehicle] = useState(() => initialVehicleForm());
  const [error, setError] = useState<string | null>(null);

  const finish = async (withVehicle: boolean) => {
    let input = null;
    if (withVehicle) {
      const r = toVehicleInput(vehicle);
      if (typeof r === 'string') return setError(r);
      input = r;
    }
    await requestNotificationPermission().catch(() => false);
    store.completeOnboarding({ name: profile.name.trim(), email: profile.email.trim(), phone: profile.phone.trim(), photo: profile.photo }, input);
  };

  const { account, cloudEnabled, sync } = store;
  const loadingAccount = !!account && sync.status === 'loading';
  const chooseAccount = step === 0 && cloudEnabled && !account;

  const next = () => {
    setError(null);
    // dati dell'account (Google / Apple danno anche il nome) come punto di partenza del profilo
    if (step === 0 && account) {
      const email = account.email.endsWith('@privaterelay.appleid.com') ? '' : account.email;
      setProfile((p) => ({ ...p, email: p.email || email, name: p.name || account.name || '' }));
    }
    if (step === 1 && !profile.name.trim()) return setError('Inserisci il tuo nome per continuare.');
    setStep((s) => s + 1);
  };

  const signOut = async () => {
    const r = await store.signOut();
    if (r === 'unsynced') await store.signOut(true);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 24, gap: 20, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.step, i <= step && { backgroundColor: colors.primary }]} />
          ))}
        </View>

        {step === 0 && (
          <View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
            <LinearGradient colors={[colors.primary, colors.secondary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
              <Icon name="car-sports" size={44} color={colors.onPrimary} />
            </LinearGradient>
            <View style={{ gap: 8 }}>
              <T v="display">Benvenuto in Carify</T>
              <T v="body" c={colors.ink2}>
                Il libretto digitale dei tuoi veicoli: spese, tagliandi e scadenze in un unico posto, con promemoria prima di ogni scadenza.
              </T>
            </View>
            <View style={{ gap: 14 }}>
              <Feature icon="garage" text="Tutti i tuoi veicoli, con foto e chilometri" />
              <Feature icon="calendar-alert" text="Revisione, bollo, assicurazione: avvisi automatici" />
              <Feature icon="chart-donut" text="Quanto spendi davvero, con report PDF" />
              {cloudEnabled ? (
                <Feature icon="cloud-sync-outline" text="Con un account i dati sono sincronizzati tra iPhone, web e PC" />
              ) : (
                <Feature icon={Platform.OS === 'web' ? 'laptop' : 'cellphone-lock'} text={`I dati restano sul tuo ${Platform.OS === 'web' ? 'computer' : 'telefono'}`} />
              )}
            </View>
            {account && (
              <View style={styles.account}>
                {loadingAccount ? <ActivityIndicator color={colors.tertiary} /> : <Icon name="account-check-outline" size={22} color={colors.tertiary} />}
                <View style={{ flex: 1 }}>
                  <T v="labelLg">{loadingAccount ? 'Recupero dei tuoi dati…' : 'Accesso effettuato'}</T>
                  <T v="bodySm" c={colors.ink2} numberOfLines={1}>
                    {sync.status === 'offline' ? 'Sei offline: i dati verranno uniti quando torni online' : account.email}
                  </T>
                </View>
                <Pressable onPress={signOut} hitSlop={8}>
                  <T v="technical" c={colors.ink2}>
                    ESCI
                  </T>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {step === 1 && (
          <View style={{ gap: 16 }}>
            <View>
              <T v="technical" c={colors.primaryLight}>
                PASSO 1 DI 2
              </T>
              <T v="headlineLg" style={{ marginTop: 4 }}>
                Chi sei?
              </T>
            </View>
            <ProfileForm value={profile} onChange={setProfile} />
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: 16 }}>
            <View>
              <T v="technical" c={colors.primaryLight}>
                PASSO 2 DI 2
              </T>
              <T v="headlineLg" style={{ marginTop: 4 }}>
                Il tuo primo veicolo
              </T>
              <T v="bodySm" c={colors.ink2} style={{ marginTop: 4 }}>
                Potrai aggiungerne altri e modificare tutto in seguito.
              </T>
            </View>
            <VehicleForm value={vehicle} onChange={setVehicle} />
          </View>
        )}

        <FormError message={error} />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {chooseAccount ? (
          <View style={[styles.footerInner, { flexDirection: 'column', alignItems: 'stretch' }]}>
            <Button label="Crea un account" icon="account-plus-outline" size="lg" onPress={() => router.push({ pathname: '/login', params: { mode: 'registrati' } })} />
            <Button label="Ho già un account" icon="login" variant="secondary" onPress={() => router.push({ pathname: '/login', params: { mode: 'accedi' } })} />
            <Pressable onPress={next} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 4 }}>
              <T v="labelLg" c={colors.ink2}>
                Continua senza account
              </T>
            </Pressable>
          </View>
        ) : (
        <View style={styles.footerInner}>
        {step === 0 && <Button label="Inizia" iconRight="arrow-right" size="lg" onPress={next} disabled={loadingAccount} style={{ flex: 1 }} />}
        {step === 1 && (
          <>
            <Button label="Indietro" variant="secondary" onPress={() => setStep(0)} />
            <Button label="Avanti" iconRight="arrow-right" onPress={next} style={{ flex: 1 }} />
          </>
        )}
        {step === 2 && (
          <>
            <Button label="Salta" variant="secondary" onPress={() => finish(false)} />
            <Button label="Fine" icon="check" onPress={() => finish(true)} style={{ flex: 1 }} />
          </>
        )}
        </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function Feature({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={styles.featureIcon}>
        <Icon name={icon} size={20} color={colors.primaryLight} />
      </View>
      <T v="body" style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surface3 },
  logo: { width: 80, height: 80, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center' },
  featureIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  footerInner: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 600, alignSelf: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: '#100F0F' },
});
