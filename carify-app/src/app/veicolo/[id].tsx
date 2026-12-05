import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ObligationAlert, ObligationRow } from '@/components/Obligations';
import { Badge, Button, Card, Columns, Divider, EmptyState, Icon, IconButton, IconName, Overline, PageTitle, Progress, Screen, SectionTitle, T, tap, VehiclePhoto } from '@/components/ui';
import { nextServiceKm, useStore, yearlyMaintenance, yearlyTotal } from '@/data/store';
import type { ExpenseCategory } from '@/data/types';
import { confirm } from '@/lib/confirm';
import { kindMeta } from '@/lib/deadlines';
import { daysUntil, dmy, euro, num, relativeDays } from '@/lib/format';
import { dec, fuelUnit } from '@/lib/fuel';
import { ExpenseFilters } from '@/components/ExpenseFilters';
import { FuelCard } from '@/components/FuelCard';
import { filterExpenses, isFiltering, NO_FILTER } from '@/lib/expenseFilter';
import { SpendChart } from '@/components/SpendChart';
import { useDesktop } from '@/lib/layout';
import { colors, glow, radius } from '@/theme';

const catIcon: Record<ExpenseCategory, IconName> = {
  manutenzione: 'wrench-outline',
  carburante: 'gas-station-outline',
  assicurazione: 'shield-car',
  tasse: 'bank-outline',
  altro: 'dots-horizontal',
};

