import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { ReactNode, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Badge, Button, Card, Icon, IconButton, IconName, PageTitle, Screen, T, tap } from '@/components/ui';
import { useStore } from '@/data/store';
import { CalendarSyncButton } from '@/components/CalendarSync';
import { canOpenIcsFile, deadlineIcs, openInCalendar } from '@/lib/calendar';
import { confirmComplete } from '@/lib/complete';
import { kindMeta, urgency } from '@/lib/deadlines';
import { daysUntil, dmy, dmyShort, euro, hhmm, num, relativeDays } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { colors, radius } from '@/theme';

export default function InterventoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const d = store.deadline(id);
  const [newItem, setNewItem] = useState('');
  const desktop = useDesktop();

  if (!d) {
    return (
      <Screen narrow section="SCADENZE">
        <PageTitle title="Appuntamento non trovato" back />
      </Screen>
    );
  }

  const v = store.vehicle(d.vehicleId);
  const meta = kindMeta[d.kind];
  const addToCalendar = () => openInCalendar(deadlineIcs(d, store.vehicles), `Carify-${d.title}`.replace(/[^\w\-]+/g, '-'));
  const days = daysUntil(d.date);
  const u = urgency(d);
  const doneCount = d.checklist.filter((c) => c.done).length;
  const mapsQuery = encodeURIComponent([d.provider, d.address].filter(Boolean).join(', '));
  const openMaps = () => Linking.openURL(Platform.OS === 'ios' ? `maps://?q=${mapsQuery}` : `https://maps.google.com/?q=${mapsQuery}`).catch(() => Linking.openURL(`https://maps.apple.com/?q=${mapsQuery}`));

  const addItem = () => {
    if (!newItem.trim()) return;
    store.addChecklistItem(d.id, newItem.trim());
    setNewItem('');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen narrow section="SCADENZE">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            {desktop ? (
              <PageTitle
                title={d.title}
                subtitle={[meta.label, d.done ? 'Eseguito' : relativeDays(days), v ? `${v.brand} ${v.model}` : ''].filter(Boolean).join(' · ')}
                back
                actions={
                  <>
                    {!d.done && <Button label="Apri nel Calendario" icon="calendar-export" variant="secondary" onPress={addToCalendar} />}
                    <Button label="Modifica" icon="pencil-outline" variant="secondary" onPress={() => router.push({ pathname: '/nuovo', params: { deadlineId: d.id } })} />
                    {d.done ? (
                      <Button label="Segna come da fare" icon="undo" variant="secondary" onPress={() => store.reopenDeadline(d.id)} />
                    ) : (
                      <Button label="Segna come eseguito" icon="check-circle-outline" onPress={() => confirmComplete(d, store.completeDeadline)} />
                    )}
                  </>
                }
              />
            ) : (
              <PageTitle title={d.done ? 'Eseguito' : relativeDays(days)} subtitle={meta.label.toUpperCase()} back />
            )}
          </View>
          {!desktop && <IconButton name="pencil-outline" onPress={() => router.push({ pathname: '/nuovo', params: { deadlineId: d.id } })} />}
        </View>

        <View style={styles.hero}>
          <LinearGradient colors={d.done ? ['#10211a', colors.surface] : ['#2a141a', colors.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Icon name={meta.icon} size={120} color={d.done ? '#173326' : '#3a1d24'} style={{ position: 'absolute', right: -10, top: -10 }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Badge label={d.done ? 'ESEGUITO' : u.label} tone={d.done ? 'success' : u.tone} dot />
            {!!d.repeatMonths && <Badge label={`OGNI ${d.repeatMonths} MESI`} tone="neutral" />}
          </View>
          <T v="headlineLg" style={{ marginTop: 10 }}>
            {d.title}
          </T>
          {v && (
            <Pressable onPress={() => router.push(`/veicolo/${v.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <Icon name="car-side" size={15} color={colors.tertiary} />
              <T v="bodySm" c={colors.ink2}>
                {v.brand} {v.model}
                {v.plate ? ` · ${v.plate}` : ''}
              </T>
            </Pressable>
          )}
        </View>

        {desktop ? null : d.done ? (
          <Button label="Segna come da fare" icon="undo" variant="secondary" size="lg" onPress={() => store.reopenDeadline(d.id)} />
        ) : (
          <>
            <Button label="Fatto: segna come eseguito" icon="check-circle-outline" size="lg" onPress={() => confirmComplete(d, store.completeDeadline)} />
            {canOpenIcsFile ? (
              <Button label="Aggiungi al Calendario" icon="calendar-export" variant="secondary" onPress={addToCalendar} />
            ) : (
              <CalendarSyncButton />
            )}
          </>
        )}

        <Card style={{ flexDirection: 'row', padding: 8, gap: 8 }}>
          <Stat icon="calendar-blank-outline" value={dmyShort(d.date)} label={`ORE ${hhmm(d.date)}`} color={colors.tertiary} />
          <Stat icon="cash" value={d.amount > 0 ? euro(d.amount) : '—'} label={d.done ? 'COSTO' : 'COSTO STIMATO'} color={colors.secondaryLight} />
          <Stat icon="bell-outline" value={`${d.notifyDaysBefore} gg`} label="AVVISO PRIMA" color={colors.primaryLight} />
        </Card>

        <View style={styles.sectionHead}>
          <View style={[styles.bar, { backgroundColor: colors.primary }]} />
          <T v="headlineSm" style={{ flex: 1, textTransform: desktop ? 'none' : 'uppercase' }}>
            Dettagli
          </T>
        </View>

        <View style={{ gap: 8 }}>
          <DetailRow
            icon="storefront-outline"
            label="CENTRO / FORNITORE"
            title={d.provider || 'Non indicato'}
            detail={d.address}
            right={
              d.provider || d.address ? (
                <Pressable onPress={openMaps} hitSlop={8} style={styles.mapsBtn}>
                  <Icon name="navigation-variant-outline" size={16} color={colors.primaryLight} />
                  <T v="technical" c={colors.primaryLight}>
                    MAPPE
                  </T>
                </Pressable>
              ) : undefined
            }
          />
          {d.kmTarget ? (
            <DetailRow
              icon="speedometer"
              label="TARGET CHILOMETRICO"
              title={v ? (d.kmTarget > v.km ? `Mancano ${num(d.kmTarget - v.km)} km` : 'Raggiunto') : ''}
              right={
                <T v="metricMd" c={colors.tertiary}>
                  {num(d.kmTarget)} <T v="label" c={colors.ink2}>KM</T>
                </T>
              }
            />
          ) : null}
          <DetailRow icon="calendar-clock" label="DATA" title={`${dmy(d.date)} alle ${hhmm(d.date)}`} detail={d.done && d.doneAt ? `Eseguito il ${dmy(d.doneAt)}` : relativeDays(days)} />
          {d.notes && (
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="note-text-outline" size={16} color={colors.primaryLight} />
                <T v="technical" c={colors.primaryLight}>
                  NOTE
                </T>
              </View>
              <T v="bodySm">{d.notes}</T>
            </Card>
          )}
        </View>

        <View style={styles.sectionHead}>
          <View style={[styles.bar, { backgroundColor: colors.tertiary }]} />
          <T v="headlineSm" style={{ flex: 1, textTransform: desktop ? 'none' : 'uppercase' }}>
            Checklist
          </T>
          {d.checklist.length > 0 && (
            <T v="technical" c={colors.tertiary}>
              {doneCount} / {d.checklist.length}
            </T>
          )}
        </View>
        <View style={{ gap: 8 }}>
          {d.checklist.map((c, i) => (
            <Card key={`${c.title}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
              <Pressable
                onPress={() => {
                  tap();
                  store.toggleChecklist(d.id, i);
                }}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <Icon name={c.done ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={c.done ? colors.tertiary : colors.ink2} />
                <T v="labelLg" c={c.done ? colors.ink2 : colors.ink} style={[{ flex: 1 }, c.done && { textDecorationLine: 'line-through' }]}>
                  {c.title}
                </T>
              </Pressable>
              <Pressable hitSlop={8} onPress={() => store.removeChecklistItem(d.id, i)}>
                <Icon name="close" size={18} />
              </Pressable>
            </Card>
          ))}
          <View style={styles.addRow}>
            <TextInput
              value={newItem}
              onChangeText={setNewItem}
              onSubmitEditing={addItem}
              returnKeyType="done"
              placeholder={d.checklist.length ? 'Aggiungi un punto…' : 'Es. Portare il libretto di circolazione'}
              placeholderTextColor={colors.ink3}
              keyboardAppearance="dark"
              style={[{ flex: 1, color: colors.ink, fontSize: 15 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
            />
            <Pressable onPress={addItem} hitSlop={8} style={styles.addBtn}>
              <Icon name="plus" size={18} color={colors.onPrimary} />
            </Pressable>
          </View>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Stat({ icon, value, label, color }: { icon: IconName; value: string; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={18} color={color} />
      <T v="headlineSm" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T v="technical" c={colors.ink2} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

function DetailRow({ icon, label, title, detail, right }: { icon: IconName; label: string; title: string; detail?: string; right?: ReactNode }) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
      <View style={styles.detailIcon}>
        <Icon name={icon} size={20} color={colors.primaryLight} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="technical" c={colors.ink2}>
          {label}
        </T>
        <T v="labelLg">{title}</T>
        {!!detail && (
          <T v="bodySm" c={colors.ink2}>
            {detail}
          </T>
        )}
      </View>
      {right}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden', padding: 18, borderWidth: 1, borderColor: colors.line, minHeight: 150, justifyContent: 'flex-end' },
  stat: { flex: 1, alignItems: 'center', gap: 4, backgroundColor: colors.surface2, borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  bar: { width: 4, height: 20, borderRadius: 2 },
  detailIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  mapsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surface2, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingLeft: 14, paddingRight: 8, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, borderStyle: 'dashed' },
  addBtn: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
