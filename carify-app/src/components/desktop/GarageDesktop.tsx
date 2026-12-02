import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { ObligationAlert, ObligationLine } from '@/components/Obligations';
import { Badge, Button, Columns, EmptyState, Icon, isHovered, PageTitle, pointer, Progress, Screen, T, Thumb, vehicleIcon, VehiclePhoto } from '@/components/ui';
import { nextServiceKm, useStore, yearlyTotal } from '@/data/store';
import { daysUntil, euro, longDate, num, relativeDays } from '@/lib/format';
import { colors } from '@/theme';
import { DeadlineRow, EmptyRow, ExpenseRow, Panel, StatRow, StatTile } from './widgets';

/** Garage nell'app per PC: dashboard con riepilogo, colonne e pannelli. */
export function GarageDesktop() {
  const store = useStore();
  const { primaryVehicle: v, vehicles, upcoming, todo, profile, expenses } = store;
  const firstName = profile.name.split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 13 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera';
  const today = new Date().toISOString();

  const actions = (
    <>
      <Button label="Report spese" icon="file-chart-outline" variant="secondary" onPress={() => router.push('/report')} />
      <Button label="Aggiungi veicolo" icon="plus" onPress={() => router.push('/veicolo-form')} />
    </>
  );

  if (!v) {
    return (
      <Screen section="GARAGE">
        <PageTitle title={`${greeting}${firstName ? `, ${firstName}` : ''}`} subtitle={capitalize(longDate(today))} actions={actions} />
        <EmptyState icon="garage-open-variant" title="Il tuo garage è vuoto" text="Aggiungi auto, moto o scooter per tenere traccia di spese, tagliandi e scadenze." action="Aggiungi veicolo" onAction={() => router.push('/veicolo-form')} />
      </Screen>
    );
  }

  const spend = yearlyTotal(expenses);
  const next = upcoming[0];
  const recent = [...expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const kmToService = nextServiceKm(v) - v.km;
  const multi = vehicles.length > 1;

  return (
    <Screen section="GARAGE">
      <PageTitle title={`${greeting}${firstName ? `, ${firstName}` : ''}`} subtitle={capitalize(longDate(today))} actions={actions} />

      <StatRow>
        <StatTile icon="car-multiple" label="Veicoli" value={String(vehicles.length)} sub={vehicles.filter((x) => x.status === 'operativo').length + ' operativi'} />
        <StatTile icon="currency-eur" label="Spese ultimi 12 mesi" value={euro(spend, 0)} sub={`${expenses.length} registrazioni`} tone="secondary" onPress={() => router.push('/report')} />
        <StatTile
          icon="alert-decagram-outline"
          label="Da prenotare o pagare"
          value={String(todo.length)}
          sub={todo.length ? 'Richiede attenzione' : 'Tutto in regola'}
          tone={todo.length ? 'primary' : 'tertiary'}
          onPress={() => router.navigate('/scadenze')}
        />
        <StatTile
          icon="calendar-clock"
          label="Prossimo appuntamento"
          value={next ? relativeDays(daysUntil(next.date)) : '—'}
          sub={next ? next.title : 'Nessuno in programma'}
          onPress={next ? () => router.push(`/intervento/${next.id}`) : undefined}
        />
      </StatRow>

      <Columns
        ratio={[3, 2]}
        left={
          <>
            {/* Veicolo principale */}
            <Pressable onPress={() => router.push(`/veicolo/${v.id}`)} style={(s) => [styles.hero, pointer, isHovered(s) && { borderColor: '#3d3738' }]}>
              <View style={{ width: 300 }}>
                <VehiclePhoto photo={v.photo} category={v.category} height={220}>
                  <View style={{ padding: 12, flexDirection: 'row', gap: 6 }}>
                    <Badge label="PRINCIPALE" tone="primary" dot style={{ backgroundColor: 'rgba(65,20,29,0.85)' }} />
                  </View>
                </VehiclePhoto>
              </View>
              <View style={{ flex: 1, padding: 20, gap: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <T v="headlineMd">
                      {v.brand} {v.model}
                    </T>
                    <T v="bodySm" c={colors.ink2}>
                      {[v.category, v.fuel, v.year].filter(Boolean).join(' · ')}
                    </T>
                  </View>
                  {!!v.plate && (
                    <View style={styles.plate}>
                      <T v="technical" c={colors.ink}>
                        {v.plate}
                      </T>
                    </View>
                  )}
                </View>
                <View style={{ flexDirection: 'row', gap: 24 }}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T v="bodySm" c={colors.ink2}>
                      Chilometraggio
                    </T>
                    <T v="metricMd">{num(v.km)} km</T>
                    <Progress value={(v.km - v.lastServiceKm) / Math.max(1, v.serviceIntervalKm)} color={kmToService <= 1000 ? colors.primary : colors.primaryLight} height={5} />
                    <T v="bodySm" c={kmToService <= 0 ? colors.primaryLight : colors.ink3}>
                      {kmToService > 0 ? `Tagliando tra ${num(kmToService)} km` : `Tagliando superato di ${num(-kmToService)} km`}
                    </T>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T v="bodySm" c={colors.ink2}>
                      Spese ultimi 12 mesi
                    </T>
                    <T v="metricMd">{euro(yearlyTotal(expenses, v.id), 0)}</T>
                    {v.budget > 0 && <Progress value={yearlyTotal(expenses, v.id) / v.budget} color={colors.secondary} height={5} />}
                    <T v="bodySm" c={colors.ink3}>
                      {v.budget > 0 ? `Budget ${euro(v.budget, 0)}` : 'Nessun budget impostato'}
                    </T>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 'auto' }}>
                  <Button label="Apri scheda" iconRight="arrow-right" variant="secondary" onPress={() => router.push(`/veicolo/${v.id}`)} />
                  <Button label="Registra spesa" icon="receipt-text-outline" variant="ghost" onPress={() => router.push({ pathname: '/nuovo', params: { tab: 'spesa', vehicleId: v.id } })} />
                </View>
              </View>
            </Pressable>

            <Panel title="Appuntamenti" icon="calendar-clock" count={upcoming.length} action="Calendario" onAction={() => router.navigate('/scadenze')}>
              {upcoming.length === 0 ? (
                <EmptyRow text="Nessun appuntamento fissato. Quando prenoti revisione, tagliando o gommista aggiungilo con «Nuova registrazione»." />
              ) : (
                upcoming.slice(0, 6).map((d, i) => <DeadlineRow key={d.id} d={d} first={i === 0} showVehicle={multi} />)
              )}
            </Panel>

            <Panel title="I miei veicoli" icon="garage-variant" count={vehicles.length} action="Aggiungi" onAction={() => router.push('/veicolo-form')}>
              <View style={styles.grid}>
                {vehicles.map((veh) => (
                  <Pressable key={veh.id} accessibilityRole="button" onPress={() => router.push(`/veicolo/${veh.id}`)} style={(s) => [styles.vehicleCard, isHovered(s) && { backgroundColor: '#211e1e', borderColor: '#3d3738' }]}>
                    <Thumb photo={veh.photo} size={52} icon={vehicleIcon(veh.category)} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <T v="labelLg" numberOfLines={1} style={{ flexShrink: 1 }}>
                          {veh.brand} {veh.model}
                        </T>
                        {veh.primary && <Icon name="star" size={13} color={colors.primaryLight} />}
                      </View>
                      <T v="bodySm" c={colors.ink2} numberOfLines={1}>
                        {[veh.plate, `${num(veh.km)} km`].filter(Boolean).join(' · ')}
                      </T>
                      <T v="bodySm" c={veh.status === 'operativo' ? colors.tertiary : colors.ink3}>
                        {veh.status === 'operativo' ? 'Operativo' : 'In pausa'}
                      </T>
                    </View>
                  </Pressable>
                ))}
              </View>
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

            <Panel title="Situazione scadenze" icon="calendar-sync">
              {vehicles.flatMap((veh) => store.obligations(veh.id).filter((o) => !o.needsAction).map((o) => ({ o, veh }))).map(({ o, veh }, i) => (
                <ObligationLine key={veh.id + o.kind} o={o} first={i === 0} vehicle={multi ? veh : undefined} />
              ))}
            </Panel>

            <Panel title="Ultime spese" icon="receipt-text-outline" action="Report" onAction={() => router.push('/report')}>
              {recent.length === 0 ? <EmptyRow text="Nessuna spesa registrata." /> : recent.map((e, i) => <ExpenseRow key={e.id} e={e} first={i === 0} showVehicle={multi} />)}
            </Panel>
          </>
        }
      />
    </Screen>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 10, overflow: 'hidden' },
  plate: { backgroundColor: colors.surface2, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: colors.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12 },
  vehicleCard: { flexGrow: 1, flexBasis: 240, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
});
