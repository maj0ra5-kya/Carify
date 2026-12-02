# Pubblica il server delle notifiche di Carify su Vercel (da lanciare una volta sola).
# Serve solo l'accesso a Vercel: chiavi e archivio vengono creati qui, senza mostrarli.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-Step($label, [scriptblock]$block) {
  Write-Host $label -ForegroundColor Cyan
  & $block
  if ($LASTEXITCODE -ne 0) { throw "Passaggio non riuscito: $label" }
}

Invoke-Step '1/5 Accesso a Vercel (si apre il browser)...' { npx.cmd vercel login }
Invoke-Step '2/5 Creo il progetto carify-push...' { npx.cmd vercel link --yes --project carify-push }
Invoke-Step '3/5 Creo l''archivio privato per le iscrizioni (Vercel Blob, Europa)...' {
  npx.cmd vercel blob create-store carify-push --access private --region cdg1 --yes --environment production
}

Write-Host '4/5 Genero e salvo le chiavi (non vengono mostrate)...' -ForegroundColor Cyan
$keys = node --input-type=module -e "import { generateVAPIDKeys } from 'web-push'; console.log(JSON.stringify(generateVAPIDKeys()))" | ConvertFrom-Json
$keys.publicKey | npx.cmd vercel env add VAPID_PUBLIC_KEY production --force
$keys.privateKey | npx.cmd vercel env add VAPID_PRIVATE_KEY production --force
$bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
([BitConverter]::ToString($bytes) -replace '-', '') | npx.cmd vercel env add CRON_SECRET production --force
Remove-Variable keys, bytes

Invoke-Step '5/5 Pubblico il server...' { npx.cmd vercel deploy --prod --yes }
Write-Host ''
Write-Host 'Fatto: il server delle notifiche di Carify è online.' -ForegroundColor Green
