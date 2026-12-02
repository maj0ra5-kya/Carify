import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChipSelect, Field, FormError, Input, OptionalDateField, parseAmount, parseInteger } from '@/components/form';
import { Card, Icon, T, vehicleIcon } from '@/components/ui';
import type { VehicleInput } from '@/data/store';
import type { ServiceKind, Vehicle } from '@/data/types';
import { pickPhoto, usePhotoUri } from '@/lib/photos';
import { colors, radius } from '@/theme';

const CATEGORIES = ['Berlina', 'Utilitaria', 'SUV', 'Station wagon', 'Sportiva', 'Moto / Scooter', 'Furgone'].map((c) => ({ key: c, label: c }));
const FUELS = ['Benzina', 'Diesel', 'Ibrida', 'Elettrica', 'GPL', 'Metano'].map((c) => ({ key: c, label: c }));

export interface VehicleFormState {
  photo?: string;
  brand: string;
  model: string;
  category: string;
  fuel: string;
  engine: string;
  year: string;
  plate: string;
  vin: string;
  km: string;
  lastServiceKm: string;
  serviceIntervalKm: string;
  budget: string;
  notes: string;
  registrationDate?: string;
  history: Partial<Record<ServiceKind, string>>;
  tagliandoMonths: string;
  assicurazioneMonths: string;
}

export function initialVehicleForm(v?: Vehicle): VehicleFormState {
  return {
    photo: v?.photo,
    brand: v?.brand ?? '',
    model: v?.model ?? '',
    category: v?.category ?? 'Berlina',
    fuel: v?.fuel ?? 'Benzina',
    engine: v?.engine ?? '',
    year: v?.year ? String(v.year) : '',
    plate: v?.plate ?? '',
    vin: v?.vin ?? '',
    km: v ? String(v.km) : '',
    lastServiceKm: v ? String(v.lastServiceKm) : '',
    serviceIntervalKm: v ? String(v.serviceIntervalKm) : '15000',
    budget: v?.budget ? String(v.budget) : '',
    notes: v?.notes ?? '',
    registrationDate: v?.registrationDate,
    history: { ...v?.history },
    tagliandoMonths: String(v?.intervals?.tagliandoMonths ?? 12),
    assicurazioneMonths: String(v?.intervals?.assicurazioneMonths ?? 12),
  };
}

/** Valida e converte il modulo. Restituisce un messaggio d'errore se qualcosa non va. */
export function toVehicleInput(f: VehicleFormState): VehicleInput | string {
  if (!f.brand.trim()) return 'Inserisci la marca.';
  if (!f.model.trim()) return 'Inserisci il modello.';
  const km = parseInteger(f.km);
  const year = parseInteger(f.year);
  if (year && (year < 1900 || year > new Date().getFullYear() + 1)) return 'Anno di immatricolazione non valido.';
  return {
    photo: f.photo,
    brand: f.brand.trim(),
    model: f.model.trim(),
    category: f.category,
    fuel: f.fuel,
    engine: f.engine.trim(),
    year: year || undefined,
    plate: f.plate.trim().toUpperCase(),
    vin: f.vin.trim().toUpperCase(),
    km,
    lastServiceKm: f.lastServiceKm.trim() ? parseInteger(f.lastServiceKm) : km,
    serviceIntervalKm: parseInteger(f.serviceIntervalKm) || 15000,
    budget: parseAmount(f.budget),
    notes: f.notes.trim() || undefined,
    registrationDate: f.registrationDate,
    history: f.history,
    intervals: { tagliandoMonths: Number(f.tagliandoMonths) || 12, assicurazioneMonths: Number(f.assicurazioneMonths) || 12 },
  };
}

