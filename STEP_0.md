# STEP 0 — Fondamenta

> **Obiettivo:** arrivare al punto in cui il team può connettersi su un mondo Skyrim **vuoto e stabile**, pronto per essere riempito dai sistemi RP delle fasi successive.
>
> **Status attuale (2026-12-25):** in corso. Chiuse P0 (piattaforma = **SkyMP**, D-019), P1 (workflow) e P2 (versione). P5 archiviata (D-021): il mondo vuoto lo fa già SkyMP. P7 (città) decisa: Riften e Windhelm (D-013). Restano da completare P3 (prove in due), P4 (ambiente), P6 (verifica delle quest in gioco) e P8 (background).

## Filosofia dello Step 0

In questa fase **non costruiamo gameplay**. Costruiamo le fondamenta:
- ambiente di sviluppo funzionante
- workflow di team
- mondo "pulito" su cui poter costruire

Tutto ciò che assomiglia a un "sistema complesso" (economia, reputazione, background avanzati, classi, magie custom) **non appartiene a questa fase**, anche se viene in mente come idea brillante. Verrà nello Step 1 e successivi.

## Priorità (in ordine)

### Priorità 0 — Decisione piattaforma: STR o SkyMP (✅ chiusa il 2026-10-13: SkyMP, D-019)

**Cosa significa:** prima di costruire altro, verificare se Skyrim Together Reborn è una base adatta a un MMO RP persistente, oppure se conviene **SkyMP**, la piattaforma usata da Keizaal Online e Mereth Roleplay. Dettagli e domande in `specs/platform/README.md`.

**Criterio di completamento:**
- [x] Spike tecnico SkyMP: sezioni 1-3 fatte, abbastanza per decidere. Le sezioni 5-8 proseguono per imparare (`specs/platform/skymp_spike.md`)
- [x] Studio dei server concorrenti: ricerca pubblica sui due server SkyMP più grandi (`team/david/ricerca_top2_server_skymp.md`). Le ricognizioni da giocatore (T-002, T-004) restano utili per il design
- [x] Decisione **D-019** registrata in `DECISIONS.md`
- [ ] STEP_0, ROADMAP e README rivisti (fatto il 2026-10-13); DEV_SETUP e MODLIST ancora da rivedere

### Priorità 1 — Workflow di sviluppo

**Cosa significa:** GitHub + struttura di repo + GitHub Desktop su Mac e Windows, Cowork connesso al repo sul Mac.

**Criterio di completamento:**
- [x] Repository `SkyrimRPServer` esistente su GitHub
- [x] Clonato sul Mac in `/Users/david/SkyrimRPServer`
- [x] Clonato sul fisso Windows in `C:\SkyrimRPServer`
- [x] Struttura iniziale di file creata e committata
- [x] Capacità di fare push/pull tra Mac, Windows e GitHub testata almeno una volta (merge Mac↔Windows del 2026-05-21)

### Priorità 2 — Versione di Skyrim fissata

**Cosa significa:** decidere la build esatta di Skyrim Special Edition supportata da SkyMP ora, e bloccarla su ogni macchina del team.

**Criterio di completamento:**
- [x] Versione SSE scelta e documentata in `DEV_SETUP.md` (1.6.1170 + SKSE 2.2.6)
- [ ] Steam auto-update disabilitato su tutte le macchine dei dev
- [ ] (Se necessario) downgrader applicato per allinearsi alla versione richiesta
- [x] Decisione registrata in `DECISIONS.md` (D-009)

### Priorità 3 — Connessione SkyMP tra 2 dev

> **Aggiornamento 2026-10-13 (D-019):** prima era "Connessione STR base verificata". Con il passaggio a SkyMP diventa la connessione di 2 dev allo stesso server SkyMP. Guide: `client_pack/SkyMP/test_online_host.md` e `test_online_ospite.md`.

**Cosa significa:** SkyMP funziona tra almeno 2 dev sullo stesso server.

