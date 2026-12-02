# Carify per PC (Windows)

App desktop costruita sullo **stesso codice** dell'app iPhone (`../carify-app`): l'app Expo viene esportata per il web e impacchettata con **Electron**. Quando la finestra è larga, l'app usa un'interfaccia pensata per il PC; su iPhone (o con la finestra stretta) resta quella da telefono.

## Installare

Dopo la build in `release/` trovi:

- `Carify-Setup-1.1.0.exe` – installer (collegamento sul desktop e nel menu Start)
- `Carify-Portable-1.1.0.exe` – versione portatile, si avvia senza installare

Il file non è firmato digitalmente: al primo avvio Windows SmartScreen può mostrare "Windows ha protetto il PC" → **Ulteriori informazioni › Esegui comunque**.

## Comandi

```powershell
npm.cmd install        # una volta sola
npm.cmd run dev        # esporta l'app e la apre in Electron (per provare)
npm.cmd run dist       # esporta l'app e crea installer + portable in release/
```

## Interfaccia da PC

- **Finestra**: barra del titolo integrata con i pulsanti di Windows (riduci / ingrandisci / chiudi) e il percorso della pagina ("Garage › Fiat Panda").
- **Barra laterale fissa**: "Nuova registrazione", Garage, Scadenze, Avvisi, Report spese, l'elenco dei veicoli e il profilo in basso.
- **Garage come dashboard**: riquadri con i numeri principali, veicolo principale, appuntamenti, scadenze e ultime spese su due colonne.
- **Scadenze**: calendario mensile (clic su un giorno per filtrare o aggiungere un appuntamento), ricerca, stato e costi in arrivo a lato.
- **Form come finestre di dialogo** sopra la pagina: Esc per chiudere, Ctrl+Invio per salvare.
- **Stile desktop**: testo e controlli più compatti, effetti al passaggio del mouse, barre di scorrimento, campi con sottolineatura al focus.
- **Scorciatoie**: Ctrl+N nuova registrazione, Ctrl+1 Garage, Ctrl+2 Scadenze, Ctrl+3 Avvisi, Ctrl+4 Report, Ctrl+, Profilo, Ctrl+S esporta backup, Ctrl+O importa backup, Ctrl +/- zoom.

## Funzioni solo PC

- **Report PDF**: "Salva PDF sul computer" (sceglie dove salvarlo e lo apre) oppure "Stampa".
- **Promemoria**: notifiche di Windows mentre Carify è aperta; quelli persi negli ultimi 3 giorni vengono mostrati alla riapertura.
- **Backup**: Profilo › Esporta / Importa backup (file `.json`).
- **Accesso con Google**: dentro Electron i popup di Firebase non funzionano, quindi `carifyDesktop.googleSignIn()` apre la pagina di accesso di Carify (`https://carify-app-7k3m.firebaseapp.com/accedi.html`) nel browser predefinito. La pagina rimanda a un piccolo server locale (`http://127.0.0.1:<porta>/callback`, controllato con uno `state` casuale, chiuso subito dopo o dopo 5 minuti) che passa il token Google all'app; l'app completa l'accesso con Firebase. Per le prove si può cambiare la pagina con la variabile `CARIFY_SIGNIN_PAGE`.

I dati sono salvati in `%APPDATA%\Carify`.

## File

```
main.js                finestra, protocollo app://, PDF, stampa, backup, menu
preload.js             funzioni esposte all'app (window.carifyDesktop)
scripts/export-web.js  esporta ../carify-app in ./web
build/icon.png         icona
```

Lato app (`../carify-app/src`):

```
lib/desktop.ts                      ponte verso Electron
lib/layout.ts                       useDesktop(): quando usare l'interfaccia da PC
components/desktop/DesktopShell.tsx barra del titolo, barra laterale, scorciatoie
components/desktop/GarageDesktop.tsx, ScadenzeDesktop.tsx, widgets.tsx
```

Verifica automatica con screenshot (usa una cartella dati separata, non tocca i dati veri):

```powershell
$env:CARIFY_SCREENSHOT="shot.png"; $env:CARIFY_SEED="dati-prova.json"; .\node_modules\electron\dist\electron.exe .
```
