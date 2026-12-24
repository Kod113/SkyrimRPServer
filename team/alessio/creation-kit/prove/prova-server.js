// Prova della parte server del Creation Kit con un finto SkyMP (mp) e un finto Skyrim.esm.
// Uso: node prove/prova-server.js   (dalla cartella creation-kit). Non serve il gioco.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib"), assert = require("assert");
const SRC = path.resolve(__dirname, "..", "creation-kit.js");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ck-"));
process.chdir(dir);

// ---------- finto .esm: TES4, un gruppo CELL da saltare, STAT (3 record, uno compresso, uno marker), FURN, MISC
function sub(t, buf) { const h = Buffer.alloc(6); h.write(t, 0, "latin1"); h.writeUInt16LE(buf.length, 4); return Buffer.concat([h, buf]); }
function z(s) { return Buffer.from(s + "\0", "latin1"); }
function rec(t, id, data, flags) {
  flags = flags || 0;
  let body = data;
  if (flags & 0x40000) { const c = zlib.deflateSync(data); const l = Buffer.alloc(4); l.writeUInt32LE(data.length); body = Buffer.concat([l, c]); }
  const h = Buffer.alloc(24); h.write(t, 0, "latin1"); h.writeUInt32LE(body.length, 4); h.writeUInt32LE(flags, 8); h.writeUInt32LE(id, 12);
  return Buffer.concat([h, body]);
}
function grup(label, recs) {
  const body = Buffer.concat(recs); const h = Buffer.alloc(24); h.write("GRUP", 0, "latin1"); h.writeUInt32LE(body.length + 24, 4); h.write(label, 8, "latin1"); h.writeInt32LE(0, 12);
  return Buffer.concat([h, body]);
}
const esm = Buffer.concat([
  rec("TES4", 0, Buffer.concat([sub("HEDR", Buffer.alloc(12))])),
  grup("CELL", [rec("CELL", 0x100, sub("EDID", z("UnaCella")))]),
  grup("STAT", [
    rec("STAT", 0x1001, Buffer.concat([sub("EDID", z("WRHouse01")), sub("MODL", z("Architecture\\Whiterun\\WRHouse01.nif"))])),
    rec("STAT", 0x1002, Buffer.concat([sub("EDID", z("RockCliff05")), sub("MODL", z("Landscape\\Rocks\\RockCliff05.nif"))]), 0x40000),
    rec("STAT", 0x1003, Buffer.concat([sub("EDID", z("XMarker")), sub("MODL", z("Marker_X.nif"))])),
  ]),
  grup("FURN", [rec("FURN", 0x2001, Buffer.concat([sub("EDID", z("CommonChair01")), sub("MODL", z("Furniture\\Common\\Chair01.nif"))]))]),
  grup("MISC", [rec("MISC", 0x3001, Buffer.concat([sub("EDID", z("BasicPlate01")), sub("MODL", z("Clutter\\Common\\Plate01.nif"))]))]),
  grup("CONT", [rec("CONT", 0x4001, Buffer.concat([sub("EDID", z("TreasCWImperialChest")), sub("MODL", z("Clutter\\Containers\\Chest01.nif"))]))]),
  grup("DOOR", [rec("DOOR", 0x4002, Buffer.concat([sub("EDID", z("CommonDoor01")), sub("MODL", z("Architecture\\Whiterun\\WRDoor01.nif"))]))]),
  grup("KEYM", [rec("KEYM", 0x5001, Buffer.concat([sub("EDID", z("TestKeyHouse")), sub("MODL", z("Clutter\\Key\\Key01.nif"))]))]),
]);
fs.writeFileSync(path.join(dir, "Skyrim.esm"), esm);
fs.writeFileSync(path.join(dir, "server-settings.json"), JSON.stringify({ dataDir: "data", loadOrder: [path.join(dir, "Skyrim.esm")] }));
fs.writeFileSync(path.join(dir, "admins.json"), "[]");

