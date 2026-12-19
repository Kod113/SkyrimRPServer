# Task: dungeon e "reclamare un luogo" (Reborn RP)

**Stato: provato in gioco il 22/11/2026** (Claude, col personaggio admin sul PC di Davide). Funziona: comandi da console, banditi che attaccano dopo la roccia (corpo a corpo e arcieri), banditi senza bottino, cesta visibile e chiusa (Basilare), minigioco dello scasso, server che blocca la cesta chiusa e toglie i grimaldelli rotti, bottino della cesta che arriva nell'inventario, conquista con le due scritte e le 3 chiavi, porta chiusa (Difficile) senza chiave e aperta con la chiave, scasso della porta, `elmorotto_status` / `elmorotto_on`. Server `gm_v30`, `mappa-config.json` v15. Davide, 21/11/2026.

## Luce di Stendarr

È un **luogo noto**: l'icona si vede sempre sulla mappa, per tutti, come le capitali e le stalle. Non ha nemici, cesta né reward.
Il marcatore è `StendarrsBeaconMapMarkerREF` (1083992) ed è stato aggiunto a `capitali` in `mappa-config.json`.

## Valle dell'Elmo Rotto (grotta `BrokenHelmHollow`, feudo di Riften)

### Regole decise

1. **Mappa:** si scopre esplorando, come in Skyrim normale. Era già tra i luoghi tenuti (grotte di Riften) e la porta è aperta.
2. **Banditi:** IA di Skyrim. Restano calmi finché un giocatore non supera la **grande roccia** dell'entrata (punto `roccia`); da lì attaccano tutti.
   - **Atrio:** 3 banditi con spada e scudo d'acciaio + 1 **capo** con spada e scudo d'acciaio.
   - **Punti alti:** 4 **arcieri** con arco lungo e frecce di ferro.
   - **Vita** (come la modalità conquista, set d'acciaio): bandito circa 5 colpi di spada d'acciaio (come l'orco normale), capo circa 8 (come l'orco corazzato), arciere come il bandito.
   - **I banditi del dungeon non lasciano niente** (deciso il 22/11: la ricompensa è la cesta). I banditi delle ondate della conquista lasciano il bottino di Skyrim senza le armi date da noi.
3. **Cesta** al centro, **serratura Novizio** (semplice). Contenuto garantito al 100%:
   - 40-100 monete;
   - da 1 a 3 ingredienti comuni (fiori di montagna blu, rossi e viola, lavanda, cardo, grano, bacche di neve, cotone della tundra), da 1 a 5 dosi l'uno;
   - 1 faretra da 10 a 20 frecce, di ferro **o** d'acciaio;
   - da 1 a 5 porzioni di cibo (pane, mela, formaggio, cavolo, patata, porro, carota, carne di cervo cotta).

   Chi la scassina la apre per tutti fino al reset successivo.
4. **Reset una volta all'ora:** rinascono i banditi morti e la cesta si riempie e si richiude. Se ci sono giocatori dentro, il reset aspetta che escano. Durante la conquista il reset è **bloccato**.
5. **Uscita dalla grotta:** se tutti escono, i banditi tornano al loro posto a vita piena (contro gli abusi, come i giganti).

### Reclamare un luogo

| Momento | Cosa succede |
|---|---|
| Dungeon ripulito + **almeno 8 giocatori vivi** dentro | Parte la conquista (con 7 o meno non succede niente) |
| Minuto 5 | Scritta: **MODALITÀ CONQUISTA SI AVVIERÀ FRA 5 MINUTI** |
| Minuto 10 | Entrano dall'entrata **24 banditi** normali ("tornano a casa") |
| Minuto 20 | Entrano altri **24 banditi** |
| Uccisa l'ultima ondata | Scritta: **LA VALLE DELL'ELMO ROTTO È STATA CONQUISTATA, ORA È VOSTRA!** |
| 5 secondi dopo che sparisce la scritta | Scritta: *"Perlustrando il luogo, avete trovato ognuno di voi svariate chiavi: Queste chiavi aprono questo luogo e la cassa dentro di esso"* e **3 chiavi uguali** a ognuno dei presenti |

- **Pausa:** se i vivi scendono sotto 8 compare **CONQUISTA SOSPESA** e il tempo si ferma. Se tornano 8 entro 2 minuti la conquista riprende (**LA CONQUISTA RIPRENDE**); altrimenti si annulla (**CONQUISTA ANNULLATA**) e i banditi delle ondate spariscono.
- **Dopo la conquista:**
  - gli spawn sono spenti **per sempre** (anche dopo i riavvii del server);
  - la **porta** ha una serratura **Esperto**: si entra con la chiave o con uno scasso riuscito, che fa passare per 5 minuti;
  - la **cesta** diventa il **deposito di gilda**, con serratura **Adepto**: si apre con la chiave, oppure il ladro la scassina. Il contenuto viene salvato ogni 30 secondi in `dungeon-stato.json` e torna anche dopo un riavvio.
- **Le chiavi** si possono passare ad altri giocatori: chi le ha, entra.

### Comandi (console, tasto `\`, solo admin)

| Comando | Cosa fa |
|---|---|
| `elmorotto_status` | Scrive in console `elmorotto: on` (ancora attivo) oppure `elmorotto: off` (conquistato) |
| `elmorotto_on` | Riattiva il dungeon: spawn accesi, cesta rifatta, porta senza serratura, chiavi vecchie tolte a tutti i personaggi |
| `elmorotto_vai` | Ti porta all'entrata, dentro la grotta |
| `elmorotto_reset` | Reset subito (banditi e cesta) |
| `elmorotto_test` | **Prova:** uccide i banditi e avvia la conquista con **1 solo giocatore** (tempi veri: 5, 10 e 20 minuti) |
| `elmorotto_test_veloce` | Come sopra ma coi tempi divisi per 10: scritta a 30 s, ondate a 1 e 2 minuti |
| `elmorotto_conquista` | **Prova:** conquista subito (per vedere le scritte e le chiavi) |
| `elmorotto_punti` | Elenca i punti di spawn |
| `elmorotto_vai_cesta` | Prova: ti mette sopra la cesta (poi guardi in basso) |
| `elmorotto_grimaldelli` | Prova: 10 grimaldelli |
| `elmorotto_dai_chiavi` / `elmorotto_togli_chiavi` | Prova: dà o toglie le 3 chiavi del dungeon |
| `elmorotto_qui_<punto>` | Salva il punto **dove sei**. I punti sono: `entrata`, `roccia`, `capo`, `bandito1`, `bandito2`, `bandito3`, `arciere1`…`arciere4` e `cesta` (crea una cesta nuova lì) |

### Come è fatto

| Parte | Dove | Cosa fa |
|---|---|---|
| `gamemode.js` → sezione `DUNGEON [gm_v30]` | server | Tutto il sistema: spawn, reset, conquista, chiavi, porta e cesta (anche il server rifiuta l'apertura senza chiave/scasso) |
| `dungeon-elmorotto-esm.json` | server (creato da solo) | Letto da Skyrim.esm al primo avvio: cella, porta esterna, punto d'arrivo dentro, banditi e cesta originali |
| `dungeon-elmorotto.json` | server (creato da solo) | Punti di spawn: all'inizio sono **gli stessi posti dei banditi di Skyrim** in questa grotta; si cambiano con `elmorotto_qui_<punto>` |
| `dungeon-stato.json` | server | Conquistato sì/no, deposito di gilda, banditi da togliere al riavvio |
| Codice nel gioco (proprietà `rbDung`) | mandato dal server | Tiene accesa e al suo posto la cesta, mette le serrature (cesta e porta) e risponde nella console. **Non serve cambiare `skymp5-client.js`**; il gioco lo riceve quando un giocatore si collega |
| Comandi `elmorotto_` | pacchetto `rbDbg` (righe della console) | Come i comandi `trasforma_` |
| Scasso | sistema dei forzieri dei giganti | La cesta/porta viene aggiunta all'elenco `rbGigForzieri` solo per chi non ha chiave o permesso; il minigioco manda `rbGigScasso`/`rbGigAperto`, che il dungeon intercetta |
| IA | client già esistente (`rbFauna`) | Stesso sistema di giganti e animali: calmi prima della roccia, poi attaccano il giocatore più vicino |

Test automatici (file `autotest-cmd.txt`): `dungeon stato`, `dungeon esm` (rilegge Skyrim.esm), `dungeon finti 8` (8 giocatori finti dentro), `dungeon finti 8 morti`, `dungeon ripulisci` (uccide i banditi), `dungeon prova` (conquista con 8 finti e tempi divisi per 10), `dungeon on` (riattiva), `dungeon reset`.

### Punti scelti (dalla mappa vera della grotta, `BrokenHelmHollow01`)

| Punto | Dove |
|---|---|
| Entrata | Punto d'arrivo dalla porta esterna (89455) |
| Roccia | Subito dopo i massi dell'entrata, dove Skyrim fa parlare i banditi |
| 3 banditi + capo | Atrio (foto 1): accampamento con la pentola, i giacigli e il falò |
| Arcieri 1-2 | Piattaforma alta con le lanterne appese (foto 2) |
| Arcieri 3-4 | Sporgenza rocciosa sopra l'accampamento (foto 3) |
| Cesta | Atrio, dietro i giacigli (300, 2235, 362): cesta creata dal server |

### Problemi trovati e risolti nella prova in gioco (22/11)

1. I comandi `elmorotto_` non arrivavano: ora passano dalle righe della console (`rbDbg`).
2. La cesta del capo di Skyrim nel gioco è **spenta** dal sistema che nasconde gli oggetti: sostituita da una cesta creata dal server, che il gioco accende e tiene nel punto giusto.
3. Le ceste e le porte gestite dal server non aprivano il minigioco (SkyMP blocca l'attivazione): ora usano lo stesso sistema dei forzieri dei giganti.
4. Negli avvisi in alto a sinistra la "è" esce come una lettera russa: scritto "e'".
5. Il nome della cella va scritto `152b0:Skyrim.esm` (con la maiuscola), altrimenti i banditi non nascono.

### Da controllare ancora

1. **Punti dei banditi:** se non sono dove li vuoi (foto 1, 2 e 3), vai sul posto e scrivi `elmorotto_qui_bandito1`, `elmorotto_qui_arciere1` ecc.
2. **La roccia:** mettiti appena dopo la grande roccia e scrivi `elmorotto_qui_roccia`.
3. **Vita dei banditi:** la vita di base dei banditi di Skyrim è stimata (225, come gli orchi). Se servono più o meno colpi del previsto si ritocca guardando le righe `[VITA]` di `npc-log.txt`.
4. **Nome della chiave:** nell'inventario si chiama "Chiave della Valle dell'Elmo Rotto", ma nell'avviso di quando la ricevi compare il nome originale ("Chiave della prigione di Forte Sungard"). Skyrim non ha chiavi con un nome generico; per un nome perfetto ovunque serve una chiave nuova in un file .esp del server (Creation Kit).
5. **Scasso riuscito a mano:** provato il minigioco vero (si apre, i grimaldelli si rompono e il server li toglie), ma l'apertura riuscita è stata simulata dal server: col mouse remoto non si riesce a trovare il punto giusto.
6. **Combattimento con 8 giocatori veri e pausa della conquista:** provati sul server con giocatori finti, non ancora con persone vere.
7. **Gli oggetti hanno nomi inglesi** ("Iron Arrow", "Bread", "Chest", "Broken Helm Hollow"): vale per tutto il server, non solo per il dungeon.

## Correzioni del 23/11/2026 (dopo la prova di Davide)

| # | Problema | Causa | Correzione |
|---|---|---|---|
| 1 | Entrando e uscendo, i banditi restavano fermi all'entrata e non attaccavano | Il "ritorno a casa a piedi" del gioco li portava verso l'uscita invece che al loro posto | Finché sono calmi, il gioco li **rimette al loro punto di spawn**; quando nella grotta non c'è nessuno il server li rifà nuovi al loro punto (i morti restano morti fino al reset dell'ora) |
| 2 | Arcieri a mani nude | Usavano il bandito "da mischia" di Skyrim | Ora sono `EncBandit02MissileNordM` (0x37C05), bandito arciere di Skyrim: arco lungo in mano (controllato in gioco) |
| 3 | Morivano con un colpo | 1) era acceso il **godmod** (danno 999) e/o lo **spadone daedrico** (uccide sempre); 2) la vita base dei banditi era stimata 225 come l'orco | Vita base vera letta da Skyrim.esm: bandito 65 (Nord 50 + 15), capo 175 (50 + 125); l'orco è 225 (50 + 175). Ora servono gli stessi colpi degli orchi (circa 5 di spada d'acciaio, capo circa 8). Danno: stesse armi d'acciaio degli orchi |
| 4 | Nomi in inglese | Nel gioco i nomi di oggetti e luoghi sono inglesi, il menu è italiano | **Da fare sul gioco** (file dei testi di Skyrim), non sul server |
| 5 | Loot della cesta | Gli ID sono giusti (controllati su Skyrim.esm) | Da rivedere con uno screenshot di cosa si vede aprendo la cesta |
| 6 | Prova della conquista | — | `elmorotto_minimo_<n>` (giocatori necessari, normale 8) e `elmorotto_veloce` (tempi /10 durante una conquista). Provata con 1 giocatore: avviso, 2 ondate, sospesa/fallita, conquistata, scritta delle chiavi, 3 chiavi |

Altro: scritta **CONQUISTA FALLITA** (prima "annullata"); cadaveri dei banditi del dungeon vuoti (controllato); comando `elmorotto_sonda` (il gioco scrive vita, livello, armi e posizione di ogni bandito).

## Modifiche del 24/11/2026

- **Arcieri**: nel gioco non avevano frecce (il server sì, ma il gioco usa l'equipaggiamento di Skyrim). Ora il gioco dà 40 frecce di ferro a ogni arciere: provato, tirano (le frecce arrivano addosso al giocatore). Arcieri tenuti.
- **Bersagli**: ogni bandito punta il giocatore più vicino e lo tiene; se quel giocatore si allontana (oltre 1500) e un altro è più vicino, cambia e tiene il nuovo; a pari distanza (entro 50) sceglie a caso. Il server lo manda al gioco (campo 7 di rbFauna).
- **Tutti fuori dal dungeon**: i banditi vivi rinascono al loro punto a vita piena (provato: "banditi rifatti al loro punto di spawn").
- **Loot della cesta prima della conquista** (100%): arco da caccia, 10 frecce d'acciaio, 40-100 monete, 1 pezzo a caso del set d'acciaio (scudo, spadone, spada, martello, ascione, ascia, elmo, stivali, guanti, armatura), 1-5 cibi. 30%: 1-5 ferro grezzo, o 1-2 lingotti di ferro, o 1 lingotto d'acciaio. 10%: ametista o lingotto d'oricalco.
- **Cesta dopo la conquista**: vuota (provato in gioco), è il deposito della gilda.
- **Cesta scassinata**: prima il gioco mostrava una cesta "finta" con roba a caso (lana, caraffe): ora la serratura non si richiude durante lo scasso, la cesta finta si chiude e si riapre quella del server. Riaprendola si vede il loot giusto (provato).
- **Conquista che partiva da sola** dopo `elmorotto_on`: corretto. `elmorotto_on` e `elmorotto_reset` fermano anche una conquista in corso.
- **Tempi di prova**: `elmorotto_tempi_prova` (avviso al minuto 2, ondate al 3 e al 4) / `elmorotto_tempi_normali`.
- **Scritta di lore** (24/11): chi entra nel dungeon (non conquistato e solo se ci sono banditi vivi, non nel periodo del reset) vede per 6 secondi "[Lore] Si sentono passi e voci... Forse non siete soli". Una volta per ingresso: esci e rientri, la rivedi.
- Comando `evoca_arcodaedrico_1`: arco daedrico + 100 frecce daedriche (prove di arceria).
- **Inizio conquista** (24/11): al posto dell'avviso agli admin "un gruppo sta reclamando il luogo", chi e' dentro vede "[Lore] Un bandito prima di morire, lancia un incantesimo. Sembrerebbe un incantesimo di richiamo".

## Scene definitive della conquista (24/11/2026, decise da Davide) — script riusabile per altri dungeon

1. **Ingresso**: chi è DENTRO vede per 6 s "[Lore] Udite rumori di passi e voci... Non siete soli!" — solo se nel dungeon ci sono banditi vivi.
2. **Condizione**: la conquista parte SOLO nel momento in cui muore l'ultimo bandito iniziale, se in quel momento dentro ci sono almeno 8 giocatori vivi. Se li uccide un gruppo più piccolo (es. 4), il dungeon resta vuoto e spento fino al prossimo spawn (ogni ora): chi entra dopo (anche in 8) non vede scritte e la conquista non parte.
3. **Timeline** (dalla morte dell'ultimo bandito): +10 s "[Lore] Nell'esalare il suo ultimo respiro, uno dei banditi lancia un incantesimo.. Sembrerebbe un incantesimo di richiamo" (6 s); 5 s dopo "[Lore] Dall'entrata, udite il rumore di spade sguainate e urla di rabbia" (6 s); 10 s dopo "[OOC] MODALITA' CONQUISTA AVVIATA: SCENA A RISCHIO PERMADEATH" (6 s); 30 s dopo UNA ondata di 24 banditi dall'entrata.
4. **Finali**: tutti a terra → "[OOC] Modalità conquista FALLITA: tutti i guerrieri sono caduti"; tutti fuori dal dungeon (5 s) → "[OOC] Modalità conquista ANNULLATA" (arriva anche a chi è uscito). In entrambi i casi il dungeon resta spento fino al prossimo spawn. Uccisi i 24 → "[OOC] Modalità conquista COMPLETATA" (6 s), 5 s dopo "[Lore] Frugando fra i cadaveri e all'interno della grotta, trovate svariate chiavi" + 3 chiavi a chi è dentro. Dungeon off.
5. Tolti: avviso al minuto 5, 2 ondate, pausa sotto gli 8 giocatori, comandi elmorotto_tempi_*.
6. Chiavi: oggetti normali, si possono gettare/dare (SkyMP ha il servizio DropItem). Cesta dopo la conquista: vuota, non viene mai riempita dal server; il contenuto messo dai giocatori viene salvato (deposito gilda, anche dopo i riavvii).
7. Prova automatica: autotest `dungeon scene` (giocatori finti, tempi veri, ~4,5 min): 18/18 PASS il 24/11.

## Comandi staff corti (24/11/2026) — console, solo admin
- `godmod_on` / `godmod_off`: accende / spegne la godmod.
- `set_player_N` (es. `set_player_8`): per le prove, quando muore l'ultimo bandito conta N giocatori dentro (1-7 = solo loot, 8 = parte la conquista). `set_player_0` = conta i giocatori veri.
- `reset_dungeon_1`: rispawn subito di banditi e cesta (senza aspettare l'ora); se c'è una conquista in corso la annulla. Se il luogo è conquistato non fa nulla (usare reset_all_1).
- `reset_all_1`: annulla la conquista e riporta tutto come all'inizio (chiavi tolte, porta senza serratura, banditi e cesta nuovi).
Provati via autotest `dungeon console ...` il 24/11: tutti OK.

## 24/11 pomeriggio: comandi e banditi che non attaccavano

**Banditi che "ti fissano" (RISOLTO, provato in gioco):** prima della roccia il sistema fauna mette l'Aggressione a 0 per tenerli calmi; dopo la roccia nessuno la rimetteva su, quindi entravano in combattimento e ne uscivano subito. Ora il codice del dungeon (proprieta' rbDung) dopo la roccia rimette Aggressione 1 e Sicurezza 4 e, se un bandito non combatte, lo manda all'attacco del giocatore. Prova: entrato da `elmorotto_vai`, superata la roccia, i banditi sono arrivati e hanno colpito di continuo (log [VITA] ogni 3-4 s).

**reset_dungeon_1 / reset_all_1:** ora rifanno TUTTI e 8 i banditi (anche quelli vivi feriti o spostati), nuovi al loro posto e calmi; prima diceva "rinascono 0".

**Comandi corti che smettevano di funzionare:** il client `skymp5-client.js` manda al server le righe della console ('Script command ... not found') solo per le prime 20 righe della sessione (`__rbDbgN < 20`). Dopo ~20 comandi sbagliati / evoca_ i comandi non arrivavano piu'.
- Provato a bypassare dal server (event source con sp.on, aggancio dei comandi con findConsoleCommand/execute): NON funziona, il gioco risponde "Trying to add hook inside hook context" (il codice mandato dal server gira dentro l'evento update).
- Soluzione: nel client, le righe dei comandi del dungeon/mostri passano sempre (`skymp-server/skymp5-client.js`, riga del pacchetto rbDbg). Copiato in `Skyrim Special Edition 1.7.104 BACKUP\Data\Platform\Plugins\` (backup: skymp5-client.js.bak-pre-comandi). Provato: dopo 22 comandi a vuoto set_player_8, reset_all_1, reset_dungeon_1, godmod_off funzionano. Va dato anche agli altri admin.
- Comandi (solo admin): `godmod_on`, `godmod_off`, `set_player_N` (0 = spento, 1-7 solo loot, 8 = conquista), `reset_dungeon_1`, `reset_all_1`.

## 25-27/11: chiavi, cesta, banditi della conquista

**Conquista con meno di 8 giocatori (risolto):** nel file `dungeon-elmorotto.json` era rimasto `minGiocatori: 1` dalle prove. Ora il minimo e' fisso a 8 nel codice; per le prove si usa solo `set_player_N`.

**set_player_N:** simula davvero N giocatori in tutto (tu + N-1 simulati): stanno con te, sono vivi finche' sei vivo tu, escono quando esci tu. In console, entrando, compare quanti sono.

**Chiavi (provato in gioco 27/11):** in Skyrim le chiavi vere (tipo "chiave") non si possono gettare: regola fissa del gioco. Quelle che in Skyrim si gettano (artigli di drago, chiavi-teschio) sono oggetti "varie". Ora la chiave del dungeon e' un oggetto "varie" (0xAADB6, nel gioco il teschio di Saerek di Ragnvald, fuori dai nostri feudi) a cui il client da' il modello della chiave (`Clutter\Key01.nif`) e il nome "Chiave della Valle dell'Elmo Rotto". Sta in Inventario -> Varie. Si getta con R come qualsiasi oggetto (anche piu' di una), il server la mette a terra per tutti; chi la raccoglie con E la riceve. Apre porta e cesta come prima (il controllo lo fa il server). Le chiavi vecchie (Forte Sungard) vengono cambiate da sole. Codice: client `skymp5-client.js` (RB-DUNGEON 27/11 b: modello+nome, containerChanged -> rbDungDrop), server `__rbDungDrop`, `ST.chiaviTerra`, raccolta in `mp.onActivate`. Per i prossimi dungeon: stesso trucco con un altro oggetto "varie" che nel nostro mondo non si trova.

**Cesta (provato in gioco 27/11 con 3 giocatori):** il primo scasso mostrava il loot vecchio perche' il gioco teneva il contenuto di prima del reset. Ora quando qualcuno prova ad aprirla e quando la scassina, il server rimanda il contenuto (vuoto e poi pieno, 150 ms). Prova: scasso riuscito -> alla prima apertura il loot giusto (arco da caccia, 10 frecce d'acciaio, oro, spada d'acciaio, 5 cibi). Anche la cesta invisibile: se il modello non e' caricato il gioco la spegne e la riaccende.

**Banditi della conquista (provato 27/11, giocatore fermo nella sala grande):** nascono tutti all'entrata, uno ogni 1,2 s, a gruppi di 8. Il gioco li riceve subito con "vanno all'entrata": se il gioco ne mostra uno fuori posto (davanti al giocatore) lo tiene invisibile e lo porta all'entrata. Se un bandito e' in combattimento ma fermo per 6 s lo rimanda all'attacco; se resta fermo all'entrata per 20 s il server lo sposta alla roccia (fuori vista dalla sala). Prova: in 2 minuti tutti e 24 arrivati sul giocatore (distanza mediana 300), nessuno nato davanti al giocatore.

## 27/11 sera — cesta visibile e chiavi a terra

- **Cesta invisibile con set_player < 8 (risolto, provato in gioco):** SkyMP crea la cesta *spenta* e la sposta dopo. Il codice nel gioco (OWNER_JS) la toccava subito (enable/setPosition) e la lasciava spenta. Ora aspetta **6 secondi** dalla prima volta che la vede, poi la accende e la mette al suo posto. Provato con `set_player_3`: la cesta si vede.
- **Chiavi a terra spariscono a ogni riavvio:** le chiavi gettate vengono segnate in `ST.chiaviTerra`. Al caricamento del gamemode (5 s dopo) il server fa Disable + Delete di tutte e svuota la lista. Nel log: `riavvio: tolte N/M chiavi rimaste a terra`.
- Nota: vale solo per le **chiavi del dungeon**. Gli altri oggetti gettati dai giocatori non sono tracciati.

## 04/12 — chiavi: niente più chiavi a terra, si scambiano
- Le chiavi lasciate a terra non si vedevano: il gioco creava la copia del server in un punto sbagliato e senza immagine. Dopo diverse prove, con Davide abbiamo deciso di **non permettere più di gettarle**: se ci provi, il server te la ridà con il messaggio "Le chiavi non si possono lasciare a terra: per darle a un altro giocatore usa scambio_ID".
- Per passarle a un altro giocatore c'è lo **scambio fra giocatori** (`scambio_ID`): vedi `scambio-fra-giocatori.md`. Provato: la chiave passa al giocatore finto.
- **Chiave messa nella cesta che spariva:** la causa era nel registro del server ("Source inventory doesn't have enough 0xaadb6"). Il server dava alla chiave un nome scritto a parte e il gioco no, quindi il server non la riconosceva. Ora il server non scrive più il nome (lo mette il gioco sul tipo di oggetto). Da riprovare in gioco: chiave dentro la cesta dopo la conquista, chiudi, riapri.
- Le chiavi rimaste a terra da prima spariscono a ogni riavvio del server.
- Tolte le scritte di prova dalla console ([DUNGEON] ..., [DGKEY]). Le risposte ai comandi restano, solo in console.
