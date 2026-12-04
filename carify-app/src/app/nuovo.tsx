import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { amountText, ChipSelect, DateField, Field, FormError, Input, parseAmount, parseInteger, Segmented } from '@/components/form';
import { closeModal, ModalShell } from '@/components/ModalShell';
import { EmptyState, Icon, T, Toggle } from '@/components/ui';
import { useStore } from '@/data/store';
import type { DeadlineKind, ExpenseCategory, ServiceKind } from '@/data/types';
import { confirm } from '@/lib/confirm';
import { kindMeta, NOTIFY_OPTIONS } from '@/lib/deadlines';
import { SERVICE_KINDS, serviceMeta } from '@/lib/obligations';
import { euro, num } from '@/lib/format';
import { dec, fuelUnit } from '@/lib/fuel';
import { colors, radius } from '@/theme';

type Tab = 'spesa' | 'scadenza';

const EXPENSE_CATS: { key: ExpenseCategory; label: string }[] = [
  { key: 'manutenzione', label: 'Manutenzione' },
  { key: 'carburante', label: 'Carburante' },
  { key: 'assicurazione', label: 'Assicurazione' },
  { key: 'tasse', label: 'Tasse / bollo' },
  { key: 'altro', label: 'Altro' },
];

function defaultDeadlineDate() {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  d.setHours(9, 0, 0, 0);
  return d;
}

