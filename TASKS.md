# TASKS — Task del team

> **Come funziona:** ognuno ha **una task piccola tra una riunione e l'altra**, con una consegna chiara. Le task vengono assegnate di persona. Questo file è lo **storico scritto** di cosa è stato assegnato e consegnato, riunione per riunione. Le riunioni non hanno una cadenza fissa: in ognuna si guarda cosa è stato chiuso, si raccolgono le idee nuove e si decidono le task fino alla riunione successiva.
>
> **Regola:** una task va **portata a termine**. Se non si chiude, in riunione si dice perché e si fissa una nuova data.
>
> **Priorità:** 🔴 alta (blocca altro lavoro) · 🟡 media · 🟢 bassa

---

## Dalla riunione di sabato 5 dicembre 2026

Riassunto e trascrizione: `riunioni/2026-12-05/`. Priorità: **testare quello che c'è** prima di aggiungere cose; obiettivo di massima one shot da marzo. In riunione non sono state assegnate task nuove: lo stato di T-009, T-010, T-011 e T-013 è aggiornato qui sotto. Proposte da trasformare in task nel riassunto (sezioni "Idee emerse" e "Questioni aperte"). Prossima riunione: data da fissare.

---

## Task di Giacomo (Discord 💡・proposte, post "TASK DA FARE", 13 dicembre 2026)

Confrontate il 24/12 (david) con il documento di Alessio "Atronach RP: novità e correzioni" (15/12, Discord 💬・feedback-test) e con il codice su `main`. Sigle: **P-** = proposta. Le correzioni non ancora provate in gioco valgono come fatte (✅) finché non creano problemi.

| # | Cosa | Priorità | Stato |
|---|---|---|---|
| P-01 | **Niente animali nei forti** (tutti) | 🟡 Media | ✅ Corretto il 24/12 (david), da provare: dal 9/12 erano protetti i forti sulla mappa (S-06), ora anche quelli tolti dalla mappa |
| P-02 | **Animali che nascono insieme nello stesso punto** (es. 3 tigri) | 🔴 Alta | ✅ Corretto il 24/12 (david), da provare: al riavvio gli animali vecchi non venivano tolti tutti e i nuovi nascevano sopra; due cicli di nascite vicini creavano doppioni |
| P-03 | **Meno creature o nascite distanziate**, se serve dopo P-02 | 🟢 Bassa | ⏳ Da decidere dopo aver riprovato: senza doppioni c'è un animale per punto (3 solo per i branchi di lupi) |
| P-04 | *Nascondi*: riaprendo F8 spariva un altro oggetto | 🔴 Alta | ✅ Corretto da Alessio (13–15/12) |
| P-05 | *Nascondi* solo per gli oggetti di scena, non per le strutture | 🔴 Alta | ✅ Corretto da Alessio (13/12) |
| P-06 | *Nascondi* visto da un giocatore e non dall'altro | 🟡 Media | 🔄 Da riprovare in due con il launcher 0.4.5: gli oggetti della mappa li nasconde il gioco di ognuno, chi ha un client vecchio li vede ancora |
| P-07 | Oggetti aggiunti che chi li piazza attraversa (scaletta) | 🔴 Alta | ✅ Corretto da Alessio (13/12): la collisione segue lo spostamento |
| P-08 | Togliere **"E Parla"** tra giocatori | 🟢 Bassa | ⏳ Aperta: la prova di Alessio (0.4.5) faceva crashare Skyrim ed è stata tolta. Serve un'altra strada, da provare in gioco |
| P-09 | *Domanda:* cancellare elementi in gioco crea problemi? | — | ✅ Risposta: no, gli oggetti della mappa si nascondono e si possono rimettere (scheda *Modifiche*); strutture, marcatori e trigger sono protetti |
| P-10 | **Contenitori** a mezz'aria e difficili da aprire con E | 🔴 Alta | ✅ Corretto da Alessio (15/12) |
| P-11 | **Porte aggiunte** che rompono il gioco e non si aprono | 🟡 Media | 🔄 In parte (Alessio, 13/12): non spengono più il server, ma restano decorazioni (limite di SkyMP). Quelle originali funzionano |
| P-12 | **Togliere dall'elenco F8:** Nonavcut, Deco appeso braciere (Markarth) 01, Pozzanghera, Fiume, Acqua, vene, Supporto pugnale | 🟡 Media | ✅ Fatto il 24/12 (david), da provare: elenco `catalogo_escludi` in `creation-kit.json` |

