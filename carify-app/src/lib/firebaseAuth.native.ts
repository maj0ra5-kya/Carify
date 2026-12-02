import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';

// getReactNativePersistence esiste solo nella build React Native di Firebase Auth:
// i tipi di 'firebase/auth' sono quelli web e non la dichiarano.
const { getReactNativePersistence } = FirebaseAuth as unknown as {
  getReactNativePersistence: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
};

/** iPhone: la sessione viene salvata in AsyncStorage, così si resta connessi dopo la chiusura dell'app. */
export function createAuth(app: FirebaseApp) {
  try {
    return FirebaseAuth.initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // già inizializzato (ricaricamento rapido in sviluppo)
    return FirebaseAuth.getAuth(app);
  }
}
