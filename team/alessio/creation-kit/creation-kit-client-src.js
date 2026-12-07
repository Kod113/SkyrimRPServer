// Atronach RP - Creation Kit in gioco, parte che gira nel gioco (autore: alessio)
//
// Contiene:
//   * per TUTTI i giocatori: le modifiche del Creation Kit (posizione, rotazione, scala, nascosto) applicate agli oggetti
//     quando sono caricati, cosi' tutti vedono la mappa uguale;
//   * per gli admin: il tasto (F8), la finestra del menu, la scelta degli oggetti e lo spostamento con il tastierino.
// Lo "impacchetta" in creation-kit-client.js, che il launcher Atronach RP inserisce nella sua copia di skymp5-client.js
// (subito prima di "var FormView = /** @class */", come il mod-menu). Il file di Davide nel repo non cambia.
//
// Dopo una modifica a questo file o a creation-kit.json (tasto):
//     node creation-kit-client-src.js
// rigenera creation-kit-client.js.

"use strict";

function clientMain(ctx, D) {
  var sp = ctx.sp;
  var tok = Math.random();
  sp.storage.rbCkTok = tok;   // se la gamemode si ricarica, la copia vecchia di questo codice si spegne
  function vivo() { return sp.storage.rbCkTok === tok; }
  var K = D.tasti;
  var S = {
    aperto: false, attesa: 0, giu: {}, coda: [], M: {}, chiavi: [], ci: 0, sporco: true, fatti: {}, noi: {}, bloccati: {},
    sel: null, manip: null, attendo: null, lampeggia: null, ultimoT: Date.now(), libOk: false, ciao: 0, avvio: Date.now(),
  };
  function js(code) { try { sp.browser.executeJavaScript(code); } catch (e) { } }
  function nota(t) { try { sp.Debug.notification(String(t)); } catch (e) { } }
  function manda(o) { try { ctx.sendEvent(o); } catch (e) { } }
  function dbg(t) { try { if (ctx.dbg) ctx.dbg(t); } catch (e) { } }
  function ui(o) { if (S.libOk || S.aperto || S.manip) { libreria(); js("window.__rbCk&&window.__rbCk.dati(" + JSON.stringify(o) + ")"); } }
  function stato(t) { ui({ tipo: "msg", msg: t }); }
  function libreria() { if (!S.libOk) { js("if(!window.__rbCk){(" + D.lib + ")(" + JSON.stringify(D.info) + ");}"); S.libOk = true; } }
  function occupato() {
    var menu = ["Console", "Main Menu", "Loading Menu", "RaceSex Menu", "MessageBoxMenu", "Journal Menu", "InventoryMenu", "ContainerMenu", "MapMenu"];
    for (var i = 0; i < menu.length; i++) { try { if (sp.Ui.isMenuOpen(menu[i])) return true; } catch (e) { } }
    return false;
  }
  function premuto(k) { try { return sp.Input.isKeyPressed(k); } catch (e) { return false; } }
  function appenaPremuto(k) { var g = premuto(k), prima = S.giu[k]; S.giu[k] = g; return g && !prima; }

  // ------------------------------------------------------------------ oggetti: id del server <-> oggetto nel gioco
  function refDi(id, nuovo) {
    var loc = (nuovo || id >= 0xff000000) ? ctx.toLocal(id) : id;
    if (!loc) return null;
    var f = null; try { f = sp.Game.getFormEx(loc); } catch (e) { }
    if (!f) return null;
    var r = null; try { r = sp.ObjectReference.from(f); } catch (e) { }
    return r;
  }
  function trasf(r) {
    return { pos: [r.getPositionX(), r.getPositionY(), r.getPositionZ()], rot: [r.getAngleX(), r.getAngleY(), r.getAngleZ()], scala: r.getScale() };
  }
  function arr(v, n) { return Math.round(v * n) / n; }
  function trasfArr(t) { return { pos: t.pos.map(function (v) { return arr(v, 10); }), rot: t.rot.map(function (v) { return arr(((v % 360) + 360) % 360, 100); }), scala: arr(t.scala, 1000) }; }
  function diffAng(a, b) { return Math.abs(((a - b) % 360 + 540) % 360 - 180); }
  function metti(r, t) {
    try {
      var c = trasf(r);
      if (diffAng(c.rot[0], t.rot[0]) > 0.3 || diffAng(c.rot[1], t.rot[1]) > 0.3 || diffAng(c.rot[2], t.rot[2]) > 0.3) r.setAngle(t.rot[0], t.rot[1], t.rot[2]);
      if (Math.abs(c.pos[0] - t.pos[0]) > 0.5 || Math.abs(c.pos[1] - t.pos[1]) > 0.5 || Math.abs(c.pos[2] - t.pos[2]) > 0.5) r.setPosition(t.pos[0], t.pos[1], t.pos[2]);
      if (t.scala && Math.abs(c.scala - t.scala) > 0.002) r.setScale(t.scala);
    } catch (e) { }
  }
  function giocatore() { try { return sp.Game.getPlayer(); } catch (e) { return null; } }
  function avanti(pl) { var a = pl.getAngleZ() * Math.PI / 180; return [Math.sin(a), Math.cos(a)]; }

  // ------------------------------------------------------------------ le modifiche del mondo applicate a tutti
  function ricevi(pk) {
    if (pk.tutti) { S.M = {}; S.fatti = {}; }
    (pk.lista || []).forEach(function (e) {
      if (e.x) { delete S.M[e.i]; delete S.fatti[e.i]; unaVolta(e); }
      else { S.M[e.i] = e; delete S.fatti[e.i]; }
    });
    S.sporco = true;
  }
  function unaVolta(e) {   // oggetto tolto dall'elenco: torna com'era (originale) o e' stato eliminato (nuovo)
    if (e.d) return;
    var r = refDi(e.i, false); if (!r) return;
    try { if ((S.noi[e.i] || e.eraNascosto) && r.isDisabled()) r.enable(false); } catch (x) { }
    delete S.noi[e.i];
    if (e.p && e.r) { try { if (r.is3DLoaded()) metti(r, { pos: e.p, rot: e.r, scala: e.s || 1 }); } catch (x) { } }
  }
  function applica(e) {
    if (S.manip && S.manip.id === e.i) return;
    var r = refDi(e.i, !!e.n); if (!r) return;
    if (e.h) { try { if (!r.isDisabled()) { r.disable(false); } S.noi[e.i] = 1; } catch (x) { } return; }
    try { if (S.noi[e.i] && r.isDisabled()) r.enable(false); delete S.noi[e.i]; } catch (x) { }
    var carico = false; try { carico = r.is3DLoaded(); } catch (x) { }
    if (!carico) return;
    if (e.p && e.r) metti(r, { pos: e.p, rot: e.r, scala: e.s || 1 });
    var loc = 0; try { loc = r.getFormID(); } catch (x) { }
    if (loc && !S.bloccati[loc]) { S.bloccati[loc] = 1; try { r.setMotionType(4, true); } catch (x) { } }   // fermo: la fisica non lo sposta piu'
  }
  function giro() {
    if (S.sporco) { S.chiavi = Object.keys(S.M); S.ci = 0; S.sporco = false; }
    var n = S.chiavi.length; if (!n) return;
    for (var k = 0; k < 120 && k < n; k++) {
      if (S.ci >= n) S.ci = 0;
      var e = S.M[S.chiavi[S.ci++]];
      if (e) { try { applica(e); } catch (x) { } }
    }
  }

  // ------------------------------------------------------------------ scegliere un oggetto
  function infoLocale(r) {
    var b = null, nome = "", dist = 0;
    try { b = r.getBaseObject(); nome = b ? (b.getName() || "") : ""; } catch (e) { }
    try { var pl = giocatore(); dist = Math.round(pl.getDistance(r)); } catch (e) { }
    var t = trasfArr(trasf(r));
    var dis = false; try { dis = r.isDisabled(); } catch (e) { }
    return { nome: nome, dist: dist, pos: t.pos, rot: t.rot, scala: t.scala, disattivo: dis, base: b ? b.getFormID() : 0 };
  }
  function scegliRef(r) {
    var loc = 0; try { loc = r.getFormID(); } catch (e) { }
    if (!loc) return false;
    var id = loc >= 0xff000000 ? ctx.toRemote(loc) : loc;
    if (!id) { stato("Questo oggetto esiste solo nel tuo gioco (non è del server): non si può modificare."); return false; }
    var li = infoLocale(r);
    S.sel = { id: id, base: li.base, nome: li.nome };
    ui({ tipo: "locale", sel: { id: id, base: li.base, nome: li.nome, dist: li.dist, pos: li.pos, rot: li.rot, scala: li.scala, disattivo: li.disattivo } });
    manda({ op: "seleziona", id: id, base: li.base });
    return true;
  }
  function scegliId(id, base) {
    var r = refDi(id, id >= 0xff000000);
    if (r && scegliRef(r)) return;
    S.sel = { id: id, base: base || 0, nome: "" };
    ui({ tipo: "locale", sel: { id: id, base: base || 0, nome: "", lontano: true } });
    manda({ op: "seleziona", id: id, base: base || 0 });
  }
  var TIPI_NO = { 43: 1, 62: 1, 9: 1 };   // personaggi, giocatori
  function riferimentiVicini(raggio) {
    var out = [], pl = giocatore(); if (!pl) return out;
    var cell = null; try { cell = pl.getParentCell(); } catch (e) { }
    if (!cell) return out;
    var n = 0; try { n = cell.getNumRefs(0); } catch (e) { }
    if (n > 6000) n = 6000;
    var px = pl.getPositionX(), py = pl.getPositionY(), pz = pl.getPositionZ(), mio = pl.getFormID();
    for (var i = 0; i < n; i++) {
      var r = null; try { r = cell.getNthRef(i, 0); } catch (e) { }
      if (!r) continue;
      try {
        var loc = r.getFormID(); if (loc === mio || loc === 0x14) continue;
        var b = r.getBaseObject(); if (!b) continue;
        var ty = b.getType(); if (TIPI_NO[ty]) continue;
        var dis = r.isDisabled();
        if (!dis && !r.is3DLoaded()) continue;   // marcatori e cose senza modello
        var x = r.getPositionX(), y = r.getPositionY(), z = r.getPositionZ();
        var d = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py) + (z - pz) * (z - pz));
        if (d > raggio) continue;
        out.push({ r: r, loc: loc, b: b, d: d, x: x, y: y, z: z, nome: b.getName() || "" });
      } catch (e) { }
    }
    out.sort(function (a, c) { return a.d - c.d; });
    return out;
  }
  function vicini(raggio) {
    var l = riferimentiVicini(raggio || D.raggio).slice(0, 120), lista = [];
    l.forEach(function (o) {
      var id = o.loc >= 0xff000000 ? ctx.toRemote(o.loc) : o.loc;
      if (id) lista.push([id, o.b.getFormID(), Math.round(o.d), o.nome]);
    });
    manda({ op: "vicini", lista: lista });
  }
  function davanti() {   // l'oggetto piu' vicino alla direzione in cui guardi
    var pl = giocatore(); if (!pl) return false;
    var l = riferimentiVicini(4000);
    var az = pl.getAngleZ() * Math.PI / 180, ax = 0; try { ax = pl.getAngleX() * Math.PI / 180; } catch (e) { }   // AngleX del giocatore = quanto guarda in basso
    var dx = Math.sin(az) * Math.cos(ax), dy = Math.cos(az) * Math.cos(ax), dz = -Math.sin(ax);
    var px = pl.getPositionX(), py = pl.getPositionY(), pz = pl.getPositionZ() + 110;
    var best = null, bestV = 1e9;
    l.forEach(function (o) {
      if (o.d < 30) return;
      var vx = o.x - px, vy = o.y - py, vz = o.z - pz, len = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
      var c = (vx * dx + vy * dy + vz * dz) / len; if (c < 0.9) return;   // entro circa 25 gradi
      var v = (1 - c) * 4000 + len * 0.15;
      if (v < bestV) { bestV = v; best = o; }
    });
    if (!best) return false;
    return scegliRef(best.r);
  }
  function mirino() {
    var r = null; try { r = sp.Game.getCurrentCrosshairRef(); } catch (e) { }
    if (!r) return false;
    try { var b = r.getBaseObject(); if (b && TIPI_NO[b.getType()]) return false; } catch (e) { }
    return scegliRef(r);
  }
  function selRef() { return S.sel ? refDi(S.sel.id, S.sel.id >= 0xff000000) : null; }
  function prima(r) { if (!r) return null; var t = trasfArr(trasf(r)); var b = 0; try { b = r.getBaseObject().getFormID(); } catch (e) { } return { pos: t.pos, rot: t.rot, scala: t.scala, base: b }; }
  function davantiAMe(dist) {
    var pl = giocatore(); var f = avanti(pl);
    return [arr(pl.getPositionX() + f[0] * dist, 10), arr(pl.getPositionY() + f[1] * dist, 10), arr(pl.getPositionZ(), 10)];
  }

  // ------------------------------------------------------------------ spostare con il tastierino
  function iniziaManip(r, id) {
    if (!r) { stato("L'oggetto non è caricato vicino a te: avvicinati."); return; }
    var t = trasfArr(trasf(r));
    var nome = (S.sel && S.sel.id === id && S.sel.nome) || "";
    if (!nome) { try { nome = r.getBaseObject().getName() || ""; } catch (e) { } }
    S.manip = { id: id, nome: nome || ("oggetto " + id.toString(16)), inizio: t, cur: { pos: t.pos.slice(), rot: t.rot.slice(), scala: t.scala }, passo: 1, t: Date.now() };
    chiudi(true);
    hud();
  }
  var PASSI = [["fine", 0.1], ["normale", 1], ["veloce", 5]];
  function hud() {
    var m = S.manip;
    libreria();
    js("window.__rbCk&&window.__rbCk.hud(" + (m ? JSON.stringify({ nome: m.nome, passo: PASSI[m.passo][0], pos: m.cur.pos.map(Math.round), rot: m.cur.rot.map(Math.round), scala: arr(m.cur.scala, 100) }) : "null") + ")");
    try { sp.browser.setVisible(true); } catch (e) { }
  }
  function fineManip(salva) {
    var m = S.manip; if (!m) return;
    S.manip = null;
    var r = refDi(m.id, m.id >= 0xff000000);
    if (salva) {
      var c = trasfArr(m.cur);
      manda({ op: "trasforma", id: m.id, pos: c.pos, rot: c.rot, scala: c.scala, prima: { pos: m.inizio.pos, rot: m.inizio.rot, scala: m.inizio.scala, base: S.sel && S.sel.id === m.id ? S.sel.base : 0 } });
      nota("Creation Kit: salvataggio...");
    } else if (r) { metti(r, m.inizio); nota("Creation Kit: spostamento annullato."); }
    js("window.__rbCk&&window.__rbCk.hud(null)");
  }
  function manipola(dt) {
    var m = S.manip; if (!m) return;
    var pl = giocatore(); if (!pl) return;
    if (appenaPremuto(K.salva) || appenaPremuto(K.salva2)) { fineManip(true); return; }
    if (appenaPremuto(K.annulla)) { fineManip(false); return; }
    if (appenaPremuto(K.passo)) { m.passo = (m.passo + 1) % PASSI.length; hud(); }
    var mult = PASSI[m.passo][1], c = m.cur, cambiato = false;
    var f = avanti(pl), dx = 0, dy = 0, dz = 0, v = 160 * mult * dt;
    if (premuto(K.avanti)) { dx += f[0]; dy += f[1]; }
    if (premuto(K.indietro)) { dx -= f[0]; dy -= f[1]; }
    if (premuto(K.destra)) { dx += f[1]; dy -= f[0]; }
    if (premuto(K.sinistra)) { dx -= f[1]; dy += f[0]; }
    if (premuto(K.su)) dz += 1;
    if (premuto(K.giu)) dz -= 1;
    if (dx || dy || dz) { c.pos[0] += dx * v; c.pos[1] += dy * v; c.pos[2] += dz * v; cambiato = true; }
    var g = 45 * mult * dt;
    if (premuto(K.giraSx)) { c.rot[2] -= g; cambiato = true; }
    if (premuto(K.giraDx)) { c.rot[2] += g; cambiato = true; }
    if (premuto(K.inclinaAv)) { c.rot[0] += g; cambiato = true; }
    if (premuto(K.inclinaInd)) { c.rot[0] -= g; cambiato = true; }
    if (premuto(K.latoSx)) { c.rot[1] -= g; cambiato = true; }
    if (premuto(K.latoDx)) { c.rot[1] += g; cambiato = true; }
    var s = 0.4 * mult * dt;
    if (premuto(K.grande)) { c.scala = Math.min(D.scalaMax, c.scala * (1 + s)); cambiato = true; }
    if (premuto(K.piccolo)) { c.scala = Math.max(D.scalaMin, c.scala / (1 + s)); cambiato = true; }
    if (appenaPremuto(K.qui)) { var p = davantiAMe(D.distanza); c.pos = p; cambiato = true; }
    if (appenaPremuto(K.raddrizza)) { c.rot[0] = 0; c.rot[1] = 0; cambiato = true; }
    if (cambiato) {
      var r = refDi(m.id, m.id >= 0xff000000);
      if (r) metti(r, c);
      if (Date.now() - (m.hudT || 0) > 120) { m.hudT = Date.now(); hud(); }
    }
  }

  // ------------------------------------------------------------------ il menu
  function apri() {
    libreria();
    js("window.__rbCk.show()");
    try { sp.browser.setVisible(true); sp.browser.setFocused(true); } catch (e) { }
    S.aperto = true;
  }
  function chiudi(perManip) {
    js("window.__rbCk&&window.__rbCk.hide()");
    if (S.aperto) { try { sp.browser.setFocused(false); } catch (e) { } }
    S.aperto = false;
  }
  function esegui(m) {
    var op = m.op, r;
    if (op === "chiudi") { chiudi(); return; }
    if (op === "mirino") { if (!mirino()) stato("Il mirino non punta un oggetto selezionabile (edifici e rocce non hanno il mirino): usa 'Quello che ho davanti' o l'elenco degli oggetti vicini."); return; }
    if (op === "davanti") { if (!davanti()) stato("Davanti a te non trovo oggetti (entro 4000 unità, nella cella dove sei)."); return; }
    if (op === "vicini") { vicini(Number(m.raggio) || D.raggio); return; }
    if (op === "scegli") { scegliId(Number(m.id), Number(m.base) || 0); return; }
    if (op === "sposta") { if (!S.sel) return; iniziaManip(selRef(), S.sel.id); return; }
    if (op === "evidenzia") { r = selRef(); if (!r) { stato("L'oggetto non è caricato vicino a te."); return; } S.lampeggia = { r: r, n: 6, t: 0, eraOff: r.isDisabled() }; return; }
    if (op === "applica") {
      if (!S.sel) return; r = selRef();
      manda({ op: "trasforma", id: S.sel.id, pos: m.pos, rot: m.rot, scala: m.scala, prima: prima(r) || { base: S.sel.base } });
      if (r) metti(r, { pos: m.pos, rot: m.rot, scala: m.scala });
      return;
    }
    if (op === "quiDavanti") {
      if (!S.sel) return; r = selRef();
      var t = r ? trasfArr(trasf(r)) : null; if (!t) { stato("L'oggetto non è caricato vicino a te: usa 'Vai' dall'elenco delle modifiche."); return; }
      var p = davantiAMe(D.distanza);
      manda({ op: "trasforma", id: S.sel.id, pos: p, rot: t.rot, scala: t.scala, prima: prima(r) });
      metti(r, { pos: p, rot: t.rot, scala: t.scala });
      return;
    }
    if (op === "duplica") {
      if (!S.sel) return; r = selRef();
      if (!r) { stato("L'oggetto non è caricato vicino a te."); return; }
      var pl = giocatore(), f = avanti(pl), t2 = trasfArr(trasf(r)), b = 0; try { b = r.getBaseObject().getFormID(); } catch (e) { }
      manda({ op: "duplica", id: S.sel.id, base: b, pos: [arr(t2.pos[0] + f[1] * 150, 10), arr(t2.pos[1] - f[0] * 150, 10), t2.pos[2]], rot: t2.rot, scala: t2.scala });
      return;
    }
    if (op === "nascondi" || op === "mostra" || op === "elimina" || op === "ripristina") {
      if (!S.sel) return;
      manda({ op: op, id: S.sel.id, prima: prima(selRef()) || { base: S.sel.base } });
      return;
    }
    if (op === "piazza") {
      var pl2 = giocatore(); if (!pl2) return;
      manda({ op: "piazza", base: Number(m.base), pos: davantiAMe(D.distanza), rot: [0, 0, arr(((pl2.getAngleZ() + 180) % 360 + 360) % 360, 100)], scala: 1 });
      return;
    }
    manda(m);   // apri, cerca, modifiche, annulla, vai, catalogo_rifai: le fa il server
  }
  function daServer(u) {
    if (!u) return;
    if (u.tipo === "vista" && !u.admin) { chiudi(); S.attesa = 0; return; }
    if (u.tipo === "vista" && S.attesa) { S.attesa = 0; apri(); }
    if (u.tipo === "risultati") (u.lista || []).forEach(function (x) { var nm = ""; try { var f = sp.Game.getFormEx(x[0]); nm = f ? (f.getName() || "") : ""; } catch (e) { } x.push(nm); });
    if (u.tipo === "recenti" || u.recenti) (u.recenti || []).forEach(function (x) { if (x.length < 5) { var nm = ""; try { var f = sp.Game.getFormEx(x[0]); nm = f ? (f.getName() || "") : ""; } catch (e) { } x.push(nm); } });
    if (u.tipo === "selezione" || u.tipo === "piazzato") {
      var o = u.ogg;
      if (o) {
        S.sel = { id: o.id, base: o.base, nome: (S.sel && S.sel.id === o.id && S.sel.nome) || "" };
        if (!S.sel.nome) { try { var fb = sp.Game.getFormEx(o.base); S.sel.nome = fb ? (fb.getName() || "") : ""; } catch (e) { } }
        u.ogg.nome = S.sel.nome;
        var r = selRef(); if (r) u.locale = infoLocale(r);
      }
    }
    if (u.tipo === "piazzato" && u.ogg) {
      if (u.sposta) { S.attendo = { id: u.ogg.id, t: Date.now() }; }
    }
    if (u.tipo === "eliminato" && S.sel && S.sel.id === u.id) S.sel = null;
    if (u.msg && !S.aperto) nota("Creation Kit: " + u.msg);
    ui(u);
  }

  // ------------------------------------------------------------------ eventi del gioco
  sp.on("browserMessage", function (e) {
    if (!vivo()) return;
    var a = (e && e.arguments) || [];
    if (a[0] !== "rbCk") return;
    try { S.coda.push(JSON.parse(a[1])); } catch (x) { }
  });
  var errori = 0;
  sp.on("update", function () {
    if (!vivo()) return;
    try { aggiorna(); } catch (e) { if (errori++ < 5) dbg("errore: " + (e && e.stack || e)); }
  });
  function aggiorna() {
    var now = Date.now(), dt = Math.min(0.1, (now - S.ultimoT) / 1000); S.ultimoT = now;
    if (S.ciao < 1 && now - S.avvio > 6000) { S.ciao++; manda({ op: "ciao" }); dbg("pronto (tasto " + D.tasto + ")"); }
    // pacchetti del server
    var q = ctx.coda;
    while (q && q.length) {
      var pk = q.shift();
      try { if (pk.t === "rbCkMondo") ricevi(pk.d); else if (pk.t === "rbCkUi") daServer(pk.d.ui); } catch (x) { if (errori++ < 5) dbg("pacchetto: " + x); }
    }
    // tasto del menu
    if (appenaPremuto(D.tasto)) {
      if (S.manip) { fineManip(true); }
      if (S.aperto) chiudi();
      else if (!occupato() && now - S.attesa > 1500) {
        S.attesa = now; S.avvisato = false;
        manda({ op: "apri" });
        dbg("tasto premuto: chiedo il menu al server");
        nota("Creation Kit: apro il menu...");
        try { mirino(); } catch (e) { dbg("mirino: " + (e && e.stack || e)); }
      }
    }
    // il server non ha risposto: lo dico invece di non fare niente
    if (S.attesa && !S.avvisato && now - S.attesa > 5000) {
      S.avvisato = true; S.attesa = 0;
      nota("Creation Kit: il server non risponde. Il Creation Kit non è caricato nel mondo (manca creation-kit.js o ha dato errore: vedi creation-kit-log.txt).");
      dbg("F8 premuto ma nessuna risposta dal server in 5 secondi");
    }
    if (S.aperto) { var foc = true; try { foc = sp.browser.isFocused(); } catch (e) { } if (!foc) chiudi(); }
    while (S.coda.length) { try { esegui(S.coda.shift()); } catch (e) { stato("Errore: " + e); } }
    // oggetto appena aggiunto: appena compare nel gioco parte lo spostamento col tastierino
    if (S.attendo) {
      var ra = refDi(S.attendo.id, true), carico = false; try { carico = ra && ra.is3DLoaded(); } catch (e) { }
      if (carico) { var ida = S.attendo.id; S.attendo = null; scegliRef(ra); iniziaManip(ra, ida); }
      else if (now - S.attendo.t > 10000) { S.attendo = null; nota("Creation Kit: l'oggetto è stato aggiunto ma non lo vedo ancora. Selezionalo dall'elenco."); }
    }
    if (S.manip) manipola(dt);
    if (S.lampeggia && now - S.lampeggia.t > 250) {
      var L = S.lampeggia; L.t = now;
      try { if (L.n % 2 === 0) L.r.disable(false); else L.r.enable(false); } catch (e) { }
      if (--L.n <= 0) { try { if (L.eraOff) L.r.disable(false); else L.r.enable(false); } catch (e) { } S.lampeggia = null; }
    }
    if (now - (S.giroT || 0) >= 100) { S.giroT = now; giro(); }
  }
}

