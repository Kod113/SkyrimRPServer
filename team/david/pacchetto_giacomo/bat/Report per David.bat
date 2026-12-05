@echo off
rem Crea sul Desktop uno zip con il diario dei test e i registri del server, da mandare a David.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0script\report.ps1"
