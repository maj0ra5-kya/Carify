import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { AppState as RNAppState, Platform } from 'react-native';
import { cloudErrorMessage, firebase } from '@/lib/firebase';
import { hasPhoto, isPhotoName, readPhotoData, savePhotoData, setPhotoDeleteHandler } from '@/lib/photos';
import { emptyState } from './seed';
import type { AppState } from './types';

/**
 * Sincronizzazione con l'account (Cloud Firestore).
 *
 * users/{uid}               { data: JSON di AppState, rev, updatedAt, device }
 * users/{uid}/photos/{nome} { data: data URL JPEG }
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

/** Cancella dal cloud dati e foto di un account (prima di eliminarlo) */
export async function wipeAccountData(uid: string) {
  const fb = firebase();
  if (!fb) return;
  const photos = await getDocs(collection(fb.db, 'users', uid, 'photos'));
  const batch = writeBatch(fb.db);
  photos.forEach((p) => batch.delete(p.ref));
  batch.delete(doc(fb.db, 'users', uid));
  await batch.commit();
}

const isOffline = (e: unknown) => {
  const code = (e as { code?: string })?.code ?? '';
  return code === 'unavailable' || code === 'deadline-exceeded' || code === 'auth/network-request-failed';
};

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

  constructor(
    private uid: string,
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

  private get db() {
    return firebase()!.db;
  }
  private get ref() {
    return doc(this.db, 'users', this.uid);
  }
  private photoRef(name: string) {
    return doc(this.db, 'users', this.uid, 'photos', name);
  }

  start() {
    this.onInfo(this.info);
    this.unsubs.push(
      onSnapshot(
        this.ref,
        { includeMetadataChanges: false },
        (snap) => this.onRemote(snap),
        (e) => this.setInfo({ status: isOffline(e) ? 'offline' : 'error', error: cloudErrorMessage(e) }),
      ),
    );
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'active') this.kick();
    });
    this.unsubs.push(() => sub.remove());
    setPhotoDeleteHandler((name) => {
      this.meta = { ...this.meta, uploaded: this.meta.uploaded.filter((n) => n !== name) };
      this.saveMeta();
      deleteDoc(this.photoRef(name)).catch(() => {});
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
    this.schedulePush(0);
    this.syncPhotos();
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

  private onRemote(snap: DocumentSnapshot) {
    if (this.stopped) return;
    // la cache di Firestore non ci serve (abbiamo i dati in locale): aspettiamo il server
    if (snap.metadata.fromCache) {
      if (!this.loaded) this.setInfo({ status: 'offline' });
      return;
    }
    this.loaded = true;
    if (!snap.exists()) {
      // account nuovo (o dati eliminati): carichiamo quelli di questo dispositivo
      this.schedulePush(0);
      return;
    }
    const d = snap.data() as { data?: string; rev?: number };
    const rev = d.rev ?? 0;
    if (this.meta.base && rev <= this.meta.rev) {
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
      const res = await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(this.ref);
        const remote = snap.exists() ? (snap.data() as { data?: string; rev?: number }) : null;
        const remoteRev = remote?.rev ?? 0;
        if (remote && remoteRev !== expected) return { conflict: { data: remote.data ?? '{}', rev: remoteRev } };
        tx.set(this.ref, { data: json, rev: remoteRev + 1, updatedAt: serverTimestamp(), device: Platform.OS, schema: 1 });
        return { rev: remoteRev + 1 };
      });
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
          await setDoc(this.photoRef(name), { data });
          uploaded.add(name);
        } else if (!this.missingPhotos.has(name)) {
          const snap = await getDoc(this.photoRef(name));
          const data = snap.exists() ? (snap.data() as { data?: string }).data : undefined;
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
