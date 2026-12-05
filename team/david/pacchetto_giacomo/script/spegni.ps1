# Chiude Skyrim e spegne il server di questo pacchetto (guardiano compreso).
. (Join-Path $PSScriptRoot 'comune.ps1')

Get-Process -Name SkyrimSE -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Stop-Server
Scrivi 'Skyrim chiuso e server spento.' 'Green'
Start-Sleep -Seconds 3
