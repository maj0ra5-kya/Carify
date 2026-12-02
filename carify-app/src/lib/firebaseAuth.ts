import type { FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

/** Web / PC: getAuth usa già IndexedDB per restare connessi tra un avvio e l'altro. */
export function createAuth(app: FirebaseApp) {
  return getAuth(app);
}
