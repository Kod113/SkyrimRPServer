# Passo 2: installa (o aggiorna) il server SkyMP con la gamemode di Reborn RP su questo PC.
# Si puo' rilanciare quando arriva una gamemode nuova: il mondo salvato non si perde.
. (Join-Path $PSScriptRoot 'comune.ps1')

Scrivi 'Reborn RP - installo il server con la gamemode' 'Cyan'
Scrivi ''

try {
  # 1. Skyrim pronto per SkyMP (lo fa il launcher al passo 1)
  $skyrim = Find-Skyrim
  if (-not $skyrim) { Termina 'Non trovo Skyrim. Fai prima il passo 1 (Prepara Skyrim) finche'' e'' tutto verde.' -Errore }
  Scrivi "Skyrim: $skyrim"
  $ver = (Get-Item (Join-Path $skyrim 'SkyrimSE.exe')).VersionInfo.FileVersion
  if (-not ([string]$ver).StartsWith('1.6.1170')) { Termina "Skyrim e' alla versione $ver ma serve la 1.6.1170. Rifai il passo 1 e premi SISTEMA TUTTO." -Errore }
  if (-not (Test-Path (Join-Path $skyrim 'skse64_loader.exe'))) { Termina 'Manca SKSE. Rifai il passo 1 e premi SISTEMA TUTTO.' -Errore }
  $plugins = Join-Path $skyrim 'Data\Platform\Plugins'
  if (-not (Test-Path (Join-Path $plugins 'skymp5-client.js')) -or -not (Test-Path (Join-Path $plugins 'skymp5-client-settings.txt'))) {
    Termina 'SkyMP non e'' ancora installato. Rifai il passo 1 e premi SISTEMA TUTTO.' -Errore
  }
  if (Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue) { Termina 'Skyrim e'' aperto: chiudilo e rilancia questo file.' -Errore }

  New-Item -ItemType Directory -Force -Path $Base | Out-Null
  $tmp = Join-Path $Base 'download'
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null

  # 2. Node.js portatile (serve al server)
  if (-not (Test-Path $NodeExe)) {
    Scrivi 'Scarico Node.js (circa 30 MB)...'
    $z = Join-Path $tmp 'node.zip'
    Invoke-WebRequest -Uri $NodeUrl -OutFile $z -UseBasicParsing
    if ((Get-FileHash $z -Algorithm SHA256).Hash -ne $NodeSha) { Termina 'Il file di Node.js scaricato non e'' quello giusto (controllo SHA-256).' -Errore }
    $x = Join-Path $tmp 'node'
    Expand-Archive -Path $z -DestinationPath $x -Force
    $exe = Get-ChildItem $x -Recurse -Filter 'node.exe' | Select-Object -First 1
    if (-not $exe) { Termina 'Nel pacchetto di Node.js non trovo node.exe' -Errore }
    Move-Item $exe.DirectoryName $NodeDir
    Scrivi 'Node.js pronto.' 'Green'
  }

  # 3. Server SkyMP (stessa versione del client installato dal launcher)
  if (-not (Test-Path (Join-Path $ServerDir 'dist_back\skymp5-server.js'))) {
    Scrivi 'Scarico il server SkyMP (puo'' volerci qualche minuto)...'
    $z = Join-Path $tmp 'skymp-server.zip'
    Invoke-WebRequest -Uri $ServerUrl -OutFile $z -UseBasicParsing
    Scrivi 'Estraggo il server...'
    Expand-Archive -Path $z -DestinationPath $Base -Force
    if (-not (Test-Path (Join-Path $ServerDir 'dist_back\skymp5-server.js'))) { Termina 'Nel pacchetto del server non trovo skymp-server\dist_back\skymp5-server.js' -Errore }
    Scrivi 'Server SkyMP pronto.' 'Green'
  }
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

  # 4. Gamemode di Davide (a server spento)
  Stop-Server
  Start-Sleep -Seconds 1
  $soloPrimaVolta = @('forts-state.json')   # stato del mondo: non si sovrascrive negli aggiornamenti
  $n = 0
  Get-ChildItem $Gamemode -File | ForEach-Object {
    if ($_.Name -eq 'server-settings.json') { return }
    $dest = Join-Path $ServerDir $_.Name
    if (($soloPrimaVolta -contains $_.Name) -and (Test-Path $dest)) { return }
    Copy-Item $_.FullName $dest -Force
    $n++
  }
  Scrivi "Gamemode copiata nel server ($n file)." 'Green'

  # 5. Impostazioni del server: quelle di Davide, con i file .esm di questo PC
  $cfg = Get-Content (Join-Path $Gamemode 'server-settings.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  $data = (Join-Path $skyrim 'Data') -replace '\\', '/'
  $esm = @('Skyrim.esm', 'Update.esm', 'Dawnguard.esm', 'HearthFires.esm', 'Dragonborn.esm')
  foreach ($e in $esm) { if (-not (Test-Path (Join-Path $skyrim "Data\$e"))) { Termina "Manca $e nella cartella Data di Skyrim (servono gioco base e DLC)." -Errore } }
  $cfg.loadOrder = @($esm | ForEach-Object { "$data/$_" })
  $cfg.name = 'Reborn RP - test di Giacomo'
  [IO.File]::WriteAllText((Join-Path $ServerDir 'server-settings.json'), ($cfg | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding($false)))
  Scrivi 'Impostazioni del server scritte.' 'Green'

  # 6. Client di Reborn RP nel gioco + admin
  $num = Set-ClientReborn $skyrim
  Set-Admin $num

  Termina ("FATTO! Il server con la gamemode e' installato.`n`n" +
    "Il tuo numero di giocatore e' $num e sul tuo server sei admin.`n" +
    "Ora per giocare usa sempre  3 - GIOCA.bat")
}
catch {
  Termina $_.Exception.Message -Errore
}
