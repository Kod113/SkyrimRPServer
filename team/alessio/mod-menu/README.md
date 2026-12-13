# Mod-menu admin (alessio)

Un menu per gli admin del server, dentro il gioco. **Si apre e si chiude con F7** (Skyrim non lo usa; SkyMP usa già F1, F2 e F6). Si chiude anche con Esc o con la ✕.

## Chi lo vede

Solo gli admin. Il menu si apre solo se il server risponde che sei admin, e il server ricontrolla a ogni richiesta. Sono admin:

- il proprietario (numero di giocatore 1, come nella gamemode);
- i numeri in `admins.json` del server (nel proprio mondo il launcher ci mette il giocatore stesso; sul server condiviso si aggiungono con `dai_admin_<ID>`);
- i numeri in `"admin"` di `admin-menu.json`.

Chi non è admin e preme F7 vede solo l'avviso "Il menu admin è riservato agli admin".

Se il gioco non è collegato al server (per esempio dopo aver caricato un salvataggio di Skyrim con un client vecchio), F7 lo dice invece di restare muto. Dopo un ricollegamento (calo di rete, o il ritorno nel mondo del launcher ≥ 0.4.5 dopo un salvataggio caricato per sbaglio) la parte di gioco risaluta il server, che rimanda i luoghi sbloccati.

## Cosa fa

| Scheda | Cosa si può fare |
|---|---|
| **Giocatori** | elenco dei giocatori online (nome, numero, vita, dove sono). Per ognuno: *Vai da lui*, *Porta qui*, *Cura*, *Dai oggetto*, *Espelli* (chiede conferma). In fondo: *Raggiungi il giocatore n.* per teletrasportarti da un giocatore scrivendo il suo numero |
| **Mappa** | la mappa dell'area di gioco (Rift ed Eastmarch) con i luoghi tenuti dalla gamemode e i giocatori online. **Clic su un punto = ci vai** (finisci sul terreno, o sull'acqua se è un lago). Clic su un giocatore = vai da lui. Rotella per lo zoom, trascina per spostarti, *Centra su di me*, *Tutti i luoghi* per vedere anche grotte, rovine e fortini |
| **Oggetti** | dare oggetti a sé o a un altro giocatore: catalogo per categoria con ricerca (nomi in italiano letti dal gioco) oppure *ID libero* in esadecimale (es. `f` = oro). Massimo 1000 per volta |
| **Creature** | evoca le creature della gamemode di Davide vicino a te (massimo 10 per volta). Usa il suo `evoca`, quindi cadaveri, loot e pulizia sono quelli di sempre |
| **Il mio personaggio** | *Godmode* (la vita torna sempre piena e i colpi fanno 999, come il `godmod` della gamemode), *Noclip* (passi attraverso muri e terreno), *Velocità* dal 50% al 500%, *Nome* e *Aspetto* (menu di creazione del personaggio) **solo per questa sessione** |

**Luoghi sbloccati per gli admin.** Appena un admin entra nel server, la mappa di Skyrim gli mostra tutti i luoghi tenuti, anche quelli che non ha ancora scoperto. È il `sblocca_tutto` della gamemode di Davide acceso da solo, e in più i luoghi vengono segnati come **già esplorati** (bianchi, come scoperti, quindi anche con il viaggio rapido): il server manda l'elenco (`keep`, `capitali` e `mv` di `mappa-config.json`) e la parte di gioco del menu fa `addToMap(true)` su ognuno. Le porte chiuse restano chiuse, e scrivendo `sblocca_tutto` in console si torna alla mappa dei giocatori. Per spegnerlo per tutti: `"sblocca_luoghi_admin": false` in `admin-menu.json`.

**Comandi da console** (solo per gli admin, senza aprire il menu):

- `raggiungi_<numero>` (per esempio `raggiungi_219972`): ti teletrasporta dal giocatore con quel numero;
- `richiama_<numero>`: porta da te il giocatore con quel numero.

Aspetto e nome tornano quelli di prima quando esci dal gioco (o se il server si riavvia). C'è anche il pulsante *Torna all'aspetto e al nome di prima*. Godmode, noclip e velocità si spengono quando esci.

Ogni azione viene scritta in `admin-menu-log.txt` nella cartella del server: chi, cosa, a chi.

## File

