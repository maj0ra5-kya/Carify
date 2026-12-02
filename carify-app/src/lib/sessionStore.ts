/**
 * Dove resta la sessione dell'account (token del server Carify).
 * Web e PC: nella memoria del sito (localStorage), come il resto dei dati dell'app.
 * iPhone: nel portachiavi di iOS (vedi sessionStore.native.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'carify/auth/v1';

export const loadSession = () => AsyncStorage.getItem(KEY);
export const saveSession = (json: string) => AsyncStorage.setItem(KEY, json);
export const clearSession = () => AsyncStorage.removeItem(KEY);
