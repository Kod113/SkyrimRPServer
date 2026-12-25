# Pozioni lanciabili

**Autore:** david (con Claude) · **Stato:** da provare in gioco (idea di Alessio, riunione del 21/11)

Si lancia una pozione e chi viene colpito ne riceve gli effetti. Non serve nessun `.esp`: è un modulo della gamemode, come il mod-menu admin.

## Come si usa

| Tasto | Cosa fa |
|---|---|
| **H** | sceglie la pozione da lanciare; premendo ancora passa alla successiva |
| **G** | la lancia nella direzione in cui guardi |

- Una pozione lanciata è persa anche se non colpisce. Si lancia al massimo una volta ogni secondo e mezzo.
- Da fermi, in piano, arriva a circa 10 metri; mirando più in alto va più lontano.
- Colpisce un solo bersaglio, il primo sulla traiettoria. Non attraversa i muri.
- Cibo e bevande non si lanciano.

## Che effetto fa

| Pozione | Su un giocatore | Su una creatura |
|---|---|---|
| Cura, magicka, vigore | sì | sì |
| Veleni che danneggiano salute, magicka, stamina (anche persistenti) | sì | sì |
| Rallentamento, paralisi | sì | sì |
| Resistenze, rigenera, invisibilità, cura malattie… | sì, come se la bevesse | no |
| Veleni che "devastano" (abbassano il massimo) o rallentano la rigenerazione | no | no |

## File

| File | Cosa è |
|---|---|
| `pozioni-lanciabili.js` | Parte server: controlla il lancio, toglie la pozione, applica gli effetti. In alto ci sono i valori da regolare (distanza massima, tetto della durata) |
| `pozioni-lanciabili-client.js` | Parte di gioco: tasti, volo della bottiglia, chi viene colpito. In alto ci sono tasti, velocità e gravità |
| `prove/prova.js` | Prova con un finto SkyMP: `node prove/prova.js` |

Il launcher li carica da `client_pack/AtronachLauncher/config.json` → `gamemode.moduli`. Per spegnere tutto basta togliere quella voce.

## Come provarla

Serve essere admin, per darsi le pozioni con il mod-menu (F7 → Oggetti → ID libero):
`3eadd` cura minore, `3a5a4` veleno, `65a6f` veleno persistente, `65a6a` paralisi, `39b4a` resistenza al fuoco.

**Da soli:**
1. Evoca una mucca (`evoca_mucca_1` in console) e dalle un colpo.
2. Lancia un veleno: compare "Hai colpito la creatura" e la vita scende.
3. Lancia una cura: la vita risale.
4. Lancia veleno persistente e paralisi.
5. Lancia contro un muro con la mucca dietro: non deve succedere niente.

**In due:** ripeti sull'altro giocatore, poi prova la resistenza al fuoco. L'altro deve vedere volare la bottiglia.

Nella cartella del server, `pozioni-lanciabili-log.txt` scrive ogni lancio e la vita del bersaglio prima e dopo.

**Da guardare con attenzione:** se la bottiglia si vede volare bene; se la mira è comoda; se la paralisi finisce da sola; se la pozione "bevuta" non resta nell'inventario di chi è stato colpito.

**Cosa manca:** animazione del lancio, rumore e schizzo del vetro. Se la bottiglia manca il bersaglio, sparisce e basta.
