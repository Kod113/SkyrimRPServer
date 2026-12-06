"""Scrive versione.json per lo zip del launcher (lo usa la Action "Pacchetto launcher").

versione.json dice al launcher di un giocatore quale commit e quali file ha:
  {"commit": "<ultimo commit di client_pack/AtronachLauncher>", "file": {"launcher.ps1": "<hash git>", ...}}
A ogni apertura il launcher lo confronta con GitHub e scarica solo i file cambiati.
Uso: python3 comms/versione_launcher.py > versione.json
"""

import json
import subprocess

CARTELLA = "client_pack/AtronachLauncher"
ESCLUSI = {"README.md"}   # come aggiornamento_launcher.escludi in config.json

commit = subprocess.check_output(["git", "log", "-1", "--format=%H", "--", CARTELLA], text=True).strip()
file = {}
for voce in subprocess.check_output(["git", "ls-tree", "-r", "-z", commit, "--", CARTELLA], text=True).split("\0"):
    if not voce:
        continue
    info, percorso = voce.split("\t", 1)
    rel = percorso[len(CARTELLA) + 1:]
    if rel not in ESCLUSI:
        file[rel] = info.split()[2]
print(json.dumps({"commit": commit, "file": file}, indent=2, ensure_ascii=False))
