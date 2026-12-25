// Prova delle pozioni lanciabili con un finto SkyMP e un finto Skyrim (non serve il gioco): node prove/prova.js
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), assert = require("assert");
const DIR = path.resolve(__dirname, "..");
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), "poz-")));

// tempo finto
let ora = 1e6; Date.now = function () { return ora; };
let timer = [], nT = 0;
global.setInterval = function (f, ms) { timer.push({ id: ++nT, f: f, ms: ms, t: ora + ms }); return nT; };
global.setTimeout = function (f, ms) { timer.push({ id: ++nT, f: f, t: ora + ms }); return nT; };
global.clearInterval = function (id) { timer = timer.filter(function (x) { return x.id !== id; }); };
function passa(ms) { const fine = ora + ms; for (;;) { const p = timer.filter(function (x) { return x.t <= fine; }).sort(function (a, b) { return a.t - b.t; })[0]; if (!p) break; ora = p.t; if (p.ms) p.t += p.ms; else clearInterval(p.id); p.f(); } ora = fine; }

// ---------- finto server: due giocatori e un lupo; effetti e pozioni come nel file del gioco
const A = 0xff000001, B = 0xff000002, LUPO = 0xff000003;
const F = {};
function nuovo(pos, user, nome) { return { pos: pos, user: user, nome: nome, inv: [], vita: { Health: 50, Magicka: 50, Stamina: 50 }, morto: false }; }
F[A] = nuovo([0, 0, 0], 0, "Anna"); F[B] = nuovo([0, 500, 0], 1, "Bruno"); F[LUPO] = nuovo([500, 0, 0], -1, "");
const MAGIE = { 1: [0, 0, 24], 2: [5, 0, 24], 3: [5, 34, 30], 4: [5, 21, 53], 5: [2, 34, 41], 6: [0, 34, 24] };   // [flag, tipo, valore]
const POZ = { 100: [0, [1, 25, 0]], 101: [0x20000, [2, 15, 0]], 102: [0x20000, [2, 5, 4]], 103: [0x20000, [3, 50, 5]], 104: [0x20000, [4, 0, 3]], 105: [0, [5, 50, 60]], 106: [2, [1, 5, 0]], 107: [0, [6, 20, 60]] };
function buf(n, v) { const b = Buffer.alloc(n); Object.keys(v).forEach(function (o) { if (v[o].f !== undefined) b.writeFloatLE(v[o].f, +o); else b.writeUInt32LE(v[o], +o); }); return new Uint8Array(b); }
const pacchetti = [], chiamate = [];
global.mp = {
  get: function (id, p) {
    if (id === 0) return [A, B];
    const f = F[id]; if (!f) throw new Error("non esiste");
    return { pos: f.pos, isDead: f.morto, type: "MpActor", worldOrCellDesc: "3c:Skyrim.esm", appearance: f.nome ? { name: f.nome } : null, inventory: { entries: JSON.parse(JSON.stringify(f.inv)) }, percentages: { health: f.vita.Health / 100, magicka: 0.5, stamina: 0.5 } }[p];
  },
  set: function (id, p, v) { assert.equal(p, "inventory"); F[id].inv = v.entries; },
  getUserActor: function (u) { return [A, B][u]; }, getUserByActor: function (a) { return F[a].user < 0 ? 65535 : F[a].user; },
  getDescFromId: function (id) { return id >= 0xff000000 ? id.toString(16) : id.toString(16) + ":Skyrim.esm"; },
  sendCustomPacket: function (u, t) { pacchetti.push([u, JSON.parse(t)]); }, on: function () { },
  callPapyrusFunction: function (m, cl, nome, self, args) {
    const id = parseInt(self.desc, 16); chiamate.push([nome, id].concat(args));
    if (nome === "RestoreActorValue") F[id].vita[args[0]] = Math.min(100, F[id].vita[args[0]] + args[1]);
    if (nome === "DamageActorValue") { F[id].vita[args[0]] = Math.max(0, F[id].vita[args[0]] - args[1]); if (!F[id].vita.Health) F[id].morto = true; }
  },
  lookupEspmRecordById: function (id) {
    if (MAGIE[id]) return { record: { type: "MGEF", fields: [{ type: "DATA", data: buf(152, { 0: MAGIE[id][0], 0x40: MAGIE[id][1], 0x44: MAGIE[id][2] }) }] } };
    if (!POZ[id]) return {};
    const e = POZ[id][1];
    return { toGlobalRecordId: function (x) { return x; }, record: { type: "ALCH", fields: [{ type: "ENIT", data: buf(20, { 4: POZ[id][0] }) }, { type: "EFID", data: buf(4, { 0: e[0] }) }, { type: "EFIT", data: buf(12, { 0: { f: e[1] }, 8: e[2] }) }] } };
  },
};
const altriPacchetti = []; global.__rbCustomPacketRegistered = true;
global.__rbCustomPacket = function (u, t) { altriPacchetti.push(JSON.parse(t)); };
require(path.join(DIR, "pozioni-lanciabili.js"));
let n = 0;
function lancio(base, bersaglio) {
  passa(2000); n++; F[A].inv.push({ baseId: base, count: 1 });
  global.__rbCustomPacket(0, JSON.stringify({ customPacketType: "rbPoz", op: "lancia", n: n, base: base, da: [0, 40, 110], ang: [0, 0] }));
  if (bersaglio) global.__rbCustomPacket(0, JSON.stringify({ customPacketType: "rbPoz", op: "colpito", n: n, id: bersaglio }));
}
function quante(id, base) { return F[id].inv.filter(function (e) { return e.baseId === base; }).reduce(function (s, e) { return s + e.count; }, 0); }

