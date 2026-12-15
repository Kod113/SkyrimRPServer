# Launcher Atronach RP (prototipo, v0.4.5)

Specifica completa: `specs/platform/launcher.md`.

| File | Cosa è |
|---|---|
| `Avvia Atronach RP.bat` | Il file su cui fa doppio clic il giocatore |
| `launcher.ps1` | I controlli, cosa fanno i pulsanti, l'installazione e l'avvio del gioco |
| `finestra.xaml` | L'aspetto della finestra (WPF): posizioni, colori, pulsanti |
| `risorse\` | Sfondo (`sfondo.jpg`), icona (`icona.ico`) e carattere del titolo (Cinzel, licenza OFL) |
| `config.json` | Nome e frase sotto il titolo, server, versione di Skyrim, link di client SkyMP e SKSE, comandi del downgrade, link di guida e Discord |
| `Imposta server.bat` + `imposta_server.ps1` | Sceglie un server diverso **solo su questo PC** (es. quello di David via Tailscale), senza toccare `config.json` |

## Per i giocatori (e per chi non ha ancora niente sul PC)

Serve solo **Skyrim Special Edition installato da Steam**.

1. Scarica lo zip (**https://github.com/Kod113/SkyrimRPServer/releases/download/launcher/AtronachRP.zip**, oppure l'allegato nel canale Discord `#inizia-qui`), estrailo (tasto destro → *Estrai tutto*).
2. Doppio clic su **`Avvia Atronach RP.bat`**. Se Windows dice *"Windows ha protetto il PC"*: **Ulteriori informazioni → Esegui comunque**.
3. Premi **SISTEMA TUTTO**. Il launcher, dall'alto in basso:
   - blocca gli aggiornamenti automatici di Skyrim (chiude Steam un attimo, chiedendo prima);
   - se Skyrim è alla 1.7.x, lo riporta alla **1.6.1170** con la console di Steam: il giocatore fa solo **Ctrl+V e Invio** 3 volte, il launcher gli dice quando;
   - se Skyrim su Steam non è in **inglese**, si ferma e chiede di cambiare lingua (Proprietà → Lingua → English): i file del downgrade sono solo inglesi e mescolati con un'altra lingua il gioco si chiude appena parte. Il gioco resta comunque in italiano (vedi sotto, *Gioco in italiano*);
   - toglie la spunta "Esegui come amministratore" da Steam, Skyrim e SKSE;
   - scarica e installa **SKSE 2.2.6** e il **client SkyMP** dello stesso server che usiamo (`jqntn-2026-10-05`);
   - imposta il server e dà al giocatore un **numero di giocatore** (da comunicare allo staff);
   - se `server_ip` è `127.0.0.1` e in `config.json` c'è `mondo_locale` attivo, prepara **il mondo del giocatore**: Node.js portatile (controllato con SHA-256) e il server SkyMP della stessa release, in `%APPDATA%\AtronachRP\mondo`. Il server si accende quando si preme GIOCA, in una finestra ridotta a icona; se un server è già acceso sulla porta 7777 (per esempio `server_locale.bat`) usa quello.
   - se in `config.json` c'è `gamemode`, mette **la gamemode del team** (oggi quella di Davide, `team/davide/skymp-server`): copia `gamemode.js` e i file di dati nel mondo del giocatore (i file dello stato del mondo, `gamemode.stato_del_mondo`, solo se mancano), aggiunge le impostazioni del server che servono alla gamemode (`gamemode.impostazioni_server`, es. console per tutti), mette il **client della gamemode** al posto di quello base (copia del base in `%APPDATA%\AtronachRP\skymp5-client.originale.js`) e, nel mondo del giocatore, lo fa admin (`admins.json`).

