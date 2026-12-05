# Passo 3: accende il server con la gamemode (col guardiano di Davide, che lo riavvia se crolla) e apre Skyrim.
. (Join-Path $PSScriptRoot 'comune.ps1')

Scrivi 'Reborn RP - accendo il server e apro il gioco' 'Cyan'
Scrivi ''

try {
  $skyrim = Find-Skyrim
  if (-not $skyrim) { Termina 'Non trovo Skyrim. Fai prima i passi 1 e 2.' -Errore }
  if (-not (Test-ServerInstallato)) { Termina 'Il server non e'' installato. Fai prima il passo 2 (Installa la gamemode).' -Errore }
  if (Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue) { Termina 'Skyrim e'' gia'' aperto: chiudilo (o usa Spegni tutto.bat) e riprova.' -Errore }

  # Client giusto e collegato al server di questo PC (se il launcher l'ha reinstallato, lo rimettiamo)
  $num = Set-ClientReborn $skyrim
  Set-Admin $num

  # Server: si spegne quello vecchio e si riaccende col guardiano
  Stop-Server
  Start-Sleep -Seconds 2
  $env:PATH = "$NodeDir;$env:PATH"   # il guardiano lancia "node": cosi' trova quello portatile
  Start-Process powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$(Join-Path $ServerDir 'guardiano.ps1')`"") -WorkingDirectory $ServerDir -WindowStyle Minimized
  Scrivi 'Se Windows chiede il permesso del firewall per Node.js, premi CONSENTI.' 'Yellow'

  $t = 0
  while (-not (Test-ServerAcceso) -and $t -lt 120) {
    Write-Host -NoNewline "`rAccendo il server... $t s   "
    Start-Sleep -Seconds 1
    $t++
  }
  Write-Host ''
  if (-not (Test-ServerAcceso)) {
    Scrivi 'Ultime righe degli errori del server:' 'Yellow'
    foreach ($f in 'server-err.txt', 'crash-log.txt') {
      $p = Join-Path $ServerDir $f
      if (Test-Path $p) { Scrivi "--- $f"; Get-Content $p -Tail 15 | ForEach-Object { Scrivi $_ } }
    }
    Stop-Server
    Termina 'Il server non si e'' acceso entro 2 minuti.' -Errore
  }
  Scrivi "Server acceso (dopo $t s)." 'Green'

  # Steam deve essere pronto prima di Skyrim, altrimenti riavvia il gioco senza SKSE (cioe' senza SkyMP)
  if (-not (Get-Process -Name steam -ErrorAction SilentlyContinue)) { Scrivi 'Apro Steam...'; Start-Process 'steam://open/main' }
  $t = 0
  while (-not (Get-Process -Name steamwebhelper -ErrorAction SilentlyContinue) -and $t -lt 180) { Start-Sleep -Seconds 1; $t++ }
  Start-Sleep -Seconds 5

  Scrivi 'Apro Skyrim...'
  Start-Process -FilePath (Join-Path $skyrim 'skse64_loader.exe') -WorkingDirectory $skyrim

  Scrivi ''
  Scrivi "Buon test! Sei il giocatore n. $num (admin)." 'Green'
  Scrivi 'Il server resta acceso in una finestra ridotta a icona: non chiuderla mentre giochi.'
  Scrivi 'Quando hai finito: doppio clic su  Spegni tutto.bat'
  Start-Sleep -Seconds 10
}
catch {
  Termina $_.Exception.Message -Errore
}
