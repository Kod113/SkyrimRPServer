# Raccoglie diario dei test e registri del server in uno zip sul Desktop, da mandare a David.
. (Join-Path $PSScriptRoot 'comune.ps1')

try {
  $stamp = Get-Date -Format 'yyyy-MM-dd_HH-mm'
  $dir = Join-Path $env:TEMP "RebornRP_report_$stamp"
  New-Item -ItemType Directory -Force -Path $dir | Out-Null

  $diario = Join-Path $Root 'Diario dei test.txt'
  if (Test-Path $diario) { Copy-Item $diario $dir }

  # Registri del server: dei file lunghi solo la parte finale
  foreach ($f in 'crash-log.txt', 'server-err.txt', 'autotest-result.txt', 'server-settings.json', 'admins.json') {
    $p = Join-Path $ServerDir $f
    if (Test-Path $p) { Copy-Item $p $dir }
  }
  foreach ($f in 'npc-log.txt', 'server-out.txt') {
    $p = Join-Path $ServerDir $f
    if (Test-Path $p) { Get-Content $p -Tail 5000 | Set-Content (Join-Path $dir $f) -Encoding UTF8 }
  }
  $l = Join-Path $env:APPDATA 'AtronachRP\launcher.log'
  if (Test-Path $l) { Copy-Item $l $dir }

  $desktop = [Environment]::GetFolderPath('Desktop')
  $zip = Join-Path $desktop "Report Reborn RP $stamp.zip"
  Compress-Archive -Path (Join-Path $dir '*') -DestinationPath $zip -Force
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Termina "Report pronto sul Desktop:`n$zip`n`nMandalo a David (WhatsApp, mail o come preferisci)."
}
catch {
  Termina $_.Exception.Message -Errore
}
