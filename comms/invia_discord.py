"""Invia messaggi del team e dei giocatori ai canali Discord tramite webhook.

Uso (eseguito dalle GitHub Actions in .github/workflows/):
  python comms/invia_discord.py messaggio   -> pubblica comms/messaggio_settimana.md
  python comms/invia_discord.py promemoria  -> se domani c'è la riunione, pubblica il promemoria
  python comms/invia_discord.py promemoria --ora 12  -> come sopra, ma solo se in Italia sono le 12
  python comms/invia_discord.py launcher AtronachRP.zip -> manda ai giocatori lo zip del launcher nuovo (allegato)
  python comms/invia_discord.py inizia_qui  -> pubblica la guida per i nuovi giocatori (comms/discord/inizia_qui.md)
                                               e sotto lo zip del launcher più recente

I webhook arrivano dalle variabili d'ambiente (GitHub → Settings → Secrets and variables → Actions),
uno per canale. Non vanno mai scritti nel repo, che è pubblico.
  DISCORD_WEBHOOK_URL         canale del team (messaggio della settimana, promemoria)
  DISCORD_WEBHOOK_GIOCATORI   canale #inizia-qui dei giocatori (guida + zip del launcher)
"""

import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path
from typing import Optional
from zoneinfo import ZoneInfo

COMMS = Path(__file__).parent
FUSO = ZoneInfo("Europe/Rome")
GIORNI = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"]
MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio",
        "agosto", "settembre", "ottobre", "novembre", "dicembre"]
CARTELLA_LAUNCHER = "client_pack/AtronachLauncher"
LINK_ZIP = "https://github.com/Kod113/SkyrimRPServer/releases/download/launcher/AtronachRP.zip"


def invia(testo: str, *variabili: str, allegato: Optional[Path] = None) -> None:
    """Pubblica il testo (e, se c'è, un file allegato) con il primo webhook impostato tra le variabili indicate."""
    variabili = variabili or ("DISCORD_WEBHOOK_URL",)
    url = next((os.environ[v] for v in variabili if os.environ.get(v)), None)
    if not url:
        # Avviso (non errore): prima del setup del webhook le Action non devono fallire.
        print(f"::warning::{' / '.join(variabili)} non impostato: messaggio NON inviato. Vedi comms/README.md.")
        return
    if len(testo) > 2000:
        sys.exit(f"Messaggio troppo lungo per Discord ({len(testo)}/2000 caratteri).")
    payload = json.dumps({"content": testo}).encode("utf-8")
    if allegato is None:
        corpo, tipo = payload, "application/json"
    else:
        # multipart/form-data: il testo (payload_json) e il file (files[0])
        confine = "----atronach" + os.urandom(8).hex()
        corpo = (f"--{confine}\r\nContent-Disposition: form-data; name=\"payload_json\"\r\n"
                 f"Content-Type: application/json\r\n\r\n").encode() + payload + (
                 f"\r\n--{confine}\r\nContent-Disposition: form-data; name=\"files[0]\"; filename=\"{allegato.name}\"\r\n"
                 f"Content-Type: application/zip\r\n\r\n").encode() + allegato.read_bytes() + f"\r\n--{confine}--\r\n".encode()
        tipo = f"multipart/form-data; boundary={confine}"
    req = urllib.request.Request(url, data=corpo, headers={
        "Content-Type": tipo,
        "User-Agent": "SkyrimRPServer-comms",
    })
    with urllib.request.urlopen(req) as r:
        print(f"Inviato su Discord (HTTP {r.status}).")


def messaggio() -> None:
    invia((COMMS / "messaggio_settimana.md").read_text(encoding="utf-8").strip())


def promemoria(ora_invio: Optional[int] = None) -> None:
    adesso = dt.datetime.now(FUSO)
    # Le Action girano in UTC: con l'ora legale/solare si lancia due volte e si invia
    # solo nell'ora italiana giusta.
    if ora_invio is not None and adesso.hour != ora_invio:
        print(f"Nessun promemoria: in Italia sono le {adesso:%H:%M}, si invia alle {ora_invio}:00.")
        return
    riunione = json.loads((COMMS / "prossima_riunione.json").read_text(encoding="utf-8"))
    data = dt.date.fromisoformat(riunione["data"])
    domani = adesso.date() + dt.timedelta(days=1)
    if data != domani:
        print(f"Nessun promemoria: la riunione è il {data}, domani è il {domani}.")
        return
    quando = f"{GIORNI[data.weekday()]} {data.day} {MESI[data.month - 1]}"
    righe = [f"⏰ **Promemoria:** domani, **{quando}**, c'è la riunione di SkyrimRP"]
    if riunione.get("ora"):
        righe[0] += f" alle **{riunione['ora']}**"
    if riunione.get("luogo"):
        righe.append(f"📍 {riunione['luogo']}")
    if riunione.get("note"):
        righe.append(f"📋 {riunione['note']}")
    invia("\n".join(righe))


