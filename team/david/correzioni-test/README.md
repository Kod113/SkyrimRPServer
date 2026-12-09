# Correzioni dalle segnalazioni dei test di Giacomo (9/12/2026)

**Autore:** david (con Claude). Segnalazioni originali: canale Discord #test-e-idee-server (5-6 dicembre), riordinate in `TASKS.md` (S-01 → S-16).

Le modifiche al codice stanno nella gamemode di Davide (`team/davide/skymp-server/`), segnate con `[david 9/12/2026]` (server) e `[RB-CORREZIONI-TEST]` (client). Eccezione decisa dal responsabile dev: il controllo automatico "cartelle team/ degli altri" su questa PR è rosso apposta.

## Prima di scrivere: cosa c'era già

| Punto | Già fatto da altri? | Scelta |
|---|---|---|
| S-01 loot diverso | Davide l'ha già risolto **solo per le ceste dei dungeon**, sul branch `davide/dungeon-elmo-rotto-scambio` (non unito) | Stesso sistema, in un blocco separato, per i forzieri dei giganti. Nessuna riga di Davide toccata: quando unisce il suo branch non ci sono conflitti |
| S-02, S-03, S-04 | No | Corretti nel codice |
| S-05 estetica, S-11 oggetti sospesi negli edifici, S-12 modificare edifici, S-13 suoni | Il **Creation Kit di Alessio (F8)**, unito il 7/12, dopo gli appunti di Giacomo, sposta, nasconde ed elimina qualsiasi oggetto originale e ne aggiunge di nuovi (anche porte) | Niente codice: si fanno in gioco con F8 |
| S-10 cadaveri e oggetti | Gli oggetti sciolti li nasconde già il client (`[RB-NASCONDI]`, cella del giocatore). I cadaveri no, e il Creation Kit non seleziona i personaggi | Corretto nel codice (cadaveri) |

## Cosa cambia in gioco

| # | Problema | Causa trovata | Correzione |
|---|---|---|---|
| S-01 | Ogni giocatore vede un bottino diverso nei forzieri dei giganti | Dopo lo scasso Skyrim apre il forziere da solo, "in locale", con il contenuto generato dal gioco di ognuno; il server non viene interpellato | Il client chiude la finestra finta (Esc) e fa aprire il forziere al server, con il bottino vero, uguale per tutti |
| S-02 | Forzieri che non compaiono | Probabile: l'id salvato in `giganti-forzieri.json` non esiste più (mondo nuovo o file vecchio) e il forziere non veniva mai ricreato; oppure nessun gigante vivo a cui appoggiarsi per spostarlo | Forziere mancante → ricreato e riempito subito; senza giganti vivi ci si appoggia all'altro forziere o al decor; forziere spento → riacceso |
| S-03 | Focolare, roccia e oggetti che volano | In tutti e 4 gli accampamenti il gruppo centrale (focolare grande, lastre di roccia, ossa appese, luce) stava **307 unità (~4,4 m) sopra il terreno**, il fuoco piccolo con fumo e pelle ~240-320 | 40 oggetti abbassati in `giganti-decor.json` (script `decor_a_terra.py`, distanze tra i pezzi invariate). La gamemode rifà da sola il decor una volta quando il file cambia (`giganti-decor-firma.txt`) |
| S-04 | Nessun segnale a fine accampamento | — | Alla morte dell'ultima creatura, chi è nei paraggi vede *"ACCAMPAMENTO LIBERATO! … I forzieri sono a N m verso nord-est"* |
| S-10 | Cadaveri già presenti nella mappa (es. Forte Amol) | SkyMP li lascia apposta ("Keep vanilla pre-placed bodies") | Il client spegne i cadaveri di Skyrim entro ~115 m; quelli creati dal server non si toccano |

## Prove

- `node --check` di `gamemode.js` e `skymp5-client.js`: OK.
- Gamemode caricata in Node con un server simulato, prima e dopo: si avvia, nessun errore nei timer.
- Messaggio "accampamento liberato" con un server simulato: arriva una volta sola quando muore l'ultima creatura, non si ripete, si riarma alla rinascita; direzione e distanza giuste.
- Script del decor: rilanciato una seconda volta non cambia nulla.
- **Non provato in gioco.** Da provare (Giacomo): scasso di un forziere in due giocatori (stesso bottino?), i 4 accampamenti (focolare e rocce a terra, forzieri presenti), messaggio a fine accampamento, Forte Amol senza cadaveri.

## Dove arriva

- **Launcher (mondo locale):** appena la PR è unita su `main`, il launcher scarica la gamemode nuova da solo.
- **Server condiviso di Davide:** serve che Davide aggiorni i file sul suo server.