export default function VehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isDesktop = useDesktop();
  const store = useStore();
  const v = store.vehicle(id);
  const [showAllExp, setShowAllExp] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [kmEdit, setKmEdit] = useState<string | null>(null);
  const [expFilter, setExpFilter] = useState(NO_FILTER);

  if (!v) {
    return (
      <Screen section="GARAGE">
        <PageTitle title="Veicolo non trovato" back />
      </Screen>
    );
  }

  const expenses = store.expenses.filter((e) => e.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  // con pochi rifornimenti/spese la ricerca non serve: compare da 4 spese in su
  const canFilter = expenses.length > 3;
  const filtering = canFilter && isFiltering(expFilter);
  const foundExp = filtering ? filterExpenses(expenses, expFilter) : expenses;
  const shownExp = showAllExp || filtering ? foundExp : foundExp.slice(0, 3);
  const deadlines = store.upcoming.filter((d) => d.vehicleId === v.id);
  const urgent = deadlines.find((d) => daysUntil(d.date) <= 60);
  const spendMaint = yearlyMaintenance(store.expenses, v.id);
  const spendAll = yearlyTotal(store.expenses, v.id);
  const nextService = nextServiceKm(v);
  const activity = store.activity.filter((a) => a.vehicleId === v.id);
  const obligations = store.obligations(v.id);
  const todoCount = obligations.filter((o) => o.needsAction).length;
  const desktop = isDesktop;

  const saveKm = () => {
    const km = Number((kmEdit ?? '').replace(/\D/g, ''));
    if (km > 0 && km !== v.km) {
      if (km < v.km) {
        confirm('Chilometri inferiori', `Il nuovo valore (${num(km)}) è più basso di quello attuale (${num(v.km)}). Confermi?`, 'Conferma', () => store.updateKm(v.id, km));
      } else store.updateKm(v.id, km);
    }
    setKmEdit(null);
  };

  const deleteVehicle = () =>
    confirm(
      `Eliminare ${v.brand} ${v.model}?`,
      `Verranno eliminate anche ${expenses.length} spese e ${store.deadlines.filter((d) => d.vehicleId === v.id).length} scadenze collegate. L'operazione non si può annullare.`,
      'Elimina',
      () => {
        router.back();
        setTimeout(() => store.deleteVehicle(v.id), 50);
      },
      true,
    );

  const blk_urgent = (
    <>
        {urgent && (
          <Card style={{ gap: 12, backgroundColor: '#1F1517', borderColor: '#3A2228' }} onPress={() => router.push(`/intervento/${urgent.id}`)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Badge label={daysUntil(urgent.date) < 0 ? 'SCADUTA' : 'APPUNTAMENTO'} tone="primary" dot />
              <Badge label={relativeDays(daysUntil(urgent.date))} tone="primary" solid />
            </View>
            <T v="headlineSm">{urgent.title}</T>
            {!!urgent.provider && (
              <T v="bodySm" c={colors.ink2}>
                {urgent.provider}
              </T>
            )}
            <Button label="Apri appuntamento" icon="calendar-blank-outline" onPress={() => router.push(`/intervento/${urgent.id}`)} />
          </Card>
        )}

    </>
  );
  const blk_hero = (
    <>
        {/* Hero */}
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <VehiclePhoto photo={v.photo} category={v.category} height={200}>
            <View style={{ alignItems: 'flex-end', padding: 12 }}>
              <Badge label={v.status.toUpperCase()} tone={v.status === 'operativo' ? 'tertiary' : 'neutral'} dot style={{ backgroundColor: 'rgba(6,6,6,0.75)' }} />
            </View>
          </VehiclePhoto>
          <View style={{ padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <T v="headlineMd">
                  {v.brand} {v.model}
                </T>
                <T v="bodySm" c={colors.ink2}>
                  {[v.category, v.fuel, v.engine, v.year].filter(Boolean).join(' · ')}
                </T>
              </View>
              <Button label={v.primary ? 'Principale' : 'Rendi principale'} icon={v.primary ? 'star' : 'star-outline'} variant="secondary" size="sm" onPress={() => store.setPrimary(v.id)} disabled={v.primary} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <MiniStat value={num(v.km)} label="KM" />
              <MiniStat value={`${num(spendAll)}€`} label="SPESE 12 MESI" color={colors.secondaryLight} />
              <MiniStat value={String(todoCount)} label="DA FARE" color={todoCount ? colors.secondaryLight : colors.tertiary} />
            </View>
          </View>
        </Card>

    </>
  );
  const blk_metrics = (
    <>
        {/* Metriche */}
        <View>
          <Overline right="ULTIMI 12 MESI">STATO DEL VEICOLO</Overline>
          <View style={{ gap: 8 }}>
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T v="labelLg" c={colors.ink2}>
                  Chilometraggio
                </T>
                <Pressable onPress={() => setKmEdit(String(v.km))} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="pencil-outline" size={14} color={colors.primaryLight} />
                  <T v="technical" c={colors.primaryLight}>
                    AGGIORNA
                  </T>
                </Pressable>
              </View>
              {kmEdit !== null ? (
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    autoFocus
                    value={kmEdit}
                    onChangeText={setKmEdit}
                    keyboardType="number-pad"
                    returnKeyType="done"
                    onSubmitEditing={saveKm}
                    style={styles.kmInput}
                    selectionColor={colors.primary}
                    keyboardAppearance="dark"
                  />
                  <Button label="Salva" size="sm" onPress={saveKm} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  <T v="metricMd">{num(v.km)} km</T>
                  <T v="bodySm" c={colors.ink2}>
                    tagliando a {num(nextService)} km
                  </T>
                </View>
              )}
              <Progress value={(v.km - v.lastServiceKm) / Math.max(1, v.serviceIntervalKm)} color={v.km >= nextService ? colors.primary : colors.tertiary} />
              <T v="bodySm" c={colors.ink2}>
                Ultimo tagliando a {num(v.lastServiceKm)} km · ogni {num(v.serviceIntervalKm)} km
              </T>
            </Card>
            <FuelCard vehicle={v} expenses={expenses} />
            {v.budget > 0 && (
              <Card style={{ gap: 10 }}>
                <T v="labelLg" c={colors.ink2}>
                  Spesa manutenzione
                </T>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  <T v="metricMd" c={spendMaint > v.budget ? colors.secondaryLight : colors.ink}>
                    {num(spendMaint)}€
                  </T>
                  <T v="bodySm" c={colors.ink2}>
                    di {num(v.budget)}€ budget
                  </T>
                </View>
                <Progress value={spendMaint / v.budget} color={spendMaint > v.budget ? colors.primary : colors.secondary} />
              </Card>
            )}
          </View>
        </View>

    </>
  );
  const blk_obl = (
    <>
        {/* Scadenze calcolate dallo storico */}
        <SectionTitle title="Scadenze" icon="calendar-sync" action="Storico" onAction={() => router.push({ pathname: '/veicolo-form', params: { id: v.id } })} />
        <View style={{ gap: 8 }}>
          {obligations.map((o) => (o.needsAction ? <ObligationAlert key={o.kind} o={o} /> : <ObligationRow key={o.kind} o={o} />))}
        </View>

    </>
  );
  const blk_app = (
    <>
        {/* Appuntamenti */}
        <SectionTitle title="Appuntamenti" count={deadlines.length} icon="calendar-clock" action="Nuovo" onAction={() => router.push({ pathname: '/nuovo', params: { tab: 'scadenza', vehicleId: v.id } })} />
        {deadlines.length === 0 ? (
          <Card>
            <T v="bodySm" c={colors.ink2}>
              Nessun appuntamento fissato.
            </T>
          </Card>
        ) : (
          deadlines.map((d) => (
            <Card key={d.id} onPress={() => router.push(`/intervento/${d.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={styles.expIcon}>
                <Icon name={kindMeta[d.kind].icon} size={20} color={colors.primaryLight} />
              </View>
              <View style={{ flex: 1 }}>
                <T v="labelLg" numberOfLines={1}>
                  {d.title}
                </T>
                <T v="bodySm" c={colors.ink2}>
                  {dmy(d.date)} · {relativeDays(daysUntil(d.date))}
                </T>
              </View>
              <Icon name="chevron-right" size={20} />
            </Card>
          ))
        )}
    </>
  );
  const blk_exp = (
    <>
        {/* Spese */}
        <SectionTitle title="Spese e interventi" count={expenses.length} action="Aggiungi" onAction={() => router.push({ pathname: '/nuovo', params: { tab: 'spesa', vehicleId: v.id } })} />
        <SpendChart expenses={expenses} />
        {canFilter && <ExpenseFilters expenses={expenses} filter={expFilter} onChange={setExpFilter} results={foundExp} />}
        {expenses.length === 0 ? (
          <EmptyState icon="receipt-text-outline" title="Nessuna spesa" text="Registra tagliandi, rifornimenti, riparazioni e tasse per avere lo storico completo." />
        ) : foundExp.length === 0 ? (
          <EmptyState icon="text-search" title="Nessuna spesa trovata" text="Prova con un'altra parola o togli qualche filtro." />
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {shownExp.map((e, i) => (
              <View key={e.id}>
                {i > 0 && <Divider />}
                <Pressable onPress={() => router.push({ pathname: '/nuovo', params: { expenseId: e.id } })} style={({ pressed }) => [{ flexDirection: 'row', gap: 12, paddingVertical: 14, alignItems: 'center' }, pressed && { opacity: 0.6 }]}>
                  <View style={styles.expIcon}>
                    <Icon name={catIcon[e.category]} size={20} color={colors.primaryLight} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="labelLg" numberOfLines={1}>
                      {e.title}
                    </T>
                    <T v="bodySm" c={colors.ink2} numberOfLines={1}>
                      {[e.provider, e.km ? `${num(e.km)} km` : '', e.fuelQty ? `${dec(e.fuelQty, 2)} ${fuelUnit(v.fuel).qty === 'L' ? 'l' : fuelUnit(v.fuel).qty}${e.fullTank ? ' · pieno' : ''}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'Tocca per modificare'}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T v="title">{euro(e.amount)}</T>
                    <T v="technical" c={colors.ink2}>
                      {dmy(e.date)}
                    </T>
                  </View>
                </Pressable>
              </View>
            ))}
            {!filtering && expenses.length > 3 && (
              <>
                <Divider />
                <Pressable onPress={() => setShowAllExp((s) => !s)} style={styles.expand}>
                  <Icon name="history" size={16} />
                  <T v="technical" c={colors.ink2} style={{ flex: 1 }}>
                    {showAllExp ? 'MOSTRA MENO' : `MOSTRA TUTTO (ALTRE ${expenses.length - 3})`}
                  </T>
                  <Icon name={showAllExp ? 'chevron-up' : 'chevron-down'} size={18} />
                </Pressable>
              </>
            )}
          </Card>
        )}

    </>
  );
  const blk_det = (
    <>
        {/* Dettagli */}
        <SectionTitle title="Dettagli" action="Modifica" onAction={() => router.push({ pathname: '/veicolo-form', params: { id: v.id } })} />
        <Card style={{ gap: 10 }}>
          <Spec label="Targa" value={v.plate} />
          <Spec label="Telaio (VIN)" value={v.vin} />
          <Spec label="Motore" value={v.engine} />
          <Spec label="Alimentazione" value={v.fuel} />
          <Spec label="Anno" value={v.year ? String(v.year) : ''} />
          {!!v.notes && (
            <>
              <Divider />
              <T v="technical" c={colors.ink2}>
                NOTE
              </T>
              <T v="bodySm">{v.notes}</T>
            </>
          )}
        </Card>

    </>
  );
  const blk_act = (
    <>
        {/* Attività */}
        {activity.length > 0 && (
          <>
            <SectionTitle title="Attività recente" />
            <Card style={{ gap: 12 }}>
              {(showActivity ? activity.slice(0, 15) : activity.slice(0, 3)).map((a) => (
                <View key={a.id} style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={[styles.actDot, glow(colors.primary, 0.6)]} />
                  <T v="bodySm" style={{ flex: 1 }}>
                    {a.text}
                  </T>
                  <T v="technical" c={colors.ink2}>
                    {dmy(a.date)}
                  </T>
                </View>
              ))}
              {activity.length > 3 && (
                <Pressable onPress={() => setShowActivity((s) => !s)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <T v="technical" c={colors.ink2}>
                    {showActivity ? 'MOSTRA MENO' : 'MOSTRA ALTRO'}
                  </T>
                  <Icon name={showActivity ? 'chevron-up' : 'chevron-down'} size={18} />
                </Pressable>
              )}
            </Card>
          </>
        )}

    </>
  );
  const blk_end = (
    <>
        <Button
          label={v.status === 'operativo' ? 'Metti in pausa' : 'Riattiva veicolo'}
          icon={v.status === 'operativo' ? 'pause-circle-outline' : 'play-circle-outline'}
          variant="secondary"
          onPress={() => {
            tap();
            store.updateVehicle(v.id, { status: v.status === 'operativo' ? 'in pausa' : 'operativo' });
          }}
        />
        <Pressable onPress={deleteVehicle} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 }}>
          <Icon name="trash-can-outline" size={16} color={colors.danger} />
          <T v="labelLg" c={colors.danger}>
            Elimina veicolo
          </T>
        </Pressable>
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen section="GARAGE">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <PageTitle
              title={`${v.brand} ${v.model}`}
              subtitle={[v.plate, `${num(v.km)} ${desktop ? 'km' : 'KM'}`, desktop ? [v.category, v.fuel, v.year].filter(Boolean).join(' · ') : ''].filter(Boolean).join(' · ')}
              back
              actions={
                <>
                  <Button label="Registra spesa" icon="receipt-text-outline" variant="secondary" onPress={() => router.push({ pathname: '/nuovo', params: { tab: 'spesa', vehicleId: v.id } })} />
                  <Button label="Nuovo appuntamento" icon="calendar-plus" variant="secondary" onPress={() => router.push({ pathname: '/nuovo', params: { tab: 'scadenza', vehicleId: v.id } })} />
                  <Button label="Modifica" icon="pencil-outline" onPress={() => router.push({ pathname: '/veicolo-form', params: { id: v.id } })} />
                </>
              }
            />
          </View>
          {!desktop && <IconButton name="pencil-outline" onPress={() => router.push({ pathname: '/veicolo-form', params: { id: v.id } })} />}
        </View>

        {desktop ? (
          <Columns
            ratio={[3, 2]}
            left={
              <>
                {blk_hero}
                {blk_metrics}
                {blk_exp}
                {blk_det}
              </>
            }
            right={
              <>
                {blk_urgent}
                {blk_obl}
                {blk_app}
                {blk_act}
                {blk_end}
              </>
            }
          />
        ) : (
          <>
            {blk_urgent}
            {blk_hero}
            {blk_metrics}
            {blk_obl}
            {blk_app}
            {blk_exp}
            {blk_det}
            {blk_act}
            {blk_end}
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Spec({ label, value }: { label: string; value?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <T v="bodySm" c={colors.ink2}>
        {label}
      </T>
      <T v="labelLg" c={value ? colors.ink : colors.ink3} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value || '—'}
      </T>
    </View>
  );
}

function MiniStat({ value, label, color = colors.ink }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.mini}>
      <T v="headlineMd" c={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T v="technical" c={colors.ink2} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  mini: { flex: 1, alignItems: 'center', gap: 4, backgroundColor: colors.surface2, borderRadius: radius.lg, paddingVertical: 12, paddingHorizontal: 6 },
  expIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  expand: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  actDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primaryLight, marginTop: 5 },
  kmInput: { flex: 1, height: 46, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.surface2, color: colors.ink, fontSize: 22, fontWeight: '800', paddingHorizontal: 12 },
});
