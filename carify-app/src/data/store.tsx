import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { num } from '@/lib/format';
import { rescheduleReminders } from '@/lib/notifications';
import { deleteAllPhotos, deletePhoto, loadPhotos, migrateInlinePhoto } from '@/lib/photos';
import { syncPush } from '@/lib/push';
import { AccountUser, useAuth } from './auth';
import { emptyState } from './seed';
import { notify } from '@/lib/confirm';
import { pickUpTransfer } from '@/lib/transfer';
import { clearSyncMeta, CloudSync, loadSyncMeta, normalizeState, photosOf, SyncInfo } from './sync';
import { actionItems, computeObligations, Obligation, SERVICE_KINDS } from '@/lib/obligations';
import type { AppState, Deadline, Expense, Profile, Settings, ServiceKind, Vehicle } from './types';

const STORAGE_KEY = 'carify/state/v2';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export type VehicleInput = Omit<Vehicle, 'id' | 'createdAt' | 'primary' | 'status'> & Partial<Pick<Vehicle, 'status'>>;
export type ExpenseInput = Omit<Expense, 'id'>;
export type DeadlineInput = Omit<Deadline, 'id' | 'done' | 'doneAt' | 'checklist'> & Partial<Pick<Deadline, 'checklist'>>;

interface Actions {
  completeOnboarding: (profile: Partial<Profile>, vehicle: VehicleInput | null) => void;
  updateProfile: (p: Partial<Profile>) => void;
  setSettings: (s: Partial<Settings>) => void;

  addVehicle: (v: VehicleInput) => string;
  updateVehicle: (id: string, v: Partial<Vehicle>) => void;
  deleteVehicle: (id: string) => void;
  setPrimary: (id: string) => void;
  updateKm: (id: string, km: number) => void;

