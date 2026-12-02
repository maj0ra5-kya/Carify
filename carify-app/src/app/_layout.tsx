import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DesktopShell } from '@/components/desktop/DesktopShell';
import { useDesktop } from '@/lib/layout';
import { AuthProvider } from '@/data/auth';
import { StoreProvider, useStore } from '@/data/store';
import { colors } from '@/theme';

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.primary, text: colors.ink, border: colors.line },
};

function RootStack() {
  const { ready, onboarded } = useStore();
  const desktop = useDesktop();
  // su PC i form si aprono come finestre di dialogo sopra la pagina, non come fogli a tutto schermo
  const modal = desktop ? ({ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } } as const) : ({ presentation: 'modal' } as const);
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <DesktopShell enabled={desktop} sidebar={onboarded}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={onboarded} redirectTo="/benvenuto">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="veicolo/[id]" />
        <Stack.Screen name="intervento/[id]" />
        <Stack.Screen name="report" />
        <Stack.Screen name="nuovo" options={modal} />
        <Stack.Screen name="veicolo-form" options={modal} />
        <Stack.Screen name="profilo-modifica" options={modal} />
      </Stack.Protected>
      <Stack.Protected guard={!onboarded} redirectTo="/">
        <Stack.Screen name="benvenuto" />
      </Stack.Protected>
      {/* accesso / registrazione: raggiungibile sia dal benvenuto sia dal profilo */}
      <Stack.Screen name="login" options={modal} />
    </Stack>
    </DesktopShell>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <AuthProvider>
          <StoreProvider>
            <StatusBar style="light" />
            <RootStack />
          </StoreProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
