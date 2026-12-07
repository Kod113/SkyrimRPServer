// Prova della parte di gioco del Creation Kit con un finto Skyrim Platform (sp). Uso: node prove/prova-client.js
"use strict";
const assert = require("assert"), path = require("path");
const { clientMain, TASTI } = require(path.resolve(__dirname, "..", "creation-kit-client-src.js"));

// ---------- finto gioco
const R = {};   // formId locale -> oggetto
function nuovoRef(id, base, pos, ang, opz) {
  const o = Object.assign({ id: id, base: base, pos: pos.slice(), ang: ang.slice(), scala: 1, dis: false, carico: true, moto: 0, nome: "" }, opz || {});
  R[id] = o; return o;
}
function refApi(o) {
  return {
    getFormID: () => o.id, getPositionX: () => o.pos[0], getPositionY: () => o.pos[1], getPositionZ: () => o.pos[2],
    getAngleX: () => o.ang[0], getAngleY: () => o.ang[1], getAngleZ: () => o.ang[2], getScale: () => o.scala,
    setPosition: (x, y, z) => { o.pos = [x, y, z]; }, setAngle: (x, y, z) => { o.ang = [x, y, z]; }, setScale: (s) => { o.scala = s; },
    isDisabled: () => o.dis, disable: () => { o.dis = true; }, enable: () => { o.dis = false; }, is3DLoaded: () => o.carico && !o.dis,
    setMotionType: (t) => { o.moto = t; }, getBaseObject: () => ({ getFormID: () => o.base, getName: () => o.nome, getType: () => o.tipo || 34 }),
    getDistance: (r) => Math.hypot(r.getPositionX() - o.pos[0], r.getPositionY() - o.pos[1]),
    getParentCell: () => cella,
  };
}
const player = nuovoRef(0x14, 7, [0, 0, 0], [0, 0, 0], { tipo: 62 });
const cella = { getNumRefs: () => Object.keys(R).length, getNthRef: (i) => refApi(R[Object.keys(R)[i]]) };
const tasti = {}; const inviati = []; const js = []; const handlers = {}; const storage = {};
const remoti = { 0xff000a00: 0xff800001 };   // remoto -> locale (oggetti del server)
const sp = {
  storage: storage,
  on: (n, fn) => { (handlers[n] = handlers[n] || []).push(fn); },
  Game: { getPlayer: () => refApi(player), getFormEx: (id) => (R[id] ? { id: id } : (id === 0x1001 ? { getName: () => "Casa" } : null)), getCurrentCrosshairRef: () => (mirino ? refApi(R[mirino]) : null) },
  ObjectReference: { from: (f) => (f && R[f.id] ? refApi(R[f.id]) : null) },
  Input: { isKeyPressed: (k) => !!tasti[k] },
  Ui: { isMenuOpen: () => false },
  Debug: { notification: () => { } },
  browser: { executeJavaScript: (c) => js.push(c), setVisible: () => { }, setFocused: () => { }, isFocused: () => true },
};
let mirino = 0;
const ctx = {
  sp: sp, coda: [], sendEvent: (o) => inviati.push(o), dbg: (t) => { if (/errore/.test(t)) throw new Error("dbg: " + t); },
  toLocal: (id) => remoti[id] || 0,
  toRemote: (loc) => { for (const k in remoti) if (remoti[k] === loc) return Number(k); return 0; },
};
const D = { tasto: 66, tasti: TASTI, distanza: 250, raggio: 1500, scalaMin: 0.1, scalaMax: 10, info: { tasto: "F8", js: 119, raggio: 1500 }, lib: "function(){}" };
clientMain(ctx, D);
let t = Date.now(); const realNow = Date.now; Date.now = () => t;
function frame(n, ms) { for (let i = 0; i < (n || 1); i++) { t += (ms || 110); handlers.update.forEach((f) => f()); } }
function pacchetto(tp, d) { ctx.coda.push({ t: tp, d: d }); }
function premi(k, n) { tasti[k] = true; frame(n || 1); tasti[k] = false; frame(1); }
let ok = 0; function prova(n, fn) { fn(); ok++; console.log("ok  " + n); }

const casa = nuovoRef(0x5000, 0x1001, [100, 200, 0], [0, 0, 45], { nome: "Casa" });
const tavolo = nuovoRef(0xff800001, 0x2001, [300, 0, 0], [0, 0, 0], { nome: "Tavolo", tipo: 40 });

