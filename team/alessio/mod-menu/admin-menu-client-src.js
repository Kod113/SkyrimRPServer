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
    if (m.op === "aspetto" || m.op === "mappa_tp") chiudi();
    if (m.op === "mappa") {   // la mappa arriva dal server una volta sola, poi resta nel gioco
      var mp0 = sp.storage.rbAdmMappa;
      if (mp0 && mp0.img) { mandaMappaAlMenu(mp0); return; }
    }
    manda(m);
  }
  // nomi dei luoghi della mappa (in italiano, dal gioco) e invio al menu
  function mandaMappaAlMenu(m) {
    if (!m.nomi) {
      m.nomi = [];
      var segni = (m.testa && m.testa.segni) || [];
      for (var i = 0; i < segni.length; i++) {
        var nm = "";
        try { if (segni[i][4]) { var lo = sp.Game.getFormEx(segni[i][4]); if (lo) nm = lo.getName() || ""; } } catch (e) { }
        if (!nm) { try { var rf = sp.Game.getFormEx(segni[i][3]); if (rf && rf.getDisplayName) nm = rf.getDisplayName() || ""; } catch (e) { } }
        if (/marker|segnalino/i.test(nm)) nm = "";
        m.nomi.push(nm);
      }
    }
    js("window.__rbAdm&&window.__rbAdm.setMap(" + JSON.stringify({ id: m.id, meta: m.testa.meta, segni: m.testa.segni, nomi: m.nomi, img: m.img }) + ")");
    S.mappaId = m.id;
  }
  // comandi da console: raggiungi_<numero di giocatore> (ti teletrasporta da lui), richiama_<numero> (lo porta da te)
  sp.on("consoleMessage", function (e) {
    if (!vivo()) return;
    try {
      var txt = String(e && e.message !== undefined ? e.message : e);
      var m = /Script command "(raggiungi|richiama)_(\d+)"/i.exec(txt);
      if (m) S.coda.push({ op: m[1].toLowerCase(), pid: Number(m[2]) });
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
  var avvio = Date.now(), ciao = 0, conn = ctx.conn ? ctx.conn() : 0;
  function scollegato() { try { return !!ctx.connesso && !ctx.connesso(); } catch (e) { return false; } }
  function aggiorna() {
    var now = Date.now();
    // dopo un ricollegamento (es. un salvataggio caricato per sbaglio, o un calo di rete) il server ha un giocatore nuovo: si risaluta
    var c = ctx.conn ? ctx.conn() : 0;
    if (c !== conn) { conn = c; ciao = 0; avvio = now; S.attesa = 0; if (S.aperto) chiudi(); }
    if (ciao < 1 && now - avvio > 5000) { ciao++; manda({ op: "ciao" }); }
    // tasto del menu (pressione singola)
    var giu = false;
    try { giu = sp.Input.isKeyPressed(D.tasto); } catch (e) { }
    if (giu && !S.giu) {
      if (S.aperto) chiudi();
      else if (!occupato() && now - S.attesa > 1500) {
        if (scollegato()) nota("Menu admin: non sei collegato al server. Se hai caricato un salvataggio, chiudi Skyrim e rientra dal launcher.");
        else { S.attesa = now; manda({ op: "apri" }); }
      }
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
          var vm = sp.storage.rbAdmMappa;
          if (u.mappa && vm && vm.id !== u.mappa) { sp.storage.rbAdmMappa = null; S.mappaId = null; js("window.__rbAdm&&window.__rbAdm.dropMap&&window.__rbAdm.dropMap()"); }
          if (u.io) applica(u.io);
          if (u.msg) nota(u.msg);
          if (S.aperto) js("window.__rbAdm&&window.__rbAdm.show(" + JSON.stringify(u) + ")");
          else if (S.attesa && now - S.attesa < 5000) apri(u);
        }
        S.attesa = 0;
      }
    }
    // luoghi da segnare come esplorati (solo admin: li manda il server), 10 per fotogramma
    var lu = sp.storage.rbAdmLuoghi;
    if (lu && lu.length && sp.Game.getPlayer()) {
      for (var li = 0; li < 10 && lu.length; li++) {
        var lid = lu.shift();
        try { var rf = sp.ObjectReference.from(sp.Game.getFormEx(lid)); if (rf) rf.addToMap(true); } catch (e) { }
      }
      if (!lu.length) { sp.storage.rbAdmLuoghi = null; nota("Mappa: tutti i luoghi segnati come esplorati"); }
    }
    // la mappa e' arrivata dal server mentre il menu e' aperto
    var mm = sp.storage.rbAdmMappa;
    if (mm && mm.img && mm.id !== S.mappaId && S.aperto) mandaMappaAlMenu(mm);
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
  var MAPPA = null, cv = null, vista = { z: 1, ox: 0, oy: 0, pronta: false }, trascina = null, luoghiTutti = false;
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
      "#rbAdm .ogg{display:flex;justify-content:space-between;padding:4px 8px;cursor:pointer}#rbAdm .ogg:hover{background:#3a2b17}#rbAdm .ogg.sel{background:#5a4220}" +
      "#rbAdm.grande{width:94vw;max-height:94vh}#rbAdm canvas{display:block;width:100%;border:1px solid #5a4626;cursor:crosshair;background:#1a140c}";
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
      "<div class='pic'>Anche da console: raggiungi_&lt;numero&gt; per andare da lui, richiama_&lt;numero&gt; per portarlo da te (es. raggiungi_" + (dati.giocatori[1] ? dati.giocatori[1].pid : 1) + ")</div>";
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
    var tabs = [["giocatori", "Giocatori"], ["mappa", "Mappa"], ["oggetti", "Oggetti"], ["creature", "Creature"], ["io", "Il mio personaggio"]];
    d.className = tab === "mappa" ? "grande" : "";
    var h = "<h1><span>Menu admin</span><span class='pic'>" + esc(TASTO.nome) + " o Esc per chiudere <button data-op='chiudi'>✕</button></span></h1><div class='tabs'>";
    tabs.forEach(function (t) { h += "<button data-tab='" + t[0] + "' class='" + (tab === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; });
    h += "</div><div class='corpo'>" + (tab === "giocatori" ? giocatori() : tab === "mappa" ? mappaHtml() : tab === "oggetti" ? oggetti() : tab === "creature" ? creature() : io()) + "</div><div class='stato' id='rbAdmStato'>" + esc(dati.msg || "") + "</div>";
    d.innerHTML = h;
    if (tab === "oggetti") lista();
    if (tab === "mappa") mettiMappa();
  }

  // ---------------------------------------------------------------- scheda Mappa: clic su un punto = teletrasporto
  function mappaHtml() {
    return "<div class='riga' style='margin-top:0'><span class='pic' style='flex:1'>Clicca un punto per andarci. Rotella = zoom, trascina = sposta. Clic su un giocatore = vai da lui.</span>" +
      "<button data-op='mappaMe'>Centra su di me</button><button data-op='mappaTutto'>Tutta la mappa</button><button data-op='mappaLuoghi' class='" + (luoghiTutti ? "on" : "") + "'>Tutti i luoghi</button></div><div id='rbAdmMappa'></div>";
  }
  function mettiMappa() {
    var box = doc.getElementById("rbAdmMappa"); if (!box) return;
    if (!MAPPA) {
      box.innerHTML = "<div class='pic' style='padding:40px;text-align:center'>Carico la mappa…</div>";
      if (!vista.chiesta || Date.now() - vista.chiesta > 20000) { vista.chiesta = Date.now(); send({ op: "mappa" }); }
      return;
    }
    if (!cv) {
      cv = doc.createElement("canvas");
      cv.addEventListener("wheel", function (ev) { ev.preventDefault(); var r = cv.getBoundingClientRect(); zoom(ev.deltaY < 0 ? 1.25 : 0.8, (ev.clientX - r.left) * cv.width / r.width, (ev.clientY - r.top) * cv.height / r.height); });
      cv.addEventListener("mousedown", function (ev) { trascina = { x: ev.clientX, y: ev.clientY, ox: vista.ox, oy: vista.oy, mosso: false }; });
      cv.addEventListener("mousemove", function (ev) {
        var r = cv.getBoundingClientRect(), k = cv.width / r.width;
        if (trascina) {
          var dx = ev.clientX - trascina.x, dy = ev.clientY - trascina.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) trascina.mosso = true;
          if (trascina.mosso) { vista.ox = trascina.ox + dx * k; vista.oy = trascina.oy + dy * k; ridisegna(); }
          return;
        }
        var w = aMondo((ev.clientX - r.left) * k, (ev.clientY - r.top) * k), v = vicino((ev.clientX - r.left) * k, (ev.clientY - r.top) * k);
        stato((v ? v.nome + " · " : "") + "x " + Math.round(w[0]) + ", y " + Math.round(w[1]));
      });
      W.addEventListener("mouseup", function (ev) {
        if (!trascina) return;
        var t = trascina; trascina = null;
        if (t.mosso || !cv || !cv.parentNode) return;
        var r = cv.getBoundingClientRect(), k = cv.width / r.width, px = (ev.clientX - r.left) * k, py = (ev.clientY - r.top) * k;
        if (px < 0 || py < 0 || px > cv.width || py > cv.height) return;
        var v = vicino(px, py);
        if (v && v.g && !v.g.io) { send({ op: "vai", a: v.g.a }); stato("Vado da " + v.g.nome + "…"); return; }
        var w = aMondo(px, py);
        if (!dentroConfine(w[0], w[1])) { stato("Quel punto è fuori dall'area di gioco: scegli un punto nella zona chiara."); return; }
        send({ op: "mappa_tp", x: Math.round(w[0]), y: Math.round(w[1]) });
        stato("Teletrasporto…");
      });
    }
    box.innerHTML = "";
    box.appendChild(cv);
    var larg = Math.max(300, box.clientWidth || 1000), alt = Math.max(250, Math.min(Math.round(W.innerHeight * 0.94) - 190, Math.round(larg * MAPPA.meta.h / MAPPA.meta.w)));
    if (cv.width !== larg || cv.height !== alt) { cv.width = larg; cv.height = alt; vista.pronta = false; }
    if (!vista.pronta) tuttaLaMappa();
    ridisegna();
  }
  function scalaBase() { return Math.min(cv.width / MAPPA.meta.w, cv.height / MAPPA.meta.h); }
  function tuttaLaMappa() { var s = scalaBase(); vista.z = 1; vista.ox = (cv.width - MAPPA.meta.w * s) / 2; vista.oy = (cv.height - MAPPA.meta.h * s) / 2; vista.pronta = true; }
  function zoom(f, cx, cy) {
    var z = Math.max(1, Math.min(12, vista.z * f)); f = z / vista.z;
    vista.ox = cx - (cx - vista.ox) * f; vista.oy = cy - (cy - vista.oy) * f; vista.z = z; ridisegna();
  }
  // coordinate: mondo (unita' di gioco) <-> punto della tela
  function aTela(x, y) { var m = MAPPA.meta, s = scalaBase() * vista.z; return [vista.ox + (x / 4096 - m.x0) * m.n * s, vista.oy + (m.y1 + 1 - y / 4096) * m.n * s]; }
  function aMondo(px, py) { var m = MAPPA.meta, s = scalaBase() * vista.z; return [((px - vista.ox) / s / m.n + m.x0) * 4096, (m.y1 + 1 - (py - vista.oy) / s / m.n) * 4096]; }
  function inPoli(p, x, y) {
    if (!p || p.length < 3) return true;
    var su = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) su = !su;
    return su;
  }
  function dentroConfine(x, y) { return inPoli(MAPPA.meta.confine, x, y) && inPoli(MAPPA.meta.area, x, y); }
  function grande(t) { return t >= 1 && t <= 3; }   // citta', paesi e villaggi: nome sempre visibile
  function vicino(px, py) {
    var best = null, bd = 10;
    (dati.giocatori || []).forEach(function (g) { if (!g.xy) return; var p = aTela(g.xy[0], g.xy[1]), q = Math.abs(p[0] - px) + Math.abs(p[1] - py); if (q < bd) { bd = q; best = { nome: g.nome + (g.io ? " (tu)" : ""), g: g }; } });
    if (best) return best;
    bd = 8;
    MAPPA.segni.forEach(function (sg, i) { var nm = MAPPA.nomi[i]; if (!nm) return; var p = aTela(sg[0], sg[1]), q = Math.abs(p[0] - px) + Math.abs(p[1] - py); if (q < bd) { bd = q; best = { nome: nm }; } });
    return best;
  }
  function ridisegna() {
    if (!cv || !MAPPA) return;
    var c = cv.getContext("2d"), m = MAPPA.meta, s = scalaBase() * vista.z;
    c.fillStyle = "#1a140c"; c.fillRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = true;
    c.drawImage(MAPPA.tela, vista.ox, vista.oy, m.w * s, m.h * s);
    var bordo = m.area && m.area.length > 2 ? m.area : m.confine;
    if (bordo && bordo.length > 2) {   // fuori dall'area di gioco (o dal confine di Skyrim): scuro
      c.save(); c.beginPath(); c.rect(0, 0, cv.width, cv.height);
      bordo.forEach(function (p, i) { var q = aTela(p[0], p[1]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
      c.closePath(); c.fillStyle = "rgba(10,8,5,0.62)"; c.fill("evenodd");
      c.beginPath(); bordo.forEach(function (p, i) { var q = aTela(p[0], p[1]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
      c.closePath(); c.strokeStyle = "rgba(232,201,122,0.7)"; c.lineWidth = 1.5; c.stroke(); c.restore();
    }
    c.font = "13px Georgia,serif"; c.textAlign = "center";
    MAPPA.segni.forEach(function (sg, i) {
      var nm = MAPPA.nomi[i], g = grande(sg[2]);
      if (!nm && !luoghiTutti) return;
      var p = aTela(sg[0], sg[1]);
      if (p[0] < -50 || p[1] < -20 || p[0] > cv.width + 50 || p[1] > cv.height + 20) return;
      c.fillStyle = g ? "#f2e6c9" : "rgba(242,230,201,0.75)";
      c.beginPath(); c.arc(p[0], p[1], g ? 3.5 : 2, 0, 7); c.fill();
      if (nm && (g || luoghiTutti || vista.z >= 3)) {
        c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,0.8)"; c.strokeText(nm, p[0], p[1] - 7);
        c.fillStyle = g ? "#ffe9a8" : "#e8dcc0"; c.fillText(nm, p[0], p[1] - 7);
      }
    });
    (dati.giocatori || []).forEach(function (g) {
      if (!g.xy) return;
      var p = aTela(g.xy[0], g.xy[1]);
      c.fillStyle = g.io ? "#ff4030" : "#40b0ff"; c.strokeStyle = "#000"; c.lineWidth = 2;
      c.beginPath(); c.arc(p[0], p[1], 6, 0, 7); c.fill(); c.stroke();
      c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,0.85)"; c.strokeText(g.nome + (g.io ? " (tu)" : ""), p[0], p[1] + 20);
      c.fillStyle = g.io ? "#ffb0a0" : "#b0e0ff"; c.fillText(g.nome + (g.io ? " (tu)" : ""), p[0], p[1] + 20);
    });
  }
  // colori come la mappa di Skyrim: terra grigio-bruna, neve bianca, acqua grigio-azzurra scura
  // byte: 0 niente, 1-31 acqua (profondita'), 32-255 terra (neve 0-13 * 16 + ombra)
  var TERRA = [128, 121, 104], NEVE = [232, 235, 240], QUOTE = [];
  for (var qi = 0; qi < 14; qi++) { var f = qi / 13; QUOTE.push([TERRA[0] + (NEVE[0] - TERRA[0]) * f, TERRA[1] + (NEVE[1] - TERRA[1]) * f, TERRA[2] + (NEVE[2] - TERRA[2]) * f]); }
  function preparaTela(m) {
    var bin = atob(m.img), w = m.meta.w, h = m.meta.h;
    var t = doc.createElement("canvas"); t.width = w; t.height = h;
    var c = t.getContext("2d"), im = c.createImageData(w, h), px = im.data;
    for (var i = 0; i < w * h; i++) {
      var v = bin.charCodeAt(i), r = 26, g = 20, b = 12;
      if (v >= 32) { var q = QUOTE[(v - 32) >> 4], o = 0.5 + ((v - 32) & 15) / 15 * 0.7; r = q[0] * o; g = q[1] * o; b = q[2] * o; }
      else if (v > 0) { var k = (v - 1) / 30; r = 66 - 30 * k; g = 80 - 34 * k; b = 92 - 34 * k; }
      px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    return t;
  }
  function centraSuDiMe() {
    var me = (dati.giocatori || []).filter(function (g) { return g.io; })[0];
    if (!me || !me.xy) { stato("Sei in un interno: sulla mappa di Skyrim non ci sei."); return; }
    if (vista.z < 4) vista.z = 4;
    var p = aTela(me.xy[0], me.xy[1]);
    vista.ox += cv.width / 2 - p[0]; vista.oy += cv.height / 2 - p[1]; ridisegna();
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
    if (op === "mappaMe") { if (MAPPA && cv) centraSuDiMe(); return; }
    if (op === "mappaTutto") { if (MAPPA && cv) { tuttaLaMappa(); ridisegna(); } return; }
    if (op === "mappaLuoghi") { luoghiTutti = !luoghiTutti; t.className = luoghiTutti ? "on" : ""; ridisegna(); return; }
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
    hide: function () { if (d) d.style.display = "none"; trascina = null; },
    dropMap: function () { MAPPA = null; vista.chiesta = 0; },
    setMap: function (m) {
      if (MAPPA && MAPPA.id === m.id) return;
      try { m.tela = preparaTela(m); } catch (e) { stato("Mappa non leggibile: " + e); return; }
      MAPPA = m; vista.pronta = false;
      if (tab === "mappa") mettiMappa();
    },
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
    "    var reg = false, nConn = 0;",
    "    var pezzoMappa = function (c) {   // la mappa arriva in piu' pezzi",
    "        if (c.parte < 0) { sp.storage.rbAdmMappaP = { id: c.id, di: c.di, testa: c.testa, pezzi: [], n: 0 }; return; }",
    "        var p = sp.storage.rbAdmMappaP;",
    "        if (!p || p.id !== c.id || p.pezzi[c.parte] !== undefined) return;",
    "        p.pezzi[c.parte] = c.dati; p.n++;",
    "        if (p.n >= p.di) { sp.storage.rbAdmMappa = { id: p.id, testa: p.testa, img: p.pezzi.join(\"\") }; sp.storage.rbAdmMappaP = null; }",
    "    };",
    "    var dbgSend = function (t) { try { emitter().emit(\"sendMessage\", { message: { t: 1, contentJsonDump: JSON.stringify({ customPacketType: \"rbDbg\", text: \"[MENU ADMIN] \" + t }) }, reliability: \"reliable\" }); } catch (e) { } };",
    "    var ctx = { sp: sp, dbg: dbgSend, conn: function () { return nConn; }, connesso: function () { return sp.mpClientPlugin.isConnected(); }, sendEvent: function (req) { try { emitter().emit(\"sendMessage\", { message: { t: 1, contentJsonDump: JSON.stringify({ customPacketType: \"rbAdm\", req: req }) }, reliability: \"reliable\" }); } catch (e) { } } };",
    "    try {",
    "        sp.on(\"update\", function () {",
    "            if (reg) return;",
    "            try { emitter().on(\"customPacketMessage\", function (e) { try { var c = JSON.parse(e.message.contentJsonDump); if (c.customPacketType === \"rbAdmUi\") sp.storage.rbAdmUi = c.ui; else if (c.customPacketType === \"rbAdmMappa\") pezzoMappa(c); else if (c.customPacketType === \"rbAdmLuoghi\") sp.storage.rbAdmLuoghi = (c.ids || []).slice(); } catch (x) { } }); emitter().on(\"connectionAccepted\", function () { nConn++; }); reg = true; } catch (x) { }",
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
