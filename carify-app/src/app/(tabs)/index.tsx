import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GarageDesktop } from '@/components/desktop/GarageDesktop';
import { ObligationAlert, ObligationRow } from '@/components/Obligations';
import { Badge, Button, Card, EmptyState, Icon, Progress, Screen, SectionTitle, T, tap, Thumb, vehicleIcon, VehiclePhoto } from '@/components/ui';
import { nextServiceKm, useStore, yearlyTotal } from '@/data/store';
import { confirmComplete } from '@/lib/complete';
import { kindMeta, urgency } from '@/lib/deadlines';
import { daysUntil, dmy, num, relativeDays } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { colors, glow, radius } from '@/theme';

export default function GarageScreen() {
  return useDesktop() ? <GarageDesktop /> : <GarageMobile />;
}

function GarageMobile() {
  const store = useStore();
  const { primaryVehicle: v, vehicles, upcoming, completed, profile } = store;
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [hideBanner, setHideBanner] = useState(false);
  const firstName = profile.name.split(' ')[0];

  if (!v) {
    return (
      <Screen section="GARAGE">
        <View>
          <T v="headlineLg">Ciao{firstName ? ` ${firstName}` : ''}!</T>
          <T v="body" c={colors.ink2} style={{ marginTop: 4 }}>
            Il tuo garage è vuoto.
          </T>
        </View>
        <EmptyState icon="garage-open-variant" title="Aggiungi il tuo primo veicolo" text="Inserisci auto, moto o scooter per tenere traccia di spese, tagliandi e scadenze." action="Aggiungi veicolo" onAction={() => router.push('/veicolo-form')} />
      </Screen>
    );
  }

  const spend = yearlyTotal(store.expenses, v.id);
  const nextForVehicle = upcoming.filter((d) => d.vehicleId === v.id).slice(0, 5);
  const todo = store.todo;
  const recentDone = completed.find((d) => d.doneAt && daysUntil(d.doneAt) >= -7);
  const nextService = nextServiceKm(v);
  const kmToService = nextService - v.km;
  const cardWidth = width - 32;

  return (
    <Screen section="GARAGE" fab>
      {!hideBanner && recentDone && (
        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Icon name="check-circle-outline" size={18} color={colors.tertiary} />
          </View>
          <T v="technical" c={colors.tertiary}>
            COMPLETATO
          </T>
          <T v="bodySm" style={{ flex: 1 }} numberOfLines={1}>
            · {recentDone.title}
          </T>
          <Pressable hitSlop={10} onPress={() => setHideBanner(true)}>
            <Icon name="close" size={18} color={colors.ink2} />
          </Pressable>
        </View>
      )}

      {/* Veicolo principale */}
      <View style={[styles.hero, glow('#000', 0.6)]}>
        <VehiclePhoto photo={v.photo} category={v.category} height={240}>
          <View style={styles.heroTop}>
            <Badge label={`VEICOLO PRINCIPALE${firstName ? ' · ' + firstName.toUpperCase() : ''}`} tone="primary" dot style={{ backgroundColor: 'rgba(65,20,29,0.85)' }} />
            {!!v.plate && (
              <View style={styles.plate}>
                <T v="technical" c={colors.ink}>
                  {v.plate}
                </T>
              </View>
            )}
          </View>
          <View style={styles.heroTitle}>
            <T v="display" style={{ flexShrink: 1 }} numberOfLines={2} adjustsFontSizeToFit>
              {v.brand} {v.model}
            </T>
            {v.status === 'in pausa' && <Badge label="IN PAUSA" tone="neutral" style={{ marginBottom: 6 }} />}
          </View>
        </VehiclePhoto>

        <View style={{ padding: 16, gap: 12 }}>
          <View style={styles.infoRow}>
            <Icon name={kmToService <= 0 ? 'alert-circle-outline' : 'check-circle-outline'} size={18} color={kmToService <= 1000 ? colors.primary : colors.tertiary} />
            <T v="bodySm" style={{ flex: 1 }}>
              {kmToService > 0 ? (
                <>
                  Prossimo tagliando tra <T v="bodySm" style={{ fontWeight: '800' }}>{num(kmToService)} km</T>
                </>
              ) : (
                <>
                  Tagliando superato di <T v="bodySm" style={{ fontWeight: '800' }}>{num(-kmToService)} km</T>
                </>
              )}
            </T>
            <T v="technical" c={colors.ink2}>
              A {num(nextService)}
            </T>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={styles.metric}>
              <View style={styles.metricHead}>
                <T v="technical" c={colors.ink2}>
                  CHILOMETRAGGIO
                </T>
                <Icon name="speedometer" size={16} color={colors.primary} />
              </View>
              <T v="metricMd" numberOfLines={1} adjustsFontSizeToFit>
                {num(v.km)} <T v="label" c={colors.ink2}>KM</T>
              </T>
              <Progress value={(v.km - v.lastServiceKm) / Math.max(1, v.serviceIntervalKm)} color={colors.primaryLight} style={{ marginTop: 10 }} />
            </View>
            <View style={styles.metric}>
              <View style={styles.metricHead}>
                <T v="technical" c={colors.ink2}>
                  SPESE 12 MESI
                </T>
                <Icon name="currency-eur" size={16} color={colors.secondary} />
              </View>
              <T v="metricMd" numberOfLines={1} adjustsFontSizeToFit>
                {num(spend)}€
              </T>
              <T v="bodySm" c={colors.ink2} style={{ marginTop: 6 }} numberOfLines={1}>
                {v.budget > 0 ? `budget ${num(v.budget)}€` : 'nessun budget'}
              </T>
            </View>
          </View>

          <Button label="Apri scheda veicolo" iconRight="arrow-right" size="lg" onPress={() => router.push(`/veicolo/${v.id}`)} />
        </View>
      </View>

      {/* Scadenze calcolate */}
      <SectionTitle title="Scadenze" icon="calendar-sync" upper action="Tutte" onAction={() => router.navigate('/scadenze')} />
      {todo.map((o) => (
        <ObligationAlert key={o.vehicleId + o.kind} o={o} vehicle={o.vehicleId !== v.id ? store.vehicle(o.vehicleId) : undefined} />
      ))}
      {store
        .obligations(v.id)
        .filter((o) => !o.needsAction)
        .map((o) => (
          <ObligationRow key={o.kind} o={o} />
        ))}

      {/* Appuntamenti */}
      {nextForVehicle.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <SectionTitle title="Appuntamenti" icon="calendar-clock" upper />
          <T v="technical" c={colors.ink2} style={{ marginTop: 8 }}>
            {Math.min(page + 1, nextForVehicle.length)} DI {nextForVehicle.length}
          </T>
        </View>
      )}

      {nextForVehicle.length === 0 ? null : (
        <View style={{ marginHorizontal: -16 }}>
          <FlatList
            horizontal
            data={nextForVehicle}
            keyExtractor={(d) => d.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + 12}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (cardWidth + 12)))}
            renderItem={({ item: d }) => {
              const meta = kindMeta[d.kind];
              const u = urgency(d);
              return (
                <Card style={{ width: cardWidth, gap: 10 }} onPress={() => router.push(`/intervento/${d.id}`)}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Badge label={u.label} tone={u.tone} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Icon name={meta.icon} size={16} color={colors.secondaryLight} />
                      <T v="technical" c={colors.secondaryLight}>
                        {meta.label}
                      </T>
                    </View>
                  </View>
                  <T v="headlineSm" numberOfLines={1}>
                    {d.title}
                  </T>
                  <T v="bodySm" c={colors.ink2} numberOfLines={1}>
                    {relativeDays(daysUntil(d.date))}
                    {d.provider ? ` · ${d.provider}` : ''}
                  </T>
                  <View style={styles.target}>
                    <View>
                      <T v="technical" c={colors.ink2}>
                        {d.kmTarget ? 'TARGET CHILOMETRICO' : 'DATA'}
                      </T>
                      <T v="headlineMd" c={colors.secondaryLight} style={{ marginTop: 4 }}>
                        {d.kmTarget ? `${num(d.kmTarget)} km` : dmy(d.date)}
                      </T>
                    </View>
                    <Pressable
                      onPress={() => {
                        tap();
                        confirmComplete(d, store.completeDeadline);
                      }}
                      style={styles.completeBtn}
                    >
                      <Icon name="check-circle-outline" size={16} color={colors.tertiary} />
                      <T v="technical" c={colors.tertiary}>
                        FATTO
                      </T>
                    </Pressable>
                  </View>
                </Card>
              );
            }}
          />
          {nextForVehicle.length > 1 && (
            <View style={styles.pager}>
              {nextForVehicle.map((d, i) => (
                <View key={d.id} style={[styles.pagerDot, i === page && styles.pagerDotActive]} />
              ))}
            </View>
          )}
        </View>
      )}

      {/* I miei veicoli */}
      <SectionTitle title="I miei veicoli" count={vehicles.length} upper action="Aggiungi" onAction={() => router.push('/veicolo-form')} />
      {vehicles.map((veh) => (
        <Card key={veh.id} onPress={() => router.push(`/veicolo/${veh.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
          <Thumb photo={veh.photo} size={64} icon={vehicleIcon(veh.category)} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T v="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                {veh.brand} {veh.model}
              </T>
              {veh.primary && <Icon name="star" size={14} color={colors.primaryLight} />}
            </View>
            <T v="bodySm" c={colors.ink2} numberOfLines={1}>
              {[veh.category, veh.fuel, `${num(veh.km)} km`].filter(Boolean).join(' · ')}
            </T>
            <Badge label={veh.status.toUpperCase()} tone={veh.status === 'operativo' ? 'tertiary' : 'neutral'} dot={veh.status === 'operativo'} />
          </View>
          <Icon name="chevron-right" size={22} color={colors.ink2} />
        </Card>
      ))}

      <Button label="Esporta report spese PDF" icon="file-pdf-box" variant="secondary" onPress={() => router.push('/report')} />
      <View style={{ height: 56 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0E1A1A',
    borderWidth: 1,
    borderColor: '#1F3F3E',
    borderRadius: radius.lg,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  bannerIcon: { width: 30, height: 30, borderRadius: radius.md, backgroundColor: colors.tertiarySoft, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', padding: 14 },
  plate: { backgroundColor: 'rgba(35,32,32,0.85)', borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
  heroTitle: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, padding: 16, paddingBottom: 6 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface2, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 12 },
  metric: { flex: 1, backgroundColor: colors.surface2, borderRadius: radius.lg, padding: 14 },
  metricHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  target: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface2, borderRadius: radius.lg, padding: 14 },
  completeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface3, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
  pager: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  pagerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.muted },
  pagerDotActive: { width: 22, backgroundColor: colors.primaryLight },
});
