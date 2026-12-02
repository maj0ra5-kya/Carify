import type { IconName } from '@/components/ui';
import type { Deadline, DeadlineKind } from '@/data/types';
import { colors, Tone } from '@/theme';
import { daysUntil } from './format';

export const kindMeta: Record<DeadlineKind, { label: string; badge: string; tone: Tone; icon: IconName; defaultTitle: string; repeatMonths: number }> = {
  ministeriale: { label: 'Revisione', badge: 'REVISIONE', tone: 'primary', icon: 'clipboard-check-outline', defaultTitle: 'Revisione periodica', repeatMonths: 24 },
  assicurazione: { label: 'Assicurazione', badge: 'ASSICURAZ.', tone: 'tertiary', icon: 'shield-car', defaultTitle: 'Rinnovo assicurazione', repeatMonths: 12 },
  tassa: { label: 'Bollo', badge: 'BOLLO', tone: 'neutral', icon: 'bank-outline', defaultTitle: 'Pagamento bollo auto', repeatMonths: 12 },
  officina: { label: 'Tagliando', badge: 'OFFICINA', tone: 'neutral', icon: 'wrench-outline', defaultTitle: 'Tagliando', repeatMonths: 12 },
  gomme: { label: 'Gomme', badge: 'GOMME', tone: 'secondary', icon: 'tire', defaultTitle: 'Cambio gomme', repeatMonths: 6 },
  controllo: { label: 'Altro', badge: 'CONTROLLO', tone: 'tertiary', icon: 'oil-level', defaultTitle: 'Controllo', repeatMonths: 0 },
};

export const REPEAT_OPTIONS = [
  { key: '0', label: 'Mai' },
  { key: '6', label: '6 mesi' },
  { key: '12', label: '1 anno' },
  { key: '24', label: '2 anni' },
  { key: '48', label: '4 anni' },
] as const;

export const NOTIFY_OPTIONS = [
  { key: '1', label: '1 giorno' },
  { key: '7', label: '7 giorni' },
  { key: '15', label: '15 giorni' },
  { key: '30', label: '30 giorni' },
] as const;

/** Urgenza in base ai giorni mancanti */
export function urgency(d: Deadline): { label: string; tone: Tone; color: string; progress: number } {
  const days = daysUntil(d.date);
  const progress = Math.max(0.05, Math.min(1, 1 - days / 90));
  if (days < 0) return { label: 'SCADUTA', tone: 'primary', color: colors.primary, progress: 1 };
  if (days <= 30) return { label: 'URGENTE', tone: 'primary', color: colors.primary, progress };
  if (days <= 60) return { label: 'IMMINENTE', tone: 'primary', color: colors.primary, progress };
  if (days <= 90) return { label: 'IN ARRIVO', tone: 'secondary', color: colors.secondary, progress };
  return { label: 'PROGRAMMATA', tone: 'tertiary', color: colors.tertiary, progress };
}

export const REMINDER_WINDOW_DAYS = 120;
