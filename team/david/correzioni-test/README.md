# Correzioni dalle segnalazioni dei test di Giacomo (9/12/2026)

**Autore:** david (con Claude). Segnalazioni originali: canale Discord #test-e-idee-server (5-6 dicembre), riordinate in `TASKS.md` (S-01 → S-16).

Le modifiche al codice stanno nella gamemode di Davide (`team/davide/skymp-server/`), segnate con `[david 9/12/2026]` (server) e `[RB-CORREZIONI-TEST]` (client). Eccezione decisa dal responsabile dev: il controllo automatico "cartelle team/ degli altri" su questa PR è rosso apposta.

## Prima di scrivere: cosa c'era già

Controllati tutti i branch su GitHub (anche quelli non uniti), i moduli di Alessio e le risposte su Discord.

| Punto | Già fatto da altri? | Scelta |
|---|---|---|
| S-01 loot diverso | Davide l'ha già risolto **solo per le ceste dei dungeon**, sul branch `davide/dungeon-elmo-rotto-scambio` (non unito) | Stesso sistema, in un blocco separato, per i forzieri dei giganti. Nessuna riga di Davide toccata: quando unisce il suo branch non ci sono conflitti |
| S-07 predatore/preda | **Sì**, Davide il 20/11 (`[RB-NOLOTTE]`, su `main`) | Niente da fare |
| S-09 cartelli | **Sì**, Alessio il 9/12 | Niente da fare |
| S-12 modificare edifici | **Sì**, il Creation Kit di Alessio (F8, unito il 7/12) sposta, nasconde ed elimina oggetti originali e aggiunge porte | Niente codice |
| S-16 sposta-giocatore | **In corso**, Alessio (risposta su Discord del 9/12) | Non toccato |
| S-08 piante | Il modulo delle piante (T-008) esisteva ma **non era mai stato caricato** nella gamemode | Caricato e potenziato |
| S-03, S-10 | Il Creation Kit **non** tocca gli oggetti della gamemode (decor dei giganti) né i personaggi (cadaveri) | Corretti nel codice |
| S-02, S-04, S-05, S-06, S-11, S-13, S-15 | No | Fatti nel codice |
| S-14 cavalcature | SkyMP non le gestisce (`specs/platform/skymp_funzionalita.md`, riunione del 29/10) | Non fattibile nella gamemode |

## Cosa cambia in gioco

| # | Problema | Causa trovata | Correzione |
|---|---|---|---|
| S-01 | Ogni giocatore vede un bottino diverso nei forzieri dei giganti | Dopo lo scasso Skyrim apre il forziere da solo, "in locale", con il contenuto generato dal gioco di ognuno | Il client chiude la finestra finta (Esc) e fa aprire il forziere al server, con il bottino vero |
| S-02 | Forzieri che non compaiono | Probabile: l'id salvato in `giganti-forzieri.json` non esiste più e il forziere non veniva ricreato; oppure nessun gigante vivo a cui appoggiarsi per spostarlo | Forziere mancante → ricreato e riempito subito; appoggio di riserva (altro forziere o decor); forziere spento → riacceso |
| S-03 | Focolare, roccia e oggetti che volano | Il gruppo centrale di ogni accampamento stava **307 unità (~4,4 m) sopra il terreno** | 40 oggetti abbassati (`decor_a_terra.py`); il decor si rifà da solo quando cambia il file (`giganti-decor-firma.txt`) |
| S-04 | Nessun segnale a fine accampamento | — | *"ACCAMPAMENTO LIBERATO! … I forzieri sono a N m verso nord-est"* a chi è nei paraggi |
| S-05 | Accampamenti spogli | — | 8 decorazioni in più per accampamento (fieno, spiedi, mortaio, ossa) sul terreno stimato (`arricchisci_accampamenti.py`) |
| S-06 | Animali a Darkwater Crossing e Forte Amol | Le regole v8 non coprivano tutti i luoghi, e gli animali girano nella loro area | Luoghi protetti = marcatori tenuti di città, paesi, insediamenti, forti, miniere, stalle, torri, fortezze, baracche e moli (posizione letta da Skyrim.esm). Punti la cui area arriva a meno di 2.500 → scartati; animale entrato → rimesso al suo punto se nessun giocatore è a meno di 3.000 |
| S-08 | Poche piante, che durano poco | Il modulo non era caricato | Caricato dalla gamemode e scaricato dal launcher; 868 → 1.318 piante; rinascita 30/60/180 → 20/40/120 minuti. Nascoste anche le zucche del gioco originale e le piante lontane (raggio 7.000 → 12.000) |
| S-10 | Cadaveri già presenti (Forte Amol) | SkyMP li lascia apposta | Il client spegne i cadaveri di Skyrim; quelli creati dal server non si toccano |
| S-11 | Oggetti sospesi negli edifici (Palazzo dei Re) | Il client nasconde i contenitori originali, compresi comodini e credenze: quello che ci stava sopra resta in aria | Negli interni si spengono gli oggetti piccoli (sotto 120 unità per lato) che stanno appena sopra un contenitore nascosto |
| S-13 | Suono dei muri delle parole | — | Il server cerca in Skyrim.esm attivatori e suoni "WordWall" (e suoni "Chant", non di incantamento), li salva in `suoni-spenti.json` e il client li spegne. Nel log `[SUONI]` l'elenco di cosa ha trovato |
| S-15 | Admin: teletrasporto sui punti di spawn | — | `evoca_vai_<animale o ingrediente>_<N>`, es. `evoca_vai_cervo_3`, `evoca_vai_lavender_1` (`_0` dice quanti punti ci sono) |

## Prove

- `node --check` di `gamemode.js` e `skymp5-client.js`: OK.
- Gamemode caricata in Node con un server simulato, prima e dopo: si avvia, nessun errore nei timer; il modulo delle piante parte e crea le 1.318 piante.
- Messaggio "accampamento liberato": arriva una volta sola, non si ripete, si riarma alla rinascita; direzione e distanza giuste.
- Luoghi protetti con marcatori simulati nello stesso formato di Skyrim.esm: grotte e marcatori dei giganti esclusi, insediamenti e forti protetti; un animale entrato viene rimesso al suo punto.
- Script del decor rilanciati una seconda volta: non cambiano nulla.
- **Non provato in gioco.** Da provare (Giacomo): scasso in due giocatori, i 4 accampamenti, messaggio di fine, Forte Amol e Darkwater Crossing, piante, Palazzo dei Re, muri delle parole, `evoca_vai_…`. Al primo avvio guardare nel log del server le righe `[FAUNA] luoghi protetti` (quanti punti scartati) e `[SUONI]`.

## Dove arriva

- **Launcher (mondo locale):** appena la PR è unita su `main`, il launcher scarica la gamemode e il modulo delle piante da solo.
- **Server condiviso di Davide:** serve che Davide aggiorni i file sul suo server (anche `ingredienti-spawn.js` e `ingredienti-spawn.json`).