**Gamemode sempre aggiornata (v0.3.8).** A ogni apertura del launcher (e con **Ricontrolla**) il launcher chiede all'API di GitHub l'ultimo commit che ha cambiato `gamemode.cartella` sul ramo `gamemode.ramo` (`main`). Se è diverso da quello che il giocatore ha, scarica solo i file cambiati (i `.js` e `.json` della cartella, tranne `gamemode.escludi`), controlla ognuno con l'hash di git e solo alla fine sostituisce la versione vecchia (`%APPDATA%\AtronachRP\gamemode\attuale`, con `versione.json`). Al primo avvio la scarica tutta (circa 2,5 MB). Senza internet si gioca con quella che c'è. Quindi: **quello che entra in `main` nella cartella della gamemode arriva ai giocatori al loro avvio successivo**, senza rifare lo zip. Per tenere tutti su una versione precisa, in `gamemode.ramo` si scrive un commit al posto di `main`.

**Moduli della gamemode (v0.4.1).** In `gamemode.moduli` di `config.json` si elencano cartelle del repo da aggiungere alla gamemode di Davide senza toccarla (oggi `team/alessio/mod-menu`, il mod-menu admin). Il launcher le scarica insieme alla gamemode (stesso controllo dei commit e degli hash; un file con lo stesso nome di uno della gamemode blocca l'aggiornamento) e avvia il mondo da `atronach-avvio.js`, che scrive lui e che carica `gamemode.js` e poi il file `avvio` di ogni modulo. SkyMP ricarica da solo solo il file da cui parte: per questo quando cambia un file il launcher riscrive `atronach-avvio.js`. Se un modulo ha una parte di gioco (`client`), il launcher la inserisce nel client della gamemode subito prima di `var FormView = /** @class */` e installa nella cartella di Skyrim la copia con i moduli (`%APPDATA%\AtronachRP\skymp5-client.con-moduli.js`).

**Creation Kit (v0.4.2).** Secondo modulo: `team/alessio/creation-kit`, il menu admin (F8) per aggiungere, spostare, ruotare, scalare, nascondere ed eliminare gli oggetti della mappa. Le modifiche stanno in `creation-kit-mondo.json` nel mondo del giocatore, che è nello `stato_del_mondo` (un aggiornamento non lo sovrascrive). La sua parte di gioco va nel client di tutti i giocatori, non solo degli admin: è quella che applica a ognuno le modifiche alla mappa.
**Salvataggi caricati per sbaglio (v0.4.5).** Se in SkyMP si carica un salvataggio di Skyrim (anche con F9, il caricamento rapido, accanto a F7 e F8), il client SkyMP base passa in giocatore singolo: chiude il collegamento al server e mod-menu, Creation Kit e il resto della gamemode non rispondono più finché non si riavvia il gioco. Nella copia del client che installa (`skymp5-client.con-moduli.js`, ora preparata sempre) il launcher sostituisce quel pezzo (`SinglePlayerService.onGameLoad`) con il blocco `[RB-SALVATAGGIO]`: il gioco si scollega, ricarica un mondo pulito nello stesso punto (perk, incantesimi, livelli e missioni del salvataggio non arrivano nel server) e dopo un secondo e mezzo si ricollega; il server rimette il personaggio dov'era, con inventario e aspetto, come dopo un calo di rete. Se il mondo pulito non si carica entro 20 secondi resta il giocatore singolo, con un avviso in italiano che dice di rientrare dal launcher. Se una versione nuova di SkyMP cambia quel pezzo, il client resta com'è e il launcher lo scrive nel log.

**"E Parla" tra giocatori (v0.4.5).** Mirando un altro giocatore il gioco mostra "E Parla", anche se SkyMP ne blocca l'attivazione. Una prova della 0.4.5 svuotava dal client la parola (`sTalk`, `[RB-PARLA]`), ma Skyrim crashava appena doveva mostrarla: quel ritocco è stato tolto e la scritta resta.

**Bauli che si aprono a uno solo (v0.4.5).** In SkyMP un baule lo apre un giocatore alla volta: il server lo occupa per chi lo apre e lo libera quando quel gioco, chiusa la finestra, manda la seconda attivazione. Il client base aspettava per sempre che la finestra si aprisse; se non si apriva, il baule restava occupato e l'altro non poteva aprirlo finché il primo non si allontanava. Con `[RB-BAULI]` dopo 3 secondi senza finestra il baule si libera.

**Registro del mondo (v0.4.5).** Il server del mondo parte nella finestra cmd, come nella 0.4.3, e quello che scrive va anche in `mondo-console.log` nella cartella del mondo (oltre 5 MB diventa `mondo-console.log.vecchio`): la copia la fa Node stesso con `atronach-console-log.js`, caricato con `-r`. Una prova con PowerShell e `Tee-Object` rallentava il server a ogni riga: mentre la gamemode creava le piante il mondo restava fermo circa un minuto e il gioco si chiudeva. In `mondo-console.log` SkyMP dice perché rifiuta un'azione (per i bauli: `occupant is another object and is nearby`). Il report per lo staff ne prende la fine, con la fine di `creation-kit-log.txt` e `admin-menu-log.txt`.

**`admins.json` sistemato (v0.4.5).** Con PowerShell 5.1 (quello di Windows) il launcher leggeva `admins.json` come un elenco dentro un altro elenco: non trovava il numero del giocatore, lo riaggiungeva e a ogni avvio il file si annidava di più (`{"value":[...],"Count":2}`), e gli admin dati con `dai_admin_<ID>` (es. Giacomo nel mondo di Alessio) smettevano di valere. Ora prende tutti i numeri a qualsiasi livello e riscrive il file come elenco semplice (`[219972,507765]`), anche se era già rovinato.

**Gioco in italiano (v0.4.3).** I testi di tutte le lingue (nomi di oggetti, menu, impostazioni, dialoghi scritti) sono già nei file del gioco alla 1.6.1170, anche dopo il downgrade con i depot inglesi: il depot della lingua italiana (489835) contiene solo le voci (`Skyrim - Voices_it0.bsa`) e `Skyrim_Default.ini`. Quindi il launcher, dopo il downgrade e a ogni GIOCA, scrive in `Skyrim.ini` la lingua dei testi `lingua.testi` di `config.json` (`ITALIAN`) e le voci `lingua.voci` (`en`; un'altra lingua solo se il suo archivio delle voci è nella cartella del gioco). Nessuna traduzione fatta da noi: sono i file ufficiali. Se `Skyrim.ini` manca lo crea da `Skyrim_Default.ini`, come fa il gioco; la prima copia dell'originale resta in `%APPDATA%\AtronachRP\Skyrim.ini.prima-del-launcher`. Il report per lo staff contiene anche `Skyrim.ini`.
4. Quando hanno tutti la spunta verde il pulsante diventa **GIOCA**. Ogni riga ha anche il suo pulsante, per sistemare un passo alla volta.

In basso a sinistra: **Guida**, **Discord** (solo se in `config.json` c'è il link), **Report per lo staff** e **Icona sul Desktop** (la rifà se il giocatore l'ha cancellata).

**Si installa e si aggiorna da solo (v0.4.0).** Vale solo per la copia dei giocatori, cioè quella dello zip, che ha `versione.json` (la scrive la Action `Pacchetto launcher` con `comms/versione_launcher.py`). La copia del repo non ha `versione.json`, quindi non si installa e non si aggiorna: il team la usa per le prove senza sorprese.
- **Installazione:** al primo doppio clic il launcher si copia in `%LOCALAPPDATA%\AtronachRP\launcher`, mette l'icona sul Desktop e nel menu Start e si riapre da lì. Il giocatore può cancellare lo zip.
- **Aggiornamento:** a ogni apertura chiede all'API di GitHub l'ultimo commit di `aggiornamento_launcher.cartella` (`client_pack/AtronachLauncher`) sul ramo `aggiornamento_launcher.ramo` (`main`). Se i file sono cambiati li scarica, li controlla con l'hash di git, li sostituisce e si riapre. Senza internet si apre la versione che c'è.
- **Quindi tutto quello che entra in `main` in questa cartella arriva a tutti i giocatori alla loro apertura successiva** (per esempio l'indirizzo del server in `config.json`). Le modifiche entrano in `main` solo con una PR approvata dal responsabile dev.

Lo zip lo crea da sola l'Action `pacchetto_launcher.yml` a ogni modifica di questa cartella su `main`: il link resta sempre lo stesso.

## Per il team (dal repo)

1. Fai **Pull** del repo.
2. Server sul tuo PC: va bene `config.json` così com'è (`127.0.0.1`, porta `7777`).
   Server su un altro PC: doppio clic su `Imposta server.bat` e scrivi il suo indirizzo (es. `100.x.y.z` di Tailscale). Si salva in `%APPDATA%\AtronachRP\server.json`, che ha la precedenza su `config.json`; `Imposta server.bat nessuno` lo toglie.
3. Doppio clic su `client_pack\AtronachLauncher\Avvia Atronach RP.bat` (**non** come amministratore) e premi **SISTEMA TUTTO**.

⚠️ **Chi ha già il client di skymp.net:** il launcher lo sostituisce con il client del nostro server (`jqntn-2026-10-05`), così tutti i PC del team hanno lo stesso client e si collegano tra loro. Le impostazioni del client e il numero di giocatore restano quelli di prima. La password di rete del client ufficiale (`Data\Platform\Distribution\password`) viene spostata in `%APPDATA%\AtronachRP\password.client-ufficiale`.

## Dove scrive

- `%APPDATA%\AtronachRP\`: impostazioni (cartella di Skyrim, numero di giocatore), log, copie di sicurezza, `7zr.exe` se serve.
- Cartella di Skyrim: file del downgrade, SKSE, client SkyMP in `Data\`, il file `atronach-skymp-client.txt` (versione del client installata).
- Impostazioni di Steam per Skyrim (`appmanifest_489830.acf`, solo "aggiorna quando lo avvio") e `%LOCALAPPDATA%\Skyrim Special Edition\ContentCatalog.txt`, che dopo il downgrade viene spostato in `%APPDATA%\AtronachRP\`.
- I file scaricati per il downgrade (`Steam\steamapps\content\app_489830\`) vengono cancellati alla fine.

A ogni **GIOCA** il launcher sposta anche le **mod SKSE estranee** (tutte le DLL di `Data\SKSE\Plugins` tranne `MpClientPlugin` e `SkyrimPlatform`, più eventuali `skse.plugin_consentiti` in `config.json`) in `%APPDATA%\AtronachRP\plugin-skse-tolti\<data-ora>`: le mod di Vortex o messe a mano spesso non sono per la 1.6.1170 e SKSE ferma il gioco.

A ogni **GIOCA** il launcher controlla che nelle impostazioni del client ci sia `"server-info-ignore": true`: senza, il nostro client chiede a skymp.net le informazioni sul server, la richiesta va in errore (`__filename is not defined`) e il gioco resta al menu principale.

Per tornare al server ufficiale: ricopia `%APPDATA%\AtronachRP\skymp5-client-settings.originale.txt`, oppure usa `client_pack\SkyMP\client_profilo.bat ufficiale`.

## Cambiare testi e grafica

- **Nome e frase sotto il titolo:** `nome` e `sottotitolo` in `config.json`.
- **Colori, misure, posizioni:** `finestra.xaml`. I colori principali sono in cima al file (`Brina`, `Nebbia`, `Brace`, `Pronto`).
- **Sfondo:** sostituisci `risorse\sfondo.jpg` (1920 × 1200).

`launcher.ps1` va salvato come **UTF-8 con BOM**: senza, le lettere accentate si vedono male.

**Prova senza toccare il PC:** `powershell -NoProfile -ExecutionPolicy Bypass -STA -File launcher.ps1 -Anteprima C:\Temp\anteprima` apre la finestra, salva le immagini di alcuni stati in quella cartella e si chiude.

## Se qualcosa non va

Il log è in `%APPDATA%\AtronachRP\launcher.log`, oppure premi **Report per lo staff**: crea uno zip sul Desktop con i controlli, il log, le impostazioni del client, la fine del log della console di Steam e i log del gioco.

Per cambiare versione di SkyMP, di SKSE o i comandi del downgrade basta modificare `config.json`.
