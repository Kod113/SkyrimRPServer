# Funzioni in comune agli script del pacchetto Reborn RP per Giacomo.
# Ogni script lo carica con:  . (Join-Path $PSScriptRoot 'comune.ps1')
# Solo caratteri ASCII: PowerShell 5 su Windows legge male le lettere accentate senza BOM.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # la barra di avanzamento rallenta molto i download in PowerShell 5
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Root      = Split-Path $PSScriptRoot -Parent      # cartella del pacchetto
$Gamemode  = Join-Path $Root 'gamemode'            # file della gamemode di Davide (copiati nel server)
$Base      = Join-Path $Root 'server'              # qui si installa il server (creata dal passo 2)
$ServerDir = Join-Path $Base 'skymp-server'        # server SkyMP + gamemode
$NodeDir   = Join-Path $Base 'node'                # Node.js portatile (niente installazione in Windows)
$NodeExe   = Join-Path $NodeDir 'node.exe'
$Porta     = 7777

# Stessi download del launcher Atronach (client_pack/AtronachLauncher/config.json)
$NodeUrl   = 'https://nodejs.org/dist/v22.23.5/node-v22.23.5-win-x64.zip'
$NodeSha   = '4A191082E9706866830379D577D2CC8A50C776FCD9436A8D061B063ED0D9A0E3'
$ServerUrl = 'https://github.com/jqntn/skymp/releases/download/jqntn-2026-10-05/skymp-server.zip'

function Scrivi($t, $c = 'Gray') { Write-Host $t -ForegroundColor $c }

function Termina($msg, [switch]$Errore) {
  Write-Host ''
  if ($Errore) {
    Write-Host "PROBLEMA: $msg" -ForegroundColor Red
    Write-Host 'Fai una foto a questa finestra e mandala a David.' -ForegroundColor Yellow
  } else {
    Write-Host $msg -ForegroundColor Green
  }
  Write-Host ''
  Read-Host 'Premi Invio per chiudere'
  exit
}

function Get-SteamPath {
  $p = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
  if ($p) { return ($p -replace '/', '\') }
  return 'C:\Program Files (x86)\Steam'
}

# Cartella di Skyrim: prima quella trovata dal launcher, poi le librerie di Steam.
function Find-Skyrim {
  $st = Join-Path $env:APPDATA 'AtronachRP\impostazioni.json'
  if (Test-Path $st) {
    try {
      $p = (Get-Content $st -Raw -Encoding UTF8 | ConvertFrom-Json).skyrim
      if ($p -and (Test-Path (Join-Path $p 'SkyrimSE.exe'))) { return $p }
    } catch { }
  }
  $steam = Get-SteamPath
  $libs = @($steam)
  $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
  if (Test-Path $vdf) {
    $libs += (Select-String -Path $vdf -Pattern '"path"\s+"(.+)"' | ForEach-Object { $_.Matches[0].Groups[1].Value -replace '\\\\', '\' })
  }
  foreach ($l in ($libs | Select-Object -Unique)) {
    $p = Join-Path $l 'steamapps\common\Skyrim Special Edition'
    if (Test-Path (Join-Path $p 'SkyrimSE.exe')) { return $p }
  }
  return $null
}

function Test-ServerInstallato { return ((Test-Path $NodeExe) -and (Test-Path (Join-Path $ServerDir 'dist_back\skymp5-server.js'))) }

function Test-ServerAcceso { return [bool](Get-NetUDPEndpoint -LocalPort $Porta -ErrorAction SilentlyContinue) }

function Set-Prop($o, $n, $v) { $o | Add-Member -Force -NotePropertyName $n -NotePropertyValue $v }

# Mette nel gioco il client di Reborn RP (quello modificato da Davide) e lo collega al server su questo PC.
# Restituisce il numero di giocatore (profileId).
function Set-ClientReborn($skyrim) {
  $plugins = Join-Path $skyrim 'Data\Platform\Plugins'
  $js = Join-Path $plugins 'skymp5-client.js'
  $nostro = Join-Path $Gamemode 'client\skymp5-client.js'
  $diverso = (-not (Test-Path $js)) -or ((Get-FileHash $js).Hash -ne (Get-FileHash $nostro).Hash)
  if ($diverso) {
    # Copia di sicurezza del client installato dal launcher (una volta sola)
    $backup = Join-Path $Base 'client-originale\skymp5-client.js'
    if ((Test-Path $js) -and -not (Test-Path $backup)) {
      New-Item -ItemType Directory -Force -Path (Split-Path $backup) | Out-Null
      Copy-Item $js $backup
    }
    Copy-Item $nostro $js -Force
    Scrivi 'Client di Reborn RP copiato nel gioco.'
  }
  $cs = Join-Path $plugins 'skymp5-client-settings.txt'
  $s = Get-Content $cs -Raw -Encoding UTF8 | ConvertFrom-Json
  Set-Prop $s 'server-ip' '127.0.0.1'
  Set-Prop $s 'server-port' $Porta
  Set-Prop $s 'master' ''
  Set-Prop $s 'server-master-key' $null
  Set-Prop $s 'server-info-ignore' $true
  if (-not $s.gameData) { Set-Prop $s 'gameData' (New-Object PSObject) }
  $num = $s.gameData.profileId -as [int]
  if (-not $num) { $num = Get-Random -Minimum 100000 -Maximum 999999 }
  Set-Prop $s.gameData 'profileId' $num
  [IO.File]::WriteAllText($cs, ($s | ConvertTo-Json -Depth 5), (New-Object Text.UTF8Encoding($false)))
  return $num
}

# Rende admin il giocatore (file admins.json letto dalla gamemode di Davide).
function Set-Admin($num) {
  $f = Join-Path $ServerDir 'admins.json'
  $lista = @()
  # I numeri si leggono uno per uno: ConvertFrom-Json di PowerShell 5 gestisce male un array di un solo elemento
  if (Test-Path $f) { $lista = @([regex]::Matches((Get-Content $f -Raw), '\d+') | ForEach-Object { [int]$_.Value }) }
  if ($lista -notcontains $num) { $lista += $num }
  [IO.File]::WriteAllText($f, '[' + ($lista -join ',') + ']', (New-Object Text.UTF8Encoding($false)))
}

# Spegne il server di questo pacchetto (guardiano + node) e il "mondo" vuoto del launcher Atronach,
# se e' acceso (occuperebbe la stessa porta). Non tocca altri programmi Node.js.
function Stop-Server {
  $mondo = Join-Path $env:APPDATA 'AtronachRP\mondo'
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($mondo, [StringComparison]::OrdinalIgnoreCase) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains('guardiano.ps1') -and $_.CommandLine.Contains($ServerDir) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($NodeDir, [StringComparison]::OrdinalIgnoreCase) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
