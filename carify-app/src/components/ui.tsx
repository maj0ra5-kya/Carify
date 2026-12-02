import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ComponentProps, ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '@/data/store';
import { usePhotoUri } from '@/lib/photos';
import { useDesktop } from '@/lib/layout';
import { colors, glow, radius, Tone, toneColors, type, typeDesktop } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 20, color = colors.ink2, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} style={style} />;
}

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

type Variant = keyof typeof type;
export function T({ v = 'body', c = colors.ink, style, ...rest }: TextProps & { v?: Variant; c?: string }) {
  const desktop = useDesktop();
  return <Text {...rest} style={[desktop ? typeDesktop[v] : type[v], { color: c }, style]} />;
}

/** Stato "mouse sopra" di Pressable (react-native-web). */
export const isHovered = (s: object) => !!(s as { hovered?: boolean }).hovered;

/** Cursore a manina per gli elementi cliccabili che non sono pulsanti (schede, righe). */
export const pointer = (Platform.OS === 'web' ? { cursor: 'pointer' } : {}) as ViewStyle;

export function Card({ children, style, onPress, elevated }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; elevated?: boolean }) {
  const desktop = useDesktop();
  const base = [styles.card, elevated && styles.cardElevated, desktop && styles.cardDesktop, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={(s) =>
        desktop
          ? [base, pointer, isHovered(s) && styles.cardHover, s.pressed && { opacity: 0.9 }]
          : [base, s.pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]
      }
    >
      {children}
    </Pressable>
  );
}

export function Badge({ label, tone = 'neutral', dot, solid, style }: { label: string; tone?: Tone; dot?: boolean; solid?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: solid ? t.fg : t.bg }, style]}>
      {dot && <View style={[styles.dot, { backgroundColor: solid ? colors.onPrimary : t.fg }]} />}
      <Text style={[type.technical, { color: solid ? colors.onPrimary : t.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Dot({ color = colors.primary, size = 6 }: { color?: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'tertiary';
export function Button({
  label,
  onPress,
  icon,
  iconRight,
  variant = 'primary',
  size = 'md',
  style,
  disabled,
}: {
  label: string;
  onPress?: () => void;
  icon?: IconName;
  iconRight?: IconName;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const fg =
    variant === 'primary' ? colors.onPrimary : variant === 'tertiary' ? colors.tertiary : variant === 'ghost' ? colors.ink2 : colors.ink;
  const bg =
    variant === 'primary' ? colors.primary : variant === 'tertiary' ? colors.tertiarySoft : variant === 'ghost' ? 'transparent' : colors.surface2;
  const desktop = useDesktop();
  if (desktop) {
    const hoverBg = variant === 'primary' ? '#FF5C83' : variant === 'tertiary' ? '#134040' : colors.surface3;
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => onPress?.()}
        style={(s) => [
          styles.button,
          styles.buttonDesktop,
          { backgroundColor: bg, height: size === 'lg' ? 40 : size === 'sm' ? 30 : 34, opacity: disabled ? 0.4 : 1 },
          variant === 'secondary' && styles.buttonSecondary,
          !disabled && isHovered(s) && { backgroundColor: hoverBg },
          s.pressed && { opacity: 0.8 },
          style,
        ]}
      >
        {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} color={fg} />}
        <Text style={{ fontSize: size === 'sm' ? 12.5 : 13.5, fontWeight: '600', color: fg }} numberOfLines={1}>
          {label}
        </Text>
        {iconRight && <Icon name={iconRight} size={16} color={fg} />}
      </Pressable>
    );
  }
  const h = size === 'lg' ? 54 : size === 'sm' ? 36 : 46;
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, height: h, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'primary' && glow(colors.primary),
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} />}
      <Text
        style={[
          size === 'lg' ? { fontSize: 15, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' } : size === 'sm' ? type.labelLg : { fontSize: 15, fontWeight: '700' },
          { color: fg },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {iconRight && <Icon name={iconRight} size={18} color={fg} />}
    </Pressable>
  );
}

export function IconButton({ name, onPress, badge, style, label }: { name: IconName; onPress?: () => void; badge?: boolean; style?: StyleProp<ViewStyle>; label?: string }) {
  const desktop = useDesktop();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress?.();
      }}
      hitSlop={6}
      style={(s) => [styles.iconButton, desktop && styles.iconButtonDesktop, desktop && isHovered(s) && { backgroundColor: colors.surface2 }, s.pressed && { opacity: 0.7 }, style]}
    >
      <Icon name={name} size={desktop ? 18 : 20} color={colors.ink} />
      {badge && <View style={styles.iconBadge} />}
    </Pressable>
  );
}

export function Progress({ value, color = colors.primary, height = 6, style }: { value: number; color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: colors.surface3, overflow: 'hidden' }, style]}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function IconBox({ name, tone = 'neutral', size = 40 }: { name: IconName; tone?: Tone; size?: number }) {
  const t = toneColors[tone];
  return (
    <View style={[styles.iconBox, { width: size, height: size, backgroundColor: tone === 'neutral' ? colors.surface2 : t.bg }]}>
      <Icon name={name} size={size * 0.5} color={tone === 'neutral' ? colors.primaryLight : t.fg} />
    </View>
  );
}

