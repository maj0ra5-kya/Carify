# carify-push — server delle notifiche (Vercel)

Fa arrivare i promemoria delle scadenze alla versione web installata di Carify (PWA) anche **ad app chiusa**.
Usa lo standard Web Push (chiavi VAPID proprie) e un archivio privato Vercel Blob: non servono Firebase né un account Carify.

## Come funziona

1. Con le notifiche attive l'app iscrive il browser (`pushManager.subscribe`, chiave pubblica da `GET /api/register`)
   e invia a `POST /api/register` l'iscrizione e i promemoria futuri (al massimo 60), calcolati come nell'app iPhone.
   Il server li salva in `devices/<id>.json` nel Blob store privato. Si accettano solo iscrizioni dei servizi push
   dei browser (Apple, Google, Mozilla, Microsoft).
2. Vercel avvia `GET /api/cron` ogni mattina (`vercel.json`, 8:00 UTC, cioè 9–10 in Italia): il server invia i promemoria arrivati,
   ricorda quelli già inviati ed elimina le iscrizioni scadute.
3. Il service worker della PWA (`pwa/sw.template.js`) mostra la notifica e, al tocco, apre la scadenza o il veicolo.

## Variabili d'ambiente (create da `setup.ps1`)

| Nome | Contenuto |
|---|---|
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | chiavi Web Push di Carify |
| `CRON_SECRET` | stringa casuale; Vercel la usa per avviare `/api/cron` |
| `BLOB_READ_WRITE_TOKEN` | impostata da Vercel collegando il Blob store |

Se si rigenerano le chiavi VAPID, le iscrizioni esistenti smettono di funzionare finché l'app non viene riaperta.

## Prima pubblicazione

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

Aggiornamenti successivi: `npx.cmd vercel deploy --prod` da questa cartella.
Se l'indirizzo finale non è `https://carify-push.vercel.app`, aggiorna `PUSH_SERVER` in `src/lib/push.ts` e ripubblica la PWA.
