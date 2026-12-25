# CHANGELOG — Cosa è stato implementato

> **Cosa contiene:** registro cronologico di tutto ciò che è stato concretamente fatto sul progetto (mod create, test eseguiti, milestone raggiunte).
>
> **A cosa serve:** è la "memoria" del progetto. Quando Claude inizia una nuova sessione, lo legge per sapere a che punto siamo. Quando un membro del team rientra dopo settimane, qui trova lo stato attuale.
>
> **Differenza con `DECISIONS.md`:** lì stanno le decisioni ("**cosa** abbiamo scelto"); qui stanno le azioni ("cosa abbiamo **fatto**").

---

## Convenzioni

- Le voci sono in ordine **cronologico inverso** (più recente in alto)
- Ogni voce ha: data, tag (`[setup]`, `[mod]`, `[test]`, `[doc]`, `[decision]`, `[release]`), descrizione
- Quando una mod raggiunge una release stabile, si scrive `[release] NomeMod vX.Y.Z`
- Bug noti e edge case si annotano in una sezione "Pending" sotto

---

## 2026-12-24

- `[mod]` Gamemode, animali (P-01, P-02): all'avvio si tolgono **tutti** gli animali della sessione precedente (prima solo tra i primi 1.024 oggetti creati: gli altri restavano e i nuovi nascevano nello stesso punto); due cicli di nascite vicini non creano più doppioni; protetti anche i forti tolti dalla mappa. Provato con un server simulato, prima e dopo; non ancora in gioco. — david
- `[mod]` Creation Kit (P-12): tolti dall'elenco *Aggiungi* pozzanghere, fiumi, acqua, vene di minerale, Nonavcut, Deco appeso braciere (Markarth) 01 e Supporto pugnale (`catalogo_escludi` in `creation-kit.json`). Quelli già piazzati restano. 23 prove del server passate. — david

## 2026-12-15

- `[mod]` Creation Kit: **serrature e chiavi** per porte, cancelli e contenitori. Con F8 su uno di questi, il riquadro *Serratura* sceglie il proprietario tra i giocatori collegati, che riceve nell'inventario una chiave con nome e codice propri (apre solo quella serratura); si decide se è chiusa, se si può scassinare e la difficoltà (da Principiante a Maestro); si può dare una copia della chiave o togliere la serratura, e cambiando proprietario le chiavi vecchie non aprono più. Chi ha la chiave apre con E e chiude o riapre con L; chi non ce l'ha prova il minigioco di scasso di Skyrim, e uno scasso riuscito apre per tutti per 5 minuti e avvisa il proprietario. Il server controlla la chiave a ogni apertura (`mp.onActivate`). Provato in gioco da Alessio, con un secondo giocatore: da provare. — alessio
- `[mod]` Creation Kit, correzioni dai test di Alessio: **bauli, porte, mobili e attivatori aggiunti e poi spostati** restavano a mezz'aria e non si aprivano: ora il server li ricrea nel punto nuovo, con contenuto e serratura. Gli oggetti nuovi compaiono sul suolo misurato davanti a te; *Appoggia al suolo* riprova se la misura non riesce. **F8 non nasconde più niente per sbaglio** (Nascondi, Elimina e Rimetti chiedono conferma, i clic del primo secondo dopo l'apertura non contano) e controlla che il menu sia davvero sullo schermo. Gli oggetti del gioco si riprendono dal loro ID a ogni giro (la moneta della misura del suolo spariva). I **contenitori aggiunti nascono vuoti**, senza il bottino di Skyrim. Provato in gioco da Alessio. — alessio
- `[setup]` Launcher Atronach RP v0.4.5, correzioni dopo le prove in gioco: il server del mondo riparte nella finestra cmd come nella 0.4.3 (con PowerShell e `Tee-Object` il mondo si bloccava mentre la gamemode creava le piante e il gioco si chiudeva dopo circa un minuto); tolto il ritocco che toglieva la scritta "E Parla", perché faceva crashare Skyrim. — alessio

## 2026-12-13