// ---------- finto mp
const F = {}; let prossimo = 0xff000100;
const ADMIN = 0xff000001, PLAYER = 0xff000002;
F[ADMIN] = { pos: [1000, 2000, 300], angle: [0, 0, 90], cell: "3c:Skyrim.esm", pid: 1, user: 0, name: "Alessio" };
F[PLAYER] = { pos: [1200, 2000, 300], angle: [0, 0, 0], cell: "3c:Skyrim.esm", pid: 77, user: 1, name: "Altro" };
F[0x5000] = { pos: [1100, 2100, 300], angle: [0, 0, 45], cell: "3c:Skyrim.esm", base: 0x1001, espm: true };   // casa originale
const pacchetti = []; const ev = {};
global.mp = {
  get(id, p) {
    if (id === 0 && p === "onlinePlayers") return [ADMIN, PLAYER];
    const f = F[id]; if (!f) throw new Error("form " + id.toString(16) + " non esiste");
    if (p === "pos") return f.pos.slice(); if (p === "angle") return f.angle.slice(); if (p === "worldOrCellDesc") return f.cell;
    if (p === "profileId") return f.pid; if (p === "appearance") return { name: f.name }; if (p === "isDeleted") return !!f.deleted; if (p === "isDisabled") return !!f.disabled;
    if (p === "locationalData") return { cellOrWorldDesc: f.cell, pos: f.pos.slice(), rot: f.angle.slice() };
    if (p === "inventory") return f.inv ? JSON.parse(JSON.stringify(f.inv)) : { entries: [] };
    return undefined;
  },
  set(id, p, v) { const f = F[id]; if (!f) throw new Error("no"); if (p === "isDisabled") f.disabled = v; if (p === "inventory") f.inv = v; if (p === "locationalData") { f.pos = v.pos; f.cell = v.cellOrWorldDesc; } },
  place(base) { const id = prossimo++; F[id] = { pos: [0, 0, 0], angle: [0, 0, 0], cell: "3c:Skyrim.esm", base: base }; return id; },
  getDescFromId(id) { return id >= 0xff000000 ? id.toString(16) : id.toString(16) + ":Skyrim.esm"; },
  callPapyrusFunction(kind, cls, m, self, args) {
    const id = parseInt(String(self.desc).split(":")[0], 16); const f = F[id]; if (!f) throw new Error("self mancante");
    if (m === "MoveTo") { const t = F[parseInt(String(args[0].desc).split(":")[0], 16)]; f.pos = [t.pos[0] + args[1], t.pos[1] + args[2], t.pos[2] + args[3]]; f.cell = t.cell; }
    else if (m === "SetAngle") f.angle = args.slice(0, 3);
    else if (m === "SetPosition") f.pos = args.slice(0, 3);
    else if (m === "Disable") f.disabled = true; else if (m === "Enable") f.disabled = false;
    else if (m === "Delete") { if (id >= 0xff000000) f.deleted = true; }
    else if (m === "BlockActivation") f.bloccato = args[0];
  },
  getUserByActor(a) { return F[a] && F[a].user !== undefined ? F[a].user : 65535; },
  getUserActor(u) { return u === 0 ? ADMIN : u === 1 ? PLAYER : 0; },
  sendCustomPacket(u, s) { pacchetti.push({ u: u, p: JSON.parse(s) }); },
  lookupEspmRecordById(id) { return { record: { type: "STAT", editorId: "?" } }; },
  on(n, fn) { ev[n] = fn; },
};
function invia(actor, req) { ev.customPacket(F[actor].user, JSON.stringify({ customPacketType: "rbCk", req: req })); }
function ultimo(u, tipo) { for (let i = pacchetti.length - 1; i >= 0; i--) { const x = pacchetti[i]; if (x.u === u && x.p.customPacketType === "rbCkUi" && (!tipo || x.p.ui.tipo === tipo)) return x.p.ui; } return null; }
function mondo(u) { return pacchetti.filter(function (x) { return x.u === u && x.p.customPacketType === "rbCkMondo"; }); }

const attivati = []; mp.onActivate = function (t, c) { attivati.push(t); return true; };   // il controllo della gamemode
const ck = require(SRC);
let ok = 0; function prova(nome, fn) { fn(); ok++; console.log("ok  " + nome); }

