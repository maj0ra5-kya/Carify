import { Pressable, Text, View } from 'react-native';
import { useAuth } from '@/data/auth';
import { useDesktop } from '@/lib/layout';
import { colors, radius } from '@/theme';
import { AppleButton } from './AppleButton';
import { Icon, isHovered, T } from './ui';

/**
 * "Continua con Apple" (solo iPhone) e "Continua con Google", seguiti dal separatore
 * "oppure con l'email". Non mostra nulla se nessuno dei due è disponibile.
 */
export function SocialButtons({ onGoogle, onApple, disabled }: { onGoogle: () => void; onApple: () => void; disabled?: boolean }) {
  const { social } = useAuth();
  const desktop = useDesktop();
  if (!social.google && !social.apple) return null;
  const height = desktop ? 40 : 46;
  const r = desktop ? 6 : radius.lg;
  const guard = (fn: () => void) => () => !disabled && fn();
  return (
    <View style={{ gap: 10 }}>
      {social.apple && <AppleButton onPress={guard(onApple)} height={height} radius={r} />}
      {social.google && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continua con Google"
          onPress={guard(onGoogle)}
          style={(s) => [
            { height, borderRadius: r, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
            isHovered(s) && { backgroundColor: '#F2F2F2' },
            (s.pressed || disabled) && { opacity: 0.8 },
          ]}
        >
          <Icon name="google" size={desktop ? 17 : 19} color="#1F1F1F" />
          <Text style={{ color: '#1F1F1F', fontSize: desktop ? 14 : 17, fontWeight: '600' }}>Continua con Google</Text>
        </Pressable>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
        <T v="technical" c={colors.ink2}>
          OPPURE CON L&apos;EMAIL
        </T>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
      </View>
    </View>
  );
}
