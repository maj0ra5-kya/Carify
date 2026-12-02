import { router } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, CONTENT_MAX, IconButton, IconName, T } from '@/components/ui';
import { useDesktop } from '@/lib/layout';
import { colors } from '@/theme';

export const closeModal = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function ModalShell({
  overline,
  title,
  children,
  onSave,
  saveLabel = 'Salva',
  saveIcon = 'check',
  footerLeft,
  onCancel = closeModal,
  header,
}: {
  overline: string;
  title: string;
  children: ReactNode;
  onSave: () => void;
  saveLabel?: string;
  saveIcon?: IconName;
  footerLeft?: ReactNode;
  onCancel?: () => void;
  header?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();

  // PC: Esc chiude, Ctrl+Invio salva
  useEffect(() => {
    if (!desktop || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        onSave();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [desktop, onCancel, onSave]);

  if (desktop) {
    return (
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Chiudi" />
        <View style={styles.dialog}>
          <View style={styles.dialogHead}>
            <View style={{ flex: 1 }}>
              <T v="technical" c={colors.primaryLight}>
                {overline}
              </T>
              <T v="headlineMd" style={{ marginTop: 2 }}>
                {title}
              </T>
            </View>
            <IconButton name="close" label="Chiudi (Esc)" onPress={onCancel} />
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
            {header}
            {children}
          </ScrollView>
          <View style={styles.dialogFooter}>
            <View style={{ flex: 1 }}>{footerLeft}</View>
            <T v="bodySm" c={colors.ink3} style={{ marginRight: 6 }}>
              Ctrl+Invio
            </T>
            <Button label="Annulla" variant="secondary" onPress={onCancel} />
            <Button label={saveLabel} icon={saveIcon} onPress={onSave} style={{ minWidth: 110 }} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.grabber, Platform.OS !== 'ios' && { marginTop: insets.top + 8 }]} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {header}
        <View>
          <T v="technical" c={colors.primaryLight}>
            {overline}
          </T>
          <T v="headlineMd" style={{ marginTop: 4 }}>
            {title}
          </T>
        </View>
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.footerInner}>
          <View style={{ flex: 1 }}>{footerLeft}</View>
          <Button label="Annulla" variant="secondary" onPress={onCancel} />
          <Button label={saveLabel} icon={saveIcon} onPress={onSave} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.surface3, marginTop: 8 },
  footerInner: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: CONTENT_MAX - 32, alignSelf: 'center' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#100F0F',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  dialog: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '100%',
    backgroundColor: '#141212',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2f2a2b',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 16 },
  },
  dialogHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  dialogFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 24, paddingVertical: 14, backgroundColor: '#0f0e0e', borderTopWidth: 1, borderTopColor: colors.line },
});
