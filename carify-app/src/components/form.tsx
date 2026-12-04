import DateTimePicker from '@react-native-community/datetimepicker';
import { ReactNode, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { Chip, Icon, IconName, isHovered, sentence, T, tap } from '@/components/ui';
import { useDesktop } from '@/lib/layout';
import { dmy, hhmm } from '@/lib/format';
import { colors, radius } from '@/theme';

export function Field({ label, icon, hint, children, style }: { label: string; icon?: IconName; hint?: string; children: ReactNode; style?: object }) {
  const desktop = useDesktop();
  return (
    <View style={[{ gap: desktop ? 6 : 8 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon && !desktop && <Icon name={icon} size={14} color={colors.primaryLight} />}
        {desktop ? (
          <T v="labelLg" c={colors.ink2}>
            {sentence(label)}
          </T>
        ) : (
          <T v="technical" c={colors.ink}>
            {label}
          </T>
        )}
      </View>
      {children}
      {hint && (
        <T v="bodySm" c={colors.ink2}>
          {hint}
        </T>
      )}
    </View>
  );
}

export function Input({ prefix, suffix, multiline, style, ...props }: TextInputProps & { prefix?: string; suffix?: string }) {
  const [focus, setFocus] = useState(false);
  const desktop = useDesktop();
  return (
    <View style={[styles.input, desktop && styles.inputDesktop, multiline && { height: 96, alignItems: 'flex-start', paddingTop: 12 }, focus && (desktop ? styles.inputFocusDesktop : styles.inputFocus)]}>
      {prefix && (
        <T v="title" c={colors.primaryLight}>
          {prefix}
        </T>
      )}
      <TextInput
        {...props}
        multiline={multiline}
        onFocus={(e) => {
          setFocus(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={colors.ink3}
        selectionColor={colors.primary}
        keyboardAppearance="dark"
        style={[
          { flex: 1, color: colors.ink, fontSize: desktop ? 14 : 16, height: multiline ? '100%' : undefined, textAlignVertical: multiline ? 'top' : 'center' },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
          style,
        ]}
      />
      {suffix && (
        <View style={styles.suffix}>
          <T v="technical" c={colors.ink2}>
            {suffix}
          </T>
        </View>
      )}
    </View>
  );
}

/** Numero con virgola italiana -> number */
export function parseAmount(s: string) {
  return Number(s.replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0;
}
export function parseInteger(s: string) {
  return Number(s.replace(/\D/g, '')) || 0;
}
export function amountText(n?: number) {
  return n ? String(n).replace('.', ',') : '';
}

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Valore per <input type="date|time">: "2026-12-04" o "09:30" (ora locale) */
const inputValue = (d: Date, mode: 'date' | 'time') =>
  mode === 'date' ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/**
 * Web, PWA e PC: un campo <input type="date|time"> invisibile steso sopra il riquadro. Toccandolo si apre il
 * selettore del sistema (rotelle su iPhone, calendario su PC); il riquadro mostra la data in italiano.
 */
function WebPicker({ value, mode, onPick, children }: { value?: Date; mode: 'date' | 'time'; onPick: (d: Date) => void; children: ReactNode }) {
  const desktop = useDesktop();
  const [focus, setFocus] = useState(false);
  const base = value ?? new Date();
  return (
    <View style={[styles.input, desktop && styles.inputDesktop, focus && (desktop ? styles.inputFocusDesktop : styles.inputFocus), { position: 'relative' }]}>
      {children}
      <input
        type={mode}
        value={value ? inputValue(value, mode) : ''}
        aria-label={mode === 'date' ? 'Scegli la data' : "Scegli l'ora"}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onClick={(e) => {
          // sul PC il calendario si apre solo cliccando l'icona: showPicker lo apre da tutto il riquadro
          try {
            (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
          } catch {
            // già aperto o non supportato: resta il comportamento normale del campo
          }
        }}
        onChange={(e) => {
          const t = e.currentTarget.value;
          if (!t) return; // "Cancella" nel selettore: la data resta quella di prima
          const d = new Date(base);
          if (mode === 'date') {
            const [y, m, day] = t.split('-').map(Number);
            d.setFullYear(y, m - 1, day);
            if (!value) d.setHours(9, 0, 0, 0);
          } else {
            const [h, min] = t.split(':').map(Number);
            d.setHours(h, min, 0, 0);
          }
          if (!isNaN(d.getTime())) {
            tap();
            onPick(d);
          }
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          margin: 0,
          padding: 0,
          border: 0,
          opacity: 0,
          cursor: 'pointer',
          fontSize: 16, // sotto i 16px Safari su iPhone ingrandisce la pagina
          colorScheme: 'dark',
          boxSizing: 'border-box',
        }}
      />
    </View>
  );
}

/** Selettore data/ora: picker nativo su iPhone, selettore del browser su web e PC. */
export function DateField({ value, onChange, mode = 'date' }: { value: Date; onChange: (d: Date) => void; mode?: 'date' | 'time' }) {
  const [androidOpen, setAndroidOpen] = useState(false);

  if (Platform.OS === 'web') {
    return (
      <WebPicker value={value} mode={mode} onPick={onChange}>
        <T v="body" style={{ flex: 1 }}>
          {mode === 'date' ? dmy(value.toISOString()) : hhmm(value.toISOString())}
        </T>
        <Icon name={mode === 'date' ? 'calendar-month-outline' : 'clock-outline'} size={18} color={colors.primaryLight} />
      </WebPicker>
    );
  }

  if (Platform.OS === 'android') {
    return (
      <>
        <Pressable onPress={() => setAndroidOpen(true)} style={styles.input}>
          <Icon name={mode === 'date' ? 'calendar' : 'clock-outline'} size={18} color={colors.primaryLight} />
          <T v="body">{mode === 'date' ? dmy(value.toISOString()) : hhmm(value.toISOString())}</T>
        </Pressable>
        {androidOpen && (
          <DateTimePicker
            value={value}
            mode={mode}
            is24Hour
            onChange={(_, d) => {
              setAndroidOpen(false);
              if (d) onChange(d);
            }}
          />
        )}
      </>
    );
  }

  return (
    <View style={[styles.input, { justifyContent: 'space-between' }]}>
      <Icon name={mode === 'date' ? 'calendar' : 'clock-outline'} size={18} color={colors.primaryLight} />
      <DateTimePicker
        value={value}
        mode={mode}
        display="compact"
        locale="it-IT"
        themeVariant="dark"
        accentColor={colors.primary}
        onChange={(_, d) => d && onChange(d)}
      />
    </View>
  );
}

/** Data facoltativa: "Non impostata" finché l'utente non la sceglie */
export function OptionalDateField({ value, onChange, placeholder = 'Non impostata' }: { value?: string; onChange: (iso?: string) => void; placeholder?: string }) {
  if (!value && Platform.OS === 'web') {
    return (
      <WebPicker mode="date" onPick={(d) => onChange(d.toISOString())}>
        <T v="body" c={colors.ink3} style={{ flex: 1 }}>
          {placeholder}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="calendar-plus" size={18} color={colors.primaryLight} />
          <T v="technical" c={colors.primaryLight}>
            IMPOSTA
          </T>
        </View>
      </WebPicker>
    );
  }
  if (!value) {
    return (
      <Pressable
        onPress={() => {
          tap();
          const d = new Date();
          d.setHours(9, 0, 0, 0);
          onChange(d.toISOString());
        }}
        style={[styles.input, { justifyContent: 'space-between' }]}
      >
        <T v="body" c={colors.ink3}>
          {placeholder}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="calendar-plus" size={18} color={colors.primaryLight} />
          <T v="technical" c={colors.primaryLight}>
            IMPOSTA
          </T>
        </View>
      </Pressable>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <DateField value={new Date(value)} onChange={(d) => onChange(d.toISOString())} />
      </View>
      <Pressable onPress={() => onChange(undefined)} hitSlop={8} style={styles.clear}>
        <Icon name="close" size={18} />
      </Pressable>
    </View>
  );
}

export function ChipSelect<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
      {options.map((o) => (
        <Chip key={o.key} label={o.label} active={o.key === value} onPress={() => onChange(o.key)} />
      ))}
    </ScrollView>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string; icon: IconName }[]; value: K; onChange: (k: K) => void }) {
  const desktop = useDesktop();
  return (
    <View style={[styles.segment, desktop && { borderRadius: 8, padding: 3, alignSelf: 'flex-start', minWidth: 360 }]}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              tap();
              onChange(o.key);
            }}
            style={(st) => [styles.seg, desktop && { height: 32, borderRadius: 6, paddingHorizontal: 14 }, !active && desktop && isHovered(st) && { backgroundColor: colors.surface2 }, active && styles.segActive]}
          >
            <Icon name={o.icon} size={desktop ? 16 : 18} color={active ? colors.onPrimary : colors.ink} />
            <T v="labelLg" c={active ? colors.onPrimary : colors.ink}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.error}>
      <Icon name="alert-circle-outline" size={18} color={colors.danger} />
      <T v="bodySm" c={colors.danger} style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  inputFocus: { borderColor: colors.primary },
  inputDesktop: { minHeight: 36, borderRadius: 6, paddingHorizontal: 10, backgroundColor: '#1a1818', borderBottomWidth: 1, borderBottomColor: '#4a4344' },
  inputFocusDesktop: { borderColor: colors.line, borderBottomWidth: 2, borderBottomColor: colors.primary, backgroundColor: '#121010' },
  clear: { width: 44, height: 52, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  suffix: { backgroundColor: colors.surface3, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
  segment: { flexDirection: 'row', gap: 6, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 4, borderWidth: 1, borderColor: colors.line },
  seg: { flex: 1, height: 42, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  segActive: { backgroundColor: colors.primary },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#2A1214', borderRadius: radius.lg, padding: 12 },
});