def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout.strip()


def launcher(zip_path: str) -> None:
    """Manda nel canale dei giocatori lo zip del launcher nuovo, con versione e novità
    (i messaggi dei commit tra PRIMA e DOPO che toccano il launcher, se l'Action li passa)."""
    versione = "?"
    m = re.search(r"\$Versione = '([^']+)'", (COMMS.parent / CARTELLA_LAUNCHER / "launcher.ps1").read_text(encoding="utf-8-sig"))
    if m:
        versione = m.group(1)
    novita = []
    prima, dopo = os.environ.get("PRIMA", ""), os.environ.get("DOPO", "HEAD")
    if prima and set(prima) != {"0"}:
        try:
            git("cat-file", "-e", prima)
            novita = [r for r in git("log", "--no-merges", "--format=%s", f"{prima}..{dopo}", "--",
                                     CARTELLA_LAUNCHER, "pacchetto_giocatori/LEGGIMI.txt").splitlines() if len(r.strip()) > 2]   # niente commit "."
        except subprocess.CalledProcessError:
            pass
    oggi = dt.datetime.now(FUSO)
    righe = [f"📦 **Launcher Atronach RP v{versione}** ({oggi.day} {MESI[oggi.month - 1]})",
             "⬇️ **Nuovo giocatore?** Scarica il file **AtronachRP.zip** qui sotto e segui i passi qui sopra.",
             "🔄 **Hai già il launcher?** Non devi fare niente: si aggiorna da solo quando lo apri."]
    if novita:
        righe += ["", "**Novità:**"]
        spazio = 2000 - len("\n".join(righe)) - 60
        for i, r in enumerate(reversed(novita)):   # dal più vecchio al più recente
            v = f"• {r[:200]}"
            if len(v) + 1 > spazio:
                righe.append(f"• …e altre {len(novita) - i} modifiche")
                break
            righe.append(v)
            spazio -= len(v) + 1
    invia("\n".join(righe), "DISCORD_WEBHOOK_GIOCATORI", allegato=Path(zip_path))


def inizia_qui() -> None:
    """Pubblica la guida per i nuovi giocatori: un messaggio Discord per ogni blocco del file,
    separati da una riga con solo ---8<---. Sotto, lo zip del launcher più recente."""
    testo = (COMMS / "discord" / "inizia_qui.md").read_text(encoding="utf-8")
    testo = re.sub(r"<!--.*?-->", "", testo, flags=re.S)          # le note per il team non si pubblicano
    blocchi = [b.strip() for b in re.split(r"(?m)^---8<---\s*$", testo)]
    blocchi = [b for b in blocchi if b]
    for b in blocchi:
        if len(b) > 2000:
            sys.exit(f"Un messaggio della guida è troppo lungo per Discord ({len(b)}/2000 caratteri):\n{b[:80]}…")
    for b in blocchi:
        invia(b, "DISCORD_WEBHOOK_GIOCATORI")
    if not os.environ.get("DISCORD_WEBHOOK_GIOCATORI"):
        return
    zip_path = Path("AtronachRP.zip")
    req = urllib.request.Request(LINK_ZIP, headers={"User-Agent": "SkyrimRPServer-comms"})
    try:
        with urllib.request.urlopen(req) as r:
            zip_path.write_bytes(r.read())
    except Exception as e:
        print(f"::warning::Zip del launcher non scaricato ({e}): lancia a mano l'Action 'Pacchetto launcher'.")
        return
    launcher(str(zip_path))


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["messaggio"]:
        messaggio()
    elif len(args) == 2 and args[0] == "launcher":
        launcher(args[1])
    elif args == ["inizia_qui"]:
        inizia_qui()
    elif args[:1] == ["promemoria"] and len(args) in (1, 3) and (len(args) == 1 or args[1] == "--ora"):
        promemoria(int(args[2]) if len(args) == 3 else None)
    else:
        sys.exit("Uso: python comms/invia_discord.py messaggio | promemoria [--ora HH] | launcher FILE.zip | inizia_qui")
