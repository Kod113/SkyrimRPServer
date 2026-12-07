# Mod-menu admin (alessio)

Un menu per gli admin del server, dentro il gioco. **Si apre e si chiude con F7** (Skyrim non lo usa; SkyMP usa già F1, F2 e F6). Si chiude anche con Esc o con la ✕.

## Chi lo vede

Solo gli admin. Il menu si apre solo se il server risponde che sei admin, e il server ricontrolla a ogni richiesta. Sono admin:

- il proprietario (numero di giocatore 1, come nella gamemode);
- i numeri in `admins.json` del server (nel proprio mondo il launcher ci mette il giocatore stesso; sul server condiviso si aggiungono con `dai_admin_<ID>`);
- i numeri in `"admin"` di `admin-menu.json`.

Chi non è admin e preme F7 vede solo l'avviso "Il menu admin è riservato agli admin".

## Cosa fa

| Scheda | Cosa si può fare |
|---|---|
| **Giocatori** | elenco dei giocatori online (nome, numero, vita, dove sono). Per ognuno: *Vai da lui*, *Porta qui*, *Cura*, *Dai oggetto*, *Espelli* (chiede conferma) |
| **Oggetti** | dare oggetti a sé o a un altro giocatore: catalogo per categoria con ricerca (nomi in italiano letti dal gioco) oppure *ID libero* in esadecimale (es. `f` = oro). Massimo 1000 per volta |
| **Creature** | evoca le creature della gamemode di Davide vicino a te (massimo 10 per volta). Usa il suo `evoca`, quindi cadaveri, loot e pulizia sono quelli di sempre |
| **Il mio personaggio** | *Godmode* (la vita torna sempre piena e i colpi fanno 999, come il `godmod` della gamemode), *Noclip* (passi attraverso muri e terreno), *Velocità* dal 50% al 500%, *Nome* e *Aspetto* (menu di creazione del personaggio) **solo per questa sessione** |

Aspetto e nome tornano quelli di prima quando esci dal gioco (o se il server si riavvia). C'è anche il pulsante *Torna all'aspetto e al nome di prima*. Godmode, noclip e velocità si spengono quando esci.

Ogni azione viene scritta in `admin-menu-log.txt` nella cartella del server: chi, cosa, a chi.

## File

| File | Cosa è |
|---|---|
| `admin-menu.js` | Il modulo: parte server (controlli e azioni) e il codice che SkyMP manda al gioco (tasto, menu, noclip, velocità) |
| `admin-menu.json` | Impostazioni: tasto (`65` = F7), admin in più, limiti |
| `admin-menu-oggetti.json` | Catalogo degli oggetti (1719), generato da `team/davide/skymp-server/raccolta-oggetti.txt` |

Non serve cambiare `skymp5-client.js`: il codice del menu arriva ai giocatori dal server (event source di SkyMP).

## Come si carica

- **Mondo del giocatore (launcher Atronach RP ≥ 0.4.1):** il launcher scarica questa cartella insieme alla gamemode (`gamemode.moduli` in `config.json`) e avvia il server da `atronach-avvio.js`, che carica `gamemode.js` e poi `admin-menu.js`.
- **Server acceso a mano (es. quello condiviso):** copia i tre file accanto a `gamemode.js` e aggiungi in fondo a `gamemode.js`:
  ```js
  try { const p = require("path").resolve("admin-menu.js"); delete require.cache[p]; require(p); } catch (e) { }
  ```

## Da provare in gioco

Le prove sono state fatte con un finto server e un browser (tutte le azioni, i controlli admin, il menu e i clic). Da verificare in Skyrim: che F7 apra il menu, che il mouse funzioni nel menu, godmode/noclip/velocità, *Cambia aspetto* e il ritorno di nome e aspetto all'uscita.
