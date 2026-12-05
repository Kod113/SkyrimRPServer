# Pacchetto per Giacomo (T-010)

**Autore:** david (con Claude) · **Data:** 5 dicembre 2026

Giacomo non usa GitHub né Discord: riceve uno zip, `RebornRP_Giacomo.zip`, che contiene tutto per accendere sul suo PC un server SkyMP con la **gamemode di Davide** e giocarci da tester.

## Cosa c'è nello zip

| Cosa | Da dove viene |
|---|---|
| `1 - Prepara Skyrim.bat` + `launcher/` | Launcher Atronach (`client_pack/AtronachLauncher/`), con `mondo_locale.attivo = false`: prepara solo Skyrim (downgrade 1.6.1170, SKSE, client SkyMP `jqntn-2026-10-05`) |
| `2 - Installa la gamemode.bat` | `script/installa.ps1`: scarica Node.js portatile e il server `jqntn-2026-10-05` in `server/`, copia la gamemode, scrive `server-settings.json` di Davide con i `.esm` del PC di Giacomo, mette il client modificato nel gioco, rende Giacomo admin (`admins.json`) |
| `3 - GIOCA.bat` | `script/gioca.ps1`: accende il server con `guardiano.ps1` di Davide, aspetta la porta 7777, apre Steam e Skyrim |
| `Spegni tutto.bat`, `Report per David.bat` | Spegne gioco e server; zip sul Desktop con diario e registri |
| `gamemode/` | Copia di `team/davide/skymp-server/` (gamemode, dati, `guardiano.ps1`) + `client/skymp5-client.js` |
| `LEGGIMI.txt`, `Diario dei test.txt` | Istruzioni e diario per Giacomo |

Perché il "mondo" del launcher è spento: a ogni GIOCA il launcher riscrive `server-settings.json` senza `enableConsoleCommandsForAll` e non installa il client modificato, che la gamemode richiede (pacchetti `rb*`).

## Come si rifà lo zip

Quando Davide aggiorna la gamemode: `bash team/david/pacchetto_giacomo/crea_pacchetto.sh`, poi si manda il nuovo zip a Giacomo (lo estrae sopra la cartella e rifà il passo 2).

## Da verificare alla prima prova

- Il client modificato di Davide gira sul client `jqntn-2026-10-05`? Se Skyrim resta al menu o non si collega, è la prima cosa da guardare (copia del client originale in `server/client-originale/`).
- Mancano nel repo `giganti-esm.json` e `giganti-esm-tutto.json` (quote del terreno attorno agli accampamenti dei giganti): la gamemode va avanti senza, ma i giganti potrebbero comportarsi diversamente dal server di Davide.