| File | Cosa è |
|---|---|
| `admin-menu.js` | Parte server: controlla che chi chiede sia admin e fa le azioni |
| `admin-menu-client-src.js` | Parte di gioco (tasto, finestra del menu, noclip, velocità). Dopo una modifica, o se cambi il tasto, lancia `node admin-menu-client-src.js` |
| `admin-menu-client.js` | Generato dal file sopra: è il pezzo che il launcher inserisce nel client |
| `admin-menu.json` | Impostazioni: tasto (`65` = F7), admin in più, limiti |
| `admin-menu-mappa.json` | (solo sul server, non nel repo) la mappa già pronta: si rifà da sola se cambiano i file del gioco |
| `admin-menu-oggetti.json` | Catalogo degli oggetti (1719), generato da `team/davide/skymp-server/raccolta-oggetti.txt` |

### La mappa

**Solo l'area di gioco.** Il server usa solo il Rift e l'Eastmarch: la mappa si taglia sul poligono di 78 punti dell'avviso fuori confini della gamemode di Davide (`[RB-CONFINI]`), copiato in `admin-menu.json` (`area_di_gioco`; se lo togli, torna tutta Skyrim). Fuori dall'area è scura e non si può cliccare, e il server rifiuta comunque i punti fuori. I luoghi mostrati sono solo quelli che la gamemode tiene (`keep` di `mappa-config.json`, con gli accampamenti dei giganti spostati di `mv`).

Il server la ricava dai file del gioco che usa già (`loadOrder` di `server-settings.json`): legge le celle esterne di Tamriel (`CELL` e `LAND` di Skyrim.esm, poi le modifiche di Update e dei DLC), cioè l'altezza del terreno, il livello dell'acqua e le texture del terreno (dove c'è neve: `LTEX`/`TXST` con snow, ghiaccio o ghiacciaio), e ne fa un rilievo di 416×316 punti (4 per cella), tagliato intorno al confine di Skyrim (regione `BorderRegionSkyrim`). Fuori dal confine la mappa è scura e non si può cliccare: lì il gioco resta nei caricamenti (provato da Alessio). Se qualcuno è online fuori dal confine, il server lo riporta vicino a Whiterun. Non c'è nessuna immagine della Bethesda nel repo. I colori imitano la mappa di Skyrim: terra grigio-bruna, neve bianca dove il terreno ha la texture della neve (non in base all'altezza), acqua grigio-azzurra. I segnalini sono quelli della mappa del gioco; i nomi li legge il gioco di ogni admin, quindi sono in italiano. La prima volta ci vogliono circa 2 secondi (senza bloccare il server), poi la mappa resta in `admin-menu-mappa.json` finché non cambiano i file `.esm`. Arriva al gioco una volta per sessione, in 8 pacchetti (`rbAdmMappa`).

Quando clicchi, il server rilegge il terreno di quella cella e ti mette un po' sopra il punto più alto dei vertici vicini (o sull'acqua, se è più in alto). Sopra una casa o una roccia potresti finire dentro: in quel caso clicca un punto lì accanto.

Il gioco e il server si parlano con i `customPacket` (`rbAdm` dal gioco, `rbAdmUi` dal server), come il resto della gamemode. Gli *event source* di SkyMP sarebbero stati più comodi (niente da inserire nel client), ma nel nostro client non partono: provato in gioco il 7 dicembre.

## Come si carica

- **Mondo del giocatore (launcher Atronach RP ≥ 0.4.1):** il launcher scarica questa cartella insieme alla gamemode (`gamemode.moduli` in `config.json`), avvia il server da `atronach-avvio.js`, che carica `gamemode.js` e poi `admin-menu.js`, e quando installa `skymp5-client.js` nella cartella di Skyrim ci inserisce `admin-menu-client.js` subito prima di `var FormView = /** @class */`. Il file di Davide nel repo non cambia.
- **Server acceso a mano (es. quello condiviso):** copia `admin-menu.js`, `admin-menu.json` e `admin-menu-oggetti.json` accanto a `gamemode.js` e aggiungi in fondo a `gamemode.js`:
  ```js
  try { const p = require("path").resolve("admin-menu.js"); delete require.cache[p]; require(p); } catch (e) { }
  ```
  I giocatori devono avere il client con `admin-menu-client.js` inserito (lo fa il launcher).

## Prove

- Con un finto server e un browser: tutte le azioni, i controlli admin, il menu e i clic.
- In gioco (Alessio, 7 dicembre, mondo locale): il menu si apre con F7 e funziona.
- Mappa (9 dicembre): costruita dai file `.esm` veri di Alessio (11186 celle, 366 segnalini, 1,9 secondi sul suo PC), clic e teletrasporto provati con un finto server e un browser.
