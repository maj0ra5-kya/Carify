import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { CalendarSyncButton } from '@/components/CalendarSync';
import { ScadenzeDesktop } from '@/components/desktop/ScadenzeDesktop';
import { ObligationAlert, ObligationRow } from '@/components/Obligations';
import { Badge, Button, Card, Chip, Divider, EmptyState, Icon, PageTitle, Progress, Screen, SectionTitle, T, tap } from '@/components/ui';
import { useStore } from '@/data/store';
import type { Deadline } from '@/data/types';
import { confirmComplete } from '@/lib/complete';
import { kindMeta, urgency } from '@/lib/deadlines';
import { dayShort, daysUntil, euro, hhmm, longDate, monthYear, sameDay, startOfDay } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { colors, glow, radius } from '@/theme';

type Range = 'week' | 'month' | 'quarter' | 'all';
const RANGES: { key: Range; label: string; days: number }[] = [
  { key: 'week', label: 'Prossimi 7 giorni', days: 7 },
  { key: 'month', label: 'Prossimi 30 giorni', days: 30 },
  { key: 'quarter', label: 'Prossimi 3 mesi', days: 92 },
  { key: 'all', label: 'Tutte', days: Infinity },
];

function mondayOf(d: Date) {
  const m = startOfDay(d);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

export default function ScadenzeScreen() {
  return useDesktop() ? <ScadenzeDesktop /> : <ScadenzeMobile />;
}

function ScadenzeMobile() {
  const store = useStore();
  const { upcoming, vehicles } = store;
  const [range, setRange] = useState<Range>('all');
  const [vehicleFilter, setVehicleFilter] = useState<string | 'all'>('all');
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(() => mondayOf(upcoming[0] ? new Date(upcoming[0].date) : new Date()));

  const list = useMemo(() => upcoming.filter((d) => vehicleFilter === 'all' || d.vehicleId === vehicleFilter), [upcoming, vehicleFilter]);
  const next = list[0];
  const todo = store.todo.filter((o) => vehicleFilter === 'all' || o.vehicleId === vehicleFilter);
  const shownVehicles = vehicles.filter((v) => vehicleFilter === 'all' || v.id === vehicleFilter);

  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(weekStart);
        d.setDate(weekStart.getDate() + i);
        return d;
      }),
    [weekStart],
  );

  const agenda = useMemo(() => {
    const max = RANGES.find((r) => r.key === range)!.days;
    const q = search?.trim().toLowerCase();
    return list.filter((d) => {
      if (selectedDay) return sameDay(new Date(d.date), selectedDay);
      if (q) return (d.title + d.provider + (d.notes ?? '')).toLowerCase().includes(q);
      return daysUntil(d.date) <= max;
    });
  }, [list, range, selectedDay, search]);

  const shiftWeek = (n: number) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 7 * n);
    setWeekStart(d);
    setSelectedDay(null);
  };

  if (vehicles.length === 0) {
    return (
      <Screen section="SCADENZE">
        <PageTitle title="SCADENZE" />
        <EmptyState icon="car-off" title="Nessun veicolo" text="Aggiungi un veicolo: Carify calcolerà revisione, tagliando, assicurazione e bollo." action="Aggiungi veicolo" onAction={() => router.push('/veicolo-form')} />
      </Screen>
    );
  }

  const vName = (id: string) => {
    const v = store.vehicle(id);
    return v ? `${v.brand} ${v.model}` : '';
  };

  return (
    <Screen section="SCADENZE" fab="scadenza">
      <PageTitle title="SCADENZE" subtitle={todo.length ? `${todo.length} da prenotare o pagare` : 'Tutto sotto controllo'} onSearch={() => setSearch((s) => (s === null ? '' : null))} onBell={() => router.navigate('/avvisi')} bellBadge={todo.length > 0 || list.some((d) => daysUntil(d.date) <= 7)} />

      {search !== null && (
        <View style={styles.search}>
          <Icon name="magnify" size={18} />
          <TextInput
            autoFocus
            value={search}
            onChangeText={setSearch}
            placeholder="Cerca appuntamenti, officine…"
            placeholderTextColor={colors.ink3}
            keyboardAppearance="dark"
            style={[styles.searchInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
          <Pressable onPress={() => setSearch(null)} hitSlop={8}>
            <Icon name="close" size={18} />
          </Pressable>
        </View>
      )}

      <CalendarSyncButton size="sm" />

      {vehicles.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <Chip label="Tutti i veicoli" active={vehicleFilter === 'all'} onPress={() => setVehicleFilter('all')} />
          {vehicles.map((v) => (
            <Chip key={v.id} label={`${v.brand} ${v.model}`} active={vehicleFilter === v.id} onPress={() => setVehicleFilter(v.id)} />
          ))}
        </ScrollView>
      )}

      {todo.length > 0 && (
        <>
          <SectionTitle title="Da prenotare o pagare" count={todo.length} icon="alert-decagram-outline" />
          {todo.map((o) => (
            <ObligationAlert key={o.vehicleId + o.kind} o={o} vehicle={vehicles.length > 1 ? store.vehicle(o.vehicleId) : undefined} />
          ))}
        </>
      )}

      <SectionTitle title="Situazione scadenze" icon="calendar-sync" />
      {shownVehicles.map((v) => (
        <View key={v.id} style={{ gap: 8 }}>
          {shownVehicles.length > 1 && (
            <T v="technical" c={colors.ink2}>
              {v.brand} {v.model}
            </T>
          )}
          {store.obligations(v.id).map((o) => (
            <ObligationRow key={o.kind} o={o} />
          ))}
        </View>
      ))}

      <SectionTitle
        title="Appuntamenti"
        count={list.length}
        icon="calendar-clock"
        action="Nuovo"
        onAction={() => router.push({ pathname: '/nuovo', params: { tab: 'scadenza', vehicleId: vehicleFilter === 'all' ? undefined : vehicleFilter } })}
      />
      {next ? (
        <NextDeadline d={next} vehicleLabel={vName(next.vehicleId)} />
      ) : (
        <Card>
          <T v="bodySm" c={colors.ink2}>
            {"Nessun appuntamento fissato. Quando prenoti la revisione, il tagliando o il gommista, aggiungilo qui: riceverai un promemoria."}
          </T>
        </Card>
      )}

      {/* Calendario */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="calendar-month-outline" size={22} color={colors.primary} />
          <T v="headlineSm">{monthYear(week[3])}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable onPress={() => shiftWeek(-1)} style={styles.weekBtn} hitSlop={4}>
            <Icon name="chevron-left" size={20} color={colors.ink} />
          </Pressable>
          <Pressable
            onPress={() => {
              setWeekStart(mondayOf(new Date()));
              setSelectedDay(null);
            }}
            style={styles.weekBtn}
          >
            <T v="technical" c={colors.ink}>
              OGGI
            </T>
          </Pressable>
          <Pressable onPress={() => shiftWeek(1)} style={styles.weekBtn} hitSlop={4}>
            <Icon name="chevron-right" size={20} color={colors.ink} />
          </Pressable>
        </View>
      </View>

      <View style={styles.week}>
        {week.map((d) => {
          const has = list.some((x) => sameDay(new Date(x.date), d));
          const active = selectedDay ? sameDay(selectedDay, d) : false;
          const today = sameDay(d, new Date());
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          return (
            <Pressable
              key={d.toISOString()}
              onPress={() => {
                tap();
                setSelectedDay(active ? null : d);
              }}
              style={[styles.day, active && [styles.dayActive, glow(colors.primary)], !active && today && styles.dayToday]}
            >
              <T v="technical" c={active ? colors.onPrimary : weekend ? colors.ink3 : colors.ink2}>
                {dayShort(d)}
              </T>
              <T v="headlineSm" c={active ? colors.onPrimary : weekend ? colors.ink3 : colors.ink}>
                {d.getDate()}
              </T>
              <View style={[styles.dayDot, { backgroundColor: has ? (active ? colors.onPrimary : colors.primary) : 'transparent' }]} />
            </Pressable>
          );
        })}
      </View>

      {selectedDay ? (
        <Pressable onPress={() => setSelectedDay(null)} style={styles.dayPill}>
          <T v="labelLg">{longDate(selectedDay.toISOString())}</T>
          <Icon name="close-circle-outline" size={16} color={colors.tertiary} />
        </Pressable>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {RANGES.map((r) => (
            <Chip key={r.key} label={r.label} active={range === r.key} onPress={() => setRange(r.key)} />
          ))}
        </ScrollView>
      )}

      <View style={{ gap: 8 }}>
        {agenda.length === 0 && (
          <Card>
            <T v="bodySm" c={colors.ink2}>
              {selectedDay ? 'Nessun appuntamento in questo giorno.' : 'Nessun appuntamento nel periodo selezionato.'}
            </T>
          </Card>
        )}
        {agenda.map((d) => (
          <AgendaRow key={d.id} d={d} vehicleLabel={vehicles.length > 1 ? vName(d.vehicleId) : undefined} />
        ))}
      </View>

      {list.length > 0 && (
        <>
          <SectionTitle title="Costi in arrivo" count={list.filter((d) => d.amount > 0 && daysUntil(d.date) <= 92).length} />
          {list
            .filter((d) => d.amount > 0 && daysUntil(d.date) <= 92)
            .map((d) => (
              <CostCard key={d.id} d={d} onComplete={() => confirmComplete(d, store.completeDeadline)} />
            ))}
          {list.filter((d) => d.amount > 0 && daysUntil(d.date) <= 92).length === 0 && (
            <Card>
              <T v="bodySm" c={colors.ink2}>
                Nessun costo stimato nei prossimi 3 mesi.
              </T>
            </Card>
          )}
        </>
      )}
      <View style={{ height: 56 }} />
    </Screen>
  );
}

function NextDeadline({ d, vehicleLabel }: { d: Deadline; vehicleLabel: string }) {
  const { completeDeadline } = useStore();
  const days = daysUntil(d.date);
  return (
    <Card style={{ gap: 12, backgroundColor: '#1F1517', borderColor: '#3A2228' }} onPress={() => router.push(`/intervento/${d.id}`)}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary }} />
          <T v="technical" c={colors.primaryLight}>
            PROSSIMO APPUNTAMENTO
          </T>
        </View>
        <Badge label={days < 0 ? 'SCADUTA' : days === 0 ? 'OGGI' : `TRA ${days} GIORNI`} tone={days <= 30 ? 'primary' : 'neutral'} />
      </View>
      <T v="headlineMd">{d.title}</T>
      {!!vehicleLabel && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="car-side" size={15} color={colors.tertiary} />
          <T v="bodySm" c={colors.ink2}>
            {vehicleLabel}
          </T>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T v="technical" c={colors.ink2}>
            DATA
          </T>
          <T v="headlineSm" style={{ marginTop: 4 }}>
            {longDate(d.date)}
          </T>
        </View>
        <Button label="Fatto" icon="check-circle-outline" variant="tertiary" size="sm" onPress={() => confirmComplete(d, completeDeadline)} />
      </View>
    </Card>
  );
}

