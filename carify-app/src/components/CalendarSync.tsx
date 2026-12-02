import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useStore } from '@/data/store';
import { calendarFeedId, linkCalendar, unlinkCalendar } from '@/lib/calendar';

// stato condiviso tra le schermate (Scadenze, Profilo, appuntamento)
let current: string | null | undefined;
const listeners = new Set<(id: string | null) => void>();
const publish = (id: string | null) => {
  current = id;
  listeners.forEach((l) => l(id));
};

/** Calendario sincronizzato: id del calendario (null = non collegato, undefined = in lettura) e azioni. */
export function useCalendarSync() {
  const store = useStore();
  const [id, setId] = useState<string | null | undefined>(current);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listeners.add(setId);
    if (current === undefined) calendarFeedId().then(publish);
    return () => {
      listeners.delete(setId);
    };
  }, []);

  const link = useCallback(async () => {
    setBusy(true);
    try {
      const url = await linkCalendar(store.deadlines, store.vehicles, store.expenses);
      if (url) publish(await calendarFeedId());
    } finally {
      setBusy(false);
    }
  }, [store.deadlines, store.vehicles, store.expenses]);

  const unlink = useCallback(async () => {
    setBusy(true);
    try {
      await unlinkCalendar();
      publish(null);
    } finally {
      setBusy(false);
    }
  }, []);

  return { id, linked: !!id, busy, link, unlink };
}

/** Pulsante per Scadenze e appuntamento: collega il calendario, o porta alle impostazioni se è già collegato. */
export function CalendarSyncButton({ size, compact }: { size?: 'sm' | 'md' | 'lg'; compact?: boolean }) {
  const { id, linked, busy, link } = useCalendarSync();
  if (id === undefined) return null;
  return linked ? (
    <Button
      label={compact ? 'Calendario' : 'Sincronizzato con il Calendario'}
      icon="calendar-check"
      variant="secondary"
      size={size}
      onPress={() => router.navigate('/profilo')}
    />
  ) : (
    <Button label={busy ? 'Collegamento…' : compact ? 'Sincronizza Calendario' : 'Sincronizza con il Calendario'} icon="calendar-sync" variant="secondary" size={size} onPress={link} />
  );
}
