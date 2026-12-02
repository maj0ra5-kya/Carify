import type { IconName } from '@/components/ui';
import type { Deadline, Expense, ServiceKind, Vehicle } from '@/data/types';
import { daysUntil, num } from './format';

/**
 * Scadenze periodiche calcolate automaticamente dallo storico del veicolo:
 * ultima volta fatta (inserita a mano o da una spesa registrata) + intervallo.
 */

export const SERVICE_KINDS: ServiceKind[] = ['ministeriale', 'officina', 'assicurazione', 'tassa'];

export const serviceMeta: Record<
  ServiceKind,
  { label: string; lastLabel: string; icon: IconName; action: 'appointment' | 'payment'; warnDays: number; category: Expense['category'] }
> = {
  ministeriale: { label: 'Revisione', lastLabel: 'Ultima revisione', icon: 'clipboard-check-outline', action: 'appointment', warnDays: 60, category: 'manutenzione' },
  officina: { label: 'Tagliando', lastLabel: 'Ultimo tagliando', icon: 'wrench-outline', action: 'appointment', warnDays: 30, category: 'manutenzione' },
  assicurazione: { label: 'Assicurazione', lastLabel: 'Ultimo rinnovo assicurazione', icon: 'shield-car', action: 'payment', warnDays: 30, category: 'assicurazione' },
  tassa: { label: 'Bollo', lastLabel: 'Ultimo bollo pagato', icon: 'bank-outline', action: 'payment', warnDays: 30, category: 'tasse' },
};

export const KM_WARN = 1500;

export type ObligationStatus = 'unknown' | 'ok' | 'due' | 'overdue';

export interface Obligation {
  kind: ServiceKind;
  vehicleId: string;
  lastDate?: string;
  lastKm?: number;
  dueDate?: string;
  dueKm?: number;
  daysLeft?: number;
  kmLeft?: number;
  status: ObligationStatus;
  /** appuntamento già fissato per questa scadenza */
  appointment?: Deadline;
  /** l'utente deve fare qualcosa: in scadenza/scaduta e nessun appuntamento fissato */
  needsAction: boolean;
  /** primo controllo di revisione calcolato dall'immatricolazione */
  firstRevision?: boolean;
}

function addMonths(iso: string, months: number, endOfMonth = false) {
  const d = new Date(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  if (endOfMonth) {
    d.setMonth(d.getMonth() + 1, 0); // ultimo giorno del mese
  } else {
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
  }
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

const maxDate = (a?: string, b?: string) => (!a ? b : !b ? a : a > b ? a : b);

export function intervalsOf(v: Vehicle) {
  return { tagliandoMonths: v.intervals?.tagliandoMonths ?? 12, assicurazioneMonths: v.intervals?.assicurazioneMonths ?? 12 };
}

export function computeObligations(v: Vehicle, expenses: Expense[], deadlines: Deadline[]): Obligation[] {
  const iv = intervalsOf(v);
  return SERVICE_KINDS.map((kind) => {
    const related = expenses.filter((e) => e.vehicleId === v.id && e.service === kind);
    let lastDate = v.history?.[kind];
    for (const e of related) lastDate = maxDate(lastDate, e.date);

    let lastKm: number | undefined;
    if (kind === 'officina') {
      lastKm = v.lastServiceKm;
      for (const e of related) if (e.km && e.km > (lastKm ?? 0)) lastKm = e.km;
    }

    let dueDate: string | undefined;
    let firstRevision = false;
    if (kind === 'ministeriale') {
      if (lastDate) dueDate = addMonths(lastDate, 24, true);
      else if (v.registrationDate) {
        dueDate = addMonths(v.registrationDate, 48, true);
        firstRevision = true;
      }
    } else if (kind === 'officina') {
      if (lastDate) dueDate = addMonths(lastDate, iv.tagliandoMonths);
    } else if (kind === 'assicurazione') {
      if (lastDate) dueDate = addMonths(lastDate, iv.assicurazioneMonths);
    } else if (kind === 'tassa') {
      if (lastDate) dueDate = addMonths(lastDate, 12, true);
    }

    const dueKm = kind === 'officina' && lastKm !== undefined && v.serviceIntervalKm ? lastKm + v.serviceIntervalKm : undefined;
    const daysLeft = dueDate ? daysUntil(dueDate) : undefined;
    const kmLeft = dueKm !== undefined ? dueKm - v.km : undefined;

    const meta = serviceMeta[kind];
    let status: ObligationStatus = 'unknown';
    if (daysLeft !== undefined || kmLeft !== undefined) {
      const overdue = (daysLeft !== undefined && daysLeft < 0) || (kmLeft !== undefined && kmLeft < 0);
      const due = (daysLeft !== undefined && daysLeft <= meta.warnDays) || (kmLeft !== undefined && kmLeft <= KM_WARN);
      status = overdue ? 'overdue' : due ? 'due' : 'ok';
    }

    const appointment = deadlines
      .filter((d) => !d.done && d.vehicleId === v.id && d.kind === kind)
      .sort((a, b) => a.date.localeCompare(b.date))[0];

    return {
      kind,
      vehicleId: v.id,
      lastDate,
      lastKm,
      dueDate,
      dueKm,
      daysLeft,
      kmLeft,
      status,
      appointment,
      needsAction: (status === 'due' || status === 'overdue') && !appointment,
      firstRevision,
    };
  });
}

/** Tutte le scadenze che richiedono un'azione, ordinate per urgenza */
export function actionItems(vehicles: Vehicle[], expenses: Expense[], deadlines: Deadline[]) {
  return vehicles
    .flatMap((v) => computeObligations(v, expenses, deadlines))
    .filter((o) => o.needsAction)
    .sort((a, b) => urgencyScore(a) - urgencyScore(b));
}

function urgencyScore(o: Obligation) {
  const byDays = o.daysLeft ?? 9999;
  const byKm = o.kmLeft !== undefined ? o.kmLeft / 50 : 9999; // ~50 km al giorno
  return Math.min(byDays, byKm);
}

/** Testo breve tipo "scade il 31/03/2027 · tra 45 giorni" */
export function obligationSummary(o: Obligation): string {
  const parts: string[] = [];
  if (o.daysLeft !== undefined) {
    if (o.daysLeft < 0) parts.push(`scaduta da ${-o.daysLeft} giorni`);
    else if (o.daysLeft === 0) parts.push('scade oggi');
    else parts.push(`tra ${o.daysLeft} giorni`);
  }
  if (o.kmLeft !== undefined) {
    parts.push(o.kmLeft < 0 ? `superati di ${num(-o.kmLeft)} km` : `tra ${num(o.kmLeft)} km`);
  }
  return parts.join(' · ');
}