**Criterio di completamento:**
- [x] Server SkyMP locale avviato e client collegato (2026-10-09)
- [x] 2 membri del team collegati allo stesso server SkyMP (dicembre 2026, test di Alessio e Giacomo: `IMPLEMENTED.md`, 13/12)
- [ ] Si vedono nel mondo, si muovono insieme, dialogano in voce
- [ ] Disconnessione e riconnessione testate
- [ ] Risultato annotato in `IMPLEMENTED.md`

### Priorità 4 — Ambiente dev completo sul fisso Windows

**Cosa significa:** lo stack di tool e mod fondamentali (vedi `DEV_SETUP.md`) installato e funzionante via Mod Organizer 2.

**Criterio di completamento:**
- [ ] Tutti i tool/mod base dello `DEV_SETUP.md` installati
- [x] Profilo MO2 `RPServer-Dev` creato (17 mod attive, vedi `MODLIST.md`)
- [ ] Skyrim si avvia tramite MO2 con SKSE attivo
- [ ] Creation Kit si apre senza errori
- [ ] SSEEdit si apre e carica i master vanilla
- [ ] VS Code installato per editing Papyrus
- [ ] Versioni installate documentate in `MODLIST.md`

### Priorità 5 — Mod custom `RPServer_EmptyWorld` (🗄️ archiviata il 2026-10-13, D-021)

> **Aggiornamento 2026-10-13 (D-021):** con SkyMP il server non carica nessun NPC di default, quindi il mondo è già vuoto. EmptyWorld viene archiviata e i punti aperti qui sotto non si fanno più. Le creature che servono (es. animali per caccia e crafting) verranno da un nostro sistema di spawn, da progettare in `specs/systems/`.

> **Nota storica:** lo Step 0 originale prevedeva due priorità separate, P5 "NoNPCs" + P6 "Disattivazione main quest". In data 2026-05-12 (vedi `DECISIONS.md` D-012) le due sono state unificate nella mod `RPServer_EmptyWorld`, che copre NPC + quest + sistema Dragonborn insieme.

**Cosa significa:** una mod che trasforma Skyrim in un mondo "tabula rasa" — niente NPC umanoidi vanilla attivi, niente quest narrative vanilla, sistema Dragonborn disabilitato. Tutto sotto controllo via whitelist tecnica (vedi D-010 + D-011).

**Criterio di completamento:**
> **Aggiornamento 2026-06-21 (D-018):** dalla v0.5.0 EmptyWorld disabilita **solo gli ACHR**. La disattivazione delle quest e il fallback Papyrus sono usciti dallo scope, quindi P6 torna un punto aperto.

- [x] Whitelist decisa e registrata in `DECISIONS.md` (D-010 → superata da D-015, D-016, D-017) e in `custom_mods/RPServer_EmptyWorld/docs/WHITELIST.md`
- [x] Sorgente Pascal `source/RPServer_EmptyWorld_DisableNPCs.pas` scritto e committato (v0.4: risolve anche i `LVLN`)
- [x] ~~Sorgenti quest Pascal + Papyrus~~: scritti, ma fuori scope dalla v0.5 (D-018)
- [x] `MANIFEST.md` della mod compilato
- [x] `PROCEDURA_BUILD.md` documentata
- [x] Prima build di prova dell'`.esp` (2026-05-21, v0.3): ha fatto emergere il bug dei `LVLN` → D-017
- 🚫 ~~Plugin `.esp` **v0.5** generato sul fisso Windows e committato~~
- 🚫 ~~Test A (statico SSEEdit) passato — vedi `custom_mods/RPServer_EmptyWorld/tests/CHECKLIST.md`~~
- 🚫 ~~Test B (singleplayer Whiterun + Riverwood + dungeon) passato~~
- 🚫 ~~Test C (STR con un altro dev) passato~~
- 🚫 ~~Bug e edge case documentati in `IMPLEMENTED.md`~~
- 🚫 ~~Release `v1.0.0` taggata su GitHub~~

