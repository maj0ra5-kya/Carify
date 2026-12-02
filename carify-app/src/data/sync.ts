import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState as RNAppState, Platform } from 'react-native';
import { api, CloudError, cloudErrorMessage, isOfflineError } from '@/lib/cloud';
import { hasPhoto, isPhotoName, readPhotoData, savePhotoData, setPhotoDeleteHandler } from '@/lib/photos';
import { emptyState } from './seed';
import type { AppState } from './types';

/**
 * Sincronizzazione con l'account sul server di Carify (push-server/api/sync.js e photos.js).
 *
 * GET/PUT /api/sync     { data: JSON di AppState, rev }  (la scrittura riesce solo sulla revisione attesa)
 * /api/photos?name=     { data: data URL JPEG }
 *
 * Ogni dispositivo tiene i dati anche in locale (funziona offline) e ricorda l'ultima versione
 * sincronizzata ("base"). Quando arriva una versione nuova dal cloud, le modifiche fatte qui e quelle
 * fatte altrove vengono unite elemento per elemento (veicoli, spese, appuntamenti...) rispetto alla base.
 * Le scritture usano una transazione sul numero di revisione: se nel frattempo un altro dispositivo
 * ha salvato, prima si unisce e poi si riprova.
 */

export type SyncStatus = 'off' | 'loading' | 'syncing' | 'synced' | 'offline' | 'error';
export interface SyncInfo {
  status: SyncStatus;
  lastSync?: string;
  error?: string;
}

const META_KEY = 'carify/sync/v1';

interface Meta {
  uid: string;
  /** revisione del cloud su cui si basano i dati locali (0 = mai sincronizzato su questo dispositivo) */
  rev: number;
  /** JSON dell'ultima versione sincronizzata ('' = nessuna) */
  base: string;
  /** foto già caricate nel cloud */
  uploaded: string[];
  lastSync?: string;
}

type Obj = Record<string, unknown>;

/** JSON con le chiavi in ordine: due oggetti uguali danno sempre la stessa stringa */
export function stable(v: unknown): string {
  if (v === undefined) return '~';
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.keys(val as Obj)
          .sort()
          .reduce<Obj>((o, k) => {
            o[k] = (val as Obj)[k];
            return o;
          }, {})
      : val,
  );
}

export function normalizeState(raw: unknown): AppState {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppState>;
  const arr = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
  return {
    ...emptyState,
    ...saved,
    vehicles: arr(saved.vehicles),
    expenses: arr(saved.expenses),
    deadlines: arr(saved.deadlines),
    activity: arr(saved.activity),
    readReminders: arr(saved.readReminders),
    settings: { ...emptyState.settings, ...saved.settings },
    profile: { ...emptyState.profile, ...saved.profile },
  };
}

/** Dati "vuoti" di un dispositivo appena installato: non vanno caricati su un account */
const isPristine = (s: AppState) => !s.onboarded && !s.vehicles.length && !s.expenses.length && !s.deadlines.length;

/**
 * Unione a tre vie: per ogni elemento vince la parte che lo ha modificato rispetto alla base;
 * se l'hanno modificato entrambe vince `prefer`.
 */
export function merge3(base: AppState, local: AppState, remote: AppState, prefer: 'local' | 'remote'): AppState {
  const pick = <T,>(b: T, l: T, r: T): T => {
    const lk = stable(l);
    const rk = stable(r);
    if (lk === rk) return l;
    const bk = stable(b);
    if (lk === bk) return r;
    if (rk === bk) return l;
    return prefer === 'local' ? l : r;
  };
  const fields = <T extends object>(b: T, l: T, r: T): T => {
    const out: Obj = {};
    const keys = new Set([...Object.keys(l), ...Object.keys(r)]);
    for (const k of keys) {
      const v = pick((b as Obj)?.[k], (l as Obj)[k], (r as Obj)[k]);
      if (v !== undefined) out[k] = v;
    }
    return out as T;
  };
  const list = <T extends { id: string }>(b: T[], l: T[], r: T[], newFirst: boolean): T[] => {
    const bm = new Map(b.map((x) => [x.id, x]));
    const lm = new Map(l.map((x) => [x.id, x]));
    const rm = new Map(r.map((x) => [x.id, x]));
    const localOnly = l.filter((x) => !rm.has(x.id)).map((x) => x.id);
    const order = newFirst ? [...localOnly, ...r.map((x) => x.id)] : [...r.map((x) => x.id), ...localOnly];
    const out: T[] = [];
    for (const id of order) {
      const v = pick(bm.get(id), lm.get(id), rm.get(id));
      if (v) out.push(v);
    }
    return out;
  };

  const vehicles = list(base.vehicles, local.vehicles, remote.vehicles, false);
  // un solo veicolo principale
  const firstPrimary = vehicles.findIndex((v) => v.primary);
  const fixedVehicles = vehicles.map((v, i) => ({ ...v, primary: firstPrimary === -1 ? i === 0 : i === firstPrimary }));

  return {
    onboarded: pick(base.onboarded, local.onboarded, remote.onboarded),
    readReminders: pick(base.readReminders, local.readReminders, remote.readReminders),
    profile: fields(base.profile, local.profile, remote.profile),
    settings: fields(base.settings, local.settings, remote.settings),
    vehicles: fixedVehicles,
    expenses: list(base.expenses, local.expenses, remote.expenses, true),
    deadlines: list(base.deadlines, local.deadlines, remote.deadlines, false),
    activity: list(base.activity, local.activity, remote.activity, true)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 50),
  };
}

