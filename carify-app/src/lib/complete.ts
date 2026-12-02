import type { Deadline } from '@/data/types';
import { confirm } from './confirm';
import { euro } from './format';
import { SERVICE_KINDS, serviceMeta } from './obligations';

type CompleteFn = (id: string, opts?: { amount?: number; registerExpense?: boolean }) => string | undefined;

/** Chiede conferma e segna l'appuntamento come eseguito (registra la spesa e aggiorna lo storico). */
export function confirmComplete(d: Deadline, complete: CompleteFn, onDone?: () => void) {
  const isService = (SERVICE_KINDS as string[]).includes(d.kind);
  const parts: string[] = [];
  if (d.amount > 0) parts.push(`Verrà registrata una spesa di ${euro(d.amount)}.`);
  if (isService) parts.push(`Da oggi Carify calcolerà la prossima scadenza (${serviceMeta[d.kind as keyof typeof serviceMeta].label.toLowerCase()}).`);
  confirm('Segnare come eseguito?', parts.join(' ') || d.title, 'Eseguito', () => {
    complete(d.id);
    onDone?.();
  });
}
