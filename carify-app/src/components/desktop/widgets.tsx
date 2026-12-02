import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, Button, Divider, Icon, IconName, isHovered, pointer, T } from '@/components/ui';
import { useStore } from '@/data/store';
import type { Deadline, Expense, ExpenseCategory } from '@/data/types';
import { confirmComplete } from '@/lib/complete';
import { kindMeta } from '@/lib/deadlines';
import { dayShort, daysUntil, dmy, euro, hhmm, relativeDays } from '@/lib/format';
import { colors, radius, Tone, toneColors } from '@/theme';

/** Riquadro numerico in cima alle pagine (stile dashboard). */
export function StatTile({ icon, label, value, sub, tone = 'neutral', onPress }: { icon: IconName; label: string; value: string; sub?: string; tone?: Tone; onPress?: () => void }) {
  const t = toneColors[tone];
  return (
    <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={(s) => [styles.tile, onPress && isHovered(s) && styles.tileHover]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={[styles.tileIcon, { backgroundColor: tone === 'neutral' ? colors.surface2 : t.bg }]}>
          <Icon name={icon} size={16} color={tone === 'neutral' ? colors.primaryLight : t.fg} />
        </View>
        <T v="bodySm" c={colors.ink2} numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </T>
      </View>
      <T v="metricMd" numberOfLines={1} style={{ marginTop: 10 }}>
        {value}
      </T>
      {!!sub && (
        <T v="bodySm" c={colors.ink3} numberOfLines={1} style={{ marginTop: 2 }}>
          {sub}
        </T>
      )}
    </Pressable>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 12 }}>{children}</View>;
}

/** Pannello con intestazione (titolo + azione) e contenuto: il "gruppo" tipico delle app per PC. */
export function Panel({ title, icon, count, action, onAction, children, padded = false, right }: { title: string; icon?: IconName; count?: number; action?: string; onAction?: () => void; children: ReactNode; padded?: boolean; right?: ReactNode }) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        {icon && <Icon name={icon} size={17} color={colors.primaryLight} />}
        <T v="title" style={{ flex: 1 }} numberOfLines={1}>
          {title}
          {count !== undefined && <T v="title" c={colors.ink3}>{`  ${count}`}</T>}
        </T>
        {right}
        {action && <Button label={action} variant="ghost" size="sm" onPress={onAction} iconRight="chevron-right" />}
      </View>
      <View style={padded ? { padding: 16, gap: 12 } : undefined}>{children}</View>
    </View>
  );
}

/** Riga cliccabile dentro un pannello, con evidenziazione al passaggio del mouse. */
export function Row({ onPress, children, first }: { onPress?: () => void; children: ReactNode; first?: boolean }) {
  return (
    <>
      {!first && <Divider style={{ marginHorizontal: 16 }} />}
      <Pressable disabled={!onPress} onPress={onPress} style={(s) => [styles.row, onPress && pointer, onPress && isHovered(s) && { backgroundColor: '#1f1c1c' }]}>
        {children}
      </Pressable>
    </>
  );
}

export function EmptyRow({ text }: { text: string }) {
  return (
    <View style={{ padding: 16 }}>
      <T v="bodySm" c={colors.ink2}>
        {text}
      </T>
    </View>
  );
}

/** Blocchetto data (giorno settimana + numero) usato negli elenchi di appuntamenti. */
export function DateBlock({ iso, accent }: { iso: string; accent?: boolean }) {
  const d = new Date(iso);
  return (
    <View style={[styles.dateBlock, accent && { backgroundColor: colors.primarySoft }]}>
      <T v="technical" c={accent ? colors.primaryLight : colors.ink2}>
        {dayShort(d)}
      </T>
      <T v="headlineSm" c={accent ? colors.primaryLight : colors.ink} style={{ lineHeight: 20 }}>
        {d.getDate()}
      </T>
    </View>
  );
}

export function DeadlineRow({ d, first, showVehicle }: { d: Deadline; first?: boolean; showVehicle?: boolean }) {
  const store = useStore();
  const meta = kindMeta[d.kind];
  const v = store.vehicle(d.vehicleId);
  const days = daysUntil(d.date);
  return (
    <Row first={first} onPress={() => router.push(`/intervento/${d.id}`)}>
      <DateBlock iso={d.date} accent={days <= 7} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="labelLg" numberOfLines={1}>
          {d.title}
        </T>
        <T v="bodySm" c={colors.ink2} numberOfLines={1}>
          {[`${dmy(d.date)} ${hhmm(d.date)}`, showVehicle && v ? `${v.brand} ${v.model}` : '', d.provider].filter(Boolean).join(' · ')}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4, minWidth: 110 }}>
        <Badge label={meta.badge} tone={meta.tone} />
        <T v="bodySm" c={days <= 7 ? colors.primaryLight : colors.ink3}>
          {relativeDays(days)}
        </T>
      </View>
      {d.amount > 0 && (
        <T v="labelLg" style={{ width: 80, textAlign: 'right' }}>
          {euro(d.amount, 0)}
        </T>
      )}
      <Button label="Fatto" icon="check" variant="secondary" size="sm" onPress={() => confirmComplete(d, store.completeDeadline)} />
      {days <= 7 && <View style={styles.urgentBar} />}
    </Row>
  );
}

export const catIcon: Record<ExpenseCategory, IconName> = {
  manutenzione: 'wrench-outline',
  carburante: 'gas-station-outline',
  assicurazione: 'shield-car',
  tasse: 'bank-outline',
  altro: 'dots-horizontal',
};

export const catLabel: Record<ExpenseCategory, string> = {
  manutenzione: 'Manutenzione',
  carburante: 'Carburante',
  assicurazione: 'Assicurazione',
  tasse: 'Tasse',
  altro: 'Altro',
};

export function ExpenseRow({ e, first, showVehicle }: { e: Expense; first?: boolean; showVehicle?: boolean }) {
  const store = useStore();
  const v = store.vehicle(e.vehicleId);
  return (
    <Row first={first} onPress={() => router.push({ pathname: '/nuovo', params: { expenseId: e.id } })}>
      <View style={styles.expIcon}>
        <Icon name={catIcon[e.category]} size={17} color={colors.primaryLight} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T v="labelLg" numberOfLines={1}>
          {e.title}
        </T>
        <T v="bodySm" c={colors.ink2} numberOfLines={1}>
          {[dmy(e.date), showVehicle && v ? `${v.brand} ${v.model}` : '', e.provider].filter(Boolean).join(' · ')}
        </T>
      </View>
      <T v="labelLg">{euro(e.amount)}</T>
    </Row>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 14, minWidth: 0 },
  tileHover: { borderColor: '#3d3738', backgroundColor: '#211e1e' },
  tileIcon: { width: 28, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 10, overflow: 'hidden' },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 8, height: 48, borderBottomWidth: 1, borderBottomColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  dateBlock: { width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  expIcon: { width: 34, height: 34, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  urgentBar: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 2, backgroundColor: colors.primary },
});