export const photosOf = (s: AppState) => [s.profile.photo, ...s.vehicles.map((v) => v.photo)].filter(isPhotoName);

export async function loadSyncMeta(): Promise<Meta | null> {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    return raw ? (JSON.parse(raw) as Meta) : null;
  } catch {
    return null;
  }
}

export async function clearSyncMeta() {
  await AsyncStorage.removeItem(META_KEY).catch(() => {});
}

const isOffline = isOfflineError;
/** Controllo delle novità dagli altri dispositivi mentre l'app è aperta */
const POLL_MS = 60000;

export class CloudSync {
  private meta: Meta;
  private baseKey = '';
  private stopped = false;
  private loaded = false;
  private pushing = false;
  private pushAgain = false;
  private pushTimer?: ReturnType<typeof setTimeout>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private photoBusy = false;
  private photoAgain = false;
  private missingPhotos = new Set<string>();
  private unsubs: (() => void)[] = [];
  private info: SyncInfo = { status: 'loading' };
  private pulling = false;

  constructor(
    private uid: string,
    private token: () => string | null,
    meta: Meta | null,
    private get: () => AppState,
    private apply: (s: AppState) => void,
    private onInfo: (i: SyncInfo) => void,
  ) {
    this.meta = meta && meta.uid === uid ? meta : { uid, rev: 0, base: '', uploaded: [] };
    if (this.meta.base) {
      try {
        this.baseKey = stable(normalizeState(JSON.parse(this.meta.base)));
      } catch {
        this.meta = { ...this.meta, rev: 0, base: '' };
      }
    }
    this.info = { status: 'loading', lastSync: this.meta.lastSync };
  }

  private call<T>(path: string, opts: { method?: string; body?: unknown } = {}) {
    return api<T>(path, { ...opts, token: this.token() });
  }
  private photoPath(name: string) {
    return `/api/photos?name=${encodeURIComponent(name)}`;
  }

