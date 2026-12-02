import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Deadline, Expense, Vehicle } from '@/data/types';
import { desktop } from './desktop';
import { longDate } from './format';
import { syncCalendarFeed } from './calendar';
import { computeObligations, serviceMeta } from './obligations';
import { pushCapable, sendTestPush, syncPush, TestPushResult } from './push';

let handlerSet = false;

function ensureHandler() {
  if (handlerSet || Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  handlerSet = true;
}

/** Notifiche disponibili: iPhone/Android, app per PC (notifiche di Windows) o web installata con push. */
export const notificationsSupported = Platform.OS !== 'web' || !!desktop || pushCapable;

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if ((!desktop && !pushCapable) || typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    return (await Notification.requestPermission()) === 'granted';
  }
  ensureHandler();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

function at9(base: Date, daysBefore: number) {
  const when = new Date(base);
  when.setDate(when.getDate() - daysBefore);
  when.setHours(9, 0, 0, 0);
  return when;
}

interface Job {
  key: string;
  when: Date;
  title: string;
  body: string;
  data: Record<string, string>;
  /** Pagina da aprire toccando la notifica (web) */
  url: string;
}

/**
 * - appuntamenti fissati: X giorni prima, il giorno prima e il giorno stesso
 * - scadenze calcolate senza appuntamento: avviso a ridosso della scadenza per ricordare di prenotare / pagare
 */
function buildJobs(deadlines: Deadline[], vehicles: Vehicle[], expenses: Expense[]): Job[] {
  const jobs: Job[] = [];

  // 1) appuntamenti
  for (const d of deadlines) {
    if (d.done) continue;
    const v = vehicles.find((x) => x.id === d.vehicleId);
    const label = v ? `${v.brand} ${v.model}` : '';
    const due = new Date(d.date);
    for (const days of Array.from(new Set([d.notifyDaysBefore, 1, 0]))) {
      jobs.push({
        key: `d:${d.id}:${d.date}:${days}`,
        when: at9(due, days),
        title: days === 0 ? `Oggi: ${d.title}` : `${d.title} tra ${days} ${days === 1 ? 'giorno' : 'giorni'}`,
        body: `${label}${label ? ' · ' : ''}${longDate(d.date)}`,
        data: { deadlineId: d.id },
        url: `/intervento/${d.id}`,
      });
    }
  }

  // 2) scadenze calcolate senza appuntamento
  for (const v of vehicles) {
    for (const o of computeObligations(v, expenses, deadlines)) {
      if (!o.dueDate || o.appointment) continue;
      const meta = serviceMeta[o.kind];
      const due = new Date(o.dueDate);
      const verb = meta.action === 'appointment' ? 'Fissa un appuntamento' : 'Ricordati di pagarlo';
      for (const days of Array.from(new Set([meta.warnDays, 14, 3]))) {
        jobs.push({
          key: `o:${v.id}:${o.kind}:${o.dueDate}:${days}`,
          when: at9(due, days),
          title: `${meta.label} ${v.brand} ${v.model} in scadenza`,
          body: `Scade il ${longDate(o.dueDate)}. ${verb}.`,
          data: { vehicleId: v.id, kind: o.kind },
          url: `/veicolo/${v.id}`,
        });
      }
      jobs.push({
        key: `o:${v.id}:${o.kind}:${o.dueDate}:late`,
        when: at9(due, -1),
        title: `${meta.label} ${v.brand} ${v.model} scaduta`,
        body: `Era in scadenza il ${longDate(o.dueDate)}. Se l'hai già fatta, registrala in Carify.`,
        data: { vehicleId: v.id, kind: o.kind },
        url: `/veicolo/${v.id}`,
      });
    }
  }
  return jobs;
}

const toPushJobs = (jobs: Job[]) => jobs.map((j) => ({ key: j.key, when: j.when.getTime(), title: j.title, body: j.body, url: j.url }));

/** Notifica di prova della versione web installata (pulsante in Profilo). */
export function sendTestNotification(deadlines: Deadline[], vehicles: Vehicle[], expenses: Expense[]): Promise<TestPushResult> {
  return sendTestPush(toPushJobs(buildJobs(deadlines, vehicles, expenses)));
}

/** Riprogramma tutti i promemoria locali. */
export async function rescheduleReminders(deadlines: Deadline[], vehicles: Vehicle[], expenses: Expense[], enabled: boolean) {
  // il calendario sincronizzato segue ogni modifica, anche con le notifiche spente
  syncCalendarFeed(deadlines, vehicles, expenses);
  if (Platform.OS === 'web') {
    if (desktop) scheduleDesktop(enabled ? buildJobs(deadlines, vehicles, expenses) : []);
    else if (pushCapable) {
      const jobs = enabled ? buildJobs(deadlines, vehicles, expenses) : [];
      await syncPush(toPushJobs(jobs), enabled);
    }
    return;
  }
  ensureHandler();
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!enabled) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    const now = Date.now();
    // iOS consente al massimo 64 notifiche programmate: tieni le più vicine
    const upcoming = buildJobs(deadlines, vehicles, expenses)
      .filter((j) => j.when.getTime() > now)
      .sort((a, b) => a.when.getTime() - b.when.getTime())
      .slice(0, 60);
    for (const j of upcoming) {
      await Notifications.scheduleNotificationAsync({
        content: { title: j.title, body: j.body, data: j.data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: j.when },
      });
    }
  } catch {
    // le notifiche non sono indispensabili: ignora errori
  }
}

// ---------- App per PC: notifiche di Windows mentre Carify è aperta ----------

const SHOWN_KEY = 'carify/desktop/shown-reminders';
const MAX_TIMEOUT = 2 ** 31 - 1; // ~24,8 giorni, limite di setTimeout
let timers: ReturnType<typeof setTimeout>[] = [];

function shownKeys(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function markShown(key: string) {
  const s = shownKeys();
  s.add(key);
  localStorage.setItem(SHOWN_KEY, JSON.stringify(Array.from(s).slice(-500)));
}

function show(j: Job) {
  if (shownKeys().has(j.key)) return;
  markShown(j.key);
  try {
    const n = new Notification(j.title, { body: j.body, tag: j.key });
    n.onclick = () => desktop?.focus();
  } catch {
    // ignora
  }
}

function scheduleDesktop(jobs: Job[]) {
  timers.forEach(clearTimeout);
  timers = [];
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const now = Date.now();
  const shown = shownKeys();
  // promemoria persi mentre il PC era spento o Carify chiusa (ultimi 3 giorni): mostra i più recenti
  const missed = jobs
    .filter((j) => j.when.getTime() <= now && now - j.when.getTime() < 3 * 86400000 && !shown.has(j.key))
    .sort((a, b) => b.when.getTime() - a.when.getTime());
  missed.slice(0, 3).forEach(show);
  missed.slice(3).forEach((j) => markShown(j.key));
  for (const j of jobs) {
    const delay = j.when.getTime() - now;
    if (delay > 0 && delay < MAX_TIMEOUT) timers.push(setTimeout(() => show(j), delay));
  }
}
