import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { closeModal, ModalShell } from '@/components/ModalShell';
import { initialVehicleForm, toVehicleInput, VehicleForm } from '@/components/VehicleForm';
import { useStore } from '@/data/store';

export default function VehicleFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const store = useStore();
  const existing = store.vehicle(id);
  const [form, setForm] = useState(() => initialVehicleForm(existing));
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const input = toVehicleInput(form);
    if (typeof input === 'string') return setError(input);
    if (existing) {
      store.updateVehicle(existing.id, input);
      closeModal();
    } else {
      const newId = store.addVehicle(input);
      router.replace(`/veicolo/${newId}`);
    }
  };

  return (
    <ModalShell overline={existing ? 'MODIFICA VEICOLO' : 'GARAGE'} title={existing ? `${existing.brand} ${existing.model}` : 'Aggiungi un veicolo'} onSave={save}>
      <VehicleForm value={form} onChange={setForm} error={error} />
    </ModalShell>
  );
}
