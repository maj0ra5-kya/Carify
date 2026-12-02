const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const DAYS_SHORT = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'];

const pad = (n: number) => String(n).padStart(2, '0');

function groupThousands(int: string) {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 1234.5 -> "1.234,50 €" */
export function euro(n: number, decimals = 2) {
  const [int, dec] = Math.abs(n).toFixed(decimals).split('.');
  const s = groupThousands(int) + (dec ? ',' + dec : '');
  return (n < 0 ? '-' : '') + s + ' €';
}

/** 74500 -> "74.500" */
export function num(n: number) {
  return groupThousands(String(Math.round(n)));
}

export function parseDate(iso: string) {
  return new Date(iso);
}

/** "15/01/2027" */
export function dmy(iso: string) {
  const d = parseDate(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "15/01/27" */
export function dmyShort(iso: string) {
  const d = parseDate(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`;
}

/** "15 Gen 2027" */
export function longDate(iso: string) {
  const d = parseDate(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function monthYear(d: Date) {
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function hhmm(iso: string) {
  const d = parseDate(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function dayShort(d: Date) {
  return DAYS_SHORT[d.getDay()];
}

export function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

export function daysUntil(iso: string, from = new Date()) {
  const ms = startOfDay(parseDate(iso)).getTime() - startOfDay(from).getTime();
  return Math.round(ms / 86400000);
}

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function duration(min: number) {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function relativeDays(days: number) {
  if (days < 0) return `Scaduta da ${-days} giorni`;
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Domani';
  return `Tra ${days} giorni`;
}

/** Accept "15/01/2027" or ISO; returns ISO or null */
export function parseItalianDate(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 9, 0);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function todayItalian() {
  return dmy(new Date().toISOString());
}
