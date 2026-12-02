/**
 * Configurazione del progetto Firebase usato per gli account e la sincronizzazione.
 * Sono i valori "Web app" della console Firebase (Impostazioni progetto › Le tue app):
 * non sono segreti, la protezione dei dati è data dalle regole di Firestore (firestore.rules).
 *
 * Finché apiKey è vuota Carify funziona solo in locale, senza account.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyD0h6tDHOopEYzJ4Ih18KkfUqZ0lxkCWPY',
  authDomain: 'carify-app-7k3m.firebaseapp.com',
  projectId: 'carify-app-7k3m',
  storageBucket: 'carify-app-7k3m.firebasestorage.app',
  messagingSenderId: '216771486076',
  appId: '1:216771486076:web:24095c69373ccfde2784f9',
};

/**
 * Accesso con Apple (solo iPhone): sospeso finché non c'è un account Apple Developer.
 * Il codice è pronto: per riattivarlo metti true qui, aggiungi "usesAppleSignIn": true in app.json › ios
 * e attiva Apple nella console Firebase (Authentication › Metodo di accesso). Vedi README.
 */
export const appleSignInEnabled = false;
