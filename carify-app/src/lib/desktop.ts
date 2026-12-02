/**
 * Ponte verso l'app per PC (Electron). Esiste solo quando Carify gira dentro l'app desktop:
 * nel browser e su iPhone `desktop` è undefined.
 */
export interface DesktopBridge {
  isDesktop: true;
  /** Genera un PDF dall'HTML e chiede dove salvarlo. Ritorna il percorso, o null se annullato. */
  savePdf: (html: string, fileName: string) => Promise<string | null>;
  /** Apre la finestra di stampa di Windows per l'HTML. */
  printHtml: (html: string) => Promise<void>;
  /** Porta la finestra in primo piano (clic su una notifica). */
  focus: () => void;
  /** Salva una copia dei dati in un file .json scelto dall'utente. */
  exportBackup: () => Promise<void>;
  /** Sostituisce i dati con quelli di un backup (chiede conferma e ricarica). */
  importBackup: () => Promise<void>;
  /**
   * Accesso con Google nel browser di sistema (pagina accedi.html). Ritorna il token di Google,
   * { error: codice Firebase } se l'accesso non è riuscito, o null se annullato.
   */
  googleSignIn?: () => Promise<{ idToken: string } | { error: string } | null>;
  /** Versione dell'app per PC. */
  version?: string;
}

export const desktop: DesktopBridge | undefined = (globalThis as { carifyDesktop?: DesktopBridge }).carifyDesktop;