**Da provare in due (dal documento di Alessio):** apertura con la chiave (E) e chiusura (L); chi non ha la chiave resta fuori e lo scasso apre per 5 minuti; avviso di scasso al proprietario; copia della chiave, e chiavi vecchie che non aprono dopo un cambio di proprietario.

---

## Segnalazioni dai test di Giacomo (Discord #test-e-idee-server, 5–6 dicembre 2026)

Appunti dei test in gioco di Giacomo, riordinati per area (aggiunti il 9/12 da david). Non sono ancora task assegnate: le assegnazioni si decidono in riunione. Gli screenshot con le posizioni restano nel canale Discord. Sigle: **S-** = segnalazione. Correzioni del 9/12 e cosa c'era già: `team/david/correzioni-test/README.md`. Le correzioni non ancora provate in gioco valgono come fatte (✅) finché non creano problemi in gioco (19/12, david).

### Accampamenti dei giganti (area di Davide, `team/davide/accampamenti-giganti.md`)

| # | Cosa | Dove | Priorità | Stato |
|---|---|---|---|---|
| S-01 | **Loot dei forzieri diverso tra giocatori:** due giocatori aprono lo stesso forziere e vedono oggetti diversi | Tutti gli accampamenti | 🔴 Alta | ✅ Corretto il 9/12 (david), da provare in gioco: dopo lo scasso il forziere lo apre il server |
| S-02 | **I forzieri non compaiono** dopo aver sconfitto tutti i giganti e i mammut | Accampamento "Crudle Crush Rock" (nome in gioco) | 🔴 Alta | ✅ Corretto il 9/12 (david), da provare: forzieri mancanti ricreati |
| S-03 | **Oggetti che volano** negli accampamenti; da sistemare anche una roccia e il focolare | Tutti; roccia e focolare all'accampamento "Luce di Althar" (nome in gioco) | 🟡 Media | ✅ Corretto il 9/12 (david), da provare: 40 oggetti stavano ~4 m sopra il terreno |
| S-04 | **Messaggio a fine accampamento** (es. "Campo liberato") ed eventualmente un indicatore che mostri dove sono i forzieri | Tutti gli accampamenti | 🟢 Bassa | ✅ Fatto il 9/12 (david): messaggio con distanza e direzione dei forzieri |
| S-05 | **Estetica degli accampamenti:** arricchirli con più elementi | Tutti gli accampamenti | 🟢 Bassa | ✅ Fatto il 9/12 (david): 8 decorazioni in più per accampamento (fieno, spiedi, mortaio, ossa), da vedere in gioco |

### Spawn di animali e piante (animali: Davide · piante: David, T-008)

| # | Cosa | Dove | Priorità | Stato |
|---|---|---|---|---|
| S-06 | **Animali che nascono nei luoghi d'interesse:** orso, tigre dai denti a sciabola e cervo. Mappare questi casi e spostare i punti di spawn | Darkwater Crossing, Fort Amol | 🟡 Media | ✅ Corretto il 9/12 (david), da provare: punti animali vicino a città, paesi, insediamenti, forti, miniere, stalle, torri, fortezze, baracche e moli scartati; un animale che ci entra torna al suo punto |
| S-07 | **Bug tra animale predatore e animale preda** | — | 🟡 Media | ✅ Già fatto da Davide il 20/11 (client `[RB-NOLOTTE]`, su `main`): gli animali del sistema non si attaccano tra loro |
| S-08 | **Piante:** più piante contemporanee nella stessa area di spawn e durata più lunga prima che spariscano | Aree degli ingredienti | 🟡 Media | ✅ Fatto il 9/12 (david), da provare: il modulo delle piante non era caricato nella gamemode (ora sì, anche dal launcher); piante da 868 a 1.318, rinascita 20 / 40 / 120 minuti (comuni / non comuni / rare) |

### Mondo e luoghi

