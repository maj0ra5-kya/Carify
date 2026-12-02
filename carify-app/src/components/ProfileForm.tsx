import { Pressable, StyleSheet, View } from 'react-native';
import { Field, Input } from '@/components/form';
import { Avatar, Icon, T } from '@/components/ui';
import { pickPhoto } from '@/lib/photos';
import { colors } from '@/theme';

export interface ProfileFormState {
  name: string;
  email: string;
  phone: string;
  photo?: string;
}

export function ProfileForm({ value, onChange }: { value: ProfileFormState; onChange: (v: ProfileFormState) => void }) {
  const set = <K extends keyof ProfileFormState>(k: K, v: ProfileFormState[K]) => onChange({ ...value, [k]: v });
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pressable
          onPress={async () => {
            const p = await pickPhoto([1, 1]);
            if (p) set('photo', p);
          }}
        >
          <Avatar size={96} photo={value.photo ?? ''} name={value.name} />
          <View style={styles.edit}>
            <Icon name="camera-outline" size={16} color={colors.onPrimary} />
          </View>
        </Pressable>
        {value.photo ? (
          <Pressable onPress={() => set('photo', undefined)}>
            <T v="technical" c={colors.ink2}>
              RIMUOVI FOTO
            </T>
          </Pressable>
        ) : (
          <T v="bodySm" c={colors.ink2}>
            Tocca per scegliere una foto
          </T>
        )}
      </View>
      <Field label="Nome e cognome *" icon="account-outline">
        <Input value={value.name} onChangeText={(t) => set('name', t)} placeholder="Il tuo nome" autoCapitalize="words" textContentType="name" />
      </Field>
      <Field label="Email" icon="email-outline">
        <Input value={value.email} onChangeText={(t) => set('email', t)} placeholder="Facoltativa" keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
      </Field>
      <Field label="Telefono" icon="phone-outline">
        <Input value={value.phone} onChangeText={(t) => set('phone', t)} placeholder="Facoltativo" keyboardType="phone-pad" textContentType="telephoneNumber" />
      </Field>
    </View>
  );
}

const styles = StyleSheet.create({
  edit: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
});
