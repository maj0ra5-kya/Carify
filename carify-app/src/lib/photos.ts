import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useSyncExternalStore } from 'react';
import { Alert, Platform } from 'react-native';

/**
 * Le foto sono identificate da un nome (es. "photo-lx3k-ab12.jpg"), uguale su tutti i dispositivi:
 * - su iPhone il file sta nella cartella documenti dell'app (il percorso assoluto cambia dopo ogni
 *   aggiornamento di iOS, per questo salviamo solo il nome);
 * - sul web/PC la foto è un data URL JPEG salvato a parte, fuori dai dati principali.
 * Con un account le foto vengono anche caricate nel cloud (vedi data/sync.ts).
 */

const isWeb = Platform.OS === 'web';
const WEB_PREFIX = 'carify/photo/';
/** Lato più lungo delle foto salvate: tiene ogni foto sotto i ~300 KB */
const MAX_SIDE = 1200;
const JPEG = 'data:image/jpeg;base64,';

const webPhotos = new Map<string, string>();
let version = 0;
const listeners = new Set<() => void>();
const notifyChange = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getVersion = () => version;

/** Nome di una foto di Carify (non un URL o un data URL dei dati vecchi) */
export const isPhotoName = (p?: string): p is string => !!p && !/^[a-z]+:/i.test(p);

const newPhotoName = () => `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
const docFile = (name: string) => new File(Paths.document, name);

/** Web: carica in memoria le foto salvate. Va chiamata all'avvio, prima di mostrare l'app. */
export async function loadPhotos() {
  if (!isWeb) return;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(WEB_PREFIX));
    for (const [k, v] of await AsyncStorage.multiGet(keys)) if (v) webPhotos.set(k.slice(WEB_PREFIX.length), v);
  } catch {
    // nessuna foto
  }
}

export function photoUri(photo?: string) {
  if (!photo) return undefined;
  if (!isPhotoName(photo)) return photo;
  if (isWeb) return webPhotos.get(photo);
  try {
    const f = docFile(photo);
    return f.exists ? f.uri : undefined;
  } catch {
    return undefined;
  }
}

/** Come photoUri, ma aggiorna il componente quando la foto arriva dal cloud */
export function usePhotoUri(photo?: string) {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return photoUri(photo);
}

export function hasPhoto(name: string) {
  return photoUri(name) !== undefined;
}

/** Salva una foto (data URL JPEG) con il nome indicato */
export async function savePhotoData(name: string, dataUrl: string) {
  if (isWeb) {
    webPhotos.set(name, dataUrl);
    await AsyncStorage.setItem(WEB_PREFIX + name, dataUrl).catch(() => {});
  } else {
    const f = docFile(name);
    if (!f.exists) f.create({ intermediates: true });
    await f.write(dataUrl.slice(dataUrl.indexOf(',') + 1), { encoding: 'base64' });
  }
  notifyChange();
}

/** La foto come data URL JPEG (per caricarla nel cloud); la ricomprime se è troppo grande */
export async function readPhotoData(name: string, maxBytes = 900_000): Promise<string | null> {
  if (isWeb) return webPhotos.get(name) ?? null;
  const f = docFile(name);
  if (!f.exists) return null;
  const b64 = await f.base64();
  if (b64.length <= maxBytes) return JPEG + b64;
  // foto salvate dalle versioni precedenti a piena risoluzione
  const small = await shrink(f.uri, 0.6);
  if (!small) return null;
  await f.write(small, { encoding: 'base64' });
  return JPEG + small;
}

async function shrink(uri: string, compress = 0.7) {
  const img = await ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
  const res = await img.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
  return res.base64 ?? null;
}

/** Sceglie una foto dalla libreria, la ridimensiona e la salva. Ritorna il nome della foto. */
export async function pickPhoto(aspect: [number, number] = [4, 3]): Promise<string | null> {
  if (!isWeb) {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Accesso alle foto negato', 'Consenti a Carify di accedere alle foto dalle Impostazioni di iOS.');
      return null;
    }
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect, quality: 1 });
  if (res.canceled || !res.assets?.[0]) return null;
  const src = res.assets[0].uri;
  const name = newPhotoName();
  try {
    const b64 = isWeb ? await webJpeg(src) : await shrink(src);
    if (!b64) return null;
    await savePhotoData(name, JPEG + b64);
    return name;
  } catch {
    Alert.alert('Foto non salvata', 'Non è stato possibile usare questa foto. Prova con un’altra.');
    return null;
  }
}

/** Elimina la foto da questo dispositivo */
export function deletePhoto(photo?: string) {
  if (!isPhotoName(photo)) return;
  onDelete?.(photo);
  if (isWeb) {
    webPhotos.delete(photo);
    AsyncStorage.removeItem(WEB_PREFIX + photo).catch(() => {});
    return;
  }
  try {
    const f = docFile(photo);
    if (f.exists) f.delete();
  } catch {
    // ignora
  }
}

/** Elimina tutte le foto salvate su questo dispositivo (uscita dall'account) */
export function deleteAllPhotos(names: string[]) {
  names.forEach((n) => {
    if (!isPhotoName(n)) return;
    if (isWeb) {
      webPhotos.delete(n);
      AsyncStorage.removeItem(WEB_PREFIX + n).catch(() => {});
    } else {
      try {
        const f = docFile(n);
        if (f.exists) f.delete();
      } catch {
        // ignora
      }
    }
  });
  notifyChange();
}

let onDelete: ((name: string) => void) | undefined;
/** La sincronizzazione si registra qui per eliminare dal cloud le foto rimosse */
export function setPhotoDeleteHandler(fn?: (name: string) => void) {
  onDelete = fn;
}

/**
 * Le versioni precedenti sul web salvavano la foto come data URL dentro i dati:
 * la spostiamo fuori e la sostituiamo con un nome. Ritorna il nuovo valore.
 */
export async function migrateInlinePhoto(photo?: string): Promise<string | undefined> {
  if (!photo || !photo.startsWith('data:image')) return photo;
  const name = newPhotoName();
  await savePhotoData(name, photo);
  return name;
}

/** Web/PC: ridimensiona l'immagine scelta e la converte in JPEG (base64 senza prefisso) */
async function webJpeg(src: string): Promise<string | null> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.75);
    return url.slice(url.indexOf(',') + 1);
  } catch {
    return null;
  } finally {
    if (src.startsWith('blob:')) URL.revokeObjectURL(src);
  }
}