  addExpense: (e: ExpenseInput) => void;
  updateExpense: (id: string, e: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;

  addDeadline: (d: DeadlineInput) => string;
  updateDeadline: (id: string, d: Partial<Deadline>) => void;
  deleteDeadline: (id: string) => void;
  /** Segna come eseguita, registra la spesa e (se ricorrente) crea la prossima. Ritorna l'id della successiva. */
  completeDeadline: (id: string, opts?: { amount?: number; registerExpense?: boolean }) => string | undefined;
  reopenDeadline: (id: string) => void;
  toggleChecklist: (id: string, index: number) => void;
  addChecklistItem: (id: string, title: string) => void;
  removeChecklistItem: (id: string, index: number) => void;

  markRemindersRead: () => void;
  resetAll: () => void;

  /**
   * Esce dall'account e cancella i dati da questo dispositivo (restano nel cloud).
   * Senza `force`, se ci sono modifiche non ancora sincronizzate ritorna 'unsynced' e non esce.
   */
  signOut: (force?: boolean) => Promise<'ok' | 'unsynced'>;
  /**
   * Elimina account e dati dal cloud e da questo dispositivo. Serve la password, oppure (account Google / Apple)
   * un nuovo accesso con quel servizio. false se l'utente annulla la conferma.
   */
  deleteAccount: (password?: string) => Promise<boolean>;
  syncNow: () => void;
}

interface Store extends AppState, Actions {
  ready: boolean;
  /** true se è configurato il server per gli account */
  cloudEnabled: boolean;
  account: AccountUser | null;
  sync: SyncInfo;
  primaryVehicle?: Vehicle;
  vehicle: (id?: string) => Vehicle | undefined;
  deadline: (id?: string) => Deadline | undefined;
  expense: (id?: string) => Expense | undefined;
  upcoming: Deadline[];
  completed: Deadline[];
  obligations: (vehicleId: string) => Obligation[];
  /** scadenze calcolate in scadenza o scadute senza appuntamento */
  todo: Obligation[];
}

const Ctx = createContext<Store | null>(null);

function addMonths(iso: string, months: number) {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [state, setState] = useState<AppState>(emptyState);
  const [loadedState, setLoadedState] = useState(false);
  const ready = loadedState && auth.ready;
  const loaded = useRef(false);
  const stateRef = useRef(state);
  const authRef = useRef(auth);
  const engineRef = useRef<CloudSync | null>(null);
  const [syncInfo, setSyncInfo] = useState<{ uid: string; info: SyncInfo } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        // dati in arrivo dal vecchio indirizzo dell'app web (vanno scritti prima di caricarli)
        const transfer = await pickUpTransfer();
        if (transfer?.moved) setTimeout(() => notify('Dati spostati', `Carify ha portato qui ${transfer.vehicles === 1 ? 'il tuo veicolo' : `i tuoi ${transfer.vehicles} veicoli`}, con spese, scadenze e foto. Ora aggiungi Carify alla Home da questo indirizzo.`), 600);
        else if (transfer && transfer.error && transfer.error !== 'kept') setTimeout(() => notify('Trasloco non riuscito', 'Il codice è scaduto o è già stato usato. Riapri il vecchio indirizzo e premi di nuovo "Sposta i miei dati".'), 600);
        await loadPhotos();
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const s = normalizeState(JSON.parse(raw));
          // le versioni precedenti sul web tenevano le foto dentro i dati: le spostiamo a parte
          const vehicles = await Promise.all(s.vehicles.map(async (v) => ({ ...v, photo: await migrateInlinePhoto(v.photo) })));
          const photo = await migrateInlinePhoto(s.profile.photo);
          setState({ ...s, vehicles, profile: { ...s.profile, photo } });
        }
      } catch {
        // dati illeggibili: si riparte vuoti
      } finally {
        loaded.current = true;
        setLoadedState(true);
      }
    })();
  }, []);

  useEffect(() => {
    stateRef.current = state;
    if (!loaded.current) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
    engineRef.current?.localChanged();
  }, [state]);

  useEffect(() => {
    authRef.current = auth;
  }, [auth]);

  // sincronizzazione con l'account: parte quando si accede, si ferma quando si esce
  const accountUid = auth.user?.uid;
  useEffect(() => {
    if (!ready || !accountUid) return;
    let engine: CloudSync | null = null;
    let cancelled = false;
    loadSyncMeta().then((meta) => {
      if (cancelled) return;
      engine = new CloudSync(accountUid, () => authRef.current.token, meta, () => stateRef.current, setState, (info) => setSyncInfo({ uid: accountUid, info }));
      engineRef.current = engine;
      engine.start();
    });
    return () => {
      cancelled = true;
      engine?.stop();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [ready, accountUid]);
  const sync: SyncInfo = !accountUid ? { status: 'off' } : syncInfo?.uid === accountUid ? syncInfo.info : { status: 'loading' };

  // riprogramma le notifiche quando cambiano scadenze/impostazioni (con piccolo debounce)
  const notifKey = JSON.stringify([
    state.settings.notifications,
    state.deadlines.map((d) => [d.id, d.date, d.done, d.notifyDaysBefore, d.title]),
    state.vehicles.map((v) => [v.id, v.brand, v.model, v.history, v.intervals, v.registrationDate]),
    state.expenses.filter((e) => e.service).map((e) => [e.id, e.date, e.service]),
  ]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => rescheduleReminders(state.deadlines, state.vehicles, state.expenses, state.settings.notifications), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifKey, ready]);

  const actions = useMemo<Actions>(() => {
    const log = (s: AppState, text: string, vehicleId?: string): AppState => ({
      ...s,
      activity: [{ id: uid(), vehicleId, text, date: new Date().toISOString() }, ...s.activity].slice(0, 50),
    });

    const freshState = (): AppState => ({ ...emptyState, profile: { ...emptyState.profile, memberSince: new Date().getFullYear() } });

    /**
     * Toglie dal server push i promemoria di questo dispositivo (versione web): chi esce non deve più ricevere qui
     * quelli dell'account. Si iscrive di nuovo da solo con i dati successivi. Al massimo 4 secondi, poi si va avanti comunque.
     */
    const unregisterPush = () => Promise.race([syncPush([], false), new Promise<void>((r) => setTimeout(r, 4000))]);

    /** Toglie dal dispositivo dati e foto dell'account (restano nel cloud) */
    const clearLocal = () => {
      deleteAllPhotos(photosOf(stateRef.current));
      clearSyncMeta();
      setState(freshState());
    };

    const newVehicle = (v: VehicleInput, primary: boolean): Vehicle => ({
      status: 'operativo',
      ...v,
      id: uid(),
      primary,
      createdAt: new Date().toISOString(),
    });

    return {
      completeOnboarding: (profile, vehicle) =>
        setState((s) => {
          let next: AppState = { ...s, onboarded: true, profile: { ...s.profile, ...profile } };
          if (vehicle) {
            const v = newVehicle(vehicle, true);
            next = log({ ...next, vehicles: [v] }, `Aggiunto veicolo ${v.brand} ${v.model}`, v.id);
          }
          return next;
        }),

      updateProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),
      setSettings: (x) => setState((s) => ({ ...s, settings: { ...s.settings, ...x } })),

      addVehicle: (v) => {
        const created = newVehicle(v, false);
        setState((s) => {
          const vehicle = { ...created, primary: s.vehicles.length === 0 };
          return log({ ...s, vehicles: [...s.vehicles, vehicle] }, `Aggiunto veicolo ${v.brand} ${v.model}`, vehicle.id);
        });
        return created.id;
      },

      updateVehicle: (id, v) =>
        setState((s) => {
          const old = s.vehicles.find((x) => x.id === id);
          if (old && v.photo !== undefined && old.photo && old.photo !== v.photo) deletePhoto(old.photo);
          return { ...s, vehicles: s.vehicles.map((x) => (x.id === id ? { ...x, ...v } : x)) };
        }),

      deleteVehicle: (id) =>
        setState((s) => {
          const old = s.vehicles.find((x) => x.id === id);
          deletePhoto(old?.photo);
          const vehicles = s.vehicles.filter((x) => x.id !== id);
          if (old?.primary && vehicles[0]) vehicles[0] = { ...vehicles[0], primary: true };
          return {
            ...s,
            vehicles,
            expenses: s.expenses.filter((e) => e.vehicleId !== id),
            deadlines: s.deadlines.filter((d) => d.vehicleId !== id),
            activity: s.activity.filter((a) => a.vehicleId !== id),
          };
        }),

      setPrimary: (id) => setState((s) => ({ ...s, vehicles: s.vehicles.map((v) => ({ ...v, primary: v.id === id })) })),

      updateKm: (id, km) =>
        setState((s) => log({ ...s, vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, km } : v)) }, `Aggiornato chilometraggio a ${num(km)} km`, id)),

      addExpense: (e) =>
        setState((s) => {
          let vehicles = s.vehicles;
          // se la spesa riporta i km e sono più alti, aggiorna il contachilometri
          if (e.km) vehicles = vehicles.map((v) => (v.id === e.vehicleId && e.km! > v.km ? { ...v, km: e.km! } : v));
          // un tagliando registrato aggiorna l'ultimo tagliando
          if (e.km && e.service === 'officina') {
            vehicles = vehicles.map((v) => (v.id === e.vehicleId ? { ...v, lastServiceKm: e.km! } : v));
          }
          return log({ ...s, vehicles, expenses: [{ ...e, id: uid() }, ...s.expenses] }, `Registrata spesa: ${e.title}`, e.vehicleId);
        }),

      updateExpense: (id, e) => setState((s) => ({ ...s, expenses: s.expenses.map((x) => (x.id === id ? { ...x, ...e } : x)) })),
      deleteExpense: (id) => setState((s) => ({ ...s, expenses: s.expenses.filter((x) => x.id !== id) })),

      addDeadline: (d) => {
        const id = uid();
        setState((s) => log({ ...s, deadlines: [...s.deadlines, { checklist: [], ...d, id, done: false }] }, `Nuova scadenza: ${d.title}`, d.vehicleId));
        return id;
      },

      updateDeadline: (id, d) => setState((s) => ({ ...s, deadlines: s.deadlines.map((x) => (x.id === id ? { ...x, ...d } : x)) })),
      deleteDeadline: (id) => setState((s) => ({ ...s, deadlines: s.deadlines.filter((x) => x.id !== id) })),

      completeDeadline: (id, opts) => {
        const nextId = uid();
        let createdNext = false;
        setState((s) => {
          const d = s.deadlines.find((x) => x.id === id);
          if (!d || d.done) return s;
          const now = new Date().toISOString();
          const amount = opts?.amount ?? d.amount;
          const category: Expense['category'] = d.kind === 'assicurazione' ? 'assicurazione' : d.kind === 'tassa' ? 'tasse' : 'manutenzione';
          const service = (SERVICE_KINDS as string[]).includes(d.kind) ? (d.kind as ServiceKind) : undefined;
          const vehicle = s.vehicles.find((x) => x.id === d.vehicleId);
          const vehicles = service === 'officina' && vehicle ? s.vehicles.map((x) => (x.id === vehicle.id ? { ...x, lastServiceKm: vehicle.km } : x)) : s.vehicles;
          let deadlines = s.deadlines.map((x) => (x.id === id ? { ...x, done: true, doneAt: now, amount } : x));
          if (d.repeatMonths && d.repeatMonths > 0) {
            createdNext = true;
            deadlines = [
              ...deadlines,
              { ...d, id: nextId, date: addMonths(d.date, d.repeatMonths), done: false, doneAt: undefined, checklist: d.checklist.map((c) => ({ ...c, done: false })) },
            ];
          }
          const expenses =
            opts?.registerExpense === false || (amount <= 0 && !service)
              ? s.expenses
              : [{ id: uid(), vehicleId: d.vehicleId, category, title: d.title, provider: d.provider, date: now, amount, km: vehicle?.km, inLogbook: true, deadlineId: d.id, service }, ...s.expenses];
          return log({ ...s, vehicles, deadlines, expenses }, `Completato: ${d.title}`, d.vehicleId);
        });
        return createdNext ? nextId : undefined;
      },

      reopenDeadline: (id) =>
        setState((s) => ({
          ...s,
          deadlines: s.deadlines.map((x) => (x.id === id ? { ...x, done: false, doneAt: undefined } : x)),
          expenses: s.expenses.filter((e) => e.deadlineId !== id),
        })),

      toggleChecklist: (id, index) =>
        setState((s) => ({
          ...s,
          deadlines: s.deadlines.map((d) => (d.id === id ? { ...d, checklist: d.checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c)) } : d)),
        })),

      addChecklistItem: (id, title) =>
        setState((s) => ({ ...s, deadlines: s.deadlines.map((d) => (d.id === id ? { ...d, checklist: [...d.checklist, { title, done: false }] } : d)) })),

      removeChecklistItem: (id, index) =>
        setState((s) => ({ ...s, deadlines: s.deadlines.map((d) => (d.id === id ? { ...d, checklist: d.checklist.filter((_, i) => i !== index) } : d)) })),

      markRemindersRead: () => setState((s) => ({ ...s, readReminders: s.deadlines.filter((d) => !d.done).map((d) => d.id) })),

      resetAll: () =>
        setState((s) => {
          s.vehicles.forEach((v) => deletePhoto(v.photo));
          deletePhoto(s.profile.photo);
          return freshState();
        }),

      signOut: async (force) => {
        const engine = engineRef.current;
        if (engine && !force && !(await engine.flush())) return 'unsynced';
        engine?.stop();
        engineRef.current = null;
        await unregisterPush();
        clearLocal();
        await authRef.current.signOutRaw().catch(() => {});
        return 'ok';
      },

      deleteAccount: async (password) => {
        const a = authRef.current;
        if (!a.user) return false;
        if (!(await a.reauthenticate(password))) return false;
        // ferma la sincronizzazione prima di cancellare, così non ricarica i dati
        engineRef.current?.stop();
        engineRef.current = null;
        await unregisterPush();
        // il server cancella insieme account, dati e foto
        await a.deleteUserRaw(password);
        clearLocal();
        return true;
      },

      syncNow: () => engineRef.current?.kick(),
    };
  }, []);

  const value = useMemo<Store>(() => {
    const sorted = [...state.deadlines].sort((a, b) => a.date.localeCompare(b.date));
    return {
      ...state,
      ...actions,
      ready,
      cloudEnabled: auth.enabled,
      account: auth.user,
      sync,
      primaryVehicle: state.vehicles.find((v) => v.primary) ?? state.vehicles[0],
      vehicle: (id) => state.vehicles.find((v) => v.id === id),
      deadline: (id) => state.deadlines.find((d) => d.id === id),
      expense: (id) => state.expenses.find((e) => e.id === id),
      upcoming: sorted.filter((d) => !d.done),
      obligations: (vid) => {
        const v = state.vehicles.find((x) => x.id === vid);
        return v ? computeObligations(v, state.expenses, state.deadlines) : [];
      },
      todo: actionItems(state.vehicles, state.expenses, state.deadlines),
      completed: sorted.filter((d) => d.done).sort((a, b) => (b.doneAt ?? b.date).localeCompare(a.doneAt ?? a.date)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, ready, actions, auth.enabled, auth.user, sync.status, sync.lastSync, sync.error]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore deve essere usato dentro <StoreProvider>');
  return s;
}

/** Spesa di manutenzione negli ultimi 12 mesi per un veicolo */
export function yearlyMaintenance(expenses: Expense[], vehicleId: string) {
  const cutoff = Date.now() - 365 * 86400000;
  return expenses
    .filter((e) => e.vehicleId === vehicleId && e.category === 'manutenzione' && new Date(e.date).getTime() >= cutoff)
    .reduce((sum, e) => sum + e.amount, 0);
}

/** Totale spese (tutte le categorie) negli ultimi 12 mesi */
export function yearlyTotal(expenses: Expense[], vehicleId?: string) {
  const cutoff = Date.now() - 365 * 86400000;
  return expenses
    .filter((e) => (!vehicleId || e.vehicleId === vehicleId) && new Date(e.date).getTime() >= cutoff)
    .reduce((sum, e) => sum + e.amount, 0);
}

export const nextServiceKm = (v: Vehicle) => v.lastServiceKm + v.serviceIntervalKm;
