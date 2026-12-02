import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ObligationAlert, ObligationLine } from '@/components/Obligations';
import { CalendarSyncButton } from '@/components/CalendarSync';
import { Button, Chip, Columns, EmptyState, Icon, IconButton, isHovered, PageTitle, pointer, Screen, T } from '@/components/ui';
import { useStore } from '@/data/store';
import { kindMeta } from '@/lib/deadlines';
import { daysUntil, euro, longDate, monthYear, sameDay, startOfDay } from '@/lib/format';
import { colors, radius, toneColors } from '@/theme';
import { DeadlineRow, EmptyRow, Panel } from './widgets';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

type Range = 'month' | 'quarter' | 'all';
const RANGES: { key: Range; label: string; days: number }[] = [
  { key: 'month', label: '30 giorni', days: 30 },
  { key: 'quarter', label: '3 mesi', days: 92 },
  { key: 'all', label: 'Tutti', days: Infinity },
];

function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

/** Scadenze nell'app per PC: calendario mensile + agenda a sinistra, stato e costi a destra. */
export function ScadenzeDesktop() {
  const store = useStore();
  const { upcoming, vehicles } = store;
  const [vehicleFilter, setVehicleFilter] = useState<string | 'all'>('all');
  const [month, setMonth] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState<Date | null>(null);
  const [range, setRange] = useState<Range>('all');
  const [search, setSearch] = useState('');

  const list = useMemo(() => upcoming.filter((d) => vehicleFilter === 'all' || d.vehicleId === vehicleFilter), [upcoming, vehicleFilter]);
  const todo = store.todo.filter((o) => vehicleFilter === 'all' || o.vehicleId === vehicleFilter);
  const shownVehicles = vehicles.filter((v) => vehicleFilter === 'all' || v.id === vehicleFilter);
  const multi = vehicles.length > 1;
  const days = useMemo(() => monthGrid(month), [month]);

  const agenda = useMemo(() => {
    const q = search.trim().toLowerCase();
    const max = RANGES.find((r) => r.key === range)!.days;
    return list.filter((d) => {
      if (q) return (d.title + d.provider + (d.notes ?? '')).toLowerCase().includes(q);
      if (selected) return sameDay(new Date(d.date), selected);
      return daysUntil(d.date) <= max;
    });
  }, [list, search, selected, range]);

  const costs = list.filter((d) => d.amount > 0 && daysUntil(d.date) <= 92);
  const costTotal = costs.reduce((s, d) => s + d.amount, 0);

  const shiftMonth = (n: number) => {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
    setSelected(null);
  };
  const newAppointment = (date?: Date) =>
    router.push({ pathname: '/nuovo', params: { tab: 'scadenza', vehicleId: vehicleFilter === 'all' ? undefined : vehicleFilter, date: date?.toISOString() } });

  if (vehicles.length === 0) {
    return (
      <Screen section="SCADENZE">
        <PageTitle title="Scadenze" />
        <EmptyState icon="car-off" title="Nessun veicolo" text="Aggiungi un veicolo: Carify calcolerà revisione, tagliando, assicurazione e bollo." action="Aggiungi veicolo" onAction={() => router.push('/veicolo-form')} />
      </Screen>
    );
  }

  const today = new Date();

  return (
    <Screen section="SCADENZE">
      <PageTitle
        title="Scadenze"
        subtitle={todo.length ? `${todo.length} da prenotare o pagare · ${list.length} appuntamenti` : `Tutto sotto controllo · ${list.length} appuntamenti`}
        actions={
          <>
            <View style={styles.search}>
              <Icon name="magnify" size={16} />
              <TextInput value={search} onChangeText={setSearch} placeholder="Cerca appuntamenti, officine…" placeholderTextColor={colors.ink3} style={styles.searchInput} />
              {!!search && (
                <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Cancella ricerca">
                  <Icon name="close" size={16} />
                </Pressable>
              )}
            </View>
            <CalendarSyncButton compact />
            <Button label="Nuovo appuntamento" icon="calendar-plus" onPress={() => newAppointment()} />
          </>
        }
      />

      {multi && (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="Tutti i veicoli" icon="garage-variant" active={vehicleFilter === 'all'} onPress={() => setVehicleFilter('all')} />
          {vehicles.map((v) => (
            <Chip key={v.id} label={`${v.brand} ${v.model}`} active={vehicleFilter === v.id} onPress={() => setVehicleFilter(v.id)} />
          ))}
        </View>
      )}

      <Columns
        ratio={[3, 2]}
        left={
          <>
            <View style={styles.calendar}>
              <View style={styles.calHead}>
                <T v="headlineSm" style={{ flex: 1, textTransform: 'capitalize' }}>
                  {monthYear(month)}
                </T>
                <Button
                  label="Oggi"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setMonth(startOfDay(new Date()));
                    setSelected(startOfDay(new Date()));
                  }}
                />
                <IconButton name="chevron-left" label="Mese precedente" onPress={() => shiftMonth(-1)} />
                <IconButton name="chevron-right" label="Mese successivo" onPress={() => shiftMonth(1)} />
              </View>
              <View style={styles.weekHead}>
                {WEEKDAYS.map((w) => (
                  <T key={w} v="bodySm" c={colors.ink3} style={styles.weekDay}>
                    {w}
                  </T>
                ))}
              </View>
              <View style={styles.grid}>
                {days.map((d) => {
                  const inMonth = d.getMonth() === month.getMonth();
                  const events = list.filter((x) => sameDay(new Date(x.date), d));
                  const isToday = sameDay(d, today);
                  const isSel = selected ? sameDay(selected, d) : false;
                  return (
                    <Pressable
                      key={d.toISOString()}
                      onPress={() => setSelected(isSel ? null : d)}
                      style={(s) => [styles.cell, pointer, !inMonth && { opacity: 0.35 }, isHovered(s) && { backgroundColor: '#1d1a1a' }, isSel && styles.cellSel]}
                    >
                      <View style={[styles.dayNum, isToday && { backgroundColor: colors.primary }]}>
                        <T v="bodySm" c={isToday ? colors.onPrimary : colors.ink} style={{ fontWeight: isToday ? '700' : '500' }}>
                          {d.getDate()}
                        </T>
                      </View>
                      {events.slice(0, 2).map((e) => {
                        const tone = toneColors[kindMeta[e.kind].tone];
                        return (
                          <Pressable key={e.id} onPress={() => router.push(`/intervento/${e.id}`)} style={(s) => [styles.event, { backgroundColor: tone.bg }, isHovered(s) && { opacity: 0.8 }]}>
                            <T v="bodySm" c={tone.fg} numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '600' }}>
                              {e.title}
                            </T>
                          </Pressable>
                        );
                      })}
                      {events.length > 2 && (
                        <T v="bodySm" c={colors.ink3} style={{ fontSize: 11 }}>
                          +{events.length - 2} altri
                        </T>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Panel
              title={search ? `Risultati per «${search}»` : selected ? capitalize(longDate(selected.toISOString())) : 'Agenda'}
              icon="format-list-bulleted"
              count={agenda.length}
              right={
                selected && !search ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Button label="Aggiungi in questo giorno" icon="plus" variant="ghost" size="sm" onPress={() => newAppointment(selected)} />
                    <Button label="Mostra tutti" variant="secondary" size="sm" onPress={() => setSelected(null)} />
                  </View>
                ) : !search ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {RANGES.map((r) => (
                      <Chip key={r.key} label={r.label} active={range === r.key} onPress={() => setRange(r.key)} />
                    ))}
                  </View>
                ) : undefined
              }
            >
              {agenda.length === 0 ? (
                <EmptyRow text={selected ? 'Nessun appuntamento in questo giorno.' : search ? 'Nessun risultato.' : 'Nessun appuntamento nel periodo selezionato.'} />
              ) : (
                agenda.map((d, i) => <DeadlineRow key={d.id} d={d} first={i === 0} showVehicle={multi} />)
              )}
            </Panel>
          </>
        }
        right={
          <>
            {todo.length > 0 && (
              <View style={{ gap: 10 }}>
                <T v="title">Da prenotare o pagare</T>
                {todo.map((o) => (
                  <ObligationAlert key={o.vehicleId + o.kind} o={o} vehicle={multi ? store.vehicle(o.vehicleId) : undefined} />
                ))}
              </View>
            )}

            {shownVehicles.map((v) => (
              <Panel key={v.id} title={multi ? `${v.brand} ${v.model}` : 'Situazione scadenze'} icon="calendar-sync" action="Storico" onAction={() => router.push({ pathname: '/veicolo-form', params: { id: v.id } })}>
                {store.obligations(v.id).map((o, i) => (
                  <ObligationLine key={o.kind} o={o} first={i === 0} />
                ))}
              </Panel>
            ))}

            <Panel title="Costi in arrivo (3 mesi)" icon="cash-clock" right={<T v="title" c={colors.secondaryLight} style={{ marginRight: 8 }}>{euro(costTotal, 0)}</T>}>
              {costs.length === 0 ? (
                <EmptyRow text="Nessun costo stimato nei prossimi 3 mesi." />
              ) : (
                costs.map((d, i) => (
                  <View key={d.id}>
                    {i > 0 && <View style={{ height: 1, backgroundColor: colors.line, marginHorizontal: 16 }} />}
                    <Pressable onPress={() => router.push(`/intervento/${d.id}`)} style={(s) => [styles.costRow, pointer, isHovered(s) && { backgroundColor: '#1f1c1c' }]}>
                      <View style={{ flex: 1 }}>
                        <T v="labelLg" numberOfLines={1}>
                          {d.title}
                        </T>
                        <T v="bodySm" c={colors.ink2}>
                          {longDate(d.date)}
                        </T>
                      </View>
                      <T v="labelLg">{euro(d.amount, 0)}</T>
                    </Pressable>
                  </View>
                ))
              )}
            </Panel>
          </>
        }
      />
    </Screen>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, width: 260, paddingHorizontal: 10, backgroundColor: colors.surface, borderRadius: 6, borderWidth: 1, borderColor: colors.line },
  searchInput: { flex: 1, color: colors.ink, fontSize: 13, outlineStyle: 'none' } as object,
  calendar: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 10, overflow: 'hidden' },
  calHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 16, paddingRight: 8, height: 52, borderBottomWidth: 1, borderBottomColor: colors.line },
  weekHead: { flexDirection: 'row', paddingHorizontal: 6, paddingTop: 8, paddingBottom: 4 },
  weekDay: { flex: 1, paddingLeft: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 6, paddingTop: 0 },
  cell: { width: `${100 / 7}%`, height: 92, padding: 5, gap: 3, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent' },
  cellSel: { borderColor: colors.primary, backgroundColor: '#1f1517' },
  dayNum: { alignSelf: 'flex-start', minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  event: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  costRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
});
