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
// Questo file e' la parte server. La parte di gioco (tasto e finestra) e' in admin-menu-client.js, che il launcher
// inserisce nella sua copia di skymp5-client.js.
//
// Sicurezza: il menu e' solo un'interfaccia. Ogni richiesta arriva al server, che controlla che chi la
// manda sia admin (proprietario 1, admins.json o "admin" di admin-menu.json) prima di fare qualsiasi cosa.
// Ogni azione viene scritta in admin-menu-log.txt (chi, cosa, a chi).

"use strict";

const fs = require("fs");
const path = require("path");

const DIR = process.cwd();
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
function mandaUi(actor, ui) {
  const u = userOf(actor);
  if (u < 0) return;
  try { mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbAdmUi", ui: ui })); } catch (e) { log("[UI] invio fallito: " + e); }
}
function manda(actor, msg) { mandaUi(actor, vista(actor, msg)); }
function rifiuta(actor) {
  mandaUi(actor, { seq: Date.now() * 1000 + (ST.seq = (ST.seq + 1) % 1000), admin: false });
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

  if (op === "raggiungi") {   // anche da console: raggiungi_<numero di giocatore>
    const p = Math.floor(Number(req.pid));
    const t = online().find(function (x) { return pidOf(x) === p; });
    if (!t) { manda(actor, "Il giocatore n. " + req.pid + " non è online."); return; }
    req = { op: "vai", a: t };
  }
  if (op === "vai" || op === "porta" || req.op === "vai") {
    const opv = req.op === "vai" ? "vai" : op;
    const t = bersaglio(actor, req.a);
    if (!t || t === actor) { manda(actor, "Giocatore non trovato."); return; }
    const da = luogoOf(opv === "vai" ? t : actor);
    if (!da) { manda(actor, "Non so dove si trova."); return; }
    const chiMuovo = opv === "vai" ? actor : t;
    mp.set(chiMuovo, "locationalData", { cellOrWorldDesc: da.cellOrWorldDesc, pos: [da.pos[0] + 80, da.pos[1], da.pos[2] + 20], rot: da.rot || [0, 0, 0] });
    log("[TP] " + chi + (opv === "vai" ? " va da " : " porta da se' ") + nomeOf(t) + " (" + pidOf(t) + ")");
    if (opv === "porta") notify(t, "Un admin ti ha portato da lui.");
    manda(actor, opv === "vai" ? "Sei da " + nomeOf(t) + "." : nomeOf(t) + " è qui.");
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

// ------------------------------------------------------------------ collegamento con il gioco
// Il gioco manda {customPacketType: "rbAdm", req} (codice del menu dentro skymp5-client.js, inserito dal launcher:
// vedi admin-menu-client.js). Gli event source di SkyMP nel nostro client non partono, per questo si usano i customPacket
// come fa tutta la gamemode.
const _prevAdm = global.__rbCustomPacket;
global.__rbCustomPacket = function (userId, rawContent) {
  let c = null;
  try { c = JSON.parse(rawContent); } catch (e) { }
  if (c && c.customPacketType === "rbAdm") {
    let actor = 0;
    try { actor = mp.getUserActor(userId); } catch (e) { }
    try { gestisci(actor, c.req); } catch (e) { log("[ERRORE] " + (c.req && c.req.op) + ": " + (e && e.stack || e)); try { manda(actor, "Errore: " + e); } catch (e2) { } }
    return;
  }
  if (_prevAdm) _prevAdm(userId, rawContent);
};
if (!global.__rbCustomPacketRegistered) {   // se la gamemode non l'ha gia' fatto
  global.__rbCustomPacketRegistered = true;
  mp.on("customPacket", function (userId, rawContent) { if (global.__rbCustomPacket) global.__rbCustomPacket(userId, rawContent); });
}

log("[AVVIO] mod-menu admin caricato: tasto " + CFG.tasto_nome + ", " + CREATURE.length + " creature, " + (CATALOGO.categorie || []).reduce(function (s, c) { return s + (c.oggetti || []).length; }, 0) + " oggetti nel catalogo");

module.exports = { gestisci: gestisci, isAdmin: isAdmin };