lancio(100, B); assert.equal(F[B].vita.Health, 75); assert.equal(quante(A, 100), 0); assert.equal(quante(B, 100), 0);
assert.ok(pacchetti.some(function (p) { return p[0] === 1 && p[1].customPacketType === "rbPozVolo"; }) && !pacchetti.some(function (p) { return p[0] === 0 && p[1].customPacketType === "rbPozVolo"; }));
global.__rbCustomPacket(0, JSON.stringify({ customPacketType: "rbPoz", op: "colpito", n: n, id: B })); assert.equal(F[B].vita.Health, 75, "un lancio colpisce una volta sola");
lancio(101, LUPO); assert.equal(F[LUPO].vita.Health, 35); assert.equal(altriPacchetti.pop().customPacketType, "rbGodHit");
lancio(102, B); assert.equal(F[B].vita.Health, 70); passa(10000); assert.equal(F[B].vita.Health, 55, "4 secondi x 5");
lancio(103, B); assert.deepEqual(pacchetti.filter(function (p) { return p[1].customPacketType === "rbPozEffetto"; }).pop(), [1, { customPacketType: "rbPozEffetto", av: "SpeedMult", cambio: -50, ms: 5000 }]);
lancio(103, LUPO); assert.deepEqual(chiamate.pop(), ["SetActorValue", LUPO, "SpeedMult", 50]); passa(6000); assert.deepEqual(chiamate.pop(), ["SetActorValue", LUPO, "SpeedMult", 100]);
lancio(104, LUPO); assert.deepEqual(chiamate.pop(), ["SetActorValue", LUPO, "Paralysis", 1]); passa(6000); assert.deepEqual(chiamate.pop(), ["SetActorValue", LUPO, "Paralysis", 0]);
[105, 107].forEach(function (b) { lancio(b, B); assert.equal(quante(B, b), 1); passa(600); const c = chiamate.pop(); assert.equal(c[0], "EquipItem"); assert.equal(c[1], B); });
lancio(105, LUPO); assert.equal(quante(LUPO, 105), 0);
lancio(106, B); assert.equal(quante(A, 106), 1, "il cibo non si lancia");
F[LUPO].vita.Health = 7; lancio(102, LUPO); passa(10000); assert.ok(F[LUPO].morto); 
passa(2000); global.__rbCustomPacket(0, JSON.stringify({ customPacketType: "rbPoz", op: "lancia", n: 99, base: 101, da: [0, 40, 110], ang: [0, 0] })); assert.ok(!global.__rbPoz.voli[0], "senza pozione non si lancia");
console.log("server: ok");

