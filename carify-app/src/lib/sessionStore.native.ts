/**
 * iPhone: la sessione dell'account sta nel portachiavi di iOS (cifrato, leggibile solo da Carify,
 * non copiato su altri dispositivi). Le versioni precedenti la tenevano in AsyncStorage: la prima volta si sposta qui.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/** Il portachiavi accetta solo lettere, numeri, ".", "-" e "_" nei nomi */
const KEY = 'carify.auth.v1';
const OLD_KEY = 'carify/auth/v1';
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export async function loadSession() {
  const saved = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (saved) return saved;
  const old = await AsyncStorage.getItem(OLD_KEY);
  if (old) {
    await SecureStore.setItemAsync(KEY, old, OPTIONS);
    await AsyncStorage.removeItem(OLD_KEY);
  }
  return old;
}

export const saveSession = (json: string) => SecureStore.setItemAsync(KEY, json, OPTIONS);

export async function clearSession() {
  await SecureStore.deleteItemAsync(KEY, OPTIONS);
  await AsyncStorage.removeItem(OLD_KEY).catch(() => {});
}
