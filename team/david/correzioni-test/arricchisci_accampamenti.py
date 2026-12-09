"""Aggiunge decorazioni agli accampamenti dei giganti (segnalazione S-05 di Giacomo, 9/12/2026).

Usa solo oggetti gia' presenti nella copia di Davide (fieno, spiedi, mortaio, ossa), messi sul terreno stimato
(stesso metodo di decor_a_terra.py) tra 600 e 950 unita' dal centro: dentro l'anello dei punti con quota vera,
lontano da giganti, mammut, forzieri e dagli altri oggetti. Le aggiunte hanno "agg": 1, cosi' rilanciando
lo script non si duplicano. Uso: python3 arricchisci_accampamenti.py <cartella skymp-server>
"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

cart = sys.argv[1] if len(sys.argv) > 1 else "."
P = json.load(open(os.path.join(cart, "giganti-punti.json"), encoding="utf-8"))["campi"]
pD = os.path.join(cart, "giganti-decor.json")
D = json.load(open(pD, encoding="utf-8"))

def terreno(c):   # come in decor_a_terra.py: piano dei minimi quadrati + correzione dei residui
    pts = [(c["x"], c["y"], c["z"])] + [(m["x"], m["y"], m["z"]) for m in c["membri"]] + [(f["x"], f["y"], f["z"]) for f in c["forzieri"]]
    S = [[0.0] * 4 for _ in range(3)]
    for x, y, z in pts:
        v = (x, y, 1.0)
        for i in range(3):
            for j in range(3): S[i][j] += v[i] * v[j]
            S[i][3] += v[i] * z
    for i in range(3):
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

# (nome interno, scostamento dal terreno): scostamenti medi degli stessi oggetti gia' a terra nella copia di Davide
AGGIUNTE = [("HayMound01", -30), ("HayMound02", -30), ("HayMoundL01", -20), ("GiantSpit01", 15), ("GiantSpit01", 15),
            ("GiantMortar01", -15), ("BoneDeerSkull", 0), ("BoneHumanRibcage", 0)]
nuovi = 0
for c in P:
    cid = str(c["id"]); L = D[cid]
    if any(e.get("agg") for e in L): continue   # gia' arricchito
    T = terreno(c); rnd = random.Random(1000 + c["id"])
    modello = {e["ed"]: e for e in L}
    occupati = [(m["x"], m["y"]) for m in c["membri"]] + [(f["x"], f["y"]) for f in c["forzieri"]] + [(e["x"], e["y"]) for e in L]
    for ed, off in AGGIUNTE:
        m = modello[ed]
        for _ in range(400):
            ang, r = rnd.uniform(0, 2 * math.pi), rnd.uniform(600, 950)
            x, y = c["x"] + r * math.cos(ang), c["y"] + r * math.sin(ang)
            if all(math.hypot(x - ox, y - oy) > 260 for ox, oy in occupati): break
        else:
            continue
        rot = list(m["r"]); rot[2] = round(rnd.uniform(0, 360), 1)
        L.append({"base": m["base"], "ed": ed, "x": int(round(x)), "y": int(round(y)), "z": int(round(T(x, y) + off)), "r": rot, "agg": 1})
        occupati.append((x, y)); nuovi += 1
        print("campo %s  + %-18s a %4d dal centro" % (cid, ed, math.hypot(x - c["x"], y - c["y"])))
json.dump(D, open(pD, "w", encoding="utf-8"))
print("decorazioni aggiunte:", nuovi)
