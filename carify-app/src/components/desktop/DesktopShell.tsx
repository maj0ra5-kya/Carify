import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar, Icon, IconName, T, Thumb, vehicleIcon } from '@/components/ui';
import { useStore } from '@/data/store';
import { daysUntil, num } from '@/lib/format';
import { inElectron } from '@/lib/layout';
import { colors, radius } from '@/theme';

export const TITLEBAR_H = 40;
export const SIDEBAR_W = 252;

/** Stili globali per l'interfaccia da PC: barre di scorrimento, selezione testo, area trascinabile. */
const GLOBAL_CSS = `
html, body { background: ${colors.bg}; }
body { user-select: none; -webkit-user-select: none; cursor: default; }
input, textarea, [contenteditable] { user-select: text; -webkit-user-select: text; }
::selection { background: ${colors.primarySoft}; color: ${colors.ink}; }
* { scrollbar-width: thin; scrollbar-color: #3a3536 transparent; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: #332f30; border-radius: 10px; border: 3px solid transparent; background-clip: content-box; }
::-webkit-scrollbar-thumb:hover { background: #4a4446; background-clip: content-box; border: 2px solid transparent; }
#carify-titlebar { -webkit-app-region: drag; app-region: drag; }
#carify-titlebar [role="button"], #carify-titlebar input { -webkit-app-region: no-drag; app-region: no-drag; }
[role="button"]:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid ${colors.primaryLight}; outline-offset: 2px; }
[role="button"] { cursor: pointer; }
`;

function useGlobalDesktopStyles(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const el = document.createElement('style');
    el.id = 'carify-desktop-css';
    el.textContent = GLOBAL_CSS;
    document.head.appendChild(el);
    return () => el.remove();
  }, [enabled]);
}

/** Scorciatoie da tastiera tipiche delle app per PC. */
function useShortcuts(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const go: Record<string, () => void> = {
        n: () => router.push('/nuovo'),
        '1': () => router.navigate('/'),
        '2': () => router.navigate('/scadenze'),
        '3': () => router.navigate('/avvisi'),
        '4': () => router.navigate('/report'),
        ',': () => router.navigate('/profilo'),
      };
      const fn = go[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/**
 * Cornice dell'app per PC: barra del titolo + barra laterale + contenuto.
 * La struttura resta la stessa quando si passa da finestra larga a stretta, così la navigazione non si azzera.
 */
export function DesktopShell({ enabled, sidebar = true, children }: { enabled: boolean; sidebar?: boolean; children: ReactNode }) {
  useGlobalDesktopStyles(enabled);
  useShortcuts(enabled && sidebar);
  return (
    <View style={[{ flex: 1 }, enabled && styles.window]}>
      {enabled && <TitleBar minimal={!sidebar} />}
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {enabled && sidebar && <Sidebar />}
        <View style={enabled && sidebar ? styles.content : { flex: 1 }}>{children}</View>
      </View>
    </View>
  );
}

function Logo({ size = 22 }: { size?: number }) {
  return (
    <LinearGradient colors={[colors.primary, colors.secondary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 4, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="car-sports" size={size * 0.62} color={colors.onPrimary} />
    </LinearGradient>
  );
}

function TitleBar({ minimal }: { minimal?: boolean }) {
  const pathname = usePathname();
  const store = useStore();
  const crumb = minimal ? '' : pageName(pathname, store);
  return (
    <View nativeID="carify-titlebar" style={styles.titlebar}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: SIDEBAR_W - 14 }}>
        <Logo size={20} />
        <Text style={styles.appName}>Carify</Text>
      </View>
      {!!crumb && (
        <Text style={styles.crumb} numberOfLines={1}>
          {crumb}
        </Text>
      )}
      {/* spazio per i pulsanti di Windows disegnati da Electron */}
      {inElectron && <View style={{ width: 140 }} />}
    </View>
  );
}

function pageName(pathname: string, store: ReturnType<typeof useStore>) {
  if (pathname === '/' || pathname === '/index') return 'Garage';
  if (pathname.startsWith('/scadenze')) return 'Scadenze';
  if (pathname.startsWith('/avvisi')) return 'Avvisi';
  if (pathname.startsWith('/profilo')) return 'Impostazioni';
  if (pathname.startsWith('/report')) return 'Report spese';
  if (pathname.startsWith('/veicolo/')) {
    const v = store.vehicle(pathname.split('/')[2]);
    return v ? `Garage  ›  ${v.brand} ${v.model}` : 'Garage';
  }
  if (pathname.startsWith('/intervento/')) {
    const d = store.deadlines.find((x) => x.id === pathname.split('/')[2]);
    return d ? `Scadenze  ›  ${d.title}` : 'Scadenze';
  }
  return '';
}

function Sidebar() {
  const pathname = usePathname();
  const store = useStore();
  const { vehicles, upcoming, readReminders, todo, profile } = store;
  const unread = todo.length + upcoming.filter((d) => daysUntil(d.date) <= 7 && !readReminders.includes(d.id)).length;
  const isActive = (p: string) => (p === '/' ? pathname === '/' : pathname.startsWith(p));

  return (
    <View style={styles.sidebar}>
      <View style={{ padding: 12, paddingBottom: 8 }}>
        <Pressable
          onPress={() => router.push('/nuovo')}
          style={(s) => [styles.newBtn, hovered(s) && { backgroundColor: '#ff5a80' }, s.pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Icon name="plus" size={18} color={colors.onPrimary} />
          <Text style={styles.newBtnText}>Nuova registrazione</Text>
          <Text style={styles.kbd}>Ctrl+N</Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 12 }}>
        <NavItem icon="view-dashboard-outline" label="Garage" active={isActive('/') || pathname.startsWith('/veicolo')} onPress={() => router.navigate('/')} />
        <NavItem icon="calendar-month-outline" label="Scadenze" active={isActive('/scadenze') || pathname.startsWith('/intervento')} onPress={() => router.navigate('/scadenze')} count={todo.length || undefined} />
        <NavItem icon="bell-outline" label="Avvisi" active={isActive('/avvisi')} onPress={() => router.navigate('/avvisi')} badge={unread || undefined} />
        <NavItem icon="file-chart-outline" label="Report spese" active={isActive('/report')} onPress={() => router.navigate('/report')} />

        <View style={styles.groupHead}>
          <Text style={styles.groupLabel}>Veicoli</Text>
          <Pressable onPress={() => router.push('/veicolo-form')} accessibilityRole="button" accessibilityLabel="Aggiungi veicolo" style={(s) => [styles.groupAdd, hovered(s) && { backgroundColor: colors.surface2 }]}>
            <Icon name="plus" size={16} color={colors.ink2} />
          </Pressable>
        </View>
        {vehicles.map((v) => {
          const active = pathname === `/veicolo/${v.id}`;
          return (
            <Pressable
              key={v.id}
              accessibilityRole="button"
              onPress={() => router.navigate(`/veicolo/${v.id}`)}
              style={(s) => [styles.vehicleItem, hovered(s) && styles.itemHover, active && styles.itemActive]}
            >
              {active && <View style={styles.activeBar} />}
              <Thumb photo={v.photo} size={32} icon={vehicleIcon(v.category)} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemText, active && { color: colors.ink }]} numberOfLines={1}>
                  {v.brand} {v.model}
                </Text>
                <Text style={styles.itemSub} numberOfLines={1}>
                  {[v.plate, `${num(v.km)} km`].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {v.primary && <Icon name="star" size={13} color={colors.primaryLight} />}
            </Pressable>
          );
        })}
        {vehicles.length === 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/veicolo-form')} style={(s) => [styles.vehicleItem, hovered(s) && styles.itemHover]}>
            <Icon name="car-off" size={18} color={colors.ink3} />
            <Text style={styles.itemSub}>Aggiungi il primo veicolo</Text>
          </Pressable>
        )}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.navigate('/profilo')}
        style={(s) => [styles.profile, hovered(s) && styles.itemHover, isActive('/profilo') && styles.itemActive]}
      >
        <Avatar size={32} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.itemText, { color: colors.ink }]} numberOfLines={1}>
            {profile.name || 'Il tuo profilo'}
          </Text>
          <Text style={styles.itemSub}>Profilo e impostazioni</Text>
        </View>
        <Icon name="cog-outline" size={18} color={colors.ink2} />
      </Pressable>
    </View>
  );
}

