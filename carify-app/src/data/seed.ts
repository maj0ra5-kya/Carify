import type { AppState } from './types';

/** Stato iniziale: nessun dato, l'utente configura tutto al primo avvio. */
export const emptyState: AppState = {
  onboarded: false,
  profile: { name: '', email: '', phone: '', memberSince: new Date().getFullYear() },
  settings: { notifications: true, defaultNotifyDays: 15 },
  readReminders: [],
  vehicles: [],
  expenses: [],
  deadlines: [],
  activity: [],
};
