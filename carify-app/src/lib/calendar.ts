/**
 * Scadenze nel Calendario di Apple, Google o Outlook, in formato .ics (iCalendar):
 * - calendario sincronizzato: un calendario "Carify" a cui ci si iscrive una volta (webcal) e che si aggiorna da solo
 *   a ogni modifica, ospitato dal server di Carify su Vercel (push-server/api/calendar.js)
 * - file .ics da aprire o scaricare (PC e app nativa)
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { Deadline, Expense, Vehicle } from '@/data/types';
import { SERVER } from './cloud';
import { notify } from './confirm';
import { computeObligations, serviceMeta } from './obligations';

interface CalEvent {
  uid: string;
  title: string;
  description?: string;
  location?: string;
  /** appuntamento con ora (inizio e durata) oppure giornata intera */
  start: Date;
  durationMin?: number;
  allDay: boolean;
  /** TRIGGER degli avvisi, già in formato iCalendar (es. -P1D) */
  alarms: string[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const localStamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const dateStamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Le righe iCalendar non superano 75 byte: quelle lunghe continuano su righe che iniziano con uno spazio. */
function fold(line: string) {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** Avviso "N giorni prima alle 9:00" per un evento di giornata intera (che inizia a mezzanotte). */
const allDayAt9 = (daysBefore: number) => (daysBefore <= 0 ? 'PT9H' : `-P${daysBefore - 1}DT15H`);

function toIcs(events: CalEvent[], feed = false) {
  const now = utcStamp(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Carify//Scadenze//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Carify'];
  if (feed) {
    // il Calendario controlla gli aggiornamenti ogni ora
    lines.push('X-WR-CALDESC:Scadenze e appuntamenti dei tuoi veicoli', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', 'COLOR:crimson');
  }
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${now}`, `SUMMARY:${esc(e.title)}`);
    if (e.allDay) {
      const end = new Date(e.start);
      end.setDate(end.getDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${dateStamp(e.start)}`, `DTEND;VALUE=DATE:${dateStamp(end)}`, 'TRANSP:TRANSPARENT');
    } else {
      const end = new Date(e.start.getTime() + (e.durationMin || 60) * 60000);
      lines.push(`DTSTART:${localStamp(e.start)}`, `DTEND:${localStamp(end)}`);
    }
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    for (const t of Array.from(new Set(e.alarms))) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${t}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

const vehicleName = (v?: Vehicle) => (v ? `${v.brand} ${v.model}`.trim() : '');

function appointmentEvent(d: Deadline, vehicles: Vehicle[]): CalEvent {
  const v = vehicles.find((x) => x.id === d.vehicleId);
  const name = vehicleName(v);
  const details = [
    name && `Veicolo: ${name}${v?.plate ? ` (${v.plate})` : ''}`,
    d.provider && `Presso: ${d.provider}`,
    d.amount ? `Costo previsto: ${d.amount} €` : '',
    d.kmTarget ? `Entro ${d.kmTarget} km` : '',
    d.notes,
    d.checklist.length ? `Da fare:\n${d.checklist.map((c) => `- ${c.title}`).join('\n')}` : '',
  ].filter(Boolean);
  return {
    uid: `carify-appuntamento-${d.id}@carify.app`,
    title: name ? `${d.title} · ${name}` : d.title,
    description: details.join('\n'),
    location: d.address || d.provider || undefined,
    start: new Date(d.date),
    durationMin: d.durationMin || 60,
    allDay: false,
    alarms: [d.notifyDaysBefore > 1 ? `-P${d.notifyDaysBefore}D` : '', '-P1D', '-PT1H'].filter(Boolean),
  };
}

/** Tutte le scadenze future: appuntamenti fissati e scadenze calcolate (revisione, tagliando, assicurazione, bollo). */
export function allDeadlinesIcs(deadlines: Deadline[], vehicles: Vehicle[], expenses: Expense[], feed = false) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events: CalEvent[] = deadlines.filter((d) => !d.done && new Date(d.date) >= today).map((d) => appointmentEvent(d, vehicles));
  for (const v of vehicles) {
    for (const o of computeObligations(v, expenses, deadlines)) {
      if (!o.dueDate || o.appointment || new Date(o.dueDate) < today) continue;
      const meta = serviceMeta[o.kind];
      const verb = meta.action === 'appointment' ? 'Fissa un appuntamento' : 'Ricordati di pagarlo';
      events.push({
        uid: `carify-${o.kind}-${v.id}@carify.app`,
        title: `${meta.label} ${vehicleName(v)}`,
        description: `Scadenza calcolata da Carify${v.plate ? ` per ${v.plate}` : ''}. ${verb}.`,
        start: new Date(o.dueDate),
        allDay: true,
        alarms: [allDayAt9(meta.warnDays), allDayAt9(14), allDayAt9(3), allDayAt9(0)],
      });
    }
  }
  return { ics: toIcs(events.sort((a, b) => a.start.getTime() - b.start.getTime()), feed), count: events.length };
}

export function deadlineIcs(d: Deadline, vehicles: Vehicle[]) {
  return toIcs([appointmentEvent(d, vehicles)]);
}

/**
 * Apre il file nel Calendario:
 * - iPhone (web/app installata): Safari mostra il riquadro "Aggiungi al Calendario"
 * - PC: scarica il file, che si apre con Calendario / Outlook
 * - app nativa: menu di condivisione del file
 */
export async function openInCalendar(ics: string, fileName: string) {
  const name = fileName.endsWith('.ics') ? fileName : `${fileName}.ics`;
  if (Platform.OS === 'web') {
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) {
      // nell'app installata una nuova finestra si apre sopra Carify (con "Fine" per tornare)
      if (!window.open(url, '_blank')) window.location.assign(url);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(ics);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics', dialogTitle: 'Aggiungi al Calendario' });
}

// ---------- calendario sincronizzato (iscrizione webcal) ----------

/** Server di Carify su Vercel (push-server/): gli indirizzi dei calendari restano sempre completi. */
export const CALENDAR_SERVER = SERVER;
const FEED_KEY = 'carify/calendar/feed';
const FEED_LAST_KEY = 'carify/calendar/last';

/** Su iPhone/iPad nel browser o nell'app installata un file .ics creato dall'app non si può aprire: si usa solo il calendario sincronizzato. */
const iosWeb =
  Platform.OS === 'web' &&
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Il singolo appuntamento si può aprire come file .ics (PC, app nativa). */
export const canOpenIcsFile = !iosWeb;

export const feedHttpsUrl = (id: string) => `${CALENDAR_SERVER}/cal/${id}.ics`;
export const feedWebcalUrl = (id: string) => feedHttpsUrl(id).replace(/^https:/, 'webcal:');

export async function calendarFeedId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(FEED_KEY);
  } catch {
    return null;
  }
}

function newFeedId() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function uploadFeed(id: string, ics: string | null) {
  const res = await fetch(`${CALENDAR_SERVER}/api/calendar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ics }),
  });
  if (!res.ok) throw new Error(`calendar ${res.status}`);
}

/** Aggiorna il calendario sincronizzato (se collegato) dopo ogni modifica di scadenze, veicoli o spese. */
export async function syncCalendarFeed(deadlines: Deadline[], vehicles: Vehicle[], expenses: Expense[]) {
  const id = await calendarFeedId();
  if (!id) return;
  try {
    const { ics } = allDeadlinesIcs(deadlines, vehicles, expenses, true);
    // DTSTAMP cambia a ogni calcolo: non conta per capire se il calendario è cambiato
    const fingerprint = `${id}|${ics.replace(/^DTSTAMP:.*$/gm, '')}`;
    if ((await AsyncStorage.getItem(FEED_LAST_KEY)) === fingerprint) return;
    await uploadFeed(id, ics);
    await AsyncStorage.setItem(FEED_LAST_KEY, fingerprint);
  } catch {
    // si riprova alla prossima modifica o apertura
  }
}

/**
 * Crea (o riprende) il calendario sincronizzato, lo carica sul server e apre l'iscrizione nel Calendario.
 * Ritorna l'indirizzo del calendario, o null se non è stato possibile crearlo.
 */
export async function linkCalendar(deadlines: Deadline[], vehicles: Vehicle[], expenses: Expense[]): Promise<string | null> {
  let id = await calendarFeedId();
  if (!id) id = newFeedId();
  try {
    await uploadFeed(id, allDeadlinesIcs(deadlines, vehicles, expenses, true).ics);
  } catch {
    notify('Calendario non disponibile', 'Serve una connessione a Internet per collegare il Calendario. Riprova tra poco.');
    return null;
  }
  await AsyncStorage.setItem(FEED_KEY, id);
  await AsyncStorage.removeItem(FEED_LAST_KEY);
  const url = feedWebcalUrl(id);
  if (Platform.OS === 'web') window.location.href = url;
  else await Linking.openURL(url);
  return url;
}

/** Scollega: il calendario viene cancellato dal server (nel Calendario resta da eliminare l'iscrizione). */
export async function unlinkCalendar() {
  const id = await calendarFeedId();
  if (!id) return;
  try {
    await uploadFeed(id, null);
  } catch {
    // il server lo elimina comunque: senza dati il calendario resta vuoto
  }
  await AsyncStorage.multiRemove([FEED_KEY, FEED_LAST_KEY]);
}