export function VehicleForm({ value, onChange, error }: { value: VehicleFormState; onChange: (v: VehicleFormState) => void; error?: string | null }) {
  const set = <K extends keyof VehicleFormState>(k: K, v: VehicleFormState[K]) => onChange({ ...value, [k]: v });
  const [busy, setBusy] = useState(false);
  const uri = usePhotoUri(value.photo);

  return (
    <View style={{ gap: 16 }}>
      <Pressable
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          const p = await pickPhoto([16, 10]);
          setBusy(false);
          if (p) set('photo', p);
        }}
        style={styles.photo}
      >
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Icon name={vehicleIcon(value.category)} size={44} color={colors.ink3} />
            <T v="labelLg" c={colors.primaryLight}>
              Aggiungi una foto
            </T>
          </View>
        )}
        <View style={styles.photoBadge}>
          <Icon name="camera-outline" size={16} color={colors.onPrimary} />
        </View>
      </Pressable>
      {uri && (
        <Pressable onPress={() => set('photo', undefined)} style={{ alignSelf: 'center', marginTop: -8 }}>
          <T v="technical" c={colors.ink2}>
            RIMUOVI FOTO
          </T>
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Field label="Marca *" style={{ flex: 1 }}>
          <Input value={value.brand} onChangeText={(t) => set('brand', t)} placeholder="Fiat" autoCapitalize="words" />
        </Field>
        <Field label="Modello *" style={{ flex: 1 }}>
          <Input value={value.model} onChangeText={(t) => set('model', t)} placeholder="Panda" autoCapitalize="words" />
        </Field>
      </View>

      <Field label="Tipo" icon="shape-outline">
        <ChipSelect options={CATEGORIES} value={value.category} onChange={(k) => set('category', k)} />
      </Field>
      <Field label="Alimentazione" icon="gas-station-outline">
        <ChipSelect options={FUELS} value={value.fuel} onChange={(k) => set('fuel', k)} />
      </Field>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Field label="Motore / versione" style={{ flex: 3 }}>
          <Input value={value.engine} onChangeText={(t) => set('engine', t)} placeholder="1.2 69 CV" />
        </Field>
        <Field label="Anno" style={{ flex: 2 }}>
          <Input value={value.year} onChangeText={(t) => set('year', t)} placeholder="2019" keyboardType="number-pad" maxLength={4} />
        </Field>
      </View>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Field label="Targa" style={{ flex: 1 }}>
          <Input value={value.plate} onChangeText={(t) => set('plate', t)} placeholder="AB 123 CD" autoCapitalize="characters" />
        </Field>
        <Field label="Chilometri attuali" style={{ flex: 1 }}>
          <Input value={value.km} onChangeText={(t) => set('km', t)} placeholder="45000" keyboardType="number-pad" />
        </Field>
      </View>

      <Field label="Numero di telaio (VIN)" icon="barcode">
        <Input value={value.vin} onChangeText={(t) => set('vin', t)} placeholder="Facoltativo" autoCapitalize="characters" />
      </Field>

      <Card style={{ gap: 14, backgroundColor: '#14110f' }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Icon name="calendar-sync" size={20} color={colors.tertiary} />
          <View style={{ flex: 1 }}>
            <T v="title">Storico scadenze</T>
            <T v="bodySm" c={colors.ink2}>
              {"Indica quando le hai fatte l'ultima volta: Carify calcola le prossime e ti avvisa di prenotare."}
            </T>
          </View>
        </View>
        <Field label="Prima immatricolazione" icon="card-account-details-outline" hint="Serve per la prima revisione (dopo 4 anni).">
          <OptionalDateField value={value.registrationDate} onChange={(d) => set('registrationDate', d)} />
        </Field>
        <Field label="Ultima revisione" icon="clipboard-check-outline" hint="Poi ogni 2 anni, entro la fine del mese.">
          <OptionalDateField value={value.history.ministeriale} onChange={(d) => set('history', { ...value.history, ministeriale: d })} />
        </Field>
        <Field label="Ultimo tagliando (data)" icon="wrench-outline">
          <OptionalDateField value={value.history.officina} onChange={(d) => set('history', { ...value.history, officina: d })} />
        </Field>
        <Field label="Tagliando ogni (mesi)" icon="timer-sand">
          <ChipSelect
            options={[
              { key: '12', label: '12 mesi' },
              { key: '24', label: '24 mesi' },
            ]}
            value={value.tagliandoMonths}
            onChange={(k) => set('tagliandoMonths', k)}
          />
        </Field>
        <Field label="Assicurazione: ultimo rinnovo" icon="shield-car">
          <OptionalDateField value={value.history.assicurazione} onChange={(d) => set('history', { ...value.history, assicurazione: d })} />
        </Field>
        <Field label="Durata polizza" icon="timer-sand">
          <ChipSelect
            options={[
              { key: '12', label: 'Annuale' },
              { key: '6', label: 'Semestrale' },
            ]}
            value={value.assicurazioneMonths}
            onChange={(k) => set('assicurazioneMonths', k)}
          />
        </Field>
        <Field label="Ultimo bollo pagato" icon="bank-outline" hint="Il bollo va rinnovato ogni anno entro la fine del mese.">
          <OptionalDateField value={value.history.tassa} onChange={(d) => set('history', { ...value.history, tassa: d })} />
        </Field>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Field label="Ultimo tagliando a" style={{ flex: 1 }}>
          <Input value={value.lastServiceKm} onChangeText={(t) => set('lastServiceKm', t)} placeholder={value.km || 'km'} keyboardType="number-pad" suffix="KM" />
        </Field>
        <Field label="Tagliando ogni" style={{ flex: 1 }}>
          <Input value={value.serviceIntervalKm} onChangeText={(t) => set('serviceIntervalKm', t)} keyboardType="number-pad" suffix="KM" />
        </Field>
      </View>

      <Field label="Budget annuo manutenzione" icon="cash" hint="Se lo imposti, Carify ti avvisa quando lo superi.">
        <Input value={value.budget} onChangeText={(t) => set('budget', t)} keyboardType="decimal-pad" prefix="€" placeholder="Facoltativo" />
      </Field>

      <Field label="Note" icon="note-text-outline">
        <Input value={value.notes} onChangeText={(t) => set('notes', t)} placeholder="Gomme, codice radio, officina di fiducia…" multiline />
      </Field>

      <FormError message={error ?? null} />
    </View>
  );
}

const styles = StyleSheet.create({
  photo: {
    height: 170,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    borderStyle: 'dashed',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoBadge: { position: 'absolute', right: 12, bottom: 12, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
