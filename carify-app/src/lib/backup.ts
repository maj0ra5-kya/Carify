/**
 * Backup per la versione web e l'app installata su iPhone (l'app per PC ha il suo, in desktop.ts).
 * Senza account i dati stanno solo in questo browser: togliendo Carify dalla Home si perdono.
 * Il backup è un file .json con veicoli, spese, scadenze e impostazioni (le foto non sono incluse).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { normalizeState } from '@/data/sync';
import { confirm, notify } from './confirm';
import { desktop } from './desktop';

/** Chiave con cui lo store salva i dati (src/data/store.tsx). */
const STORAGE_KEY = 'carify/state/v2';

export const webBackupAvailable = Platform.OS === 'web' && !desktop;

const today = () => new Date().toISOString().slice(0, 10);

export async function exportBackupWeb() {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    notify('Niente da salvare', 'Non ci sono ancora dati in Carify.');
    return;
  }
  const json = JSON.stringify({ app: 'carify', version: 1, exportedAt: new Date().toISOString(), state: JSON.parse(raw) }, null, 2);
  const name = `Carify-backup-${today()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  // iPhone: menu Condividi › "Salva su File" (o AirDrop, Mail…)
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup di Carify' });
      return;
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

/** Sceglie un file di backup e, dopo conferma, sostituisce i dati di questo dispositivo. */
export async function importBackupWeb() {
  const file = await pickFile();
  if (!file) return;
  let state;
  try {
    const parsed = JSON.parse(await file.text());
    const raw = parsed?.app === 'carify' && parsed.state ? parsed.state : parsed;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.vehicles)) throw new Error('formato');
    state = normalizeState(raw);
  } catch {
    notify('File non valido', 'Questo file non è un backup di Carify.');
    return;
  }
  confirm(
    'Ripristinare il backup?',
    `Il backup contiene ${state.vehicles.length} veicoli, ${state.expenses.length} spese e ${state.deadlines.length} scadenze. Sostituirà i dati attuali di questo dispositivo (con un account, anche quelli sincronizzati).`,
    'Ripristina',
    async () => {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      window.location.reload();
    },
    true,
  );
}
