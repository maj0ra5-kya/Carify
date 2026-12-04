import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card, Icon, isHovered, pointer, T } from '@/components/ui';
import type { Expense, Vehicle } from '@/data/types';
import { dmyShort, euro, num } from '@/lib/format';
import { dec, efficiency, efficiencyLabel, fuelStats, fuelUnit, secondaryEfficiency } from '@/lib/fuel';
import { colors, radius } from '@/theme';

const HEIGHT = 80;
const MAX_LEGS = 12;

/**
 * Consumi del veicolo, da un pieno all'altro: media, ultimo tratto, costo al km e prezzo medio.
 * Il grafico mostra gli ultimi tratti misurati; tocca (o passa sopra con il mouse) una barra per vederne i dettagli.
 */
export function FuelCard({ vehicle, expenses }: { vehicle: Vehicle; expenses: Expense[] }) {
  const unit = fuelUnit(vehicle.fuel);
  const stats = useMemo(() => fuelStats(expenses), [expenses]);
  const legs = stats.legs.slice(-MAX_LEGS);
  const [selected, setSelected] = useState<number | null>(null);

  if (stats.fills === 0) return null;
  const add = () => router.push({ pathname: '/nuovo', params: { tab: 'spesa', vehicleId: vehicle.id } });

  // rifornimenti registrati ma ancora nessun tratto misurabile: spiega cosa serve
  if (legs.length === 0) {
    return (
      <Card style={{ gap: 8 }} onPress={add}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="gas-station-outline" size={18} color={colors.tertiary} />
          <T v="technical" c={colors.ink2}>
            CONSUMI
          </T>
        </View>
        <T v="bodySm" c={colors.ink2}>
          {`Per calcolare i consumi registra due pieni indicando ${unit.label.toLowerCase()} e chilometri: Carify misura il tratto tra l'uno e l'altro.`}
          {stats.avgPrice ? ` Prezzo medio finora: ${dec(stats.avgPrice, 3)} €/${unit.qty === 'L' ? 'l' : unit.qty}.` : ''}
        </T>
      </Card>
    );
  }

  const values = legs.map((l) => efficiency(l.km, l.qty, unit));
  const max = Math.max(...values);
  const avg = efficiency(stats.km, stats.qty, unit);
  const shown = selected ?? legs.length - 1;
  const leg = legs[shown];
  const label = efficiencyLabel(unit);
  // meglio o peggio della media: per km/l più alto è meglio, per kWh/100 km più basso è meglio
  const better = (x: number) => (unit.per100 ? x <= avg : x >= avg);

  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="technical" c={colors.ink2}>
            CONSUMO MEDIO
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
            <T v="metricMd">{dec(avg, 1)}</T>
            <T v="labelLg" c={colors.ink2}>
              {label}
            </T>
          </View>
          <T v="bodySm" c={colors.ink2}>
            {secondaryEfficiency(stats.km, stats.qty, unit)} · su {num(stats.km)} km
          </T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="technical" c={colors.ink2}>
            COSTO AL KM
          </T>
          <T v="labelLg" style={{ marginTop: 4 }}>
            {euro(stats.cost / stats.km, 3)}
          </T>
          {stats.avgPrice !== null && (
            <T v="bodySm" c={colors.ink2}>
              {dec(stats.avgPrice, 3)} €/{unit.qty === 'L' ? 'l' : unit.qty}
            </T>
          )}
        </View>
      </View>

      {legs.length > 1 && (
        <View accessibilityRole="none" style={{ height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end' }}>
          {legs.map((l, i) => {
            const value = values[i];
            const h = Math.max(4, (value / max) * HEIGHT);
            const active = i === shown;
            return (
              <Pressable
                key={`${l.date}-${i}`}
                onPress={() => setSelected(i)}
                onHoverIn={() => setSelected(i)}
                accessibilityRole="button"
                accessibilityLabel={`Pieno del ${dmyShort(l.date)}: ${dec(value, 1)} ${label}`}
                style={(st) => [styles.slot, pointer, isHovered(st) && { opacity: 0.9 }]}
              >
                <View style={[styles.bar, { height: h, backgroundColor: better(value) ? colors.tertiary : colors.secondary, opacity: active ? 1 : 0.45 }]} />
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.leg}>
        <View style={{ flex: 1 }}>
          <T v="technical" c={colors.ink2}>
            {shown === legs.length - 1 ? 'ULTIMO PIENO' : 'PIENO'} · {dmyShort(leg.date)}
          </T>
          <T v="bodySm" c={colors.ink2} style={{ marginTop: 2 }}>
            {num(leg.km)} km · {dec(leg.qty, 2)} {unit.qty === 'L' ? 'l' : unit.qty} · {euro(leg.cost)}
          </T>
        </View>
        <T v="title" c={better(values[shown]) ? colors.tertiary : colors.secondaryLight}>
          {dec(values[shown], 1)} {label}
        </T>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 3 },
  bar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface2, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12 },
});
