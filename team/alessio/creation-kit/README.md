# Creation Kit in gioco (alessio)

Un menu per gli admin, separato dal mod-menu, per cambiare la mappa dalla propria sessione di gioco: aggiungere edifici, arredamento e props, e spostare, ruotare, ingrandire, nascondere o eliminare **qualsiasi oggetto dell'ambiente**, anche quelli originali di Skyrim. **Si apre e si chiude con F8** (il mod-menu resta su F7).

Le modifiche valgono **per tutti i giocatori** e **restano dopo il riavvio** del server.

## Chi lo usa

Solo gli admin, gli stessi del mod-menu: il proprietario (giocatore n. 1), i numeri in `admins.json`, in `"admin"` di `admin-menu.json` e in `"admin"` di `creation-kit.json`. Il server ricontrolla ogni richiesta. Chi non è admin e preme F8 vede solo "Il Creation Kit è riservato agli admin".

Se il gioco non è collegato al server (per esempio dopo aver caricato un salvataggio di Skyrim con un client vecchio), F8 lo dice invece di restare muto. Dopo un ricollegamento (calo di rete, o il ritorno nel mondo del launcher ≥ 0.4.5 dopo un salvataggio caricato per sbaglio) la parte di gioco risaluta il server, che rimanda tutte le modifiche alla mappa.

## Come si usa

**Guarda un oggetto e premi F8:** si apre un pannello a destra dello schermo con quell'oggetto già pronto da modificare. Il gioco resta visibile, così vedi l'oggetto muoversi mentre lo sistemi.

| Scheda | Cosa si fa |
|---|---|
| **Modifica** | L'oggetto selezionato (nome del gioco e nome in italiano, tipo, se è della mappa o aggiunto da voi). **Levette da trascinare col mouse:** una per spostarlo avanti/indietro/destra/sinistra (rispetto a dove guardi), una per l'altezza, tre barre per girarlo e inclinarlo; più ti allontani dal centro, più va veloce. Cursore della **scala**, velocità lenta/normale/veloce, *Raddrizza*, *Valori esatti* (numeri da scrivere). L'oggetto si muove subito e **si salva da solo per tutti** quando smetti di muoverlo. Poi: *Appoggia al suolo* (tasto G: lo abbassa o alza finché la base tocca terreno, roccia o pavimento; per misurare l'oggetto sparisce un attimo e sotto cade una moneta, che poi viene tolta), *Mettilo davanti a me*, *Duplica*, *Lampeggia* (per capire qual è), *Nascondi* / *Mostra di nuovo*, *Elimina* (solo quelli aggiunti da voi), *Rimetti com'era* (solo quelli della mappa) |
| **Aggiungi** | Il catalogo degli oggetti piazzabili letto dai file di Skyrim e dei DLC, con **nomi in italiano** (es. *Angolo muro casa (Whiterun) 01*): per categoria, gruppo (es. *Windhelm*, *Riften*, *Comune*) e ricerca per nome, in italiano o in inglese (`tavolo`, `sedia`, `letto`, `barile`, `table`...). Un clic: l'oggetto compare davanti a te, girato verso di te, ed è già selezionato nella scheda Modifica. In alto gli ultimi usati |
| **Vicini** | Gli oggetti attorno a te (cella dove sei, raggio a scelta, filtro per nome anche in italiano): un clic e lo modifichi |
| **Modifiche** | Tutte le modifiche (vicino a te o tutte): chi le ha fatte, *Modifica*, *Vai* (ti porta lì) |
| **Aiuto** | Istruzioni e tasti |

Alcuni oggetti non compaiono in *Aggiungi* perché piazzati a mano non servono (pozzanghere, fiumi, acqua, vene di minerale, *Nonavcut*…): l'elenco è `catalogo_escludi` in `creation-kit.json`. Quelli già piazzati restano e si modificano come prima.

**Scegliere l'oggetto:** 🎯 *Mirino* (quello che guardi), 👁 *Davanti a me* (l'oggetto più vicino alla direzione in cui guardi) o la scheda *Vicini*. Il mirino di Skyrim "vede" solo oggetti attivabili (porte, contenitori, mobili, oggetti...): per edifici, muri e rocce F8 usa da solo *Davanti a me*.

