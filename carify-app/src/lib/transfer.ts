/**
 * Arrivo dei dati dal vecchio indirizzo (carify-app-7k3m.web.app): la pagina "Carify si è spostato" li consegna
 * al server e apre il nuovo indirizzo con ?trasloco=<codice>. Qui si ritirano (una volta sola) prima di caricare l'app.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { api } from './cloud';

const STATE_KEY = 'carify/state/v2';
const PHOTO_PREFIX = 'carify/photo/';

export type TransferResult = { moved: true; vehicles: number } | { moved: false; error?: string } | null;

/** Ritira il trasloco indicato nell'indirizzo, se c'è. null = nessun trasloco. */
export async function pickUpTransfer(): Promise<TransferResult> {
  if (Platform.OS !== 'web' || typeof location === 'undefined') return null;
  // index.html toglie il codice dall'indirizzo prima che parta l'app e lo lascia qui (vedi pwa/build.mjs)
  let code: string | null = null;
  try {
    code = sessionStorage.getItem('carify-trasloco');
    sessionStorage.removeItem('carify-trasloco');
  } catch {
    code = null;
  }
  if (!code) return null;
  try {
    const { state, photos } = await api<{ state: string; photos: Record<string, string> }>(`/api/transfer?code=${encodeURIComponent(code)}`);
    const incoming = JSON.parse(state) as { vehicles?: unknown[]; onboarded?: boolean };
    const current = await AsyncStorage.getItem(STATE_KEY);
    const hasData = !!current && /"vehicles":\[\{/.test(current);
    if (hasData && !globalThis.confirm?.('Su questo indirizzo ci sono già dei dati di Carify. Sostituirli con quelli arrivati dal vecchio indirizzo?')) {
      return { moved: false, error: 'kept' };
    }
    await AsyncStorage.multiSet([[STATE_KEY, state], ...Object.entries(photos).map(([name, data]) => [PHOTO_PREFIX + name, data] as [string, string])]);
    return { moved: true, vehicles: Array.isArray(incoming.vehicles) ? incoming.vehicles.length : 0 };
  } catch (e) {
    return { moved: false, error: (e as { code?: string })?.code ?? 'error' };
  }
}
