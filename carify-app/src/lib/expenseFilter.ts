import type { Expense, ExpenseCategory } from '@/data/types';

export const EXPENSE_CAT_LABEL: Record<ExpenseCategory, string> = {
  manutenzione: 'Manutenzione',
  carburante: 'Carburante',
  assicurazione: 'Assicurazione',
  tasse: 'Tasse / bollo',
  altro: 'Altro',
};

/** "all", "12m" (ultimi 12 mesi) oppure un anno ("2025") */
export type ExpensePeriod = string;

export interface ExpenseFilter {
  query: string;
  category: ExpenseCategory | 'all';
  period: ExpensePeriod;
}

export const NO_FILTER: ExpenseFilter = { query: '', category: 'all', period: 'all' };

export const isFiltering = (f: ExpenseFilter) => f.query.trim() !== '' || f.category !== 'all' || f.period !== 'all';

/** minuscolo e senza accenti: "Revisione Ministeriale" e "revisióne" si trovano allo stesso modo */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Testo in cui cercare: titolo, officina, categoria, importo (120 / 120,50) e data (03/2025, 2025) */
function haystack(e: Expense) {
  const [y, m, d] = e.date.slice(0, 10).split('-');
  const amount = e.amount.toFixed(2).replace('.', ',');
  return norm([e.title, e.provider, EXPENSE_CAT_LABEL[e.category], amount, amount.replace(/,00$/, ''), `${d}/${m}/${y}`].join(' '));
}

function inPeriod(e: Expense, period: ExpensePeriod, now: Date) {
  if (period === 'all') return true;
  if (period === '12m') {
    const from = new Date(now);
    from.setFullYear(from.getFullYear() - 1);
    return new Date(e.date) >= from;
  }
  return e.date.startsWith(period);
}

export function filterExpenses(expenses: Expense[], f: ExpenseFilter, now = new Date()) {
  const words = norm(f.query).split(/\s+/).filter(Boolean);
  return expenses.filter((e) => {
    if (f.category !== 'all' && e.category !== f.category) return false;
    if (!inPeriod(e, f.period, now)) return false;
    if (words.length === 0) return true;
    const text = haystack(e);
    return words.every((w) => text.includes(w));
  });
}

/** Anni in cui ci sono spese, dal più recente */
export function expenseYears(expenses: Expense[]) {
  return [...new Set(expenses.map((e) => e.date.slice(0, 4)))].sort((a, b) => b.localeCompare(a));
}

/** Categorie presenti, nell'ordine standard */
export function expenseCategories(expenses: Expense[]) {
  const present = new Set(expenses.map((e) => e.category));
  return (Object.keys(EXPENSE_CAT_LABEL) as ExpenseCategory[]).filter((c) => present.has(c));
}
