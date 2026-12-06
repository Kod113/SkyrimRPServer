@echo off
rem Avvia il launcher di Atronach RP. Doppio clic normale, NON "Esegui come amministratore".
if not exist "%~dp0launcher.ps1" (
  echo.
  echo   Prima devi ESTRARRE lo zip.
  echo.
  echo   1. Chiudi questa finestra.
  echo   2. Tasto destro su AtronachRP.zip ^> Estrai tutto ^> Estrai.
  echo   3. Nella cartella che si apre fai doppio clic su "Avvia Atronach RP".
  echo.
  pause
  exit /b
)
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File "%~dp0launcher.ps1"