// ------------------------------------------------------------------ il menu disegnato nel browser del gioco
function browserLib(INFO) {
  var W = window, doc = document, d = null, h = null, tab = "modifica";
  var V = { vista: null, sel: null, ogg: null, vicini: [], ris: null, mod: null, filtro: "", raggio: INFO.raggio, cat: "", gr: "", q: "", passoP: 10, passoR: 15, msg: "", annullabili: 0, recenti: [] };
  function send(o) { try { W.skyrimPlatform.sendMessage("rbCk", JSON.stringify(o)); } catch (e) { } }
  function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function hx(n) { return (Number(n) >>> 0).toString(16); }
  var TIPI = { STAT: "statico", MSTT: "statico mobile", FURN: "arredo", CONT: "contenitore", LIGH: "luce", ACTI: "attivatore", DOOR: "porta", FLOR: "pianta", TREE: "albero", MISC: "oggetto", WEAP: "arma", ARMO: "armatura", BOOK: "libro", ALCH: "pozione", INGR: "ingrediente" };
  function tipo(t) { return TIPI[t] || t || ""; }
  function css() {
    if (doc.getElementById("rbCkCss")) return;
    var s = doc.createElement("style"); s.id = "rbCkCss";
    s.textContent =
      "#rbCk{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:860px;height:82vh;display:flex;flex-direction:column;z-index:100001;font:15px Georgia,serif;color:#e9f1f2;background:rgba(10,18,22,0.95);border:3px solid #5fa8b0;border-radius:10px;box-shadow:0 0 30px #000}" +
      "#rbCk h1{margin:0;padding:10px 16px;font-size:22px;border-bottom:1px solid #2c4a50;display:flex;justify-content:space-between;align-items:center;gap:8px}" +
      "#rbCk .tabs{display:flex;gap:4px;padding:8px 12px 0}#rbCk .tabs button{flex:1;font-size:15px;padding:8px}" +
      "#rbCk .corpo{overflow-y:auto;padding:12px 16px;flex:1}#rbCk .stato{padding:8px 16px;border-top:1px solid #2c4a50;min-height:20px;color:#9fe0e6}" +
      "#rbCk button{font:14px Georgia,serif;color:#e9f1f2;background:#173238;border:1px solid #5fa8b0;border-radius:5px;padding:5px 10px;cursor:pointer}#rbCk button:hover{background:#21505a}#rbCk button.on{background:#2f7480}#rbCk button.rosso{border-color:#c0614f;background:#3d1d17}#rbCk button.rosso:hover{background:#5a2a20}#rbCk button:disabled{opacity:.4;cursor:default}" +
      "#rbCk input,#rbCk select{font:14px Georgia,serif;color:#e9f1f2;background:#061014;border:1px solid #3e7077;border-radius:4px;padding:5px}" +
      "#rbCk .pic{color:#93adb0;font-size:12px}#rbCk .riga{display:flex;gap:8px;align-items:center;margin:8px 0;flex-wrap:wrap}" +
      "#rbCk .box{border:1px solid #2c4a50;border-radius:6px;padding:10px 12px;margin-bottom:12px;background:rgba(255,255,255,0.02)}#rbCk .box h2{margin:0 0 6px;font-size:16px;color:#9fe0e6}" +
      "#rbCk .lista{max-height:300px;overflow-y:auto;border:1px solid #2c4a50;margin-top:6px}" +
      "#rbCk .ogg{display:flex;justify-content:space-between;gap:8px;padding:5px 8px;cursor:pointer;border-bottom:1px solid #12262b}#rbCk .ogg:hover{background:#173238}" +
      "#rbCk .grid{display:grid;grid-template-columns:90px repeat(3,1fr);gap:6px 8px;align-items:center}#rbCk .grid input{width:100%;box-sizing:border-box}" +
      "#rbCk .campo{display:flex;gap:2px}#rbCk .campo button{padding:3px 7px}#rbCk .campo input{flex:1;min-width:0}" +
      "#rbCk .tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:8px;background:#21505a;margin-left:6px}#rbCk .tag.n{background:#2d5a2a}#rbCk .tag.h{background:#5a2a20}" +
      "#rbCk table{width:100%;border-collapse:collapse}#rbCk td{padding:5px 4px;border-bottom:1px solid #12262b}" +
      "#rbCkHud{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:100002;font:14px Georgia,serif;color:#e9f1f2;background:rgba(10,18,22,0.85);border:2px solid #5fa8b0;border-radius:8px;padding:8px 14px;max-width:760px;text-align:center;pointer-events:none}" +
      "#rbCkHud b{color:#9fe0e6}#rbCkHud .k{display:inline-block;margin:2px 6px;color:#cfe3e5;font-size:12px}";
    doc.head.appendChild(s);
  }
  function testa() {
    return "<h1><span>Creation Kit</span><span style='flex:1'></span><button data-op='annulla' " + (V.annullabili ? "" : "disabled") + ">↶ Annulla ultima modifica" + (V.annullabili ? " (" + V.annullabili + ")" : "") + "</button><span class='pic'>" + esc(INFO.tasto) + " o Esc per chiudere</span><button data-op='chiudi'>✕</button></h1>";
  }
  function nomeSel() {
    var o = V.ogg || {}, s = V.sel || {};
    return s.nome || o.nome || o.ed || ("oggetto " + hx(s.id || o.id));
  }
  function campo(id, v, passo) {
    return "<div class='campo'><button data-meno='" + id + "' data-passo='" + passo + "'>−</button><input id='" + id + "' value='" + esc(v) + "'><button data-piu='" + id + "' data-passo='" + passo + "'>+</button></div>";
  }
  function pannelloSel() {
    var s = V.sel, o = V.ogg;
    var h = "<div class='box'><h2>Oggetto selezionato</h2>";
    if (!s && !o) {
      h += "<div class='pic'>Nessun oggetto selezionato. Guarda un oggetto e premi " + esc(INFO.tasto) + ", oppure usa i pulsanti qui sotto o l'elenco degli oggetti vicini.</div>";
      return h + "<div class='riga'><button data-op='mirino'>Quello che guardo (mirino)</button><button data-op='davanti'>Quello che ho davanti</button></div></div>";
    }
    var id = (s && s.id) || (o && o.id), nuovo = (Number(id) >>> 0) >= 0xff000000;
    h += "<div style='font-size:18px'><b>" + esc(nomeSel()) + "</b>" + (nuovo ? "<span class='tag n'>aggiunto da voi</span>" : "<span class='tag'>originale della mappa</span>") +
      (o && o.nascosto ? "<span class='tag h'>nascosto</span>" : o && o.modificato && !nuovo ? "<span class='tag'>modificato</span>" : "") + "</div>";
    h += "<div class='pic'>" + esc(o && o.ed || "") + (o && o.tipo ? " · " + esc(tipo(o.tipo)) : "") + " · rif. " + hx(id) + " · base " + hx((o && o.base) || (s && s.base) || 0) + (s && s.dist !== undefined ? " · a " + s.dist + " unità da te" : "") + "</div>";
    if (s && s.pos) {
      h += "<div class='riga'><span class='pic'>Passo:</span><select id='rbCkPP'>" + [1, 5, 10, 50, 100, 500].map(function (p) { return "<option" + (V.passoP === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select><span class='pic'>unità ·</span>" +
        "<select id='rbCkPR'>" + [1, 5, 15, 45, 90].map(function (p) { return "<option" + (V.passoR === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select><span class='pic'>gradi</span></div>";
      h += "<div class='grid'><span></span><span class='pic'>X (est)</span><span class='pic'>Y (nord)</span><span class='pic'>Z (alto)</span>" +
        "<span>Posizione</span>" + campo("rbCkPx", s.pos[0], "P") + campo("rbCkPy", s.pos[1], "P") + campo("rbCkPz", s.pos[2], "P") +
        "<span>Rotazione</span>" + campo("rbCkRx", s.rot[0], "R") + campo("rbCkRy", s.rot[1], "R") + campo("rbCkRz", s.rot[2], "R") +
        "<span>Scala</span>" + campo("rbCkS", s.scala, "S") + "<span class='pic' style='grid-column:span 2'>1 = normale, 2 = doppio, 0.5 = metà</span></div>";
      h += "<div class='riga'><button data-op='applica' class='on'>✔ Applica e salva per tutti</button><button data-op='sposta'>✥ Sposta con il tastierino</button><button data-op='quiDavanti'>Mettilo davanti a me</button></div>";
    } else {
      h += "<div class='pic' style='margin:8px 0'>L'oggetto non è caricato vicino a te: puoi andarci con 'Vai' nella scheda Modifiche fatte.</div>";
    }
    h += "<div class='riga'><button data-op='duplica'>Duplica</button><button data-op='evidenzia'>Fallo lampeggiare</button>" +
      (o && o.nascosto ? "<button data-op='mostra'>Mostra di nuovo</button>" : "<button data-op='nascondi'>Nascondi</button>") +
      (nuovo ? "<button data-op='elimina' class='rosso'>Elimina</button>" : "") +
      (!nuovo && o && o.modificato ? "<button data-op='ripristina'>Ripristina com'era nel gioco</button>" : "") +
      "<span style='flex:1'></span><button data-op='mirino'>Mirino</button><button data-op='davanti'>Davanti a me</button></div>";
    return h + "</div>";
  }
  function pannelloVicini() {
    var h = "<div class='box'><h2>Oggetti vicini <span class='pic'>(nella cella dove sei)</span></h2><div class='riga'>Raggio: <select id='rbCkRaggio'>" +
      [500, 1500, 3000, 6000].map(function (r) { return "<option value='" + r + "'" + (V.raggio === r ? " selected" : "") + ">" + r + "</option>"; }).join("") +
      "</select><button data-op='vicini'>Cerca oggetti vicini</button><input id='rbCkFiltro' placeholder='Filtra per nome…' value='" + esc(V.filtro) + "' style='flex:1'></div><div class='lista' id='rbCkVicini'></div></div>";
    return h;
  }
  function listaVicini() {
    var el = doc.getElementById("rbCkVicini"); if (!el) return;
    var q = V.filtro.toLowerCase(), out = "";
    V.vicini.forEach(function (x) {
      var nome = x[3] || x[4] || ("base " + hx(x[1]));
      if (q && (nome + " " + x[4]).toLowerCase().indexOf(q) < 0) return;
      out += "<div class='ogg' data-scegli='" + x[0] + "' data-base='" + x[1] + "'><span>" + esc(nome) + (x[6] ? "<span class='tag" + (x[6] === "nuovo" ? " n" : x[6] === "nascosto" ? " h" : "") + "'>" + esc(x[6]) + "</span>" : "") + "</span><span class='pic'>" + esc(x[4] || "") + " · " + esc(tipo(x[5])) + " · " + x[2] + " u</span></div>";
    });
    el.innerHTML = out || "<div class='ogg pic'>Premi 'Cerca oggetti vicini'.</div>";
  }
  function modifica() { return pannelloSel() + pannelloVicini(); }
  function aggiungi() {
    var v = V.vista || { cat: [] }, h = "";
    if (V.recenti && V.recenti.length) {
      h += "<div class='box'><h2>Usati di recente</h2><div class='riga'>";
      V.recenti.forEach(function (x) { h += "<button data-piazza='" + x[0] + "'>" + esc(x[4] || x[2] || hx(x[0])) + "</button>"; });
      h += "</div></div>";
    }
    h += "<div class='box'><h2>Catalogo <span class='pic'>(" + (v.totCatalogo || 0) + " oggetti da Skyrim e DLC)</span></h2><div class='riga'><select id='rbCkCat'><option value=''>Tutte le categorie</option>";
    (v.cat || []).forEach(function (c) { h += "<option value='" + esc(c.id) + "'" + (V.cat === c.id ? " selected" : "") + ">" + esc(c.nome) + " (" + c.n + ")</option>"; });
    h += "</select><select id='rbCkGr'><option value=''>Tutti i gruppi</option>";
    var cc = (v.cat || []).filter(function (c) { return c.id === V.cat; })[0];
    if (cc) cc.gruppi.forEach(function (g) { h += "<option value='" + esc(g[0]) + "'" + (V.gr === g[0] ? " selected" : "") + ">" + esc(g[0]) + " (" + g[1] + ")</option>"; });
    h += "</select></div><div class='riga'><input id='rbCkQ' placeholder='Cerca (es. table, chair, windhelm house, bed, barrel…)' value='" + esc(V.q) + "' style='flex:1'><button data-op='cerca'>Cerca</button></div>";
    h += "<div class='pic'>Clicca un oggetto: compare davanti a te, lo sistemi col tastierino e premi Invio per salvarlo per tutti.</div><div class='lista' id='rbCkRis' style='max-height:44vh'></div></div>";
    return h;
  }
  function listaRis() {
    var el = doc.getElementById("rbCkRis"); if (!el) return;
    var r = V.ris;
    if (!r) { el.innerHTML = "<div class='ogg pic'>Scegli una categoria o scrivi cosa cerchi.</div>"; return; }
    var out = "";
    r.lista.forEach(function (x) {
      var nome = x[4] || x[2] || hx(x[0]);
      out += "<div class='ogg' data-piazza='" + x[0] + "'><span>" + esc(nome) + (x[4] && x[2] ? " <span class='pic'>" + esc(x[2]) + "</span>" : "") + "</span><span class='pic'>" + esc(tipo(x[1])) + " · " + esc(String(x[3] || "").split("\\").slice(-2).join("/")) + " · " + hx(x[0]) + "</span></div>";
    });
    if (r.da + r.lista.length < r.tot) out += "<div class='ogg' data-op='altri'><b>Altri risultati… (" + (r.tot - r.da - r.lista.length) + ")</b></div>";
    el.innerHTML = (r.tot ? "<div class='ogg pic'>" + r.tot + " oggetti" + (r.da ? " (da " + (r.da + 1) + ")" : "") + "</div>" : "") + (out || "<div class='ogg pic'>Nessun oggetto trovato.</div>");
  }
  function modifiche() {
    var m = V.mod, h = "<div class='box'><h2>Modifiche fatte</h2><div class='riga'><button data-op='modVicine'" + (m && !m.tutte ? " class='on'" : "") + ">Vicino a me</button><button data-op='modTutte'" + (m && m.tutte ? " class='on'" : "") + ">Tutte</button><span class='pic'>" + (m ? m.tot + " modifiche nel mondo" : "") + "</span></div>";
    if (!m) return h + "<div class='pic'>Caricamento…</div></div>";
    h += "<table>";
    m.lista.forEach(function (x) {
      var nuovo = (Number(x.id) >>> 0) >= 0xff000000;
      h += "<tr><td>" + esc(x.ed || hx(x.id)) + (nuovo ? "<span class='tag n'>aggiunto</span>" : x.nascosto ? "<span class='tag h'>nascosto</span>" : "<span class='tag'>spostato</span>") +
        "<div class='pic'>" + esc(tipo(x.tipo)) + " · " + (x.d >= 0 ? x.d + " u da te" : "altrove") + (x.autore ? " · " + esc(x.autore) : "") + "</div></td><td style='text-align:right;white-space:nowrap'>" +
        "<button data-scegli='" + x.id + "'>Seleziona</button> <button data-vai='" + x.id + "'>Vai</button></td></tr>";
    });
    return h + "</table>" + (m.lista.length ? "" : "<div class='pic'>Nessuna modifica qui.</div>") + "</div>";
  }
  function aiuto() {
    return "<div class='box'><h2>Come si usa</h2><ol style='margin:4px 0 0 18px;padding:0;line-height:1.5'>" +
      "<li><b>Modificare un oggetto della mappa:</b> guardalo e premi " + esc(INFO.tasto) + " (o 'Davanti a me', o scegli dall'elenco degli oggetti vicini). Poi cambia posizione, rotazione e scala e premi <i>Applica</i>, oppure <i>Sposta con il tastierino</i>.</li>" +
      "<li><b>Aggiungere:</b> scheda Aggiungi, scegli un oggetto. Compare davanti a te: sistemalo col tastierino e premi Invio.</li>" +
      "<li><b>Togliere:</b> <i>Nascondi</i> (gli originali della mappa) o <i>Elimina</i> (quelli aggiunti da voi). <i>Ripristina</i> rimette un originale com'era nel gioco.</li>" +
      "<li>Tutto vale per tutti i giocatori e resta dopo il riavvio. <i>Annulla</i> toglie le tue ultime modifiche, una alla volta.</li></ol></div>" +
      "<div class='box'><h2>Tastierino (mentre sposti un oggetto)</h2><table>" +
      [["8 / 2", "avanti / indietro (rispetto a dove guardi)"], ["4 / 6", "sinistra / destra"], ["+ / −", "su / giù"], ["7 / 9", "gira"], ["1 / 3", "inclina avanti / indietro"], ["/ e *", "inclina di lato"],
        ["Pag Su / Pag Giù", "più grande / più piccolo"], ["5", "mettilo davanti a me"], [". (Canc del tastierino)", "raddrizza (toglie le inclinazioni)"], ["0", "passo: fine / normale / veloce"], ["Invio", "salva per tutti"], ["Backspace", "annulla lo spostamento"], [INFO.tasto, "salva e apre il menu"]]
        .map(function (r) { return "<tr><td><b>" + esc(r[0]) + "</b></td><td>" + esc(r[1]) + "</td></tr>"; }).join("") + "</table></div>" +
      "<div class='box'><h2>Da sapere</h2><div class='pic' style='font-size:13px;line-height:1.5'>Gli oggetti originali della mappa non si cancellano dal file del gioco: si nascondono. Alcuni oggetti grandi (montagne, terreno, acqua) non sono oggetti e non si possono selezionare. Il catalogo viene letto dai file di Skyrim del server: <button data-op='catalogo_rifai'>Rileggi il catalogo</button></div></div>";
  }
  function disegna() {
    if (!d) return;
    var tabs = [["modifica", "Seleziona e modifica"], ["aggiungi", "Aggiungi"], ["modifiche", "Modifiche fatte"], ["aiuto", "Aiuto"]];
    var x = testa() + "<div class='tabs'>";
    tabs.forEach(function (t) { x += "<button data-tab='" + t[0] + "' class='" + (tab === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; });
    x += "</div><div class='corpo'>" + (tab === "modifica" ? modifica() : tab === "aggiungi" ? aggiungi() : tab === "modifiche" ? modifiche() : aiuto()) + "</div><div class='stato' id='rbCkStato'>" + esc(V.msg) + "</div>";
    var foc = doc.activeElement && doc.activeElement.id, posC = foc && doc.activeElement.selectionStart;
    d.innerHTML = x;
    if (tab === "modifica") listaVicini();
    if (tab === "aggiungi") listaRis();
    if (foc) { var f = doc.getElementById(foc); if (f && f.tagName === "INPUT") { f.focus(); try { f.selectionStart = f.selectionEnd = posC; } catch (e) { } } }
  }
  function stato(t) { V.msg = t || ""; var s = doc.getElementById("rbCkStato"); if (s) s.textContent = V.msg; }
  function val(id) { var e = doc.getElementById(id); return e ? e.value : ""; }
  function num(id) { var n = parseFloat(String(val(id)).replace(",", ".")); return isFinite(n) ? n : 0; }
  function cerca(da) { send({ op: "cerca", cat: V.cat, gr: V.gr, q: V.q, da: da || 0 }); stato("Cerco…"); }
  function clic(ev) {
    var t = ev.target;
    while (t && t !== d && !(t.dataset && (t.dataset.op || t.dataset.tab || t.dataset.piazza || t.dataset.scegli || t.dataset.vai || t.dataset.piu || t.dataset.meno))) t = t.parentNode;
    if (!t || t === d || t.disabled) return;
    var ds = t.dataset;
    if (ds.tab) { tab = ds.tab; if (tab === "modifiche") send({ op: "modifiche", tutte: !!(V.mod && V.mod.tutte) }); if (tab === "aggiungi" && !V.ris) cerca(0); disegna(); return; }
    if (ds.piazza) { send({ op: "piazza", base: Number(ds.piazza) }); stato("Aggiungo l'oggetto…"); return; }
    if (ds.scegli) { send({ op: "scegli", id: Number(ds.scegli), base: Number(ds.base) || 0 }); tab = "modifica"; stato("Seleziono…"); return; }
    if (ds.vai) { send({ op: "vai", id: Number(ds.vai) }); stato("Ti porto lì…"); return; }
    if (ds.piu || ds.meno) {
      var campo = ds.piu || ds.meno, segno = ds.piu ? 1 : -1, p = ds.passo === "P" ? V.passoP : ds.passo === "R" ? V.passoR : 0.1;
      var e = doc.getElementById(campo); if (!e) return;
      var v = (parseFloat(String(e.value).replace(",", ".")) || 0) + segno * p;
      if (ds.passo === "R") v = ((v % 360) + 360) % 360;
      if (ds.passo === "S") v = Math.max(INFO.scalaMin, Math.min(INFO.scalaMax, Math.round(v * 100) / 100));
      e.value = Math.round(v * 100) / 100;
      applica(); return;
    }
    var op = ds.op;
    if (op === "applica") { applica(); return; }
    if (op === "altri") { cerca(V.ris.da + V.ris.lista.length); return; }
    if (op === "cerca") { V.q = val("rbCkQ"); cerca(0); return; }
    if (op === "vicini") { V.raggio = Number(val("rbCkRaggio")) || INFO.raggio; send({ op: "vicini", raggio: V.raggio }); stato("Cerco gli oggetti vicini…"); return; }
    if (op === "modVicine" || op === "modTutte") { send({ op: "modifiche", tutte: op === "modTutte" }); return; }
    if (op === "elimina" || op === "ripristina") { if (ds.conferma !== "1") { ds.conferma = "1"; t.textContent = "Sicuro? Clicca ancora"; return; } }
    send({ op: op });
    if (op !== "chiudi") stato("…");
  }
  function applica() {
    if (!V.sel || !V.sel.pos) return;
    var pos = [num("rbCkPx"), num("rbCkPy"), num("rbCkPz")], rot = [num("rbCkRx"), num("rbCkRy"), num("rbCkRz")], s = num("rbCkS") || 1;
    V.sel.pos = pos; V.sel.rot = rot; V.sel.scala = s;
    send({ op: "applica", pos: pos, rot: rot, scala: s });
    stato("Salvo…");
  }
  function input(ev) {
    var t = ev.target;
    if (t.id === "rbCkFiltro" && ev.type === "input") { V.filtro = t.value; listaVicini(); }
    if (t.id === "rbCkQ") V.q = t.value;
    if (ev.type === "change") {
      if (t.id === "rbCkCat") { V.cat = t.value; V.gr = ""; cerca(0); disegna(); }
      if (t.id === "rbCkGr") { V.gr = t.value; cerca(0); }
      if (t.id === "rbCkPP") V.passoP = Number(t.value);
      if (t.id === "rbCkPR") V.passoR = Number(t.value);
      if (t.id === "rbCkRaggio") V.raggio = Number(t.value);
    }
  }
  function tasto(ev) {
    if (!d || d.style.display === "none") return;
    if (ev.keyCode === INFO.js) { send({ op: "chiudi" }); return; }
    if (ev.keyCode === 13 && ev.target && ev.target.id === "rbCkQ") { V.q = ev.target.value; cerca(0); return; }
    if (ev.keyCode === 13 && ev.target && /^rbCk[PRS]/.test(ev.target.id || "")) { applica(); return; }
  }
  W.__rbCk = {
    show: function () {
      css();
      if (!d) { d = doc.createElement("div"); d.id = "rbCk"; d.addEventListener("click", clic); d.addEventListener("input", input); d.addEventListener("change", input); doc.addEventListener("keydown", tasto); doc.body.appendChild(d); }
      d.style.display = "flex";
      disegna();
    },
    hide: function () { if (d) d.style.display = "none"; },
    dati: function (u) {
      if (!u) return;
      if (u.annullabili !== undefined) V.annullabili = u.annullabili;
      if (u.recenti) V.recenti = u.recenti;
      if (u.tipo === "vista") { V.vista = u; }
      if (u.tipo === "risultati") { V.ris = u; if (tab === "aggiungi") { listaRis(); stato(""); } return; }
      if (u.tipo === "vicini") { V.vicini = u.lista || []; stato(V.vicini.length + " oggetti vicini."); if (tab === "modifica") listaVicini(); return; }
      if (u.tipo === "locale") { V.sel = u.sel; if (!V.ogg || V.ogg.id !== u.sel.id) V.ogg = null; tab = "modifica"; }
      if (u.tipo === "selezione" || u.tipo === "piazzato") {
        if (u.ogg) { V.ogg = u.ogg; if (u.locale) { V.sel = { id: u.ogg.id, base: u.ogg.base, nome: u.ogg.nome || u.locale.nome, dist: u.locale.dist, pos: u.locale.pos, rot: u.locale.rot, scala: u.locale.scala }; } else if (!V.sel || V.sel.id !== u.ogg.id) V.sel = { id: u.ogg.id, base: u.ogg.base, nome: u.ogg.nome }; }
        if (u.tipo === "piazzato") tab = "modifica";
      }
      if (u.tipo === "eliminato") { if (V.sel && V.sel.id === u.id) { V.sel = null; V.ogg = null; } }
      if (u.tipo === "modifiche") { V.mod = u; }
      if (u.msg !== undefined && u.msg !== "") V.msg = u.msg; else if (u.tipo !== "locale" && u.tipo !== "msg") V.msg = V.msg === "…" || /…$/.test(V.msg) ? "" : V.msg;
      if (d && d.style.display !== "none") disegna();
    },
    hud: function (m) {
      css();
      if (!h) { h = doc.createElement("div"); h.id = "rbCkHud"; doc.body.appendChild(h); }
      if (!m) { h.style.display = "none"; return; }
      h.style.display = "block";
      h.innerHTML = "Stai spostando <b>" + esc(m.nome) + "</b> · passo <b>" + esc(m.passo) + "</b><div class='pic' style='font-size:12px;color:#93adb0'>pos " + m.pos.join(", ") + " · rot " + m.rot.join(", ") + " · scala " + m.scala + "</div>" +
        "<span class='k'>Tastierino:</span><span class='k'>8 2 4 6 muovi</span><span class='k'>+ − su/giù</span><span class='k'>7 9 gira</span><span class='k'>1 3 / * inclina</span><span class='k'>PagSu PagGiù scala</span><span class='k'>5 davanti a me</span><span class='k'>0 passo</span><span class='k'><b>Invio</b> salva</span><span class='k'>Backspace annulla</span>";
    },
  };
}

// Codice DirectX del tasto -> keyCode del browser
function keyCodeBrowser(dx) {
  if (dx >= 59 && dx <= 68) return 112 + (dx - 59);
  if (dx === 87) return 122; if (dx === 88) return 123;
  if (dx === 210) return 45;
  return 0;
}

// Tasti (codici DirectX) mentre si sposta un oggetto
const TASTI = {
  avanti: 72, indietro: 80, sinistra: 75, destra: 77,   // tastierino 8 2 4 6
  su: 78, giu: 74,                                         // tastierino + -
  giraSx: 71, giraDx: 73,                                  // tastierino 7 9
  inclinaAv: 79, inclinaInd: 81,                           // tastierino 1 3
  latoSx: 181, latoDx: 55,                                 // tastierino / *
  grande: 201, piccolo: 209,                               // Pag Su, Pag Giu
  qui: 76,                                                 // tastierino 5
  raddrizza: 83,                                           // tastierino . (Canc)
  passo: 82,                                               // tastierino 0
  salva: 28, salva2: 156,                                  // Invio, Invio del tastierino
  annulla: 14,                                             // Backspace
};

// ------------------------------------------------------------------ costruzione di creation-kit-client.js
function creaClient(cfg) {
  const tasto = Number(cfg.tasto) || 66;
  const D = {
    tasto: tasto,
    tasti: Object.assign({}, TASTI, cfg.tasti || {}),
    distanza: Number(cfg.distanza_piazza) || 250,
    raggio: Number(cfg.raggio_vicini) || 1500,
    scalaMin: Number(cfg.scala_min) || 0.1,
    scalaMax: Number(cfg.scala_max) || 10,
    info: { tasto: String(cfg.tasto_nome || "F8"), js: keyCodeBrowser(tasto), raggio: Number(cfg.raggio_vicini) || 1500, scalaMin: Number(cfg.scala_min) || 0.1, scalaMax: Number(cfg.scala_max) || 10 },
    lib: browserLib.toString(),
  };
  return [
    "// [RB-CREATION-KIT] Creation Kit di Alessio (team/alessio/creation-kit). Generato da creation-kit-client-src.js: non modificarlo a mano.",
    "(function () {",
    "    var sp = skyrimPlatform__WEBPACK_IMPORTED_MODULE_0__;",
    "    var emitter = function () { return _services_spApiInteractor__WEBPACK_IMPORTED_MODULE_13__.SpApiInteractor.getControllerInstance().emitter; };",
    "    var misc = function () { return _worldViewMisc__WEBPACK_IMPORTED_MODULE_12__; };",
    "    var reg = false, coda = [];   // pacchetti del server per il Creation Kit (non in sp.storage: li' un push puo' perdersi)",
    "    var invia = function (o) { emitter().emit(\"sendMessage\", { message: { t: 1, contentJsonDump: JSON.stringify(o) }, reliability: \"reliable\" }); };",
    "    var dbgSend = function (t) { try { invia({ customPacketType: \"rbDbg\", text: \"[CREATION KIT] \" + t }); } catch (e) { } };",
    "    var ctx = {",
    "        sp: sp, dbg: dbgSend, coda: coda,",
    "        sendEvent: function (req) { try { invia({ customPacketType: \"rbCk\", req: req }); } catch (e) { } },",
    "        toLocal: function (id) { try { return misc().remoteIdToLocalId(id) || 0; } catch (e) { return 0; } },",
    "        toRemote: function (id) { try { return misc().localIdToRemoteId(id) || 0; } catch (e) { return 0; } }",
    "    };",
    "    try {",
    "        sp.on(\"update\", function () {",
    "            if (reg) return;",
    "            try { emitter().on(\"customPacketMessage\", function (e) { try { var c = JSON.parse(e.message.contentJsonDump); if (c.customPacketType === \"rbCkMondo\" || c.customPacketType === \"rbCkUi\") coda.push({ t: c.customPacketType, d: c }); } catch (x) { } }); reg = true; } catch (x) { }",
    "        });",
    "        (" + clientMain.toString() + ")(ctx, " + JSON.stringify(D) + ");",
    "    } catch (e) { dbgSend(\"errore all'avvio: \" + (e && e.stack || e)); }",
    "})();",
    "",
  ].join("\n");
}

module.exports = { creaClient: creaClient, clientMain: clientMain, browserLib: browserLib, TASTI: TASTI };

if (require.main === module) {
  const fs = require("fs"), path = require("path");
  const dir = __dirname;
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, "creation-kit.json"), "utf8"));
  const out = creaClient(cfg);
  fs.writeFileSync(path.join(dir, "creation-kit-client.js"), out);
  console.log("creation-kit-client.js scritto (" + out.length + " byte)");
}
