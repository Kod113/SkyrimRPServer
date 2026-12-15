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
// Come in Skyrim Platform: un oggetto del gioco vale solo nel giro (frame) in cui lo si e' preso; dopo da' errore.
let giro = 0;
function refApi(o) {
  const nato = giro;
  const api = {
    getFormID: () => o.id, getPositionX: () => { if (o.rotta) { o.rotta--; throw new Error("non pronta"); } return o.pos[0]; }, getPositionY: () => o.pos[1], getPositionZ: () => o.pos[2],
    getAngleX: () => o.ang[0], getAngleY: () => o.ang[1], getAngleZ: () => o.ang[2], getScale: () => o.scala,
    setPosition: (x, y, z) => { o.pos = [x, y, z]; }, setAngle: (x, y, z) => { o.ang = [x, y, z]; }, setScale: (s) => { o.scala = s; },
    isDisabled: () => o.dis, disable: () => { o.dis = true; o.spenti = (o.spenti || 0) + 1; }, enable: () => { o.dis = false; }, is3DLoaded: () => o.carico && !o.dis,
    stopTranslation: () => { o.fermato = (o.fermato || 0) + 1; }, applyHavokImpulse: () => { },
    lock: (b) => { o.chiusa = !!b; }, isLocked: () => !!o.chiusa, setLockLevel: (l) => { o.livello = l; }, getLockLevel: () => o.livello || 0,
    blockActivation: (b) => { o.blocco = !!b; }, getItemCount: () => o.grimaldelli || 0,
    setMotionType: (t) => { o.moto = t; }, getBaseObject: () => ({ getFormID: () => o.base, getName: () => o.nome, getType: () => o.tipo || 34 }),
    getDistance: (r) => Math.hypot(r.getPositionX() - o.pos[0], r.getPositionY() - o.pos[1]),
    getParentCell: () => cella,
    placeAtMe: () => refApi(nuovoRef(0xff8000ff, 0xf, o.pos, [0, 0, 0], { sonda: true })), delete: () => { delete R[o.id]; },
  };
  for (const k in api) { const f = api[k]; api[k] = function () { if (giro !== nato) throw new Error("Invalid _skyrimPlatform_indexInPool"); return f.apply(null, arguments); }; }
  return api;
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
  sp: sp, coda: [], sendEvent: (o) => inviati.push(o), dbg: (t) => { registro.push(t); if (/errore/.test(t)) throw new Error("dbg: " + t); },
  conn: () => nConn, connesso: () => collegato,
  toLocal: (id) => remoti[id] || 0,
  toRemote: (loc) => { for (const k in remoti) if (remoti[k] === loc) return Number(k); return 0; },
};
const D = { tasto: 66, distanza: 250, raggio: 1500, suolo: true, ricrea: [], scalaMin: 0.1, scalaMax: 10, info: { tasto: "F8", js: 119, raggio: 1500 }, lib: "function(){}" };
const registro = [];
clientMain(ctx, D);
let t = Date.now(); const realNow = Date.now; Date.now = () => t;
function frame(n, ms) { for (let i = 0; i < (n || 1); i++) { t += (ms || 110); giro++; handlers.update.forEach((f) => f()); } }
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
prova("F8 guardando un oggetto: lo seleziona (senza farlo lampeggiare) e chiede il menu", function () {
  mirino = 0x5000; inviati.length = 0; casa.spenti = 0;
  premi(66);
  assert.ok(inviati.some((x) => x.op === "seleziona" && x.id === 0x5000)); assert.ok(inviati.some((x) => x.op === "apri"));
  frame(10); assert.strictEqual(casa.spenti, 0, "l'oggetto guardato non sparisce, nemmeno per un attimo"); assert.strictEqual(casa.dis, false);
  mirino = 0;
  js.length = 0;
  pacchetto("rbCkUi", { ui: { tipo: "vista", admin: true, cat: [], recenti: [] } }); frame(1);
  assert.ok(js.some((c) => c.indexOf("__rbCk.show()") >= 0), "il menu si apre quando il server risponde");
  premi(66);   // F8 di nuovo: chiude
});
prova("aggiungi: l'oggetto va davanti a te, girato verso di te, con la base sul suolo misurato", function () {
  player.ang = [0, 0, 90]; inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "piazza", base: 0x1001 })] })); frame(1);
  const sonda = R[0xff8000ff]; assert.ok(sonda, "moneta per misurare il suolo");
  assert.deepStrictEqual(sonda.pos, [250, 0, 220], "parte sopra il punto davanti a te");
  assert.ok(!inviati.some((x) => x.op === "piazza"), "aspetta la misura");
  sonda.pos = [250, 0, 100]; frame(1); sonda.pos = [250, 0, -35.5]; frame(5);
  const p = inviati.find((x) => x.op === "piazza"); assert.ok(p);
  assert.deepStrictEqual(p.pos, [250, 0, -35.5], "piazzato sul suolo, non all'altezza dei piedi"); assert.deepStrictEqual(p.rot, [0, 0, 270]); assert.strictEqual(p.suolo, 1);
  assert.ok(!R[0xff8000ff], "moneta tolta");
});
prova("aggiungi: se sotto non c'e' niente (la moneta cade nel vuoto) usa la tua altezza", function () {
  inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "piazza", base: 0x1001 })] })); frame(1);
  const sonda = R[0xff8000ff]; sonda.pos = [250, 0, -1000]; frame(1); sonda.pos = [250, 0, -4000]; frame(1);
  const p = inviati.find((x) => x.op === "piazza"); assert.ok(p); assert.deepStrictEqual(p.pos, [250, 0, 0]); assert.strictEqual(p.suolo, 0);
});
prova("aggiungi su un pendio: la moneta rotola via, vale il punto piu' basso toccato sopra il punto", function () {
  inviati.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "piazza", base: 0x1001 })] })); frame(1);
  const sonda = R[0xff8000ff]; sonda.pos = [250, 0, 80]; frame(1); sonda.pos = [250, 3, 12]; frame(1);
  sonda.pos = [300, 40, -60]; frame(1); sonda.pos = [340, 70, -120]; frame(5);
  const p = inviati.find((x) => x.op === "piazza"); assert.ok(p); assert.strictEqual(p.pos[2], 12);
});
prova("aggiungi: se all'inizio la posizione della moneta non si legge, riprova invece di arrendersi", function () {
  inviati.length = 0; registro.length = 0;
  handlers.browserMessage.forEach((f) => f({ arguments: ["rbCk", JSON.stringify({ op: "piazza", base: 0x1001 })] })); frame(1);
  const sonda = R[0xff8000ff]; sonda.rotta = 4; frame(4);
  assert.ok(!inviati.some((x) => x.op === "piazza"), "non si arrende");
  assert.ok(registro.some((t) => /moneta non letta/.test(t)));
  sonda.pos = [250, 0, 100]; frame(1); sonda.pos = [250, 0, -20]; frame(5);
  const p = inviati.find((x) => x.op === "piazza"); assert.ok(p); assert.strictEqual(p.pos[2], -20); assert.strictEqual(p.suolo, 1);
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
  assert.deepStrictEqual(sonda.pos, [100, 200, 520], "parte poco sopra l'oggetto (non dal cielo: niente tetti)");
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
prova("baule (contenitore) spostato: quando smetti di muoverlo viene ridisegnato nel posto nuovo; gli statici no", function () {
  remoti[0xff000c00] = 0xff800003; const baule = nuovoRef(0xff800003, 0x10ee0c, [500, 0, 0], [0, 0, 0], { tipo: 28, nome: "Baule" });
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000c00, p: [500, 0, 0], r: [0, 0, 0], s: 1, h: 0, n: 1, b: 0x10ee0c }] }); frame(2);
  msg({ op: "scegli", id: 0xff000c00 }); frame(10);
  baule.spenti = 0; casa.spenti = 0;
  msg({ op: "anteprima", pos: [520, 0, 0], rot: [0, 0, 10], scala: 1 }); msg({ op: "anteprima", pos: [540, 0, 0], rot: [0, 0, 20], scala: 1 });
  assert.strictEqual(baule.spenti, 0, "non lampeggia mentre lo trascini");
  assert.strictEqual(baule.fermato, 1, "fermato (una volta sola) un eventuale scivolamento di SkyMP");
  msg({ op: "salva", pos: [540, 0, 0], rot: [0, 0, 20], scala: 1 }); frame(8);
  assert.strictEqual(baule.spenti, 1, "ridisegnato una volta"); assert.strictEqual(baule.dis, false, "e di nuovo visibile");
  assert.deepStrictEqual(baule.pos, [540, 0, 0]);
  msg({ op: "scegli", id: 0x5000 }); frame(10); casa.spenti = 0;   // scelto dall'elenco: lampeggia apposta, poi niente
  msg({ op: "anteprima", pos: [7, 6, 7], rot: [0, 0, 12], scala: 1 }); msg({ op: "salva", pos: [7, 6, 7], rot: [0, 0, 12], scala: 1 }); frame(8);
  assert.strictEqual(casa.spenti, 0, "la casa (statico) non lampeggia");
});
prova("registro di controllo dopo lo spostamento di un oggetto nuovo", function () {
  frame(20);
  assert.ok(registro.some((t) => /oggetto ff000c00 dopo lo spostamento: locale ff800003 base 10ee0c tipo 28 pos 540,0,0/.test(t)), registro.slice(-3).join(" | "));
});
prova("copia fantasma del baule (senza collegamento col server): viene tolta; l'oggetto vero no", function () {
  const fant = nuovoRef(0xff800004, 0x10ee0c, [500, 0, 0], [0, 0, 0], { tipo: 28 });
  registro.length = 0; frame(1, 16000); frame(25);
  assert.ok(!R[0xff800004], "fantasma tolto"); assert.ok(R[0xff800003] && !R[0xff800003].dis, "il baule vero resta");
  assert.ok(registro.some((t) => /copia fantasma tolta: base 10ee0c, copia locale ff800004/.test(t)));
});
prova("oggetto nuovo eliminato: la copia nel gioco viene spenta anche se SkyMP l'ha gia' dimenticata", function () {
  delete remoti[0xff000c00];   // SkyMP ha gia' tolto il collegamento
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000c00, x: 1, d: 1 }] }); frame(2);
  assert.ok(!R[0xff800003], "copia locale tolta");
});
prova("oggetto nuovo rimasto spento nel gioco (SkyMP non l'ha acceso): dopo 8 secondi lo accendo", function () {
  remoti[0xff000d00] = 0xff800005; const b2 = nuovoRef(0xff800005, 0x10ee0c, [600, 0, 0], [0, 0, 0], { tipo: 28, dis: true });
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000d00, p: [600, 0, 0], r: [0, 0, 0], s: 1, h: 0, n: 1 }] }); frame(3);
  assert.strictEqual(b2.dis, true, "non subito");
  frame(1, 9000); frame(3);
  assert.strictEqual(b2.dis, false, "acceso");
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000d00, p: [600, 0, 0], r: [0, 0, 0], s: 1, h: 1, n: 1 }] }); frame(3);
  assert.strictEqual(b2.dis, true, "se e' nascosto per tutti resta spento");
  frame(1, 9000); frame(3); assert.strictEqual(b2.dis, true);
});
prova("baule aggiunto, con la ricreazione del server: niente lampeggio; la selezione passa al baule nuovo e la copia vecchia sparisce", function () {
  D.ricrea = [28];
  remoti[0xff000e00] = 0xff800006; const b = nuovoRef(0xff800006, 0x10ee0c, [700, 0, 0], [0, 0, 0], { tipo: 28, nome: "Baule" });
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000e00, p: [700, 0, 0], r: [0, 0, 0], s: 1, h: 0, n: 1, b: 0x10ee0c }] }); frame(2);
  msg({ op: "scegli", id: 0xff000e00 }); frame(10); b.spenti = 0;
  msg({ op: "anteprima", pos: [760, 0, 0], rot: [0, 0, 30], scala: 1 }); msg({ op: "salva", pos: [760, 0, 0], rot: [0, 0, 30], scala: 1 }); frame(8);
  assert.strictEqual(b.spenti, 0, "non lo spengo e riaccendo: lo ricrea il server");
  // il server: toglie il vecchio, crea il nuovo nel punto giusto, e lo indica come selezionato
  remoti[0xff000f00] = 0xff800007; const n = nuovoRef(0xff800007, 0x10ee0c, [760, 0, 0], [0, 0, 30], { tipo: 28, nome: "Baule" });
  pacchetto("rbCkMondo", { lista: [{ i: 0xff000e00, x: 1, d: 1 }, { i: 0xff000f00, p: [760, 0, 0], r: [0, 0, 30], s: 1, h: 0, n: 1, b: 0x10ee0c }] });
  pacchetto("rbCkUi", { ui: { tipo: "selezione", ogg: { id: 0xff000f00, base: 0x10ee0c, pos: [760, 0, 0], rot: [0, 0, 30], scala: 1 }, ricreato: 1, vecchio: 0xff000e00 } });
  delete remoti[0xff000e00]; frame(3);
  assert.ok(!R[0xff800006], "copia vecchia tolta");
  inviati.length = 0;
  msg({ op: "anteprima", pos: [780, 0, 0], rot: [0, 0, 30], scala: 1 }); msg({ op: "salva", pos: [780, 0, 0], rot: [0, 0, 30], scala: 1 });
  const s = inviati.find((x) => x.op === "trasforma"); assert.ok(s); assert.strictEqual(s.id, 0xff000f00, "si continua a modificare quello nuovo");
  frame(30);
  assert.ok(registro.some((t) => /oggetto ff000f00 ricreato nel punto nuovo: locale ff800007/.test(t)), registro.filter((t) => /ff000f00/.test(t)).join(" | "));
  D.ricrea = [];
});
prova("F8: se il menu non risponde nel browser lo rimetto da capo una volta e lo scrivo nel registro; se risponde, solo 'menu aperto'", function () {
  const vista = () => pacchetto("rbCkUi", { ui: { tipo: "vista", admin: true, cat: [], recenti: [] } });
  msg({ op: "chiudi" }); frame(1, 2000); mirino = 0;
  registro.length = 0; js.length = 0;
  premi(66); vista(); frame(1);
  assert.ok(js.some((c) => /__rbCk\.show/.test(c)) && js.some((c) => /if\(!window\.__rbCk\)/.test(c)), "a ogni apertura rimanda il menu (se la pagina e' stata ricaricata)");
  frame(1, 1600); frame(1);
  assert.ok(registro.some((t) => /non ha risposto nel browser/.test(t)), registro.join(" | "));
  assert.ok(js.some((c) => /removeChild/.test(c)), "rimesso da capo");
  msg({ op: "mostrato" });
  assert.ok(registro.some((t) => /menu aperto \(al secondo tentativo\)/.test(t)));
  frame(1, 2000); frame(1);
  assert.ok(!registro.some((t) => /nemmeno al secondo/.test(t)));
  msg({ op: "chiudi" }); frame(1, 2000); registro.length = 0;
  premi(66); vista(); frame(1); msg({ op: "mostrato" }); frame(1, 2000); frame(1);
  assert.ok(registro.includes("menu aperto")); assert.ok(!registro.some((t) => /non ha risposto/.test(t)));
  msg({ op: "chiudi" }); frame(1, 2000);
});
prova("serratura: chi non ha la chiave la trova chiusa (minigioco di Skyrim), chi ce l'ha no; solo chiave = livello 255", function () {
  const porta = nuovoRef(0x7001, 0x4002, [100, 300, 0], [0, 0, 0], { tipo: 29, blocco: true });
  pacchetto("rbCkSerr", { lista: [{ i: 0x7001, c: 1, s: 1, l: 50, a: 0, k: 0 }], tasto: 38 }); frame(4);
  assert.strictEqual(porta.chiusa, true); assert.strictEqual(porta.livello, 50); assert.strictEqual(porta.blocco, false, "E apre il minigioco del gioco");
  pacchetto("rbCkSerr", { lista: [{ i: 0x7001, c: 1, s: 0, l: 50, a: 0, k: 0 }] }); frame(4);
  assert.strictEqual(porta.livello, 255, "solo con la chiave");
  pacchetto("rbCkSerr", { lista: [{ i: 0x7001, c: 1, s: 1, l: 75, a: 0, k: 1 }] }); frame(4);
  assert.strictEqual(porta.chiusa, false, "con la chiave: aperta"); assert.strictEqual(porta.blocco, true, "e l'apertura passa dal server (che controlla la chiave)");
  porta.chiusa = false; pacchetto("rbCkSerr", { lista: [{ i: 0x7001, c: 1, s: 1, l: 75, a: 0, k: 0 }] }); frame(4);
  assert.strictEqual(porta.chiusa, true); assert.strictEqual(porta.livello, 75);
  porta.chiusa = false; porta.blocco = true; frame(4);   // SkyMP l'ha riaperta (oggetto ricaricato): si richiude
  assert.strictEqual(porta.chiusa, true); assert.strictEqual(porta.blocco, false);
});
prova("serratura: scasso riuscito -> il server lo sa (con i grimaldelli rotti); fallito -> torna chiusa; tasto L; serratura tolta", function () {
  const porta = R[0x7001];
  player.grimaldelli = 5; mirino = 0x7001; inviati.length = 0;
  handlers.menuOpen.forEach((f) => f({ name: "Lockpicking Menu" }));
  assert.strictEqual(porta.blocco, true, "durante il minigioco: niente apertura finta del gioco");
  frame(1); player.grimaldelli = 4; frame(1); player.grimaldelli = 3; frame(1);
  porta.chiusa = false;   // scassinata
  handlers.menuClose.forEach((f) => f({ name: "Lockpicking Menu" })); frame(1);
  const sc = inviati.find((x) => x.op === "scasso"); assert.ok(sc); assert.deepStrictEqual([sc.id, sc.ok, sc.usati], [0x7001, 1, 2]);
  frame(10); assert.strictEqual(porta.chiusa, false, "aspetta la conferma del server");
  pacchetto("rbCkSerr", { lista: [{ i: 0x7001, c: 1, s: 1, l: 75, a: 1, k: 0 }] }); frame(4);
  assert.strictEqual(porta.chiusa, false); assert.strictEqual(porta.blocco, true);
  pacchetto("rbCkSerr", { lista: [{ i: 0x7001, c: 1, s: 1, l: 75, a: 0, k: 0 }] }); frame(1, 5000); frame(2);
  assert.strictEqual(porta.chiusa, true, "scaduto lo scasso: di nuovo chiusa");
  // scasso fallito
  inviati.length = 0; handlers.menuOpen.forEach((f) => f({ name: "Lockpicking Menu" })); player.grimaldelli = 2; frame(1);
  handlers.menuClose.forEach((f) => f({ name: "Lockpicking Menu" })); frame(4);
  const sf = inviati.find((x) => x.op === "scasso"); assert.deepStrictEqual([sf.ok, sf.usati], [0, 1]);
  assert.strictEqual(porta.chiusa, true); assert.strictEqual(porta.blocco, false, "pronta per un altro tentativo");
  // tasto L guardando la porta
  inviati.length = 0; premi(38);
  assert.ok(inviati.some((x) => x.op === "serratura_gira" && x.id === 0x7001));
  mirino = 0; inviati.length = 0; premi(38); assert.ok(!inviati.some((x) => x.op === "serratura_gira"), "senza mirino su una serratura: niente");
  // serratura tolta
  pacchetto("rbCkSerr", { lista: [] }); frame(4);
  assert.strictEqual(porta.chiusa, false); assert.strictEqual(porta.blocco, true, "torna come la vuole SkyMP");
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
Date.now = realNow;
console.log("\nTutte le prove passate (" + ok + ").");
