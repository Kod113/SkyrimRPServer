# Riunione del 5 dicembre 2026 — riassunto

Partecipanti: David, Davide, Alessio, Giacomo
Durata: circa 2 ore (dalle 11:55 circa); poi Alessio e Giacomo restano a provare il gioco per un'altra ora · Trascrizione completa: [trascrizione.md](trascrizione.md)

> Riassunto preparato da Claude a partire dalla trascrizione automatica, che in questa registrazione è di qualità bassa (molte voci sovrapposte). Se qualcosa non torna, correggetelo con una PR.

---

## ✅ Cosa si è deciso o concordato

1. **One shot e stress test sono due cose separate** (proposta di Davide, d'accordo Giacomo). La one shot è una sessione di gioco guidata (vai da A a B, scopri, riporta) per far vedere lore, dungeon e meccaniche e fidelizzare i giocatori. Lo stress test serve a rompere il gioco e trovarne i limiti, e richiede circa 30 persone.
2. **Obiettivo di massima: ciclo di one shot da marzo.** Se non si fa in tempo, si apre direttamente a ottobre (Davide).
3. **Adesso si testa più che sviluppare.** Lo scheletro del gioco c'è; prima di aggiungere cose bisogna provare quello che è già stato fatto.
4. **Ognuno lavora con Claude collegato alla cartella del repo** (David): pull prima di iniziare, push alla fine. La trascrizione delle riunioni va su GitHub, così il Claude di ognuno sa a che punto siamo e cosa resta da fare. Alessio propone di far segnare a Claude su GitHub ogni problema trovato, così lo vedono tutti.

## 🛠️ Aggiornamenti

**Davide**
- **Chiavi:** in SkyMP le chiavi sono legate alle quest, che sono disattivate, e se lasciate a terra il server le cancellava. Ora il server le tratta come oggetti che aprono una porta precisa (servono per la conquista dei dungeon).
- **Scambio tra giocatori:** fatto e debuggato, con interfaccia; si può anche dare un oggetto senza riceverne uno in cambio.
- **Dungeon:** 17 tra Riften e Windhelm, 9 mappati e funzionanti. Esempi: una rocca a difesa contro gli orchi, una cittadina di non morti con negromanti (ingredienti legati ai morti). Spawn dei giganti debuggati.
- **Luoghi con lore, es. la Luce di Stendarr:** torre al confine di Riften con un braciere visibile da lontano (fa da faro), una serie di libri (3 + 1) racconta la storia. Il braciere va alimentato con legna: la fiamma si abbassa se non viene alimentata ogni 2 ore e si spegne dopo 3 riavvii del server. Con il comando `spegni focolare` si spegne quando l'avamposto cade; si riaccende se viene riconquistato.
- **Libri scritti in gioco:** un NPC vende libri vuoti (con pergamene, piume d'oca…), utilizzabili come diario o rapporto.
- **Confini della mappa:** importare la mappa in PNG fa crashare SkyMP, quindi ha mappato i limiti a zone; chi li supera riceve l'avviso di tornare indietro. Alessio propone in alternativa un muro invisibile, un teletrasporto o un timer. In gioco Giacomo ha trovato un muro invisibile ("you cannot go that way").
- **Dimensioni:** la mappa è pensata per circa 80 giocatori per feudo (150–160 in tutto). Da Riften a Windhelm a piedi servono circa 40 minuti. Con molti più giocatori si può aggiungere una città.
- **Test:** finora con giocatori finti creati da codice, fino a una battaglia simulata da 100. Hosting sul suo server; costo indicativo intorno ai 50 € al mese, da ridimensionare in base ai giocatori reali.
- **Aggiornamenti automatici:** sta preparando un bot Discord gestito da Claude per correggere i bug segnalati dai giocatori in tempo reale.
- **Stato del progetto (stima di Davide):** finiti i dungeon, l'implementazione è quasi completa; lato RP siamo al 70–80%. Restano: skill tree (in SkyMP sono righe di codice della gamemode, facili da personalizzare), job (scheletro pronto, da testare), regolamento.

**David**
- **Launcher completamente automatico:** installa SkyMP, scarica i pacchetti e fa il downgrade. Va provato su un PC "pulito".
- **Ingredienti e pozioni** pubblicati sul Discord: in gioco gli ingredienti ricompaiono ogni ora come gli animali, con un massimo; la mappa precisa la conosce solo l'alchimista; i leggendari si trovano in altri modi (indizi, ricompense).

## 🧪 Prova del launcher in diretta (su PC di Alessio e Giacomo)

- **Giacomo:** errore iniziale di versione di Skyrim (serve la 1.6.1170), reinstallazione, poi il launcher ha fatto il downgrade. Il PC si è spento a metà e il launcher è ripartito da dove era rimasto. È entrato in gioco, ma **senza la nostra gamemode**: David gliel'ha mandata a parte e l'ha installata a mano. Giacomo fa notare che il pacchetto deve contenere già tutto, perché un giocatore normale non deve fare passaggi in più.
- **Alessio:** collegato Claude a GitHub (David lo aggiunge come collaboratore). Il launcher segnalava SKSE64 non supportato e un plugin DLL che non si caricava; il suo Claude ha trovato file di Skyrim corrotti e li ha riscaricati. Con il gioco impostato in italiano il launcher non partiva: il suo Claude ha cambiato il launcher perché passi il gioco in inglese. Alla fine è entrato con la gamemode (es. `evoca orco` funziona).
- **Testo in inglese:** gli oggetti custom compaiono in inglese anche sul server italiano (Davide): se si risolve, il gioco può essere tutto in italiano.
- **Comandi da console:** alcuni danno errore (`player.placeatme`, `noclip` → "script command not found", `velocità` ha sballato la gravità, la god mode a Giacomo non funzionava). Serve un elenco dei comandi.
- **Giocare insieme:** il server di Davide si raggiunge con Tailscale (va installato).

## 💡 Idee emerse (da valutare)

- **Icona del launcher sul desktop** (David, Davide). Finestra del launcher che non si può ingrandire (da sistemare).
- **Pulsante "report per lo staff"** nel launcher: fa uno screenshot dei file per capire il problema; il giocatore deve descrivere bene cosa è successo.
- **Logo del server** e grafica del launcher (Alessio); David lascia a Giacomo la possibilità di abbellire il launcher quando vuole.
- **Elenco di cosa testare e dei comandi** (Giacomo): senza, non è chiaro cosa provare.
- **Coordinate o segnalini sulla mappa** per ritrovarsi nello stesso punto e raggiungere i punti di spawn (Alessio, Giacomo). Nella documentazione degli ingredienti mancano le immagini e i punti esatti, che ci sono invece per le creature.
- **Strumento in gioco per posizionare modelli** (case, oggetti), una sorta di Creation Kit, per riorganizzare visivamente il mondo (Giacomo).
- **Animazioni di combattimento:** Giacomo le trova brutte; propone di prendere spunto da Mount & Blade II: Bannerlord, se si può.
- **Alcuni nomi di oggetti vanno cambiati** (es. "sgabello imp", "cotone della tundra").

## ❓ Questioni aperte

- **Organizzazione del team:** finora gran parte del lavoro l'hanno portato avanti David e Davide. Giacomo propone una **sessione fissa a settimana** (1,5–2 ore) per lavorare e testare insieme. Davide è d'accordo in linea di massima (la sera, meglio venerdì o sabato), ma ricorda che le task settimanali richiedono circa un'ora; chi non riesce a trovarla può fare un passo indietro e tornare più avanti (es. sulla lore). **Giorno e ora da decidere.**
- **Giganti e mammut** vicino a Windhelm: nascono ma restano fermi o "volano"; l'aggro del mammut funziona, la fisica no (prova di Giacomo).
- **Le creature evocate restano ferme**, poco naturale.
- **Data della prossima riunione:** non fissata.

## 🔗 Impatto sul repo

- **T-010** (Giacomo operativo): fatta in riunione, Giacomo è entrato nel gioco con la gamemode. Manca il diario dei test in `team/giacomo/`.
- **T-013** (Alessio con Claude e GitHub): Claude collegato e invito da collaboratore inviato; resta da confermare che la cartella `team/alessio/` venga aggiornata da lui.
- **T-009** (launcher): provato su due PC. Da sistemare: gamemode non inclusa per il gioco in locale, gestione del gioco in italiano, SKSE e plugin DLL.
- **T-011** (dungeon di Davide): 9 su 17 funzionanti.
- Nuove task non assegnate in riunione: da decidere.