  start() {
    this.onInfo(this.info);
    this.pull();
    const timer = setInterval(() => {
      const visible = Platform.OS !== 'web' || typeof document === 'undefined' || document.visibilityState === 'visible';
      if (visible && RNAppState.currentState !== 'background') this.pull();
    }, POLL_MS);
    this.unsubs.push(() => clearInterval(timer));
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'active') this.kick();
    });
    this.unsubs.push(() => sub.remove());
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') this.kick();
      };
      document.addEventListener('visibilitychange', onVisible);
      this.unsubs.push(() => document.removeEventListener('visibilitychange', onVisible));
    }
    setPhotoDeleteHandler((name) => {
      this.meta = { ...this.meta, uploaded: this.meta.uploaded.filter((n) => n !== name) };
      this.saveMeta();
      this.call(this.photoPath(name), { method: 'DELETE' }).catch(() => {});
    });
  }

  stop() {
    this.stopped = true;
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    clearTimeout(this.pushTimer);
    clearTimeout(this.retryTimer);
    setPhotoDeleteHandler(undefined);
  }

  /** Riprova subito (rientro nell'app, "Sincronizza ora") */
  kick() {
    if (this.stopped) return;
    if (this.loaded) this.schedulePush(0);
    this.pull();
    this.syncPhotos();
  }

  /** Chiede al server se c'è una versione più nuova (al posto dell'ascolto in tempo reale di Firestore) */
  private async pull() {
    if (this.stopped || this.pulling) return;
    this.pulling = true;
    try {
      const since = this.meta.base ? this.meta.rev : 0;
      const r = await this.call<{ rev: number; data?: string }>(`/api/sync?since=${since}`);
      if (!this.stopped) this.onRemote(r);
    } catch (e) {
      if (!this.loaded || !isOffline(e)) this.setInfo({ status: isOffline(e) ? 'offline' : 'error', error: cloudErrorMessage(e) });
    } finally {
      this.pulling = false;
    }
  }

  /** I dati locali sono cambiati */
  localChanged() {
    if (this.stopped || !this.loaded) return;
    this.schedulePush(1200);
  }

  /** Invia subito le modifiche in sospeso (prima di uscire dall'account). true se tutto è nel cloud. */
  async flush(timeoutMs = 8000): Promise<boolean> {
    clearTimeout(this.pushTimer);
    const done = (async () => {
      await this.push();
      return stable(this.get()) === this.baseKey || (!this.meta.base && isPristine(this.get()));
    })();
    const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), timeoutMs));
    return Promise.race([done, timeout]).catch(() => false);
  }

  private setInfo(i: Partial<SyncInfo>) {
    this.info = { ...this.info, error: undefined, ...i };
    if (!this.stopped) this.onInfo(this.info);
  }

  private saveMeta() {
    AsyncStorage.setItem(META_KEY, JSON.stringify(this.meta)).catch(() => {});
  }

  private schedulePush(ms: number) {
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => this.push(), ms);
  }

  private retryLater() {
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.kick(), 20000);
  }

  private markSynced(rev: number, json: string, key: string) {
    const lastSync = new Date().toISOString();
    this.meta = { ...this.meta, rev, base: json, lastSync };
    this.baseKey = key;
    this.saveMeta();
    this.setInfo({ status: 'synced', lastSync });
  }

  private onRemote(d: { rev: number; data?: string }) {
    if (this.stopped) return;
    this.loaded = true;
    if (!d.rev) {
      // account nuovo (o dati eliminati): carichiamo quelli di questo dispositivo
      this.schedulePush(0);
      return;
    }
    const rev = d.rev;
    if (d.data === undefined || (this.meta.base && rev <= this.meta.rev)) {
      if (this.info.status === 'loading' || this.info.status === 'offline') this.setInfo({ status: 'synced', lastSync: this.meta.lastSync });
      this.schedulePush(0); // eventuali modifiche fatte offline
      this.syncPhotos();
      return;
    }
    this.mergeRemote(d.data ?? '{}', rev);
  }

  private mergeRemote(json: string, rev: number) {
    let remote: AppState;
    try {
      remote = normalizeState(JSON.parse(json));
    } catch {
      return;
    }
    const firstLink = !this.meta.base;
    const base = firstLink ? emptyState : normalizeState(JSON.parse(this.meta.base));
    const local = this.get();
    // al primo collegamento i dati dell'account hanno la precedenza, poi le modifiche di questo dispositivo
    const merged = merge3(base, local, remote, firstLink ? 'remote' : 'local');
    this.markSynced(rev, json, stable(remote));
    if (stable(merged) !== stable(local)) this.apply(merged);
    this.schedulePush(300); // se l'unione contiene modifiche locali, vanno inviate
    this.syncPhotos(merged);
  }

  private async push() {
    if (this.stopped || !this.loaded) return;
    if (this.pushing) {
      this.pushAgain = true;
      return;
    }
    const local = this.get();
    const key = stable(local);
    if (key === this.baseKey) {
      if (this.info.status !== 'synced') this.setInfo({ status: 'synced', lastSync: this.meta.lastSync });
      return;
    }
    if (!this.meta.base && isPristine(local)) {
      this.setInfo({ status: 'synced' });
      return;
    }
    this.pushing = true;
    this.setInfo({ status: 'syncing' });
    const json = JSON.stringify(local);
    const expected = this.meta.base ? this.meta.rev : 0;
    try {
      let res: { rev?: number; conflict?: { data: string; rev: number } };
      try {
        res = await this.call<{ rev: number }>('/api/sync', { method: 'PUT', body: { expected, data: json, device: Platform.OS } });
      } catch (e) {
        // un altro dispositivo ha salvato prima: il server manda la sua versione da unire
        const err = e as CloudError;
        const conflict = err.status === 409 ? (err.body as { conflict?: { data: string; rev: number } } | null)?.conflict : undefined;
        if (!conflict) throw e;
        res = { conflict };
      }
      if (this.stopped) return;
      if ('conflict' in res && res.conflict) {
        this.mergeRemote(res.conflict.data, res.conflict.rev);
        this.pushAgain = true;
      } else if (res.rev) {
        this.markSynced(res.rev, json, key);
        this.syncPhotos(local);
      }
    } catch (e) {
      this.setInfo({ status: isOffline(e) ? 'offline' : 'error', error: cloudErrorMessage(e) });
      this.retryLater();
    } finally {
      this.pushing = false;
      if (this.pushAgain && !this.stopped) {
        this.pushAgain = false;
        this.schedulePush(200);
      }
    }
  }

  /** Carica nel cloud le foto nuove e scarica quelle che mancano su questo dispositivo */
  private async syncPhotos(state?: AppState) {
    if (this.stopped) return;
    if (this.photoBusy) {
      this.photoAgain = true;
      return;
    }
    this.photoBusy = true;
    const uploaded = new Set(this.meta.uploaded);
    try {
      for (const name of photosOf(state ?? this.get())) {
        if (this.stopped) return;
        if (hasPhoto(name)) {
          if (uploaded.has(name)) continue;
          const data = await readPhotoData(name);
          if (!data) continue;
          await this.call(this.photoPath(name), { method: 'PUT', body: { data } });
          uploaded.add(name);
        } else if (!this.missingPhotos.has(name)) {
          const data = await this.call<{ data?: string }>(this.photoPath(name)).then(
            (r) => r.data,
            (e) => {
              if ((e as CloudError).status === 404) return undefined;
              throw e;
            },
          );
          if (data) {
            await savePhotoData(name, data);
            uploaded.add(name);
          } else this.missingPhotos.add(name);
        }
      }
    } catch {
      this.retryLater();
    } finally {
      this.meta = { ...this.meta, uploaded: [...uploaded] };
      this.saveMeta();
      this.photoBusy = false;
      if (this.photoAgain && !this.stopped) {
        this.photoAgain = false;
        this.syncPhotos();
      }
    }
  }
}
