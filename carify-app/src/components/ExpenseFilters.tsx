import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Chip, Icon, pointer, T } from '@/components/ui';
import type { Expense } from '@/data/types';
import { EXPENSE_CAT_LABEL, expenseCategories, expenseYears, type ExpenseFilter, isFiltering, NO_FILTER } from '@/lib/expenseFilter';
import { euro } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { colors, radius } from '@/theme';

/**
 * Ricerca e filtri dello storico spese: testo libero (titolo, officina, importo, data),
 * categoria e periodo. Le chip compaiono solo se c'è qualcosa da scegliere.
 */
export function ExpenseFilters({
  expenses,
  filter,
  onChange,
  results,
}: {
  expenses: Expense[];
  filter: ExpenseFilter;
  onChange: (f: ExpenseFilter) => void;
  results: Expense[];
}) {
  const desktop = useDesktop();
  const [focus, setFocus] = useState(false);
  const cats = expenseCategories(expenses);
  const years = expenseYears(expenses);
  const set = (p: Partial<ExpenseFilter>) => onChange({ ...filter, ...p });
  const total = results.reduce((s, e) => s + e.amount, 0);

  const row = (children: ReactNode) =>
    desktop ? (
      <View style={styles.wrap}>{children}</View>
    ) : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {children}
      </ScrollView>
    );

  return (
    <View style={{ gap: 10 }}>
      <View style={[styles.search, desktop && styles.searchDesktop, focus && styles.searchFocus]}>
        <Icon name="magnify" size={18} />
        <TextInput
          value={filter.query}
          onChangeText={(query) => set({ query })}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholder="Cerca per titolo, officina, importo…"
          placeholderTextColor={colors.ink3}
          keyboardAppearance="dark"
          returnKeyType="search"
          accessibilityLabel="Cerca nelle spese"
          style={[styles.searchInput, { fontSize: desktop ? 14 : 16 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
        {filter.query !== '' && (
          <Pressable onPress={() => set({ query: '' })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cancella la ricerca" style={pointer}>
            <Icon name="close" size={18} />
          </Pressable>
        )}
      </View>

      {cats.length > 1 &&
        row(
          <>
            <Chip label="Tutte" active={filter.category === 'all'} onPress={() => set({ category: 'all' })} />
            {cats.map((c) => (
              <Chip key={c} label={EXPENSE_CAT_LABEL[c]} active={filter.category === c} onPress={() => set({ category: filter.category === c ? 'all' : c })} />
            ))}
          </>,
        )}

      {years.length > 1 &&
        row(
          <>
            <Chip label="Sempre" icon="calendar-range" active={filter.period === 'all'} onPress={() => set({ period: 'all' })} />
            <Chip label="Ultimi 12 mesi" active={filter.period === '12m'} onPress={() => set({ period: filter.period === '12m' ? 'all' : '12m' })} />
            {years.map((y) => (
              <Chip key={y} label={y} active={filter.period === y} onPress={() => set({ period: filter.period === y ? 'all' : y })} />
            ))}
          </>,
        )}

      {isFiltering(filter) && (
        <View style={styles.summary}>
          <T v="bodySm" c={colors.ink2} style={{ flex: 1 }}>
            {results.length === 1 ? '1 spesa' : `${results.length} spese`} · totale{' '}
            <T v="labelLg" c={colors.ink}>
              {euro(total)}
            </T>
          </T>
          <Pressable onPress={() => onChange(NO_FILTER)} hitSlop={8} accessibilityRole="button" style={pointer}>
            <T v="technical" c={colors.tertiary}>
              AZZERA FILTRI
            </T>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 14, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line },
  searchDesktop: { height: 40 },
  searchFocus: { borderColor: colors.primary },
  searchInput: { flex: 1, color: colors.ink, height: '100%' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
});
