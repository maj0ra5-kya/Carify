import { Platform, useWindowDimensions } from 'react-native';
import { desktop } from './desktop';

/** Larghezza minima della finestra per l'interfaccia "da PC" (barra laterale, colonne, dialoghi). */
export const DESKTOP_MIN_WIDTH = 860;

/** true nell'app per PC (o nel browser) quando la finestra è abbastanza larga. */
export function useDesktop() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_WIDTH;
}

/** true quando le colonne affiancate hanno spazio (finestra larga). */
export function useWideColumns() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 1100;
}

/** Dentro Electron: c'è la barra del titolo personalizzata con i pulsanti di Windows. */
export const inElectron = !!desktop;
