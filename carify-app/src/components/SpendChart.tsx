import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card, isHovered, pointer, T } from '@/components/ui';
import type { Expense } from '@/data/types';
import { euro, monthYear } from '@/lib/format';
import { colors } from '@/theme';

const INITIALS = ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'];
const HEIGHT = 96;

/**
 * Spese degli ultimi 12 mesi, mese per mese (una sola serie: il titolo la nomina, niente legenda).
 * Tocca (o passa sopra con il mouse) una barra per vederne il totale.
 */
export function SpendChart({ expenses }: { expenses: Expense[] }) {
  const months = useMemo(() => {
    const now = new Date();
    const list = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      return { key: `${d.getFullYear()}-${d.getMonth()}`, date: d, total: 0, count: 0 };
    });
    const index = new Map(list.map((m, i) => [m.key, i]));
    for (const e of expenses) {
      const d = new Date(e.date);
      const i = index.get(`${d.getFullYear()}-${d.getMonth()}`);
      if (i !== undefined) {
        list[i].total += e.amount;
        list[i].count++;
      }
    }
    return list;
  }, [expenses]);

  const [selected, setSelected] = useState(11);
  const max = Math.max(...months.map((m) => m.total));
  const total = months.reduce((s, m) => s + m.total, 0);
  const avg = total / 12;
  const sel = months[selected];
  if (total === 0) return null;

  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="technical" c={colors.ink2}>
            SPESE MESE PER MESE
          </T>
          <T v="metricMd" style={{ marginTop: 4 }}>
            {euro(sel.total, 0)}
          </T>
          <T v="bodySm" c={colors.ink2}>
            {monthYear(sel.date)}
            {sel.count ? ` · ${sel.count} ${sel.count === 1 ? 'voce' : 'voci'}` : ' · nessuna spesa'}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="technical" c={colors.ink2}>
            MEDIA MENSILE
          </T>
          <T v="labelLg" style={{ marginTop: 4 }}>
            {euro(avg, 0)}
          </T>
        </View>
      </View>

      <View accessibilityRole="none" style={{ height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end' }}>
        {months.map((m, i) => {
          const h = m.total > 0 ? Math.max(4, (m.total / max) * HEIGHT) : 2;
          const active = i === selected;
          return (
            <Pressable
              key={m.key}
              onPress={() => setSelected(i)}
              onHoverIn={() => setSelected(i)}
              accessibilityRole="button"
              accessibilityLabel={`${monthYear(m.date)}: ${euro(m.total, 0)}`}
              style={(st) => [styles.slot, pointer, isHovered(st) && { opacity: 0.9 }]}
            >
              <View
                style={[
                  styles.bar,
                  { height: h },
                  m.total > 0 ? { backgroundColor: colors.secondary, opacity: active ? 1 : 0.5 } : { backgroundColor: colors.line, borderRadius: 1 },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={styles.axis}>
        {months.map((m, i) => (
          <T key={m.key} v="technical" c={i === selected ? colors.ink : colors.ink3} style={styles.tick}>
            {INITIALS[m.date.getMonth()]}
          </T>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // barre sottili con 2px di spazio tra l'una e l'altra; l'area toccabile è tutta la colonna
  slot: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 3 },
  bar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  axis: { flexDirection: 'row', marginTop: -6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 6 },
  tick: { flex: 1, textAlign: 'center' },
});