prova("catalogo letto dal .esm (salta marker, legge record compressi, categorie)", function () {
  const c = ck.costruisciCatalogo("prova");
  const eds = c.voci.map(function (v) { return v[2]; }).sort();
  assert.deepStrictEqual(eds, ["BasicPlate01", "CommonChair01", "CommonDoor01", "RockCliff05", "TreasCWImperialChest", "WRHouse01"]);
  const casa = c.voci.find(function (v) { return v[2] === "WRHouse01"; });
  assert.strictEqual(casa[4], "edifici"); assert.strictEqual(casa[5], "Whiterun"); assert.strictEqual(casa[0], 0x1001);
  assert.strictEqual(c.voci.find(function (v) { return v[2] === "RockCliff05"; })[4], "natura");
  assert.strictEqual(c.voci.find(function (v) { return v[2] === "CommonChair01"; })[4], "arredo");
  assert.ok(fs.existsSync("creation-kit-catalogo.json"));
});
prova("non admin: rifiutato", function () {
  invia(PLAYER, { op: "apri" });
  assert.strictEqual(ultimo(1, "vista").admin, false);
  invia(PLAYER, { op: "piazza", base: 0x1001, pos: [1200, 2200, 300] });
  assert.strictEqual(Object.keys(ck.MONDO.oggetti).length, 0);
});
prova("admin apre e cerca", function () {
  invia(ADMIN, { op: "apri" });
  const v = ultimo(0, "vista"); assert.ok(v.admin); assert.strictEqual(v.totCatalogo, 6);
  invia(ADMIN, { op: "cerca", q: "house" });
  const r = ultimo(0, "risultati"); assert.strictEqual(r.tot, 1); assert.strictEqual(r.lista[0][2], "WRHouse01");
  invia(ADMIN, { op: "cerca", cat: "arredo" }); assert.strictEqual(ultimo(0, "risultati").lista[0][2], "CommonChair01");
});
let nuovo;
prova("piazza: crea, sposta davanti, salva, avvisa tutti (con la base, per riconoscere le copie fantasma)", function () {
  invia(ADMIN, { op: "piazza", base: 0x1001, pos: [1250, 2000, 300], rot: [0, 0, 270], scala: 1, suolo: 1 });
  const ann = mondo(1).slice(-1)[0].p.lista[0]; assert.strictEqual(ann.n, 1); assert.strictEqual(ann.b, 0x1001);
  assert.ok(/aggiunge WRHouse01 .*suolo misurato/.test(fs.readFileSync("creation-kit-log.txt", "utf8")), "nel registro: suolo misurato");
  const u = ultimo(0, "piazzato"); assert.ok(u, "manca piazzato"); nuovo = u.ogg.id;
  assert.ok(nuovo >= 0xff000000);
  assert.deepStrictEqual(F[nuovo].pos, [1250, 2000, 300]); assert.deepStrictEqual(F[nuovo].angle, [0, 0, 270]);
  assert.strictEqual(mondo(1).length >= 1, true);
  assert.strictEqual(mondo(1).slice(-1)[0].p.lista[0].i, nuovo);
});
prova("troppo lontano: rifiutato", function () {
  invia(ADMIN, { op: "piazza", base: 0x1001, pos: [999999, 2000, 300] });
  assert.ok(/lontana/.test(ultimo(0).msg));
});
prova("trasforma un oggetto nuovo (posizione, rotazione, scala)", function () {
  invia(ADMIN, { op: "trasforma", id: nuovo, pos: [1300, 2050, 310], rot: [0, 10, 400], scala: 2.5 });
  assert.deepStrictEqual(F[nuovo].pos, [1300, 2050, 310]); assert.deepStrictEqual(F[nuovo].angle, [0, 10, 40]);
  const e = ck.MONDO.oggetti[nuovo]; assert.strictEqual(e.scala, 2.5);
  const ul = mondo(1).slice(-1)[0].p.lista[0]; assert.strictEqual(ul.s, 2.5);
});
prova("originale della mappa: sposta, ricorda com'era", function () {
  invia(ADMIN, { op: "trasforma", id: 0x5000, pos: [1100, 2100, 500], rot: [0, 0, 90], scala: 1.2, prima: { pos: [1100, 2100, 300], rot: [0, 0, 45], scala: 1, base: 0x1001 } });
  const e = ck.MONDO.oggetti[0x5000]; assert.deepStrictEqual(e.orig.pos, [1100, 2100, 300]); assert.deepStrictEqual(e.pos, [1100, 2100, 500]);
  assert.strictEqual(e.ed, "WRHouse01");
  assert.deepStrictEqual(F[0x5000].pos, [1100, 2100, 500]);
});
prova("nascondi e annulla (un piatto; la casa invece non si nasconde)", function () {
  invia(ADMIN, { op: "nascondi", id: 0x5000 });
  assert.ok(!F[0x5000].disabled); assert.ok(/struttura/.test(ultimo(0).msg));
  F[0x5001] = { pos: [1100, 2150, 300], angle: [0, 0, 0], cell: "3c:Skyrim.esm", base: 0x3001, espm: true };
  invia(ADMIN, { op: "nascondi", id: 0x5001, prima: { pos: [1100, 2150, 300], rot: [0, 0, 0], base: 0x3001 } });
  assert.strictEqual(F[0x5001].disabled, true); assert.strictEqual(ck.MONDO.oggetti[0x5001].nascosto, true);
  invia(ADMIN, { op: "annulla" });
  assert.strictEqual(F[0x5001].disabled, false); assert.strictEqual(ck.MONDO.oggetti[0x5001], undefined);
});
prova("ripristina l'originale, poi annulla il ripristino", function () {
  invia(ADMIN, { op: "ripristina", id: 0x5000 });
  assert.strictEqual(ck.MONDO.oggetti[0x5000], undefined); assert.deepStrictEqual(F[0x5000].pos, [1100, 2100, 300]);
  const ul = mondo(1).slice(-1)[0].p.lista[0]; assert.strictEqual(ul.x, 1); assert.deepStrictEqual(ul.p, [1100, 2100, 300]);
  invia(ADMIN, { op: "annulla" });
  assert.deepStrictEqual(ck.MONDO.oggetti[0x5000].pos, [1100, 2100, 500]); assert.deepStrictEqual(ck.MONDO.oggetti[0x5000].orig.pos, [1100, 2100, 300]);
});
prova("duplica, elimina e annulla l'eliminazione (lo ricrea)", function () {
  invia(ADMIN, { op: "duplica", id: nuovo, pos: [1400, 2050, 310] });
  const dup = ultimo(0, "piazzato").ogg.id; assert.notStrictEqual(dup, nuovo); assert.strictEqual(ck.MONDO.oggetti[dup].scala, 2.5);
  invia(ADMIN, { op: "elimina", id: dup });
  assert.strictEqual(F[dup].deleted, true); assert.strictEqual(ck.MONDO.oggetti[dup], undefined);
  invia(ADMIN, { op: "annulla" });
  const ricreati = Object.keys(ck.MONDO.oggetti).map(Number).filter(function (k) { return k >= 0xff000000 && k !== nuovo; });
  assert.strictEqual(ricreati.length, 1); assert.deepStrictEqual(F[ricreati[0]].pos, [1400, 2050, 310]);
});
prova("annulla la creazione: elimina l'oggetto", function () {
  invia(ADMIN, { op: "piazza", base: 0x3001, pos: [1250, 2000, 300] });
  const id = ultimo(0, "piazzato").ogg.id; assert.strictEqual(F[id].bloccato, true, "MISC non raccoglibile");
  invia(ADMIN, { op: "annulla" });
  assert.strictEqual(F[id].deleted, true); assert.strictEqual(ck.MONDO.oggetti[id], undefined);
});
prova("non si eliminano gli oggetti nuovi creati da altri sistemi (es. forzieri dei giganti)", function () {
  const altro = mp.place(0x1001); invia(ADMIN, { op: "elimina", id: altro });
  assert.ok(!F[altro].deleted);
});
prova("vicini, selezione, elenco modifiche, vai", function () {
  invia(ADMIN, { op: "vicini", lista: [[0x5000, 0x1001, 120, "Casa"]] });
  const v = ultimo(0, "vicini"); assert.strictEqual(v.lista[0][4], "WRHouse01"); assert.strictEqual(v.lista[0][6], "modificato");
  invia(ADMIN, { op: "seleziona", id: 0x5000, base: 0x1001 }); assert.strictEqual(ultimo(0, "selezione").ogg.modificato, true);
  invia(ADMIN, { op: "modifiche" }); assert.ok(ultimo(0, "modifiche").lista.length >= 2);
  invia(ADMIN, { op: "vai", id: 0x5000 }); assert.deepStrictEqual(F[ADMIN].pos, [1250, 2100, 530]);
});
prova("baule spostato: il server lo ricrea nel punto nuovo (contenuto compreso), il vecchio sparisce per tutti", function () {
  invia(ADMIN, { op: "piazza", base: 0x4001, pos: [1250, 2000, 300], rot: [0, 0, 90], scala: 1 });
  const b1 = ultimo(0, "piazzato").ogg.id;
  assert.deepStrictEqual(F[b1].inv, { entries: [] }, "il baule aggiunto nasce vuoto (niente bottino del gioco)");
  F[b1].inv = { entries: [{ baseId: 0xf, count: 25 }] };
  invia(ADMIN, { op: "trasforma", id: b1, pos: [1300, 2050, 280], rot: [0, 0, 120], scala: 1 });
  const u = ultimo(0, "selezione"); assert.strictEqual(u.ricreato, 1); assert.strictEqual(u.vecchio, b1);
  const b2 = u.ogg.id; assert.notStrictEqual(b2, b1);
  assert.strictEqual(F[b1].deleted, true, "il vecchio e' eliminato"); assert.ok(!F[b2].deleted);
  assert.deepStrictEqual(F[b2].pos, [1300, 2050, 280]); assert.deepStrictEqual(F[b2].angle, [0, 0, 120]);
  assert.deepStrictEqual(F[b2].inv, { entries: [{ baseId: 0xf, count: 25 }] }, "il contenuto passa al baule nuovo");
  assert.strictEqual(ck.MONDO.oggetti[b1], undefined); assert.deepStrictEqual(ck.MONDO.oggetti[b2].pos, [1300, 2050, 280]);
  const l = mondo(1).slice(-2).map(function (x) { return x.p.lista[0]; });
  assert.ok(l.some(function (x) { return x.i === b1 && x.d === 1; }), "tutti: il vecchio va tolto"); assert.ok(l.some(function (x) { return x.i === b2 && x.b === 0x4001; }), "tutti: il nuovo");
  assert.ok(/ricreato nel punto nuovo come/.test(fs.readFileSync("creation-kit-log.txt", "utf8")));
  // stesso punto (solo scala): niente ricreazione
  invia(ADMIN, { op: "trasforma", id: b2, pos: [1300, 2050, 280], rot: [0, 0, 120], scala: 1.5 });
  assert.strictEqual(ultimo(0, "selezione").ogg.id, b2); assert.ok(!F[b2].deleted);
  // una richiesta con l'ID vecchio va sull'oggetto nuovo
  invia(ADMIN, { op: "nascondi", id: b1 }); assert.strictEqual(F[b2].disabled, true); invia(ADMIN, { op: "mostra", id: b1 }); assert.strictEqual(F[b2].disabled, false);
  // annulla mostra, nascondi, scala e lo spostamento: torna nel punto di prima (ricreato di nuovo)
  invia(ADMIN, { op: "annulla" }); invia(ADMIN, { op: "annulla" }); invia(ADMIN, { op: "annulla" }); invia(ADMIN, { op: "annulla" });
  const b3 = Object.keys(ck.MONDO.oggetti).map(Number).filter(function (k) { return ck.MONDO.oggetti[k].base === 0x4001; });
  assert.strictEqual(b3.length, 1); assert.deepStrictEqual(F[b3[0]].pos, [1250, 2000, 300]); assert.deepStrictEqual(F[b3[0]].angle, [0, 0, 90]);
  assert.deepStrictEqual(F[b3[0]].inv, { entries: [{ baseId: 0xf, count: 25 }] }, "il contenuto segue il baule anche annullando");
  invia(ADMIN, { op: "annulla" }); assert.strictEqual(F[b3[0]].deleted, true, "annulla la creazione: eliminato");
  // baule vuoto spostato: anche quello nuovo e' vuoto (non prende il bottino del gioco)
  invia(ADMIN, { op: "piazza", base: 0x4001, pos: [1250, 2000, 300], rot: [0, 0, 0], scala: 1 });
  const v1 = ultimo(0, "piazzato").ogg.id; delete F[v1].inv;
  invia(ADMIN, { op: "trasforma", id: v1, pos: [1280, 2000, 300], rot: [0, 0, 0], scala: 1 });
  const v2 = ultimo(0, "selezione").ogg.id; assert.notStrictEqual(v2, v1); assert.deepStrictEqual(F[v2].inv, { entries: [] });
  invia(ADMIN, { op: "elimina", id: v2 });
  assert.strictEqual(Object.keys(ck.MONDO.oggetti).map(Number).filter(function (k) { return ck.MONDO.oggetti[k].base === 0x4001; }).length, 0);
});
// ---------- serrature
function notifiche(u) { return pacchetti.filter(function (x) { return x.u === u && x.p.customPacketType === "rbNotify"; }).map(function (x) { return x.p.text; }); }
function serr(u) { for (let i = pacchetti.length - 1; i >= 0; i--) { const x = pacchetti[i]; if (x.u === u && x.p.customPacketType === "rbCkSerr") return x.p.lista; } return null; }
function chiavi(a) { return ((F[a].inv && F[a].inv.entries) || []).filter(function (e) { return e.name && /^Chiave: /.test(e.name); }); }
prova("serratura: proprietario, chiave nell'inventario, chi non ha la chiave non apre", function () {
  invia(ADMIN, { op: "piazza", base: 0x4001, pos: [1250, 2000, 300], rot: [0, 0, 0], scala: 1 });
  const b = ultimo(0, "piazzato").ogg.id;
  invia(ADMIN, { op: "seleziona", id: b, base: 0x4001 });
  const o = ultimo(0, "selezione").ogg; assert.strictEqual(o.serr, null); assert.deepStrictEqual(o.giocatori, [[1, "Alessio"], [77, "Altro"]]);
  invia(PLAYER, { op: "serratura", id: b, base: 0x4001, prop: 77, chiusa: true });
  assert.ok(!ck.MONDO.serrature[b], "un giocatore non admin non mette serrature");
  invia(ADMIN, { op: "serratura", id: b, base: 0x4001, prop: 77, etichetta: "Baule di Altro", chiusa: true, scass: true, livello: 60 });
  const s = ck.MONDO.serrature[b]; assert.ok(s); assert.strictEqual(s.livello, 50); assert.ok(/^Chiave: Baule di Altro \[[A-Z0-9]{4}\]$/.test(s.chiave), s.chiave);
  const k = chiavi(PLAYER); assert.strictEqual(k.length, 1); assert.strictEqual(k[0].baseId, 0x5001, "chiave di Skyrim.esm"); assert.strictEqual(k[0].name, s.chiave);
  assert.ok(notifiche(1).some(function (t) { return /Hai ricevuto una chiave/.test(t); }));
  assert.strictEqual(ultimo(0, "selezione").ogg.serr.prop.nome, "Altro");
  assert.deepStrictEqual(serr(1).find(function (x) { return x.i === b; }), { i: b, c: 1, s: 1, l: 50, a: 0, k: 1 });
  assert.deepStrictEqual(serr(0).find(function (x) { return x.i === b; }), { i: b, c: 1, s: 1, l: 50, a: 0, k: 0 });
  assert.strictEqual(mp.onActivate(b, ADMIN), false, "senza chiave: chiuso (anche l'admin, senza passepartout)");
  assert.ok(notifiche(0).some(function (t) { return /Chiuso a chiave \(serratura: Adepto\)/.test(t); }));
  assert.strictEqual(mp.onActivate(b, PLAYER), true, "con la chiave: si apre");
  assert.strictEqual(mp.onActivate(b, 0x7000), true, "un NPC non e' toccato");
  assert.strictEqual(mp.onActivate(0x5000, ADMIN), true, "gli oggetti senza serratura non cambiano");
  assert.ok(/\[SERRATURA\].*mette la serratura a Baule di Altro.*chiave data a Altro/.test(fs.readFileSync("creation-kit-log.txt", "utf8")));
});
prova("serratura: scasso riuscito (grimaldelli rotti tolti), si richiude dopo qualche minuto; il proprietario viene avvisato", function () {
  const b = Number(Object.keys(ck.MONDO.serrature)[0]); const s = ck.MONDO.serrature[b];
  F[ADMIN].inv = { entries: [{ baseId: 0xA, count: 5 }] };
  invia(ADMIN, { op: "scasso", id: b, ok: false, usati: 1 });
  assert.strictEqual(F[ADMIN].inv.entries[0].count, 4); assert.strictEqual(mp.onActivate(b, ADMIN), false);
  invia(ADMIN, { op: "scasso", id: b, ok: true, usati: 2 });
  assert.strictEqual(F[ADMIN].inv.entries[0].count, 2, "grimaldelli rotti tolti anche sul server");
  assert.strictEqual(mp.onActivate(b, ADMIN), true, "scassinata: aperta");
  assert.strictEqual(serr(0).find(function (x) { return x.i === b; }).a, 1);
  assert.ok(notifiche(1).some(function (t) { return /Qualcuno ha scassinato la serratura: Baule di Altro/.test(t); }));
  s.apertaFino = Date.now() - 1;
  assert.strictEqual(mp.onActivate(b, ADMIN), false, "passato il tempo si richiude");
  // troppo lontano: non vale
  F[ADMIN].pos = [9000, 9000, 300]; invia(ADMIN, { op: "scasso", id: b, ok: true, usati: 0 }); assert.strictEqual(mp.onActivate(b, ADMIN), false); F[ADMIN].pos = [1000, 2000, 300];
});
prova("serratura: chi ha la chiave la apre e la chiude (tasto L); solo chiave = niente scasso; copia della chiave", function () {
  const b = Number(Object.keys(ck.MONDO.serrature)[0]); const s = ck.MONDO.serrature[b];
  invia(ADMIN, { op: "serratura_gira", id: b }); assert.strictEqual(s.chiusa, false, "l'admin puo' girarla anche senza chiave");
  s.chiusa = true;
  invia(PLAYER, { op: "serratura_gira", id: b }); assert.strictEqual(s.chiusa, false); assert.strictEqual(mp.onActivate(b, ADMIN), true, "aperta: chiunque apre");
  invia(PLAYER, { op: "serratura_gira", id: b }); assert.strictEqual(s.chiusa, true);
  const codice = s.codice;
  invia(ADMIN, { op: "serratura", id: b, prop: 77, chiusa: true, scass: false, livello: 100 });
  assert.strictEqual(s.codice, codice, "stesso proprietario: la chiave resta quella"); assert.strictEqual(chiavi(PLAYER).length, 1, "nessuna chiave in piu'");
  invia(ADMIN, { op: "scasso", id: b, ok: true, usati: 0 }); assert.strictEqual(mp.onActivate(b, ADMIN), false, "solo con la chiave: lo scasso non vale");
  invia(ADMIN, { op: "serratura_chiave", id: b, a: 1 });
  assert.strictEqual(chiavi(ADMIN).length, 1); assert.strictEqual(mp.onActivate(b, ADMIN), true, "con la copia l'admin apre");
});
prova("serratura: nuovo proprietario = serratura cambiata (le chiavi vecchie non aprono); il baule spostato la tiene; si toglie", function () {
  let b = Number(Object.keys(ck.MONDO.serrature)[0]);
  invia(ADMIN, { op: "serratura", id: b, prop: 1, etichetta: "Baule di Alessio", chiusa: true, scass: true, livello: 25 });
  const s = ck.MONDO.serrature[b];
  assert.strictEqual(chiavi(ADMIN).length, 2, "nuova chiave all'admin");
  assert.strictEqual(mp.onActivate(b, PLAYER), false, "la chiave vecchia non apre piu'");
  assert.strictEqual(mp.onActivate(b, ADMIN), true);
  invia(ADMIN, { op: "trasforma", id: b, pos: [1300, 2050, 300], rot: [0, 0, 30], scala: 1 });
  const b2 = ultimo(0, "selezione").ogg.id; assert.notStrictEqual(b2, b);
  assert.ok(!ck.MONDO.serrature[b] && ck.MONDO.serrature[b2], "la serratura segue il baule ricreato");
  assert.strictEqual(mp.onActivate(b2, PLAYER), false); assert.strictEqual(mp.onActivate(b2, ADMIN), true);
  assert.strictEqual(ultimo(0, "selezione").ogg.serr.livNome, "Apprendista");
  invia(ADMIN, { op: "serratura_togli", id: b2 }); assert.ok(!ck.MONDO.serrature[b2]); assert.strictEqual(mp.onActivate(b2, PLAYER), true);
  invia(ADMIN, { op: "elimina", id: b2 });
});
prova("serratura: porte originali della mappa si', statici no; senza proprietario collegato niente serratura", function () {
  F[0x6000] = { pos: [1100, 2050, 300], angle: [0, 0, 0], cell: "3c:Skyrim.esm", base: 0x4002, espm: true };
  invia(ADMIN, { op: "serratura", id: 0x6000, base: 0x4002, prop: 77, etichetta: "Casa di Altro", chiusa: true, scass: true, livello: 75 });
  assert.ok(ck.MONDO.serrature[0x6000]); assert.strictEqual(mp.onActivate(0x6000, ADMIN), false); assert.strictEqual(mp.onActivate(0x6000, PLAYER), true);
  invia(ADMIN, { op: "serratura", id: 0x5000, base: 0x1001, prop: 77 });
  assert.ok(!ck.MONDO.serrature[0x5000]); assert.ok(/solo porte, cancelli e contenitori/.test(ultimo(0, "msg").msg));
  invia(ADMIN, { op: "serratura", id: 0x6000, base: 0x4002, prop: 999 });
  assert.strictEqual(ck.MONDO.serrature[0x6000].prop.pid, 77, "giocatore non collegato: niente cambio");
});
prova("un giocatore che entra riceve tutte le modifiche", function () {
  const prima = mondo(1).length;
  invia(PLAYER, { op: "ciao" });
  const m = mondo(1).slice(prima); assert.strictEqual(m[0].p.tutti, true); assert.strictEqual(m[0].p.lista.length, Object.keys(ck.MONDO.oggetti).length);
});
setTimeout(function () {
  const s = JSON.parse(fs.readFileSync(path.join(dir, "creation-kit-mondo.json"), "utf8"));
  assert.strictEqual(Object.keys(s.oggetti).length, Object.keys(ck.MONDO.oggetti).length);
  console.log("ok  salvataggio su file (" + Object.keys(s.oggetti).length + " modifiche)");
  prova("porta aggiunta: non si apre (spegnerebbe SkyMP), il resto passa al controllo della gamemode", function () {
  const porta = 0xff0009aa; F[porta] = { pos: [1000, 2000, 300], angle: [0, 0, 0], cell: "3c:Skyrim.esm", base: 0x4001 };
  ck.MONDO.oggetti[porta] = { id: porta, nuovo: true, base: 0x4001, ed: "RiftenDoorLoad01MinUseDoor", tipo: "DOOR" };
  pacchetti.length = 0; attivati.length = 0;
  assert.strictEqual(mp.onActivate(porta, ADMIN), false);
  assert.ok(pacchetti.some(function (x) { return x.u === 0 && x.p.customPacketType === "rbNotify"; }));
  assert.deepStrictEqual(attivati, []);
  assert.strictEqual(mp.onActivate(0x5000, ADMIN), true); assert.deepStrictEqual(attivati, [0x5000]);
  delete require.cache[SRC]; require(SRC);   // il modulo si ricarica: niente doppio aggancio
  attivati.length = 0; assert.strictEqual(mp.onActivate(0x5000, ADMIN), true); assert.deepStrictEqual(attivati, [0x5000]);
  assert.strictEqual(mp.onActivate(porta, PLAYER), false);
  delete ck.MONDO.oggetti[porta];
});
prova("nascondi: muri, pavimenti e marcatori della mappa no (si cadrebbe nel vuoto), gli oggetti di scena si'", function () {
  const vecchio = mp.lookupEspmRecordById;
  const ED = { 0x7001: ["STAT", "ImpStoneBlock06"], 0x7002: ["STAT", "HayBale01"], 0x7003: ["STAT", "XMarkerHeading"], 0x7004: ["STAT", "NorVineFloor01"] };
  mp.lookupEspmRecordById = function (id) { const x = ED[id]; return x ? { record: { type: x[0], editorId: x[1] } } : vecchio(id); };
  [0x8001, 0x8002, 0x8003, 0x8004].forEach(function (r, i) { F[r] = { pos: [1000 + i, 2000, 300], angle: [0, 0, 0], cell: "3c:Skyrim.esm", base: 0x7001 + i }; });
  invia(ADMIN, { op: "nascondi", id: 0x8001, prima: { pos: [1000, 2000, 300], rot: [0, 0, 0], base: 0x7001 } });
  assert.ok(!F[0x8001].disabled); assert.ok(/struttura/.test(ultimo(0).msg));
  invia(ADMIN, { op: "nascondi", id: 0x8003, prima: { pos: [1002, 2000, 300], rot: [0, 0, 0], base: 0x7003 } });
  assert.ok(!F[0x8003].disabled); assert.ok(/marcatore/.test(ultimo(0).msg));
  invia(ADMIN, { op: "nascondi", id: 0x8002, prima: { pos: [1001, 2000, 300], rot: [0, 0, 0], base: 0x7002 } });
  assert.strictEqual(F[0x8002].disabled, true, JSON.stringify(ultimo(0)));
  invia(ADMIN, { op: "nascondi", id: 0x8004, prima: { pos: [1003, 2000, 300], rot: [0, 0, 0], base: 0x7004 } });
  assert.strictEqual(F[0x8004].disabled, true);
  mp.lookupEspmRecordById = vecchio;
});
prova("elenco Aggiungi: tolti pozzanghere, acqua, fiume, vene, Nonavcut...; il resto rimane, e quelli gia' piazzati si riconoscono", function () {
  const eds = ["PuddleSmall01", "WaterFlat01", "RiverbedRock01", "MineOreIron01", "NONAVCUT", "MrkBrazierHangingDeco01", "DaggerStand01", "DaggerStand02"];
  const restano = ["MrkBrazierHangingDeco02", "WRHouse09", "OatFlora01"];
  const nomi = require("../creation-kit-nomi.js"), firma = JSON.parse(fs.readFileSync("creation-kit-catalogo.json", "utf8")).firma;
  const voci = eds.concat(restano).map(function (e, i) { return [0x9000 + i, "STAT", e, "Clutter\\X\\" + e, "decor", "X", nomi.nomeItaliano(e)]; });
  fs.writeFileSync("creation-kit-catalogo.json", JSON.stringify({ firma: firma, voci: voci, chiavi: [] }));
  const c = ck.costruisciCatalogo("prova");
  assert.strictEqual(c.voci.length, 11);
  invia(ADMIN, { op: "cerca" });
  assert.deepStrictEqual(ultimo(0, "risultati").lista.map(function (x) { return x[2]; }), restano);
  assert.strictEqual(ultimo(0, "risultati").tot, 3);
  invia(ADMIN, { op: "apri" }); assert.strictEqual(ultimo(0, "vista").totCatalogo, 3);
  invia(ADMIN, { op: "seleziona", id: 0x5000, base: 0x9000 }); assert.strictEqual(ultimo(0, "selezione").ogg.ed, "PuddleSmall01");
});
console.log("\nTutte le prove passate (" + (ok) + ").");
  process.exit(0);
}, 800);