export function SectionTitle({ title, count, icon, action, onAction, upper: upperProp }: { title: string; count?: number; icon?: IconName; action?: string; onAction?: () => void; upper?: boolean }) {
  const desktop = useDesktop();
  const upper = upperProp && !desktop;
  return (
    <View style={styles.sectionTitle}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {icon && <Icon name={icon} size={20} color={colors.primary} />}
        <T v={upper ? 'headlineSm' : 'title'} style={upper && { textTransform: 'uppercase', letterSpacing: 0.3 }} numberOfLines={1}>
          {title}
        </T>
        {count !== undefined && (
          <View style={styles.count}>
            <T v="technical" c={colors.ink}>
              {count}
            </T>
          </View>
        )}
      </View>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <T v="labelLg" c={colors.primaryLight}>
            {action}
          </T>
          <Icon name="chevron-right" size={16} color={colors.primaryLight} />
        </Pressable>
      )}
    </View>
  );
}

export function Overline({ children, color = colors.ink2, right, rightColor = colors.tertiary, onRightPress }: { children: string; color?: string; right?: string; rightColor?: string; onRightPress?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
      <T v="technical" c={color}>
        {children}
      </T>
      {right && (
        <Pressable disabled={!onRightPress} onPress={onRightPress} hitSlop={10}>
          <T v="technical" c={rightColor}>
            {right}
          </T>
        </Pressable>
      )}
    </View>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={(v) => {
        tap();
        onChange(v);
      }}
      trackColor={{ false: colors.surface3, true: colors.primary }}
      thumbColor={Platform.OS === 'android' ? (value ? colors.inverse : colors.ink2) : undefined}
      ios_backgroundColor={colors.surface3}
    />
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line }, style]} />;
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  const desktop = useDesktop();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={(s) => [styles.chip, desktop && styles.chipDesktop, !active && desktop && isHovered(s) && styles.chipHover, active && styles.chipActive]}
    >
      {icon && <Icon name={icon} size={16} color={active ? colors.onPrimary : colors.ink2} />}
      <Text style={[type.labelLg, { color: active ? colors.onPrimary : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/** Foto profilo dell'utente, oppure le sue iniziali */
export function Avatar({ size = 38, photo, name }: { size?: number; photo?: string; name?: string }) {
  const { profile } = useStore();
  const uri = usePhotoUri(photo ?? profile.photo);
  const n = name ?? profile.name;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.inverse, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Text style={{ color: colors.primaryLight, fontWeight: '800', fontSize: size * 0.38 }}>{initials(n)}</Text>
      {uri && <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />}
    </View>
  );
}

/** Intestazione con logo CARIFY + sezione + avatar */
export function AppHeader({ section }: { section: string }) {
  return (
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <LinearGradient colors={[colors.primary, colors.secondary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.logo}>
          <Icon name="car-sports" size={20} color={colors.onPrimary} />
        </LinearGradient>
        <View>
          <Text style={{ color: colors.ink, fontSize: 20, fontWeight: '800', letterSpacing: 1.5 }}>CARIFY</Text>
          <T v="technical" c={colors.primary}>
            {section}
          </T>
        </View>
      </View>
      <Pressable onPress={() => router.navigate('/profilo')} style={styles.avatarRing}>
        <Avatar size={38} />
      </Pressable>
    </View>
  );
}

/** Pulsante flottante "+" che apre il form Registra intervento / scadenza / auto */
function Fab({ tab }: { tab?: string }) {
  return (
    <Pressable
      accessibilityLabel="Aggiungi"
      onPress={() => {
        tap();
        router.push(tab ? { pathname: '/nuovo', params: { tab } } : '/nuovo');
      }}
      style={({ pressed }) => [styles.fab, glow(colors.primary, 0.5), pressed && { transform: [{ scale: 0.94 }] }]}
    >
      <Icon name="plus" size={28} color={colors.onPrimary} />
    </Pressable>
  );
}

/** Larghezza massima dei contenuti su schermi larghi (PC). */
export const CONTENT_MAX = 860;

/** Larghezza massima delle pagine nell'app per PC. */
export const PAGE_MAX = 1280;

export function Screen({
  children,
  section,
  scroll = true,
  footer,
  fab,
  narrow,
}: {
  children: ReactNode;
  section: string;
  scroll?: boolean;
  footer?: ReactNode;
  fab?: boolean | string;
  /** Su PC: colonna unica più stretta (pagine di impostazioni ed elenchi) */
  narrow?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  if (desktop) {
    // PC: niente intestazione da telefono né pulsante flottante (stanno nella barra laterale)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {scroll ? (
          <ScrollView contentContainerStyle={[styles.desktopPage, narrow && { maxWidth: 880 }]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          children
        )}
        {footer}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top, backgroundColor: colors.bg }}>
        <AppHeader section={section} />
      </View>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center' }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
      {footer}
      {fab && <Fab tab={typeof fab === 'string' ? fab : undefined} />}
    </View>
  );
}

export function PageTitle({
  title,
  subtitle,
  onSearch,
  onBell,
  bellBadge,
  back,
  actions,
}: {
  title: string;
  subtitle?: string;
  onSearch?: () => void;
  onBell?: () => void;
  bellBadge?: boolean;
  back?: boolean;
  /** Pulsanti mostrati a destra del titolo nell'app per PC */
  actions?: ReactNode;
}) {
  const desktop = useDesktop();
  if (desktop) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 }}>
        {back && <IconButton name="arrow-left" label="Indietro" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} />}
        <View style={{ flex: 1 }}>
          <T v="headlineLg" numberOfLines={1}>
            {sentence(title)}
          </T>
          {subtitle && (
            <T v="bodySm" c={colors.ink2} style={{ marginTop: 2 }}>
              {subtitle}
            </T>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          {actions}
          {onSearch && <Button label="Cerca" icon="magnify" variant="secondary" onPress={onSearch} />}
          {onBell && <IconButton name="bell-outline" label="Avvisi" onPress={onBell} badge={bellBadge} />}
        </View>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {back && <IconButton name="chevron-left" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} />}
        <View style={{ flexShrink: 1 }}>
          <T v="headlineMd" numberOfLines={1}>
            {title}
          </T>
          {subtitle && (
            <T v="technical" c={colors.ink2} style={{ marginTop: 2 }}>
              {subtitle}
            </T>
          )}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {onSearch && <IconButton name="magnify" onPress={onSearch} />}
        {onBell && <IconButton name="bell-outline" onPress={onBell} badge={bellBadge} />}
      </View>
    </View>
  );
}

