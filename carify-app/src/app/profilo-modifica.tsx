import { useState } from 'react';
import { FormError } from '@/components/form';
import { closeModal, ModalShell } from '@/components/ModalShell';
import { ProfileForm, ProfileFormState } from '@/components/ProfileForm';
import { useStore } from '@/data/store';
import { deletePhoto } from '@/lib/photos';

export default function EditProfileScreen() {
  const store = useStore();
  const [form, setForm] = useState<ProfileFormState>({ name: store.profile.name, email: store.profile.email, phone: store.profile.phone, photo: store.profile.photo });
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!form.name.trim()) return setError('Inserisci il tuo nome.');
    if (store.profile.photo && store.profile.photo !== form.photo) deletePhoto(store.profile.photo);
    store.updateProfile({ name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), photo: form.photo });
    closeModal();
  };

  return (
    <ModalShell overline="PROFILO" title="Dati personali" onSave={save}>
      <ProfileForm value={form} onChange={setForm} />
      <FormError message={error} />
    </ModalShell>
  );
}
