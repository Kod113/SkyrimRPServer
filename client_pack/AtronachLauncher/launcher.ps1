# Atronach RP - Launcher
# Si avvia con un doppio clic su "Avvia Atronach RP.bat" (NON come amministratore).
# Controlla il PC del giocatore, sistema da solo quello che può e avvia il gioco collegato al server.
# Da v0.3: installa da solo SKSE e il client SkyMP, riporta Skyrim alla versione giusta (downgrade)
# e dà il numero di giocatore. Il pulsante grande dice SISTEMA TUTTO finché manca qualcosa, poi GIOCA.
# Con "mondo_locale" in config.json prepara anche un server SkyMP sul PC del giocatore (il suo mondo).
# Specifica: specs/platform/launcher.md
#
# Com'è fatto:
#   launcher.ps1   questo file: i controlli, cosa fanno i pulsanti, l'avvio del gioco
#   finestra.xaml  l'aspetto della finestra (WPF)
#   risorse\       sfondo, icona e carattere del titolo
#
# ATTENZIONE: questo file va salvato come "UTF-8 con BOM", altrimenti Windows PowerShell
# legge male le lettere accentate (è, à, ù).

param(
  # Solo per i test: apre la finestra, salva in questa cartella le immagini di alcuni stati e si chiude.
  # Non modifica niente sul PC.
  [string]$Anteprima = ''
)

$Versione = '0.4.5'

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Xaml
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()

# ------------------------------------------------------------------ impostazioni

