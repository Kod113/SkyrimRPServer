@echo off
rem Collega il tuo Skyrim al server di David (Tailscale). Doppio clic normale, NON come amministratore.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0collega_server.ps1" david
