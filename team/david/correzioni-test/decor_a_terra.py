"""Riporta a terra il decor sospeso degli accampamenti dei giganti (segnalazione S-03 di Giacomo, 9/12/2026).

Terreno stimato per ogni accampamento dai punti con la quota vera di Skyrim.esm (giganti-punti.json:
centro, posti di giganti e mammut, forzieri): piano dei minimi quadrati + correzione dei residui pesata
sulla distanza. In tutti e 4 gli accampamenti due gruppi stanno ~250-340 unita' sopra il terreno:
  - gruppo centrale (focolare grande, luce/bagliore, lastre e ossa appese entro 700 dal centro);
  - fuoco piccolo con fumo e pelle appesa.
Ogni gruppo si abbassa tutto insieme (le distanze tra i pezzi restano quelle di Skyrim), fino a
portare il suo fuoco a terra. Gli altri oggetti non si toccano.
Uso: python3 decor_a_terra.py <cartella skymp-server>   (riscrive giganti-decor.json e stampa le modifiche)
"""
import json, math, sys, os

cart = sys.argv[1] if len(sys.argv) > 1 else "."
P = json.load(open(os.path.join(cart, "giganti-punti.json"), encoding="utf-8"))["campi"]
pD = os.path.join(cart, "giganti-decor.json")
D = json.load(open(pD, encoding="utf-8"))

def terreno(c):
    pts = [(c["x"], c["y"], c["z"])] + [(m["x"], m["y"], m["z"]) for m in c["membri"]] + [(f["x"], f["y"], f["z"]) for f in c["forzieri"]]
    # piano z = a x + b y + d (minimi quadrati, equazioni normali 3x3)
    S = [[0.0] * 4 for _ in range(3)]
    for x, y, z in pts:
        v = (x, y, 1.0)
        for i in range(3):
            for j in range(3): S[i][j] += v[i] * v[j]
            S[i][3] += v[i] * z
    for i in range(3):  # Gauss-Jordan
        p = max(range(i, 3), key=lambda r: abs(S[r][i])); S[i], S[p] = S[p], S[i]
        for r in range(3):
            if r != i:
                k = S[r][i] / S[i][i]
                for j in range(4): S[r][j] -= k * S[i][j]
    a, b, d = (S[i][3] / S[i][i] for i in range(3))
    res = [(x, y, z - (a * x + b * y + d)) for x, y, z in pts]
    def T(x, y):
        w = [(1.0 / max(1.0, math.hypot(x - px, y - py)) ** 2, r) for px, py, r in res]
        return a * x + b * y + d + sum(wi * r for wi, r in w) / sum(wi for wi, _ in w)
    return T

FUOCO_GRANDE, FUOCO_PICCOLO = "GiantCampfire01BurningNoLand", "Campfire01Burning"
cambi = 0
for c in P:
    cid = str(c["id"]); T = terreno(c); L = D[cid]
    dz = lambda e: e["z"] - T(e["x"], e["y"])
    g = next(e for e in L if e["ed"] == FUOCO_GRANDE)
    p = next(e for e in L if e["ed"] == FUOCO_PICCOLO)
    gruppo_p = [e for e in L if math.hypot(e["x"] - p["x"], e["y"] - p["y"]) < 60]   # fuoco piccolo, fumo, pelle appesa
    gruppo_g = [e for e in L if e not in gruppo_p and math.hypot(e["x"] - c["x"], e["y"] - c["y"]) < 700 and dz(e) > 150]
    for gruppo, fuoco in ((gruppo_g, g), (gruppo_p, p)):
        giu = round(dz(fuoco))
        if giu < 100: continue   # gia' a terra
        for e in gruppo:
            prima = e["z"]; e["z"] = int(round(e["z"] - giu)); cambi += 1
            print("campo %s  %-32s z %8.1f -> %8.1f  (sopra il terreno: %4d -> %4d)" % (cid, e["ed"], prima, e["z"], round(prima - T(e["x"], e["y"])), round(dz(e))))
json.dump(D, open(pD, "w", encoding="utf-8"))
print("oggetti abbassati:", cambi)
