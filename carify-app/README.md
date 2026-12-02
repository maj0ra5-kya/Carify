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
    login.tsx            Accesso, registrazione, password dimenticata (codice di recupero), cambio password, elimina account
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

- **Account e sincronizzazione** (`login.tsx`, `data/auth.tsx`, `data/sync.ts`, `lib/cloud.ts`): account di Carify con email e password, gli stessi su iPhone, web e PC. Con un account i dati sono sincronizzati tra i dispositivi tramite il server di Carify su Vercel; senza account l'app funziona come prima, solo in locale.

I dati sono sempre salvati anche sul dispositivo (AsyncStorage), quindi l'app funziona offline; le foto nella cartella documenti dell'app (sul web in archivio locale).

## Account e server

- Server di Carify: cartella `push-server/`, progetto Vercel pubblicato su https://carifyapp.vercel.app, che ospita anche la versione web. Dati in un database Postgres (Neon). Dettagli, variabili d'ambiente e pubblicazione in `push-server/README.md`.
- L'app chiama il server da `src/lib/cloud.ts`. Sul sito stesso usa percorsi relativi, su iPhone e PC l'indirizzo completo.
- **Account**: solo email e password. Il server conserva le password e i codici di recupero cifrati con scrypt, e delle sessioni solo l'impronta. Ci sono limiti ai tentativi di accesso.
- **Password dimenticata**: non ci sono email di recupero. Alla registrazione l'app mostra **una sola volta** un codice di recupero, che serve a scegliere una nuova password. Dal Profilo se ne può creare uno nuovo. Senza password e senza codice l'account non si recupera.
- **Sincronizzazione** (`data/sync.ts`): il server tiene tutti i dati come JSON con un numero di revisione, e le foto (JPEG ridimensionate a 1200 px) a parte. L'app controlla gli aggiornamenti all'avvio, quando torna in primo piano e ogni minuto. Ogni dispositivo ricorda l'ultima versione sincronizzata: le modifiche fatte su dispositivi diversi, anche offline, vengono unite elemento per elemento (veicoli, spese, appuntamenti…).
- "Esci" toglie i dati dal dispositivo (restano nell'account). "Elimina account" chiede di nuovo la password e cancella account, dati e foto dal server.

### Vecchio indirizzo e Firebase

Fino al 2 dicembre 2026 Carify usava Firebase (account, Firestore e hosting su https://carify-app-7k3m.web.app). Ora quell'indirizzo mostra solo la pagina "Carify si è spostato" (`hosting/`), che consegna i dati salvati in quel browser al nuovo indirizzo. `firebase.json` e `.firebaserc` servono solo a ripubblicare quella pagina. `firestore.rules` resta finché esistono i vecchi dati su Firestore.

## Controlli

```powershell
npx tsc --noEmit
npx expo lint
```
