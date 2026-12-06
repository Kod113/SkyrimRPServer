# comms/ — Messaggi del team e dei giocatori (WhatsApp + Discord)

Automatizza quattro cose:
1. **Il messaggio della settimana** (task + prossima riunione), pubblicato quando si decidono le task.
2. **Il promemoria della riunione**, il giorno prima.
3. **L'avviso "gamemode aggiornata"** per i giocatori, quando cambia la gamemode su `main`.
4. **La guida "Inizia qui"** per i nuovi giocatori (`discord/inizia_qui.md`).

## File

| File | Cosa contiene |
|---|---|
| `messaggio_settimana.md` | Testo esatto del messaggio della settimana (max 2000 caratteri) |
| `prossima_riunione.json` | Data (`AAAA-MM-GG`), ora (`HH:MM`), luogo e note della prossima riunione |
| `invia_discord.py` | Script che pubblica su Discord (usato dalle GitHub Actions) |
| `discord/inizia_qui.md` | Guida per i nuovi giocatori: un messaggio Discord per ogni blocco tra le righe `---8<---` |

## Come funziona

**Discord (automatico)**
- Quando `messaggio_settimana.md` viene modificato e pushato su `main`, la Action `Discord - messaggio della settimana` lo pubblica sul canale.
- Alle **12:00 (ora italiana) del giorno prima** la Action `Discord - promemoria riunione` manda il promemoria, leggendo `prossima_riunione.json`. Gira alle 10 e alle 11 UTC e invia solo quando in Italia sono le 12, così funziona sia con l'ora legale sia con quella solare. GitHub può ritardare di qualche minuto.
- Tutte e due si possono lanciare anche a mano: GitHub → Actions → scegli la Action → *Run workflow*.

**WhatsApp (semi-automatico)**
- WhatsApp non permette di scrivere nei gruppi in modo automatico senza violare i termini d'uso. Per questo il messaggio si manda con **un clic**: un link `https://wa.me/?text=…` apre WhatsApp con il testo già scritto, si sceglie il gruppo e si invia.
- Il link viene generato insieme al messaggio della settimana.

## Formato del messaggio della settimana

- Prima riga: `📋 **SkyrimRP — Task della settimana: lunedì GG/MM → venerdì GG/MM**`
- Riga della prossima riunione con giorno, data e ora
- Una riga per task, con **icone tematiche** (🛠️ tecnico, 🔎 ricognizione/ricerca, 📝 documentazione, 🎭 RP/lore, ⚔️ gameplay…), **niente pallini colorati**
- In chiusura: avvertenze importanti (⚠️) e link a piano/template (📂)
- Solo le task del team: quelle personali del coordinatore restano in `TASKS.md`

## Setup iniziale (una volta sola)

1. **Creare il webhook su Discord:** Impostazioni server → Integrazioni → Webhook → *Nuovo webhook* → scegli il canale (es. `#team-dev`) → *Copia URL webhook*.
2. **Salvarlo come secret su GitHub:** repo → Settings → Secrets and variables → Actions → *New repository secret* → nome `DISCORD_WEBHOOK_URL`, valore = l'URL copiato.
   ⚠️ **L'URL del webhook non va mai scritto nel repo, che è pubblico:** chiunque lo abbia può scrivere nel canale.
3. **Prova:** GitHub → Actions → *Discord - messaggio della settimana* → *Run workflow*.

## Ogni settimana

1. Si decidono le task (riunione del venerdì).
2. Si aggiornano `TASKS.md`, `messaggio_settimana.md` e `prossima_riunione.json`.
3. Commit + push → Discord riceve il messaggio. Per WhatsApp si usa il link `wa.me`.
4. Alle 12:00 del giorno prima della riunione arriva il promemoria su Discord.

## Sezione Discord per i giocatori

Obiettivo: chi arriva sul Discord trova tutto lì e installa il gioco senza aiuto, anche se non sa usare il computer.

**Canali proposti** (categoria `🧭 INIZIA QUI`):

| Canale | Chi scrive | Cosa contiene |
|---|---|---|
| `#inizia-qui` | solo il webhook (giocatori in sola lettura) | La guida in 4 passi, con il link fisso allo zip del launcher |
| `#aggiornamenti` | solo il webhook | Gli avvisi automatici "gamemode aggiornata" (cosa cambia) |
| `#supporto` | tutti | Domande e problemi, con il file di **Report per lo staff** allegato |

**Avviso "gamemode aggiornata" (automatico).** Quando su `main` cambia `team/davide/skymp-server/`, la Action `Discord - gamemode aggiornata` pubblica l'elenco delle modifiche (i messaggi dei commit) e ricorda che il launcher la scarica da solo. Usa il secret `DISCORD_WEBHOOK_GAMEMODE` (canale `#aggiornamenti`); finché non c'è, scrive nel canale del team (`DISCORD_WEBHOOK_URL`). I messaggi dei commit di Davide diventano il "cosa cambia": conviene scriverli in modo che li capisca un giocatore.

**Guida "Inizia qui" (a mano).** GitHub → Actions → `Discord - inizia qui (nuovi giocatori)` → *Run workflow*. Usa il secret `DISCORD_WEBHOOK_INIZIA_QUI`. Per aggiornarla: si modifica `discord/inizia_qui.md` (e `docs_for_players/INSTALL_GUIDE.md`), si cancellano i vecchi messaggi nel canale e si rilancia.

**Link dello zip:** `https://github.com/Kod113/SkyrimRPServer/releases/download/launcher/AtronachRP.zip`, rifatto dalla Action `Pacchetto launcher` a ogni modifica del launcher su `main`.

**Setup (una volta sola, lo fa chi gestisce il Discord):** per `#inizia-qui` e `#aggiornamenti` crea un webhook (Impostazioni del canale → Integrazioni → Webhook → *Nuovo webhook* → *Copia URL webhook*) e salvalo su GitHub come secret `DISCORD_WEBHOOK_INIZIA_QUI` e `DISCORD_WEBHOOK_GAMEMODE`, come nel setup qui sopra.