prova("dopo qualche secondo saluta il server (ciao)", function () { frame(1, 7000); assert.ok(inviati.some((x) => x.op === "ciao")); });
prova("applica a tutti: posizione, rotazione, scala, nascosto; anche oggetti del server", function () {
  pacchetto("rbCkMondo", { tutti: true, lista: [{ i: 0x5000, p: [100, 200, 50], r: [0, 0, 90], s: 1.5, h: 0, n: 0 }, { i: 0xff000a00, p: [310, 0, 0], r: [0, 0, 30], s: 2, h: 0, n: 1 }] });
  frame(2);
  assert.deepStrictEqual(casa.pos, [100, 200, 50]); assert.deepStrictEqual(casa.ang, [0, 0, 90]); assert.strictEqual(casa.scala, 1.5); assert.strictEqual(casa.moto, 4);
  assert.strictEqual(tavolo.scala, 2); assert.deepStrictEqual(tavolo.ang, [0, 0, 30]);
  pacchetto("rbCkMondo", { lista: [{ i: 0x5000, p: [100, 200, 50], r: [0, 0, 90], s: 1.5, h: 1, n: 0 }] }); frame(2);
  assert.strictEqual(casa.dis, true);
  pacchetto("rbCkMondo", { lista: [{ i: 0x5000, x: 1, p: [100, 200, 0], r: [0, 0, 45], s: 1, h: 0 }] }); frame(2);
  assert.strictEqual(casa.dis, false);
});
prova("se il gioco rimette l'oggetto al suo posto, viene rimesso dove l'avete lasciato", function () {
  tavolo.ang = [0, 0, 0]; tavolo.scala = 1; frame(2);
  assert.strictEqual(tavolo.scala, 2); assert.deepStrictEqual(tavolo.ang, [0, 0, 30]);
});
prova("F8 guardando un oggetto: lo seleziona e chiede il menu", function () {
  mirino = 0x5000; inviati.length = 0;
  premi(66);
  assert.ok(inviati.some((x) => x.op === "seleziona" && x.id === 0x5000)); assert.ok(inviati.some((x) => x.op === "apri"));
  mirino = 0;
  js.length = 0;
  pacchetto("rbCkUi", { ui: { tipo: "vista", admin: true, cat: [], recenti: [] } }); frame(1);
  assert.ok(js.some((c) => c.indexOf("__rbCk.show()") >= 0), "il menu si apre quando il server risponde");
  premi(66);   // F8 di nuovo: chiude
});
prova("aggiungi: l'oggetto va davanti a te, girato verso di te", function () {
  player.ang = [0, 0, 90]; inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "piazza", base: 0x1001 })] })); frame(1);
  const p = inviati.find((x) => x.op === "piazza"); assert.deepStrictEqual(p.pos, [250, 0, 0]); assert.deepStrictEqual(p.rot, [0, 0, 270]);
});
prova("oggetto aggiunto: appena compare parte lo spostamento col tastierino; Invio salva", function () {
  remoti[0xff000b00] = 0xff800002; const n = nuovoRef(0xff800002, 0x1001, [250, 0, 0], [0, 0, 270]);
  pacchetto("rbCkUi", { ui: { tipo: "piazzato", ogg: { id: 0xff000b00, base: 0x1001 }, sposta: true, msg: "Aggiunto" } }); frame(2);
  inviati.length = 0;
  tasti[TASTI.avanti] = true; frame(30, 33); tasti[TASTI.avanti] = false; frame(1);   // guardi verso est (90): avanti = +x
  assert.ok(n.pos[0] > 400, "si e' spostato avanti: " + n.pos[0]); assert.ok(Math.abs(n.pos[1]) < 0.01);
  tasti[TASTI.giraDx] = true; frame(30, 33); tasti[TASTI.giraDx] = false; frame(1);
  assert.ok(n.ang[2] > 300, "girato: " + n.ang[2]);
  tasti[TASTI.grande] = true; frame(30, 33); tasti[TASTI.grande] = false; frame(1);
  assert.ok(n.scala > 1.2);
  premi(TASTI.salva);
  const s = inviati.find((x) => x.op === "trasforma"); assert.ok(s); assert.strictEqual(s.id, 0xff000b00); assert.ok(s.pos[0] > 400); assert.deepStrictEqual(s.prima.pos, [250, 0, 0]);
});
prova("Backspace annulla lo spostamento e rimette l'oggetto com'era", function () {
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "scegli", id: 0x5000 })] })); frame(1);
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "sposta" })] })); frame(1);
  const p0 = casa.pos.slice();
  tasti[TASTI.su] = true; frame(20, 33); tasti[TASTI.su] = false; frame(1);
  assert.ok(casa.pos[2] > p0[2]);
  inviati.length = 0; premi(TASTI.annulla);
  assert.deepStrictEqual(casa.pos, p0); assert.ok(!inviati.some((x) => x.op === "trasforma"));
});
prova("oggetti vicini: manda l'elenco al server senza personaggi", function () {
  inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "vicini", raggio: 1500 })] })); frame(1);
  const v = inviati.find((x) => x.op === "vicini"); const ids = v.lista.map((x) => x[0]);
  assert.ok(ids.includes(0x5000)); assert.ok(ids.includes(0xff000a00)); assert.ok(!ids.includes(0x14));
});
prova("applica dal menu e nascondi", function () {
  inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "scegli", id: 0x5000 })] })); frame(1);
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "applica", pos: [1, 2, 3], rot: [0, 0, 10], scala: 1 })] })); frame(1);
  const a = inviati.find((x) => x.op === "trasforma"); assert.deepStrictEqual(a.pos, [1, 2, 3]); assert.deepStrictEqual(casa.pos, [1, 2, 3]);
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "nascondi" })] })); frame(1);
  assert.ok(inviati.some((x) => x.op === "nascondi" && x.id === 0x5000 && x.prima));
});
Date.now = realNow;
console.log("\nTutte le prove passate (" + ok + ").");
