#!/bin/bash
# Crea RebornRP_Giacomo.zip: launcher Atronach + gamemode attuale di Davide + script di questo pacchetto.
# Si lancia quando Davide aggiorna la gamemode (o il launcher cambia):  bash team/david/pacchetto_giacomo/crea_pacchetto.sh
set -e

QUI="$(cd "$(dirname "$0")" && pwd)"            # team/david/pacchetto_giacomo
REPO="$(cd "$QUI/../../.." && pwd)"             # radice del repo
SRV="$REPO/team/davide/skymp-server"            # gamemode di Davide (solo lettura)
LAU="$REPO/client_pack/AtronachLauncher"        # launcher Atronach (solo lettura)
TMP="$(mktemp -d)"
P="$TMP/Reborn RP - Giacomo"

mkdir -p "$P/launcher" "$P/gamemode/client" "$P/script"

# Launcher: tutto tranne il README; nel config.json il "mondo" del launcher si spegne
# (il server lo gestiscono i nostri script, con le impostazioni di Davide)
cp -R "$LAU/." "$P/launcher/"
rm -f "$P/launcher/README.md"
sed 's/"attivo": true/"attivo": false/' "$LAU/config.json" > "$P/launcher/config.json"
grep -q '"attivo": false' "$P/launcher/config.json" || { echo "ERRORE: in config.json non trovo \"attivo\""; exit 1; }

# Gamemode: codice, guardiano, dati letti dal gamemode; client modificato a parte
cp "$SRV/gamemode.js" "$SRV/guardiano.ps1" "$SRV"/*.json "$SRV"/raccolta-*.txt "$P/gamemode/"
cp "$SRV/skymp5-client.js" "$P/gamemode/client/"

# Script e file per Giacomo
cp "$QUI/script/"*.ps1 "$P/script/"
cp "$QUI/bat/"*.bat "$QUI/LEGGIMI.txt" "$QUI/Diario dei test.txt" "$P/"

# Fine riga di Windows (CRLF) per .bat, .ps1 e .txt scritti da noi e per i .bat del launcher
find "$P" -maxdepth 2 \( -name '*.bat' -o -name '*.txt' \) -not -path '*/gamemode/*' -exec perl -pi -e 's/\r?\n/\r\n/' {} +
find "$P/script" -name '*.ps1' -exec perl -pi -e 's/\r?\n/\r\n/' {} +

# Data del pacchetto (per capire quale versione ha Giacomo)
{ echo "Pacchetto creato il $(date '+%d/%m/%Y %H:%M')"; echo "Gamemode: $(cd "$REPO" && git log -1 --format='%h del %ad (%an)' --date=format:'%d/%m/%Y' -- team/davide/skymp-server 2>/dev/null)"; } | perl -pe 's/\r?\n/\r\n/' > "$P/VERSIONE.txt"

(cd "$TMP" && zip -qr "pacchetto.zip" "Reborn RP - Giacomo")
cp "$TMP/pacchetto.zip" "$QUI/RebornRP_Giacomo.zip"
rm -rf "$TMP"
echo "Fatto: $QUI/RebornRP_Giacomo.zip"