/** "SCADENZE" → "Scadenze" (i titoli tutti maiuscoli sono tipici del telefono) */
export function sentence(s: string) {
  return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}

/** Due colonne affiancate su PC, una sotto l'altra su telefono. */
export function Columns({ left, right, ratio = [3, 2] }: { left: ReactNode; right: ReactNode; ratio?: [number, number] }) {
  const desktop = useDesktop();
  if (!desktop) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
      <View style={{ flex: ratio[0], gap: 16, minWidth: 0 }}>{left}</View>
      <View style={{ flex: ratio[1], gap: 16, minWidth: 0 }}>{right}</View>
    </View>
  );
}

export function vehicleIcon(category: string): IconName {
  const c = category.toLowerCase();
  if (/scooter|moto|vespa/.test(c)) return 'motorbike';
  if (/suv|fuoristrada/.test(c)) return 'car-estate';
  if (/furgon|van/.test(c)) return 'van-utility';
  return 'car-side';
}

export function Thumb({ photo, size = 72, icon = 'car-side' }: { photo?: string; size?: number; icon?: IconName }) {
  const uri = usePhotoUri(photo);
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.45} color={colors.ink3} />
      {uri && <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />}
    </View>
  );
}

/** Foto grande del veicolo o un segnaposto con icona, con sfumatura verso il basso */
export function VehiclePhoto({ photo, category, height, children }: { photo?: string; category: string; height: number; children?: ReactNode }) {
  const uri = usePhotoUri(photo);
  return (
    <View style={{ height, backgroundColor: colors.surface2, justifyContent: 'space-between' }}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
      ) : (
        <LinearGradient colors={['#2a1a1e', colors.surface2]} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Icon name={vehicleIcon(category)} size={height * 0.42} color="#3d2a2f" />
        </LinearGradient>
      )}
      <LinearGradient colors={['rgba(6,6,6,0.15)', 'rgba(27,25,25,0.15)', colors.surface]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

export function EmptyState({ icon, title, text, action, onAction }: { icon: IconName; title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
      <IconBox name={icon} tone="primary" size={52} />
      <T v="title" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T v="bodySm" c={colors.ink2} style={{ textAlign: 'center', maxWidth: 280 }}>
        {text}
      </T>
      {action && <Button label={action} icon="plus" size="sm" onPress={onAction} style={{ marginTop: 6 }} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.xl,
    padding: 16,
  },
  cardDesktop: { borderRadius: 10 },
  cardHover: { borderColor: '#3d3738', backgroundColor: '#211e1e' },
  buttonDesktop: { borderRadius: 6, paddingHorizontal: 14, gap: 7 },
  iconButtonDesktop: { width: 32, height: 32, borderRadius: 6, backgroundColor: 'transparent' },
  chipDesktop: { height: 30, borderRadius: 6, paddingHorizontal: 12 },
  chipHover: { backgroundColor: colors.surface2, borderColor: '#3d3738' },
  desktopPage: { paddingHorizontal: 32, paddingTop: 24, paddingBottom: 48, gap: 16, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' },
  cardElevated: {
    backgroundColor: colors.surface2,
    shadowColor: '#000',
    shadowOpacity: 0.7,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
  },
  buttonSecondary: { borderWidth: 1, borderColor: colors.line },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.surface2,
  },
  iconBox: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  count: { backgroundColor: colors.surface3, borderRadius: 10, minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  header: {
    width: '100%',
    maxWidth: CONTENT_MAX,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  avatarRing: { padding: 2, borderRadius: 24, borderWidth: 1.5, borderColor: colors.primary },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface2 },
});
