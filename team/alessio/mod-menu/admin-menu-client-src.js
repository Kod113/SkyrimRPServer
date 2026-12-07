// Atronach RP - mod-menu admin, parte che gira nel gioco (autore: alessio)
//
// Questo file contiene il codice del menu (tasto, finestra, noclip, velocita') e lo "impacchetta" in
// admin-menu-client.js, che il launcher Atronach RP inserisce nella sua copia di skymp5-client.js
// (subito prima di "var FormView = /** @class */", accanto ai blocchi [RB-...] della gamemode di Davide).
// Il file di Davide nel repo non cambia.
//
// Dopo una modifica a questo file, ad admin-menu.json (tasto) o ad admin-menu-oggetti.json:
//     node admin-menu-client-src.js
// rigenera admin-menu-client.js.

"use strict";

function clientMain(ctx, D) {
  var sp = ctx.sp;
  var S0 = -1;
  var tok = Math.random();
  var vecchio = sp.storage.rbAdmUi; if (vecchio && vecchio.seq !== undefined) S0 = vecchio.seq;   // dati rimasti da prima di un ricaricamento: si ignorano
  sp.storage.rbAdmTok = tok;   // se la gamemode si ricarica, la copia vecchia di questo codice si spegne
  function vivo() { return sp.storage.rbAdmTok === tok; }
  var S = { aperto: false, attesa: 0, seq: S0, giu: false, coda: [], fatto: { god: false, noclip: false, vel: 100 }, nomi: null, ni: 0, ids: [], libOk: false, ultimo: null };
  function ui() { var u = sp.storage.rbAdmUi; if (!u) { var m = sp.storage.ownerModel; u = m && m.rbAdmUi; } return u; }
  function js(code) { try { sp.browser.executeJavaScript(code); } catch (e) { } }
  function nota(t) { try { sp.Debug.notification(String(t)); } catch (e) { } }
  function occupato() {
    var menu = ["Console", "Main Menu", "Loading Menu", "RaceSex Menu", "MessageBoxMenu", "Journal Menu"];
    for (var i = 0; i < menu.length; i++) { try { if (sp.Ui.isMenuOpen(menu[i])) return true; } catch (e) { } }
    return false;
  }
  function manda(o) { try { ctx.sendEvent(o); } catch (e) { } }
  function dbg(t) { try { if (ctx.dbg) ctx.dbg(t); } catch (e) { } }
  var errori = 0;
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
  // comando da console: raggiungi_<numero di giocatore> (ti teletrasporta da lui)
  sp.on("consoleMessage", function (e) {
    if (!vivo()) return;
    try {
      var txt = String(e && e.message !== undefined ? e.message : e);
      var m = /Script command "raggiungi_(\d+)"/i.exec(txt);
      if (m) S.coda.push({ op: "raggiungi", pid: Number(m[1]) });
    } catch (x) { }
  });
  sp.on("browserMessage", function (e) {
    if (!vivo()) return;
    var a = (e && e.arguments) || [];
    if (a[0] !== "rbAdm") return;
    try { S.coda.push(JSON.parse(a[1])); } catch (x) { }
  });
  sp.on("update", function () {
    if (!vivo()) return;
    try { aggiorna(); } catch (e) { if (errori++ < 5) dbg("errore: " + (e && e.stack || e)); }
  });
  var avvio = Date.now(), ciao = 0;
  function aggiorna() {
    var now = Date.now();
    if (ciao < 1 && now - avvio > 5000) { ciao++; manda({ op: "ciao" }); }
    // tasto del menu (pressione singola)
    var giu = false;
    try { giu = sp.Input.isKeyPressed(D.tasto); } catch (e) { }
    if (giu && !S.giu) {
      if (S.aperto) chiudi();
      else if (!occupato() && now - S.attesa > 1500) { S.attesa = now; manda({ op: "apri" }); }
    }
    S.giu = giu;
    // se il browser perde il fuoco (Esc) il menu si chiude
    if (S.aperto) { var foc = true; try { foc = sp.browser.isFocused(); } catch (e) { } if (!foc) chiudi(); }
    // richieste dal menu
    while (S.coda.length) { try { esegui(S.coda.shift()); } catch (e) { } }
    // risposte del server
    var u = ui();
    if (u && u.seq !== undefined) {
      if (u.seq !== S.seq) {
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
  }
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
    return h + "</table><div class='riga'><button data-op='aggiorna'>Aggiorna</button><span style='flex:1'></span>Raggiungi il giocatore n. <input id='rbAdmPid' type='number' style='width:110px'><button data-op='raggiungi'>Vai</button></div>" +
      "<div class='pic'>Anche da console: raggiungi_&lt;numero&gt; (es. raggiungi_" + (dati.giocatori[1] ? dati.giocatori[1].pid : 1) + ")</div>";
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
    if (op === "raggiungi") { var pn = parseInt(val("rbAdmPid"), 10); if (!(pn >= 0)) { stato("Scrivi il numero del giocatore."); return; } send({ op: "raggiungi", pid: pn }); stato("Invio…"); return; }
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


// ------------------------------------------------------------------ costruzione di admin-menu-client.js
function creaClient(cfg, catalogo) {
  const tasto = Number(cfg.tasto) || 65;
  const D = {
    tasto: tasto,
    tastoInfo: { nome: String(cfg.tasto_nome || "F7"), js: keyCodeBrowser(tasto) },
    cat: (catalogo.categorie || []).map(function (c) { return { nome: c.nome, oggetti: c.oggetti || [] }; }),
    lib: browserLib.toString(),
  };
  return [
    "// [RB-MENU-ADMIN] mod-menu admin di Alessio (team/alessio/mod-menu). Generato da admin-menu-client-src.js: non modificarlo a mano.",
    "(function () {",
    "    var sp = skyrimPlatform__WEBPACK_IMPORTED_MODULE_0__;",
    "    var emitter = function () { return _services_spApiInteractor__WEBPACK_IMPORTED_MODULE_13__.SpApiInteractor.getControllerInstance().emitter; };",
    "    var reg = false;",
    "    var dbgSend = function (t) { try { emitter().emit(\"sendMessage\", { message: { t: 1, contentJsonDump: JSON.stringify({ customPacketType: \"rbDbg\", text: \"[MENU ADMIN] \" + t }) }, reliability: \"reliable\" }); } catch (e) { } };",
    "    var ctx = { sp: sp, dbg: dbgSend, sendEvent: function (req) { try { emitter().emit(\"sendMessage\", { message: { t: 1, contentJsonDump: JSON.stringify({ customPacketType: \"rbAdm\", req: req }) }, reliability: \"reliable\" }); } catch (e) { } } };",
    "    try {",
    "        sp.on(\"update\", function () {",
    "            if (reg) return;",
    "            try { emitter().on(\"customPacketMessage\", function (e) { try { var c = JSON.parse(e.message.contentJsonDump); if (c.customPacketType === \"rbAdmUi\") sp.storage.rbAdmUi = c.ui; } catch (x) { } }); reg = true; } catch (x) { }",
    "        });",
    "        (" + clientMain.toString() + ")(ctx, " + JSON.stringify(D) + ");",
    "    } catch (e) { dbgSend(\"errore all'avvio: \" + (e && e.stack || e)); }",
    "})();",
    "",
  ].join("\n");
}

module.exports = { creaClient: creaClient, clientMain: clientMain, browserLib: browserLib };

if (require.main === module) {
  const fs = require("fs"), path = require("path");
  const dir = __dirname;
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, "admin-menu.json"), "utf8"));
  const cat = JSON.parse(fs.readFileSync(path.join(dir, "admin-menu-oggetti.json"), "utf8"));
  const out = creaClient(cfg, cat);
  fs.writeFileSync(path.join(dir, "admin-menu-client.js"), out);
  console.log("admin-menu-client.js scritto (" + out.length + " byte)");
}