function AgendaRow({ d, vehicleLabel }: { d: Deadline; vehicleLabel?: string }) {
  const meta = kindMeta[d.kind];
  const date = new Date(d.date);
  return (
    <Card onPress={() => router.push(`/intervento/${d.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
      <View style={styles.time}>
        <T v="technical" c={colors.ink2}>
          {dayShort(date)} {date.getDate()}
        </T>
        <T v="title" style={{ fontVariant: ['tabular-nums'] }}>
          {hhmm(d.date)}
        </T>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title" numberOfLines={1}>
          {d.title}
        </T>
        <T v="bodySm" c={colors.ink2} numberOfLines={1}>
          {[longDate(d.date), vehicleLabel, d.provider].filter(Boolean).join(' · ')}
        </T>
      </View>
      <Badge label={meta.badge} tone={meta.tone} solid={d.kind === 'ministeriale' || d.kind === 'gomme'} />
    </Card>
  );
}

function CostCard({ d, onComplete }: { d: Deadline; onComplete: () => void }) {
  const u = urgency(d);
  return (
    <Card onPress={() => router.push(`/intervento/${d.id}`)} style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T v="title" numberOfLines={1} style={{ flexShrink: 1 }}>
              {d.title}
            </T>
            <Badge label={u.label} tone={u.tone} />
          </View>
          <T v="bodySm" c={colors.ink2} numberOfLines={1}>
            {[d.provider, longDate(d.date)].filter(Boolean).join(' · ')}
          </T>
        </View>
        <T v="metricMd" style={{ fontSize: 22 }}>
          {euro(d.amount)}
        </T>
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="technical" c={colors.ink2}>
            {daysUntil(d.date) >= 0 ? `${daysUntil(d.date)} giorni rimasti` : 'Scaduta'}
          </T>
        </View>
        <Progress value={u.progress} color={u.color} />
      </View>
      <Divider />
      <Pressable
        onPress={() => {
          tap();
          onComplete();
        }}
        style={styles.markDone}
      >
        <Icon name="check-circle-outline" size={16} color={colors.tertiary} />
        <T v="labelLg" c={colors.tertiary}>
          Segna eseguita
        </T>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 14, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary },
  searchInput: { flex: 1, color: colors.ink, fontSize: 15 },
  weekBtn: { height: 34, minWidth: 34, paddingHorizontal: 8, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  dayPill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
  week: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, padding: 6 },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: radius.lg },
  dayActive: { backgroundColor: colors.primary },
  dayToday: { backgroundColor: colors.surface3 },
  dayDot: { width: 5, height: 5, borderRadius: 3 },
  time: { width: 58, height: 54, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', gap: 2 },
  markDone: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface2, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
});
