# Pacchetto per i giocatori

Lo zip per i giocatori (`AtronachRP.zip`) **non sta più nel repo**: lo crea da solo la Action `Pacchetto launcher`
(`.github/workflows/pacchetto_launcher.yml`) a ogni modifica del launcher su `main`, e lo pubblica in due posti:

- **GitHub:** https://github.com/Kod113/SkyrimRPServer/releases/download/launcher/AtronachRP.zip (link fisso, sempre l'ultima versione);
- **Discord:** come allegato nel canale `#inizia-qui` (secret `DISCORD_WEBHOOK_GIOCATORI`, vedi `comms/README.md`).

Dentro c'è la cartella `Atronach RP` con il launcher (`client_pack/AtronachLauncher/`, senza il README), `versione.json`
(serve al launcher per aggiornarsi da solo) e `LEGGIMI.txt` di questa cartella (istruzioni per il giocatore).

Cosa fa il giocatore: estrae lo zip, fa doppio clic su `Avvia Atronach RP`. Il launcher si installa in
`%LOCALAPPDATA%\AtronachRP\launcher`, mette l'icona sul Desktop e nel menu Start, poi si aggiorna da solo a ogni apertura.
Il giocatore preme **SISTEMA TUTTO** e poi **GIOCA**.

Per cambiare qualcosa per tutti i giocatori (per esempio l'indirizzo del server in `config.json`) basta che la modifica
entri in `main`: i launcher la scaricano alla prossima apertura.
