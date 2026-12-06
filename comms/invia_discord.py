"""Invia messaggi del team al canale Discord tramite webhook.

Uso (eseguito dalle GitHub Actions in .github/workflows/):
  python comms/invia_discord.py messaggio   -> pubblica comms/messaggio_settimana.md
  python comms/invia_discord.py promemoria  -> se domani c'è la riunione, pubblica il promemoria
  python comms/invia_discord.py promemoria --ora 12  -> come sopra, ma solo se in Italia sono le 12
  python comms/invia_discord.py gamemode    -> avvisa i giocatori che la gamemode è cambiata (cosa cambia)
  python comms/invia_discord.py inizia_qui  -> pubblica la guida per i nuovi giocatori (comms/discord/inizia_qui.md)

I webhook arrivano dalle variabili d'ambiente (GitHub → Settings → Secrets and variables → Actions),
uno per canale. Non vanno mai scritti nel repo, che è pubblico.
  DISCORD_WEBHOOK_URL         canale del team (messaggio della settimana, promemoria)
  DISCORD_WEBHOOK_GAMEMODE    canale degli aggiornamenti per i giocatori (se manca: quello del team)
  DISCORD_WEBHOOK_INIZIA_QUI  canale #inizia-qui per i nuovi giocatori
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


def invia(testo: str, *variabili: str) -> None:
    """Pubblica il testo con il primo webhook impostato tra le variabili indicate."""
    variabili = variabili or ("DISCORD_WEBHOOK_URL",)
    url = next((os.environ[v] for v in variabili if os.environ.get(v)), None)
    if not url:
        # Avviso (non errore): prima del setup del webhook le Action non devono fallire.
        print(f"::warning::{' / '.join(variabili)} non impostato: messaggio NON inviato. Vedi comms/README.md.")
        return
    if len(testo) > 2000:
        sys.exit(f"Messaggio troppo lungo per Discord ({len(testo)}/2000 caratteri).")
    corpo = json.dumps({"content": testo}).encode("utf-8")
    req = urllib.request.Request(url, data=corpo, headers={
        "Content-Type": "application/json",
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


CARTELLA_GAMEMODE = "team/davide/skymp-server"


def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout.strip()


def gamemode() -> None:
    """Avviso per i giocatori: la gamemode su main è cambiata. Elenca i messaggi dei commit
    tra PRIMA e DOPO (le variabili che passa l'Action) che toccano la cartella della gamemode."""
    prima, dopo = os.environ.get("PRIMA", ""), os.environ.get("DOPO", "HEAD")
    try:
        if not prima or set(prima) == {"0"}:
            raise ValueError
        git("cat-file", "-e", prima)
        intervallo = [f"{prima}..{dopo}"]
    except (ValueError, subprocess.CalledProcessError):
        intervallo = ["-1", dopo]   # niente "prima" (lancio a mano): solo l'ultimo cambiamento
    righe = [r for r in git("log", "--no-merges", "--format=%s", *intervallo, "--", CARTELLA_GAMEMODE).splitlines() if r.strip()]
    if not righe:
        print("Nessun commit della gamemode in questo push: niente da avvisare.")
        return
    oggi = dt.datetime.now(FUSO)
    testa = [f"🛡️ **La gamemode di Atronach RP è stata aggiornata** ({oggi.day} {MESI[oggi.month - 1]})", "", "**Cosa cambia:**"]
    coda = ["", "✅ **Non devi fare niente:** il launcher la scarica da solo la prossima volta che lo apri.",
            "Non hai ancora il launcher? Guarda il canale **#inizia-qui**."]
    voci, spazio = [], 2000 - len("\n".join(testa + coda)) - 40
    for r in reversed(righe):   # dal più vecchio al più recente
        v = f"• {r[:300]}"
        if len(v) + 1 > spazio:
            voci.append(f"• …e altre {len(righe) - len(voci)} modifiche")
            break
        voci.append(v)
        spazio -= len(v) + 1
    invia("\n".join(testa + voci + coda), "DISCORD_WEBHOOK_GAMEMODE", "DISCORD_WEBHOOK_URL")


def inizia_qui() -> None:
    """Pubblica la guida per i nuovi giocatori: un messaggio Discord per ogni blocco del file,
    separati da una riga con solo ---8<---."""
    testo = (COMMS / "discord" / "inizia_qui.md").read_text(encoding="utf-8")
    testo = re.sub(r"<!--.*?-->", "", testo, flags=re.S)          # le note per il team non si pubblicano
    blocchi = [b.strip() for b in re.split(r"(?m)^---8<---\s*$", testo)]
    blocchi = [b for b in blocchi if b]
    for b in blocchi:
        if len(b) > 2000:
            sys.exit(f"Un messaggio della guida è troppo lungo per Discord ({len(b)}/2000 caratteri):\n{b[:80]}…")
    for b in blocchi:
        invia(b, "DISCORD_WEBHOOK_INIZIA_QUI")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["messaggio"]:
        messaggio()
    elif args == ["gamemode"]:
        gamemode()
    elif args == ["inizia_qui"]:
        inizia_qui()
    elif args[:1] == ["promemoria"] and len(args) in (1, 3) and (len(args) == 1 or args[1] == "--ora"):
        promemoria(int(args[2]) if len(args) == 3 else None)
    else:
        sys.exit("Uso: python comms/invia_discord.py messaggio | promemoria [--ora HH] | gamemode | inizia_qui")
