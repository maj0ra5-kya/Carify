import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ObligationAlert } from '@/components/Obligations';
import { Badge, Button, Card, Divider, EmptyState, Icon, IconBox, PageTitle, Progress, Screen, SectionTitle, T, tap } from '@/components/ui';
import { useStore, yearlyMaintenance } from '@/data/store';
import type { Deadline } from '@/data/types';
import { confirmComplete } from '@/lib/complete';
import { kindMeta, REMINDER_WINDOW_DAYS, urgency } from '@/lib/deadlines';
import { daysUntil, dmy, euro, num, relativeDays } from '@/lib/format';
import { colors, radius } from '@/theme';

export default function AvvisiScreen() {
  const store = useStore();
  const { upcoming, completed, vehicles, readReminders } = store;
  const [showDone, setShowDone] = useState(false);

  const reminders = upcoming.filter((d) => daysUntil(d.date) <= REMINDER_WINDOW_DAYS);
  const critical = reminders.find((d) => daysUntil(d.date) <= 30) ?? reminders[0];
  const urgentCount = reminders.filter((d) => daysUntil(d.date) <= 30).length;
  const unread = reminders.filter((d) => !readReminders.includes(d.id)).length;

  const todo = store.todo;

  // consiglio: veicolo con budget superato, altrimenti il riepilogo
  const overBudget = vehicles.map((v) => ({ v, spend: yearlyMaintenance(store.expenses, v.id) })).find((x) => x.v.budget > 0 && x.spend > x.v.budget);
  const upcomingCost = upcoming.filter((d) => daysUntil(d.date) <= 90).reduce((s, d) => s + d.amount, 0);

  return (
    <Screen narrow section="AVVISI">
      <View>
        <PageTitle title="Avvisi" onBell={store.markRemindersRead} bellBadge={unread > 0} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: todo.length || urgentCount ? colors.primary : colors.tertiary }} />
          <T v="bodySm" c={colors.ink2}>
            {todo.length} da prenotare o pagare · {reminders.length} appuntamenti
          </T>
        </View>
      </View>

      {(vehicles.length > 0 && (overBudget || upcomingCost > 0)) && (
        <Card style={{ flexDirection: 'row', gap: 12 }}>
          <IconBox name="lightbulb-on-outline" tone="tertiary" />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="technical" c={colors.tertiary}>
              CONSIGLIO CARIFY
            </T>
            <T v="bodySm">
              {overBudget
                ? `Negli ultimi 12 mesi hai speso ${num(overBudget.spend)}€ di manutenzione per la ${overBudget.v.model}, ${num(overBudget.spend - overBudget.v.budget)}€ oltre il budget di ${num(overBudget.v.budget)}€.`
                : `Nei prossimi 3 mesi hai scadenze per circa ${euro(upcomingCost, 0)}. Tienine conto nel budget.`}
            </T>
            <Pressable onPress={() => router.push('/report')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 4 }}>
              <T v="labelLg" c={colors.primaryLight}>
                Vedi report
              </T>
              <Icon name="arrow-right" size={16} color={colors.primaryLight} />
            </Pressable>
          </View>
        </Card>
      )}

      {todo.length > 0 && (
        <>
          <SectionTitle title="Da prenotare o pagare" count={todo.length} icon="alert-decagram-outline" />
          {todo.map((o) => (
            <ObligationAlert key={o.vehicleId + o.kind} o={o} vehicle={store.vehicle(o.vehicleId)} />
          ))}
        </>
      )}

      {critical && (
        <Card style={{ gap: 12, backgroundColor: '#1F1517', borderColor: '#3A2228' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Badge label={daysUntil(critical.date) < 0 ? 'SCADUTA' : 'PROSSIMO APPUNTAMENTO'} tone="primary" dot />
            <T v="technical" c={colors.ink2}>
              {store.vehicle(critical.vehicleId)?.model}
            </T>
          </View>
          <T v="headlineSm">{critical.title}</T>
          {!!critical.provider && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="map-marker-outline" size={16} color={colors.primaryLight} />
              <T v="bodySm" c={colors.ink2}>
                {critical.provider}
              </T>
            </View>
          )}
          <View style={styles.timeline}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="technical" c={colors.ink2}>
                {dmy(critical.date)}
              </T>
              <T v="technical" c={colors.primaryLight}>
                {relativeDays(daysUntil(critical.date))}
              </T>
            </View>
            <Progress value={urgency(critical).progress} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Apri" icon="calendar-blank-outline" size="lg" style={{ flex: 1 }} onPress={() => router.push(`/intervento/${critical.id}`)} />
            <Pressable
              accessibilityLabel="Segna eseguita"
              onPress={() => {
                tap();
                confirmComplete(critical, store.completeDeadline);
              }}
              style={styles.checkSquare}
            >
              <Icon name="check-circle-outline" size={22} color={colors.tertiary} />
            </Pressable>
          </View>
        </Card>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <SectionTitle title="Appuntamenti" count={reminders.length} icon="calendar-clock" />
        {unread > 0 && (
          <Pressable onPress={store.markRemindersRead} style={styles.readAll}>
            <Icon name="check-all" size={16} color={colors.ink2} />
            <T v="technical" c={colors.ink2}>
              SEGNA LETTI
            </T>
          </Pressable>
        )}
      </View>

      {reminders.length === 0 ? (
        <EmptyState
          icon="bell-check-outline"
          title={todo.length ? 'Nessun appuntamento' : 'Tutto in ordine'}
          text={todo.length ? 'Fissa gli appuntamenti per le scadenze qui sopra: riceverai un promemoria.' : `Nessuna scadenza nei prossimi ${REMINDER_WINDOW_DAYS / 30} mesi.`}
          action={vehicles.length ? 'Nuovo appuntamento' : undefined}
          onAction={() => router.push({ pathname: '/nuovo', params: { tab: 'scadenza' } })}
        />
      ) : (
        reminders.map((d) => <ReminderCard key={d.id} d={d} unread={!readReminders.includes(d.id)} />)
      )}

      {completed.length > 0 && (
        <Card onPress={() => setShowDone((s) => !s)} style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBox name="archive-check-outline" tone="success" />
            <View style={{ flex: 1 }}>
              <T v="title">Completate</T>
              <T v="bodySm" c={colors.ink2}>
                {completed.length} {completed.length === 1 ? 'scadenza archiviata' : 'scadenze archiviate'}
              </T>
            </View>
            <Icon name={showDone ? 'chevron-up' : 'chevron-down'} size={22} />
          </View>
          {showDone &&
            completed.slice(0, 30).map((d) => (
              <View key={d.id} style={{ gap: 10 }}>
                <Divider />
                <Pressable onPress={() => router.push(`/intervento/${d.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Icon name="check-circle" size={18} color={colors.success} />
                  <View style={{ flex: 1 }}>
                    <T v="labelLg">{d.title}</T>
                    <T v="bodySm" c={colors.ink2}>
                      {store.vehicle(d.vehicleId)?.model} · {dmy(d.doneAt ?? d.date)}
                    </T>
                  </View>
                  <Icon name="chevron-right" size={18} />
                </Pressable>
              </View>
            ))}
        </Card>
      )}
    </Screen>
  );
}

function ReminderCard({ d, unread }: { d: Deadline; unread: boolean }) {
  const meta = kindMeta[d.kind];
  const u = urgency(d);
  const store = useStore();
  const veh = store.vehicle(d.vehicleId);
  const accent = u.label === 'URGENTE' || u.label === 'SCADUTA';
  return (
    <Card onPress={() => router.push(`/intervento/${d.id}`)} style={[{ gap: 12 }, accent && { borderLeftWidth: 3, borderLeftColor: colors.primary }]}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <IconBox name={meta.icon} tone={accent ? 'primary' : meta.tone === 'neutral' ? 'secondary' : meta.tone} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T v="technical" c={accent ? colors.primaryLight : colors.secondaryLight}>
              {meta.label}
            </T>
            {unread && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />}
          </View>
          <T v="title" numberOfLines={1}>
            {d.title}
          </T>
          <T v="bodySm" c={colors.ink2} numberOfLines={1}>
            {[veh ? `${veh.brand} ${veh.model}` : '', d.provider].filter(Boolean).join(' · ')}
          </T>
        </View>
        {d.amount > 0 && (
          <T v="metricMd" style={{ fontSize: 20 }}>
            {euro(d.amount)}
          </T>
        )}
      </View>
      <View style={styles.reminderFoot}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, flexWrap: 'wrap' }}>
          <Icon name="calendar-blank-outline" size={14} color={colors.primaryLight} />
          <T v="technical" c={colors.ink}>
            {dmy(d.date)}
          </T>
          <Badge label={u.label} tone={u.tone} style={{ marginLeft: 4 }} />
        </View>
        <Pressable
          onPress={() => {
            tap();
            confirmComplete(d, store.completeDeadline);
          }}
          style={styles.doneBtn}
        >
          <Icon name="check" size={14} color={colors.ink} />
          <T v="technical" c={colors.ink}>
            ESEGUITO
          </T>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  timeline: { backgroundColor: colors.surface2, borderRadius: radius.lg, padding: 12, gap: 10 },
  checkSquare: { width: 54, height: 54, borderRadius: radius.lg, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  readAll: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface2, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7, marginTop: 8 },
  reminderFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface2, borderRadius: radius.lg, padding: 10 },
  doneBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surface3, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7 },
});
