# collega_server.ps1 - Sceglie a quale server si collega il TUO Skyrim (SkyMP).
#   david -> server di David via Tailscale (chiede l'indirizzo 100.x.y.z, profileId 1, password 1c3b345)
#   mio   -> il tuo server locale Reborn RP (127.0.0.1, come prima)
param([string]$Modo)

$Skyrim   = 'C:\Users\39320\Desktop\Skyrim Special Edition 1.7.104 BACKUP'
$Settings = Join-Path $Skyrim 'Data\Platform\Plugins\skymp5-client-settings.txt'
$PwFile   = Join-Path $Skyrim 'Data\Platform\Distribution\password'
$PwOld    = Join-Path $Skyrim 'Data\Platform\Distribution\password.vecchio'
$Utf8     = New-Object Text.UTF8Encoding($false)

function Fine($msg, $colore) { Write-Host ""; Write-Host $msg -ForegroundColor $colore; Write-Host ""; Read-Host "Premi Invio per chiudere"; exit }

if (-not (Test-Path $Settings)) { Fine "ERRORE: non trovo $Settings" Red }

if ($Modo -eq 'david') {
  $ipFile = Join-Path $PSScriptRoot 'david-ip.txt'
  if (Test-Path $ipFile) { $ip = (Get-Content $ipFile -Raw).Trim(); Write-Host "Indirizzo di David (da david-ip.txt): $ip" }
  else { $ip = (Read-Host "Scrivi l'indirizzo Tailscale di David (forma 100.x.y.z)").Trim() }
  if ($ip -notmatch '^\d{1,3}(\.\d{1,3}){3}$') { Fine "ERRORE: '$ip' non e' un indirizzo valido (deve essere tipo 100.64.12.34)." Red }

  # 1. impostazioni del client -> server di David, giocatore numero 1 (David e' il 2)
  $json = @"
{
  "server-ip": "$ip",
  "server-port": 7777,
  "master": "",
  "server-master-key": null,
  "gameData": { "profileId": 1 },
  "ignoreLoadOrderMismatch": true,
  "show-net-info": true
}
"@
  [IO.File]::WriteAllText($Settings, $json, $Utf8)
  Write-Host "OK  Skyrim ora punta a $ip (giocatore 1)" -ForegroundColor Green

  # 2. password del client: il server di David la vuole uguale alla sua (1c3b345)
  [IO.File]::WriteAllText($PwFile, '1c3b345', $Utf8)
  Write-Host "OK  password del client rimessa (1c3b345)" -ForegroundColor Green

  # 3. prova della strada verso il PC di David
  Write-Host ""
  Write-Host "Provo a raggiungere il server di David (porta 3000)..."
  $ok = Test-NetConnection $ip -Port 3000 -InformationLevel Quiet -WarningAction SilentlyContinue
  if ($ok) {
    Write-Host "OK  il server di David risponde!" -ForegroundColor Green
    "OK $ip raggiungibile" | Out-File (Join-Path $PSScriptRoot 'collega-log.txt') -Encoding utf8
    Start-Process -FilePath (Join-Path $Skyrim 'skse64_loader.exe') -WorkingDirectory $Skyrim
    Write-Host "Skyrim in avvio. Buon test!" -ForegroundColor Green; Start-Sleep -Seconds 5; exit
  } else {
    "NON RAGGIUNGIBILE $ip" | Out-File (Join-Path $PSScriptRoot 'collega-log.txt') -Encoding utf8
    Fine "NON RAGGIUNGIBILE. Controlla: 1) Tailscale acceso su tutti e due i PC  2) il server di David e' acceso  3) David ha permesso Node.js nel firewall su rete Pubblica. Poi rilancia questo file." Yellow
  }
}
elseif ($Modo -eq 'mio') {
  $json = @"
{
  "gameData" : 
  {
    "profileId" : 1
  },
  "master" : "",
  "server-ip" : "127.0.0.1",
  "server-master-key" : "local-dev-key",
  "server-port" : 7777
}
"@
  [IO.File]::WriteAllText($Settings, $json, $Utf8)
  if (Test-Path $PwFile) { Remove-Item $PwFile -Force }
  Fine "OK  Skyrim torna sul TUO server locale (127.0.0.1). Password del client tolta come prima." Green
}
else { Fine "Uso: collegati_a_david.bat oppure torna_al_mio_server.bat" Yellow }