**Tastiera** (con il pannello attivo, fuori dai campi di testo):

| Tasto | Cosa fa |
|---|---|
| ↑ ↓ ← → | avanti, indietro, sinistra, destra (rispetto a dove guardi) |
| Pag Su / Pag Giù | su / giù |
| Q / E | gira |
| R / F | inclina avanti / indietro |
| Z / C | inclina di lato |
| + / − | più grande / più piccolo |
| Maiusc (tenuto) | piano, per i ritocchi |
| G | appoggia al suolo |
| F8 o Esc | chiude (e salva) |

**Staccarsi dal personaggio:**

- **✈ Volo:** il personaggio diventa quasi trasparente, passa attraverso muri e terreno, vola dove guardi e va più veloce. Il pannello resta aperto e mouse e tastiera tornano al gioco: vai dove vuoi, poi **F8 per tornare al pannello** (seleziona quello che guardi). Ripremi ✈ per spegnerlo.
- **🚶 Muoviti:** come sopra ma senza volo: il pannello resta aperto e ti muovi normalmente; F8 per tornare al pannello.

**↶ Annulla** (in alto nel pannello): toglie le tue ultime modifiche, una alla volta (fino a 50), anche un'eliminazione (l'oggetto viene ricreato uguale; devi essere vicino a dove stava).

Ogni modifica è scritta in `creation-kit-log.txt` nella cartella del server: chi, cosa, dove.

### Serrature e chiavi (porte, cancelli, contenitori)

Seleziona con F8 una porta, un cancello o un contenitore: in fondo alla scheda **Modifica** c'è il riquadro **🔒 Serratura**.

- **Proprietario:** scegli un giocatore collegato e premi *Metti la serratura e dai la chiave*. Al giocatore arriva nell'inventario una chiave con un nome tutto suo (es. *Chiave: Casa di Mario [K7Q2]*): apre quella serratura e solo quella.
- **Chiusa a chiave**, **Si può scassinare** e **Difficoltà** (Principiante, Apprendista, Adepto, Esperto, Maestro). Senza *Si può scassinare* serve per forza la chiave.
- **Copia della chiave** a un altro giocatore, e **Togli serratura**.
- Se cambi proprietario la serratura cambia: le chiavi vecchie non aprono più.
- Chi ha la chiave la chiude o la apre guardandola e premendo **L**.
- Chi non ha la chiave preme E e parte il minigioco di scasso di Skyrim. Se riesce, la serratura resta aperta per tutti per qualche minuto (`scasso_minuti`) e poi si richiude da sola. Il proprietario, se è collegato, riceve un avviso, e lo scasso finisce nel registro. I grimaldelli rotti spariscono anche sul server.
- Gli admin aprono senza chiave solo se `admin_passepartout` è `true` (di base no, così si può provare lo scasso).
- I contenitori aggiunti col Creation Kit nascono vuoti (`contenitori_vuoti`).

## Come funziona