export default function NuovoScreen() {
  const params = useLocalSearchParams<{ tab?: Tab; vehicleId?: string; expenseId?: string; deadlineId?: string; kind?: DeadlineKind; service?: ServiceKind; date?: string }>();
  const store = useStore();
  const editExpense = store.expense(params.expenseId);
  const editDeadline = store.deadline(params.deadlineId);
  const editing = !!(editExpense || editDeadline);

  const [tab, setTab] = useState<Tab>(editDeadline ? 'scadenza' : editExpense ? 'spesa' : (params.tab ?? 'spesa'));
  const [vehicleId, setVehicleId] = useState(editExpense?.vehicleId ?? editDeadline?.vehicleId ?? params.vehicleId ?? store.primaryVehicle?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  // comuni
  const initialKind: DeadlineKind = editDeadline?.kind ?? params.kind ?? 'officina';
  const [title, setTitle] = useState(
    editExpense?.title ?? editDeadline?.title ?? (params.kind ? kindMeta[params.kind].defaultTitle : params.service ? kindMeta[params.service].defaultTitle : ''),
  );
  const [provider, setProvider] = useState(editExpense?.provider ?? editDeadline?.provider ?? '');
  const [amount, setAmount] = useState(amountText(editExpense?.amount ?? editDeadline?.amount));
  // spesa
  const [service, setService] = useState<ServiceKind | 'none'>(editExpense ? (editExpense.service ?? 'none') : (params.service ?? 'none'));
  const [category, setCategory] = useState<ExpenseCategory>(editExpense?.category ?? (params.service ? serviceMeta[params.service].category : 'manutenzione'));
  const [expDate, setExpDate] = useState(() => (editExpense ? new Date(editExpense.date) : new Date()));
  const [km, setKm] = useState(editExpense?.km ? String(editExpense.km) : '');
  const [inLogbook, setInLogbook] = useState(editExpense?.inLogbook ?? true);
  const [fuelQty, setFuelQty] = useState(amountText(editExpense?.fuelQty));
  const [fullTank, setFullTank] = useState(editExpense?.fullTank ?? true);
  // scadenza
  const [kind, setKind] = useState<DeadlineKind>(initialKind);
  const [dlDate, setDlDate] = useState(() => {
    if (editDeadline) return new Date(editDeadline.date);
    // giorno scelto nel calendario (app per PC): alle 9:00
    if (params.date && !isNaN(Date.parse(params.date))) {
      const d = new Date(params.date);
      d.setHours(9, 0, 0, 0);
      return d;
    }
    return defaultDeadlineDate();
  });
  const [kmTarget, setKmTarget] = useState(editDeadline?.kmTarget ? String(editDeadline.kmTarget) : '');
  const [address, setAddress] = useState(editDeadline?.address ?? '');
  const [notes, setNotes] = useState(editDeadline?.notes ?? '');
  const [notify, setNotify] = useState(String(editDeadline?.notifyDaysBefore ?? store.settings.defaultNotifyDays));

  const v = store.vehicle(vehicleId);
  const amountNum = parseAmount(amount);
  const unit = fuelUnit(v?.fuel);
  const isFuel = tab === 'spesa' && category === 'carburante';
  const qtyNum = parseAmount(fuelQty);

  if (store.vehicles.length === 0) {
    return (
      <ModalShell overline="REGISTRO" title="Prima aggiungi un veicolo" onSave={() => router.replace('/veicolo-form')} saveLabel="Aggiungi" saveIcon="plus">
        <EmptyState icon="car-off" title="Nessun veicolo" text="Spese e scadenze sono collegate a un veicolo. Aggiungine uno per iniziare." />
      </ModalShell>
    );
  }

  const changeKind = (k: DeadlineKind) => {
    // aggiorna titolo e ricorrenza suggeriti se l'utente non li ha personalizzati
    if (!title.trim() || title === kindMeta[kind].defaultTitle) setTitle(kindMeta[k].defaultTitle);
    setKind(k);
  };

  const changeService = (s: ServiceKind | 'none') => {
    if (s !== 'none') {
      setCategory(serviceMeta[s].category);
      const prevDefault = service !== 'none' ? kindMeta[service].defaultTitle : '';
      if (!title.trim() || title === prevDefault) setTitle(kindMeta[s].defaultTitle);
    }
    setService(s);
  };

  const changeCategory = (c: ExpenseCategory) => {
    // per i rifornimenti propone "Rifornimento" come descrizione
    if (c === 'carburante' && !title.trim()) setTitle('Rifornimento');
    if (category === 'carburante' && c !== 'carburante' && title === 'Rifornimento') setTitle('');
    setCategory(c);
  };

  const save = () => {
    setError(null);
    if (!vehicleId) return setError('Scegli un veicolo.');
    if (!title.trim()) return setError(tab === 'spesa' ? 'Aggiungi una descrizione.' : 'Aggiungi un titolo.');
    if (tab === 'spesa') {
      if (amountNum <= 0) return setError("Inserisci l'importo.");
      const data = {
        vehicleId,
        category,
        title: title.trim(),
        provider: provider.trim(),
        date: expDate.toISOString(),
        amount: amountNum,
        km: parseInteger(km) || undefined,
        inLogbook,
        service: service === 'none' ? undefined : service,
        fuelQty: isFuel && qtyNum > 0 ? qtyNum : undefined,
        fullTank: isFuel && qtyNum > 0 ? fullTank : undefined,
      };
      if (editExpense) store.updateExpense(editExpense.id, data);
      else store.addExpense(data);
    } else {
      const data = {
        vehicleId,
        kind,
        title: title.trim(),
        provider: provider.trim(),
        address: address.trim() || undefined,
        date: dlDate.toISOString(),
        durationMin: editDeadline?.durationMin ?? 60,
        amount: amountNum,
        kmTarget: parseInteger(kmTarget) || undefined,
        notes: notes.trim() || undefined,
        notifyDaysBefore: Number(notify),
      };
      if (editDeadline) store.updateDeadline(editDeadline.id, data);
      else store.addDeadline(data);
    }
    closeModal();
  };

  const header = v ? (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary }} />
        <T v="technical" c={colors.primaryLight}>
          VEICOLO
        </T>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="headlineSm" style={{ textTransform: 'uppercase', flexShrink: 1 }} numberOfLines={1}>
          {v.brand} {v.model}
        </T>
        <T v="title" c={colors.tertiary}>
          {num(v.km)} km
        </T>
      </View>
    </View>
  ) : null;

  return (
    <ModalShell
      overline={editing ? 'MODIFICA' : 'COMPILAZIONE REGISTRO'}
      title={tab === 'spesa' ? (editing ? 'Modifica spesa' : 'Registra una spesa') : editing ? 'Modifica appuntamento' : 'Nuovo appuntamento'}
      onSave={save}
      header={header}
      footerLeft={
        tab === 'spesa' ? (
          <View>
            <T v="technical" c={colors.ink2}>
              TOTALE
            </T>
            <T v="headlineSm" numberOfLines={1}>
              {euro(amountNum)}
            </T>
          </View>
        ) : null
      }
    >
      {!editing && (
        <Segmented
          options={[
            { key: 'spesa', label: 'Spesa', icon: 'wrench-outline' },
            { key: 'scadenza', label: 'Appuntamento', icon: 'calendar-clock' },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}

      {store.vehicles.length > 1 && (
        <Field label="Veicolo" icon="car-outline">
          <ChipSelect options={store.vehicles.map((x) => ({ key: x.id, label: `${x.brand} ${x.model}` }))} value={vehicleId} onChange={setVehicleId} />
        </Field>
      )}

      {tab === 'spesa' ? (
        <>
          <Field label="Riguarda una scadenza?" icon="calendar-sync" hint={service !== 'none' ? `Carify calcolerà da questa data la prossima ${serviceMeta[service].label.toLowerCase()}.` : undefined}>
            <ChipSelect
              options={[{ key: 'none' as const, label: 'No' }, ...SERVICE_KINDS.map((k) => ({ key: k, label: serviceMeta[k].label }))]}
              value={service}
              onChange={changeService}
            />
          </Field>
          <Field label="Tipo di spesa" icon="shape-outline">
            <ChipSelect options={EXPENSE_CATS} value={category} onChange={changeCategory} />
          </Field>
          <Field label="Descrizione *" icon="text">
            <Input value={title} onChangeText={setTitle} placeholder="Es. Tagliando, pieno, pastiglie freno…" />
          </Field>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Field label="Importo *" icon="cash" style={{ flex: 1 }}>
              <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" prefix="€" />
            </Field>
            <Field label="Data" icon="calendar-outline" style={{ flex: 1 }}>
              <DateField value={expDate} onChange={setExpDate} />
            </Field>
          </View>
          {isFuel && (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Field
                label={unit.label}
                icon={unit.qty === 'kWh' ? 'ev-station' : 'gas-station-outline'}
                style={{ flex: 1 }}
                hint={qtyNum > 0 && amountNum > 0 ? `${dec(amountNum / qtyNum, 3)} €/${unit.qty === 'L' ? 'l' : unit.qty}` : 'Serve per i consumi'}
              >
                <Input value={fuelQty} onChangeText={setFuelQty} keyboardType="decimal-pad" placeholder="0,00" suffix={unit.qty.toUpperCase()} />
              </Field>
              <Field label={unit.per100 ? 'Ricarica completa' : 'Pieno'} icon="gauge-full" style={{ flex: 1 }} hint={fullTank ? 'Fino in fondo' : 'Rifornimento parziale'}>
                <View style={{ height: 48, justifyContent: 'center' }}>
                  <Toggle value={fullTank} onChange={setFullTank} />
                </View>
              </Field>
            </View>
          )}
          <Field
            label="Chilometri al momento"
            icon="speedometer"
            hint={
              isFuel && qtyNum > 0 && !parseInteger(km)
                ? "Con i km del contachilometri Carify calcola i consumi da un pieno all'altro."
                : v
                  ? `Se più alti di ${num(v.km)} km aggiornano il contachilometri.`
                  : undefined
            }
          >
            <Input value={km} onChangeText={setKm} keyboardType="number-pad" placeholder={isFuel ? 'Per i consumi' : 'Facoltativo'} suffix="KM" />
          </Field>
          <Field label="Officina / fornitore" icon="storefront-outline">
            <Input value={provider} onChangeText={setProvider} placeholder="Facoltativo" />
          </Field>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 14 }}>
            <Icon name="book-open-variant" size={22} color={colors.ink} />
            <View style={{ flex: 1 }}>
              <T v="labelLg">Salva nel libretto</T>
              <T v="bodySm" c={colors.ink2}>
                Fa parte dello storico manutenzioni del veicolo
              </T>
            </View>
            <Toggle value={inLogbook} onChange={setInLogbook} />
          </View>
        </>
      ) : (
        <>
          <Field label="Tipo di appuntamento" icon="shape-outline">
            <ChipSelect options={(Object.keys(kindMeta) as DeadlineKind[]).map((k) => ({ key: k, label: kindMeta[k].label }))} value={kind} onChange={changeKind} />
          </Field>
          <Field label="Titolo *" icon="text">
            <Input value={title} onChangeText={setTitle} placeholder={kindMeta[kind].defaultTitle} />
          </Field>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Field label="Data" icon="calendar-outline" style={{ flex: 3 }}>
              <DateField value={dlDate} onChange={setDlDate} />
            </Field>
            <Field label="Ora" icon="clock-outline" style={{ flex: 2 }}>
              <DateField value={dlDate} onChange={setDlDate} mode="time" />
            </Field>
          </View>
          <Field label="Avvisami prima" icon="bell-outline">
            <ChipSelect options={NOTIFY_OPTIONS.map((o) => ({ ...o }))} value={notify} onChange={setNotify} />
          </Field>
          <Field label="Costo stimato" icon="cash">
            <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" prefix="€" />
          </Field>
          <Field label="Centro / fornitore" icon="storefront-outline">
            <Input value={provider} onChangeText={setProvider} placeholder="Facoltativo" />
          </Field>
          <Field label="Indirizzo" icon="map-marker-outline" hint="Per aprirlo in Mappe dalla scheda.">
            <Input value={address} onChangeText={setAddress} placeholder="Facoltativo" />
          </Field>
          <Field label="Target chilometrico" icon="speedometer">
            <Input value={kmTarget} onChangeText={setKmTarget} keyboardType="number-pad" placeholder="Facoltativo" suffix="KM" />
          </Field>
          <Field label="Note" icon="note-text-outline">
            <Input value={notes} onChangeText={setNotes} placeholder="Documenti da portare, dettagli…" multiline />
          </Field>
        </>
      )}

      <FormError message={error} />

      {editing && (
        <Pressable
          onPress={() =>
            confirm(
              editExpense ? 'Eliminare questa spesa?' : 'Eliminare questo appuntamento?',
              "L'operazione non si può annullare.",
              'Elimina',
              () => {
                if (editExpense) store.deleteExpense(editExpense.id);
                if (editDeadline) {
                  // chiudi anche la scheda della scadenza che non esiste più
                  router.dismissAll();
                  store.deleteDeadline(editDeadline.id);
                  return;
                }
                closeModal();
              },
              true,
            )
          }
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 }}
        >
          <Icon name="trash-can-outline" size={16} color={colors.danger} />
          <T v="labelLg" c={colors.danger}>
            {editExpense ? 'Elimina spesa' : 'Elimina appuntamento'}
          </T>
        </Pressable>
      )}
    </ModalShell>
  );
}
