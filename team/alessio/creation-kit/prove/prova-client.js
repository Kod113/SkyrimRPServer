// Prova della parte di gioco del Creation Kit con un finto Skyrim Platform (sp). Uso: node prove/prova-client.js
"use strict";
const assert = require("assert"), path = require("path");
const { clientMain } = require(path.resolve(__dirname, "..", "creation-kit-client-src.js"));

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
    placeAtMe: () => refApi(nuovoRef(0xff8000ff, 0xf, o.pos, [0, 0, 0], { sonda: true })), delete: () => { delete R[o.id]; },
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
let mirino = 0, nConn = 0, collegato = true;
const note = []; sp.Debug.notification = (t) => note.push(t);
const ctx = {
  sp: sp, coda: [], sendEvent: (o) => inviati.push(o), dbg: (t) => { if (/errore/.test(t)) throw new Error("dbg: " + t); },
  conn: () => nConn, connesso: () => collegato,
  toLocal: (id) => remoti[id] || 0,
  toRemote: (loc) => { for (const k in remoti) if (remoti[k] === loc) return Number(k); return 0; },
};
const D = { tasto: 66, distanza: 250, raggio: 1500, scalaMin: 0.1, scalaMax: 10, info: { tasto: "F8", js: 119, raggio: 1500 }, lib: "function(){}" };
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
  pacchetto("rbCkMondo", { lista: [{ i: 0x5000, x: 1, p: [100, 200, 0], r: [0, 0, 45], s: 1, h: 0 }] }); frame(8);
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
function msg(o) { handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify(o)] })); frame(1); }
prova("oggetto aggiunto: appena compare diventa quello selezionato (senza tastierino)", function () {
  remoti[0xff000b00] = 0xff800002; nuovoRef(0xff800002, 0x1001, [250, 0, 0], [0, 0, 270]);
  inviati.length = 0;
  pacchetto("rbCkUi", { ui: { tipo: "piazzato", ogg: { id: 0xff000b00, base: 0x1001 }, msg: "Aggiunto" } }); frame(2);
  assert.ok(inviati.some((x) => x.op === "seleziona" && x.id === 0xff000b00));
});
prova("dal menu: anteprima sposta subito l'oggetto nel gioco, salva lo manda al server con la posizione di prima", function () {
  const n = R[0xff800002]; inviati.length = 0;
  assert.strictEqual(n.moto, 0);
  msg({ op: "anteprima", pos: [400, 10, 5], rot: [0, 0, 300], scala: 1.5 });
  assert.strictEqual(n.moto, 4, "la fisica viene fermata prima di spostarlo (non ricade e non si raddrizza)");
  assert.deepStrictEqual(n.pos, [400, 10, 5]); assert.deepStrictEqual(n.ang, [0, 0, 300]); assert.strictEqual(n.scala, 1.5);
  assert.ok(!inviati.some((x) => x.op === "trasforma"), "l'anteprima non salva");
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000b00, p: [250, 0, 0], r: [0, 0, 270], s: 1, h: 0, n: 1 }] }); frame(3);
  assert.deepStrictEqual(n.pos, [400, 10, 5], "mentre lo modifichi il giro non lo rimette dov'era");
  msg({ op: "salva", pos: [400, 10, 5], rot: [0, 0, 300], scala: 1.5 });
  const s = inviati.find((x) => x.op === "trasforma"); assert.ok(s); assert.strictEqual(s.id, 0xff000b00);
  assert.deepStrictEqual(s.pos, [400, 10, 5]); assert.deepStrictEqual(s.prima.pos, [250, 0, 0]);
  frame(3); assert.deepStrictEqual(n.pos, [400, 10, 5], "dopo il salvataggio resta dove l'hai messo");
});
prova("cambiare oggetto o chiudere il menu salva l'anteprima rimasta in sospeso", function () {
  msg({ op: "anteprima", pos: [420, 10, 5], rot: [0, 0, 300], scala: 1.5 });
  inviati.length = 0;
  msg({ op: "chiudi" });
  const s = inviati.find((x) => x.op === "trasforma"); assert.ok(s); assert.deepStrictEqual(s.pos, [420, 10, 5]);
});
prova("gli statici si spostano con moveRefrToPosition (si ridisegnano)", function () {
  const mosse = [];
  const G = 180 / Math.PI;   // come il motore: angoli in radianti
  sp.TESModPlatform = { moveRefrToPosition: (r, cell, ws, x, y, z, ax, ay, az) => { mosse.push([x, y, z, Math.round(az * G * 100) / 100]); R[r.getFormID()].pos = [x, y, z]; R[r.getFormID()].ang = [ax * G, ay * G, az * G].map((v) => Math.round(v * 100) / 100); } };
  const ws = {}; const vecchio = refApi; 
  msg({ op: "scegli", id: 0x5000 });
  sp.Game.getFormEx = ((g) => (id) => g(id))(sp.Game.getFormEx);
  const from = sp.ObjectReference.from; sp.ObjectReference.from = (f) => { const r = from(f); if (r) r.getWorldSpace = () => ws; return r; };
  msg({ op: "anteprima", pos: [5, 6, 7], rot: [10, 20, 12], scala: 1 });
  assert.deepStrictEqual(mosse[0], [5, 6, 7, 12]); assert.deepStrictEqual(casa.pos, [5, 6, 7]);
  assert.deepStrictEqual(casa.ang, [10, 20, 12], "angoli convertiti in radianti per il motore: girato e inclinato giusto");
  sp.ObjectReference.from = from; delete sp.TESModPlatform;
  msg({ op: "salva", pos: [5, 6, 7], rot: [0, 0, 12], scala: 1 });
});
prova("volo: stacca dal personaggio e lascia il menu aperto; F8 riporta al menu", function () {
  const foc = []; let fuoco = true; sp.browser.setFocused = (v) => { foc.push(v); fuoco = v; }; sp.browser.isFocused = () => fuoco;
  const col = []; sp.Debug.toggleCollisions = () => col.push(1);
  player.alpha = 1; const pf = sp.Game.getPlayer; sp.Game.getPlayer = () => Object.assign(refApi(player), { setAlpha: (a) => { player.alpha = a; }, setActorValue: () => { }, modActorValue: () => { } });
  js.length = 0; mirino = 0x5000;
  premi(66); pacchetto("rbCkUi", { ui: { tipo: "vista", admin: true, cat: [], recenti: [] } }); frame(1);
  assert.ok(js.some((c) => c.indexOf("__rbCk.show()") >= 0));
  msg({ op: "volo" });
  assert.strictEqual(col.length, 1); assert.strictEqual(player.alpha, 0.15); assert.strictEqual(foc[foc.length - 1], false);
  js.length = 0; frame(3);
  assert.ok(!js.some((c) => c.indexOf("hide()") >= 0), "il menu resta aperto mentre voli");
  premi(66);
  assert.strictEqual(foc[foc.length - 1], true, "F8 rimette il mouse nel menu: " + JSON.stringify(foc));
  msg({ op: "volo" }); assert.strictEqual(col.length, 2); assert.strictEqual(player.alpha, 1);
  msg({ op: "chiudi" }); sp.Game.getPlayer = pf; mirino = 0;
});
prova("oggetti vicini: manda l'elenco al server senza personaggi", function () {
  inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "vicini", raggio: 1500 })] })); frame(1);
  const v = inviati.find((x) => x.op === "vicini"); const ids = v.lista.map((x) => x[0]);
  assert.ok(ids.includes(0x5000)); assert.ok(ids.includes(0xff000a00)); assert.ok(!ids.includes(0x14));
});
prova("appoggia al suolo: una moneta cade sotto l'oggetto (nascosto intanto) e l'oggetto va dove si ferma", function () {
  msg({ op: "scegli", id: 0x5000 });
  casa.pos = [100, 200, 300]; casa.dis = false; inviati.length = 0;
  msg({ op: "appoggia" });
  const sonda = R[0xff8000ff]; assert.ok(sonda, "moneta creata"); assert.strictEqual(casa.dis, true, "l'oggetto e' nascosto mentre misuro");
  assert.deepStrictEqual(sonda.pos.slice(0, 2), [100, 200]); assert.ok(sonda.pos[2] > 1000);
  sonda.pos = [100, 200, 600]; frame(2); sonda.pos = [100, 200, 42.3]; frame(8);
  assert.ok(!R[0xff8000ff], "moneta tolta"); assert.strictEqual(casa.dis, false, "l'oggetto torna visibile");
  assert.strictEqual(casa.pos[2], 42.3);
  const s = inviati.find((x) => x.op === "trasforma"); assert.ok(s); assert.strictEqual(s.pos[2], 42.3);
});
prova("nascondi l'oggetto selezionato", function () {
  inviati.length = 0;
  msg({ op: "scegli", id: 0x5000 });
  msg({ op: "nascondi" });
  assert.ok(inviati.some((x) => x.op === "nascondi" && x.id === 0x5000 && x.prima));
});
prova("salvataggio caricato per sbaglio: da scollegato F8 lo dice invece di restare muto", function () {
  collegato = false; inviati.length = 0; note.length = 0; frame(1, 2000);
  premi(66);
  assert.ok(!inviati.some((x) => x.op === "apri"));
  assert.ok(note.some((t) => /non sei collegato/.test(t)));
});
prova("dopo il ricollegamento risaluta il server (che rimanda le modifiche alla mappa) e F8 torna a funzionare", function () {
  collegato = true; nConn++; inviati.length = 0;
  frame(1); assert.ok(!inviati.some((x) => x.op === "ciao"), "aspetta qualche secondo");
  frame(1, 7000); assert.strictEqual(inviati.filter((x) => x.op === "ciao").length, 1);
  premi(66); assert.ok(inviati.some((x) => x.op === "apri"));
});
prova("dopo uno spostamento l'oggetto si spegne e riaccende una volta (la collisione va al posto nuovo)", function () {
  const scala = nuovoRef(0x6000, 0x1001, [0, 500, 0], [0, 0, 0], { nome: "Scala" });
  const storia = []; const r0 = refApi(scala); const dis0 = r0.disable, en0 = r0.enable;
  const vecchioFrom = sp.ObjectReference.from;
  sp.ObjectReference.from = (f) => { const r = vecchioFrom(f); if (r && f.id === 0x6000) { r.disable = () => { storia.push("off"); scala.dis = true; }; r.enable = () => { storia.push("on"); scala.dis = false; }; } return r; };
  pacchetto("rbCkMondo", { lista: [{ i: 0x6000, p: [0, 600, 0], r: [0, 0, 0], s: 1, h: 0, n: 0 }] });
  frame(15);
  assert.deepStrictEqual(scala.pos, [0, 600, 0]); assert.deepStrictEqual(storia, ["off", "on"]); assert.strictEqual(scala.dis, false);
  frame(30); assert.deepStrictEqual(storia, ["off", "on"], "una volta sola se non si muove piu'");
  sp.ObjectReference.from = vecchioFrom;
});
prova("nascondi: se l'oggetto selezionato e' cambiato (F8 riaperto su un altro) non tocca quello nuovo", function () {
  msg({ op: "scegli", id: 0x5000 });
  inviati.length = 0;
  msg({ op: "nascondi", id: 0x1234 });
  assert.ok(!inviati.some((x) => x.op === "nascondi"));
  msg({ op: "nascondi", id: 0x5000 });
  assert.ok(inviati.some((x) => x.op === "nascondi" && x.id === 0x5000));
});
prova("contenitore aggiunto: si appoggia da solo al suolo, anche se la moneta all'inizio non si sposta", function () {
  remoti[0xff000c00] = 0xff800003;
  const baule = nuovoRef(0xff800003, 0x2002, [250, 0, 400], [0, 0, 0], { nome: "Baule", tipo: 28 });
  // la prima volta la moneta resta ai piedi del giocatore (come nel gioco vero)
  const vecchioPlace = refApi(player).placeAtMe; let primo = true;
  sp.Game.getPlayer = () => { const r = refApi(player); r.placeAtMe = () => { const c = refApi(nuovoRef(0xff8000ff, 0xf, player.pos, [0, 0, 0], { sonda: true })); const sp0 = c.setPosition; c.setPosition = (x, y, z) => { if (primo) { primo = false; return; } R[0xff8000ff].pos = [x, y, z]; }; return c; }; return r; };
  inviati.length = 0;
  pacchetto("rbCkUi", { ui: { tipo: "piazzato", ogg: { id: 0xff000c00, base: 0x2002, tipo: "CONT", nuovo: true }, msg: "Aggiunto" } });
  frame(6);
  const sonda = R[0xff8000ff]; assert.ok(sonda, "moneta creata");
  assert.deepStrictEqual(sonda.pos.slice(0, 2), [250, 0], "rimessa sopra il baule");
  sonda.pos = [250, 0, 900]; frame(2); sonda.pos = [250, 0, 12]; frame(10);
  assert.strictEqual(baule.pos[2], 12, "appoggiato al suolo");
  assert.ok(inviati.some((x) => x.op === "trasforma" && x.pos[2] === 12));
  sp.Game.getPlayer = () => refApi(player);
});
Date.now = realNow;
console.log("\nTutte le prove passate (" + ok + ").");