- **Oggetti aggiunti:** li crea il server (`mp.place`) e li mette al posto giusto con Papyrus `SetAngle` e `MoveTo`, come fa la gamemode di Davide per il decor degli accampamenti dei giganti. SkyMP li salva nel suo database e li manda a tutti. Gli oggetti piccoli (MISC) aggiunti non si possono raccogliere: sono decorazioni (`blocca_raccolta_oggetti`).
- **Oggetti originali della mappa:** non si possono togliere dal file del gioco. Il server li nasconde con `isDisabled` e ricorda posizione, rotazione e scala nuove; la parte di gioco le applica a ogni giocatore quando l'oggetto è caricato. All'avvio il server rimette gli spostati nella posizione nuova.
- **Spostare dal vivo:** mentre trascini, la parte di gioco sposta l'oggetto subito nel tuo gioco (con `moveRefrToPosition` di Skyrim Platform, che ridisegna anche gli statici come muri e case); quando smetti per un attimo, manda la posizione al server, che la salva e la manda a tutti.
- **Nomi in italiano:** `creation-kit-nomi.js` traduce il nome tecnico (EditorID) parola per parola con un dizionario (es. `WRHouseWallCorner01` → *Angolo muro casa (Whiterun) 01*). Se il gioco ha un nome proprio dell'oggetto (es. *Barile*), si mostra quello, con la traduzione sotto. Per migliorare una traduzione basta aggiungere la parola in `PAROLE` o `LUOGHI`.
- **Scala:** SkyMP non la gestisce sul server (il `SetScale` del server non fa nulla), quindi la applica la parte di gioco, per tutti gli oggetti.
- **Per tutti i giocatori:** quando un giocatore entra il server gli manda l'elenco delle modifiche; quando un admin cambia qualcosa lo manda a tutti. La parte di gioco controlla di continuo gli oggetti modificati caricati e li rimette come devono essere (anche se il gioco li ricarica), e li "ferma" (niente fisica) così non cadono.
- Gli oggetti creati da altri sistemi della gamemode (es. i forzieri dei giganti) non si toccano, per non romperli. Personaggi e giocatori non si selezionano.
- **Bauli, porte, mobili e attivatori aggiunti:** nel gioco non si ridisegnano dove li sposti, quindi il server li ricrea nel punto nuovo (con il contenuto e la serratura) e toglie il vecchio per tutti.
- **Serrature:** le decide il server. `mp.onActivate` blocca l'apertura a chi non ha la chiave giusta nell'inventario (si guarda il nome della chiave). La parte di gioco chiude la serratura nel gioco con il livello giusto (255 = serve la chiave), così premendo E parte il minigioco di Skyrim; quando lo scasso riesce lo dice al server (`rbCkSerr` dal server, `scasso` dal gioco).

Il gioco e il server si parlano con i `customPacket`: `rbCk` dal gioco, `rbCkUi` (menu) e `rbCkMondo` (modifiche per tutti) dal server.

## File

| File | Cosa è |
|---|---|
| `creation-kit.js` | Parte server: controllo admin, catalogo, operazioni, salvataggio, invio a tutti |
| `creation-kit-nomi.js` | Dizionario per i nomi in italiano degli oggetti e dei gruppi del catalogo (serve accanto a `creation-kit.js`) |
| `creation-kit-client-src.js` | Parte di gioco (tasto, pannello, levette, volo, selezione, modifiche applicate a tutti). Dopo una modifica, o se cambi tasto: `node creation-kit-client-src.js` |
| `creation-kit-client.js` | Generato dal file sopra: il launcher lo inserisce nel client |
| `creation-kit.json` | Impostazioni: tasto (`66` = F8), admin in più, distanze, limiti |
| `prove/` | Prove senza gioco: `node prove/prova-server.js`, `node prove/prova-client.js`, `node prove/prova-menu.js` (serve Playwright) |

Creati dal server nella sua cartella (non sono nel repo):