- `[mod]` Creation Kit, correzioni dai test di oggi (Alessio e Giacomo): **Nascondi** non vale più per muri, pavimenti, scale, ponti, pezzi dei dungeon, marcatori e trigger (si cadeva nel vuoto), e parte solo sull'oggetto mostrato nel pannello (non più su quello appena puntato con F8 riaperto); un oggetto nascosto resta nascosto anche per l'admin che lo sta modificando; **dopo uno spostamento** l'oggetto si spegne e riaccende una volta, così la collisione va al posto nuovo (scaletta attraversabile da chi l'aveva piazzata, contenitori che non si aprivano con E). Contenitori, mobili e oggetti piccoli aggiunti si appoggiano da soli al suolo (comparivano a mezz'aria) e *Appoggia al suolo* non misura più il terreno sotto i piedi del giocatore invece che sotto l'oggetto. Launcher v0.4.5: un baule la cui finestra non si apre viene liberato dopo 3 secondi (prima restava occupato e l'altro giocatore non lo apriva); il server del mondo scrive anche in `mondo-console.log`, che finisce nel report per lo staff. Provato con un finto server, un finto gioco, un browser e PowerShell 7; in gioco: da provare. — alessio
- `[setup]` Launcher Atronach RP v0.4.5: **salvataggio caricato per sbaglio**. Caricando un salvataggio di Skyrim dentro SkyMP (anche con F9, il caricamento rapido) il client base passava in giocatore singolo e chiudeva il collegamento al server: da lì mod-menu (F7), Creation Kit (F8) e gamemode non rispondevano più fino al riavvio del gioco (successo ad Alessio). Ora il launcher sostituisce quel pezzo del client (`[RB-SALVATAGGIO]`): il gioco ricarica un mondo pulito nello stesso punto (niente perk, incantesimi o missioni del salvataggio) e si ricollega, e il server rimette il personaggio dov'era. Mod-menu e Creation Kit risalutano il server dopo ogni ricollegamento e, se il gioco non è collegato, F7 e F8 lo dicono invece di restare muti. Provato con PowerShell 7 su Linux sul client vero di Davide e con un finto gioco; in gioco: da provare. Nello stesso launcher: `admins.json` non si annida più a ogni avvio (PowerShell 5.1) e un file già rovinato torna un elenco semplice, così gli admin aggiunti (Giacomo) tornano validi. — alessio
- `[mod]` Creation Kit: **le porte aggiunte non spengono più il mondo**. Aprire una porta creata dal Creation Kit (una porta di Riften) chiudeva di colpo il server SkyMP, che cerca la destinazione della porta nel file del gioco: per Alessio e Giacomo erano "spariti" mod-menu e Creation Kit. Ora l'attivazione di una porta aggiunta si ferma con un avviso (la porta resta una decorazione); le porte originali funzionano come prima. Visto nei log del mondo di Alessio, provato con un finto server. — alessio

## 2026-12-09

- `[mod]` Mod-menu admin: **luoghi sbloccati per gli admin**. Appena un admin entra, la mappa di Skyrim gli mostra tutti i luoghi tenuti già segnati come esplorati (bianchi, con il viaggio rapido; `addToMap(true)` dalla parte di gioco del menu): il modulo accende da solo il `sblocca_tutto` della gamemode di Davide (pacchetto `rbMappaSblocca`, subito dopo l'invio della mappa pulita). Le porte chiuse restano chiuse, `sblocca_tutto` in console lo spegne, e `sblocca_luoghi_admin` in `admin-menu.json` lo disattiva per tutti. Il codice di Davide non cambia. Provato con un finto server e in gioco (luoghi visibili) sul PC di Alessio. — alessio
- `[mod]` Mod-menu admin: **teletrasporto con la mappa**. Nuova scheda *Mappa* (F7): rilievo nei colori della mappa di Skyrim (neve presa dalle texture del terreno) con laghi, fiumi e montagne, i nomi di città e luoghi in italiano letti dal gioco e i giocatori online. La mappa copre solo l'area di gioco del server (Rift ed Eastmarch: stesso poligono dell'avviso fuori confini di Davide, copiato in `admin-menu.json`) e mostra solo i luoghi tenuti da `mappa-config.json`. Un clic su un punto dell'area (fuori è scuro e non si clicca) ti porta lì (il server legge l'altezza esatta del terreno in quel punto); chi resta bloccato fuori dal confine viene riportato vicino a Whiterun, un clic su un giocatore ti porta da lui; rotella per lo zoom, trascina per spostarti, *Centra su di me*. La mappa la ricava il server dai file `.esm` che usa già (celle e terreno di Tamriel, nessuna immagine della Bethesda), in circa 2 secondi la prima volta e poi da `admin-menu-mappa.json`. Nuovo comando da console `richiama_<numero>` per portare un giocatore da te (accanto a `raggiungi_<numero>`). Provato con un finto server e un browser sui file `.esm` veri. Il launcher non cambia: la scarica con il modulo. — alessio

- `[setup]` Launcher Atronach RP v0.4.3: **gioco in italiano** per tutti (testi, oggetti, menu, impostazioni) con i file ufficiali del gioco, senza traduzioni nostre. Le stringhe italiane ci sono già dopo il downgrade inglese (il depot italiano 489835 ha solo le voci): il launcher scrive `sLanguage=ITALIAN` in `Skyrim.ini` dopo il downgrade e a ogni GIOCA (vale anche per chi ha già fatto il downgrade), voci inglesi. Lingua in `lingua` di `config.json`. Provata la modifica di `Skyrim.ini` con PowerShell 7 su Linux e in gioco sul PC di Alessio (zip di prova 0.4.3): menu, impostazioni e oggetti in italiano. — alessio

## 2026-12-07

- `[mod]` **Creation Kit in gioco** (`team/alessio/creation-kit/`): menu solo per gli admin su F8, separato dal mod-menu. Aggiunge oggetti dal catalogo letto dai file `.esm` di Skyrim e DLC (edifici, arredamento, props, luci, natura...), e seleziona qualsiasi oggetto della mappa (mirino, "davanti a me" o elenco degli oggetti vicini) per spostarlo, ruotarlo, scalarlo, nasconderlo, eliminarlo, duplicarlo o ripristinarlo com'era. Pannello laterale con levette da trascinare e tasti: l'oggetto si muove dal vivo e si salva da solo; modalità volo per staccarsi dal personaggio con il pannello aperto; nomi degli oggetti e del catalogo tradotti in italiano (`creation-kit-nomi.js`); annulla delle ultime modifiche. Le modifiche valgono per tutti e restano al riavvio (`creation-kit-mondo.json`, nello stato del mondo del launcher). Oggetti nuovi creati dal server (`mp.place` + Papyrus `SetAngle`/`MoveTo`, come il decor dei giganti); originali nascosti con `isDisabled` e spostati/scalati dalla parte di gioco per ogni giocatore. Launcher v0.4.2: secondo modulo della gamemode. Provato con un finto server, un finto gioco e un browser; in gioco provata la prima versione (apertura, aggiungi, sposta, elimina). — alessio
- `[mod]` **Mod-menu admin** (`team/alessio/mod-menu/`): si apre con F7, solo per gli admin (proprietario, `admins.json`, lista in `admin-menu.json`; il server ricontrolla ogni richiesta). Giocatori online con vai da / porta qui / cura / espelli; oggetti a sé o ad altri (catalogo di 1719 oggetti con nomi italiani letti dal gioco, o ID libero); evoca le creature della gamemode; godmode, noclip, velocità; nome e aspetto solo per la sessione (tornano originali all'uscita). La parte di gioco (`admin-menu-client.js`) il launcher la inserisce nella sua copia di `skymp5-client.js`: gli event source di SkyMP nel nostro client non partono (provato in gioco), quindi menu e server si parlano con i customPacket come il resto della gamemode. Il file di Davide nel repo non cambia. Ogni azione in `admin-menu-log.txt`. Comando da console `raggiungi_<numero>` (e campo nel menu) per teletrasportarsi da un giocatore. Provato con un finto server e un browser e in gioco nel mondo locale di Alessio. — alessio
- `[setup]` Launcher Atronach RP v0.4.1: **moduli della gamemode** (`gamemode.moduli` in `config.json`). Il launcher scarica anche le cartelle dei moduli (oggi il mod-menu admin) insieme alla gamemode di Davide, con lo stesso controllo dei commit e degli hash, e avvia il mondo da `atronach-avvio.js`, che carica `gamemode.js` e poi i moduli. La parte di gioco di un modulo (`client`) la inserisce nel client della gamemode quando lo installa nella cartella di Skyrim. Quando cambia un file, il launcher riscrive `atronach-avvio.js` così il mondo acceso si ricarica. Da provare su Windows. — alessio

## 2026-12-06

- `[setup]` Launcher Atronach RP v0.4.0: **si installa e si aggiorna da solo.** La copia dello zip (riconoscibile da `versione.json`, scritto dalla Action con `comms/versione_launcher.py`) si copia in `%LOCALAPPDATA%\AtronachRP\launcher` e mette l'icona sul Desktop e nel menu Start; a ogni apertura confronta i suoi file con `client_pack/AtronachLauncher` su `main` (`aggiornamento_launcher` in `config.json`), scarica solo quelli cambiati (controllati con l'hash di git) e si riapre. Così si cambia per esempio l'indirizzo del server per tutti senza ridistribuire lo zip. La copia del repo non si installa e non si aggiorna. `Avvia Atronach RP.bat` avvisa se è stato aperto da dentro lo zip. Da provare su Windows. — david
- `[setup]` Discord per i giocatori: la Action `Pacchetto launcher` (prima nella radice del repo, quindi non partiva mai e la release `launcher` non esisteva) è in `.github/workflows/`: crea lo zip con `versione.json` e `LEGGIMI.txt`, lo mette nella release e lo manda come allegato nel canale `#inizia-qui` (secret `DISCORD_WEBHOOK_GIOCATORI`). La Action manuale `Discord - inizia qui` pubblica la guida per i nuovi giocatori (`comms/discord/inizia_qui.md`, 5 messaggi) e sotto lo zip più recente. Tolto lo zip fatto a mano in `pacchetto_giocatori/`. — david
- `[setup]` Launcher Atronach RP v0.3.8: **la gamemode si scarica e si aggiorna da sola.** A ogni apertura (e con Ricontrolla) il launcher chiede all'API di GitHub l'ultimo commit della cartella della gamemode (`team/davide/skymp-server`) su `main` e, se è nuovo, scarica solo i file cambiati, li controlla con l'hash di git e poi sostituisce la versione vecchia in `%APPDATA%\AtronachRP\gamemode\attuale`. Al posto del commit fisso e dell'elenco dei file della v0.3.7 di Alessio, in `config.json` ci sono `repo`, `ramo`, `cartella`, `estensioni`, `escludi` e `stato_del_mondo`. Se la gamemode manca, il passo "Collegato al tuo mondo" resta rosso e SISTEMA TUTTO la scarica; senza internet si gioca con quella che c'è. Zip in `pacchetto_giocatori/` rifatto. Da provare su Windows. — david

## 2026-12-05

- `[setup]` Launcher Atronach RP v0.3.7: installa **il gamemode del team** (quello di Davide in `team/davide/skymp-server`, commit `450d925`) nel mondo del giocatore e il suo client `skymp5-client.js` nella cartella di Skyrim, a ogni GIOCA. I file si scaricano dal repo a un commit fissato in `config.json` (`gamemode.commit`); lo stato del mondo si copia solo se manca; al server si aggiungono `enableConsoleCommandsForAll` e `damageMultFormulaSettings` come nel server di Davide; nel proprio mondo il giocatore è admin (`admins.json` con il suo numero). Da provare su Windows (PC di Alessio). — alessio
- `[setup]` Launcher Atronach RP v0.3.6: prima del downgrade controlla la **lingua di Skyrim in Steam** (`appmanifest_489830.acf`): se non è inglese si ferma e spiega come cambiarla, perché i depot del downgrade sono inglesi e i file mescolati facevano chiudere il gioco appena partito (PC di Alessio, Skyrim in italiano). Dopo il downgrade imposta `sLanguage=ENGLISH` e le voci inglesi in `Skyrim.ini` (copia di sicurezza in AppData). Riga aggiunta in `docs_for_players/TROUBLESHOOTING.md`. Da provare su Windows. — alessio
- `[setup]` Launcher Atronach RP v0.3.5: prima di **GIOCA** sposta le mod SKSE estranee (ogni DLL di `Data\SKSE\Plugins` tranne `MpClientPlugin` e `SkyrimPlatform`, con i file e le cartelle dello stesso nome e `JCData`) in `%APPDATA%\AtronachRP\plugin-skse-tolti\<data-ora>` e avvisa il giocatore. Sul PC di Alessio le mod di Vortex (DP_Extender, ExATKDataPlugin, JContainers64, MagExtender e altre) facevano fermare il gioco da SKSE. Nuova chiave facoltativa `skse.plugin_consentiti` in `config.json`. Riga aggiunta in `docs_for_players/TROUBLESHOOTING.md`. Da provare su Windows. — alessio
- `[setup]` Launcher Atronach RP v0.3.4: il controllo di SKSE guarda anche la **versione di `skse64_loader.exe`**, non solo la DLL della 1.6.1170. Sul PC di Alessio Vortex aveva lasciato il loader 2.2.5 accanto alla DLL giusta: il launcher dava SKSE per installato e il gioco si fermava con "You are using a newer version of Skyrim than this version of SKSE64 supports". Ora il launcher lo segnala e installa il 2.2.6; prima di copiare toglie i file vecchi (il loader resta come `skse64_loader.exe.vecchio`), così non scrive dentro i collegamenti di Vortex. Aggiunta la riga in `docs_for_players/TROUBLESHOOTING.md`. Da provare su Windows. — alessio

## 2026-11-27

- `[setup]` Pacchetto per i giocatori in `pacchetto_giocatori/AtronachRP.zip` (con `LEGGIMI.txt`): installa tutto ed entra nel **proprio mondo**. Il launcher, con `mondo_locale` in `config.json` e server `127.0.0.1`, scarica Node.js 22 portatile (controllo SHA-256) e il server SkyMP `jqntn-2026-10-05` in `%APPDATA%\AtronachRP\mondo` e lo accende con GIOCA. Mondo SkyMP vuoto (senza la gamemode del server vero). Da provare su Windows. — david
- `[setup]` Launcher Atronach RP v0.3 (T-009): unite la grafica WPF (`finestra.xaml`, `risorse\`, avvisi dentro la finestra, passo da fare evidenziato) e la logica della v0.2 (SISTEMA TUTTO, downgrade con la console di Steam, installazione di SKSE e SkyMP, numero di giocatore). `config.json` ha di nuovo `sottotitolo`; l'Action `pacchetto_launcher.yml` mette nello zip anche la grafica. Aggiornati README del launcher e `specs/platform/launcher.md`. Da provare su Windows. — david
- `[setup]` T-008, spawn degli ingredienti: 20 piante e funghi della lista Discord più il grano (aglio, mirriam del gelo e orecchio d'elfo non hanno una pianta nel gioco), 234 punti e 868 piante (Windhelm 118, Riften 116), con rarità comune/non comune/rara/leggendaria, rinascita della sola pianta raccolta e lore per ingrediente. I punti stanno solo dentro le aree già verificate dei 149 punti animali di Davide (confini, terreno, distanza da forti, orchi, giganti, miniere, dungeon e luoghi sicuri) e sulle posizioni di piante del gioco (quota vera). Database `team/david/db/ingredient_spawns.json` (controllato da `validate_db.py`), mappe nello stile di Davide in `team/david/mappe-ingredienti/` (rare e leggendarie solo staff), modulo per il server `team/david/ingredienti-spawn/` (una riga nel gamemode, provato con un server finto). Trovata la causa delle piante visibili nel mondo vergine: la zucca (`0xBE3E6`, 394 piante) manca dall'elenco del client, e il raggio di 7.000 unità lascia vedere quelle lontane. Spiegazione in `team/david/spawn_ingredienti.md`. — david
- `[decision]` T-006 chiusa: armi e armature costruibili decise con Davide (`team/david/armi_armature.md`). Scala pelliccia → cuoio (solo dotazione iniziale) → ferro → acciaio → orchesco → nanico = elfico; acciaio = 2 ferro + 1 corindone; niente strisce di pelle (SkyMP), si usano le pelli; legna come ingrediente (78 punti per regno); nanico dai rottami Dwemer (Riften), elfico solo dal mercurio di Dawnstar (12 grezzi ogni 30 min, massimo 36 per riavvio), lento apposta. Elmi, guanti, stivali e scudi per tutti i tier. Ricette in `team/david/db/crafting.json` → `server` (73), tier del fabbro in `jobs.json`, nuovi controlli in `validate_db.py`. — david
- `[setup]` Launcher Atronach RP v0.2 per chi ha solo comprato il gioco (T-009): pulsante **SISTEMA TUTTO** che sistema i controlli in ordine; **downgrade alla 1.6.1170** con la console di Steam (`download_depot`: il launcher copia il comando, il giocatore fa Ctrl+V e Invio, il launcher legge `console_log.txt`, copia i file e sposta `ContentCatalog.txt`); **installazione automatica** di SKSE 2.2.6 e del client SkyMP `jqntn-2026-10-05` (lo stesso del server), senza il launcher di skymp.net; **numero di giocatore** generato in automatico. Versioni, link e manifest in `client_pack/AtronachLauncher/config.json`. Nuova Action `pacchetto_launcher.yml`: crea `AtronachRP.zip` nella release `launcher` a ogni modifica del launcher su `main`. Riscritta `docs_for_players/INSTALL_GUIDE.md` attorno al launcher; aggiornati il README del launcher e `specs/platform/launcher.md`. Da provare su Windows. — david

## 2026-11-13

- `[setup]` Launcher Atronach RP anche per chi entra nel server di un altro PC: `client_pack/AtronachLauncher/Imposta server.bat` salva indirizzo e porta in `%APPDATA%\AtronachRP\server.json`, che ha la precedenza su `config.json` solo su quel PC (nessun file del repo cambia). Il controllo "Collegato al server" imposta anche la modalità senza login (`master` vuoto). Aggiornate `test_online_ospite.md`, `collegamento_online_claude.md`, il README del launcher e `specs/platform/launcher.md`. — david

## 2026-11-07

- `[doc]` Collegamento online al server locale fatto da Claude su tutti e due i PC: `client_pack/SkyMP/collegamento_online_claude.md` (passi dell'host e dell'ospite, chi fa cosa tra Claude e persona, firewall Node.js con un comando, prova della porta, problemi). `client_profilo.bat locale <ip> <profileId>` imposta da solo indirizzo e profileId nella cartella di Skyrim: l'ospite non modifica più file a mano. Aggiornate `test_online_ospite.md` e `test_online_host.md`. — david

## 2026-11-01
- `[decision]` Chiuse le decisioni in sospeso: **D-013** (feudi: Rift ed Eastmarch), **D-014** (composizione del reparto dev, da tabella Membri), nuova **D-022** (si resta sulla 1.6.1170 finché SkyMP non supporta la 1.7.x). `TASKS.md`: aggiornate le prossime task (politica di versione e guide chiuse, spawn già fatto da Davide). — david
- `[doc]` Guide giocatori per SkyMP in `docs_for_players/`: `INSTALL_GUIDE.md` (provvisoria, per i test: versione 1.6.1170, launcher solo per installare, niente amministratore, collegamento al server), `TROUBLESHOOTING.md` (problemi incontrati nello spike, report di `skymp_check`/`skymp_net_check`) e `FAQ.md`. Aggiornato `docs_for_players/README.md`. `FIRST_LOGIN.md` rimandata a quando ci saranno creazione del personaggio e job. — david

## 2026-10-21
- `[setup]` Controlli automatici con GitHub Actions: `controllo_regole.yml` (+ `.github/scripts/controllo_regole.py`) verifica a ogni push su `main` e a ogni PR le regole di `CLAUDE.md` (identità git, solo `team/<nome>/` su `main`, branch `<nome>/<argomento>`, cartelle degli altri); `controllo_database.yml` lancia `validate_db.py` e i test del gamemode quando cambiano `team/david/db/` o `team/david/gamemode_draft/`. Descritti in `CLAUDE.md` §5. — david
- `[doc]` `CLAUDE.md`: aggiunto `giacomo` alla tabella Membri; per ora Alessio e Giacomo non hanno un ruolo. — david
- `[setup]` Nella tabella Membri una persona può avere più nomi git: `david` = `David, Kod113` (il PC Windows committa come Kod113). Il controllo regole li accetta entrambi. — david

## 2026-10-20
- `[doc]` Rimosso tutto ciò che riguardava solo Skyrim Together Reborn e non si può usare con SkyMP: launcher `client_pack/Launcher/`, guide per i giocatori (`INSTALL_GUIDE`, `FIRST_LOGIN`, `FAQ`, `TROUBLESHOOTING`, due guide di setup) e `fahdon_modlist_analisi.md` (valutazioni pensate per STR). Convertiti a SkyMP i riferimenti in `README.md`, `DEV_SETUP.md` (client SkyMP al posto di STR), `MODLIST.md` (tolte le righe STR, stati da ricontrollare su SkyMP), `VISION.md`, `MANIFEST_TEMPLATE.md`, `configs/README.md`, `STEP_0.md`, `docs_for_players/README.md`, `specs/systems/mapping_system.md` (§2 da rivedere per SkyMP). Restano come storia `DECISIONS.md`, `IMPLEMENTED.md`, `specs/platform/` e la mod archiviata EmptyWorld. I file rimossi restano recuperabili dalla storia di git. — david
- `[doc]` `TASKS.md`: T-002 e T-004 (ricognizioni dei server concorrenti) chiuse, fatte da David (`team/david/ricerca_top2_server_skymp.md`). — david

## 2026-10-13
- `[decision]` **D-019**: la piattaforma è SkyMP, STR esce dal progetto. **D-021**: `RPServer_EmptyWorld` archiviata, il mondo vuoto lo fa già SkyMP (`npcEnabled: false`); gli animali per caccia e crafting verranno da un nostro sistema di spawn. Aggiornati `STEP_0.md` (P0 chiusa, P3 → SkyMP, P5 archiviata, nota su P6), `ROADMAP.md`, `README.md`, `TASKS.md`, `specs/platform/README.md`, `skymp_spike.md` §4, `custom_mods/README.md` e `MANIFEST.md` di EmptyWorld. — david
- `[doc]` Ricerca sui due server SkyMP più grandi (Keizaal Online, SKY MP Brasil): client, server, login, caricamenti, crafting, level up, magie. In `team/david/ricerca_top2_server_skymp.md`. — david

## 2026-10-10
- `[setup]` Regole di collaborazione per più persone (D-020): creato `CLAUDE.md` (membri, identità git, branch + pull request, firma nei file condivisi, istruzioni per Claude) e le cartelle personali `team/david/` e `team/davide/`. Aggiornato il README (struttura e convenzione sui branch). — david

## 2026-10-09
- `[test]` Server SkyMP locale funzionante: dopo il fix della password di rete, il client ufficiale si collega al server locale e arriva alla creazione del personaggio (`specs/platform/skymp_spike.md` §2).
- `[doc]` Guide per il primo test online con Davide via Tailscale: `client_pack/SkyMP/test_online_host.md` (chi ospita) e `client_pack/SkyMP/test_online_ospite.md` (chi entra).

## 2026-10-07
- `[setup]` Sistemato l'avvio di SkyMP sul PC Windows di David. Skyrim riportato alla 1.6.1170; il gioco però partiva come amministratore (CEF codice 38, fermo sul caricamento). Cause: il launcher `SkyMP [1c3b345].exe` richiede sempre l'amministratore (manifest `requireAdministrator`) e `steam.exe`/`ModOrganizer.exe` hanno la spunta "Esegui come amministratore". Aggiunti:
  - `client_pack/Diagnostica/skymp_check.bat` (+ `.ps1`): controlla UAC, spunte "Esegui come amministratore", versione di Skyrim, aggiornamenti Steam, launcher SkyMP. Scrive `skymp_check_report.txt` (ignorato da git)
  - `client_pack/Diagnostica/skymp_fix.bat`: toglie la spunta "Esegui come amministratore" (solo utente corrente) da Steam, MO2 e Skyrim
  - `client_pack/SkyMP/avvia_skymp.bat` (+ `.ps1`): avvia `skse64_loader.exe` senza privilegi, dopo aver controllato versione 1.6.1170 e Steam non elevato. Il launcher ufficiale resta solo per installare/aggiornare
  - Dettagli in `specs/platform/skymp_spike.md` §1, problema 5

## 2026-09-27
- `[setup]` Creato `comms/`: messaggio settimanale del team + promemoria della riunione. Discord in automatico via GitHub Actions (`.github/workflows/discord_*.yml`, webhook nel secret `DISCORD_WEBHOOK_URL`), WhatsApp con un clic tramite link `wa.me`. Promemoria alle 12:00 (ora italiana) del giorno prima. Testato in locale con un webhook finto.
- `[doc]` T-003 ridotta all'essenziale (struttura di base SkyMP, collegamento, aggancio dei nostri `.esp`). T-002 Giacomo: ricognizione su Keizaal o Mereth al posto dell'aggiornamento del PC (in sospeso).


- `[doc]` Pulizia della documentazione. Voci da 2026-05-21 a 2026-09-25 ricostruite a posteriori dallo storico dei commit.
  - `DECISIONS.md`: il secondo "D-004" (versione SSE) spostato nello slot riservato **D-009**. Aggiornati i riferimenti in `DEV_SETUP.md` e `MODLIST.md`.
  - `DECISIONS.md`: registrata a posteriori la **D-018** (scope EmptyWorld v0.5 ridotto ai soli ACHR).
  - `MODS.md` assorbito in `MODLIST.md` come sezione *Profilo attivo `RPServer-Dev`* e poi rimosso. Chiarita la legenda 📥 (= scaricata, non per forza abilitata).
  - `STEP_0.md`: spuntate P1 e P2, P5 aggiornata alla v0.5, **P6 riaperta**.
  - Rimossa la copia duplicata di `fahdon_modlist_analisi.md` in `docs_for_players/`. Resta solo quella in root.
  - `.DS_Store` aggiunto a `.gitignore` e rimosso dall'indice.

- `[decision]` Aperta la **Priorità 0 "Decisione piattaforma STR vs SkyMP"** in `STEP_0.md`. Motivo: non ci sono prove pubbliche di STR usato stabilmente oltre 8 giocatori, mentre i server RP con premesse uguali alle nostre (Keizaal Online, Mereth Roleplay) usano SkyMP. Creati `specs/platform/` (piano di studio, template dello spike e della ricognizione) e `TASKS.md` (task settimanali).

---

## 2026-09-25

- `[doc]` `ROADMAP.md`: aggiunto lo **Step 7 — Hardening infrastruttura VPS** (Netbird + `ufw` limitato all'interfaccia `wt0`). Per ora solo un appunto, non pianificato.

---

## 2026-07-12

- `[doc]` `MODLIST.md`: **Survival Mode (CC) dichiarato non funzionante su STR**. STR blocca wait/sleep, ma in Survival il sonno è obbligatorio per smaltire l'exhaustion e salire di livello. Fame e freddo funzionerebbero. In futuro potrebbe servire una patch nostra.

## 2026-07-08

- `[doc]` Creata `specs/systems/mapping_system.md` v0.1.0 (bozza): studio di design del sistema di mapping. Contiene la constatazione chiave che **STR non ha scripting server-side**, quindi lo stato condiviso deve vivere in un backend esterno.

## 2026-07-07

- `[doc]` `docs_for_players/`: aggiunte due guide di setup STR per i giocatori, "Guida super stringata" e "Guida leggermente più approfondita".

---

## 2026-06-25

- `[mod]` Creata `RPServer_StaffTools` v1.0.0 (Staff only): menu MCM con noclip, velocità, teletrasporto, spawn di armi/libri/oggetti/creature, despawn e chat RP `/me` `/do` `/status`. Sorgente `RPServer_StaffTools_MCM.psc` + `MANIFEST.md` + `docs/SPEC.md`. **ESP ancora da generare** in CK.
- `[doc]` Aggiunta `fahdon_modlist_analisi.md`: analisi della modlist Fahdon come fonte di mod candidate.
- `[setup]` `MODLIST.md` ri-sincronizzata con la cartella `mods\` di MO2 (nuove mod scaricate: powerofthree's Tweaks e Papyrus Extender, Display Tweaks, SPID, fix vanilla, Simple Dual Sheath, Inconvenient Dungeons…). Open Cities segnata ❌ incompatibile con STR.

## 2026-06-24

- `[setup]` Documentato il profilo MO2 attivo `RPServer-Dev` (17 mod) nell'ex `MODS.md`, ora sezione di `MODLIST.md`.

## 2026-06-23

- `[setup]` `client_pack/Launcher/`: launcher `launch_skyrimrp.bat` v1.0 + `config.ini` (IP/porta del server STR, percorso MO2, profilo). Pre-configura STR e avvia Skyrim via MO2.

## 2026-06-22

- `[doc]` `docs_for_players/`: create FAQ, TROUBLESHOOTING, INSTALL_GUIDE, FIRST_LOGIN, SERVER_RULES, RP_GUIDE, CONTACTS. README aggiornato con la regola "aggiorna i docs per i giocatori a fine sessione".

## 2026-06-21

- `[mod]` `RPServer_EmptyWorld` **v0.5.0**: scope ridotto ai soli ACHR. Tolti `DisableQuests.pas` e la Fase 2 Papyrus, quindi niente più dipendenze runtime. Aggiornati PROCEDURA_BUILD, CHECKLIST e MANIFEST. Vedi D-018.

## 2026-06-15

- `[setup]` Together Reborn non funzionava più: reinstallazione delle mod collegate. Durante la pulizia è stata rimossa dal repo una copia di SKSE committata per errore (`skse64_2_02_06 - Copia/`).
- `[decision]` Versione SSE fissata a **1.6.1170**, SKSE **2.2.6** (oggi D-009). Aggiornato `DEV_SETUP.md`.

---

## 2026-05-23

- `[mod]` `RPServer_EmptyWorld`: aggiunto lo script `RPServer_EmptyWorld_PopulateQuestList.pas`, che popola la FormList delle quest da fermare. Aggiornata PROCEDURA_BUILD. *(Poi uscito dallo scope con la v0.5.)*

## 2026-05-21

- `[test]` **Prima build reale dell'`.esp` di EmptyWorld (v0.3)** sul fisso Windows: disabilitati solo ~2500 ACHR sui ~8500-9000 attesi. Causa: mancava la gestione degli ACHR piazzati tramite `LVLN`.
- `[mod]` `RPServer_EmptyWorld` **v0.4.0**: `DisableNPCs.pas` risolve ricorsivamente i `LVLN` e i template *Use Traits*. Fix dei master mancanti (`AddMasterIfMissing` + `SortMasters`). Vedi D-017.
- `[setup]` Primo merge Mac↔Windows risolto (modify/delete sugli script Pascal): workflow di sync verificato.

---

## 2026-05-18

- `[setup]` Installato e abilitato nel profilo MO2 `Admin` sul fisso del dev lo stack tecnico minimo della modlist: `Address Library for SKSE Plugins`, `Skyrim Together Reborn`, `Crash Logger SSE AE VR — PDB support`, `EngineFixes`, `Unofficial Skyrim Special Edition Patch (USSEP)`, `ConsoleUtilSSE NG`, `PapyrusUtil SE — Modders Scripting Utility Functions`, `SKSE64 Script`, `Open Cities Skyrim — Patches`. Confermati come presenti i tre DLC (HearthFires, Dragonborn, Dawnguard) e i Creation Club AE (`ccQDRSSE001-SurvivalMode`, `ccBGSSSE037-Curios`, `ccBGSSSE025-AdvDSGS`, `ccBGSSSE001-Fish`, `_ResourcePack`). Versioni esatte ancora da pinnare. Aggiornato `MODLIST.md` con nuova colonna *Install*, nuova sezione *Base game / DLC / Creation Club*, e flag 📥 sulle righe corrispondenti.

- `[doc]` `MODLIST.md`: aggiunta riga **Open Cities Skyrim — Patches** con flag ⚠️ "Da chiarire": le patches richiedono la mod base **Open Cities Skyrim** che **non è in modlist**. Va deciso se includere Open Cities (potenziali implicazioni STR sul worldspace condiviso) oppure rimuovere le patches dal profilo. Registrare la decisione in `DECISIONS.md` quando presa.

- `[doc]` `MODLIST.md`: chiuso il todo "ConsoleUtilSSE solo Staff" lato documentale, ma evidenziato che **oggi è abilitato nel profilo del dev (Admin)** — quando si genererà il pack Wabbajack Player andrà rimosso dal profilo Player.

---

## 2026-05-12

- `[mod]` `RPServer_EmptyWorld` bump a **v0.3.0**: aggiunte 19 race di mob dungeon a `RacesToDisable` — DraugrRace, DraugrSkeletonRace, SkeletonRace, DragonPriestRace, FalmerRace, DwarvenSpiderRace, DwarvenSphereRace, DwarvenCenturionRace, DwarvenBallistaRace, WispRace, WispmotherRace, FrostAtronachRace, FlameAtronachRace, StormAtronachRace, DLC2LurkerRace, DLC2SeekerRace, DLC2RieklingRace, DLC2RieklingChiefRace, DLC2AshSpawnRace, DLC1DeathHoundRace, DLC1GargoyleRace, DLC1ChaurusReaperRace, ChaurusReaperRace. Tutti i mob dei dungeon ora vengono *Initially Disabled*. Nel mondo restano: animali domestici + fauna pacifica + predatori selvatici naturali (lupi/orsi/sabrecat/troll/mammut/giganti/skeever/spider/hagraven) + fauna esotica (spriggan/horker/slaughterfish/chaurus base/ash hopper). Aggiornati WHITELIST, MANIFEST, CHECKLIST (test A11-A14, B7/B7b, B18-B26) di conseguenza.

- `[decision]` Aggiunta D-016 in `DECISIONS.md`: tutti i mob dei dungeon disabilitati. La nuova decisione supera D-010 sulla parte "mob dungeon mantenuti". Coerente con la richiesta del fondatore "togliere tutti i tipi di nemici, restano solo gli animali" (animali interpretati come categoria ampia: domestici + fauna pacifica + predatori naturali + fauna esotica).

- `[mod]` `RPServer_EmptyWorld` bump a **v0.2.0**: aggiunta `DragonRace` alla lista `RacesToDisable` dello script Pascal `DisableNPCs.pas`. Tutti i draghi vanilla (Alduin, Paarthurnax, Odahviing, Sahloknir, draghi su Word Walls e dragon mound, draghi del DLC Dragonborn) ora vengono *Initially Disabled*. I Dragon Priest restano attivi (sono `DragonPriestRace`, mob dungeon antropomorfi). Aggiornati MANIFEST, WHITELIST, CHECKLIST (test B15/B16/B18) di conseguenza.

- `[decision]` Aggiunta D-015 in `DECISIONS.md`: i draghi vengono disabilitati. La nuova decisione supera D-010 (whitelist con draghi mantenuti) e il conseguente di D-011 (drago senza anima) sui draghi, secondo la convenzione "le decisioni non si modificano, si superano".

- `[mod]` Creata la prima mod custom `RPServer_EmptyWorld` (v0.1.0 draft, .esp non ancora generato). Sorgenti committati in `custom_mods/RPServer_EmptyWorld/`:
  - `MANIFEST.md`
  - `source/RPServer_EmptyWorld_DisableNPCs.pas` (Pascal per xEdit, disabilita ACHR umanoidi)
  - `source/RPServer_EmptyWorld_DisableQuests.pas` (Pascal per xEdit, disabilita ~150-200 quest narrative)
  - `source/RPServer_EmptyWorldInit.psc` (Papyrus quest fallback runtime)
  - `source/RPServer_EmptyWorldPlayerAlias.psc` (Papyrus alias OnPlayerLoadGame)
  - `docs/PROCEDURA_BUILD.md` (guida operativa per il fisso Windows)
  - `docs/WHITELIST.md` (whitelist tecnica completa)
  - `tests/CHECKLIST.md` (test A statici + B singleplayer + C STR)

  La mod copre congiuntamente le priorità P5 e P6 dello `STEP_0.md` (vedi D-012). Build prevista sul fisso Windows quando l'ambiente dev sarà installato (`STEP_0.md` Priorità 4).

- `[decision]` Aggiornato `DECISIONS.md`:
  - D-010 chiusa: whitelist NoNPCs definita (tabula rasa lato umanoidi, fauna/creature/dungeon mob/draghi mantenuti, carrettieri esplicitamente esclusi).
  - D-011 nuova: livello di disattivazione del sistema Dragonborn = completa (opzione B).
  - D-012 nuova: unificazione `RPServer_NoNPCs` + disabilitazione quest in un'unica mod `RPServer_EmptyWorld`.
  - Le precedenti D-011 e D-012 placeholder (città RP e composizione dev) rinumerate a D-013 e D-014.

- `[doc]` Creato lo scheletro iniziale del repository: `README.md`, `VISION.md`, `STEP_0.md`, `DEV_SETUP.md`, `MODLIST.md`, `DECISIONS.md`, `IMPLEMENTED.md`, `ROADMAP.md`, `MANIFEST_TEMPLATE.md`. Create le cartelle `custom_mods/`, `configs/`, `specs/`, `client_pack/`, `docs_for_players/` con il loro README di indice. Contenuto basato sul documento di visione fornito dal fondatore e sulle conversazioni di progettazione del workflow.

- `[setup]` Repository GitHub `SkyrimRPServer` creato, privato. Clonato sul Mac in `/Users/david/SkyrimRPServer`. Cowork connesso alla cartella.

- `[decision]` Registrate in `DECISIONS.md` le prime 8 decisioni di design (D-001 → D-008) relative a workflow, architettura documentale, distribuzione, esclusioni di mod, versionamento, lingua.

---

## Pending / In attesa

Cose già iniziate o programmate ma non concluse:

*(aggiornato 2026-12-25)*

- ✅ ~~Build dell'`.esp` **v0.5** di `RPServer_EmptyWorld` e test A/B/C~~: non più necessari, mod archiviata (D-021, 2026-10-13)
- 🛠️ Generazione dell'ESP di `RPServer_StaffTools` in CK
- ✅ ~~Decisioni del fondatore: città RP, composizione del team dev, alternate start~~: D-013 e D-014 registrate il 2026-11-01; l'alternate start non serve con SkyMP (D-019, D-021)
- ⏳ Verificare in gioco che le quest vanilla restino inerti con SkyMP (STEP_0 P6)
- ✅ ~~Verifica di solidità di STR~~: chiusa con il passaggio a SkyMP (D-019, 2026-10-13)
- ⏳ Pulizia del profilo MO2: rimuovere *Wait Your Turn* (mod AI NPC) e verificare *VR Address Library* (probabilmente installata per errore)
- 🛠️ Restructure di Discord nelle 5 categorie pianificate *(stato da verificare)*
- ✅ ~~Setup di GitHub Desktop sul fisso Windows~~: fatto (merge del 2026-05-21)
- ✅ ~~Versione SSE~~: fissata (D-009)

---

## Milestone future (placeholder)

Sezioni che verranno popolate quando raggiunte:

### Step 0 completato
*(non ancora raggiunto)*

### Prima sessione di gioco multiplayer del team
*(non ancora raggiunto)*

### Prima release Wabbajack distribuita ai giocatori
*(non ancora raggiunto)*
