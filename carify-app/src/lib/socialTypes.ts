import type { UserCredential } from 'firebase/auth';

/** Esito di un accesso con Google o Apple: null se l'utente ha annullato */
export type SocialResult = { result: UserCredential; name?: string } | null;

export type SocialProvider = 'google.com' | 'apple.com';