| # | Cosa | Dove | Priorità | Stato |
|---|---|---|---|---|
| S-09 | **Cartelli direzionali:** mappare e togliere o modificare | Tutta la mappa | 🟡 Media | ✅ Rimossi da Alessio (9/12, risposta su Discord) |
| S-10 | **Oggetti raccoglibili e cadaveri già presenti** negli edifici: controllarli e toglierli, se possibile | Fort Amol (esempio) | 🟡 Media | ✅ Cadaveri spenti dal 9/12 (david), da provare. Gli oggetti sciolti li nasconde già il client; i rimasti con il Creation Kit (F8) |
| S-11 | **Oggetti sospesi in aria dentro gli edifici** | Palazzo dei Re, Windhelm (esempio) | 🟡 Media | ✅ Corretto il 9/12 (david), da provare: negli interni si spengono gli oggetti piccoli rimasti sospesi sopra i contenitori nascosti (comodini, credenze) |
| S-12 | **Modificare parti di edifici esistenti:** capire se si può (es. Fort Amol occupato, con una porta d'ingresso che si apre e si chiude). Vicino all'idea dello strumento per posizionare modelli (riunione del 5/12) | Fort Amol (esempio) | 🟢 Bassa | ✅ Possibile con il Creation Kit (F8): parti di edifici spostate o nascoste, porte aggiunte |
| S-13 | **Togliere suoni particolari**, es. l'effetto sonoro dei muri delle parole (muro degli urli) | — | 🟢 Bassa | ✅ Fatto il 9/12 (david), da provare: il server cerca in Skyrim.esm attivatori e suoni dei muri delle parole e il client li spegne (log `[SUONI]`) |
| S-14 | **Cavalcature:** provarle in gioco | — | 🟡 Media | ❌ Non fattibile nella gamemode: SkyMP non gestisce le cavalcature (`specs/platform/skymp_funzionalita.md`, riunione del 29/10) |

### Strumenti per gli admin (area di Alessio, `team/alessio/mod-menu/`)

| # | Cosa | Priorità | Stato |
|---|---|---|---|
| S-15 | **Teletrasporto su un punto di spawn preciso** (pianta, creatura, animale). Oggi la mappa del menu F7 teletrasporta con un clic, ma non mostra i punti di spawn | 🟡 Media | ✅ Fatto il 9/12 (david): comando admin `evoca_vai_<animale o ingrediente>_<N>` (es. `evoca_vai_cervo_3`, `evoca_vai_lavender_1`; con 0 dice quanti punti ci sono) |
| S-16 | **Comando per teletrasportare un giocatore in un luogo** (es. `tp_giocatore_<ID>`). Oggi esistono solo `richiama_<numero>` e *Porta qui*, che lo portano dall'admin | 🟡 Media | ✅ Chiusa (19/12, david) |

---

## Dalla riunione di sabato 21 novembre 2026

Riassunto e trascrizione: `riunioni/2026-11-21/`. Priorità: **rendere tutti operativi** (materiale per lavorare e provare in gioco). Prossima riunione entro due settimane.

| # | Chi | Task | Priorità | Consegna | Stato |
|---|---|---|---|---|---|
| T-008 | David | **Zone degli ingredienti:** dove nasce ogni ingrediente, con una lore (es. funghi in caverne buie e umide vicino all'acqua). Lontano da forti degli orchi, accampamenti dei giganti e miniere (in sospeso per l'economia di Davide). Rare e leggendarie: luoghi da scoprire giocando. | 🔴 Alta | Proposta in `team/david/`, poi sul Discord | ✅ Fatta (27/11), chiusa il 25/12 (david), da provare in gioco: `team/david/spawn_ingredienti.md`, 234 punti in `db/ingredient_spawns.json`, mappe in `team/david/mappe-ingredienti/`, modulo per il server in `team/david/ingredienti-spawn/`. Dal 9/12 la gamemode lo carica da sola e il launcher lo scarica come modulo (S-08) |
| T-009 | David | **Launcher più automatico.** | 🟡 Media | Launcher aggiornato su un branch `david/…` | ✅ Fatta: il launcher Atronach RP (0.4.5 su `main`, 15/12) si aggiorna da solo da GitHub e lo usa tutto il team (19/12, david) |
| T-010 | David + Giacomo | **Giacomo operativo:** SkyMP installato e nostra gamemode avviata sul PC di Giacomo, così può giocare e fare da tester (anche in chiamata con condivisione schermo). | 🔴 Alta | Giacomo entra nel suo server; i test vanno in un diario in `team/giacomo/` | ✅ Fatta (5/12), chiusa il 25/12 (david): Giacomo è entrato in gioco con la nostra gamemode. Come diario valgono i suoi post su Discord. Primi appunti dei test sul Discord (#test-e-idee-server), riordinati qui sopra (S-01 → S-16) |
| T-011 | Davide | **Dungeon:** lore, spawn di creature e ricompense per ogni dungeon, più la modalità conquista del luogo da parte di un party. | 🔴 Alta | Documentazione in `team/davide/` | 🔄 In corso (5/12): 9 dungeon su 17 mappati e funzionanti, conquista con chiavi sistemata |
| T-012 | Giacomo | **Crafting di oggetti non da guerra:** dall'elenco degli oggetti del gioco, scegliere quelli utili da craftare, per categoria (gioielleria, grimaldelli, cibo e bevande della locanda…). Solo oggetti utili. David gli passa l'elenco di partenza. | 🟡 Media | Lista sul Discord per i pareri, poi in `team/giacomo/` | ⏳ Aperta |
| T-013 | Alessio | **Partire con Claude e GitHub:** GitHub Desktop, repo scaricato e progetto aperto con Claude (con David o Davide). Poi le idee su locanda e job. | 🔴 Alta | Cartella `team/alessio/` aggiornata da lui | ✅ Fatta, chiusa il 25/12 (david): Alessio pubblica da solo su GitHub (mod-menu e Creation Kit in `team/alessio/`, PR #23–#27 e #29) |

---

## Settimana dal 30/10/2026 — decisa nella riunione di giovedì 29 ottobre

Riassunto e trascrizione: `riunioni/2026-10-29/`. Priorità: **crafting prima dei job**. Ognuno ha un'area.

| # | Chi | Task | Priorità | Consegna | Stato |
|---|---|---|---|---|---|
| T-005 | Alessio | **Alchimia e pozioni:** scegliere le pozioni da tenere, divise per rarità (comuni, non comuni, leggendarie), poi gli ingredienti che servono. Niente stessi ingredienti per la maggior parte delle pozioni. Insieme a Giacomo (T-007). | 🔴 Alta | Lista sul Discord per i pareri, poi in `team/alessio/` | ✅ Fatta sul Discord (#lista-crafting-alchimia), confermata il 21/11 |
| T-007 | Giacomo | **Ingredienti:** scegliere gli ingredienti da tenere nel gioco, lavorando con Alessio sulle pozioni e l'alchimia (T-005). *(Assegnata dopo la riunione.)* | 🔴 Alta | Lista sul Discord per i pareri, poi in `team/giacomo/` | ✅ Fatta sul Discord (#lista-ingredienti-alchemici), confermata il 21/11 |
| T-006 | David | **Armi e armature:** partendo dai mob e dalle miniere selezionati da Davide (ferro, acciaio, oricalco, nanico, elfico; vetro solo per i campioni dell'arena), decidere quali armi e armature si possono costruire. Niente semilavorati, tranne lingotti e strisce di cuoio. | 🔴 Alta | Lista in `team/david/` | ✅ Fatta (27/11): `team/david/armi_armature.md` definitiva, ricette in `db/crafting.json` → `server`, tier del fabbro in `db/jobs.json` |

---

## Settimana lun 28/09 → ven 02/10/2026 — riunione venerdì 2 ottobre

| # | Chi | Task | Priorità | Consegna | Stato |
|---|---|---|---|---|---|
| T-001 | David | **Far partire STR sul PC Windows di David.** Oggi il client non si avvia. Trovare la causa e una soluzione per potersi collegare. | 🟡 Media | Causa + soluzione scritte in `docs_for_players/TROUBLESHOOTING.md` (se riguarda anche i giocatori) o in `IMPLEMENTED.md` | 🚫 Annullata (30/09: STR non verrà più usato) |
| T-002 | Giacomo | **Ricognizione da giocatore su Keizaal Online o Mereth Roleplay** (a scelta; Mereth dà un secondo punto di vista, visto che Alessio fa Keizaal). Stesso template della T-004. L'aggiornamento del PC Windows resta in sospeso finché non si conferma che serve. **Non usare il PC di sviluppo.** | 🔴 Alta | `specs/platform/ricognizione_<server>.md` + 3-5 screenshot | ✅ Fatta da David (13/10): `team/david/ricerca_top2_server_skymp.md` |
| T-003 | Davide + David | **Capire SkyMP:** com'è fatta la struttura di base (server, client, gamemode), come collegarci al server e come agganciare i nostri `.esp`. Tutto il resto (persistenza, regole nel gamemode…) è un extra se avanza tempo. Guida: `specs/platform/PIANO_AZIONE.md`. | 🔴 **Assoluta** | `specs/platform/skymp_spike.md` compilato (almeno sezioni 1-4) + demo o screenshot venerdì | ✅ Chiusa il 25/12 (david): sezioni 1-3 fatte, D-019 presa il 13/10. Sezione 4 annullata (D-021). Il gamemode (sezione 5) lo segue Davide |
| T-004 | Alessio | **Ricognizione di Keizaal Online da giocatore.** Installare il launcher, giocare 1-2 sessioni (una in orario di punta), compilare il template. **Non usare il PC di sviluppo.** | 🔴 Alta | `specs/platform/ricognizione_keizaal.md` (copiato da `_template_ricognizione.md`) + 3-5 screenshot | ✅ Fatta da David (13/10): `team/david/ricerca_top2_server_skymp.md` |

**Priorità della settimana:** capire SkyMP e come lo usano i server concorrenti (vedi `specs/platform/README.md`). Serve a prendere la decisione D-019 sulla piattaforma.

**Checkpoint:** mercoledì 1 ottobre ognuno scrive nel gruppo due righe su a che punto è.

### Note su T-001
- **Prima pista:** STR v1.8.1 (14/09/2026) ha aggiunto il supporto a Skyrim SE **1.7.104**. Il nostro setup è fissato a **1.6.1170** + SKSE 2.2.6 (D-009). Controllare:
  1. che Steam non abbia aggiornato Skyrim a 1.7.x;
  2. quale versione di STR è installata, e se l'ultima supporta ancora la 1.6.1170;
  3. i log di Crash Logger / STR.
- **Timebox:** se la decisione sulla piattaforma (STR o SkyMP) porta verso SkyMP, questa task perde valore. Non superare qualche ora senza parlarne in riunione.

### Prossime task già individuate (non ancora assegnate)
- ~~Bozza della decisione **D-019** (piattaforma)~~: registrata il 13/10 (SkyMP), insieme a D-021 (EmptyWorld archiviata).
- **Sistema di spawn delle creature** (animali per caccia e crafting): specifica in `specs/systems/` (D-021). → **Fatto da Davide** (43 spawn con ricomparsa ogni ora, riunione del 29/10): da pubblicare nel repo.
- **Rivedere `DEV_SETUP.md` e `MODLIST.md`** per SkyMP (D-019).
- ~~**Politica di versione di SkyMP**~~: chiusa il 1/11 con **D-022** (si resta sulla 1.6.1170 finché SkyMP non supporta la 1.7.x).
- **Bloccare la versione di Skyrim** in modo affidabile su tutti i PC: procedura testata (il 30/09 Steam ha aggiornato da solo Skyrim alla 1.7.104 durante lo spike). → In corso: il launcher Atronach RP (PR #8) controlla e sistema l'impostazione di Steam; resta da testare su Windows.
- ~~**Guide per i giocatori**~~: fatte il 1/11 (`docs_for_players/`, PR #7). Il downgrade vero e proprio passa al launcher (D-022).
- 🟡 **Media** (probabili task della prossima settimana, aggiunte il 2/11 da david):
  - **Skill tree:** tutto quello che riguarda l'albero delle abilità.
  - **Abilità:** come si acquisiscono e come si ottengono.
  - **Cibo e produzione:** tutto quello che riguarda il cibo e la sua produzione. → In parte in T-012 (cibo della locanda). Ripresa il 30/11 come «Cibo e catena di produzione» (sotto).
  - **Crafting di oggetti** che non sono armi o armature (es. tiare e anelli). → Assegnato a Giacomo il 21/11 (T-012).
- **Future** (aggiunte il 30/11 da david):
  - **Pozioni lanciabili:** le pozioni si possono lanciare e, all'impatto, applicano i loro effetti a chi viene colpito.
  - **Cibo e catena di produzione:** tutta la filiera del cibo, dalla materia prima al piatto finito. Riprende la voce «Cibo e produzione» qui sopra.

---

## Archivio

*(le settimane chiuse finiscono qui)*
