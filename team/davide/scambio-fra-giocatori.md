# Scambio fra giocatori (Reborn RP)

Aggiunto il 04/12/2026. Codice: `skymp-server/gamemode.js` (blocco `SCAMBIO FRA GIOCATORI [sc_v1]`, in fondo) e `skymp-server/skymp5-client.js` (blocco `[RB-SCAMBIO 04/12]`).

## Come si usa
1. Vai vicino all'altro giocatore (circa 5 metri).
2. Apri la console con il tasto `\` e scrivi `scambio_ID`, dove ID è il numero dell'altro giocatore (quello in basso a sinistra, per esempio `scambio_2`).
3. Tu vedi in alto la scritta **"In attesa di risposta..."**.
4. L'altro vede in alto una scritta piccola, che non blocca il gioco (si può continuare a combattere):
   **"<nome> vuole scambiare oggetti con te. Premi INVIO per avviare lo scambio · CANC per chiudere"**.
   - INVIO: si apre la finestra di scambio a tutti e due.
   - CANC, oppure nessuna risposta per 10 secondi: la scritta sparisce e chi ha chiesto vede **"Scambio annullato"**.
5. Finestra di scambio, con tre colonne: **Il tuo inventario**, **La tua offerta**, **Offerta dell'altro**.
   - Nel tuo inventario: `+1`, `+10`, `Tutto` mettono l'oggetto nell'offerta.
   - Nella tua offerta: `-1`, `Togli`.
   - Si può anche regalare (un'offerta può restare vuota): non c'è nessun controllo di valore.
6. Tutti e due cliccano **OK**. Se qualcuno cambia l'offerta, gli OK si azzerano.
7. A tutti e due arriva **"Vuoi effettuare questo scambio?" Sì / No**.
8. Lo scambio avviene solo con due Sì. È il server a spostare gli oggetti: niente doppioni, niente perdite. Prima ricontrolla che gli oggetti ci siano ancora.

## Regole
- Gli oggetti indossati non compaiono: prima vanno tolti.
- Lo scambio si annulla se uno dei due:
  - si allontana di più di circa 10 metri o cambia zona;
  - chiude la finestra (Annulla o ESC);
  - muore o esce dal gioco;
  - lascia la finestra aperta per più di 10 minuti.
- Non si possono fare due scambi insieme, né mandare una seconda richiesta mentre si aspetta la prima.
- **Le chiavi del dungeon non si possono lasciare a terra.** Se un giocatore prova a gettarne una, il server gliela ridà con il messaggio "Le chiavi non si possono lasciare a terra: per darle a un altro giocatore usa scambio_ID". Le chiavi si scambiano o si mettono in una cesta.

## Prove (solo admin)
- `scambio_finto`: mette davanti a te un "giocatore finto" con **ID 9999** (aspetto di Faendal, nome "Giocatore finto (ID 9999)"). Ha i suoi vestiti più 100 monete, un pugnale di ferro e 5 grimaldelli. Accetta, dà OK e dice Sì da solo. Nella sua offerta mette 10 monete. All'inizio era Lydia, ma lei ferma il giocatore per parlare: per questo è stata cambiata.
- `scambio_9999`: apre lo scambio con il giocatore finto.
- `avvia_scambio`: dopo 5 secondi il giocatore finto ti manda la richiesta di scambio (prova "inversa": INVIO avvia, CANC chiude). Prima serve `scambio_finto`.
- `scambio_finto_via`: toglie il giocatore finto.
- Autotest dal server (file `autotest-cmd.txt`):
  - `dungeon scambio richiesta`: il giocatore finto manda una richiesta al primo giocatore online (prova "inversa").
  - `dungeon scambio attesa`: il giocatore chiede al finto, che non risponde ("In attesa di risposta..." e dopo 10 s "Scambio annullato").
  - `dungeon scambio clicca <testo> [riga]`: clicca il pulsante con quel testo nella finestra (per esempio `clicca +1 Chiave`, `clicca OK`, `clicca Si'`, `clicca No`). È il vero clic della pagina, come quello del mouse.
  - `dungeon scambio lontano` / `vicino`: allontana o riavvicina il finto (prova dell'annullamento per distanza).
  - `dungeon scambio agg <id hex> <n>`, `dungeon scambio ok`, `dungeon scambio si`: come se il giocatore cliccasse nella finestra.
  - `dungeon riavvia_gioco`: chiude Skyrim (anche se bloccato) e lo riapre.
- Il comando si può scrivere anche `scambio-2` o `scambio2`, utile se la tastiera non fa il trattino basso.

## Provato il 04/12 (in gioco, con il giocatore finto)
**Prova inversa (è il finto a chiedere a me):**
- scritta piccola in alto, si continua a giocare;
- INVIO apre la finestra, anche con un tocco veloce;
- CANC chiude la richiesta;
- senza risposta, la scritta sparisce da sola dopo 10 secondi.

**Nella finestra:**
- `+1`, `+10`, `Tutto`, `-1`, `Togli` funzionano;
- OK → "Vuoi effettuare questo scambio?";
- **No** → "Scambio rifiutato da ...";
- **Sì** → scambio fatto, il server ha controllato gli inventari: chiavi 2→1, monete 936→946.

**Quando chiedo io e l'altro non avvia:** "In attesa di risposta..." e dopo 10 s "Scambio annullato".

**Annullamenti:**
- allontanando il finto: "Scambio annullato: vi siete allontanati";
- con ESC: "Scambio annullato.". Dopo la chiusura i comandi del gioco tornano normali.

**Chiave gettata dall'inventario:** torna nell'inventario, con il messaggio.

**Problemi trovati e sistemati durante le prove:**
- INVIO apriva anche la chat di SkyMP e a volte la richiesta non partiva. Ora conta il tasto premuto (non perde i tocchi veloci) e la chat viene richiusa.
- Lydia, usata come giocatore finto, fermava il giocatore per parlare: sostituita con Faendal.
- Gli oggetti senza nome nel gioco (per esempio l'arco daedrico) comparivano come "Oggetto 139b5": ora mostrano il nome tecnico ("Daedric Bow").
- "-5" e altri numeri strani mandati dalla finestra vengono ignorati.
- Una seconda richiesta allo stesso giocatore mentre la prima è aperta viene rifiutata.

**Da provare con due giocatori veri:** il cursore del mouse nella finestra. Il controllo remoto non riesce a muovere il cursore del gioco: i pulsanti li ho cliccati dalla pagina, ed è lo stesso clic del mouse.