> Punti barrati: annullati con l'archiviazione (D-021).

### Priorità 6 — Disattivazione main quest e narrativa vanilla (⚠️ riaperta)

> **Aggiornamento 2026-10-13 (D-019, D-021):** con SkyMP gli script Papyrus del client sono bloccati, quindi le quest vanilla probabilmente non partono e gli alternate start non servono (`specs/platform/skymp_funzionalita.md`). Resta da verificare in gioco; i punti qui sotto sono scritti per STR.

> **Aggiornamento 2026-06-21 (D-018):** EmptyWorld v0.5 non disattiva più le quest, quindi questa priorità **non è più assorbita** in P5 ed è di nuovo aperta. Nel profilo MO2 attivo oggi c'è **Alternate Start – Live Another Life**, non Skyrim Unbound. Va deciso se basta un alternate start o se la disattivazione delle quest va reintrodotta.
>
> *Storico:* originariamente coperta da **Skyrim Unbound Reborn**. Con la decisione D-012 l'obiettivo era stato assorbito dentro `RPServer_EmptyWorld`.
>
> Skyrim Unbound Reborn resta utile come **safety net** in modlist e come fornitore di **alternate start** (spawn iniziale del personaggio dove vuole, senza Helgen). EmptyWorld non dipende da Unbound: se Unbound viene rimosso, EmptyWorld continua a fare il suo lavoro.

**Criterio di completamento (residuo):**
- [ ] Verifica in gioco con SkyMP: le quest vanilla restano inerti (o non creano problemi)
- 🚫 ~~Scelta e test di un alternate start (LAL o Skyrim Unbound Reborn)~~: con SkyMP non serve (D-019, D-021)

### Priorità 7 — Prime città RP designate (città decise il 2026-11-01, D-013)

**Cosa significa:** decidere quali 1-3 città del mondo Skyrim saranno gli hub iniziali dell'attività RP.

**Decisione (D-013):** i due feudi sono il Rift (Riften) e l'Eastmarch (Windhelm). Supera il suggerimento iniziale Whiterun + Riverwood.

**Criterio di completamento:**
- [x] Città designate decise e documentate in `DECISIONS.md`
- [ ] Eventuali modifiche di mappa (rimozione strutture, aggiunta zone RP) progettate
- [ ] Sistema di "fast travel" deciso (vanilla? rimosso? sostituito?)

### Priorità 8 — Sistema background iniziale

**Cosa significa:** quando un player entra per la prima volta nel server, ha un'identità RP definita (origine, mestiere, motivazione), non parte come "prigioniero generico".

**Approccio probabile:** mod custom basata su Papyrus + un menu di scelta del background al primo spawn. Da progettare.

**Criterio di completamento:**
- [ ] Specifica del sistema documentata in `specs/`
- [ ] Mod implementata
- [ ] Test multiplayer

## Cosa NON appartiene allo Step 0

Per evitare scope creep, esplicitiamo cosa **rimandiamo**:

- Sistema economico player-driven (Step 1 o 2)
- Sistema reputazione/fama (Step 1 o 2)
- Combat balance per RP (Step 2)
- Classi e archetipi custom (Step 2)
- Spell personalizzate (Step 3+)
- Razze custom (Step 3+)
- Distribuzione Wabbajack ai giocatori "normali" — Step 0 chiude quando il *team dev* può giocare, non quando la community può

## Dipendenze tra le priorità

```
P0 (piattaforma = SkyMP) ✅
P1 (workflow) ✅ ──┬──> P8 (background)
                   │
P2 (versione) ✅ ──┬──> P3 (SkyMP tra 2 dev) ──> P4 (ambiente)
                   │
P5 (EmptyWorld) 🗄️ archiviata (D-021)
P6 (quest vanilla) ── probabilmente superflua con SkyMP, da verificare in gioco

P7 (città) ✅ decise: Riften e Windhelm (D-013)
```

P1 e P2 sono i veri sblocchi: senza di loro non si fa nulla.