| File | Cosa è |
|---|---|
| `creation-kit-mondo.json` | **Le modifiche alla mappa.** È lo stato del mondo: va tenuto (backup!). Il launcher non lo sovrascrive mai |
| `creation-kit-catalogo.json` | Il catalogo letto dai file `.esm` (si rifà da solo se cambiano; pulsante *Rileggi il catalogo* nell'Aiuto) |
| `creation-kit-log.txt` | Registro delle modifiche |

## Come si carica

- **Mondo del giocatore (launcher Atronach RP ≥ 0.4.2):** è il secondo modulo in `gamemode.moduli` di `config.json`, come il mod-menu. La parte di gioco va nel client di **tutti** i giocatori (è quella che applica le modifiche alla mappa), il menu si apre solo agli admin.
- **Server acceso a mano (es. quello condiviso):** copia `creation-kit.js`, `creation-kit-nomi.js` e `creation-kit.json` accanto a `gamemode.js` e aggiungi in fondo a `gamemode.js`:
  ```js
  try { const p = require("path").resolve("creation-kit.js"); delete require.cache[p]; require(p); } catch (e) { }
  ```
  Il catalogo si legge dai file indicati in `loadOrder` di `server-settings.json`.

## Limiti noti

- **Nascondi non vale per le strutture.** Muri, pavimenti, scale, ponti, soffitti, blocchi delle rovine, stanze e corridoi dei dungeon, case (`STRUTTURA` in `creation-kit.js`, riconosciuti dal nome tecnico) non si nascondono: si cadrebbe nel vuoto. Nemmeno marcatori e trigger, che usano missioni e trappole. Si possono spostare. Gli oggetti di scena (piante, fieno, casse, cartelli, tavoli, rovine piccole, rampicanti) sì. Per spegnere il controllo: `"proteggi_strutture": false` in `creation-kit.json`.
- **Nascondi parte solo sull'oggetto mostrato nel pannello.** Il pulsante manda l'id dell'oggetto che vedi; se nel frattempo è cambiato (per esempio F8 riaperto guardando un altro oggetto) non fa niente, e per 0,8 secondi dopo un cambio di oggetto i pulsanti Nascondi/Mostra/Elimina/Rimetti non scattano.
- **Collisione dopo uno spostamento.** Il gioco sposta il modello ma lascia la collisione dov'era: chi aveva spostato una scaletta ci passava attraverso. Ora, quando uno statico (scale, pedane, rocce) ha smesso di muoversi, la parte di gioco lo spegne e lo riaccende una volta (al massimo 3 volte in 30 secondi), così la collisione va al posto nuovo. Bauli, porte, mobili e il resto li ridisegna già la parte di gioco dopo lo spostamento, e quelli aggiunti da voi li ricrea il server nel punto nuovo.
- **Oggetti aggiunti al suolo.** Un oggetto nuovo compare con la base sul suolo misurato davanti a te (`appoggia_al_suolo_piazzando`), non all'altezza dei tuoi piedi. *Appoggia al suolo* misura sotto l'oggetto e riprova se all'inizio la moneta non risponde.
- **Oggetti della mappa che il server non conosce.** Statici, alberi e la maggior parte dei pezzi di scena esistono solo nei file del gioco: il server non può spegnerli (`Form ... doesn't exist` nel log, non è un errore grave) e li nasconde la parte di gioco di ogni giocatore. Chi non ha il client del launcher li vede ancora.

- **Le porte aggiunte non si aprono.** Quando si apre una porta SkyMP cerca dove porta nella scheda dell'oggetto dentro il file del gioco; un oggetto creato dal server non ce l'ha e il server si spegneva di colpo (13/12, con una porta di Riften aggiunta: mondo chiuso, mod-menu e Creation Kit spariti a tutti). Ora chi attiva una porta aggiunta riceve l'avviso "è una decorazione, non si apre" e il server non va avanti (`[PORTA]` nel log). Le porte originali della mappa, anche spostate, funzionano come prima. Per lo stesso motivo sulle porte aggiunte non si mette la serratura.

- L'elenco degli oggetti vicini guarda solo la cella in cui sei (circa 58 metri di lato all'aperto).
- Terreno, acqua e montagne della mappa lontana (LOD) non sono oggetti: non si modificano.
- Le parti di Davide che nascondono oggetti (piante, ingredienti, contenitori originali: `[RB-NASCONDI]`) continuano a farlo anche se qui li rimetti visibili.
- Gli spostamenti degli originali li vedono i giocatori che hanno il client del launcher.
- Una chiave buttata a terra può perdere il suo nome, e allora non apre più: le chiavi vanno tenute nell'inventario o in un contenitore.
- Ogni porta ha la sua serratura: per una casa con due porte, o con la porta interna, si chiudono tutte e due.

## Prove

- Con un finto server: 23 prove (catalogo da un finto `.esm`, admin, aggiungi, sposta, bauli ricreati e vuoti, nascondi e strutture protette, ripristina, duplica, elimina, annulla, porte aggiunte che non si aprono, serrature, chiavi e scasso, giocatore che entra, salvataggio, elenco Aggiungi senza gli oggetti esclusi).
- Con un finto gioco: 29 prove (modifiche applicate a tutti, gioco scollegato e ricollegato, collisione degli statici dopo lo spostamento, misura del suolo, F8 col mirino, oggetto aggiunto selezionato da solo, anteprima dal vivo e salvataggio, volo, oggetti vicini, serrature nel gioco, minigioco di scasso, tasto L). Il finto gioco fa come Skyrim Platform: un oggetto del gioco vale solo nel giro in cui lo si prende.
- Con un browser: levette trascinate, tastiera, scala, valori esatti, salvataggio automatico, tutte le schede, conferme, riquadro Serratura.
- In gioco (Alessio, mondo locale): apertura con F8, aggiungi, sposta ed elimina funzionano (prima versione). Il nuovo pannello: **da provare**.