export const hovered = (s: object) => !!(s as { hovered?: boolean }).hovered;

function NavItem({ icon, label, active, onPress, badge, count }: { icon: IconName; label: string; active?: boolean; onPress: () => void; badge?: number; count?: number }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={(s) => [styles.navItem, hovered(s) && styles.itemHover, active && styles.itemActive]}>
      {active && <View style={styles.activeBar} />}
      <Icon name={icon} size={19} color={active ? colors.primaryLight : colors.ink2} />
      <Text style={[styles.navText, active && { color: colors.ink, fontWeight: '600' }]}>{label}</Text>
      {!!badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
      {!!count && !badge && <T v="bodySm" c={colors.secondaryLight}>{count}</T>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, backgroundColor: '#0B0A0A' },
  titlebar: { height: TITLEBAR_H, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, backgroundColor: '#0B0A0A' },
  appName: { color: colors.ink, fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
  crumb: { flex: 1, color: colors.ink2, fontSize: 12.5 },
  content: {
    flex: 1,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 10,
    borderLeftWidth: 1,
    borderTopWidth: 1,
    borderColor: '#1f1c1c',
    overflow: 'hidden',
  },
  sidebar: { width: SIDEBAR_W, backgroundColor: '#0B0A0A' },
  newBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.primary },
  newBtnText: { flex: 1, color: colors.onPrimary, fontSize: 13.5, fontWeight: '700' },
  kbd: { color: 'rgba(40,10,15,0.6)', fontSize: 11, fontWeight: '600' },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 38, paddingHorizontal: 12, borderRadius: radius.md, marginBottom: 2 },
  navText: { flex: 1, color: colors.ink2, fontSize: 13.5 },
  itemHover: { backgroundColor: '#161414' },
  itemActive: { backgroundColor: '#1c1919' },
  activeBar: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: colors.primary },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onPrimary, fontSize: 11, fontWeight: '800' },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 12, paddingRight: 4, marginTop: 18, marginBottom: 4 },
  groupLabel: { color: colors.ink3, fontSize: 11.5, fontWeight: '600', letterSpacing: 0.3 },
  groupAdd: { width: 26, height: 26, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  vehicleItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md, marginBottom: 2 },
  itemText: { color: colors.ink2, fontSize: 13, fontWeight: '500' },
  itemSub: { color: colors.ink3, fontSize: 11.5, marginTop: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 8, padding: 8, borderRadius: radius.md, borderTopWidth: 0 },
});
