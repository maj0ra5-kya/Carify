import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { ColorValue, StyleSheet } from 'react-native';
import { Icon, IconName, tap } from '@/components/ui';
import { useStore } from '@/data/store';
import { daysUntil } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { setIconBadge } from '@/lib/push';
import { colors } from '@/theme';

function tabIcon(name: IconName) {
  const TabIcon = ({ color }: { color: ColorValue | null }) => <Icon name={name} size={24} color={typeof color === 'string' ? color : colors.ink2} />;
  return TabIcon;
}

export default function TabLayout() {
  const { upcoming, readReminders, todo } = useStore();
  // finestra larga (app per PC): la navigazione è nella barra laterale della cornice desktop
  const desktop = useDesktop();
  // scadenze da prenotare/pagare + appuntamenti della prossima settimana non ancora letti
  const unread = todo.length + upcoming.filter((d) => daysUntil(d.date) <= 7 && !readReminders.includes(d.id)).length;
  // numero sull'icona dell'app: scadenze da prenotare o pagare e appuntamenti di oggi o già passati
  const urgent = todo.length + upcoming.filter((d) => daysUntil(d.date) <= 0).length;
  useEffect(() => setIconBadge(urgent), [urgent]);

  return (
    <Tabs
      tabBar={desktop ? () => null : undefined}
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.ink2,
        tabBarStyle: styles.bar,
        tabBarLabelStyle: styles.label,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Garage', tabBarLabel: 'GARAGE', tabBarIcon: tabIcon('car-side') }} />
      <Tabs.Screen name="scadenze" options={{ title: 'Scadenze', tabBarLabel: 'SCADENZE', tabBarIcon: tabIcon('calendar-month-outline') }} />
      <Tabs.Screen
        name="avvisi"
        options={{
          title: 'Avvisi',
          tabBarLabel: 'AVVISI',
          tabBarIcon: tabIcon('bell-outline'),
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.onPrimary, fontSize: 10, fontWeight: '800' },
        }}
      />
      <Tabs.Screen name="profilo" options={{ title: 'Profilo', tabBarLabel: 'PROFILO', tabBarIcon: tabIcon('account-cog-outline') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#100F0F',
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
});
