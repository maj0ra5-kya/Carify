export type VehicleStatus = 'operativo' | 'in pausa';

export interface Vehicle {
  id: string;
  brand: string;
  model: string;
  category: string; // "Berlina", "Utilitaria", "Scooter"...
  engine: string;
  fuel: string; // Benzina, Diesel, Ibrida, Elettrica, GPL, Metano
  year?: number;
  km: number;
  plate: string;
  vin: string;
  status: VehicleStatus;
  photo?: string;
  budget: number; // budget annuo manutenzione (€)
  lastServiceKm: number;
  serviceIntervalKm: number;
  notes?: string;
  primary?: boolean;
  createdAt: string;
  /** Data di prima immatricolazione: serve per la prima revisione (dopo 4 anni) */
  registrationDate?: string;
  /** Ultima volta fatta/pagata (date ISO) inserite a mano; le spese registrate dopo hanno la precedenza */
  history?: Partial<Record<ServiceKind, string>>;
  intervals?: Partial<VehicleIntervals>;
}

/** Scadenze periodiche che l'app calcola da sola */
export type ServiceKind = 'ministeriale' | 'officina' | 'assicurazione' | 'tassa';

export interface VehicleIntervals {
  tagliandoMonths: number;
  assicurazioneMonths: number;
}

export type ExpenseCategory = 'manutenzione' | 'carburante' | 'assicurazione' | 'tasse' | 'altro';

export interface Expense {
  id: string;
  vehicleId: string;
  category: ExpenseCategory;
  title: string;
  provider: string;
  date: string; // ISO
  amount: number;
  km?: number;
  inLogbook: boolean;
  deadlineId?: string; // spesa creata completando un appuntamento
  /** Se la spesa è una revisione, un tagliando, il rinnovo assicurazione o il bollo */
  service?: ServiceKind;
  /** Rifornimento: litri (kg per il metano, kWh per l'elettrica) */
  fuelQty?: number;
  /** Rifornimento: pieno fatto (serve per calcolare i consumi da un pieno all'altro) */
  fullTank?: boolean;
}

export type DeadlineKind = 'ministeriale' | 'assicurazione' | 'tassa' | 'officina' | 'gomme' | 'controllo';

export interface ChecklistItem {
  title: string;
  done: boolean;
}

export interface Deadline {
  id: string;
  vehicleId: string;
  kind: DeadlineKind;
  title: string;
  provider: string;
  address?: string;
  date: string; // ISO con ora
  durationMin: number;
  amount: number;
  kmTarget?: number;
  notes?: string;
  notifyDaysBefore: number;
  repeatMonths?: number; // 0/undefined = non si ripete
  checklist: ChecklistItem[];
  done: boolean;
  doneAt?: string;
}

export interface ActivityEvent {
  id: string;
  vehicleId?: string;
  text: string;
  date: string;
}

export interface Settings {
  notifications: boolean;
  defaultNotifyDays: number;
}

export interface Profile {
  name: string;
  email: string;
  phone: string;
  photo?: string;
  memberSince: number;
}

export interface AppState {
  onboarded: boolean;
  vehicles: Vehicle[];
  expenses: Expense[];
  deadlines: Deadline[];
  activity: ActivityEvent[];
  settings: Settings;
  profile: Profile;
  readReminders: string[];
}
