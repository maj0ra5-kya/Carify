# Carify – app iPhone (React Native + Expo)

App costruita a partire dai mockup nella cartella superiore (`../garage_1`, `../scadenze_1`, …) e dal design system `../onyx_corsa/DESIGN.md`.

## Provarla sul tuo iPhone (senza Mac)

1. Installa **Expo Go** dall'App Store sull'iPhone.
2. Sul PC, in questa cartella:
   ```powershell
   npm.cmd install
   npx.cmd expo start
   ```
   (`npx.cmd` evita l'errore "esecuzione di script disabilitata" di PowerShell.)
3. Inquadra il QR code nel terminale con la Fotocamera dell'iPhone (PC e iPhone sulla stessa rete Wi‑Fi).
   Se la rete blocca la connessione usa `npx expo start --tunnel`.

Anteprima nel browser: `npx expo start --web`.

## Pubblicarla sull'App Store

Serve un account Apple Developer. La build iOS si fa nel cloud con EAS (non serve un Mac):
```powershell
npx eas-cli@latest build -p ios
npx eas-cli@latest submit -p ios
```
Il bundle identifier è `com.carify.app` (in `app.json`), cambialo se serve.

## Struttura

```
src/
  app/                 schermate (Expo Router)
    (tabs)/index.tsx     Garage
    (tabs)/scadenze.tsx  Scadenze (calendario, filtri, programmate)
    (tabs)/avvisi.tsx    Avvisi / promemoria
    (tabs)/profilo.tsx   Profilo e impostazioni
    veicolo/[id].tsx     Dettaglio veicolo
    intervento/[id].tsx  Scheda intervento + checklist
    nuovo.tsx            Registra spesa / scadenza / nuovo veicolo (modale)
    report.tsx           Esporta report spese in PDF (expo-print + condivisione)
  components/ui.tsx    componenti del design system
    login.tsx            Accesso (email, Google, Apple), registrazione, password dimenticata, elimina account
  data/                tipi, store (salvato sul dispositivo con AsyncStorage), account e sincronizzazione
  lib/                 formattazione date/euro, logica scadenze
  theme.ts             colori e tipografia "Onyx Corsa"
```

## Cosa fa

- **Primo avvio guidato** (`benvenuto.tsx`): nome, foto e primo veicolo. L'app parte vuota, senza dati finti.
- **Veicoli**: aggiungi / modifica / elimina, foto dalla galleria, km, targa, VIN, intervallo tagliando, budget.
- **Spese**: registra, modifica, elimina. Se indichi i km aggiornano il contachilometri.
- **Scadenze**: revisione, assicurazione, bollo, tagliando, gomme… con ricorrenza (alla chiusura crea la successiva), checklist personale, indirizzo apribile in Mappe.
- **Promemoria**: notifiche locali su iPhone X giorni prima, il giorno prima e il giorno stesso alle 9:00. Avviso tagliando in base ai km.
- **Report PDF** delle spese, condivisibile.
- **Profilo** modificabile, impostazioni notifiche, "Elimina tutti i dati".

- **Account e sincronizzazione** (`login.tsx`, `data/auth.tsx`, `data/sync.ts`): registrazione e accesso con email e password e con Google (iPhone, web, PC) tramite Firebase Authentication. L'accesso con Apple è pronto ma sospeso (vedi sotto). Con un account i dati sono sincronizzati tra iPhone, web e PC tramite Cloud Firestore; senza account l'app funziona come prima, solo in locale.

I dati sono sempre salvati anche sul dispositivo (AsyncStorage), quindi l'app funziona offline; le foto nella cartella documenti dell'app (sul web in archivio locale).

## Account (Firebase)

- Progetto Firebase: **`carify-app-7k3m`** (console: https://console.firebase.google.com/project/carify-app-7k3m). Database Firestore in Europa (`eur3`), piano gratuito.
- Configurazione del progetto in `src/lib/firebaseConfig.ts` (valori "app web" della console Firebase: non sono segreti). Se la svuoti gli account si disattivano.
- `firebase.json` e `.firebaserc` collegano questa cartella al progetto: per pubblicare di nuovo le regole dopo una modifica a `firestore.rules`:
  ```powershell
  npx.cmd firebase-tools deploy --only firestore:rules
  ```
- Nel cloud: `users/{uid}` contiene tutti i dati come JSON con un numero di revisione; `users/{uid}/photos/{nome}` le foto (JPEG ridimensionate a 1200 px).
- Ogni dispositivo ricorda l'ultima versione sincronizzata: le modifiche fatte su dispositivi diversi (anche offline) vengono unite elemento per elemento (veicoli, spese, appuntamenti…).
- Regole di sicurezza in `firestore.rules`: ogni utente legge e scrive solo i propri dati.
- "Esci" toglie i dati dal dispositivo (restano nell'account); "Elimina account" cancella account, dati e foto dal cloud.

### Accesso con Google e Apple

- Codice in `src/lib/socialAuth.native.ts` (iPhone) e `src/lib/socialAuth.ts` (web e PC); pulsanti in `src/components/SocialButtons.tsx`.
- **Google**: nel browser si apre la finestra di Google. Su iPhone e nell'app per PC Google non permette l'accesso dentro l'app, quindi si apre nel browser di sistema la pagina `hosting/accedi.html`, pubblicata su https://carify-app-7k3m.firebaseapp.com/accedi.html (Firebase Hosting). La pagina fa l'accesso e rimanda il token di Google **solo** all'app (`exp://`, `carify://`) o al PC stesso (`127.0.0.1`), mai ad altri siti. Per ripubblicarla: `npx.cmd firebase-tools deploy --only hosting`.
- **Apple: sospeso** finché non c'è un account Apple Developer. Il codice resta (solo iPhone, `expo-apple-authentication`) ma il pulsante non compare. Per riattivarlo:
  1. `appleSignInEnabled = true` in `src/lib/firebaseConfig.ts`;
  2. `"usesAppleSignIn": true` in `app.json` › `ios` (il plugin `expo-apple-authentication` è già nell'elenco);
  3. console Firebase › Authentication › Metodo di accesso › Apple › Attiva. Per il web/PC e per la revoca del token Apple quando si elimina l'account (richiesta dall'App Store) servono anche Services ID, Team ID e chiave dell'account Apple Developer.
  
  Per provarlo in Expo Go nel progetto Firebase c'è già un'app iOS "Expo Go (solo prove)" con bundle `host.exp.Exponent`, oltre a quella vera `com.carify.app`.
- App Store: se l'app offre l'accesso con Google, Apple chiede di offrire anche l'accesso con Apple (o un'alternativa equivalente). Quindi va riattivato prima della pubblicazione, che richiede comunque l'account Apple Developer.
- Se esiste già un account con la stessa email creato in un altro modo, l'app chiede di accedere con quel metodo (Firebase: un account per indirizzo email).

## Controlli

```powershell
npx tsc --noEmit
npx expo lint
```
