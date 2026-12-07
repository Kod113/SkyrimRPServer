// Atronach RP - mod-menu admin (autore: alessio)
//
// Un menu che si apre con un tasto (F7, si cambia in admin-menu.json) e che vedono solo gli admin.
// Dal menu un admin puo':
//   * vedere i giocatori online e controllarli: andare da loro, portarli da se', curarli, espellerli
//   * dare oggetti a se' o a un altro giocatore (catalogo in admin-menu-oggetti.json o ID libero)
//   * evocare creature (usa l'evoca della gamemode di Davide: cadaveri, loot e pulizia restano i suoi)
//   * godmode, noclip e velocita'
//   * cambiare aspetto (menu di creazione del personaggio) e nome solo per questa sessione:
//     quando esce dal gioco gli tornano aspetto e nome di prima
//
// Come si carica: il launcher Atronach RP mette questo file accanto a gamemode.js e avvia il server con
// atronach-avvio.js, che carica prima gamemode.js e poi questo modulo. Sul server si puo' anche
// aggiungere a mano, in fondo a gamemode.js:  require(require("path").resolve("admin-menu.js"));
//
// Sicurezza: il menu e' solo un'interfaccia. Ogni richiesta arriva al server, che controlla che chi la
// manda sia admin (proprietario 1, admins.json o "admin" di admin-menu.json) prima di fare qualsiasi cosa.
// Ogni azione viene scritta in admin-menu-log.txt (chi, cosa, a chi).

"use strict";

const fs = require("fs");
const path = require("path");

const DIR = process.cwd();
const UI_PROP = "rbAdmUi";          // proprieta' (solo del proprietario) con cui il server manda al client i dati del menu
const EVENT = "_onRbAdmin";         // evento con cui il client manda al server le richieste del menu
const OWNER_IDS = [1];              // come OWNER_PROFILE_IDS della gamemode
const SESSIONE_FILE = "admin-menu-sessione.json";   // aspetto e nome originali di chi li ha cambiati

function fileOf(n) { return path.join(DIR, n); }
function readJson(n, def) { try { return JSON.parse(fs.readFileSync(fileOf(n), "utf8")); } catch (e) { return def; } }
function log(t) { try { fs.appendFileSync(fileOf("admin-menu-log.txt"), new Date().toISOString() + " " + t + "\n"); } catch (e) { } }

const CFG = Object.assign({ tasto: 65, tasto_nome: "F7", admin: [], max_oggetti: 1000, max_creature: 10, velocita_min: 50, velocita_max: 500, creature_extra: [] }, readJson("admin-menu.json", {}));
const CATALOGO = readJson("admin-menu-oggetti.json", { categorie: [] });

// Stato che resta vivo quando SkyMP ricarica la gamemode (si azzera solo al riavvio del server)
const ST = global.__rbAdm = global.__rbAdm || { god: {}, noclip: {}, vel: {}, utenti: {}, seq: 0 };

