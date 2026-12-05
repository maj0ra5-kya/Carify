# Server di Carify (Vercel)

Un solo progetto Vercel (`carify-push`) ospita tutto Carify, al posto di Firebase:

- **l'app web (PWA)** su https://carifyapp.vercel.app, copiata in `public/` da `npm run deploy`
- **le funzioni del server** in `api/`

| Funzione | A cosa serve |
|---|---|
| `api/auth.js` | account con email e password: registrazione, accesso, uscita, cambio password, password dimenticata con **codice di recupero**, eliminazione |
| `api/sync.js` | dati dell'account (veicoli, spese, scadenze) con numero di revisione: la scrittura riesce solo se nessun altro dispositivo ha salvato prima |
| `api/photos.js` | foto dei veicoli e del profilo |
| `api/transfer.js` | trasloco dei dati dal vecchio indirizzo `carify-app-7k3m.web.app` (codice monouso, valido un'ora) |
| `api/register.js`, `api/cron.js`, `api/test.js` | notifiche push dei promemoria (Web Push), invio ogni mattina e notifica di prova |
| `api/calendar.js` | calendario sincronizzato (`/cal/<id>.ics`, iscrizione webcal) |

## Dati

- **Neon Postgres** (`carify-db`, piano gratuito, collegato dal Marketplace di Vercel): utenti, sessioni, dati, foto, traslochi.
  Le tabelle si creano da sole alla prima richiesta (`lib/db.js`).
- **Vercel Blob** privato: iscrizioni alle notifiche e calendari sincronizzati.

Sicurezza: password e codici di recupero con scrypt; sessioni con token casuali di cui il database conserva solo l'impronta;
limite ai tentativi per email e per indirizzo IP; CORS solo per l'app (web, PC `app://carify`); l'app per iPhone non usa CORS.
Non essendoci un servizio email, la password dimenticata si recupera solo con il codice mostrato alla creazione dell'account.

## Variabili d'ambiente (Vercel › Settings › Environment Variables)

| Nome | Contenuto |
|---|---|
| `DATABASE_URL` (e simili) | impostate da Vercel collegando il database Neon |
| `BLOB_READ_WRITE_TOKEN` | impostata da Vercel collegando il Blob store |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | chiavi Web Push di Carify (create da `setup.ps1`) |
| `CRON_SECRET` | stringa casuale; Vercel la usa per avviare `/api/cron` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | client OAuth "Applicazione web" della Google Cloud Console per l'accesso con Google (`api/google.js`), con URI di reindirizzamento `https://carifyapp.vercel.app/api/google/callback`. Senza, il pulsante Google non compare |

## Pubblicare

Dalla cartella `carify-app`:

```powershell
npm.cmd run deploy
```

costruisce la PWA, la copia in `push-server/public` e pubblica il progetto su Vercel.
Prima configurazione di un progetto nuovo: `powershell -ExecutionPolicy Bypass -File .\setup.ps1`, poi
`npx.cmd vercel integration add neon` (database).
