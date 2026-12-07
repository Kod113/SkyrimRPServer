# Creation Kit in gioco (alessio)

Un menu per gli admin, separato dal mod-menu, per cambiare la mappa dalla propria sessione di gioco: aggiungere edifici, arredamento e props, e spostare, ruotare, ingrandire, nascondere o eliminare **qualsiasi oggetto dell'ambiente**, anche quelli originali di Skyrim. **Si apre e si chiude con F8** (il mod-menu resta su F7).

Le modifiche valgono **per tutti i giocatori** e **restano dopo il riavvio** del server.

## Chi lo usa

Solo gli admin, gli stessi del mod-menu: il proprietario (giocatore n. 1), i numeri in `admins.json`, in `"admin"` di `admin-menu.json` e in `"admin"` di `creation-kit.json`. Il server ricontrolla ogni richiesta. Chi non è admin e preme F8 vede solo "Il Creation Kit è riservato agli admin".

## Come si usa

| Scheda | Cosa si fa |
|---|---|
| **Seleziona e modifica** | L'oggetto selezionato: nome, tipo, se è originale della mappa o aggiunto da voi. Posizione X/Y/Z, rotazione X/Y/Z e scala con i pulsanti − e + (passo a scelta) e *Applica e salva per tutti*. Poi: *Sposta con il tastierino*, *Mettilo davanti a me*, *Duplica*, *Fallo lampeggiare* (per capire qual è), *Nascondi* / *Mostra di nuovo*, *Elimina* (solo quelli aggiunti da voi), *Ripristina com'era nel gioco* (solo gli originali). Sotto, l'elenco degli **oggetti vicini** (cella dove sei, raggio a scelta, filtro per nome): un clic e lo selezioni |
| **Aggiungi** | Il catalogo degli oggetti piazzabili letto dai file di Skyrim e dei DLC (edifici, dungeon, arredamento, contenitori, luci, natura, porte, oggetti piccoli, decorazioni, effetti...), per categoria, gruppo (es. *Windhelm*, *Riften*, *Common*) e ricerca per nome (`table`, `chair`, `bed`, `windhelm house`...). Un clic: l'oggetto compare davanti a te, girato verso di te, e parte lo spostamento col tastierino. In alto gli ultimi usati |
| **Modifiche fatte** | Tutte le modifiche (vicino a te o tutte): chi le ha fatte, *Seleziona*, *Vai* (ti porta lì) |
| **Aiuto** | Istruzioni e tasti |

**Selezionare:** guarda un oggetto e premi F8: il menu si apre con quell'oggetto già selezionato. Il mirino di Skyrim però "vede" solo oggetti attivabili (porte, contenitori, mobili, oggetti...): per edifici, muri e rocce usa *Davanti a me* (l'oggetto più vicino alla direzione in cui guardi) o l'elenco degli oggetti vicini.

**Spostare col tastierino** (il menu si chiude, in alto compare un riquadro con i valori):

| Tasto | Cosa fa |
|---|---|
| 8 / 2 | avanti / indietro (rispetto a dove guardi) |
| 4 / 6 | sinistra / destra |
| + / − | su / giù |
| 7 / 9 | gira |
| 1 / 3 | inclina avanti / indietro |
| / e * | inclina di lato |
| Pag Su / Pag Giù | più grande / più piccolo |
| 5 | mettilo davanti a me |
| . (Canc del tastierino) | raddrizza (toglie le inclinazioni) |
| 0 | passo: fine / normale / veloce |
| **Invio** | salva per tutti |
| Backspace | annulla lo spostamento (torna com'era) |
| F8 | salva e apre il menu |

**Annulla ultima modifica** (in alto nel menu): toglie le tue ultime modifiche, una alla volta (fino a 50), anche un'eliminazione (l'oggetto viene ricreato uguale; devi essere vicino a dove stava).

Ogni modifica è scritta in `creation-kit-log.txt` nella cartella del server: chi, cosa, dove.

## Come funziona

- **Oggetti aggiunti:** li crea il server (`mp.place`) e li mette al posto giusto con Papyrus `SetAngle` e `MoveTo`, come fa la gamemode di Davide per il decor degli accampamenti dei giganti. SkyMP li salva nel suo database e li manda a tutti. Gli oggetti piccoli (MISC) aggiunti non si possono raccogliere: sono decorazioni (`blocca_raccolta_oggetti`).
- **Oggetti originali della mappa:** non si possono togliere dal file del gioco. Il server li nasconde con `isDisabled` e ricorda posizione, rotazione e scala nuove; la parte di gioco le applica a ogni giocatore quando l'oggetto è caricato. All'avvio il server rimette gli spostati nella posizione nuova.
- **Scala:** SkyMP non la gestisce sul server (il `SetScale` del server non fa nulla), quindi la applica la parte di gioco, per tutti gli oggetti.
- **Per tutti i giocatori:** quando un giocatore entra il server gli manda l'elenco delle modifiche; quando un admin cambia qualcosa lo manda a tutti. La parte di gioco controlla di continuo gli oggetti modificati caricati e li rimette come devono essere (anche se il gioco li ricarica), e li "ferma" (niente fisica) così non cadono.
- Gli oggetti creati da altri sistemi della gamemode (es. i forzieri dei giganti) non si toccano, per non romperli. Personaggi e giocatori non si selezionano.

Il gioco e il server si parlano con i `customPacket`: `rbCk` dal gioco, `rbCkUi` (menu) e `rbCkMondo` (modifiche per tutti) dal server.

## File

| File | Cosa è |
|---|---|
| `creation-kit.js` | Parte server: controllo admin, catalogo, operazioni, salvataggio, invio a tutti |
| `creation-kit-client-src.js` | Parte di gioco (tasto, finestra, selezione, tastierino, modifiche applicate a tutti). Dopo una modifica, o se cambi tasto: `node creation-kit-client-src.js` |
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
- **Server acceso a mano (es. quello condiviso):** copia `creation-kit.js` e `creation-kit.json` accanto a `gamemode.js` e aggiungi in fondo a `gamemode.js`:
  ```js
  try { const p = require("path").resolve("creation-kit.js"); delete require.cache[p]; require(p); } catch (e) { }
  ```
  Il catalogo si legge dai file indicati in `loadOrder` di `server-settings.json`.

## Limiti noti

- L'elenco degli oggetti vicini guarda solo la cella in cui sei (circa 58 metri di lato all'aperto).
- Terreno, acqua e montagne della mappa lontana (LOD) non sono oggetti: non si modificano.
- Le parti di Davide che nascondono oggetti (piante, ingredienti, contenitori originali: `[RB-NASCONDI]`) continuano a farlo anche se qui li rimetti visibili.
- Gli spostamenti degli originali li vedono i giocatori che hanno il client del launcher.

## Prove

- Con un finto server: 14 prove (catalogo da un finto `.esm`, admin, aggiungi, sposta, nascondi, ripristina, duplica, elimina, annulla, giocatore che entra, salvataggio).
- Con un finto gioco: 9 prove (modifiche applicate a tutti, F8 col mirino, tastierino, Invio, Backspace, oggetti vicini).
- Con un browser: clic su tutte le schede del menu.
- In gioco: **da fare** (Alessio, mondo locale).