// ---------- finto gioco: chi lancia e' in 0,0,0 e guarda dritto verso nord
function gioco(attori, muro) {
  const inviati = [], ev = {}, av = { SpeedMult: 100, Paralysis: 0, CarryWeight: 300 }, stato = { creati: 0, tolti: 0 }; let tasti = {}; const seq = [];
  function att(id, x, y, z) { return { getFormID: () => id, isDead: () => false, getScale: () => 1, getWidth: () => 40, getHeight: () => 128, getPositionX: () => x, getPositionY: () => y, getPositionZ: () => z }; }
  const altri = attori.map(function (p, i) { return att(0xff000800 + i, p[0], p[1], p[2]); });
  const forma = { getFormID: () => 101, getType: () => 46, getName: () => "Veleno" };
  const bott = { p: [0, 0, 0], getFormID: () => 0xff000900, setPosition(x, y, z) { this.p = [x, y, z]; }, blockActivation() { }, enable() { }, is3DLoaded: () => true, setMotionType() { }, translateTo(x, y, z) { this.p = [x, y, z]; }, stopTranslation() { }, disable() { }, delete() { stato.tolti++; }, getPositionX() { return this.p[0]; }, getPositionY() { return this.p[1]; }, getPositionZ() { return this.p[2]; } };
  const pl = Object.assign(att(0x14, 0, 0, 0), { getAngleX: () => 0, getAngleZ: () => 0, getNumItems: () => 1, getNthForm: () => forma, getItemCount: () => 2, hasLOS: () => !muro, placeAtMe() { stato.creati++; return bott; }, modActorValue(k, q) { av[k] += q; } });
  const emit = { emit: function (_, m) { inviati.push(JSON.parse(m.message.contentJsonDump)); }, on: function (k, f) { ev[k] = f; } };
  const sp = {
    storage: {}, browser: { isFocused: () => false }, Ui: { isMenuOpen: () => false }, Debug: { notification() { } }, Input: { isKeyPressed: (k) => !!tasti[k] }, Potion: { from: () => ({ isFood: () => false }) }, ObjectReference: { from: (x) => x },
    Game: { getPlayer: () => pl, getFormEx: (id) => id === 0xff000900 ? bott : forma, findClosestActor: function (x, y, z, r) { return [pl].concat(altri).map((a) => [Math.hypot(a.getPositionX() - x, a.getPositionY() - y, a.getPositionZ() - z), a]).filter((q) => q[0] <= r).sort((a, b) => a[0] - b[0]).map((q) => q[1])[0] || null; } },
    on: function (_, f) { ev.update = f; }, once: function (_, f) { seq.push(f); },
  };
  new Function("skyrimPlatform__WEBPACK_IMPORTED_MODULE_0__", "_services_spApiInteractor__WEBPACK_IMPORTED_MODULE_13__", "_worldViewMisc__WEBPACK_IMPORTED_MODULE_12__", fs.readFileSync(path.join(DIR, "pozioni-lanciabili-client.js"), "utf8"))(sp, { SpApiInteractor: { getControllerInstance: () => ({ emitter: emit }) } }, { localIdToRemoteId: (x) => x + 0x1000 });
  function giro(ms) { for (let i = 0; i < ms / 50; i++) { ora += 50; seq.splice(0).forEach((f) => f()); ev.update(); } }   // 20 FPS
  function premi(k) { tasti[k] = true; giro(50); tasti = {}; giro(50); }
  return { inviati: inviati, giro: giro, premi: premi, stato: stato, av: av, ricevi: function (o) { ev.customPacketMessage({ message: { contentJsonDump: JSON.stringify(o) } }); } };
}
function prova(attori, muro) { const g = gioco(attori, muro); g.giro(100); g.premi(35); g.premi(34); g.giro(3000); assert.equal(g.stato.creati, 1); assert.equal(g.stato.tolti, 1); return g.inviati.map((x) => x.op).join(); }
[100, 300, 600].forEach(function (y) { assert.equal(prova([[0, y, 0]]), "lancia,colpito", "colpisce a " + y); });
assert.equal(prova([[0, 1500, 0]]), "lancia", "troppo lontano"); assert.equal(prova([[200, 400, 0]]), "lancia", "di lato"); assert.equal(prova([[0, 400, 0]], true), "lancia", "dietro un muro");
const g = gioco([]); g.giro(100);
g.ricevi({ customPacketType: "rbPozVolo", base: 101, da: [0, 0, 110], ang: [0, 0] }); g.giro(3000); assert.equal(g.stato.tolti, 1); assert.equal(g.inviati.length, 0);
g.ricevi({ customPacketType: "rbPozEffetto", av: "SpeedMult", cambio: -50, ms: 3000 }); g.giro(1000); assert.equal(g.av.SpeedMult, 50);
g.ricevi({ customPacketType: "rbPozEffetto", av: "SpeedMult", cambio: -30, ms: 3000 }); g.giro(1000); assert.equal(g.av.SpeedMult, 70); g.giro(3000); assert.equal(g.av.SpeedMult, 100);
console.log("gioco: ok");