$Here = $PSScriptRoot
$Risorse = Join-Path $Here 'risorse'
$Cfg = Get-Content (Join-Path $Here 'config.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$AppDir = Join-Path $env:APPDATA 'AtronachRP'
New-Item -ItemType Directory -Force -Path $AppDir | Out-Null
$StatePath = Join-Path $AppDir 'impostazioni.json'
$LogPath = Join-Path $AppDir 'launcher.log'

function Write-Log($msg) { Add-Content -Path $LogPath -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $msg" -Encoding UTF8 }
if ('è'.Length -ne 1) { Write-Log 'ATTENZIONE: launcher.ps1 non è salvato come UTF-8 con BOM, le lettere accentate si vedranno male' }

# Server personale (facoltativo): %APPDATA%\AtronachRP\server.json, scritto da "Imposta server.bat".
# Serve a chi si collega al server di un altro PC (es. via Tailscale) senza modificare config.json del repo.
$ServerPath = Join-Path $AppDir 'server.json'
$ServerPersonale = $false
if (Test-Path $ServerPath) {
  try {
    $sp = Get-Content $ServerPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($sp.server_ip) { $Cfg.server_ip = [string]$sp.server_ip; $ServerPersonale = $true }
    if ($sp.server_port) { $Cfg.server_port = [int]$sp.server_port }
    if ($ServerPersonale) { Write-Log "Server personale da server.json: $($Cfg.server_ip):$($Cfg.server_port)" }
  } catch { Write-Log "server.json illeggibile, uso config.json ($($_.Exception.Message))" }
}

$State = $null
if (Test-Path $StatePath) { try { $State = Get-Content $StatePath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { $State = $null } }
if (-not $State) { $State = New-Object PSObject }
foreach ($p in 'skyrim', 'profileId', 'clientNuovo', 'mondoAvvisato') {
  if (-not $State.PSObject.Properties[$p]) { $State | Add-Member -NotePropertyName $p -NotePropertyValue $null }
}
function Save-State { $State | ConvertTo-Json | Set-Content -Path $StatePath -Encoding UTF8 }

# ------------------------------------------------------------------ il launcher non deve essere amministratore

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin -and -not $Anteprima) {
  [void][System.Windows.MessageBox]::Show("Hai aperto il launcher come amministratore.`n`nChiudi questa finestra e riaprilo con un normale doppio clic (senza 'Esegui come amministratore').", $Cfg.nome, 'OK', 'Warning')
  exit
}

# ------------------------------------------------------------------ installazione nella cartella fissa
# La copia per i giocatori (quella dello zip, riconoscibile da versione.json) si installa da sola in
# %LOCALAPPDATA%\AtronachRP\launcher, mette l'icona sul Desktop e nel menu Start e si riapre da lì.
# Così il giocatore può aprire lo zip ovunque (anche in Download) e poi dimenticarselo.
# La copia del repo (senza versione.json) non si installa e non si aggiorna: è quella del team.

$InstallDir = Join-Path $env:LOCALAPPDATA 'AtronachRP\launcher'
$CopiaGiocatori = Test-Path (Join-Path $Here 'versione.json')

# Icona sul Desktop e nel menu Start che aprono il launcher della cartella $dir
function Set-Collegamenti($dir) {
  $nome = ($Cfg.nome -replace '[\\/:*?"<>|]', '').Trim()
  $sh = New-Object -ComObject WScript.Shell
  foreach ($cartella in [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) {
    if (-not $cartella) { continue }
    $lnk = Join-Path $cartella "$nome.lnk"
    $s = $sh.CreateShortcut($lnk)
    $s.TargetPath = (Join-Path $dir 'Avvia Atronach RP.bat')
    $s.WorkingDirectory = $dir
    $s.IconLocation = "$(Join-Path $dir 'risorse\icona.ico'),0"
    $s.WindowStyle = 7
    $s.Description = "Apre il launcher di $($Cfg.nome)"
    $s.Save()
    Write-Log "Icona creata: $lnk"
  }
}

if ($CopiaGiocatori -and -not $Anteprima -and ($Here.TrimEnd('\') -ne $InstallDir.TrimEnd('\'))) {
  try {
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    & robocopy.exe $Here $InstallDir /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy ha dato il codice $LASTEXITCODE" }
    Set-Collegamenti $InstallDir
    $State | Add-Member -NotePropertyName installatoAvvisato -NotePropertyValue $false -Force
    Save-State
    Write-Log "Launcher installato in $InstallDir (da $Here)"
    Start-Process -FilePath (Join-Path $InstallDir 'Avvia Atronach RP.bat') -WorkingDirectory $InstallDir -WindowStyle Hidden
    exit
  } catch {
    # Se non riesce a installarsi, il launcher funziona lo stesso da dove è stato aperto.
    Write-Log "Installazione in $InstallDir non riuscita, continuo da $($Here): $($_.Exception.Message)"
  }
}

# ------------------------------------------------------------------ finestra: caricamento

# Legge finestra.xaml, ripete la riga dei controlli una volta per controllo e crea la finestra.
function New-Finestra($quanteRighe) {
  $xaml = [IO.File]::ReadAllText((Join-Path $Here 'finestra.xaml'), [Text.Encoding]::UTF8)
  $m = [regex]::Match($xaml, '(?s)<!--RIGA-->(.*?)<!--/RIGA-->')
  if (-not $m.Success) { throw 'In finestra.xaml mancano i segni <!--RIGA--> e <!--/RIGA-->.' }
  $righe = ''
  for ($i = 0; $i -lt $quanteRighe; $i++) { $righe += $m.Groups[1].Value.Replace('RigaN_', "Riga${i}_") }
  $xaml = $xaml.Substring(0, $m.Index) + $righe + $xaml.Substring($m.Index + $m.Length)
  return [System.Windows.Markup.XamlReader]::Parse($xaml)
}

# Lascia che la finestra si ridisegni e risponda al mouse mentre il launcher sta aspettando qualcosa.
$AzioneVuota = [System.Action]{ $null }
function Invoke-Pump {
  $Window.Dispatcher.Invoke($AzioneVuota, [System.Windows.Threading.DispatcherPriority]::Background)
}

function Wait-Seconds([double]$sec) {
  $fine = [DateTime]::UtcNow.AddSeconds($sec)
  while ([DateTime]::UtcNow -lt $fine -and -not $script:Chiusura) { Start-Sleep -Milliseconds 25; Invoke-Pump }
}

# ------------------------------------------------------------------ finestra: avvisi e domande
# Compaiono sopra la finestra e la bloccano finché non si risponde.
# Restituisce $true (pulsante pieno), $false (l'altro pulsante o Esc) oppure $null (finestra chiusa).

function Show-Dialogo($titolo, $testo, $si = 'OK', $no = $null, [switch]$Campo) {
  if ($script:Chiusura -or $Anteprima) { return $null }
  $UI.VeloTitolo.Text = $titolo
  $UI.VeloTesto.Text = $testo
  $UI.VeloSi.Content = $si
  if ($no) { $UI.VeloNo.Content = $no; $UI.VeloNo.Visibility = 'Visible' } else { $UI.VeloNo.Visibility = 'Collapsed' }
  if ($Campo) { $UI.VeloCampo.Text = ''; $UI.VeloCampo.Visibility = 'Visible' } else { $UI.VeloCampo.Visibility = 'Collapsed' }
  $script:VeloEsito = $null
  $UI.Velo.Visibility = 'Visible'
  if ($Campo) { [void]$UI.VeloCampo.Focus() } else { [void]$UI.VeloSi.Focus() }
  $script:VeloFrame = New-Object System.Windows.Threading.DispatcherFrame
  [System.Windows.Threading.Dispatcher]::PushFrame($script:VeloFrame)
  $script:VeloFrame = $null
  $UI.Velo.Visibility = 'Collapsed'
  return $script:VeloEsito
}

function Close-Dialogo($esito) {
  if (-not $script:VeloFrame) { return }
  $script:VeloEsito = $esito
  $script:VeloFrame.Continue = $false
}

function Show-Info($text, $title = $Cfg.nome) { [void](Show-Dialogo $title $text 'OK') }

function Ask-YesNo($text, $title = 'Serve una conferma') { return ((Show-Dialogo $title $text 'Sì' 'No') -eq $true) }

# Chiede un testo. Restituisce $null se la persona annulla.
function Ask-Text($title, $text) {
  if ((Show-Dialogo $title $text 'Conferma' 'Annulla' -Campo) -ne $true) { return $null }
  return $UI.VeloCampo.Text.Trim()
}

# ------------------------------------------------------------------ Steam e Skyrim

function Get-SteamPath {
  $p = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
  if ($p) { return ($p -replace '/', '\') }
  return 'C:\Program Files (x86)\Steam'
}

function Find-Skyrim {
  if ($State.skyrim -and (Test-Path (Join-Path $State.skyrim 'SkyrimSE.exe'))) { return $State.skyrim }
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

function Get-AcfPath($skyrim) {
  # ...\steamapps\common\Skyrim Special Edition  ->  ...\steamapps\appmanifest_489830.acf
  return (Join-Path (Split-Path (Split-Path $skyrim -Parent) -Parent) 'appmanifest_489830.acf')
}

function Get-SettingsPath { return (Join-Path $script:Skyrim 'Data\Platform\Plugins\skymp5-client-settings.txt') }

function Get-SteamProcess { return (Get-Process -Name steam -ErrorAction SilentlyContinue | Select-Object -First 1) }

function Test-SteamElevated {
  $s = Get-SteamProcess
  if (-not $s) { return $false }
  $h = $null
  try { $h = $s.Handle } catch {}
  return (-not $h)
}

function Close-Steam {
  if (-not (Get-SteamProcess)) { return $true }
  Start-Process 'steam://exit'
  for ($i = 0; $i -lt 30; $i++) {
    Wait-Seconds 1
    if (-not (Get-SteamProcess)) { Wait-Seconds 2; return $true }
  }
  return $false
}

# Programmi che non devono avere la spunta "Esegui come amministratore"
$AdminPattern = 'skyrim|skse|skymp|steam|mod ?organizer'

function Get-AdminFlags {
  $res = @()
  foreach ($hive in 'HKCU', 'HKLM') {
    $key = "${hive}:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers"
    $item = Get-Item $key -ErrorAction SilentlyContinue
    if (-not $item) { continue }
    foreach ($name in $item.GetValueNames()) {
      $val = [string]$item.GetValue($name)
      if ($name -match $AdminPattern -and $val -match 'RUNASADMIN') {
        $res += [pscustomobject]@{ Hive = $hive; Key = $key; Name = $name; Value = $val }
      }
    }
  }
  return $res
}

# ------------------------------------------------------------------ funzioni della v0.3 (installazione automatica)

# File scritto dal launcher dopo aver installato il client: dice quale versione di SkyMP c'è in questa cartella di Skyrim.
function Get-ClientMarkerPath { return (Join-Path $script:Skyrim 'atronach-skymp-client.txt') }
function Get-SkyrimVersion { return (Get-Item (Join-Path $script:Skyrim 'SkyrimSE.exe')).VersionInfo.FileVersion }

# Apre Steam se serve e aspetta che sia pronto per 5 secondi di fila (durante un suo aggiornamento si riavvia).
function Wait-SteamReady {
  if (-not (Get-SteamProcess)) { Set-Status 'Apro Steam…'; Start-Process 'steam://open/main' }
  $t = 0; $ok = 0
  while ($ok -lt 5 -and $t -lt 300 -and -not $script:Chiusura) {
    if (Test-SteamReady) { $ok++ } else { $ok = 0 }
    if ($ok -eq 0) { Set-Status "Aspetto che Steam sia pronto (aggiornamento o accesso)… $t s" }
    Wait-Seconds 1; $t++
  }
  if ($script:Chiusura) { return $false }
  if ($ok -lt 5) {
    Write-Log 'Steam non pronto entro 5 minuti'
    Show-Info 'Steam non è pronto. Apri Steam, entra con il tuo account (e aspetta che finisca di aggiornarsi), poi riprova.' 'Steam non è pronto'
    return $false
  }
  Write-Log "Steam pronto dopo $t s"
  return $true
}

function Test-AutoUpdateOff {
  if (-not $script:Skyrim) { return $false }
  $acf = Get-AcfPath $script:Skyrim
  if (-not (Test-Path $acf)) { return $false }
  $m = Select-String -Path $acf -Pattern '"AutoUpdateBehavior"\s+"(\d)"'
  return [bool]($m -and $m.Matches[0].Groups[1].Value -eq '1')
}

# "Aggiorna solo quando lo avvio": Steam lo legge da appmanifest_489830.acf, che si cambia solo a Steam chiuso.
function Set-AutoUpdateOff {
  $acf = Get-AcfPath $script:Skyrim
  if (-not (Test-Path $acf)) { Show-Info 'Non trovo il file di Steam per Skyrim: chiedi aiuto allo staff.' 'File di Steam non trovato'; return $false }
  if (Get-SteamProcess) {
    if (-not (Ask-YesNo 'Devo chiudere Steam un attimo per bloccare gli aggiornamenti automatici di Skyrim. Lo chiudo adesso?')) { return $false }
    Set-Status 'Chiudo Steam…'
    if (-not (Close-Steam)) { Show-Info 'Non riesco a chiudere Steam. Chiudilo tu (anche dall''icona vicino all''orologio) e riprova.' 'Steam è ancora aperto'; return $false }
  }
  $txt = Get-Content $acf -Raw
  if ($txt -match '"AutoUpdateBehavior"\s+"\d"') {
    $txt = $txt -replace '("AutoUpdateBehavior"\s+)"\d"', '$1"1"'
    [System.IO.File]::WriteAllText($acf, $txt)
    Write-Log 'AutoUpdateBehavior impostato a 1'
    return $true
  }
  Show-Info 'Impostazione non trovata: fallo a mano (Steam > Skyrim > Proprietà > Aggiornamenti > "solo quando lo avvio").' 'Impostazione non trovata'
  return $false
}

function Get-FreeGB($path) {
  try { return [math]::Floor((New-Object System.IO.DriveInfo([System.IO.Path]::GetPathRoot($path))).AvailableFreeSpace / 1GB) } catch { return $null }
}

# Scarica un file mostrando i MB scaricati, senza bloccare la finestra.
function Get-File($url, $dest, $label) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  if (Test-Path $dest) { Remove-Item $dest -Force }
  $wc = New-Object System.Net.WebClient
  $wc.Headers.Add('User-Agent', 'AtronachRP-Launcher')
  Write-Log "Scarico $url"
  $task = $wc.DownloadFileTaskAsync($url, $dest)
  while (-not $task.IsCompleted -and -not $script:Chiusura) {
    $mb = 0
    if (Test-Path $dest) { $mb = [math]::Round((Get-Item $dest).Length / 1MB) }
    Set-Status "Scarico $label… $mb MB"
    Wait-Seconds 1
  }
  if ($script:Chiusura) { $wc.CancelAsync(); throw 'Launcher chiuso durante il download' }
  $wc.Dispose()
  if ($task.IsFaulted -or -not (Test-Path $dest)) {
    $err = if ($task.Exception) { $task.Exception.InnerException.Message } else { 'file non scaricato' }
    throw "Download di $label non riuscito: $err"
  }
  Write-Log "Scaricato $label ($([math]::Round((Get-Item $dest).Length / 1MB)) MB)"
}

# Estrae .zip e .7z con tar.exe di Windows. Se tar non sa leggere il .7z (Windows 10 vecchi),
# scarica 7zr.exe (l'estrattore ufficiale e gratuito di 7-Zip) e usa quello.
function Expand-Any($archive, $dest) {
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  & tar.exe -xf $archive -C $dest 2>$null
  if ($LASTEXITCODE -eq 0) { return }
  if ($archive -notlike '*.7z') { Expand-Archive -Path $archive -DestinationPath $dest -Force; return }
  Write-Log 'tar non legge il .7z: uso 7zr.exe'
  $sz = Join-Path $AppDir '7zr.exe'
  if (-not (Test-Path $sz)) { Get-File $Cfg.estrattore_7z_url $sz 'l''estrattore 7-Zip' }
  & $sz x $archive "-o$dest" -y | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Estrazione di $(Split-Path $archive -Leaf) non riuscita" }
}

# Copia una cartella dentro un'altra sovrascrivendo (robocopy: codici da 0 a 7 = riuscito).
function Copy-Tree($from, $to) {
  & robocopy.exe $from $to /E /R:2 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Copia da $from non riuscita (robocopy $LASTEXITCODE)" }
}

function Test-SkyrimClosed {
  if (-not (Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue)) { return $true }
  Show-Info 'Skyrim è aperto. Chiudilo e premi di nuovo il pulsante.' 'Skyrim è aperto'
  return $false
}

# ------------------------------------------------------------------ downgrade alla 1.6.1170 (console di Steam)
# I file arrivano dai server di Steam con l'account del giocatore: non ridistribuiamo niente.
# Il giocatore fa solo Ctrl+V e Invio nella console; quando un download finisce, il launcher prepara il successivo.

function Read-NewLog($path, $from) {
  if (-not (Test-Path $path)) { return '' }
  $fs = [System.IO.File]::Open($path, 'Open', 'Read', 'ReadWrite')
  try {
    if ($fs.Length -le $from) { return '' }
    [void]$fs.Seek($from, 'Begin')
    return (New-Object System.IO.StreamReader($fs)).ReadToEnd()
  } finally { $fs.Close() }
}

function Get-FolderMB($dir) {
  if (-not (Test-Path $dir)) { return 0 }
  $sum = (Get-ChildItem $dir -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  return [math]::Round($sum / 1MB)
}

# Aspetta la fine di un download_depot. Fonte principale: Steam\logs\console_log.txt ("Depot download complete").
# Se il log non c'è, considera finito il download quando la cartella non cresce più per 3 minuti.
function Wait-Depot($depot, $dir, $log, $from, $step, $steps) {
  $t = 0; $lastMB = -1; $still = 0
  while ($t -lt 4 * 3600 -and -not $script:Chiusura) {
    $new = Read-NewLog $log $from
    $m = [regex]::Match($new, "Depot download complete[^`n]*depot_$depot[^`n]*")
    if ($m.Success) {
      $p = [regex]::Match($m.Value, '"([^"]+)"')
      $path = if ($p.Success) { $p.Groups[1].Value } else { $dir }
      return [pscustomobject]@{ Ok = $true; Path = $path; Error = $null }
    }
    $f = [regex]::Match($new, "Depot download failed[^`n]*")
    if ($f.Success) { return [pscustomobject]@{ Ok = $false; Path = $dir; Error = $f.Value } }
    if ($t % 5 -eq 0) {
      $mb = Get-FolderMB $dir
      if ($mb -eq 0 -and $t -ge 60) { Set-Status "Passo $step di ${steps}: non vedo ancora il download. Hai incollato il comando nella console di Steam (Ctrl+V e Invio)?" 'Downgrade di Skyrim' }
      else { Set-Status "Passo $step di ${steps}: Steam sta scaricando… $mb MB" 'Downgrade di Skyrim' }
      if (-not (Test-Path $log)) {
        if ($mb -gt 0 -and $mb -eq $lastMB) { $still += 5 } else { $still = 0 }
        if ($still -ge 180) { return [pscustomobject]@{ Ok = $true; Path = $dir; Error = $null } }
      }
      $lastMB = $mb
    }
    Wait-Seconds 1; $t++
  }
  return [pscustomobject]@{ Ok = $false; Path = $dir; Error = $(if ($script:Chiusura) { 'launcher chiuso' } else { 'tempo scaduto (4 ore)' }) }
}

# Lingua del gioco scelta in Steam (UserConfig "language" in appmanifest_489830.acf), es. "italian". $null se non si legge.
# I depot del downgrade sono quelli inglesi: con un'altra lingua restano file di due versioni mescolati
# (voci e testi della lingua più nuovi, il resto alla 1.6.1170) e il gioco si chiude appena carica i file.
function Get-SteamLanguage {
  $acf = Get-AcfPath $script:Skyrim
  if (-not (Test-Path $acf)) { return $null }
  $m = [regex]::Match((Get-Content $acf -Raw), '"language"\s+"([^"]*)"')
  if ($m.Success -and $m.Groups[1].Value) { return $m.Groups[1].Value.ToLower() }
  return $null
}

# Lingua dei testi del gioco. I file di testo di tutte le lingue (Strings, traduzioni dell'interfaccia) sono già
# nei file del gioco alla 1.6.1170, anche dopo il downgrade inglese: il depot della lingua italiana (489835) contiene
# solo le voci (Skyrim - Voices_it0.bsa) e Skyrim_Default.ini. Basta quindi dire a Skyrim.ini quale lingua leggere:
# testi da config.json (lingua.testi, es. ITALIAN) e voci dei file che ci sono davvero (lingua.voci, es. en).
# Se Skyrim.ini non c'è ancora (gioco mai avviato) lo crea come fa il gioco, copiando Skyrim_Default.ini.
function Get-SkyrimIniPath { Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'My Games\Skyrim Special Edition\Skyrim.ini' }

function Get-LinguaTesti { if ($Cfg.lingua -and $Cfg.lingua.testi) { ([string]$Cfg.lingua.testi).ToUpper() } else { 'ENGLISH' } }

function Get-LinguaVoci {
  $v = if ($Cfg.lingua -and $Cfg.lingua.voci) { ([string]$Cfg.lingua.voci).ToLower() } else { 'en' }
  # le voci di una lingua si usano solo se il loro archivio è davvero nella cartella del gioco
  if ($v -ne 'en' -and $script:Skyrim -and -not (Test-Path (Join-Path $script:Skyrim "Data\Skyrim - Voices_${v}0.bsa"))) { return 'en' }
  return $v
}

function Set-SkyrimIniLingua {
  $ini = Get-SkyrimIniPath
  if (-not (Test-Path $ini)) {
    $def = if ($script:Skyrim) { Join-Path $script:Skyrim 'Skyrim_Default.ini' } else { $null }
    if (-not $def -or -not (Test-Path $def)) { return }
    New-Item -ItemType Directory -Force -Path (Split-Path $ini) | Out-Null
    Copy-Item $def $ini
    Write-Log 'Skyrim.ini creato da Skyrim_Default.ini'
  }
  $testi = Get-LinguaTesti
  $voci = Get-LinguaVoci
  $t = [System.IO.File]::ReadAllText($ini)
  if ($t -match '(?mi)^sLanguage=') { $n = $t -replace '(?mi)^sLanguage=[^\r\n]*', "sLanguage=$testi" }
  elseif ($t -match '(?mi)^\[General\][^\r\n]*') { $n = $t -replace '(?mi)^(\[General\][^\r\n]*)', "`$1`r`nsLanguage=$testi" }
  else { $n = $t.TrimEnd() + "`r`n[General]`r`nsLanguage=$testi`r`n" }
  $n = $n -replace 'Skyrim - Voices_\w+0\.bsa', "Skyrim - Voices_${voci}0.bsa"
  if ($n -ne $t) {
    $copia = Join-Path $AppDir 'Skyrim.ini.prima-del-launcher'
    if (-not (Test-Path $copia)) { Copy-Item $ini $copia -Force }
    [System.IO.File]::WriteAllText($ini, $n)
    Write-Log "Skyrim.ini: testi $testi, voci $voci"
  }
}

function Invoke-Downgrade {
  if (-not (Test-SkyrimClosed)) { return }
  $steam = Get-SteamPath
  $app = $Cfg.downgrade.app
  $depots = @($Cfg.downgrade.depot)
  $content = Join-Path $steam "steamapps\content\app_$app"

  # prima di tutto Steam non deve rifare l'aggiornamento
  if (-not (Test-AutoUpdateOff)) { if (-not (Set-AutoUpdateOff)) { return } }

  $lingua = Get-SteamLanguage
  if ($lingua -and $lingua -ne 'english') {
    Write-Log "Lingua di Skyrim in Steam: $lingua (serve english per il downgrade)"
    Show-Info ("Skyrim è in lingua '$lingua' su Steam, ma il downgrade alla $($Cfg.versione_skyrim) ha solo i file inglesi: " +
      "mescolati con quelli della tua lingua, il gioco si chiude appena parte.`n`n" +
      "Su Steam: tasto destro su Skyrim Special Edition > Proprietà > Lingua > English. Aspetta che Steam finisca di scaricare, " +
      "poi premi di nuovo SISTEMA TUTTO.`n`nIl gioco resterà in italiano: i testi italiani sono già nei file del gioco e li imposto io.") 'Prima serve la lingua inglese'
    return
  }

  $free = Get-FreeGB $steam
  if ($free -ne $null -and $free -lt $Cfg.downgrade.spazio_libero_gb) {
    if (-not (Ask-YesNo "Sul disco di Steam ci sono solo $free GB liberi: per il downgrade ne servono circa $($Cfg.downgrade.spazio_libero_gb). Provo lo stesso?" 'Poco spazio sul disco')) { return }
  }

  if (-not (Ask-YesNo ("Steam ha installato una versione di Skyrim troppo nuova per SkyMP. La riporto alla $($Cfg.versione_skyrim).`n`n" +
      "Apro la console di Steam e copio io il comando. Tu fai solo: clic nella barra in basso della console, Ctrl+V, Invio.`n`n" +
      "Lo faremo $($depots.Count) volte, una alla volta: ti avviso io. Il download può durare parecchio. Cominciamo?") 'Downgrade di Skyrim')) { return }

  if (-not (Wait-SteamReady)) { return }
  $log = Join-Path $steam 'logs\console_log.txt'
  $paths = @()
  $i = 0
  foreach ($d in $depots) {
    $i++
    $cmd = "download_depot $app $($d.depot) $($d.manifest)"
    $dir = Join-Path $content "depot_$($d.depot)"
    $key = "depot_$($d.depot)"
    if ($State.PSObject.Properties[$key] -and $State.$key -eq [string]$d.manifest -and (Test-Path $dir)) {
      Write-Log "Depot $($d.depot) già scaricato"; $paths += $dir; continue
    }
    $from = if (Test-Path $log) { (Get-Item $log).Length } else { 0 }
    [System.Windows.Clipboard]::SetText($cmd)
    Start-Process 'steam://open/console'
    Write-Log "Comando copiato: $cmd"
    Show-Info ("Ho copiato il comando. Nella console di Steam:`n  1. clic nella barra in basso`n  2. Ctrl+V`n  3. Invio`n`n" +
      "Poi premi OK qui. Non chiudere Steam: ti avviso io quando ha finito.") "Downgrade: passo $i di $($depots.Count)"
    $r = Wait-Depot $d.depot $dir $log $from $i $depots.Count
    if (-not $r.Ok) {
      Write-Log "Depot $($d.depot) non riuscito: $($r.Error)"
      if (-not $script:Chiusura) { Show-Info "Il download $i di $($depots.Count) non è andato a buon fine ($($r.Error)).`n`nPremi di nuovo SISTEMA TUTTO per riprovare, oppure 'Report per lo staff'." 'Download non riuscito' }
      return
    }
    Write-Log "Depot $($d.depot) scaricato in $($r.Path)"
    $State | Add-Member -Force -NotePropertyName $key -NotePropertyValue ([string]$d.manifest); Save-State
    $paths += $r.Path
  }

  if (-not (Test-SkyrimClosed)) { return }
  Set-Status 'Copio i file nella cartella di Skyrim…' 'Downgrade di Skyrim'
  foreach ($p in $paths) { Copy-Tree $p $script:Skyrim; Write-Log "Copiato $p" }

  # Il catalogo delle Creations scritto dalla 1.7 manda in crash la 1.6: si toglie (copia in AppData).
  $cc = Join-Path $env:LOCALAPPDATA 'Skyrim Special Edition\ContentCatalog.txt'
  if (Test-Path $cc) { Move-Item $cc (Join-Path $AppDir 'ContentCatalog.txt.vecchio') -Force; Write-Log 'Spostato ContentCatalog.txt' }

  $v = Get-SkyrimVersion
  if ($v -like "$($Cfg.versione_skyrim)*") {
    Write-Log "Downgrade riuscito: $v"
    try { Set-SkyrimIniLingua } catch { Write-Log "Set-SkyrimIniLingua: $($_.Exception.Message)" }
    Set-Status 'Libero lo spazio dei file scaricati…' 'Downgrade di Skyrim'
    Remove-Item $content -Recurse -Force -ErrorAction SilentlyContinue
    foreach ($d in $depots) { $State.PSObject.Properties.Remove("depot_$($d.depot)") }
    Save-State
    Show-Info "Fatto: Skyrim è alla versione ${v}." 'Downgrade riuscito'
  } else {
    Write-Log "Dopo il downgrade la versione è ancora $v"
    Show-Info "La copia è finita ma Skyrim risulta ancora alla versione ${v}.`n`nPremi 'Report per lo staff' e mandalo sul Discord." 'Downgrade non riuscito'
  }
}

# ------------------------------------------------------------------ installazione di SKSE e del client SkyMP

# Versione del loader di SKSE (es. "2.2.6"), letta dalle proprietà del file (FileVersion 0,2,2,6). $null se manca.
function Get-SkseLoaderVersion {
  $l = Join-Path $script:Skyrim 'skse64_loader.exe'
  if (-not (Test-Path $l)) { return $null }
  try { $v = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($l); return "$($v.FileMinorPart).$($v.FileBuildPart).$($v.FilePrivatePart)" } catch { return $null }
}

# SKSE è a posto se c'è la DLL per la nostra versione di Skyrim E il loader è della stessa versione di SKSE.
# Non basta la DLL: un SKSE vecchio messo da Vortex o a mano può lasciare il loader 2.2.5 accanto alla DLL
# della 1.6.1170, e il gioco si ferma con "You are using a newer version of Skyrim than this version of SKSE64 supports".
function Test-SkseOk {
  if (-not (Test-Path (Join-Path $script:Skyrim $Cfg.skse.dll))) { return $false }
  return ((Get-SkseLoaderVersion) -eq [string]$Cfg.skse.versione)
}

function Test-ClientOk {
  if (-not (Test-Path (Get-SettingsPath))) { return $false }
  if (-not (Test-Path (Join-Path $script:Skyrim 'Data\Platform\Plugins\skymp5-client.js'))) { return $false }
  $mk = Get-ClientMarkerPath
  return ((Test-Path $mk) -and ((Get-Content $mk -Raw).Trim() -eq $Cfg.skymp_client.versione))
}

# Estrae l'archivio di SKSE e copia: i file .exe/.dll nella cartella di Skyrim, la sua cartella Data in Data.
function Install-SkseFrom($archive, $tmp) {
  $x = Join-Path $tmp 'skse'
  Set-Status 'Estraggo SKSE…'
  Expand-Any $archive $x
  $loader = Get-ChildItem $x -Recurse -Filter 'skse64_loader.exe' | Select-Object -First 1
  if (-not $loader) { throw 'Nel pacchetto di SKSE non trovo skse64_loader.exe' }
  $root = $loader.DirectoryName
  # Prima di copiare tolgo il file vecchio: se è un collegamento di Vortex (hard link), copiarci sopra
  # cambierebbe anche la copia di Vortex. Il vecchio loader resta da parte come .vecchio.
  Get-ChildItem $root -File | Where-Object { $_.Extension -in '.exe', '.dll' } | ForEach-Object {
    $dest = Join-Path $script:Skyrim $_.Name
    if (Test-Path $dest) {
      if ($_.Name -eq 'skse64_loader.exe') { Move-Item $dest "$dest.vecchio" -Force } else { Remove-Item $dest -Force }
    }
    Copy-Item $_.FullName $dest -Force
  }
  if (Test-Path (Join-Path $root 'Data')) { Copy-Tree (Join-Path $root 'Data') (Join-Path $script:Skyrim 'Data') }
  if (-not (Test-SkseOk)) { throw "Dopo l'installazione manca ancora $($Cfg.skse.dll): il file di SKSE non è la versione $($Cfg.skse.versione)" }
  Write-Log "SKSE $($Cfg.skse.versione) installato da $(Split-Path $archive -Leaf)"
}

# Se SKSE non si scarica in automatico, il giocatore lo mette in Download: lo prendiamo da lì.
# Il nome del file è quello del link in config.json (es. skse64_2_02_06.7z).
function Find-SkseInDownloads {
  $dl = Join-Path $env:USERPROFILE 'Downloads'
  $base = [System.IO.Path]::GetFileNameWithoutExtension((Split-Path $Cfg.skse.url -Leaf))
  return (Get-ChildItem $dl -Filter "$base*.7z" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1)
}

function Install-Skse($tmp) {
  $local = Find-SkseInDownloads
  if ($local) { Install-SkseFrom $local.FullName $tmp; return $true }
  $a = Join-Path $tmp 'skse.7z'
  try { Get-File $Cfg.skse.url $a "SKSE $($Cfg.skse.versione)" }
  catch {
    Write-Log $_
    Show-Info ("Non riesco a scaricare SKSE da solo (il sito a volte blocca i download automatici).`n`n" +
      "Ti apro il sito: scarica la build $($Cfg.skse.versione) (per la versione $($Cfg.versione_skyrim) del gioco), " +
      "lasciala nella cartella Download e premi di nuovo il pulsante: la trovo io.") 'SKSE da scaricare a mano'
    Start-Process $Cfg.skse.sito
    return $false
  }
  Install-SkseFrom $a $tmp
  return $true
}

function Install-Client($tmp) {
  $settings = Get-SettingsPath
  $old = $null
  if (Test-Path $settings) { $old = Get-Content $settings -Raw -Encoding UTF8; Copy-Item $settings (Join-Path $AppDir 'skymp5-client-settings.prima-del-launcher.txt') -Force }
  $z = Join-Path $tmp 'skymp-client.zip'
  Get-File $Cfg.skymp_client.url $z "SkyMP ($($Cfg.skymp_client.versione))"
  Set-Status 'Installo SkyMP nella cartella di Skyrim…'
  Expand-Any $z (Join-Path $script:Skyrim 'Data')
  if ($old) { [System.IO.File]::WriteAllText($settings, $old) }
  else { $State.clientNuovo = $true; Save-State }
  # La password di rete del client ufficiale (skymp.net) non va con il server del nostro client: la togliamo,
  # così tutti i PC con il launcher hanno lo stesso client e si collegano tra loro.
  $pw = Join-Path $script:Skyrim 'Data\Platform\Distribution\password'
  if (Test-Path $pw) { Move-Item $pw (Join-Path $AppDir 'password.client-ufficiale') -Force; Write-Log 'Spostata la password del client ufficiale' }
  Set-Content -Path (Get-ClientMarkerPath) -Value $Cfg.skymp_client.versione -Encoding ASCII
  Write-Log "Client SkyMP $($Cfg.skymp_client.versione) installato"
}

function Install-SkyMP {
  if (-not (Test-SkyrimClosed)) { return }
  $tmp = Join-Path $AppDir 'download'
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  try {
    if (-not (Test-SkseOk)) { if (-not (Install-Skse $tmp)) { return } }
    if (-not (Test-ClientOk)) { Install-Client $tmp }
    Set-Status 'SkyMP installato.'
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}

# ------------------------------------------------------------------ numero di giocatore e server

# Il nostro client (jqntn), prima di collegarsi, chiede a skymp.net le informazioni sul server ("serverinfo").
# Con questo SkyrimPlatform quella richiesta va in errore ("__filename is not defined") e il client resta al menu
# principale senza mai collegarsi. Con "server-info-ignore" il client salta la richiesta e va dritto a server-ip:server-port.
# Si controlla a ogni GIOCA (non costa niente).
function Set-ClientPulito {
  $path = Get-SettingsPath
  if (-not (Test-Path $path)) { Write-Log "Set-ClientPulito: manca $path"; return }
  $s = Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($s.'server-info-ignore' -ne $true) {
    $s | Add-Member -Force -NotePropertyName 'server-info-ignore' -NotePropertyValue $true
    [System.IO.File]::WriteAllText($path, ($s | ConvertTo-Json -Depth 5))
    Write-Log 'Client: attivato server-info-ignore'
  }
}

function Set-ClientServer {
  $path = Get-SettingsPath
  $backup = Join-Path $AppDir 'skymp5-client-settings.originale.txt'
  if (-not (Test-Path $backup)) { Copy-Item $path $backup }
  $s = Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($Cfg.usa_profile_id -and -not $State.profileId) {
    # Chi aveva già un numero (dato dallo staff, prima del launcher) lo tiene; gli altri ne ricevono uno nuovo.
    $vecchio = if ($s.gameData) { $s.gameData.profileId -as [int] } else { $null }
    if ($vecchio -and -not $State.clientNuovo) { $State.profileId = $vecchio }
    else { $State.profileId = Get-Random -Minimum 100000 -Maximum 999999 }
    Save-State
    Write-Log "Numero di giocatore: $($State.profileId)"
    Show-Info "Il tuo numero di giocatore è $($State.profileId).`n`nScrivilo allo staff sul Discord: serve a riconoscere il tuo personaggio. Lo trovi sempre anche qui nel launcher." 'Numero di giocatore'
  }
  $s | Add-Member -Force -NotePropertyName 'server-ip' -NotePropertyValue $Cfg.server_ip
  $s | Add-Member -Force -NotePropertyName 'server-port' -NotePropertyValue ([int]$Cfg.server_port)
  if ($Cfg.usa_profile_id) {
    # Modalità senza login (offline mode): niente master server, si entra con il numero di giocatore
    $s | Add-Member -Force -NotePropertyName 'master' -NotePropertyValue ''
    $s | Add-Member -Force -NotePropertyName 'server-master-key' -NotePropertyValue $null
    if (-not $s.gameData) { $s | Add-Member -Force -NotePropertyName 'gameData' -NotePropertyValue (New-Object PSObject) }
    $s.gameData | Add-Member -Force -NotePropertyName 'profileId' -NotePropertyValue ([int]$State.profileId)
    $s | Add-Member -Force -NotePropertyName 'server-info-ignore' -NotePropertyValue $true
  }
  [System.IO.File]::WriteAllText($path, ($s | ConvertTo-Json -Depth 5))
  Write-Log "Client impostato su $($Cfg.server_ip):$($Cfg.server_port)"
}

# ------------------------------------------------------------------ il tuo mondo (server SkyMP sul PC del giocatore)
# Se config.json ha "mondo_locale" attivo e il server è 127.0.0.1, il launcher prepara un server SkyMP
# tutto suo in %APPDATA%\AtronachRP\mondo (Node.js portatile + server della stessa release del client)
# e lo accende quando si preme GIOCA. Niente installazioni in Windows e niente amministratore.

$MondoDir = Join-Path $AppDir 'mondo'
function Get-ServerDir { return (Join-Path $MondoDir 'skymp-server') }
function Get-NodePath { $p = Join-Path $MondoDir 'node\node.exe'; if (Test-Path $p) { return $p } else { return $null } }

function Test-MondoLocale {
  return [bool]($Cfg.mondo_locale -and $Cfg.mondo_locale.attivo -and ($Cfg.server_ip -in '127.0.0.1', 'localhost'))
}

function Test-MondoOk {
  return [bool]((Get-NodePath) -and (Test-Path (Join-Path (Get-ServerDir) 'dist_back\skymp5-server.js')))
}

# Impostazioni del server: i file .esm sono quelli della cartella di Skyrim di questo PC.
function Write-MondoSettings {
  $data = Join-Path $script:Skyrim 'Data'
  $esm = 'Skyrim.esm', 'Update.esm', 'Dawnguard.esm', 'HearthFires.esm', 'Dragonborn.esm'
  $s = [ordered]@{
    name        = [string]$Cfg.mondo_locale.nome
    dataDir     = 'data'
    loadOrder   = @($esm | ForEach-Object { (Join-Path $data $_) -replace '\\', '/' })
    port        = [int]$Cfg.server_port
    maxPlayers  = 10
    offlineMode = $true
    master      = ''
    npcEnabled  = $false
    npcSettings = @{}
  }
  # Con i moduli il server parte da atronach-avvio.js (gamemode.js + moduli), altrimenti da gamemode.js
  if ((Get-ModuliAvvio).Count) { $s['gamemodePath'] = $AvvioGamemode }
  # Impostazioni in più chieste dal gamemode del team (config.json -> gamemode.impostazioni_server)
  if ($Cfg.gamemode -and $Cfg.gamemode.impostazioni_server) {
    foreach ($p in $Cfg.gamemode.impostazioni_server.PSObject.Properties) { $s[$p.Name] = $p.Value }
  }
  # Senza BOM: Node non legge il JSON con il BOM
  [System.IO.File]::WriteAllText((Join-Path (Get-ServerDir) 'server-settings.json'), ($s | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding($false)))
}

function Install-Mondo {
  $tmp = Join-Path $AppDir 'download'
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  New-Item -ItemType Directory -Force -Path $MondoDir | Out-Null
  try {
    if (-not (Get-NodePath)) {
      $z = Join-Path $tmp 'node.zip'
      Get-File $Cfg.mondo_locale.node_url $z "Node.js $($Cfg.mondo_locale.node_versione)"
      # Controllo che il file sia proprio quello pubblicato da nodejs.org
      if ((Get-FileHash $z -Algorithm SHA256).Hash -ne ([string]$Cfg.mondo_locale.node_sha256).ToUpper()) { throw 'Il file di Node.js scaricato non è quello giusto (controllo SHA-256 non riuscito)' }
      Set-Status 'Estraggo Node.js…'
      $x = Join-Path $tmp 'node'
      Expand-Any $z $x
      $exe = Get-ChildItem $x -Recurse -Filter 'node.exe' | Select-Object -First 1
      if (-not $exe) { throw 'Nel pacchetto di Node.js non trovo node.exe' }
      $dest = Join-Path $MondoDir 'node'
      if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
      Move-Item $exe.DirectoryName $dest
      Write-Log "Node.js $($Cfg.mondo_locale.node_versione) pronto in $dest"
    }
    if (-not (Test-Path (Join-Path (Get-ServerDir) 'dist_back\skymp5-server.js'))) {
      $z = Join-Path $tmp 'skymp-server.zip'
      Get-File $Cfg.mondo_locale.server_url $z 'il server SkyMP'
      Set-Status 'Preparo il tuo mondo…'
      Expand-Any $z $MondoDir
      if (-not (Test-Path (Join-Path (Get-ServerDir) 'dist_back\skymp5-server.js'))) { throw 'Nel pacchetto del server non trovo skymp-server\dist_back\skymp5-server.js' }
      Write-Log "Server SkyMP pronto in $(Get-ServerDir)"
    }
    Write-MondoSettings
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}

# Il server è acceso se qualcuno ascolta sulla porta UDP del gioco (può essere anche un server avviato a mano).
function Test-PortaInUso($port) {
  try { return [bool](Get-NetUDPEndpoint -LocalPort $port -ErrorAction Stop) } catch { return $false }
}

# ------------------------------------------------------------------ il launcher si aggiorna da solo
# A ogni apertura la copia dei giocatori chiede a GitHub l'ultimo commit di client_pack/AtronachLauncher
# sul ramo di config.json (aggiornamento_launcher.ramo, di solito "main"). Se ci sono file cambiati
# li scarica, li controlla con l'hash di git, li mette al posto dei vecchi e riapre il launcher.
# Così basta cambiare un file su main (per esempio l'indirizzo del server in config.json)
# e tutti i giocatori lo ricevono alla prossima apertura, senza riscaricare lo zip.
# versione.json (accanto a questo file) dice quale commit e quali file ha il giocatore: lo scrive
# la Action "Pacchetto launcher" nello zip, poi lo aggiorna il launcher stesso.

# Elenco dei file di una cartella del repo a un commit, con le sottocartelle: rel = percorso dentro la cartella.
function Get-FileGitHub($repo, $cartella, $ref, $rel = '') {
  $out = @()
  foreach ($f in (Invoke-GitHub $repo "contents/$($cartella)?ref=$ref")) {
    $r = if ($rel) { "$rel/$($f.name)" } else { [string]$f.name }
    if ($f.type -eq 'dir') { $out += Get-FileGitHub $repo "$cartella/$($f.name)" $ref $r }
    elseif ($f.type -eq 'file') { $out += [pscustomobject]@{ Rel = $r; Sha = [string]$f.sha; Url = [string]$f.download_url } }
  }
  return $out
}

# $true = il launcher è stato aggiornato e si sta riaprendo (la finestra va chiusa)
function Update-Launcher {
  $a = $Cfg.aggiornamento_launcher
  if (-not $CopiaGiocatori -or -not $a) { return $false }
  $vp = Join-Path $Here 'versione.json'
  $ora = $null
  try { $ora = Get-Content $vp -Raw -Encoding UTF8 | ConvertFrom-Json } catch { }
  Set-Status 'Controllo se c''è un launcher nuovo…' 'Aggiornamento'
  $c = @(Invoke-GitHub $a.repo "commits?sha=$($a.ramo)&path=$($a.cartella)&per_page=1")
  if (-not $c -or -not $c[0].sha) { throw "Su GitHub non trovo il launcher ($($a.cartella), ramo $($a.ramo))" }
  $commit = [string]$c[0].sha
  if ($ora -and $ora.commit -eq $commit) { Write-Log "Launcher già aggiornato ($($commit.Substring(0, 7)))"; return $false }

  $file = @(Get-FileGitHub $a.repo $a.cartella $commit | Where-Object { $_.Rel -notin @($a.escludi) })
  if (-not ($file | Where-Object { $_.Rel -eq 'launcher.ps1' })) { throw 'Nella cartella del launcher su GitHub non c''è launcher.ps1' }
  $nuovi = @($file | Where-Object { -not ($ora -and $ora.file -and ($ora.file.($_.Rel) -eq $_.Sha) -and (Test-Path (Join-Path $Here $_.Rel))) })
  $info = [ordered]@{ commit = $commit; file = [ordered]@{} }
  foreach ($f in $file) { $info.file[$f.Rel] = $f.Sha }
  $scriviInfo = { [System.IO.File]::WriteAllText($vp, ($info | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false))) }
  if (-not $nuovi) { & $scriviInfo; Write-Log "Launcher: commit $($commit.Substring(0, 7)) senza file cambiati"; return $false }

  # Scarico tutto in una cartella a parte: i file vecchi si toccano solo se sono arrivati tutti interi.
  $tmp = Join-Path $AppDir 'launcher-nuovo'
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  foreach ($f in $nuovi) {
    $d = Join-Path $tmp $f.Rel
    New-Item -ItemType Directory -Force -Path (Split-Path $d) | Out-Null
    Get-File $f.Url $d "$($f.Rel) (launcher)"
    if ((Get-GitHash $d) -ne $f.Sha) { throw "Il file $($f.Rel) del launcher non è arrivato intero" }
    # I .bat con le righe "Unix" possono comportarsi male: li riscrivo con le righe di Windows
    if ($d -like '*.bat') { [System.IO.File]::WriteAllText($d, (([System.IO.File]::ReadAllText($d)) -replace "`r?`n", "`r`n")) }
  }
  Set-Status 'Installo il launcher nuovo…' 'Aggiornamento'
  foreach ($f in $nuovi) {
    $d = Join-Path $Here $f.Rel
    New-Item -ItemType Directory -Force -Path (Split-Path $d) | Out-Null
    Copy-Item (Join-Path $tmp $f.Rel) $d -Force
  }
  & $scriviInfo
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  Write-Log "Launcher aggiornato al commit $($commit.Substring(0, 7)): $(($nuovi | ForEach-Object { $_.Rel }) -join ', ')"
  Set-Status 'Launcher aggiornato: lo riapro…' 'Aggiornamento'
  Wait-Seconds 1
  Start-Process -FilePath (Join-Path $Here 'Avvia Atronach RP.bat') -WorkingDirectory $Here -WindowStyle Hidden
  return $true
}

# All'apertura: prima il launcher, poi i controlli e la gamemode. Senza internet si va avanti con quello che c'è.
function Invoke-Apertura {
  if ($CopiaGiocatori -and $Cfg.aggiornamento_launcher) {
    $riapro = $false
    Set-Lavoro $true 'Aggiornamento'
    try { $riapro = Update-Launcher }
    catch { Write-Log "Aggiornamento del launcher non riuscito, uso questo: $($_.Exception.Message)" }
    finally { if (-not $riapro) { Set-Lavoro $false } }
    if ($riapro) { $script:Chiusura = $true; $Window.Close(); return }
  }
  if ($CopiaGiocatori -and $State.PSObject.Properties['installatoAvvisato'] -and -not $State.installatoAvvisato) {
    $State.installatoAvvisato = $true; Save-State
    Show-Info ("Atronach RP è installato sul tuo PC.`n`nSul Desktop e nel menu Start c'è l'icona `"$($Cfg.nome)`": da adesso apri il gioco sempre da lì.`n`n" +
      "Lo zip e la cartella che hai scaricato non servono più: puoi cancellarli.`n`nIl launcher si aggiorna da solo ogni volta che lo apri.") 'Installato'
  }
  Update-Checks
  Invoke-AggiornaGamemode
}

# ------------------------------------------------------------------ la gamemode del team (config.json -> gamemode)
# La gamemode (oggi quella di Davide, team/davide/skymp-server) si scarica dal repo del team su GitHub.
# A ogni avvio il launcher chiede a GitHub qual è l'ultimo commit che ha cambiato quella cartella sul ramo
# scritto in config.json (gamemode.ramo, di solito "main"). Se è diverso da quello che il giocatore ha già,
# scarica solo i file cambiati. Così una gamemode nuova arriva ai giocatori appena entra in main,
# senza rifare lo zip del launcher. Per tenere tutti su una versione precisa basta scrivere un commit in "ramo".
# I file restano in %APPDATA%\AtronachRP\gamemode\attuale, con versione.json (commit, data e hash di ogni file).

$GamemodeDir = Join-Path $AppDir 'gamemode\attuale'
$GamemodeInfo = Join-Path $GamemodeDir 'versione.json'

function Get-GamemodeVersione {
  if (-not (Test-Path $GamemodeInfo)) { return $null }
  try { return (Get-Content $GamemodeInfo -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { return $null }
}

function Test-GamemodeOk { return [bool]((-not $Cfg.gamemode) -or (Get-GamemodeVersione)) }

# L'hash che git dà a ogni file (SHA-1 di "blob <byte>" + carattere nullo + contenuto). GitHub lo scrive
# accanto a ogni file: serve a capire quali file sono cambiati e a controllare che il download sia arrivato intero.
function Get-GitHash($path) {
  $b = [System.IO.File]::ReadAllBytes($path)
  $h = [System.Text.Encoding]::ASCII.GetBytes("blob $($b.Length)`0")
  $sha = [System.Security.Cryptography.SHA1]::Create()
  [void]$sha.TransformBlock($h, 0, $h.Length, $null, 0)
  [void]$sha.TransformFinalBlock($b, 0, $b.Length)
  return (-join ($sha.Hash | ForEach-Object { $_.ToString('x2') }))
}

# Domanda all'API di GitHub (senza account: fino a 60 domande l'ora per PC, ne usiamo 1 o 2 a ogni avvio).
function Invoke-GitHub($repo, $percorso) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $h = @{ 'User-Agent' = 'AtronachRP-Launcher'; 'Accept' = 'application/vnd.github+json' }
  return Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/$percorso" -Headers $h -TimeoutSec 15 -UseBasicParsing
}

# Quali file della cartella servono: quelli con le estensioni di gamemode.estensioni, tranne gamemode.escludi.
function Test-FileGamemode($nome) {
  if ($nome -in @($Cfg.gamemode.escludi)) { return $false }
  return ([System.IO.Path]::GetExtension($nome) -in @($Cfg.gamemode.estensioni))
}

# Controlla su GitHub se c'è una gamemode nuova e, se c'è, la scarica. $true = ha scaricato una versione nuova.
# La versione nuova prende il posto della vecchia solo quando tutti i file sono arrivati e controllati.
function Update-Gamemode {
  if (-not $Cfg.gamemode) { return $false }
  $g = $Cfg.gamemode
  $ora = Get-GamemodeVersione
  Set-Status "Controllo se c'è una gamemode nuova…" 'Gamemode'
  $c = @(Invoke-GitHub $g.repo "commits?sha=$($g.ramo)&path=$($g.cartella)&per_page=1")
  if (-not $c -or -not $c[0].sha) { throw "Su GitHub non trovo la gamemode ($($g.cartella), ramo $($g.ramo))" }
  $commit = [string]$c[0].sha
  # I moduli (gamemode.moduli, es. il mod-menu admin di Alessio) stanno in altre cartelle del repo: si scaricano insieme alla gamemode
  $moduli = [ordered]@{}
  foreach ($m in @($g.moduli)) {
    if (-not $m -or -not $m.cartella) { continue }
    $cm = @(Invoke-GitHub $g.repo "commits?sha=$($g.ramo)&path=$($m.cartella)&per_page=1")
    if (-not $cm -or -not $cm[0].sha) { throw "Su GitHub non trovo il modulo $($m.nome) ($($m.cartella))" }
    $moduli[[string]$m.cartella] = [string]$cm[0].sha
  }
  $moduliUguali = $true
  foreach ($k in $moduli.Keys) { if (-not ($ora -and $ora.moduli -and $ora.moduli.$k -eq $moduli[$k])) { $moduliUguali = $false } }
  if ($ora -and $ora.commit -eq $commit -and $moduliUguali) { Write-Log "Gamemode già aggiornata ($($commit.Substring(0, 7)))"; return $false }
  $quando = ''
  try { $quando = ([datetime]$c[0].commit.committer.date).ToString('dd/MM/yyyy') } catch { }

  $elenco = Invoke-GitHub $g.repo "contents/$($g.cartella)?ref=$commit"
  $file = @(foreach ($f in $elenco) { if ($f.type -eq 'file' -and (Test-FileGamemode $f.name)) { $f } })
  if (-not ($file | Where-Object { $_.name -eq 'gamemode.js' })) { throw 'Nella cartella della gamemode su GitHub non c''è gamemode.js' }
  foreach ($k in $moduli.Keys) {
    $em = Invoke-GitHub $g.repo "contents/$($k)?ref=$($moduli[$k])"
    foreach ($f in $em) {
      if ($f.type -ne 'file' -or -not (Test-FileGamemode $f.name)) { continue }
      if ($file | Where-Object { $_.name -eq $f.name }) { throw "Il file $($f.name) del modulo $k ha lo stesso nome di un file della gamemode" }
      $file += $f
    }
  }

  $nuova = Join-Path $AppDir 'gamemode\nuova'
  if (Test-Path $nuova) { Remove-Item $nuova -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $nuova | Out-Null
  $hash = [ordered]@{}
  $scaricati = 0
  foreach ($f in $file) {
    $dest = Join-Path $nuova $f.name
    $prima = Join-Path $GamemodeDir $f.name
    # Il file è uguale a quello che il giocatore ha già: lo copio invece di riscaricarlo
    if ($ora -and $ora.file -and ($ora.file.($f.name) -eq $f.sha) -and (Test-Path $prima)) { Copy-Item $prima $dest }
    else { Get-File $f.download_url $dest "$($f.name) (gamemode)"; $scaricati++ }
    if ((Get-GitHash $dest) -ne $f.sha) { throw "Il file $($f.name) della gamemode non è arrivato intero. Controlla la connessione e riprova." }
    $hash[$f.name] = [string]$f.sha
  }
  $info = [ordered]@{ commit = $commit; data = $quando; ramo = [string]$g.ramo; file = $hash; moduli = $moduli }
  [System.IO.File]::WriteAllText((Join-Path $nuova 'versione.json'), ($info | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))

  # Scambio: la nuova diventa quella attuale. Le cartelle vecchie (anche gamemode\<commit> della v0.3.7) si tolgono.
  $vecchia = Join-Path $AppDir 'gamemode\vecchia'
  if (Test-Path $vecchia) { Remove-Item $vecchia -Recurse -Force }
  if (Test-Path $GamemodeDir) { Move-Item $GamemodeDir $vecchia }
  Move-Item $nuova $GamemodeDir
  Get-ChildItem (Join-Path $AppDir 'gamemode') -Directory | Where-Object { $_.Name -ne 'attuale' } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  Write-Log "Gamemode $($g.nome) aggiornata: commit $($commit.Substring(0, 7)) del $quando ($scaricati file scaricati su $($file.Count))"
  return $true
}

# All'avvio del launcher: scarica la gamemode se manca e controlla se ne è uscita una nuova.
# Senza internet (o se GitHub non risponde) si gioca con quella che c'è già. Se non ce n'è nessuna,
# il passo "Collegato…" resta da fare e SISTEMA TUTTO riprova a scaricarla. Alla fine ricontrolla tutti i passi.
# Lo usano l'apertura del launcher e il pulsante Ricontrolla.
function Invoke-AggiornaGamemode {
  $nuova = $false
  if ($Cfg.gamemode) {
    Set-Lavoro $true 'Gamemode'
    try { $nuova = Update-Gamemode }
    catch { Write-Log "Controllo della gamemode non riuscito, tengo quella che c'è: $($_.Exception.Message)" }
    finally { Set-Lavoro $false }
  }
  if ($script:Chiusura) { return }
  Update-Checks
  if ($nuova -and $script:TuttoPronto) {
    $v = Get-GamemodeVersione
    $UI.StatoTitolo.Text = 'Gamemode aggiornata'
    $UI.StatoTesto.Text = "Hai la gamemode nuova$(if ($v.data) { " (del $($v.data))" }). Premi GIOCA per entrare."
  }
}

# Copia solo se il file è diverso (true = copiato)
function Copy-SeDiverso($from, $to) {
  if ((Test-Path $to) -and ((Get-FileHash $to).Hash -eq (Get-FileHash $from).Hash)) { return $false }
  Copy-Item $from $to -Force
  return $true
}

# Il client SkyMP della gamemode (con le aggiunte del team: loot, mappa, evoca, forti…) al posto di quello base.
# Quello base resta in %APPDATA%\AtronachRP\skymp5-client.originale.js.
function Install-GamemodeClient {
  if (-not $Cfg.gamemode -or -not $Cfg.gamemode.client_js) { return }
  $v = Get-GamemodeVersione
  $src = Join-Path $GamemodeDir $Cfg.gamemode.client_js
  if (-not $v -or -not (Test-Path $src)) { Write-Log 'Client della gamemode non ancora scaricato'; return }
  $dest = Join-Path $script:Skyrim 'Data\Platform\Plugins\skymp5-client.js'
  $bk = Join-Path $AppDir 'skymp5-client.originale.js'
  if ((Test-Path $dest) -and -not (Test-Path $bk)) { Copy-Item $dest $bk }
  $src = Get-ClientConModuli $src
  if (Copy-SeDiverso $src $dest) { Write-Log "Client della gamemode installato (commit $(([string]$v.commit).Substring(0, 7)))" }
}

# I moduli con una parte di gioco (gamemode.moduli[].client, es. admin-menu-client.js del mod-menu) si inseriscono nel client
# della gamemode subito prima di "var FormView = /** @class */", accanto ai blocchi [RB-...] di Davide: lì il codice può
# usare skyrimPlatform e i customPacket come il resto della gamemode. Il file nel repo e quello scaricato non cambiano:
# il client con i moduli si prepara in %APPDATA%\AtronachRP\skymp5-client.con-moduli.js e si copia da lì.
# Nella stessa copia si correggono anche il caricamento dei salvataggi e la scritta "E Parla" (Repair-Client..., qui sotto).
function Get-ClientConModuli($src) {
  $parti = @(foreach ($m in @($Cfg.gamemode.moduli)) { if ($m -and $m.client) { $f = Join-Path $GamemodeDir ([string]$m.client); if (Test-Path $f) { $f } else { Write-Log "Modulo $($m.nome): manca $($m.client), il client parte senza" } } })
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $testo = Repair-ClientBauli (Repair-ClientParla (Repair-ClientSalvataggio ([System.IO.File]::ReadAllText($src, $utf8))))
  $segno = "`nvar FormView = /** @class */ (function () {"
  $i = $testo.IndexOf($segno)
  if ($parti.Count -and $i -lt 0) { Write-Log 'Nel client della gamemode non trovo il punto dove inserire i moduli: il client parte senza' }
  elseif ($parti.Count) {
    $aggiunta = (@($parti | ForEach-Object { [System.IO.File]::ReadAllText($_, $utf8) }) -join "`n")
    $testo = $testo.Substring(0, $i + 1) + $aggiunta + "`n" + $testo.Substring($i + 1)
  }
  $out = Join-Path $AppDir 'skymp5-client.con-moduli.js'
  [System.IO.File]::WriteAllText($out, $testo, $utf8)
  return $out
}

# Salvataggi caricati per sbaglio (v0.4.5). Se in SkyMP si carica un salvataggio di Skyrim (anche con F9, il caricamento
# rapido, accanto a F7 e F8), il client base passa in "giocatore singolo": chiude il collegamento al server, e mod-menu,
# Creation Kit e il resto della gamemode non rispondono più finché non si riavvia il gioco. Nel client che installiamo
# quel pezzo (SinglePlayerService.onGameLoad) diventa [RB-SALVATAGGIO]: si scollega, ricarica un mondo pulito nello
# stesso punto (così perk, incantesimi, livelli e missioni del salvataggio non arrivano nel server) e si ricollega;
# il server rimette il personaggio dov'era, con il suo inventario e il suo aspetto, come dopo un calo di rete.
# Se il client di SkyMP cambia e il pezzo non si trova, il client resta com'è (e il launcher lo scrive nel log).
function Repair-ClientSalvataggio([string]$testo) {
  if ($testo.Contains('[RB-SALVATAGGIO]')) { return $testo }
  $re = [regex]@'
this\.sp\.Debug\.messageBox\('Save has been loaded in multiplayer[^']*'\);\s*this\.controller\.lookupListener\(([\w$]+)\.NetworkingService\)\.close\(\);\s*this\._isSinglePlayer = true;\s*this\.sp\.Game\.setInChargen\(false, false, false\);
'@.Trim()
  if (-not $re.IsMatch($testo)) { Write-Log 'Client SkyMP: non trovo il pezzo dei salvataggi caricati, resta quello di SkyMP (giocatore singolo)'; return $testo }
  $js = @'
// [RB-SALVATAGGIO] launcher Atronach RP: un salvataggio caricato per sbaglio non fa passare in giocatore singolo.
            var rbSelf = this, rbSp = this.sp, rbNet = this.controller.lookupListener(${1}.NetworkingService);
            if (this._rbRitorno) {   // il mondo pulito e' caricato: ci si ricollega e il server rimette il personaggio dov'era
                this._rbRitorno = false;
                var rbOra = Date.now() + 1500, rbFatto = false;
                this.controller.on("tick", function () {
                    if (rbFatto || Date.now() < rbOra) return;
                    rbFatto = true;
                    try { rbNet.reconnect(); } catch (rbE) { }
                    try { rbSp.Debug.messageBox("Hai caricato un salvataggio di Skyrim: su Atronach RP non si usano. Ti riporto nel mondo del server, aspetta qualche secondo."); } catch (rbE) { }
                });
                return;
            }
            try { rbNet.close(); } catch (rbE) { }
            var rbScade = Date.now() + 20000, rbFermo = false;
            function rbSingolo() {   // non si riesce a ricaricare: come prima (giocatore singolo), ma con un avviso chiaro
                rbSelf._rbRitorno = false;
                rbSelf._isSinglePlayer = true;
                try { rbSp.Game.setInChargen(false, false, false); } catch (rbE2) { }
                try { rbSp.Debug.messageBox("Hai caricato un salvataggio di Skyrim e il gioco si e' scollegato dal server. Chiudi Skyrim e rientra dal launcher."); } catch (rbE2) { }
            }
            this.controller.on("tick", function () {   // se il mondo pulito non arriva entro 20 secondi
                if (rbFermo || !rbSelf._rbRitorno || Date.now() < rbScade) return;
                rbFermo = true; rbSingolo();
            });
            this.controller.once("tick", function () {
                try {
                    var pl = rbSp.Game.getPlayer();
                    var ws = pl.getWorldSpace(), cl = pl.getParentCell();
                    var woc = ws ? ws.getFormID() : (cl ? cl.getFormID() : 0x3c);
                    var lo = [];
                    for (var i = 0; i < rbSp.Game.getModCount(); ++i) lo.push(rbSp.Game.getModName(i));
                    rbSelf._rbRitorno = true;
                    rbSp.loadGame([pl.getPositionX(), pl.getPositionY(), pl.getPositionZ()], [pl.getAngleX(), pl.getAngleY(), pl.getAngleZ()], woc, undefined, lo, { hours: 12, minutes: 0, seconds: 0 });
                }
                catch (rbE) { rbFermo = true; rbSingolo(); }
            });
            return;
'@.Trim()
  Write-Log 'Client SkyMP: un salvataggio caricato per sbaglio riporta nel mondo del server'
  return $re.Replace($testo, $js.Replace("`r`n", "`n"), 1)
}

# La gamemode nel tuo mondo: gamemode.js e i file di dati che legge. I file dello "stato del mondo"
# (gamemode.stato_del_mondo) si copiano solo se mancano, per non cancellare i progressi. Nel tuo mondo sei admin tu (admins.json).
function Install-GamemodeServer {
  if (-not $Cfg.gamemode) { return }
  $v = Get-GamemodeVersione
  if (-not $v) { Write-Log 'Gamemode non ancora scaricata: il mondo parte senza'; return }
  $dir = Get-ServerDir
  $n = 0
  foreach ($p in $v.file.PSObject.Properties) {
    $f = $p.Name
    if ($f -eq $Cfg.gamemode.client_js) { continue }   # il client va nella cartella di Skyrim, non nel server
    $src = Join-Path $GamemodeDir $f
    $d = Join-Path $dir $f
    if ($f -in @($Cfg.gamemode.stato_del_mondo)) { if (-not (Test-Path $d)) { Copy-Item $src $d; $n++ } }
    elseif (Copy-SeDiverso $src $d) { $n++ }
  }
  if ($n) { Write-Log "Gamemode $($Cfg.gamemode.nome): $n file aggiornati nel tuo mondo" }
  Write-AvvioGamemode $dir ($n -gt 0)
  if ($Cfg.gamemode.admin_locale -and $State.profileId) {
    $ap = Join-Path $dir 'admins.json'
    $prima = ''; $ids = @()
    if (Test-Path $ap) { $prima = ([string](Get-Content $ap -Raw)).Trim(); try { $ids = @(Get-NumeriAdmin ($prima | ConvertFrom-Json)) } catch { $ids = @(Get-NumeriAdmin $prima) } }
    $ids = @($ids | Select-Object -Unique)
    if ([int]$State.profileId -notin $ids) { $ids += [int]$State.profileId; Write-Log "Nel tuo mondo sei admin (numero $($State.profileId))" }
    $json = '[' + ($ids -join ',') + ']'
    if ($json -ne $prima) {
      if ($prima) { Write-Log "admins.json riscritto: $json (prima: $prima)" }
      [System.IO.File]::WriteAllText($ap, $json, (New-Object System.Text.UTF8Encoding($false)))
    }
  }
}

# "E Parla" sugli altri giocatori (v0.4.5). SkyMP blocca già l'attivazione dei personaggi degli altri, ma il gioco ne
# mostra comunque la scritta "E Parla": la parola viene dall'impostazione del gioco sTalk. Nel nostro mondo non ci sono
# personaggi con cui parlare, quindi nel client che installiamo ([RB-PARLA]) sTalk diventa vuota all'avvio.
# Se il pezzo del client non si trova, il client resta com'è (e il launcher lo scrive nel log).
function Repair-ClientParla([string]$testo) {
  if ($testo.Contains('[RB-PARLA]')) { return $testo }
  $re = [regex]'(([\w$]+)\.Game\.setGameSettingInt\("iDeathDropWeaponChance", 0\);)'
  if (-not $re.IsMatch($testo)) { Write-Log 'Client SkyMP: non trovo dove togliere la scritta "E Parla", resta com''è'; return $testo }
  $js = '${1} try { ${2}.Game.setGameSettingString("sTalk", ""); } catch (rbE) { }   // [RB-PARLA] launcher Atronach RP: niente "E Parla" sugli altri giocatori'
  return $re.Replace($testo, $js, 1)
}

# Bauli bloccati (v0.4.5). In SkyMP un baule lo può aprire un giocatore alla volta: il server lo "occupa" per chi lo
# apre e lo libera quando il suo gioco, chiusa la finestra del baule, manda la seconda attivazione. Il client base aspetta
# per sempre che la finestra si apra: se non si apre (attivazione persa, finestra chiusa subito) il baule resta occupato
# e l'altro giocatore non lo apre finché il primo non si allontana. Con [RB-BAULI] dopo 3 secondi senza finestra si
# manda comunque la seconda attivazione e il baule si libera.
function Repair-ClientBauli([string]$testo) {
  if ($testo.Contains('[RB-BAULI]')) { return $testo }
  $vecchio = 'if (!!functionChecker()) return [3 /*break*/, 3];'
  $i = $testo.IndexOf($vecchio)
  if ($i -lt 0 -or $testo.IndexOf($vecchio, $i + 1) -ge 0) { Write-Log 'Client SkyMP: non trovo l''attesa della finestra dei bauli, resta com''è'; return $testo }
  $nuovo = 'if (!!functionChecker() || (event.rbT0 = event.rbT0 || Date.now(), Date.now() - event.rbT0 > 3000)) return [3 /*break*/, 3];   // [RB-BAULI] launcher Atronach RP: senza finestra dopo 3 s si libera il baule'
  return $testo.Substring(0, $i) + $nuovo + $testo.Substring($i + $vecchio.Length)
}

# I numeri degli admin da admins.json, sempre come elenco semplice di numeri. Con PowerShell 5.1 la vecchia lettura
# (@(... | ConvertFrom-Json)) metteva l'elenco dentro un altro elenco: il numero del giocatore sembrava mancare e a ogni
# avvio il file si annidava di più ({"value":[...],"Count":2}), e gli admin aggiunti (es. Giacomo) non valevano più.
# Qui si prendono tutti i numeri a qualsiasi livello, così anche un file già rovinato torna a posto.
function Get-NumeriAdmin($x) {
  foreach ($v in @($x)) {
    if ($null -eq $v) { continue }
    if ($v -is [System.Collections.IList]) { Get-NumeriAdmin $v; continue }
    if ($v -is [System.Management.Automation.PSCustomObject]) { if ($v.PSObject.Properties['value']) { Get-NumeriAdmin $v.value }; continue }
    foreach ($t in ([string]$v -split '[^0-9]+')) { if ($t) { [int]$t } }
  }
}

# Con i moduli (gamemode.moduli) il server parte da atronach-avvio.js, che carica gamemode.js e poi ogni modulo.
# SkyMP ricarica da solo solo il file da cui parte: quando cambia un file della gamemode o di un modulo, il launcher
# riscrive atronach-avvio.js (cambia la riga "aggiornato") e così il mondo acceso carica i file nuovi.
$AvvioGamemode = 'atronach-avvio.js'
function Get-ModuliAvvio {
  if (-not $Cfg.gamemode) { return @() }
  return @(foreach ($m in @($Cfg.gamemode.moduli)) { if ($m -and $m.avvio) { [string]$m.avvio } })
}
function Write-AvvioGamemode($dir, [bool]$cambiato) {
  $mod = Get-ModuliAvvio
  $p = Join-Path $dir $AvvioGamemode
  if (-not $mod.Count) { if (Test-Path $p) { Remove-Item $p -Force }; return }
  if ((Test-Path $p) -and -not $cambiato) { return }
  $lista = (@('gamemode.js') + $mod | ForEach-Object { "'" + ($_ -replace "'", '') + "'" }) -join ', '
  $js = @(
    '// Scritto dal launcher Atronach RP: carica la gamemode del team e poi i moduli. Non modificarlo a mano.',
    "// aggiornato: $((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))",
    'const path = require("path");',
    "for (const f of [$lista]) {",
    '  const p = path.resolve(f);',
    '  delete require.cache[p];',
    '  try { require(p); } catch (e) { console.error("[atronach-avvio] " + f + ": " + ((e && e.stack) || e)); }',
    '}'
  ) -join "`n"
  [System.IO.File]::WriteAllText($p, $js + "`n", (New-Object System.Text.UTF8Encoding($false)))
  Write-Log "Avvio della gamemode con i moduli: $($mod -join ', ')"
}

function Start-Mondo {
  $port = [int]$Cfg.server_port
  # La gamemode si aggiorna anche col server già acceso: SkyMP ricarica gamemode.js da solo.
  if (Test-MondoOk) { try { Install-GamemodeServer } catch { Write-Log "Gamemode nel mondo non aggiornato: $($_.Exception.Message)" } }
  if (Test-PortaInUso $port) { Write-Log "Porta $port già in uso: uso il server già acceso"; return $true }
  if (-not (Test-MondoOk)) { Show-Info 'Il tuo mondo non è ancora pronto: premi SISTEMA TUTTO.' 'Manca il tuo mondo'; return $false }
  if (-not $State.mondoAvvisato) {
    Show-Info ("Accendo il tuo mondo: un piccolo server SkyMP che gira sul tuo PC.`n`n" +
      "Lo trovi ridotto a icona nella barra in basso. Lascialo aperto mentre giochi: se chiudi quella finestra il mondo si spegne.`n`n" +
      "Se Windows chiede il permesso del firewall per Node.js, premi Consenti.") 'Il tuo mondo'
    $State.mondoAvvisato = $true; Save-State
  }
  Write-MondoSettings
  $node = Get-NodePath
  $titolo = "$($Cfg.mondo_locale.nome) - server: chiudi questa finestra per spegnere il mondo"
  # Quello che il server scrive nella sua finestra va anche in mondo-console.log (v0.4.5): lì SkyMP dice perché rifiuta
  # un'azione (es. "occupant is another object and is nearby" quando un baule è già aperto da un altro), e finisce nel report.
  $clog = Join-Path (Get-ServerDir) 'mondo-console.log'
  if ((Test-Path $clog) -and (Get-Item $clog).Length -gt 5MB) { Move-Item $clog "$clog.vecchio" -Force }
  $cmdServer = "`$host.UI.RawUI.WindowTitle = '$($titolo -replace "'", "''")'; & '$($node -replace "'", "''")' dist_back/skymp5-server.js 2>&1 | ForEach-Object { `"`$_`" -replace '^System\.Management\.Automation\.RemoteException$', '' } | Tee-Object -FilePath mondo-console.log -Append"
  $cod = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($cmdServer))   # codificato: niente problemi di virgolette
  Start-Process powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $cod) -WorkingDirectory (Get-ServerDir) -WindowStyle Minimized
  Write-Log 'Server del mondo avviato'
  # Se Windows non ha Get-NetUDPEndpoint non posso controllare la porta: aspetto e basta.
  if (-not (Get-Command Get-NetUDPEndpoint -ErrorAction SilentlyContinue)) { Set-Status 'Accendo il tuo mondo…'; Wait-Seconds 15; return $true }
  $t = 0
  while ($t -lt 90 -and -not $script:Chiusura) {
    if (Test-PortaInUso $port) { Write-Log "Mondo acceso dopo $t s"; Wait-Seconds 2; return $true }
    Set-Status "Accendo il tuo mondo… $t s"
    Wait-Seconds 1; $t++
  }
  if ($script:Chiusura) { return $false }
  Write-Log 'Il server del mondo non si è acceso entro 90 s'
  Show-Info "Il tuo mondo non si è acceso. Apri la finestra del server nella barra in basso: se ci sono scritte in rosso, premi 'Report per lo staff' e manda anche una foto di quella finestra." 'Il mondo non si è acceso'
  return $false
}

# ------------------------------------------------------------------ i controlli
# Ogni controllo: Nome, Test (restituisce Ok + Dettaglio), Pulsante e Fix (cosa fa il pulsante).
# Un controllo può anche essere "in attesa": non si può fare finché non è a posto uno precedente.

$script:Skyrim = Find-Skyrim

function New-Result($ok, $detail, $attesa = $false) { return [pscustomobject]@{ Ok = $ok; Detail = $detail; Attesa = $attesa } }

$Checks = @(
  [pscustomobject]@{
    Name = 'Skyrim Special Edition installato'
    Test = {
      $script:Skyrim = Find-Skyrim
      if ($script:Skyrim) { New-Result $true $script:Skyrim } else { New-Result $false 'Non trovo Skyrim. Installalo da Steam; se è già installato, indicami la cartella.' }
    }
    Button = 'Sfoglia'
    Fix = {
      $d = New-Object System.Windows.Forms.FolderBrowserDialog
      $d.Description = 'Scegli la cartella "Skyrim Special Edition" (quella che contiene SkyrimSE.exe)'
      if ($d.ShowDialog() -eq 'OK') {
        if (Test-Path (Join-Path $d.SelectedPath 'SkyrimSE.exe')) { $State.skyrim = $d.SelectedPath; Save-State }
        else { Show-Info 'In questa cartella non c''è SkyrimSE.exe. Riprova.' 'Cartella sbagliata' }
      }
    }
  },
  [pscustomobject]@{
    Name = 'Steam non aggiorna Skyrim da solo'
    Test = {
      if (-not $script:Skyrim) { return (New-Result $false 'Prima serve Skyrim.' $true) }
      if (-not (Test-Path (Get-AcfPath $script:Skyrim))) { return (New-Result $false 'Non trovo le impostazioni di Steam per Skyrim.') }
      if (Test-AutoUpdateOff) { New-Result $true 'Aggiorna solo quando lo avvii da Steam' }
      else { New-Result $false 'Steam può aggiornare Skyrim da solo e rompere il gioco.' }
    }
    Button = 'Sistema'
    Fix = { [void](Set-AutoUpdateOff) }
  },
  [pscustomobject]@{
    Name = "Versione del gioco $($Cfg.versione_skyrim)"
    Test = {
      if (-not $script:Skyrim) { return (New-Result $false 'Prima serve Skyrim.' $true) }
      $v = Get-SkyrimVersion
      if ($v -like "$($Cfg.versione_skyrim)*") { New-Result $true "Versione $v" } else { New-Result $false "Hai la versione ${v}: la riporto io alla $($Cfg.versione_skyrim)." }
    }
    Button = 'Sistema'
    Fix = { Invoke-Downgrade }
  },
  [pscustomobject]@{
    Name = 'Avvio senza amministratore'
    Test = {
      $flags = Get-AdminFlags
      if (Test-SteamElevated) { New-Result $false 'Steam è aperto come amministratore.' }
      elseif ($flags) { New-Result $false ("Spunta 'Esegui come amministratore' su: " + (($flags | ForEach-Object { Split-Path $_.Name -Leaf }) -join ', ')) }
      else { New-Result $true 'Tutto a posto' }
    }
    Button = 'Sistema'
    Fix = {
      if (Test-SteamElevated) {
        if (-not (Ask-YesNo 'Devo chiudere Steam per sistemare. Lo chiudo adesso?')) { return }
        Set-Status 'Chiudo Steam…'
        if (-not (Close-Steam)) { Show-Info 'Non riesco a chiudere Steam. Chiudilo tu (anche dall''icona vicino all''orologio) e premi di nuovo "Sistema".' 'Steam è ancora aperto'; return }
      }
      $left = @()
      foreach ($f in (Get-AdminFlags)) {
        if ($f.Hive -eq 'HKCU') {
          $new = (($f.Value -split ' ') | Where-Object { $_ -ne 'RUNASADMIN' -and $_ -ne '' }) -join ' '
          if ($new -eq '~' -or $new -eq '') { Remove-ItemProperty -Path $f.Key -Name $f.Name }
          else { Set-ItemProperty -Path $f.Key -Name $f.Name -Value $new }
          Write-Log "Tolto RUNASADMIN da $($f.Name)"
        } else { $left += $f }
      }
      if ($left) {
        Show-Info 'Alcune impostazioni sono di sistema e serve il permesso di Windows: tra poco ti chiede "Vuoi consentire...?". Rispondi Sì.' 'Serve il permesso di Windows'
        $cmd = ($left | ForEach-Object { "Remove-ItemProperty -Path '$($_.Key)' -Name '$($_.Name)'" }) -join '; '
        try { Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile', '-Command', $cmd) } catch { Show-Info 'Permesso non concesso: chiedi aiuto allo staff.' 'Permesso non concesso' }
      }
    }
  },
  [pscustomobject]@{
    Name = 'SkyMP e SKSE installati'
    Test = {
      if (-not $script:Skyrim) { return (New-Result $false 'Prima serve Skyrim.' $true) }
      $skse = Test-SkseOk
      $client = Test-ClientOk
      if ($skse -and $client) { New-Result $true "SkyMP $($Cfg.skymp_client.versione), SKSE $($Cfg.skse.versione)" }
      elseif (-not $skse -and -not $client) { New-Result $false 'Mancano SkyMP e SKSE: li installo io.' }
      elseif (-not $skse) {
        $lv = Get-SkseLoaderVersion
        if ($lv -and $lv -ne [string]$Cfg.skse.versione) { New-Result $false "Hai SKSE $lv (forse messo da Vortex): installo il $($Cfg.skse.versione)." }
        else { New-Result $false "Manca SKSE $($Cfg.skse.versione): lo installo io." }
      }
      else { New-Result $false 'SkyMP manca o non è la versione del nostro server: lo installo io.' }
    }
    Button = 'Installa'
    Fix = { Install-SkyMP }
  },
  [pscustomobject]@{
    Name = $(if (Test-MondoLocale) { 'Collegato al tuo mondo' } else { "Collegato al server $($Cfg.nome)" })
    Test = {
      if (-not $script:Skyrim -or -not (Test-Path (Get-SettingsPath))) { return (New-Result $false 'Prima serve SkyMP.' $true) }
      $s = Get-Content (Get-SettingsPath) -Raw -Encoding UTF8 | ConvertFrom-Json
      $okIp = ($s.'server-ip' -eq $Cfg.server_ip) -and ([int]$s.'server-port' -eq [int]$Cfg.server_port)
      $okId = (-not $Cfg.usa_profile_id) -or ($State.profileId -and $s.gameData -and ([int]$s.gameData.profileId -eq [int]$State.profileId) -and -not $s.master)
      $mondo = Test-MondoLocale
      $okMondo = (-not $mondo) -or (Test-MondoOk)
      $okGm = Test-GamemodeOk
      $chi = if ($State.profileId) { " - giocatore n. $($State.profileId)" } else { '' }
      $gv = Get-GamemodeVersione
      $gm = if ($gv -and $gv.data) { " - gamemode del $($gv.data)" } else { '' }
      if ($okIp -and $okId -and $okMondo -and $okGm) {
        if ($mondo) { New-Result $true "Server sul tuo PC, si accende con GIOCA$gm$chi" } else { New-Result $true "$($Cfg.server_ip):$($Cfg.server_port)$gm$chi" }
      }
      elseif (-not $okMondo) { New-Result $false 'Manca il tuo mondo (un server SkyMP sul tuo PC): lo preparo io.' }
      elseif (-not $okGm) { New-Result $false "Manca la gamemode $($Cfg.gamemode.nome): la scarico io." }
      else { New-Result $false 'Il gioco non è ancora impostato sul nostro server.' }
    }
    Button = 'Imposta'
    Fix = {
      if ((Test-MondoLocale) -and -not (Test-MondoOk)) { Install-Mondo }
      if (-not (Test-GamemodeOk)) { [void](Update-Gamemode) }
      Set-ClientServer
    }
  }
)

# ------------------------------------------------------------------ avvio del gioco e report

# Steam è pronto solo se: steam.exe è aperto, il PID che Steam ha scritto nel registro è proprio il suo
# (altrimenti il valore è rimasto da una sessione vecchia), c'è un utente collegato e l'interfaccia
# (steamwebhelper) è partita. Mentre Steam si aggiorna da solo queste condizioni non sono vere.
function Test-SteamReady {
  $s = Get-SteamProcess
  if (-not $s) { return $false }
  $ap = Get-ItemProperty 'HKCU:\Software\Valve\Steam\ActiveProcess' -ErrorAction SilentlyContinue
  if (-not $ap) { return $false }
  if (($ap.pid -as [int]) -ne $s.Id) { return $false }
  if (($ap.ActiveUser -as [int]) -eq 0) { return $false }
  return [bool](Get-Process -Name steamwebhelper -ErrorAction SilentlyContinue)
}

# Plugin SKSE estranei: SkyMP carica solo i suoi (MpClientPlugin, SkyrimPlatform). Le mod SKSE di un'altra
# installazione (Vortex, MO2 deployato o messe a mano) spesso non sono per la 1.6.1170 e SKSE ferma il gioco con
# "A DLL plugin has failed to load correctly... incompatible with current version of the game".
# Prima di GIOCA le spostiamo in %APPDATA%\AtronachRP\plugin-skse-tolti\<data-ora> (si possono rimettere a mano).
function Move-PluginSkseEstranei {
  $plugins = Join-Path $script:Skyrim 'Data\SKSE\Plugins'
  if (-not (Test-Path $plugins)) { return }
  $tieni = @('MpClientPlugin', 'SkyrimPlatform')
  if ($Cfg.skse.plugin_consentiti) { $tieni += @($Cfg.skse.plugin_consentiti) }
  $dll = @(Get-ChildItem $plugins -Filter *.dll -File -ErrorAction SilentlyContinue | Where-Object { $tieni -notcontains $_.BaseName })
  if (-not $dll) { return }
  $dest = Join-Path $AppDir ('plugin-skse-tolti\' + (Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'))
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  $tolti = @()
  foreach ($d in $dll) {
    # la DLL, i file con lo stesso nome (.pdb .ini .json .log) e la cartella con lo stesso nome
    Get-ChildItem $plugins | Where-Object { $_.BaseName -eq $d.BaseName -or $_.Name -eq $d.BaseName } | ForEach-Object {
      try { Move-Item $_.FullName (Join-Path $dest $_.Name) -Force -ErrorAction Stop } catch { Write-Log "Plugin SKSE non spostato: $($_.Exception.Message)" }
    }
    $tolti += $d.Name
  }
  # JContainers tiene i suoi dati in JCData
  if (Test-Path (Join-Path $plugins 'JCData')) { Move-Item (Join-Path $plugins 'JCData') (Join-Path $dest 'JCData') -Force -ErrorAction SilentlyContinue }
  Write-Log "Plugin SKSE estranei spostati in $($dest): $($tolti -join ', ')"
  Show-Info ("Nella cartella di Skyrim c'erano mod SKSE che non servono a SkyMP e possono fermare il gioco:`n`n" +
    ($tolti -join "`n") + "`n`nLe ho spostate in $dest. Per il gioco normale (senza SkyMP) puoi rimetterle a mano, " +
    "o rifare il Deploy da Vortex.") 'Mod SKSE tolte'
}

# SkyMP è caricato se nel processo di Skyrim c'è la DLL di SKSE (skse64_1_6_1170.dll)
function Test-SkseLoaded {
  $p = Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $p) { return $null }
  try { return [bool]($p.Modules | Where-Object { $_.ModuleName -like 'skse64_*.dll' }) } catch { return $null }
}

function Start-Game {
  $loader = Join-Path $script:Skyrim 'skse64_loader.exe'
  Set-Avvio $true
  try {
    if (Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue) { Show-Info 'Skyrim è già aperto. Chiudilo e premi di nuovo GIOCA.' 'Skyrim è già aperto'; return }
    if (Test-MondoLocale) { if (-not (Start-Mondo)) { return } }
    # Se Skyrim parte prima che Steam sia pronto, Steam lo riavvia senza SKSE (quindi senza SkyMP).
    if (-not (Wait-SteamReady)) { return }
    try { Set-ClientPulito } catch { Write-Log "Set-ClientPulito: $($_.Exception.Message)" }
    try { Move-PluginSkseEstranei } catch { Write-Log "Move-PluginSkseEstranei: $($_.Exception.Message)" }
    try { Install-GamemodeClient } catch { Write-Log "Client del gamemode non installato: $($_.Exception.Message)" }
    # lingua dei testi (italiano) a ogni avvio: vale anche per chi ha fatto il downgrade con un launcher vecchio
    try { Set-SkyrimIniLingua } catch { Write-Log "Set-SkyrimIniLingua: $($_.Exception.Message)" }

    Set-Status 'Avvio il gioco…'
    Write-Log 'Avvio skse64_loader'
    Start-Process -FilePath $loader -WorkingDirectory $script:Skyrim

    # Controllo che il gioco sia partito con SKSE: aspetto Skyrim, poi 20 secondi (se Steam lo riavvia, succede qui)
    $t = 0
    while (-not (Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue) -and $t -lt 90 -and -not $script:Chiusura) { Set-Status "Aspetto che il gioco si apra… $t s"; Wait-Seconds 1; $t++ }
    if ($script:Chiusura) { return }
    if ($t -ge 90) { Write-Log 'SkyrimSE non partito'; Show-Info "Il gioco non si è aperto. Premi 'Report per lo staff' e mandalo sul Discord." 'Il gioco non si è aperto'; return }
    Set-Status 'Controllo che SkyMP sia attivo…'
    Wait-Seconds 20
    if ($script:Chiusura) { return }
    $skse = Test-SkseLoaded
    if ($skse -eq $false) {
      Write-Log 'SkyrimSE aperto SENZA SKSE'
      Show-Info "Steam ha riavviato il gioco senza SkyMP.`n`nChiudi Skyrim e premi di nuovo GIOCA. Se succede ancora, premi 'Report per lo staff'." 'Il gioco è partito senza SkyMP'
      return
    }
    Write-Log $(if ($skse) { 'SKSE caricato: avvio riuscito' } else { 'Controllo SKSE non riuscito (gioco chiuso o accesso negato)' })
    Set-Status 'Buon divertimento!' 'SkyMP è attivo'
    $UI.Caricamento.Visibility = 'Collapsed'
    Wait-Seconds 2
    $Window.Close()
  } finally { if (-not $script:Chiusura) { Set-Avvio $false } }
}

function New-Report {
  Set-Status 'Preparo il report…'
  $stamp = Get-Date -Format 'yyyy-MM-dd_HH-mm'
  $dir = Join-Path $env:TEMP "AtronachRP_report_$stamp"
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $lines = @("Atronach RP - report del $stamp", "Launcher: $Versione", "Windows: $([Environment]::OSVersion.VersionString)", "Skyrim: $script:Skyrim", '')
  foreach ($c in $Checks) { $r = & $c.Test; $lines += "[$(if ($r.Ok) {'OK'} else {'NO'})] $($c.Name): $($r.Detail)" }
  $lines | Set-Content (Join-Path $dir 'controlli.txt') -Encoding UTF8
  if (Test-Path $LogPath) { Copy-Item $LogPath $dir }
  if (Test-Path (Get-SkyrimIniPath)) { Copy-Item (Get-SkyrimIniPath) $dir }
  if ($script:Skyrim -and (Test-Path (Get-SettingsPath))) { Copy-Item (Get-SettingsPath) $dir }
  $ms = Join-Path (Get-ServerDir) 'server-settings.json'
  if (Test-Path $ms) { Copy-Item $ms (Join-Path $dir 'mondo-server-settings.json') }
  $mc = Join-Path (Get-ServerDir) 'mondo-console.log'
  if (Test-Path $mc) { Get-Content $mc -Tail 3000 -ErrorAction SilentlyContinue | Set-Content (Join-Path $dir 'mondo-console-fine.txt') -Encoding UTF8 }
  foreach ($f in 'creation-kit-log.txt', 'admin-menu-log.txt') { $p = Join-Path (Get-ServerDir) $f; if (Test-Path $p) { Get-Content $p -Tail 1000 -ErrorAction SilentlyContinue | Set-Content (Join-Path $dir $f) -Encoding UTF8 } }
  $steamLog = Join-Path (Get-SteamPath) 'logs\console_log.txt'
  if (Test-Path $steamLog) { Get-Content $steamLog -Tail 300 -ErrorAction SilentlyContinue | Set-Content (Join-Path $dir 'steam_console_log_fine.txt') -Encoding UTF8 }
  # Log: prima i più recenti (SKSE, SkyrimPlatform, SkyMP), al massimo 40. Prima prendeva i primi 30 in ordine
  # alfabetico, e i vecchi crash-*.log lasciavano fuori skse64.log e i log di SkyrimPlatform.
  $games = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'My Games\Skyrim Special Edition'
  $logDir = Join-Path $dir 'log'
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  $logs = @(Get-ChildItem $games -Include *.log -Recurse -Depth 3 -File -ErrorAction SilentlyContinue)
  if ($script:Skyrim) { $logs += @(Get-ChildItem (Join-Path $script:Skyrim 'Data\Platform') -Include *.log -Recurse -File -ErrorAction SilentlyContinue) }
  $logs | Sort-Object LastWriteTime -Descending | Select-Object -First 40 | ForEach-Object {
    Copy-Item $_.FullName (Join-Path $logDir ($_.Directory.Name + '_' + $_.Name)) -ErrorAction SilentlyContinue
  }
  # Elenco delle mod installate: serve a trovare mod in conflitto con SkyMP
  if ($script:Skyrim) {
    $riga = { '{0}  {1:yyyy-MM-dd HH:mm}  {2} byte' -f $_.Name, $_.LastWriteTime, $_.Length }
    $elenco = @('== Data\SKSE\Plugins')
    $elenco += Get-ChildItem (Join-Path $script:Skyrim 'Data\SKSE\Plugins') -File -ErrorAction SilentlyContinue | ForEach-Object $riga
    $elenco += '', '== Data\Platform\Plugins'
    $elenco += Get-ChildItem (Join-Path $script:Skyrim 'Data\Platform\Plugins') -File -ErrorAction SilentlyContinue | ForEach-Object $riga
    $elenco += '', '== Data (esm, esp, esl)'
    $elenco += Get-ChildItem (Join-Path $script:Skyrim 'Data') -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in '.esm', '.esp', '.esl' } | ForEach-Object $riga
    $elenco += '', '== Cartella di Skyrim (dll ed exe)'
    $elenco += Get-ChildItem $script:Skyrim -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in '.dll', '.exe', '.ini' } | ForEach-Object $riga
    $elenco | Set-Content (Join-Path $dir 'mod_installate.txt') -Encoding UTF8
  }
  # Ordine dei plugin attivi (plugins.txt)
  $pl = Join-Path $env:LOCALAPPDATA 'Skyrim Special Edition\plugins.txt'
  if (Test-Path $pl) { Copy-Item $pl $dir }
  $zip = Join-Path ([Environment]::GetFolderPath('Desktop')) "AtronachRP_report_$stamp.zip"
  Compress-Archive -Path (Join-Path $dir '*') -DestinationPath $zip -Force
  Remove-Item $dir -Recurse -Force
  Show-Info "Ho creato il file $(Split-Path $zip -Leaf) sul Desktop.`n`nMandalo allo staff sul Discord." 'Report pronto'
  Start-Process explorer.exe "/select,`"$zip`""
}

# Mette sul Desktop un'icona che apre il launcher (punta a "Avvia Atronach RP.bat" in questa cartella).
function New-IconaDesktop {
  Set-Collegamenti $Here
  Show-Info "Sul Desktop e nel menu Start ora c'è l'icona `"$($Cfg.nome)`": da adesso puoi aprire il launcher da lì." 'Icona creata'
}

# ------------------------------------------------------------------ finestra: aggiornamento

function Set-Status($testo, $titolo = $null) {
  if ($titolo) { $UI.StatoTitolo.Text = $titolo }
  $UI.StatoTesto.Text = $testo
  Invoke-Pump
}

# Mentre il gioco si avvia: barra di caricamento accesa, pulsanti spenti.
function Set-Avvio($attivo) {
  $script:Avvio = $attivo
  $UI.Caricamento.Visibility = if ($attivo) { 'Visible' } else { 'Collapsed' }
  $UI.Righe.IsEnabled = -not $attivo
  $UI.BtnRicontrolla.IsEnabled = -not $attivo
  if ($attivo) { $UI.BtnGioca.IsEnabled = $false; $UI.StatoTitolo.Text = 'Avvio in corso' }
  else { Show-Risultati $script:Risultati }
}

# Mentre il launcher sistema qualcosa (download, downgrade): barra di caricamento accesa, pulsanti spenti.
function Set-Lavoro($attivo, $titolo = 'Sto sistemando') {
  $script:Lavoro = $attivo
  $UI.Caricamento.Visibility = if ($attivo) { 'Visible' } else { 'Collapsed' }
  $UI.Righe.IsEnabled = -not $attivo
  $UI.BtnRicontrolla.IsEnabled = -not $attivo
  $UI.BtnGioca.IsEnabled = -not $attivo
  if ($attivo) { $UI.StatoTitolo.Text = $titolo }
  Invoke-Pump
}

# Esegue il pulsante di un controllo; alla fine ricontrolla tutto.
function Invoke-Lavoro($check) {
  Set-Lavoro $true
  Set-Status "Sistemo: $($check.Name)…"
  try { & $check.Fix }
  catch {
    Write-Log "Errore in '$($check.Name)': $_"
    Show-Info "Qualcosa non ha funzionato:`n$($_.Exception.Message)`n`nPremi 'Report per lo staff' e mandalo sul Discord." 'Qualcosa non ha funzionato'
  }
  finally { Set-Lavoro $false; if (-not $script:Chiusura) { Update-Checks } }
}

# SISTEMA TUTTO: sistema i passi dall'alto in basso. Si ferma al primo che resta da fare
# (per esempio perché il giocatore ha risposto No), così si vede dove si è bloccato.
function Repair-All {
  Set-Lavoro $true
  try {
    foreach ($c in $Checks) {
      if ($script:Chiusura) { return }
      $res = $null
      try { $res = & $c.Test } catch { $res = New-Result $false "$_" }
      if ($res.Ok) { continue }
      Set-Status "Sistemo: $($c.Name)…"
      try { & $c.Fix }
      catch {
        Write-Log "Errore in '$($c.Name)': $_"
        Show-Info "Qualcosa non ha funzionato:`n$($_.Exception.Message)`n`nPremi 'Report per lo staff' e mandalo sul Discord." 'Qualcosa non ha funzionato'
        break
      }
      $dopo = $null
      try { $dopo = & $c.Test } catch { $dopo = New-Result $false "$_" }
      if (-not $dopo.Ok) { Write-Log "SISTEMA TUTTO fermo su '$($c.Name)'"; break }
    }
  } finally { Set-Lavoro $false; if (-not $script:Chiusura) { Update-Checks } }
}

# Disegna una riga: stato = 'fatto' | 'dafare' | 'attesa'. $corrente = è il passo da fare adesso.
function Set-Riga($i, $stato, $dettaglio, $corrente) {
  $p = "Riga${i}_"
  $UI[$p + 'Fatto'].Visibility = if ($stato -eq 'fatto') { 'Visible' } else { 'Collapsed' }
  $UI[$p + 'DaFare'].Visibility = if ($stato -eq 'dafare') { 'Visible' } else { 'Collapsed' }
  $UI[$p + 'Attesa'].Visibility = if ($stato -eq 'attesa') { 'Visible' } else { 'Collapsed' }
  $UI[$p + 'Anello'].Visibility = if ($corrente) { 'Visible' } else { 'Collapsed' }
  $UI[$p + 'Sfondo'].Visibility = if ($corrente) { 'Visible' } else { 'Collapsed' }
  $UI[$p + 'Barra'].Visibility = if ($corrente) { 'Visible' } else { 'Collapsed' }
  $UI[$p + 'Testi'].Opacity = if ($stato -eq 'attesa') { 0.55 } else { 1.0 }
  $UI[$p + 'Dettaglio'].Text = [string]$dettaglio
  # Il testo lungo viene tagliato: tenendo il mouse fermo sopra si legge tutto.
  if (([string]$dettaglio).Length -gt 40) {
    $tt = New-Object System.Windows.Controls.TextBlock
    $tt.Text = [string]$dettaglio; $tt.TextWrapping = 'Wrap'; $tt.MaxWidth = 340
    $UI[$p + 'Testi'].ToolTip = $tt
  } else { $UI[$p + 'Testi'].ToolTip = $null }
  $btn = $UI[$p + 'Pulsante']
  $btn.Visibility = if ($stato -eq 'dafare') { 'Visible' } else { 'Collapsed' }
  $btn.Style = $Window.FindResource($(if ($corrente) { 'BtnPrimario' } else { 'BtnSecondario' }))
}

# Mostra l'esito dei controlli: righe, barra "N di 6", frase in basso e pulsante GIOCA.
function Show-Risultati($ris) {
  $script:Risultati = $ris
  $n = $ris.Count; $ok = 0; $corrente = -1
  if ($n -eq 0) { return }
  for ($i = 0; $i -lt $n; $i++) {
    $r = $ris[$i]
    $stato = if ($r.Ok) { 'fatto' } elseif ($r.Attesa) { 'attesa' } else { 'dafare' }
    if ($r.Ok) { $ok++ }
    if ($stato -eq 'dafare' -and $corrente -lt 0) { $corrente = $i }
    Set-Riga $i $stato $r.Detail ($i -eq $corrente)
  }
  $UI.Avanzamento.Width = [Math]::Round($UI.Traccia.Width * $ok / $n)
  $UI.Conteggio.Text = "$ok di $n"
  $tutti = ($ok -eq $n)
  $script:TuttoPronto = $tutti
  $UI.BtnGioca.Content = if ($tutti) { 'GIOCA' } else { 'SISTEMA TUTTO' }
  $UI.BtnGioca.IsEnabled = -not $script:Avvio -and -not $script:Lavoro
  if ($script:Lavoro) { return }
  if ($tutti) {
    $UI.StatoTitolo.Text = 'Tutto pronto'
    $UI.StatoTesto.Text = 'Premi GIOCA per entrare nel server.'
  } else {
    $mancano = $n - $ok
    $UI.StatoTitolo.Text = if ($mancano -eq 1) { 'Manca 1 passo' } else { "Mancano $mancano passi" }
    $UI.StatoTesto.Text = 'Premi SISTEMA TUTTO: faccio io, ti chiedo solo quando serve.'
  }
}

function Update-Checks {
  Set-Status 'Controllo il tuo PC…'
  $ris = @()
  foreach ($c in $Checks) {
    $res = $null
    try { $res = & $c.Test } catch { $res = New-Result $false "Errore nel controllo: $_" }
    $ris += $res
  }
  Show-Risultati $ris
}

# Esegue il lavoro di un pulsante: uno alla volta, e un errore non fa chiudere il launcher.
function Invoke-Azione([scriptblock]$cosa, $seErrore) {
  if ($script:Occupato -or $script:Chiusura) { return }
  $script:Occupato = $true
  try { & $cosa }
  catch {
    Write-Log "Errore: $_"
    if ($seErrore) { Show-Info $seErrore 'Qualcosa non ha funzionato' }
  }
  finally { $script:Occupato = $false }
}

# ------------------------------------------------------------------ finestra: creazione

$script:Occupato = $false
$script:Chiusura = $false
$script:Avvio = $false
$script:Lavoro = $false
$script:TuttoPronto = $false
$script:VeloFrame = $null
$script:VeloEsito = $null
$script:Risultati = @()

try {
  $Window = New-Finestra $Checks.Count

  # Tutti gli elementi di finestra.xaml che hanno un nome (es. $UI.Titolo, $UI.BtnGioca)
  $UI = @{}
  $nomi = 'Radice', 'Contenuto', 'Sfondo', 'Titolo', 'Sottotitolo', 'Righe', 'Traccia', 'Avanzamento', 'Conteggio', 'BtnRicontrolla',
    'StatoTitolo', 'StatoTesto', 'Caricamento', 'BtnGuida', 'BtnDiscord', 'BtnReport', 'BtnIcona', 'BtnGioca', 'InfoServer', 'InfoVersione',
    'Velo', 'VeloTitolo', 'VeloTesto', 'VeloCampo', 'VeloSi', 'VeloNo', 'BtnRiduci', 'BtnChiudi'
  for ($i = 0; $i -lt $Checks.Count; $i++) {
    foreach ($parte in 'Sfondo', 'Barra', 'LineaSu', 'LineaGiu', 'Attesa', 'Fatto', 'DaFare', 'Anello', 'Testi', 'Nome', 'Dettaglio', 'Pulsante') { $nomi += "Riga${i}_$parte" }
  }
  foreach ($nome in $nomi) {
    $UI[$nome] = $Window.FindName($nome)
    if ($null -eq $UI[$nome]) { throw "In finestra.xaml manca l'elemento '$nome'." }
  }
} catch {
  Write-Log "La finestra non si apre: $($_.Exception.ToString())"
  if ($Anteprima) { Write-Host "ERRORE: $($_.Exception.ToString())"; exit 1 }
  [void][System.Windows.MessageBox]::Show("Il launcher non riesce ad aprirsi.`n`n$($_.Exception.Message)`n`nManda allo staff il file:`n$LogPath", $Cfg.nome, 'OK', 'Error')
  exit 1
}

# Testi presi da config.json
$Window.Title = $Cfg.nome
$UI.Titolo.Text = $Cfg.nome.ToUpper()
$UI.Sottotitolo.Text = [string]$Cfg.sottotitolo
$UI.InfoServer.Text = if (Test-MondoLocale) { "Il tuo mondo sul PC (porta $($Cfg.server_port))" } else { "Server $($Cfg.server_ip):$($Cfg.server_port)" + $(if ($ServerPersonale) { ' (personale)' } else { '' }) }
$UI.InfoVersione.Text = "Launcher $Versione"
if (-not $Cfg.guida_url) { $UI.BtnGuida.Visibility = 'Collapsed' }
if (-not $Cfg.discord_url) { $UI.BtnDiscord.Visibility = 'Collapsed' }

# Sfondo, icona e carattere del titolo: se un file manca il launcher funziona lo stesso, solo meno bello.
try {
  $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
  $bmp.BeginInit()
  $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
  $bmp.UriSource = New-Object System.Uri((Join-Path $Risorse 'sfondo.jpg'))
  $bmp.EndInit()
  $bmp.Freeze()
  $UI.Sfondo.Source = $bmp
} catch { Write-Log "Sfondo non caricato: $($_.Exception.Message)" }
try {
  $Window.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create((New-Object System.Uri((Join-Path $Risorse 'icona.ico'))),
    [System.Windows.Media.Imaging.BitmapCreateOptions]::None, [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
} catch { Write-Log "Icona non caricata: $($_.Exception.Message)" }
try {
  $Cinzel = New-Object System.Windows.Media.FontFamily((New-Object System.Uri($Risorse.TrimEnd('\') + '\')), './#Cinzel, Palatino Linotype, Georgia')
  $UI.Titolo.FontFamily = $Cinzel
  $UI.BtnGioca.FontFamily = $Cinzel
} catch { Write-Log "Carattere del titolo non caricato: $($_.Exception.Message)" }

# Righe dei controlli
for ($i = 0; $i -lt $Checks.Count; $i++) {
  $UI["Riga${i}_Nome"].Text = $Checks[$i].Name
  $UI["Riga${i}_Dettaglio"].Text = ''
  $btn = $UI["Riga${i}_Pulsante"]
  $btn.Content = $Checks[$i].Button
  $btn.Tag = $i
  $btn.Add_Click({
    param($chi, $e)
    $script:Scelto = $Checks[[int]$chi.Tag]
    Invoke-Azione { Invoke-Lavoro $script:Scelto } $null
  })
}
$UI.Riga0_LineaSu.Visibility = 'Collapsed'
$UI["Riga$($Checks.Count - 1)_LineaGiu"].Visibility = 'Collapsed'

# Schermi piccoli: la finestra si rimpicciolisce per starci tutta.
$area = [System.Windows.SystemParameters]::WorkArea
$scala = [Math]::Min(1.0, [Math]::Min($area.Width / $UI.Radice.Width, $area.Height / $UI.Radice.Height))
if ($scala -lt 1.0) {
  $UI.Radice.LayoutTransform = New-Object System.Windows.Media.ScaleTransform($scala, $scala)
  $Window.Width = [Math]::Floor($UI.Radice.Width * $scala)
  $Window.Height = [Math]::Floor($UI.Radice.Height * $scala)
}

# Pulsanti
$UI.Contenuto.Add_MouseLeftButtonDown({ try { $Window.DragMove() } catch {} })
$UI.BtnRiduci.Add_Click({ $Window.WindowState = 'Minimized' })
$UI.BtnChiudi.Add_Click({ $Window.Close() })
$UI.VeloSi.Add_Click({ Close-Dialogo $true })
$UI.VeloNo.Add_Click({ Close-Dialogo $false })
$UI.BtnRicontrolla.Add_Click({ Invoke-Azione { Invoke-AggiornaGamemode } $null })
$UI.BtnGioca.Add_Click({
  if ($script:TuttoPronto) { Invoke-Azione { Start-Game } "Il gioco non è partito. Premi 'Report per lo staff' e mandalo sul Discord." }
  else { Invoke-Azione { Repair-All } "Qualcosa non ha funzionato. Premi 'Report per lo staff' e mandalo sul Discord." }
})
$UI.BtnReport.Add_Click({ Invoke-Azione { New-Report; Update-Checks } 'Non sono riuscito a creare il report.' })
$UI.BtnIcona.Add_Click({ Invoke-Azione { New-IconaDesktop } 'Non sono riuscito a creare l''icona sul Desktop.' })
$UI.BtnGuida.Add_Click({ try { Start-Process $Cfg.guida_url } catch { Write-Log "Guida: $_" } })
$UI.BtnDiscord.Add_Click({ try { Start-Process $Cfg.discord_url } catch { Write-Log "Discord: $_" } })
$Window.Add_Closing({ $script:Chiusura = $true; if ($script:VeloFrame) { $script:VeloFrame.Continue = $false } })

# ------------------------------------------------------------------ anteprima (solo per i test)

function Save-Immagine($percorso) {
  Invoke-Pump
  $w = [int][Math]::Ceiling($Window.ActualWidth * 2); $h = [int][Math]::Ceiling($Window.ActualHeight * 2)
  $rtb = New-Object System.Windows.Media.Imaging.RenderTargetBitmap($w, $h, 192, 192, [System.Windows.Media.PixelFormats]::Pbgra32)
  $rtb.Render($Window)
  $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
  $enc.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($rtb))
  $fs = [IO.File]::Create($percorso)
  try { $enc.Save($fs) } finally { $fs.Close() }
  Write-Host "Salvata $percorso"
}

if ($Anteprima) {
  try {
    New-Item -ItemType Directory -Force -Path $Anteprima | Out-Null
    $Window.Show()
    Wait-Seconds 1
    Update-Checks
    Save-Immagine (Join-Path $Anteprima '1_questo_pc.png')
    $cartella = 'C:\Program Files (x86)\Steam\steamapps\common\Skyrim Special Edition'
    $okSkymp = "SkyMP $($Cfg.skymp_client.versione), SKSE $($Cfg.skse.versione)"
    Show-Risultati @(
      (New-Result $true $cartella), (New-Result $true 'Aggiorna solo quando lo avvii da Steam'),
      (New-Result $false "Hai la versione 1.6.1179.0: la riporto io alla $($Cfg.versione_skyrim)."), (New-Result $true 'Tutto a posto'),
      (New-Result $false 'Mancano SkyMP e SKSE: li installo io.'), (New-Result $false 'Prima serve SkyMP.' $true))
    Save-Immagine (Join-Path $Anteprima '2_a_meta.png')
    Show-Risultati @(
      (New-Result $false 'Non trovo Skyrim. Installalo da Steam; se è già installato, indicami la cartella.'), (New-Result $false 'Prima serve Skyrim.' $true),
      (New-Result $false 'Prima serve Skyrim.' $true), (New-Result $true 'Tutto a posto'),
      (New-Result $false 'Prima serve Skyrim.' $true), (New-Result $false 'Prima serve SkyMP.' $true))
    Save-Immagine (Join-Path $Anteprima '3_senza_skyrim.png')
    Show-Risultati @(
      (New-Result $true $cartella), (New-Result $true 'Aggiorna solo quando lo avvii da Steam'), (New-Result $true "Versione $($Cfg.versione_skyrim).0"),
      (New-Result $true 'Tutto a posto'), (New-Result $true $okSkymp), (New-Result $true "$($Cfg.server_ip):$($Cfg.server_port) - giocatore n. 482913"))
    Save-Immagine (Join-Path $Anteprima '4_tutto_pronto.png')
    $UI.Caricamento.Visibility = 'Visible'; $UI.BtnGioca.IsEnabled = $false
    $UI.StatoTitolo.Text = 'Avvio in corso'; $UI.StatoTesto.Text = 'Aspetto che Steam sia pronto (aggiornamento o accesso)… 12 s'
    Wait-Seconds 0.5
    Save-Immagine (Join-Path $Anteprima '5_avvio.png')
    $UI.VeloTitolo.Text = 'Downgrade: passo 1 di 3'; $UI.VeloTesto.Text = "Ho copiato il comando. Nella console di Steam:`n  1. clic nella barra in basso`n  2. Ctrl+V`n  3. Invio`n`nPoi premi OK qui. Non chiudere Steam: ti avviso io quando ha finito."
    $UI.VeloSi.Content = 'OK'; $UI.VeloNo.Visibility = 'Collapsed'; $UI.VeloCampo.Visibility = 'Collapsed'
    $UI.Velo.Visibility = 'Visible'
    Save-Immagine (Join-Path $Anteprima '6_domanda.png')
    $Window.Close()
    exit 0
  } catch {
    Write-Host "ERRORE: $($_.Exception.ToString())"
    exit 1
  }
}

# ------------------------------------------------------------------ avvio

$Window.Add_ContentRendered({ Invoke-Azione { Invoke-Apertura } $null })
Write-Log "Launcher $Versione aperto"
[void]$Window.ShowDialog()