// ------------------------------------------------------------------ giocatori e admin
function pidOf(actor) { try { const p = mp.get(actor, "profileId"); return typeof p === "number" ? p : -1; } catch (e) { return -1; } }
function isAdmin(actor) {
  const p = pidOf(actor);
  if (p < 0) return false;
  const lista = readJson("admins.json", []);
  return OWNER_IDS.includes(p) || (CFG.admin || []).includes(p) || (Array.isArray(lista) && lista.includes(p));
}
function userOf(actor) { try { const u = mp.getUserByActor(actor); return typeof u === "number" && u !== 65535 ? u : -1; } catch (e) { return -1; } }
function nomeOf(actor) {
  try { const ap = mp.get(actor, "appearance"); if (ap && ap.name) return String(ap.name); } catch (e) { }
  return "Giocatore " + pidOf(actor);
}
function online() {
  let a = [];
  try { a = mp.get(0, "onlinePlayers") || []; } catch (e) { }
  if (!a.length && global.__rbPlayers) {   // ripiego: i giocatori che la gamemode ha sentito negli ultimi 12 secondi
    const now = Date.now();
    Object.keys(global.__rbPlayers).forEach(function (u) {
      if (now - global.__rbPlayers[u].t < 12000) { try { const ac = mp.getUserActor(Number(u)); if (ac) a.push(ac); } catch (e) { } }
    });
  }
  return a.filter(function (x) { return typeof x === "number" && x > 0; });
}
function luogoOf(actor) {
  let ld = null;
  try { ld = mp.get(actor, "locationalData"); } catch (e) { }
  if (!ld || !ld.pos) { try { ld = { cellOrWorldDesc: mp.get(actor, "worldOrCellDesc"), pos: mp.get(actor, "pos"), rot: mp.get(actor, "angle") || [0, 0, 0] }; } catch (e) { ld = null; } }
  return ld && ld.pos ? ld : null;
}
function doveText(ld) {
  if (!ld) return "?";
  const d = String(ld.cellOrWorldDesc || "");
  const p = ld.pos.map(function (v) { return Math.round(v); }).join(", ");
  return (/^3c:/i.test(d) ? "Skyrim" : d.indexOf("Skyrim.esm") >= 0 ? "interno " + d.split(":")[0] : d) + " (" + p + ")";
}
function notify(actor, text) {
  const u = userOf(actor);
  if (u < 0) return;
  try { mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbNotify", text: String(text) })); } catch (e) { }
}

// ------------------------------------------------------------------ vita (proprieta' "percentages", come nella gamemode)
function cura(actor) {
  const p = mp.get(actor, "percentages") || {};
  const o = Object.assign({}, p);
  const k = ("healthPercentage" in p) ? "healthPercentage" : ("health" in p ? "health" : "healthPercentage");
  o[k] = 1;
  if ("magickaPercentage" in o || !("magicka" in o)) { o.magickaPercentage = 1; o.staminaPercentage = 1; } else { o.magicka = 1; o.stamina = 1; }
  mp.set(actor, "percentages", o);
}
function vitaOf(actor) {
  try { const p = mp.get(actor, "percentages"); if (!p) return 1; if (typeof p === "number") return p; const k = ("healthPercentage" in p) ? "healthPercentage" : ("health" in p ? "health" : null); return k ? p[k] : 1; } catch (e) { return 1; }
}

// ------------------------------------------------------------------ creature (lista presa dalla gamemode, cosi' resta allineata)
function creature() {
  let nomi = [];
  try {
    const s = fs.readFileSync(fileOf("gamemode.js"), "utf8");
    const i = s.indexOf("const CREATURES = {");
    if (i >= 0) { const j = s.indexOf("\n};", i); const re = /([a-z_]+):\s*0x/g; let m; const blocco = s.slice(i, j); while ((m = re.exec(blocco))) nomi.push(m[1]); }
    const o = s.indexOf("const ORC_BASE = {");
    if (o >= 0) { const re2 = /([a-z_]+):\s*0x/g; let m2; const riga = s.slice(o, s.indexOf("\n", o)); while ((m2 = re2.exec(riga))) nomi.push(m2[1]); }
  } catch (e) { }
  nomi = nomi.concat(CFG.creature_extra || []);
  return nomi.filter(function (n, k) { return nomi.indexOf(n) === k; });
}
let CREATURE = creature();

// ------------------------------------------------------------------ aspetto e nome della sessione
function sessione() { return readJson(SESSIONE_FILE, {}); }
function salvaSessione(s) { try { fs.writeFileSync(fileOf(SESSIONE_FILE), JSON.stringify(s)); } catch (e) { log("[SESSIONE] scrittura fallita " + e); } }
function ricordaOriginale(actor) {
  const s = sessione();
  if (s[actor]) return;
  let ap = null;
  try { ap = mp.get(actor, "appearance"); } catch (e) { }
  if (!ap) return;
  s[actor] = { pid: pidOf(actor), appearance: ap, user: userOf(actor) };
  salvaSessione(s);
}
function ripristina(actor) {
  const s = sessione();
  const o = s[actor];
  if (!o) return false;
  try { mp.set(actor, "appearance", o.appearance); } catch (e) { log("[SESSIONE] ripristino fallito per " + actor.toString(16) + ": " + e); }
  delete s[actor];
  salvaSessione(s);
  log("[SESSIONE] aspetto e nome originali tornati a " + actor.toString(16) + " (giocatore " + o.pid + ")");
  return true;
}

// ------------------------------------------------------------------ dati del menu mandati al client
function vista(actor, msg) {
  const pid = pidOf(actor);
  const giocatori = online().map(function (a) {
    return { a: a, pid: pidOf(a), nome: nomeOf(a), dove: doveText(luogoOf(a)), io: a === actor, vita: Math.round(vitaOf(a) * 100) };
  }).sort(function (x, y) { return x.io ? -1 : y.io ? 1 : x.nome.localeCompare(y.nome); });
  return {
    seq: Date.now() * 1000 + (ST.seq = (ST.seq + 1) % 1000),
    admin: true,
    msg: msg || "",
    io: { pid: pid, nome: nomeOf(actor), god: !!ST.god[pid], noclip: !!ST.noclip[pid], vel: ST.vel[pid] || 100, cambiato: !!sessione()[actor] },
    giocatori: giocatori,
    creature: CREATURE,
    max: { oggetti: CFG.max_oggetti, creature: CFG.max_creature, velMin: CFG.velocita_min, velMax: CFG.velocita_max },
  };
}
function manda(actor, msg) {
  try { mp.set(actor, UI_PROP, vista(actor, msg)); } catch (e) { log("[UI] invio fallito: " + e); }
}
function rifiuta(actor) {
  try { mp.set(actor, UI_PROP, { seq: Date.now() * 1000 + (ST.seq = (ST.seq + 1) % 1000), admin: false }); } catch (e) { }
  notify(actor, "Il menu admin è riservato agli admin.");
}

// ------------------------------------------------------------------ richieste del menu
function num(v, min, max, def) { const n = Math.floor(Number(v)); if (!Number.isFinite(n)) return def; return Math.max(min, Math.min(max, n)); }
function bersaglio(actor, a) {
  const t = Number(a);
  if (!t || t === actor) return actor;
  return online().includes(t) ? t : 0;
}

function gestisci(actor, req) {
  if (!actor || !req || typeof req !== "object") return;
  const op = String(req.op || "");
  if (op === "ciao") { log("[CLIENT] il codice del menu è partito nel gioco del giocatore " + pidOf(actor) + (isAdmin(actor) ? " (admin)" : "")); return; }
  if (op === "apri") log("[APRI] richiesta dal giocatore " + pidOf(actor) + (isAdmin(actor) ? " (admin)" : " (non admin)"));
  if (!isAdmin(actor)) { log("[RIFIUTO] " + op + " da giocatore " + pidOf(actor) + " (non admin)"); rifiuta(actor); return; }
  const chi = nomeOf(actor) + " (" + pidOf(actor) + ")";
  const pid = pidOf(actor);
  const u = userOf(actor);
  if (u >= 0) ST.utenti[u] = actor;

  if (op === "apri" || op === "aggiorna") { CREATURE = creature(); manda(actor); return; }

  if (op === "vai" || op === "porta") {
    const t = bersaglio(actor, req.a);
    if (!t || t === actor) { manda(actor, "Giocatore non trovato."); return; }
    const da = luogoOf(op === "vai" ? t : actor);
    if (!da) { manda(actor, "Non so dove si trova."); return; }
    const chiMuovo = op === "vai" ? actor : t;
    mp.set(chiMuovo, "locationalData", { cellOrWorldDesc: da.cellOrWorldDesc, pos: [da.pos[0] + 80, da.pos[1], da.pos[2] + 20], rot: da.rot || [0, 0, 0] });
    log("[TP] " + chi + (op === "vai" ? " va da " : " porta da se' ") + nomeOf(t) + " (" + pidOf(t) + ")");
    if (op === "porta") notify(t, "Un admin ti ha portato da lui.");
    manda(actor, op === "vai" ? "Sei da " + nomeOf(t) + "." : nomeOf(t) + " è qui.");
    return;
  }

  if (op === "cura") {
    const t = bersaglio(actor, req.a);
    if (!t) { manda(actor, "Giocatore non trovato."); return; }
    cura(t);
    log("[CURA] " + chi + " cura " + nomeOf(t) + " (" + pidOf(t) + ")");
    if (t !== actor) notify(t, "Un admin ti ha curato.");
    manda(actor, nomeOf(t) + " curato.");
    return;
  }

  if (op === "espelli") {
    const t = bersaglio(actor, req.a);
    if (!t || t === actor) { manda(actor, "Non puoi espellere te stesso."); return; }
    const tu = userOf(t);
    if (tu < 0) { manda(actor, "Giocatore non collegato."); return; }
    const nome = nomeOf(t);
    notify(t, "Sei stato espulso da un admin.");
    log("[ESPULSO] " + chi + " espelle " + nome + " (" + pidOf(t) + ")");
    setTimeout(function () { try { mp.kick(tu); } catch (e) { log("[ESPULSO] kick fallito: " + e); } }, 500);
    setTimeout(function () { manda(actor, nome + " espulso."); }, 1500);
    return;
  }

  if (op === "dai") {
    const t = bersaglio(actor, req.a);
    if (!t) { manda(actor, "Giocatore non trovato."); return; }
    const id = Math.floor(Number(req.id));
    if (!Number.isFinite(id) || id <= 0 || id > 0xFEFFFFFF) { manda(actor, "ID oggetto non valido."); return; }
    const n = num(req.n, 1, CFG.max_oggetti, 1);
    const inv = mp.get(t, "inventory") || { entries: [] };
    const e = inv.entries.find(function (x) { return x.baseId === id && !x.worn && !x.wornLeft; });
    if (e) e.count += n; else inv.entries.push({ baseId: id, count: n });
    mp.set(t, "inventory", inv);
    const cosa = String(req.nome || ("0x" + id.toString(16))).slice(0, 60);
    log("[DAI] " + chi + " da' " + n + " x " + cosa + " [0x" + id.toString(16) + "] a " + nomeOf(t) + " (" + pidOf(t) + ")");
    if (t !== actor) notify(t, "Un admin ti ha dato " + n + " x " + cosa + ".");
    manda(actor, n + " x " + cosa + " dati a " + (t === actor ? "te" : nomeOf(t)) + ".");
    return;
  }

  if (op === "evoca") {
    const nome = String(req.nome || "");
    if (!CREATURE.includes(nome)) { manda(actor, "Creatura sconosciuta."); return; }
    const n = num(req.n, 1, CFG.max_creature, 1);
    if (typeof global.__rbCustomPacket !== "function" || u < 0) { manda(actor, "La gamemode non è caricata: non posso evocare."); return; }
    global.__rbCustomPacket(u, JSON.stringify({ customPacketType: "rbSpawn", name: nome, qty: n }));
    log("[EVOCA] " + chi + " evoca " + n + " x " + nome);
    manda(actor, "Evocati " + n + " x " + nome.replace(/_/g, " ") + ".");
    return;
  }

  if (op === "god") {
    const on = !!req.on;
    ST.god[pid] = on;
    global.__rbGod = global.__rbGod || {};   // il godmod della gamemode: i tuoi colpi fanno 999
    global.__rbGod[pid] = on;
    if (on) cura(actor);
    if (u >= 0) { try { mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbGod", on: on })); } catch (e) { } }
    log("[GOD] " + chi + " -> " + on);
    manda(actor, on ? "Godmode attivo: non perdi vita e i tuoi colpi fanno 999." : "Godmode spento.");
    return;
  }

  if (op === "noclip") {
    ST.noclip[pid] = !!req.on;
    log("[NOCLIP] " + chi + " -> " + ST.noclip[pid]);
    manda(actor, ST.noclip[pid] ? "Noclip attivo: passi attraverso muri e terreno." : "Noclip spento.");
    return;
  }

  if (op === "velocita") {
    const v = num(req.v, CFG.velocita_min, CFG.velocita_max, 100);
    ST.vel[pid] = v;
    log("[VELOCITA] " + chi + " -> " + v + "%");
    manda(actor, "Velocità " + v + "%.");
    return;
  }

  if (op === "aspetto") {
    ricordaOriginale(actor);
    try { mp.set(actor, "isRaceMenuOpen", true); } catch (e) { manda(actor, "Non riesco ad aprire il menu dell'aspetto: " + e); return; }
    log("[ASPETTO] " + chi + " apre il menu dell'aspetto");
    return;
  }

  if (op === "nome") {
    const nuovo = String(req.nome || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
    if (!nuovo) { manda(actor, "Scrivi un nome."); return; }
    ricordaOriginale(actor);
    const ap = mp.get(actor, "appearance");
    if (!ap) { manda(actor, "Non trovo il tuo personaggio."); return; }
    const copia = JSON.parse(JSON.stringify(ap));
    copia.name = nuovo;
    mp.set(actor, "appearance", copia);
    log("[NOME] " + chi + " si chiama ora '" + nuovo + "' per questa sessione");
    manda(actor, "Ora ti chiami " + nuovo + " (fino a quando esci dal gioco).");
    return;
  }

  if (op === "ripristina") {
    manda(actor, ripristina(actor) ? "Aspetto e nome originali ripristinati." : "Non avevi cambiato aspetto o nome.");
    return;
  }
}

// ------------------------------------------------------------------ godmode: la vita torna piena
if (global.__rbAdmGodTimer) clearInterval(global.__rbAdmGodTimer);
global.__rbAdmGodTimer = setInterval(function () {
  try {
    online().forEach(function (a) {
      const p = pidOf(a);
      if (!ST.god[p]) return;
      if (!isAdmin(a)) { ST.god[p] = false; return; }
      if (vitaOf(a) < 0.999) cura(a);
    });
  } catch (e) { }
}, 400);

// ------------------------------------------------------------------ fine sessione: tutto torna normale
global.__rbAdmDisconnect = function (userId) {
  const actor = ST.utenti[userId];
  delete ST.utenti[userId];
  const s = sessione();
  Object.keys(s).forEach(function (k) { if (s[k].user === userId || Number(k) === actor) ripristina(Number(k)); });
  if (actor) { const p = pidOf(actor); if (p >= 0) { delete ST.god[p]; delete ST.noclip[p]; delete ST.vel[p]; if (global.__rbGod) delete global.__rbGod[p]; } }
};
if (!global.__rbAdmDisconnectReg) {
  global.__rbAdmDisconnectReg = true;
  try { mp.on("disconnect", function (userId) { try { if (global.__rbAdmDisconnect) global.__rbAdmDisconnect(userId); } catch (e) { log("[SESSIONE] errore " + e); } }); } catch (e) { log("[SESSIONE] mp.on disconnect non disponibile: " + e); }
}
// Al primo avvio del server (non quando la gamemode si ricarica) la sessione di prima e' finita: aspetto e nome tornano originali
if (!global.__rbAdmAvviato) {
  global.__rbAdmAvviato = true;
  Object.keys(sessione()).forEach(function (k) { ripristina(Number(k)); });
}

// ------------------------------------------------------------------ registrazione presso SkyMP
try {
  mp.makeProperty(UI_PROP, { isVisibleByOwner: true, isVisibleByNeighbors: false, updateOwner: "ctx.sp.storage.rbAdmUi = ctx.value;", updateNeighbor: "" });
} catch (e) { log("[AVVIO] makeProperty: " + e); }

mp[EVENT] = function (actor, req) {
  try { gestisci(actor, req); } catch (e) { log("[ERRORE] " + (req && req.op) + ": " + (e && e.stack || e)); try { manda(actor, "Errore: " + e); } catch (e2) { } }
};

// ------------------------------------------------------------------ codice che gira nel gioco (client)
// Viene mandato a ogni giocatore come "event source" di SkyMP: non serve cambiare skymp5-client.js.
// Per chi non e' admin non fa niente: il menu si apre solo quando il server risponde che sei admin.
function clientMain(ctx, D) {
  var sp = ctx.sp;
  var tok = Math.random();
  sp.storage.rbAdmTok = tok;   // se la gamemode si ricarica, la copia vecchia di questo codice si spegne
  function vivo() { return sp.storage.rbAdmTok === tok; }
  var S = { aperto: false, attesa: 0, seq: null, giu: false, coda: [], fatto: { god: false, noclip: false, vel: 100 }, nomi: null, ni: 0, ids: [], libOk: false, ultimo: null };
  function ui() { var u = sp.storage.rbAdmUi; if (!u) { var m = sp.storage.ownerModel; u = m && m.rbAdmUi; } return u; }
  function js(code) { try { sp.browser.executeJavaScript(code); } catch (e) { } }
  function nota(t) { try { sp.Debug.notification(String(t)); } catch (e) { } }
  function occupato() {
    var menu = ["Console", "Main Menu", "Loading Menu", "RaceSex Menu", "MessageBoxMenu", "Journal Menu"];
    for (var i = 0; i < menu.length; i++) { try { if (sp.Ui.isMenuOpen(menu[i])) return true; } catch (e) { } }
    return false;
  }
  function manda(o) { try { ctx.sendEvent(o); } catch (e) { } }
  function libreria() { js("if(!window.__rbAdm){(" + D.lib + ")(" + JSON.stringify(D.cat) + "," + JSON.stringify(D.tastoInfo) + ");}"); }
  function apri(u) {
    libreria();
    js("window.__rbAdm.show(" + JSON.stringify(u) + ")");
    if (S.nomi && S.ni >= S.ids.length) js("window.__rbAdm.setNames(" + JSON.stringify(S.nomi) + ")");
    try { sp.browser.setVisible(true); sp.browser.setFocused(true); } catch (e) { }
    S.aperto = true;
    if (!S.nomi) { S.nomi = []; S.ni = 0; }
  }
  function chiudi() {
    js("window.__rbAdm&&window.__rbAdm.hide()");
    if (S.aperto) { try { sp.browser.setFocused(false); } catch (e) { } }
    S.aperto = false;
  }
  function applica(io) {
    var pl = sp.Game.getPlayer();
    if (!pl) return;
    if (io.god !== S.fatto.god) { try { sp.Debug.setGodMode(!!io.god); } catch (e) { } S.fatto.god = !!io.god; }
    if (io.noclip !== S.fatto.noclip) { try { sp.Debug.toggleCollisions(); } catch (e) { } S.fatto.noclip = !!io.noclip; }
    if (io.vel !== S.fatto.vel) {
      try {
        pl.setActorValue("SpeedMult", io.vel);
        pl.modActorValue("CarryWeight", 0.1); pl.modActorValue("CarryWeight", -0.1);   // il gioco applica la velocita' nuova solo quando cambia il peso trasportabile
      } catch (e) { }
      S.fatto.vel = io.vel;
    }
  }
  var TIPI_OGGETTO = [23, 26, 27, 30, 31, 32, 41, 42, 45, 46, 52];   // pergamena, armatura, libro, ingrediente, luce, oggetto, arma, munizione, chiave, pozione, gemma
  function esegui(m) {
    if (m.op === "chiudi") { chiudi(); return; }
    if (m.op === "dai" && m.libero) {
      var f = null;
      try { f = sp.Game.getFormEx(Number(m.id)); } catch (e) { }
      var tipo = -1; try { tipo = f ? f.getType() : -1; } catch (e) { }
      if (!f || TIPI_OGGETTO.indexOf(tipo) < 0) { js("window.__rbAdm&&window.__rbAdm.status(" + JSON.stringify("L'ID 0x" + Number(m.id).toString(16) + " non è un oggetto che si può dare.") + ")"); return; }
      try { m.nome = f.getName() || m.nome; } catch (e) { }
    }
    if (m.op === "aspetto") chiudi();
    manda(m);
  }
  sp.on("browserMessage", function (e) {
    if (!vivo()) return;
    var a = (e && e.arguments) || [];
    if (a[0] !== "rbAdm") return;
    try { S.coda.push(JSON.parse(a[1])); } catch (x) { }
  });
  sp.on("update", function () {
    if (!vivo()) return;
    var now = Date.now();
    if (!S.salutato) { S.salutato = true; manda({ op: "ciao" }); if (D.diag) { nota("[diagnosi] menu admin pronto: premi " + D.tastoInfo.nome); try { sp.printConsole("[menu admin] codice partito"); } catch (e) { } } }
    // tasto del menu (pressione singola)
    var giu = false;
    try { giu = sp.Input.isKeyPressed(D.tasto); } catch (e) { }
    if (giu && !S.giu) {
      if (S.aperto) chiudi();
      else if (!occupato() && now - S.attesa > 1500) { S.attesa = now; manda({ op: "apri" }); if (D.diag) nota("[diagnosi] F7 premuto, chiedo il menu al server"); }
    }
    S.giu = giu;
    // se il browser perde il fuoco (Esc) il menu si chiude
    if (S.aperto) { var foc = true; try { foc = sp.browser.isFocused(); } catch (e) { } if (!foc) chiudi(); }
    // richieste dal menu
    while (S.coda.length) { try { esegui(S.coda.shift()); } catch (e) { } }
    // risposte del server
    var u = ui();
    if (D.diag && u && u.seq !== S.seq && S.seq !== null) { try { sp.printConsole("[menu admin] risposta del server " + u.seq + " admin=" + u.admin); } catch (e) { } }
    if (u && u.seq !== undefined) {
      if (S.seq === null) S.seq = u.seq;   // dati rimasti da una sessione vecchia: si ignorano
      else if (u.seq !== S.seq) {
        S.seq = u.seq;
        if (u.admin) {
          if (u.io) applica(u.io);
          if (u.msg) nota(u.msg);
          if (S.aperto) js("window.__rbAdm&&window.__rbAdm.show(" + JSON.stringify(u) + ")");
          else if (S.attesa && now - S.attesa < 5000) apri(u);
        }
        S.attesa = 0;
      }
    }
    // nomi italiani degli oggetti del catalogo, 120 per fotogramma (si fa una volta sola)
    if (S.nomi && S.ni < S.ids.length) {
      for (var k = 0; k < 120 && S.ni < S.ids.length; k++, S.ni++) {
        var nm = "";
        try { var fo = sp.Game.getFormEx(S.ids[S.ni]); if (fo) nm = fo.getName() || ""; } catch (e) { }
        S.nomi.push(nm);
      }
      if (S.ni >= S.ids.length && S.aperto) js("window.__rbAdm&&window.__rbAdm.setNames(" + JSON.stringify(S.nomi) + ")");
    }
  });
  for (var c = 0; c < D.cat.length; c++) for (var j = 0; j < D.cat[c].oggetti.length; j++) S.ids.push(D.cat[c].oggetti[j][0]);
}

// ------------------------------------------------------------------ il menu disegnato nel browser del gioco
function browserLib(CAT, TASTO) {
  var W = window, doc = document, d = null, dati = null, tab = "giocatori", nomi = null, sel = { cat: 0, cerca: "", a: 0 };
  function send(o) { try { W.skyrimPlatform.sendMessage("rbAdm", JSON.stringify(o)); } catch (e) { } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function css() {
    if (doc.getElementById("rbAdmCss")) return;
    var s = doc.createElement("style"); s.id = "rbAdmCss";
    s.textContent = "#rbAdm{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:760px;max-height:80vh;display:flex;flex-direction:column;z-index:100000;font:15px Georgia,serif;color:#f2e6c9;background:rgba(20,14,8,0.94);border:3px solid #b8964e;border-radius:10px;box-shadow:0 0 30px #000}" +
      "#rbAdm h1{margin:0;padding:12px 16px;font-size:22px;border-bottom:1px solid #5a4626;display:flex;justify-content:space-between;align-items:center}" +
      "#rbAdm .tabs{display:flex;gap:4px;padding:8px 12px 0}#rbAdm .tabs button{flex:1}" +
      "#rbAdm .corpo{overflow-y:auto;padding:12px 16px;flex:1}#rbAdm .stato{padding:8px 16px;border-top:1px solid #5a4626;min-height:20px;color:#e8c97a}" +
      "#rbAdm button{font:14px Georgia,serif;color:#f2e6c9;background:#3a2b17;border:1px solid #b8964e;border-radius:5px;padding:5px 10px;cursor:pointer}#rbAdm button:hover{background:#5a4220}#rbAdm button.on{background:#7a5a22}" +
      "#rbAdm input,#rbAdm select{font:14px Georgia,serif;color:#f2e6c9;background:#120c06;border:1px solid #7a6235;border-radius:4px;padding:5px}" +
      "#rbAdm table{width:100%;border-collapse:collapse}#rbAdm td{padding:6px 4px;border-bottom:1px solid #3a2b17;vertical-align:middle}#rbAdm .pic{color:#b9a77f;font-size:12px}" +
      "#rbAdm .riga{display:flex;gap:8px;align-items:center;margin:8px 0;flex-wrap:wrap}#rbAdm .lista{max-height:330px;overflow-y:auto;border:1px solid #3a2b17;margin-top:8px}" +
      "#rbAdm .ogg{display:flex;justify-content:space-between;padding:4px 8px;cursor:pointer}#rbAdm .ogg:hover{background:#3a2b17}#rbAdm .ogg.sel{background:#5a4220}";
    doc.head.appendChild(s);
  }
  function nomeOggetto(ci, oi, gi) { var n = nomi && nomi[gi]; return n || CAT[ci].oggetti[oi][1]; }
  function giocatori() {
    var h = "<table>";
    dati.giocatori.forEach(function (g) {
      h += "<tr><td><b>" + esc(g.nome) + "</b>" + (g.io ? " (tu)" : "") + "<div class='pic'>n. " + g.pid + " · vita " + g.vita + "% · " + esc(g.dove) + "</div></td><td style='text-align:right;white-space:nowrap'>" +
        (g.io ? "" : "<button data-op='vai' data-a='" + g.a + "'>Vai da lui</button> <button data-op='porta' data-a='" + g.a + "'>Porta qui</button> ") +
        "<button data-op='cura' data-a='" + g.a + "'>Cura</button> <button data-op='daiA' data-a='" + g.a + "'>Dai oggetto</button>" +
        (g.io ? "" : " <button data-op='espelli' data-a='" + g.a + "' data-nome='" + esc(g.nome) + "'>Espelli</button>") + "</td></tr>";
    });
    return h + "</table><div class='riga'><button data-op='aggiorna'>Aggiorna</button></div>";
  }
  function oggetti() {
    var h = "<div class='riga'>A: <select id='rbAdmA'><option value='0'>me</option>";
    dati.giocatori.forEach(function (g) { if (!g.io) h += "<option value='" + g.a + "'" + (sel.a === g.a ? " selected" : "") + ">" + esc(g.nome) + "</option>"; });
    h += "</select> Quanti: <input id='rbAdmN' type='number' min='1' max='" + dati.max.oggetti + "' value='1' style='width:70px'></div>";
    h += "<div class='riga'><select id='rbAdmCat'>";
    CAT.forEach(function (c, i) { h += "<option value='" + i + "'" + (sel.cat === i ? " selected" : "") + ">" + esc(c.nome) + " (" + c.oggetti.length + ")</option>"; });
    h += "</select><input id='rbAdmCerca' placeholder='Cerca…' value='" + esc(sel.cerca) + "' style='flex:1'></div><div class='lista' id='rbAdmLista'></div>";
    h += "<div class='riga'>ID libero (esadecimale): <input id='rbAdmId' placeholder='es. f = oro' style='width:140px'><button data-op='daiLibero'>Dai</button></div>";
    return h;
  }
  function lista() {
    var el = doc.getElementById("rbAdmLista"); if (!el) return;
    var base = 0; for (var i = 0; i < sel.cat; i++) base += CAT[i].oggetti.length;
    var q = sel.cerca.toLowerCase(), h = "", n = 0;
    CAT[sel.cat].oggetti.forEach(function (o, oi) {
      if (n >= 250) return;
      var gi = base + oi, nm = nomeOggetto(sel.cat, oi, gi);
      if (nomi && !nomi[gi]) return;   // oggetto senza nome nel gioco: non si mostra
      if (q && nm.toLowerCase().indexOf(q) < 0 && o[1].toLowerCase().indexOf(q) < 0) return;
      n++;
      h += "<div class='ogg' data-id='" + o[0] + "' data-nome='" + esc(nm) + "'><span>" + esc(nm) + "</span><span class='pic'>" + esc(o[1]) + " · " + o[0].toString(16) + "</span></div>";
    });
    el.innerHTML = h || "<div class='ogg'>Nessun oggetto.</div>";
  }
  function creature() {
    var h = "<div class='riga'>Quante: <input id='rbAdmNc' type='number' min='1' max='" + dati.max.creature + "' value='1' style='width:60px'> <span class='pic'>compaiono vicino a te</span></div><div class='riga'>";
    dati.creature.forEach(function (c) { h += "<button data-op='evoca' data-nome='" + esc(c) + "'>" + esc(c.replace(/_/g, " ")) + "</button>"; });
    return h + "</div>";
  }
  function io() {
    var x = dati.io;
    return "<div class='riga'><button data-op='god' class='" + (x.god ? "on" : "") + "'>Godmode: " + (x.god ? "ATTIVO" : "spento") + "</button>" +
      "<button data-op='noclip' class='" + (x.noclip ? "on" : "") + "'>Noclip: " + (x.noclip ? "ATTIVO" : "spento") + "</button></div>" +
      "<div class='riga'>Velocità: <input id='rbAdmVel' type='range' min='" + dati.max.velMin + "' max='" + dati.max.velMax + "' step='10' value='" + x.vel + "' style='flex:1'><b id='rbAdmVelN'>" + x.vel + "%</b><button data-op='velocita'>Applica</button><button data-op='vel100'>Normale</button></div>" +
      "<div class='riga'>Nome per questa sessione: <input id='rbAdmNome' value='" + esc(x.nome) + "' maxlength='40' style='flex:1'><button data-op='nome'>Cambia</button></div>" +
      "<div class='riga'><button data-op='aspetto'>Cambia aspetto</button>" + (x.cambiato ? "<button data-op='ripristina'>Torna all'aspetto e al nome di prima</button>" : "") + "</div>" +
      "<div class='pic'>Aspetto e nome tornano quelli di prima quando esci dal gioco.</div>";
  }
  function disegna() {
    if (!d || !dati) return;
    var tabs = [["giocatori", "Giocatori"], ["oggetti", "Oggetti"], ["creature", "Creature"], ["io", "Il mio personaggio"]];
    var h = "<h1><span>Menu admin</span><span class='pic'>" + esc(TASTO.nome) + " o Esc per chiudere <button data-op='chiudi'>✕</button></span></h1><div class='tabs'>";
    tabs.forEach(function (t) { h += "<button data-tab='" + t[0] + "' class='" + (tab === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; });
    h += "</div><div class='corpo'>" + (tab === "giocatori" ? giocatori() : tab === "oggetti" ? oggetti() : tab === "creature" ? creature() : io()) + "</div><div class='stato' id='rbAdmStato'>" + esc(dati.msg || "") + "</div>";
    d.innerHTML = h;
    if (tab === "oggetti") lista();
  }
  function stato(t) { var s = doc.getElementById("rbAdmStato"); if (s) s.textContent = t; }
  function val(id) { var e = doc.getElementById(id); return e ? e.value : ""; }
  function clic(ev) {
    var t = ev.target;
    while (t && t !== d && !(t.dataset && (t.dataset.op || t.dataset.tab || t.dataset.id))) t = t.parentNode;
    if (!t || t === d) return;
    if (t.dataset.tab) { tab = t.dataset.tab; disegna(); return; }
    if (t.dataset.id) {
      var n = Math.max(1, Math.min(dati.max.oggetti, parseInt(val("rbAdmN"), 10) || 1));
      send({ op: "dai", a: Number(val("rbAdmA")) || 0, id: Number(t.dataset.id), n: n, nome: t.dataset.nome });
      stato("Invio…"); return;
    }
    var op = t.dataset.op, a = Number(t.dataset.a) || 0;
    if (op === "chiudi") { send({ op: "chiudi" }); return; }
    if (op === "aggiorna") { send({ op: "aggiorna" }); return; }
    if (op === "vai" || op === "porta" || op === "cura") { send({ op: op, a: a }); stato("Invio…"); return; }
    if (op === "espelli") { if (t.dataset.conferma === "1") { send({ op: "espelli", a: a }); stato("Invio…"); } else { t.dataset.conferma = "1"; t.textContent = "Sicuro? Clicca ancora"; } return; }
    if (op === "daiA") { sel.a = a; tab = "oggetti"; disegna(); return; }
    if (op === "daiLibero") {
      var id = parseInt(String(val("rbAdmId")).replace(/^0x/i, ""), 16);
      if (!id) { stato("Scrivi un ID esadecimale (per esempio f per l'oro)."); return; }
      send({ op: "dai", libero: true, a: Number(val("rbAdmA")) || 0, id: id, n: Math.max(1, Math.min(dati.max.oggetti, parseInt(val("rbAdmN"), 10) || 1)), nome: "0x" + id.toString(16) });
      stato("Invio…"); return;
    }
    if (op === "evoca") { send({ op: "evoca", nome: t.dataset.nome, n: Math.max(1, Math.min(dati.max.creature, parseInt(val("rbAdmNc"), 10) || 1)) }); stato("Invio…"); return; }
    if (op === "god") { send({ op: "god", on: !dati.io.god }); return; }
    if (op === "noclip") { send({ op: "noclip", on: !dati.io.noclip }); return; }
    if (op === "velocita") { send({ op: "velocita", v: Number(val("rbAdmVel")) }); return; }
    if (op === "vel100") { send({ op: "velocita", v: 100 }); return; }
    if (op === "nome") { send({ op: "nome", nome: val("rbAdmNome") }); return; }
    if (op === "aspetto" || op === "ripristina") { send({ op: op }); return; }
  }
  function input(ev) {
    var t = ev.target;
    if (t.id === "rbAdmCerca") { sel.cerca = t.value; lista(); }
    if (t.id === "rbAdmCat") { sel.cat = Number(t.value); sel.cerca = ""; disegna(); }
    if (t.id === "rbAdmA") sel.a = Number(t.value) || 0;
    if (t.id === "rbAdmVel") { var n = doc.getElementById("rbAdmVelN"); if (n) n.textContent = t.value + "%"; }
  }
  W.__rbAdm = {
    show: function (u) {
      css();
      dati = u;
      if (!d) { d = doc.createElement("div"); d.id = "rbAdm"; d.addEventListener("click", clic); d.addEventListener("input", input); d.addEventListener("change", input); doc.body.appendChild(d); }
      d.style.display = "flex";
      var cerca = doc.getElementById("rbAdmCerca"), fuoco = cerca && doc.activeElement === cerca;
      disegna();
      if (fuoco) { var c2 = doc.getElementById("rbAdmCerca"); if (c2) { c2.focus(); c2.selectionStart = c2.value.length; } }
    },
    hide: function () { if (d) d.style.display = "none"; },
    setNames: function (n) { nomi = n; if (tab === "oggetti") lista(); },
    status: stato,
  };
  doc.addEventListener("keydown", function (ev) { if (ev.keyCode === TASTO.js && d && d.style.display !== "none") send({ op: "chiudi" }); });
}

// Codice DirectX del tasto -> keyCode del browser (per chiudere il menu con lo stesso tasto quando il browser ha il fuoco)
function keyCodeBrowser(dx) {
  if (dx >= 59 && dx <= 68) return 112 + (dx - 59);   // F1-F10
  if (dx === 87) return 122; if (dx === 88) return 123; // F11, F12
  if (dx === 210) return 45;                              // Ins
  return 0;
}

const CAT_CLIENT = (CATALOGO.categorie || []).map(function (c) { return { nome: c.nome, oggetti: c.oggetti || [] }; });
mp.makeEventSource(EVENT, "(" + clientMain.toString() + ")(ctx, " + JSON.stringify({
  tasto: Number(CFG.tasto) || 65,
  diag: !!CFG.diagnosi,
  tastoInfo: { nome: String(CFG.tasto_nome || "F7"), js: keyCodeBrowser(Number(CFG.tasto) || 65) },
  cat: CAT_CLIENT,
  lib: browserLib.toString(),
}) + ");");

// Diagnosi ("diagnosi": true in admin-menu.json): un event source minuscolo, per capire se il problema e' la dimensione del menu
if (CFG.diagnosi) {
  mp.makeEventSource("_onRbAdminPing", 'ctx.sp.once("update", function () { try { ctx.sp.Debug.notification("[diagnosi] ping del menu admin arrivato"); } catch (e) { } ctx.sendEvent("ping"); });');
  mp._onRbAdminPing = function (actor) { log("[DIAGNOSI] ping ricevuto dal giocatore " + pidOf(actor)); };
}

log("[AVVIO] mod-menu admin caricato: tasto " + CFG.tasto_nome + ", " + CREATURE.length + " creature, " + CAT_CLIENT.reduce(function (s, c) { return s + c.oggetti.length; }, 0) + " oggetti nel catalogo");

module.exports = { gestisci: gestisci, isAdmin: isAdmin };
