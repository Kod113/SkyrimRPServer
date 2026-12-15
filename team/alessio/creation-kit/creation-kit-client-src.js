// Atronach RP - Creation Kit in gioco, parte che gira nel gioco (autore: alessio)
//
// Contiene:
//   * per TUTTI i giocatori: le modifiche del Creation Kit (posizione, rotazione, scala, nascosto) applicate agli oggetti
//     quando sono caricati, cosi' tutti vedono la mappa uguale;
//   * per gli admin: il tasto (F8), la finestra del menu, la scelta degli oggetti e il pannello per spostarli, girarli e ridimensionarli dal vivo.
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
  var S = {
    aperto: false, attesa: 0, avvisato: false, giu: false, coda: [], M: {}, chiavi: [], ci: 0, sporco: true, noi: {}, bloccati: {},
    rinf: {}, sel: null, inizio: null, inModifica: null, attendo: null, lampeggia: null, libOk: false, ciao: 0, avvio: Date.now(), volo: false, libero: false, logRot: 0, hT: 0, h: null,
    misure: [], piazzando: null, ridisegna: {}, ridisegnati: {}, loc: {}, basi: {}, spento: {}, fantT: 0, diag: [], nDiag: 0, nSalvati: {},
    serr: {}, serrLoc: {}, serrT: 0, scasso: null, scassoOk: {}, tastoSerr: D.tastoSerr || 38, giuSerr: false,
  };
  function hex(n) { return (Number(n) >>> 0).toString(16); }
  function js(code) { try { sp.browser.executeJavaScript(code); } catch (e) { } }
  function nota(t) { try { sp.Debug.notification(String(t)); } catch (e) { } }
  function manda(o) { try { ctx.sendEvent(o); } catch (e) { } }
  function dbg(t) { try { if (ctx.dbg) ctx.dbg(t); } catch (e) { } }
  function ui(o) { if (S.libOk || S.aperto) { libreria(); js("window.__rbCk&&window.__rbCk.dati(" + JSON.stringify(o) + ")"); } }
  function stato(t) { ui({ tipo: "msg", msg: t }); }
  function libreria(forza) { if (!S.libOk || forza) { js("if(!window.__rbCk){(" + D.lib + ")(" + JSON.stringify(D.info) + ");}"); S.libOk = true; } }
  function occupato() {
    var menu = ["Console", "Main Menu", "Loading Menu", "RaceSex Menu", "MessageBoxMenu", "Journal Menu", "InventoryMenu", "ContainerMenu", "MapMenu"];
    for (var i = 0; i < menu.length; i++) { try { if (sp.Ui.isMenuOpen(menu[i])) return true; } catch (e) { } }
    return false;
  }
  function premuto(k) { try { return sp.Input.isKeyPressed(k); } catch (e) { return false; } }

  // ------------------------------------------------------------------ oggetti: id del server <-> oggetto nel gioco
  function refDi(id, nuovo) {
    var dalServer = nuovo || id >= 0xff000000;
    var loc = dalServer ? ctx.toLocal(id) : id;
    if (!loc) return null;
    if (dalServer) S.loc[id] = loc;   // ricordato: quando il server lo elimina SkyMP lo dimentica subito, noi no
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
  // Sposta e gira davvero l'oggetto nel gioco. Gli oggetti statici (muri, case, rocce) con SetPosition/SetAngle non si
  // ridisegnano: si usa moveRefrToPosition di Skyrim Platform (lo stesso che usa SkyMP per i suoi oggetti), poi la scala.
  // Attenzione: moveRefrToPosition passa gli angoli dritti al motore, che li vuole in RADIANTI (GetAngle/SetAngle sono in gradi).
  // Gli oggetti con la fisica (barili, cesti, mobili leggeri, oggetti piccoli) dopo lo spostamento ricadono o si
  // raddrizzano da soli: prima di muoverli li rendo "fermi" (motion type keyframed), come quelli gia' modificati.
  function blocca(r) {
    var loc = 0; try { loc = r.getFormID(); } catch (x) { }
    if (loc && !S.bloccati[loc]) {
      S.bloccati[loc] = 1;
      try { r.stopTranslation(); } catch (x) { }   // un eventuale scivolamento avviato da SkyMP riporterebbe il modello dov'era
      try { r.setMotionType(4, true); } catch (x) { }
    }
  }
  function metti(r, t) {
    var mosso = false;
    try {
      blocca(r);
      var c = trasf(r);
      var gira = diffAng(c.rot[0], t.rot[0]) > 0.3 || diffAng(c.rot[1], t.rot[1]) > 0.3 || diffAng(c.rot[2], t.rot[2]) > 0.3;
      var sposta = Math.abs(c.pos[0] - t.pos[0]) > 0.5 || Math.abs(c.pos[1] - t.pos[1]) > 0.5 || Math.abs(c.pos[2] - t.pos[2]) > 0.5;
      if (gira || sposta) {
        mosso = true;
        var fatto = false;
        try {
          var ws = r.getWorldSpace(), cell = ws ? null : r.getParentCell();
          if (sp.TESModPlatform && sp.TESModPlatform.moveRefrToPosition && (ws || cell)) { var R = Math.PI / 180; sp.TESModPlatform.moveRefrToPosition(r, cell, ws, t.pos[0], t.pos[1], t.pos[2], t.rot[0] * R, t.rot[1] * R, t.rot[2] * R); fatto = true; }   // gli angoli qui vanno in radianti (MoveTo_Impl del motore), non in gradi
        } catch (e) { }
        // La rotazione la rimetto anche con SetAngle di Papyrus (gradi): su alcuni oggetti (es. le case aggiunte) lo
        // spostamento del motore cambia la posizione ma non gira il modello.
        if (gira) { try { r.setAngle(t.rot[0], t.rot[1], t.rot[2]); } catch (e) { } }
        if (!fatto && sposta) r.setPosition(t.pos[0], t.pos[1], t.pos[2]);
        programmaRidisegno(r);
        if (gira && S.logRot < 6) {   // nel registro: per capire se il gioco gira davvero l'oggetto
          S.logRot++;
          var d2 = trasf(r);
          dbg("rotazione " + (r.getFormID() >>> 0).toString(16) + ": chiesta " + t.rot.map(Math.round).join(",") + ", ora " + d2.rot.map(Math.round).join(",") + (fatto ? " (motore + SetAngle)" : " (SetAngle)"));
        }
      }
      if (t.scala && Math.abs(c.scala - t.scala) > 0.002) r.setScale(t.scala);
    } catch (e) { }
    return mosso;
  }
  // Collisione dopo uno spostamento. Il gioco sposta il modello ma lascia la collisione (quella su cui si cammina e che
  // si "mira" con E) dove l'oggetto stava prima, finche' non lo ricarica: chi aveva spostato una scaletta ci passava
  // attraverso mentre gli altri ci salivano, e i contenitori a volte non si aprivano. Spegnere e riaccendere l'oggetto lo
  // ricarica al posto giusto. Si fa quando ha smesso di muoversi, al massimo 3 volte in 30 secondi per oggetto.
  // Vale per gli statici (scale, pedane...): bauli, porte, mobili e il resto li ridisegna gia' programmaRidisegno.
  function rinfresca(id, tra) {
    var q = S.rinf[id], now = Date.now();
    if (q && q.fase >= 0) { q.t = now + (tra || 400); return; }
    var conto = (q && now - q.da < 30000) ? q.n : 0;
    if (conto >= 3) return;
    S.rinf[id] = { t: now + (tra || 400), fase: 0, n: conto + 1, da: q && now - q.da < 30000 ? q.da : now };
  }
  function rinfrescaAvanti(now) {
    for (var k in S.rinf) {
      var q = S.rinf[k]; if (q.fase < 0 || now < q.t) continue;
      var id = Number(k);
      if (S.inModifica === id || (S.appoggio && S.appoggio.id === id)) { q.t = now + 400; continue; }
      var r = refDi(id, id >= 0xff000000);
      if (!r) { q.fase = -1; continue; }
      if (q.fase === 0 && !SI_RIDISEGNANO[tipoDi(r)]) { q.fase = -1; continue; }   // gli altri li ridisegna gia' programmaRidisegno (o li ricrea il server)
      var e = S.M[id];
      try {
        if (q.fase === 0) { if (r.isDisabled()) { q.fase = -1; continue; } r.disable(false); q.fase = 1; q.t = now + 120; }
        else { if (!(e && e.h)) r.enable(false); q.fase = -1; }
      } catch (x) { q.fase = -1; }
    }
  }
  // Ridisegno: contenitori (bauli), porte, mobili, attivatori... dopo lo spostamento possono restare disegnati dove erano
  // (il gioco aggiorna i dati ma non il modello): quando smetti di muoverli li spengo e riaccendo un attimo, cosi' il gioco
  // li ricarica nel posto nuovo. Gli statici (case, muri, rocce) si ridisegnano gia' da soli e non lampeggiano.
  var SI_RIDISEGNANO = { 34: 1 };   // 34 = statico
  function locDi(r) { try { return r.getFormID(); } catch (e) { return 0; } }
  function tipoDi(r) { try { var b = r.getBaseObject(); return b ? b.getType() : 0; } catch (e) { return 0; } }
  function programmaRidisegno(r, ritardo) {
    var loc = locDi(r), tipo = tipoDi(r);
    if (!loc || SI_RIDISEGNANO[tipo]) return;
    if ((D.ricrea || []).indexOf(tipo) >= 0 && (ctx.toRemote(loc) >>> 0) >= 0xff000000) return;   // bauli, porte... aggiunti da voi: li ricrea il server nel punto nuovo
    var x = S.ridisegna[loc];
    if (x && x.fase === 1) { x.ancora = true; return; }   // e' spento proprio ora: lo ridisegno di nuovo dopo
    S.ridisegna[loc] = { fase: 0, t: Date.now() + (ritardo || 400) };   // 400 ms dopo l'ultimo spostamento (non mentre trascini)
  }
  function inUso(loc) {   // l'oggetto lo sta spegnendo/accendendo qualcos'altro (misura del suolo, lampeggio)
    return (S.appoggio && S.appoggio.loc === loc) || (S.lampeggia && S.lampeggia.loc === loc);
  }
  function ridisegni(now) {
    for (var k in S.ridisegna) {
      var x = S.ridisegna[k], loc = Number(k);
      if (now < x.t) continue;
      var r = refLocale(loc);   // l'oggetto del gioco si riprende ogni volta dall'ID: tenuto da un giro all'altro non vale piu'
      if (!r) { delete S.ridisegna[k]; continue; }
      if (x.fase === 1) {
        try { r.enable(false); } catch (e) { }
        if (x.ancora) { x.ancora = false; x.fase = 0; x.t = now + 400; } else delete S.ridisegna[k];
        continue;
      }
      if (inUso(loc)) { x.t = now + 300; continue; }
      var fatti = (S.ridisegnati[k] || []).filter(function (t) { return now - t < 10000; });
      S.ridisegnati[k] = fatti;
      if (fatti.length >= 3) { delete S.ridisegna[k]; continue; }   // non piu' di 3 volte ogni 10 secondi
      var spento = true; try { spento = r.isDisabled(); } catch (e) { }
      if (spento) { delete S.ridisegna[k]; continue; }   // nascosto (o non c'e' piu'): non lo riaccendo
      try { r.disable(false); } catch (e) { }
      fatti.push(now); x.fase = 1; x.t = now + 150;
    }
  }
  // ------------------------------------------------------------------ serrature (porte e contenitori chiusi a chiave)
  // Il server decide chi apre (mp.onActivate controlla la chiave). Qui la serratura si vede: per chi non ha la chiave
  // l'oggetto e' chiuso con il livello giusto (o "serve la chiave"), e premendo E parte il minigioco di scasso di Skyrim.
  // SkyMP di suo apre tutte le serrature e fa passare le attivazioni dal server: qui le richiudo e le rimetto come prima.
  function idServer(loc) { return loc >= 0xff000000 ? (ctx.toRemote(loc) >>> 0) : loc; }
  function riceviSerrature(d) {
    var nuove = {};
    (d.lista || []).forEach(function (x) { nuove[x.i] = x; });
    for (var k in S.serr) if (!nuove[k]) rimettiSerratura(Number(k));   // serratura tolta: torna come la vuole SkyMP
    S.serr = nuove;
    if (d.tasto) S.tastoSerr = Number(d.tasto) || 38;
    S.serrT = 0;
  }
  function rimettiSerratura(id) {
    var r = refDi(id); if (!r) return;
    var loc = locDi(r); if (!S.serrLoc[loc]) return;
    delete S.serrLoc[loc];
    try { if (r.isLocked()) r.lock(false, false); } catch (e) { }
    try { r.blockActivation(true); } catch (e) { }
  }
  function serrature(now) {
    if (now - S.serrT < 250) return;
    S.serrT = now;
    for (var k in S.serr) {
      var e = S.serr[k], id = Number(k);
      var r = refDi(id); if (!r) continue;
      var carico = false; try { carico = r.is3DLoaded(); } catch (x) { } if (!carico) continue;
      var loc = locDi(r);
      if (S.scasso && S.scasso.loc === loc) continue;                         // minigioco in corso
      if (S.scassoOk[id] && now - S.scassoOk[id] < 4000) continue;            // scassinato: aspetto la conferma del server
      var chiusa = e.c && !e.a && !e.k;
      try {
        if (chiusa) {
          var lv = e.s ? e.l : 255;   // 255 = "serve la chiave": non si puo' scassinare
          var riapplica = !S.serrLoc[loc] || !r.isLocked();
          if (!r.isLocked()) r.lock(true, false);
          if (r.getLockLevel() !== lv) r.setLockLevel(lv);
          if (riapplica) { r.blockActivation(false); S.serrLoc[loc] = 1; }   // E apre il minigioco (o "serve la chiave") del gioco
        } else if (S.serrLoc[loc]) {
          delete S.serrLoc[loc];
          if (r.isLocked()) r.lock(false, false);
          r.blockActivation(true);   // come lo vuole SkyMP: l'apertura passa dal server
        }
      } catch (x) { }
    }
  }
  function grimaldelli() { try { return sp.Game.getPlayer().getItemCount(sp.Game.getFormEx(0xA)); } catch (e) { return 0; } }
  function inizioScasso() {
    var cr = null; try { cr = sp.Game.getCurrentCrosshairRef(); } catch (e) { }
    if (!cr) return;
    var loc = locDi(cr), id = idServer(loc);
    if (!id || !S.serr[id]) return;
    var n = grimaldelli();
    S.scasso = { id: id, loc: loc, prima: n, ultimo: n, rotti: 0 };
    try { cr.blockActivation(true); } catch (e) { }   // se riesce, il gioco aprirebbe da solo una copia finta: l'apertura vera la fa il server
  }
  function contaGrimaldelli() {
    var m = S.scasso; if (!m) return;
    var c = grimaldelli();
    if (c < m.ultimo) m.rotti += m.ultimo - c;
    m.ultimo = c;
  }
  function fineScasso() {
    var m = S.scasso; if (!m) return;
    S.scasso = null;
    contaGrimaldelli();
    var r = refLocale(m.loc), ok = false; try { ok = !!r && !r.isLocked(); } catch (e) { }
    manda({ op: "scasso", id: m.id, ok: ok ? 1 : 0, usati: m.rotti });
    if (ok) { S.scassoOk[m.id] = Date.now(); dbg("scasso riuscito: " + hex(m.id) + " (grimaldelli rotti " + m.rotti + ")"); }
    else { delete S.serrLoc[m.loc]; }   // non riuscito: al prossimo giro torna chiuso con il minigioco pronto
  }
  function tastoSerratura(now) {
    var giu = premuto(S.tastoSerr);
    if (giu && !S.giuSerr && (!S.aperto || S.libero) && !occupato()) {
      var foc = false; try { foc = sp.browser.isFocused(); } catch (e) { }
      if (!foc) {   // non mentre si scrive in chat
        var cr = null; try { cr = sp.Game.getCurrentCrosshairRef(); } catch (e) { }
        var id = cr ? idServer(locDi(cr)) : 0;
        if (id && S.serr[id]) manda({ op: "serratura_gira", id: id });
      }
    }
    S.giuSerr = giu;
  }
  function giocatore() { try { return sp.Game.getPlayer(); } catch (e) { return null; } }
  function avanti(pl) { var a = pl.getAngleZ() * Math.PI / 180; return [Math.sin(a), Math.cos(a)]; }

  // ------------------------------------------------------------------ le modifiche del mondo applicate a tutti
  function ricevi(pk) {
    if (pk.tutti) { S.M = {}; }
    (pk.lista || []).forEach(function (e) {
      if (e.x) { delete S.M[e.i]; unaVolta(e); }
      else S.M[e.i] = e;
    });
    S.sporco = true;
  }
  function unaVolta(e) {   // oggetto tolto dall'elenco: torna com'era (originale) o e' stato eliminato (nuovo)
    if (e.d) { togliCopiaLocale(e.i); return; }
    var r = refDi(e.i, false); if (!r) return;
    try { if ((S.noi[e.i] || e.eraNascosto) && r.isDisabled()) r.enable(false); } catch (x) { }
    delete S.noi[e.i];
    if (e.p && e.r) { try { if (r.is3DLoaded()) metti(r, { pos: e.p, rot: e.r, scala: e.s || 1 }); } catch (x) { } }
  }
  function applica(e) {
    var r = refDi(e.i, !!e.n); if (!r) return;
    if (S.inModifica === e.i && !e.h) return;   // lo sta modificando questo admin: non lo rimetto dov'era (nascosto invece si')
    if (e.h) { try { if (!r.isDisabled()) { r.disable(false); } S.noi[e.i] = 1; } catch (x) { } return; }
    try { if (S.noi[e.i] && r.isDisabled()) r.enable(false); delete S.noi[e.i]; } catch (x) { }
    if (e.n) accendiSeBloccato(e, r);
    var carico = false; try { carico = r.is3DLoaded(); } catch (x) { }
    if (!carico) return;
    if (e.p && e.r && metti(r, { pos: e.p, rot: e.r, scala: e.s || 1 })) rinfresca(e.i);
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

  // ------------------------------------------------------------------ oggetti creati dal server: copie rimaste nel gioco
  function refLocale(loc) { var f = null; try { f = sp.Game.getFormEx(loc); } catch (e) { } if (!f) return null; try { return sp.ObjectReference.from(f); } catch (e) { return null; } }
  // oggetto eliminato dal server: SkyMP cancella la sua copia nel gioco, ma un oggetto "persistente" puo' restare visibile
  // finche' la zona non si ricarica. Lo spengo io, con l'ID locale che mi ero segnato.
  function togliCopiaLocale(id) {
    var loc = S.loc[id] || ctx.toLocal(id);
    delete S.loc[id]; delete S.basi[id]; delete S.spento[id];
    if (!loc) return;
    delete S.ridisegna[loc];   // non riaccenderlo dopo (tornerebbe visibile una copia che non c'e' piu')
    var r = refLocale(loc); if (!r) return;
    try { r.disable(false); } catch (e) { }
    try { r.delete(); } catch (e) { }
  }
  // oggetto nuovo (non nascosto) che nel gioco resta spento: SkyMP non ha finito di farlo comparire. Dopo 8 secondi lo accendo io.
  function accendiSeBloccato(e, r) {
    var spento = false; try { spento = r.isDisabled(); } catch (x) { return; }
    if (!spento) { delete S.spento[e.i]; return; }
    var loc = locDi(r);
    if (inUso(loc) || S.ridisegna[loc]) return;
    var now = Date.now();
    if (!S.spento[e.i]) { S.spento[e.i] = now; return; }
    if (now - S.spento[e.i] < 8000) return;
    delete S.spento[e.i];
    try { r.enable(false); } catch (x) { }
    dbg("oggetto " + hex(e.i) + " (locale " + hex(loc) + ") era rimasto spento nel gioco: acceso");
  }
  // Copie "fantasma": se SkyMP ricrea nel gioco un oggetto del server, la copia vecchia puo' restare visibile, ferma dove era
  // comparsa, senza collegamento col server (non si apre, non si sposta). Ogni 2 secondi cerco, vicino agli oggetti creati
  // col Creation Kit, copie con la stessa base che il server non conosce, e le tolgo.
  function copieVicine(base, p, raggio) {
    var out = [], pl = giocatore(), cell = null; try { cell = pl.getParentCell(); } catch (e) { }
    if (!cell) return out;
    var ty = 0; try { var bf = sp.Game.getFormEx(base); ty = bf ? bf.getType() : 0; } catch (e) { }
    var n = 0; try { n = cell.getNumRefs(ty); } catch (e) { }
    if (n > 8000) n = 8000;
    for (var i = 0; i < n; i++) {
      var r = null; try { r = cell.getNthRef(i, ty); } catch (e) { }
      if (!r) continue;
      try {
        var b = r.getBaseObject(); if (!b || b.getFormID() !== base) continue;
        var x = r.getPositionX(), y = r.getPositionY(), z = r.getPositionZ();
        if (Math.abs(x - p[0]) > raggio || Math.abs(y - p[1]) > raggio) continue;
        out.push({ r: r, loc: r.getFormID(), x: x, y: y, z: z, dis: r.isDisabled() });
      } catch (e) { }
    }
    return out;
  }
  function baseDi(e) {
    if (e.b) return e.b;
    if (S.basi[e.i]) return S.basi[e.i];
    var r = refDi(e.i, true), b = 0; try { b = r ? r.getBaseObject().getFormID() : 0; } catch (x) { }
    if (b) S.basi[e.i] = b;
    return b;
  }
  function fantasmi(now) {
    if (now - S.fantT < 2000 || now - S.avvio < 15000) return;
    S.fantT = now;
    var pl = giocatore(); if (!pl) return;
    var px = pl.getPositionX(), py = pl.getPositionY(), visti = {};
    for (var k in S.M) {
      var e = S.M[k];
      if (!e || !e.n || !e.p || Math.abs(e.p[0] - px) > 6000 || Math.abs(e.p[1] - py) > 6000) continue;
      var mio = ctx.toLocal(e.i); if (!mio) continue;   // SkyMP non l'ha ancora creato qui (o non risponde): niente confronto
      var base = baseDi(e); if (!base || base === SONDA) continue;
      var copie = copieVicine(base, e.p, 3000);
      for (var c = 0; c < copie.length; c++) {
        var o = copie[c];
        if (visti[o.loc] || o.loc === mio || o.loc < 0xff000000 || o.dis) continue;
        visti[o.loc] = 1;
        if (ctx.toRemote(o.loc)) continue;   // e' un altro oggetto del server
        if (inUso(o.loc)) continue;
        try { o.r.disable(false); } catch (x) { }
        try { o.r.delete(); } catch (x) { }
        dbg("copia fantasma tolta: base " + hex(base) + ", copia locale " + hex(o.loc) + " ferma a " + [o.x, o.y, o.z].map(Math.round).join(",") + " (l'oggetto vero e' " + hex(e.i) + ", locale " + hex(mio) + ")");
      }
    }
  }
  // Registro di controllo (creation-kit-log.txt): per gli oggetti creati, dove sono nel gioco e quante copie ci sono vicino
  function diagnosi(id, quando) {
    if (S.nDiag >= 40) return;
    S.nDiag++;
    var loc = ctx.toLocal(id), r = loc ? refLocale(loc) : null, e = S.M[id], t = "oggetto " + hex(id) + " " + quando + ": ";
    if (!r) { dbg(t + "non c'e' nel gioco (locale " + hex(loc) + ")"); return; }
    var info = "";
    try { info = "locale " + hex(loc) + " base " + hex(r.getBaseObject().getFormID()) + " tipo " + tipoDi(r) + " pos " + trasf(r).pos.map(Math.round).join(",") + " rot " + trasf(r).rot.map(Math.round).join(",") + (r.isDisabled() ? " SPENTO" : "") + (r.is3DLoaded() ? "" : " (modello non caricato)"); } catch (x) { info = "errore " + x; }
    if (e && e.p) info += " | salvato " + e.p.map(Math.round).join(",");
    var copie = []; try { copie = copieVicine(r.getBaseObject().getFormID(), trasf(r).pos, 3000); } catch (x) { }
    info += " | copie con la stessa base vicino: " + copie.length + (copie.length ? " (" + copie.map(function (o) { return hex(o.loc) + (o.loc === loc ? "=questo" : (ctx.toRemote(o.loc) ? "=server " + hex(ctx.toRemote(o.loc)) : "=SENZA SERVER")) + (o.dis ? " spento" : "") + " a " + [o.x, o.y, o.z].map(Math.round).join(","); }).join("; ") + ")" : "");
    dbg(t + info);
  }
  function diagnosiDopo(id, ms, quando) { if (id >= 0xff000000) S.diag.push({ id: id, t: Date.now() + ms, quando: quando }); }
  function diagnosiAvanti(now) {
    var resto = [];
    S.diag.forEach(function (d) { if (now >= d.t) diagnosi(d.id, d.quando); else resto.push(d); });
    S.diag = resto;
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
  function lampeggia(r, n) { try { S.lampeggia = { loc: locDi(r), n: n || 4, t: 0, eraOff: r.isDisabled() }; } catch (e) { } }
  function scegliRef(r, zitto) {
    var loc = 0; try { loc = r.getFormID(); } catch (e) { }
    if (!loc) return false;
    var id = loc >= 0xff000000 ? ctx.toRemote(loc) : loc;
    if (!id) { stato("Questo oggetto esiste solo nel tuo gioco (non è del server): non si può modificare."); return false; }
    salvaSeServe();
    var li = infoLocale(r);
    S.sel = { id: id, base: li.base, nome: li.nome };
    S.inizio = { pos: li.pos, rot: li.rot, scala: li.scala };
    ui({ tipo: "locale", sel: { id: id, base: li.base, nome: li.nome, dist: li.dist, pos: li.pos, rot: li.rot, scala: li.scala, disattivo: li.disattivo } });
    manda({ op: "seleziona", id: id, base: li.base });
    if (!zitto) lampeggia(r, 4);
    return true;
  }
  function scegliId(id, base) {
    var r = refDi(id, id >= 0xff000000);
    var carico = false; try { carico = r && r.is3DLoaded(); } catch (e) { }
    if (r && carico && scegliRef(r)) return;
    salvaSeServe();
    S.sel = { id: id, base: base || 0, nome: "" }; S.inizio = null;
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
  function davanti(zitto) {   // l'oggetto piu' vicino alla direzione in cui guardi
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
    return scegliRef(best.r, zitto);
  }
  function mirino(zitto) {
    var r = null; try { r = sp.Game.getCurrentCrosshairRef(); } catch (e) { }
    if (!r) return false;
    try { var b = r.getBaseObject(); if (b && TIPI_NO[b.getType()]) return false; } catch (e) { }
    return scegliRef(r, zitto);
  }
  function selRef() { return S.sel ? refDi(S.sel.id, S.sel.id >= 0xff000000) : null; }
  function davantiAMe(dist) {
    var pl = giocatore(); var f = avanti(pl);
    return [arr(pl.getPositionX() + f[0] * dist, 10), arr(pl.getPositionY() + f[1] * dist, 10), arr(pl.getPositionZ(), 10)];
  }

  // ------------------------------------------------------------------ modifica dal menu: anteprima dal vivo, poi salvataggio
  var ultimaAnteprima = null;
  function anteprima(t) {
    if (!S.sel) return;
    var r = selRef(); if (!r) return;
    S.inModifica = S.sel.id;
    ultimaAnteprima = { id: S.sel.id, pos: t.pos, rot: t.rot, scala: t.scala };
    metti(r, t);
  }
  function salva(t) {
    if (!S.sel) return;
    var id = S.sel.id, c = trasfArr(t);
    manda({ op: "trasforma", id: id, pos: c.pos, rot: c.rot, scala: c.scala, prima: { pos: S.inizio ? S.inizio.pos : c.pos, rot: S.inizio ? S.inizio.rot : c.rot, scala: S.inizio ? S.inizio.scala : c.scala, base: S.sel.base } });
    var vecchio = S.M[id];
    S.M[id] = { i: id, p: c.pos, r: c.rot, s: c.scala, h: vecchio ? vecchio.h : 0, n: id >= 0xff000000 ? 1 : 0 };   // subito, cosi' il giro non lo rimette dov'era
    S.sporco = true;
    S.inizio = { pos: c.pos, rot: c.rot, scala: c.scala };
    S.inModifica = null; ultimaAnteprima = null;
    if ((S.nSalvati[id] = (S.nSalvati[id] || 0) + 1) <= 3) diagnosiDopo(id, 1500, "dopo lo spostamento");   // solo i primi 3 per oggetto
    rinfresca(id, 600);
  }
  function salvaSeServe() { if (ultimaAnteprima && S.sel && ultimaAnteprima.id === S.sel.id) salva(ultimaAnteprima); }

  // ------------------------------------------------------------------ misurare il suolo
  // Skyrim Platform non sa dire quanto e' alto il terreno in un punto: lascio cadere una moneta (oggetto con la fisica) e
  // guardo dove si ferma: li' c'e' il suolo (terreno, roccia, pavimento, tavolo...). Parte poco sopra di te (fuori 220 unita',
  // dentro le case 100, cosi' non finisce sopra il tetto o il soffitto). Se rotola via da un pendio vale l'altezza piu' bassa
  // che ha toccato quando era ancora sopra il punto. Se non trova niente (cade nel vuoto, non si muove) risponde null.
  var SONDA = 0xf;   // moneta d'oro
  function interno() { try { var c = giocatore().getParentCell(); return !!(c && c.isInterior()); } catch (e) { return false; } }
  function partenzaSonda(z) { var pz = z; try { pz = Math.max(z, giocatore().getPositionZ()); } catch (e) { } return pz + (interno() ? 100 : 220); }
  function misuraSuolo(x, y, z0, fine) {
    var pl = giocatore(), sonda = null;
    try { sonda = pl.placeAtMe(sp.Game.getFormEx(SONDA), 1, false, false); } catch (e) { }
    if (!sonda) { fine(null, "non riesco a creare la moneta"); return null; }
    var M = { loc: locDi(sonda), x: x, y: y, z0: z0, fine: fine, t0: Date.now(), via: 0, minZ: null, zFerma: null, tFerma: 0, fatto: false };
    var parti = function () { if (!M.via) M.via = Date.now(); };
    S.misure.push(M);
    try { var p = sonda.setPosition(x, y, z0); if (p && typeof p.then === "function") p.then(parti, parti); else parti(); } catch (e) { parti(); }
    return M;
  }
  function chiudiMisura(M, z, perche) {
    M.fatto = true;
    var so = refLocale(M.loc);
    if (so) { try { so.disable(false); } catch (e) { } try { so.delete(); } catch (e) { } }
    try { M.fine(z, perche || ""); } catch (e) { dbg("misura del suolo: " + e); }
  }
  function misureAvanti(now) {
    var lista = S.misure.slice();
    for (var i = 0; i < lista.length; i++) {
      var M = lista[i];
      if (M.fatto) continue;
      if (!M.via) { if (now - M.t0 > 3000) chiudiMisura(M, null, "la moneta non e' partita"); continue; }
      // a volte il gioco non risponde per qualche istante (anche la versione di prima lo ignorava): si riprova al giro dopo
      var x = M.x, y = M.y, z = null;
      var so = refLocale(M.loc);   // la moneta si riprende dal suo ID a ogni giro (l'oggetto del giro prima non vale piu')
      try { x = so.getPositionX(); y = so.getPositionY(); z = so.getPositionZ(); } catch (e) { if (!M.errore) { M.errore = 1; dbg("misura del suolo: posizione della moneta non letta (" + e + "), riprovo"); } }
      if (typeof z !== "number" || !isFinite(z) || typeof x !== "number" || typeof y !== "number") {
        if (now - (M.letta || M.via) > 2500) chiudiMisura(M, null, "moneta sparita");
        continue;
      }
      M.letta = now;
      if (M.z0 - z > 2500) { chiudiMisura(M, null, "sotto non c'e' niente (la moneta continua a cadere)"); continue; }
      var sopra = Math.abs(x - M.x) < 25 && Math.abs(y - M.y) < 25;
      if (sopra && M.z0 - z > 2 && (M.minZ === null || z < M.minZ)) M.minZ = z;
      if (M.zFerma === null || Math.abs(z - M.zFerma) > 1) { M.zFerma = z; M.tFerma = now; }
      if (now - M.tFerma >= 300 && now - M.via >= 300) {   // ferma da 300 ms
        if (M.z0 - z <= 2) { if (now - M.via >= 1500) chiudiMisura(M, null, "la moneta non e' caduta"); continue; }
        chiudiMisura(M, sopra ? z : M.minZ, sopra ? "" : "rotolata via");
        continue;
      }
      if (now - M.via > 5000) chiudiMisura(M, !sopra ? M.minZ : null, "tempo scaduto");
    }
    S.misure = S.misure.filter(function (M) { return !M.fatto; });
  }

  // ------------------------------------------------------------------ appoggia al suolo (pulsante e tasto G)
  // L'oggetto selezionato sparisce un attimo (cosi' la moneta non ci si ferma sopra) e torna con la base sul suolo.
  function appoggia() {
    if (S.appoggio) return;
    if (!S.sel) return;
    var r = selRef(), carico = false; try { carico = r && r.is3DLoaded(); } catch (e) { }
    if (!carico) { stato("L'oggetto non è caricato vicino a te."); return; }
    salvaSeServe();
    var t = trasfArr(trasf(r));
    S.inModifica = S.sel.id;   // il giro non lo rimette visibile mentre misuro
    S.lampeggia = null;
    S.appoggio = { id: S.sel.id, loc: locDi(r), t: t };
    try { r.disable(false); } catch (e) { }
    var locA = S.appoggio.loc;
    var M = misuraSuolo(t.pos[0], t.pos[1], partenzaSonda(t.pos[2]), function (z, perche) {
      var A = S.appoggio; S.appoggio = null;
      var ra = refLocale(locA); try { if (ra) ra.enable(false); } catch (e) { }   // ripreso dall'ID: l'oggetto di qualche giro fa non vale piu'
      if (!ra) dbg("appoggia: l'oggetto " + hex(locA) + " non c'e' piu' nel gioco dopo la misura");
      S.inModifica = null;
      if (!A) return;
      if (z === null || !S.sel || S.sel.id !== A.id) {
        stato("Non sono riuscito a trovare il suolo qui sotto: abbassalo a mano.");
        dbg("appoggia " + hex(A.id) + ": suolo non trovato (" + perche + ")");
        return;
      }
      var nt = { pos: [A.t.pos[0], A.t.pos[1], arr(z, 10)], rot: A.t.rot, scala: A.t.scala };
      anteprima(nt); salva(nt);
      dbg("appoggiato al suolo " + hex(A.id) + ": z " + Math.round(A.t.pos[2]) + " -> " + Math.round(z) + (perche ? " (" + perche + ")" : ""));
      ui({ tipo: "locale", forza: true, sel: { id: A.id, base: S.sel.base, nome: S.sel.nome, pos: nt.pos, rot: nt.rot, scala: nt.scala } });
      stato("Appoggiato al suolo e salvato per tutti.");
    });
    if (M) stato("Misuro il terreno sotto l'oggetto…");
  }
  // Un punto davanti a te, gia' all'altezza del suolo: per gli oggetti nuovi e per "Mettilo davanti a me".
  // fatto(pos, suoloTrovato) arriva quando la moneta si e' fermata (circa mezzo secondo), oppure subito se non si puo' misurare.
  function davantiAlSuolo(fatto) {
    var pos = davantiAMe(D.distanza);
    if (!D.suolo) { fatto(pos, false); return; }
    if (S.piazzando) { stato("Sto ancora cercando il suolo per l'oggetto di prima…"); return; }
    S.piazzando = true;
    var M = misuraSuolo(pos[0], pos[1], partenzaSonda(pos[2]), function (z, perche) {
      S.piazzando = null;
      if (z !== null) pos[2] = arr(z, 10);
      else dbg("suolo davanti non trovato (" + perche + "): uso la tua altezza");
      fatto(pos, z !== null);
    });
    if (M) stato("Cerco il suolo davanti a te…");
  }

  // ------------------------------------------------------------------ volo: staccati dal personaggio
  function volo(on) {
    var pl = giocatore(); if (!pl) return;
    if (on === S.volo) return;
    S.volo = on;
    try { sp.Debug.toggleCollisions(); } catch (e) { }
    try { pl.setAlpha(on ? 0.15 : 1, false); } catch (e) { }
    try { pl.setActorValue("SpeedMult", on ? 350 : 100); pl.modActorValue("CarryWeight", 0.1); pl.modActorValue("CarryWeight", -0.1); } catch (e) { }
    ui({ tipo: "volo", on: on });
    if (on && S.aperto) libera(true);
    else nota(on ? "Creation Kit: volo attivo." : "Creation Kit: volo spento.");
  }
  // il menu resta aperto ma torni a muoverti (mouse e tastiera al gioco); il tasto del menu ci riporta nel menu
  function libera(daVolo) {
    if (!S.aperto) return;
    salvaSeServe();
    S.libero = true;
    try { sp.browser.setFocused(false); } catch (e) { }
    nota(daVolo ? "Creation Kit: volo attivo. Guarda dove vuoi andare e cammina: passi attraverso muri e terreno. " + D.info.tasto + " per tornare al menu."
      : "Creation Kit: puoi muoverti. " + D.info.tasto + " per tornare al menu.");
  }

  // ------------------------------------------------------------------ il menu
  function apri() {
    libreria(true);   // a ogni apertura: se la pagina del browser e' stata ricaricata il menu non c'e' piu' e va rimesso
    js("window.__rbCk&&window.__rbCk.show()");
    try { sp.browser.setVisible(true); sp.browser.setFocused(true); } catch (e) { }
    S.aperto = true; S.libero = false; S.hT = 0;
    S.mostrato = false; S.apriT = Date.now(); S.riprova = 0;
  }
  // il menu risponde "mostrato" appena e' sullo schermo; se non risponde lo rimetto da capo una volta, poi lo scrivo nel registro
  function controllaApertura(now) {
    if (!S.aperto || S.mostrato || !S.apriT || now - S.apriT < 1500) return;
    if (!S.riprova) {
      S.riprova = 1; S.apriT = now;
      dbg("il menu non ha risposto nel browser: lo rimetto da capo");
      js("try{window.__rbCk&&window.__rbCk.hide();}catch(e){} var x=document.getElementById('rbCk'); if(x&&x.parentNode)x.parentNode.removeChild(x); window.__rbCk=undefined;");
      libreria(true); js("window.__rbCk&&window.__rbCk.show()");
      try { sp.browser.setVisible(true); sp.browser.setFocused(true); } catch (e) { }
      return;
    }
    S.apriT = 0;
    dbg("il menu non si apre nel browser nemmeno al secondo tentativo");
    nota("Creation Kit: il menu non si apre. Premi Esc, poi F2 (mostra l'interfaccia) e di nuovo " + D.info.tasto + ".");
  }
  function chiudi() {
    salvaSeServe();
    js("window.__rbCk&&window.__rbCk.hide()");
    if (S.aperto) { try { sp.browser.setFocused(false); } catch (e) { } }
    S.aperto = false; S.libero = false;
  }
  function esegui(m) {
    var op = m.op, r;
    if (op === "chiudi") { chiudi(); return; }
    if (op === "mostrato") { S.mostrato = true; if ((S.nAperti = (S.nAperti || 0) + 1) <= 30) dbg("menu aperto" + (S.riprova ? " (al secondo tentativo)" : "")); return; }
    if (op === "anteprima") { anteprima(m); return; }
    if (op === "salva") { salva(m); return; }
    if (op === "volo") { volo(!S.volo); return; }
    if (op === "libero") { libera(false); return; }
    if (op === "mirino") { if (!mirino()) stato("Il mirino non punta un oggetto selezionabile (edifici e rocce non hanno il mirino): usa 'Davanti a me' o 'Vicini'."); return; }
    if (op === "davanti") { if (!davanti()) stato("Davanti a te non trovo oggetti (entro 4000 unità, nella cella dove sei)."); return; }
    if (op === "vicini") { vicini(Number(m.raggio) || D.raggio); return; }
    if (op === "scegli") { scegliId(Number(m.id), Number(m.base) || 0); return; }
    if (op === "evidenzia") { r = selRef(); if (!r) { stato("L'oggetto non è caricato vicino a te."); return; } lampeggia(r, 6); return; }
    if (op === "appoggia") { appoggia(); return; }
    if (op === "quiDavanti") {
      if (!S.sel) return; r = selRef();
      var t = r ? trasfArr(trasf(r)) : null; if (!t) { stato("L'oggetto non è caricato vicino a te: usa 'Vai' dall'elenco delle modifiche."); return; }
      var qid = S.sel.id;
      davantiAlSuolo(function (pos) {
        if (!S.sel || S.sel.id !== qid) return;
        var nt = { pos: pos, rot: t.rot, scala: t.scala };
        anteprima(nt); salva(nt);
        var rq = selRef();
        ui({ tipo: "locale", sel: Object.assign({}, S.sel, rq ? infoLocale(rq) : {}, { id: S.sel.id }) });
      });
      return;
    }
    if (op === "duplica") {
      if (!S.sel) return; r = selRef();
      if (!r) { stato("L'oggetto non è caricato vicino a te."); return; }
      salvaSeServe();
      var pl = giocatore(), f = avanti(pl), t2 = trasfArr(trasf(r)), b = 0; try { b = r.getBaseObject().getFormID(); } catch (e) { }
      manda({ op: "duplica", id: S.sel.id, base: b, pos: [arr(t2.pos[0] + f[1] * 150, 10), arr(t2.pos[1] - f[0] * 150, 10), t2.pos[2]], rot: t2.rot, scala: t2.scala });
      return;
    }
    if (op === "nascondi" || op === "mostra" || op === "elimina" || op === "ripristina") {
      if (!S.sel) return;
      // il pannello dice su quale oggetto si clicca: se nel frattempo e' cambiato (es. F8 riaperto guardando un altro
      // oggetto) non si tocca quello nuovo
      if (m.id && Number(m.id) !== S.sel.id) { stato("L'oggetto selezionato è cambiato: controlla quale è e riprova."); return; }
      salvaSeServe();
      var rr = selRef(), pr = rr ? trasfArr(trasf(rr)) : null;
      manda({ op: op, id: S.sel.id, prima: pr ? { pos: pr.pos, rot: pr.rot, scala: pr.scala, base: S.sel.base } : { base: S.sel.base } });
      return;
    }
    if (op === "piazza") {   // l'oggetto nuovo compare davanti a te, girato verso di te, con la base sul suolo
      var pl2 = giocatore(); if (!pl2) return;
      salvaSeServe();
      var rotP = [0, 0, arr(((pl2.getAngleZ() + 180) % 360 + 360) % 360, 100)], baseP = Number(m.base);
      davantiAlSuolo(function (pos, suolo) { manda({ op: "piazza", base: baseP, pos: pos, rot: rotP, scala: 1, suolo: suolo ? 1 : 0 }); });
      return;
    }
    if (op === "annulla") salvaSeServe();
    manda(m);   // apri, cerca, modifiche, annulla, vai, catalogo_rifai: le fa il server
  }
  function daServer(u) {
    if (!u) return;
    if (u.tipo === "vista" && !u.admin) { chiudi(); S.attesa = 0; return; }
    if (u.tipo === "vista" && S.attesa) { S.attesa = 0; apri(); }
    if (u.tipo === "risultati") (u.lista || []).forEach(function (x) { var nm = ""; try { var f = sp.Game.getFormEx(x[0]); nm = f ? (f.getName() || "") : ""; } catch (e) { } x[4] = nm; });
    if (u.recenti) (u.recenti || []).forEach(function (x) { var nm = ""; try { var f = sp.Game.getFormEx(x[0]); nm = f ? (f.getName() || "") : ""; } catch (e) { } x[4] = nm; });
    if (u.tipo === "selezione" || u.tipo === "piazzato") {
      var o = u.ogg;
      if (o) {
        if (!S.sel || S.sel.id !== o.id) { S.sel = { id: o.id, base: o.base, nome: "" }; S.inizio = null; }
        if (!S.sel.nome) { try { var fb = sp.Game.getFormEx(o.base); S.sel.nome = fb ? (fb.getName() || "") : ""; } catch (e) { } }
        u.ogg.nome = S.sel.nome;
        var r = selRef(); var carico = false; try { carico = r && r.is3DLoaded(); } catch (e) { }
        if (r && carico) { u.locale = infoLocale(r); if (!S.inizio) S.inizio = { pos: u.locale.pos, rot: u.locale.rot, scala: u.locale.scala }; }
      }
    }
    if ((u.tipo === "piazzato" || u.ricreato) && u.ogg) S.attendo = { id: u.ogg.id, t: Date.now(), quando: u.ricreato ? "ricreato nel punto nuovo" : "appena comparso" };
    if (u.ricreato && u.vecchio) { var vec = u.vecchio; S.diag = S.diag.filter(function (d) { return d.id !== vec; }); }   // il vecchio non c'e' piu': niente controllo su di lui
    if (u.tipo === "eliminato" && S.sel && S.sel.id === u.id) { S.sel = null; S.inizio = null; S.inModifica = null; }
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
  sp.on("menuOpen", function (e) { if (!vivo()) return; try { if (e && e.name === "Lockpicking Menu") inizioScasso(); } catch (x) { } });
  sp.on("menuClose", function (e) { if (!vivo()) return; try { if (e && e.name === "Lockpicking Menu") fineScasso(); } catch (x) { } });
  var errori = 0;
  sp.on("update", function () {
    if (!vivo()) return;
    try { aggiorna(); } catch (e) { if (errori++ < 5) dbg("errore: " + (e && e.stack || e)); }
  });
  var conn = ctx.conn ? ctx.conn() : 0;
  function scollegato() { try { return !!ctx.connesso && !ctx.connesso(); } catch (e) { return false; } }
  function aggiorna() {
    var now = Date.now();
    // dopo un ricollegamento (es. un salvataggio caricato per sbaglio, o un calo di rete) il server ha un giocatore nuovo:
    // si risaluta, cosi' rimanda tutte le modifiche alla mappa
    var c = ctx.conn ? ctx.conn() : 0;
    if (c !== conn) { conn = c; S.ciao = 0; S.avvio = now; S.attesa = 0; S.avvisato = false; if (S.aperto) chiudi(); }
    if (S.ciao < 1 && now - S.avvio > 6000) { S.ciao++; manda({ op: "ciao" }); dbg("pronto (tasto " + D.tasto + ")"); }
    // pacchetti del server
    var q = ctx.coda;
    while (q && q.length) {
      var pk = q.shift();
      try { if (pk.t === "rbCkMondo") ricevi(pk.d); else if (pk.t === "rbCkUi") daServer(pk.d.ui); else if (pk.t === "rbCkSerr") riceviSerrature(pk.d); } catch (x) { if (errori++ < 5) dbg("pacchetto: " + x); }
    }
    // tasto del menu (quando il menu e' aperto il tasto lo legge il browser)
    var giu = premuto(D.tasto);
    if (giu && !S.giu && !S.aperto && !occupato() && now - S.attesa > 1500 && scollegato()) {
      nota("Creation Kit: non sei collegato al server. Se hai caricato un salvataggio, chiudi Skyrim e rientra dal launcher.");
    } else if (giu && !S.giu && !S.aperto && !occupato() && now - S.attesa > 1500) {
      S.attesa = now; S.avvisato = false;
      manda({ op: "apri" });
      dbg("tasto premuto: chiedo il menu al server");
      // quello che guardi diventa subito l'oggetto da modificare, senza farlo lampeggiare (sembrava che sparisse solo a guardarlo)
      try { if (!mirino(true)) davanti(true); } catch (e) { dbg("selezione: " + (e && e.stack || e)); }
    }
    if (giu && !S.giu && S.aperto && S.libero && !occupato()) {   // torna nel menu (che era rimasto aperto)
      S.libero = false;
      try { sp.browser.setFocused(true); } catch (e) { }
      try { if (!mirino(true)) davanti(true); } catch (e) { }
    }
    S.giu = giu;
    if (S.attesa && !S.avvisato && now - S.attesa > 5000) {
      S.avvisato = true; S.attesa = 0;
      nota("Creation Kit: il server non risponde. Il Creation Kit non è caricato nel mondo (vedi creation-kit-log.txt).");
      dbg("F8 premuto ma nessuna risposta dal server in 5 secondi");
    }
    if (S.aperto && !S.libero) {
      var foc = true; try { foc = sp.browser.isFocused(); } catch (e) { }
      if (!foc && now - S.apriT < 1000) { try { sp.browser.setFocused(true); } catch (e) { } }   // appena aperto: il gioco a volte lo toglie un attimo
      else if (!foc) { dbg("menu chiuso: il gioco gli ha tolto il fuoco (Esc o un'altra finestra)"); chiudi(); }
    }
    controllaApertura(now);
    while (S.coda.length) { try { esegui(S.coda.shift()); } catch (e) { stato("Errore: " + e); } }
    // il menu ha bisogno di sapere dove guardi (per "avanti" e "destra" quando sposti un oggetto)
    if (S.aperto && now - S.hT > 250) {
      S.hT = now;
      var pl = giocatore();
      if (pl) { var h = Math.round(pl.getAngleZ()); if (h !== S.h) { S.h = h; ui({ tipo: "gioco", h: h }); } }
    }
    // oggetto appena aggiunto: appena compare nel gioco diventa quello selezionato
    if (S.attendo) {
      var ra = refDi(S.attendo.id, true), carico = false; try { carico = ra && ra.is3DLoaded(); } catch (e) { }
      if (carico) { diagnosiDopo(S.attendo.id, 1500, S.attendo.quando || "appena comparso"); S.attendo = null; scegliRef(ra, true); }
      else if (now - S.attendo.t > 10000) { S.attendo = null; stato("L'oggetto è stato aggiunto ma non lo vedo ancora: selezionalo da 'Vicini'."); }
    }
    if (S.misure.length) misureAvanti(now);
    if (S.scasso) contaGrimaldelli();
    serrature(now);
    tastoSerratura(now);
    ridisegni(now);
    if (S.diag.length) diagnosiAvanti(now);
    fantasmi(now);
    rinfrescaAvanti(now);
    if (S.lampeggia && now - S.lampeggia.t > 220) {
      var L = S.lampeggia, lr = refLocale(L.loc); L.t = now;
      if (!lr) S.lampeggia = null;
      else {
        try { if (L.n % 2 === 0) lr.disable(false); else lr.enable(false); } catch (e) { }
        if (--L.n <= 0) { try { if (L.eraOff) lr.disable(false); else lr.enable(false); } catch (e) { } S.lampeggia = null; }
      }
    }
    if (now - (S.giroT || 0) >= 100) { S.giroT = now; giro(); }
  }
}


// ------------------------------------------------------------------ il menu (gira nel browser del gioco)
function browserLib(INFO) {
  var W = window, doc = document, d = null, tab = "modifica";
  var V = { vista: null, sel: null, ogg: null, vicini: [], ris: null, mod: null, filtro: "", raggio: INFO.raggio, cat: "", gr: "", q: "", msg: "", annullabili: 0, recenti: [], h: 0, volo: false, vel: 1 };
  // T = posizione/rotazione/scala dell'oggetto mentre lo modifichi (la verita' e' nel menu finche' stai lavorando)
  var T = null, cambiato = 0, daSalvare = false, inviatoT = 0, daInviare = false, ult = Date.now();
  var K = {}, ST = {};   // tasti premuti, levette trascinate
  function send(o) { try { W.skyrimPlatform.sendMessage("rbCk", JSON.stringify(o)); } catch (e) { } }
  function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function hx(n) { return (Number(n) >>> 0).toString(16); }
  function r1(v) { return Math.round(v * 10) / 10; }
  var TIPI = { STAT: "struttura", MSTT: "struttura mobile", FURN: "arredo", CONT: "contenitore", LIGH: "luce", ACTI: "attivatore", DOOR: "porta", FLOR: "pianta", TREE: "albero", MISC: "oggetto", WEAP: "arma", ARMO: "armatura", BOOK: "libro", ALCH: "pozione", INGR: "ingrediente" };
  function tipo(t) { return TIPI[t] || t || ""; }
  function nome3(gioco, it, ed) { return gioco || it || ed || ""; }
  function css() {
    if (doc.getElementById("rbCkCss")) return;
    var s = doc.createElement("style"); s.id = "rbCkCss";
    s.textContent =
      "#rbCk{position:fixed;right:12px;top:12px;bottom:12px;width:470px;display:flex;flex-direction:column;z-index:100001;font:15px Georgia,serif;color:#e9f1f2;background:rgba(10,18,22,0.93);border:2px solid #5fa8b0;border-radius:10px;box-shadow:0 0 24px #000;user-select:none}" +
      "#rbCk h1{margin:0;padding:8px 10px;font-size:19px;border-bottom:1px solid #2c4a50;display:flex;align-items:center;gap:6px}" +
      "#rbCk .tabs{display:flex;gap:3px;padding:6px 8px 0}#rbCk .tabs button{flex:1;font-size:14px;padding:9px 2px}" +
      "#rbCk .corpo{overflow-y:auto;padding:10px 12px;flex:1}#rbCk .stato{padding:6px 12px;border-top:1px solid #2c4a50;min-height:18px;color:#9fe0e6;font-size:13px}" +
      "#rbCk button{font:14px Georgia,serif;color:#e9f1f2;background:#173238;border:1px solid #5fa8b0;border-radius:5px;padding:8px 12px;cursor:pointer;min-height:34px}#rbCk button:hover{background:#21505a}#rbCk button.on{background:#2f7480}#rbCk button.rosso{border-color:#c0614f;background:#3d1d17}#rbCk button.rosso:hover{background:#5a2a20}#rbCk button:disabled{opacity:.4;cursor:default}" +
      "#rbCk input,#rbCk select{font:13px Georgia,serif;color:#e9f1f2;background:#061014;border:1px solid #3e7077;border-radius:4px;padding:4px;user-select:text}" +
      "#rbCk .pic{color:#93adb0;font-size:12px}#rbCk .riga{display:flex;gap:6px;align-items:center;margin:7px 0;flex-wrap:wrap}" +
      "#rbCk .box{border:1px solid #2c4a50;border-radius:6px;padding:8px 10px;margin-bottom:10px;background:rgba(255,255,255,0.02)}#rbCk .box h2{margin:0 0 6px;font-size:15px;color:#9fe0e6}" +
      "#rbCk .lista{max-height:52vh;overflow-y:auto;border:1px solid #2c4a50;margin-top:6px}" +
      "#rbCk .ogg{display:flex;justify-content:space-between;gap:8px;padding:9px 10px;cursor:pointer;border-bottom:1px solid #12262b}#rbCk .ogg:hover{background:#173238}#rbCk .ogg.sel{background:#21505a}" +
      "#rbCk .tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:8px;background:#21505a;margin-left:6px}#rbCk .tag.n{background:#2d5a2a}#rbCk .tag.h{background:#5a2a20}" +
      "#rbCk table{width:100%;border-collapse:collapse}#rbCk td{padding:4px 3px;border-bottom:1px solid #12262b;vertical-align:top}" +
      "#rbCk .ed{display:flex;gap:12px;align-items:flex-start;justify-content:center;margin:6px 0}" +
      "#rbCk .lev{position:relative;background:#061014;border:1px solid #3e7077;border-radius:8px;cursor:grab;touch-action:none}#rbCk .lev:active{cursor:grabbing}" +
      "#rbCk .pomo{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#5fa8b0;box-shadow:0 0 8px #5fa8b0;pointer-events:none}" +
      "#rbCk .lev .et{position:absolute;font-size:11px;color:#93adb0;pointer-events:none}" +
      "#rbCk .barra{width:100%;height:46px;margin:2px 0 8px}#rbCk .barra .pomo{width:32px;height:32px;margin:-16px 0 0 -16px}" +
      "#rbCkPunt{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #000,0 0 6px #000;z-index:100010;pointer-events:none;display:none}#rbCkPunt:after{content:'';position:absolute;left:8px;top:8px;width:6px;height:6px;border-radius:50%;background:#ffde59;box-shadow:0 0 0 1px #000}" +
      "#rbCk .val{display:grid;grid-template-columns:60px repeat(3,1fr);gap:4px 6px;align-items:center;font-size:13px}#rbCk .val input{width:100%;box-sizing:border-box}" +
      "#rbCk details summary{cursor:pointer;color:#9fe0e6;font-size:13px;margin-top:6px}" +
      "#rbCk kbd{display:inline-block;font:12px Consolas,monospace;background:#173238;border:1px solid #3e7077;border-radius:3px;padding:0 4px;margin:0 1px}" +
      "#rbCk .nome{font-size:18px;line-height:1.2}";
    doc.head.appendChild(s);
  }
  // ---------------------------------------------------------------- parti del menu
  function testa() {
    return "<h1><span>Creation Kit</span><span style='flex:1'></span>" +
      "<button data-op='volo' class='" + (V.volo ? "on" : "") + "' title='Ti stacchi dal personaggio: passi attraverso muri e terreno'>✈ Volo" + (V.volo ? " ON" : "") + "</button>" +
      "<button data-op='libero' title='Il menu resta aperto e torni a muoverti. " + esc(INFO.tasto) + " per tornare qui'>🚶 Muoviti</button>" +
      "<button data-op='annulla' " + (V.annullabili ? "" : "disabled") + " title='Annulla la tua ultima modifica'>↶" + (V.annullabili ? " " + V.annullabili : "") + "</button>" +
      "<button data-op='chiudi' title='" + esc(INFO.tasto) + " o Esc'>✕</button></h1>";
  }
  function nomeSel() {
    var o = V.ogg || {}, s = V.sel || {};
    return nome3(s.nome || o.nome, o.it, o.ed) || ("oggetto " + hx(s.id || o.id));
  }
  function levetta(id, w, h, et, assi) { return "<div class='lev' id='" + id + "' data-lev='" + id + "' data-assi='" + (assi || "xy") + "' style='width:" + w + "px;height:" + h + "px'>" + (et || "") + "<div class='pomo'></div></div>"; }
  function barra(id, sx, dx, titolo) {
    return "<div class='pic' style='display:flex;justify-content:space-between'><span>◀ " + sx + "</span><b style='color:#cfe3e5'>" + titolo + "</b><span>" + dx + " ▶</span></div>" +
      "<div class='lev barra' id='" + id + "' data-lev='" + id + "' data-assi='x'><div class='pomo'></div></div>";
  }
  function scalaSlider(s) { var a = Math.log(INFO.scalaMin) / Math.LN10, b = Math.log(INFO.scalaMax) / Math.LN10; return Math.round(((Math.log(s) / Math.LN10) - a) / (b - a) * 1000); }
  function sliderScala(v) { var a = Math.log(INFO.scalaMin) / Math.LN10, b = Math.log(INFO.scalaMax) / Math.LN10; return Math.round(Math.pow(10, a + (b - a) * v / 1000) * 100) / 100; }
  function editor() {
    var x = "<div class='box'><h2>Sposta · gira · ridimensiona</h2>";
    x += "<div class='ed'><div style='text-align:center'>" + levetta("rbLevMuovi", 160, 160,
      "<span class='et' style='top:3px;left:50%;transform:translateX(-50%)'>avanti</span><span class='et' style='bottom:3px;left:50%;transform:translateX(-50%)'>indietro</span><span class='et' style='left:4px;top:50%;transform:translateY(-50%)'>sin.</span><span class='et' style='right:4px;top:50%;transform:translateY(-50%)'>des.</span>") +
      "<div class='pic'>trascina: sposta<br>(rispetto a dove guardi)</div></div>";
    x += "<div style='text-align:center'>" + levetta("rbLevSu", 64, 160, "<span class='et' style='top:3px;left:50%;transform:translateX(-50%)'>su</span><span class='et' style='bottom:3px;left:50%;transform:translateX(-50%)'>giù</span>", "y") + "<div class='pic'>altezza</div></div></div>";
    x += barra("rbLevGira", "sinistra", "destra", "Gira") + barra("rbLevIncA", "indietro", "avanti", "Inclina avanti/indietro") + barra("rbLevIncL", "sinistra", "destra", "Inclina di lato");
    x += "<div class='riga'><b style='min-width:52px'>Scala</b><input type='range' id='rbCkScala' min='0' max='1000' value='" + scalaSlider(T.scala) + "' style='flex:1'><span id='rbCkScalaV' style='min-width:42px;text-align:right'>" + T.scala + "</span><button data-op='scala1' title='Grandezza normale'>1</button></div>";
    x += "<div class='riga'><span class='pic'>Velocità:</span>" + [[0.25, "lenta"], [1, "normale"], [4, "veloce"]].map(function (v) { return "<button data-vel='" + v[0] + "' class='" + (V.vel === v[0] ? "on" : "") + "'>" + v[1] + "</button>"; }).join("") +
      "<span style='flex:1'></span><button data-op='raddrizza' title='Toglie le inclinazioni'>Raddrizza</button></div>";
    x += "<details><summary>Valori esatti</summary><div class='val' style='margin-top:6px'><span></span><span class='pic'>X (est)</span><span class='pic'>Y (nord)</span><span class='pic'>Z (alto)</span><span>Posizione</span>" +
      [0, 1, 2].map(function (i) { return "<input id='rbCkP" + i + "' value='" + r1(T.pos[i]) + "'>"; }).join("") + "<span>Rotazione</span>" +
      [0, 1, 2].map(function (i) { return "<input id='rbCkR" + i + "' value='" + r1(T.rot[i]) + "'>"; }).join("") + "</div></details>";
    x += "<div class='pic' style='margin-top:6px'>Da tastiera: <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> sposta · <kbd>PagSu</kbd><kbd>PagGiù</kbd> su/giù · <kbd>Q</kbd><kbd>E</kbd> gira · <kbd>R</kbd><kbd>F</kbd> <kbd>Z</kbd><kbd>C</kbd> inclina · <kbd>+</kbd><kbd>−</kbd> scala · <kbd>Maiusc</kbd> piano · <kbd>G</kbd> appoggia al suolo. Si salva da solo per tutti.</div>";
    return x + "</div>";
  }
  function modifica() {
    var s = V.sel, o = V.ogg;
    var h = "<div class='box'>";
    if (!s && !o) {
      h += "<h2>Nessun oggetto selezionato</h2><div class='pic'>Guarda un oggetto e premi " + esc(INFO.tasto) + ", oppure:</div>";
      return h + "<div class='riga'><button data-op='mirino'>🎯 Quello che ho nel mirino</button><button data-op='davanti'>👁 Quello che ho davanti</button><button data-tab='vicini'>📋 Scegli dagli oggetti vicini</button></div></div>";
    }
    var id = (s && s.id) || (o && o.id), nuovo = (Number(id) >>> 0) >= 0xff000000;
    h += "<div class='nome'><b>" + esc(nomeSel()) + "</b>" + (nuovo ? "<span class='tag n'>aggiunto da voi</span>" : "<span class='tag'>della mappa</span>") +
      (o && o.nascosto ? "<span class='tag h'>nascosto</span>" : o && o.modificato && !nuovo ? "<span class='tag'>modificato</span>" : "") + "</div>";
    var sotto = [];
    if (o && o.it && o.it !== nomeSel()) sotto.push(o.it);
    if (o && o.tipo) sotto.push(tipo(o.tipo));
    if (s && s.dist !== undefined) sotto.push("a " + s.dist + " unità da te");
    h += "<div class='pic'>" + esc(sotto.join(" · ")) + "</div><div class='pic' style='font-size:11px'>" + esc(o && o.ed || "") + " · rif. " + hx(id) + " · base " + hx((o && o.base) || (s && s.base) || 0) + "</div>";
    h += "<div class='riga'><button data-op='mirino'>🎯 Mirino</button><button data-op='davanti'>👁 Davanti a me</button><button data-tab='vicini'>📋 Vicini</button><button data-op='evidenzia'>✨ Lampeggia</button></div></div>";
    if (T) h += editor();
    else h += "<div class='box pic'>L'oggetto non è caricato vicino a te: vai lì con 'Vai' nella scheda Modifiche, poi selezionalo.</div>";
    h += "<div class='box'><div class='riga' style='margin:0'><button data-op='appoggia' title='Tasto G'>⬇ Appoggia al suolo</button><button data-op='quiDavanti'>⤵ Mettilo davanti a me</button><button data-op='duplica'>⧉ Duplica</button>" +
      (o && o.nascosto ? "<button data-op='mostra'>Mostra di nuovo</button>" : "<button data-op='nascondi'>Nascondi</button>") +
      (nuovo ? "<button data-op='elimina' class='rosso'>Elimina</button>" : "") +
      (!nuovo && o && o.modificato ? "<button data-op='ripristina'>Rimetti com'era</button>" : "") + "</div></div>";
    if (o && (o.tipo === "DOOR" || o.tipo === "CONT" || o.serr)) h += serratura(o);
    return h;
  }
  // ---------------------------------------------------------------- serratura: proprietario, chiave, scasso
  var LIVELLI = [[0, "Principiante"], [25, "Apprendista"], [50, "Adepto"], [75, "Esperto"], [100, "Maestro"]];
  function opzGiocatori(gi, sel) { return gi.map(function (p) { return "<option value='" + p[0] + "'" + (p[0] === sel ? " selected" : "") + ">" + esc(p[1]) + " (" + p[0] + ")</option>"; }).join(""); }
  function serratura(o) {
    var sr = o.serr, gi = o.giocatori || [];
    var h = "<div class='box' id='rbCkSerr'><h2>🔒 Serratura</h2>";
    if (sr) {
      h += "<div class='pic'>Proprietario: <b>" + esc(sr.prop ? sr.prop.nome : "?") + "</b> · chiave: «" + esc(sr.chiave) + "»</div>";
      h += "<div class='pic'>" + (sr.chiusa ? "<span class='tag h'>chiusa a chiave</span>" : "<span class='tag'>aperta</span>") + " " +
        (sr.scass ? "si può scassinare (" + esc(sr.livNome) + ")" : "solo con la chiave") + (sr.scassinataFino ? " · <b>scassinata adesso</b>" : "") + "</div>";
    } else h += "<div class='pic'>Nessuna serratura: chiunque lo apre. Scegli il proprietario: la chiave gli arriva nell'inventario e apre solo questo.</div>";
    var propSel = sr && sr.prop ? sr.prop.pid : null, opz = opzGiocatori(gi, propSel);
    if (sr && sr.prop && !gi.some(function (p) { return p[0] === sr.prop.pid; })) opz = "<option value='" + sr.prop.pid + "' selected>" + esc(sr.prop.nome) + " (non collegato)</option>" + opz;
    h += "<div class='riga'><b style='min-width:92px'>Proprietario</b><select id='rbSerProp'>" + (sr ? "" : "<option value=''>— scegli un giocatore —</option>") + opz + "</select></div>";
    h += "<div class='riga'><b style='min-width:92px'>Nome</b><input id='rbSerNome' maxlength='60' placeholder='es. Casa di Mario' value='" + esc(sr ? sr.etichetta : (o.it || "")) + "' style='flex:1'></div>";
    h += "<div class='riga'><label><input type='checkbox' id='rbSerChiusa'" + (!sr || sr.chiusa ? " checked" : "") + "> Chiusa a chiave</label>" +
      "<label style='margin-left:14px'><input type='checkbox' id='rbSerScass'" + (!sr || sr.scass ? " checked" : "") + "> Si può scassinare</label></div>";
    var liv = sr ? sr.livello : 50;
    h += "<div class='riga'><b style='min-width:92px'>Difficoltà</b><select id='rbSerLiv'>" + LIVELLI.map(function (l) { return "<option value='" + l[0] + "'" + (l[0] === liv ? " selected" : "") + ">" + l[1] + "</option>"; }).join("") + "</select><span class='pic'>dello scasso</span></div>";
    h += "<div class='riga'><button data-op='serrSalva'>" + (sr ? "💾 Salva la serratura" : "🔒 Metti la serratura e dai la chiave") + "</button>" +
      (sr ? "<button data-op='serrTogli' class='rosso'>Togli serratura</button>" : "") + "</div>";
    if (sr) h += "<div class='riga'><button data-op='serrChiave'>🔑 Dai una copia della chiave a</button><select id='rbSerCopia'>" + opzGiocatori(gi, null) + "</select></div>";
    h += "<div class='pic'>Se cambi proprietario la serratura cambia: le chiavi vecchie non aprono più. Chi ha la chiave la chiude o la apre guardandola e premendo <kbd>" + esc(INFO.tastoSerr || "L") + "</kbd>.</div>";
    return h + "</div>";
  }
  function serrClic(op) {
    var o = V.ogg || {}, id = (V.sel && V.sel.id) || o.id, base = o.base || (V.sel && V.sel.base) || 0;
    if (!id) return;
    if (op === "serrSalva") {
      var p = val("rbSerProp"); if (!p) { stato("Scegli prima il proprietario."); return; }
      var ch = doc.getElementById("rbSerChiusa"), sc = doc.getElementById("rbSerScass");
      send({ op: "serratura", id: id, base: base, prop: Number(p), etichetta: val("rbSerNome"), chiusa: !!(ch && ch.checked), scass: !!(sc && sc.checked), livello: Number(val("rbSerLiv")) });
      stato("…"); return;
    }
    if (op === "serrChiave") { var a = val("rbSerCopia"); if (!a) { stato("Nessun giocatore collegato."); return; } send({ op: "serratura_chiave", id: id, a: Number(a) }); stato("…"); return; }
    if (op === "serrTogli") { send({ op: "serratura_togli", id: id }); stato("…"); }
  }
  function vicini() {
    return "<div class='box'><h2>Oggetti vicini <span class='pic'>(clicca per modificarlo)</span></h2><div class='riga'>Entro <select id='rbCkRaggio'>" +
      [500, 1500, 3000, 6000].map(function (r) { return "<option value='" + r + "'" + (V.raggio === r ? " selected" : "") + ">" + r + "</option>"; }).join("") +
      "</select> unità <button data-op='vicini'>Aggiorna</button></div><input id='rbCkFiltro' placeholder='Filtra per nome (es. tavolo, muro, barile)…' value='" + esc(V.filtro) + "' style='width:100%;box-sizing:border-box'><div class='lista' id='rbCkVicini'></div></div>";
  }
  function listaVicini() {
    var el = doc.getElementById("rbCkVicini"); if (!el) return;
    var q = V.filtro.toLowerCase(), out = "", selId = V.sel && V.sel.id;
    V.vicini.forEach(function (x) {
      var nome = nome3(x[3], x[7], x[4]) || ("base " + hx(x[1]));
      if (q && (nome + " " + (x[7] || "") + " " + (x[4] || "")).toLowerCase().indexOf(q) < 0) return;
      out += "<div class='ogg" + (x[0] === selId ? " sel" : "") + "' data-scegli='" + x[0] + "' data-base='" + x[1] + "'><span>" + esc(nome) + (x[6] ? "<span class='tag" + (x[6] === "nuovo" ? " n" : x[6] === "nascosto" ? " h" : "") + "'>" + esc(x[6]) + "</span>" : "") +
        (x[7] && x[7] !== nome ? "<div class='pic'>" + esc(x[7]) + "</div>" : "") + "</span><span class='pic' style='white-space:nowrap'>" + esc(tipo(x[5])) + " · " + x[2] + " u</span></div>";
    });
    el.innerHTML = out || "<div class='ogg pic'>" + (V.vicini.length ? "Nessun oggetto con questo nome." : "Premi 'Aggiorna'.") + "</div>";
  }
  function aggiungi() {
    var v = V.vista || { cat: [] }, h = "";
    if (V.recenti && V.recenti.length) {
      h += "<div class='box'><h2>Usati di recente</h2><div class='riga'>";
      V.recenti.forEach(function (x) { h += "<button data-piazza='" + x[0] + "'>" + esc(nome3(x[4], x[5], x[2]) || hx(x[0])) + "</button>"; });
      h += "</div></div>";
    }
    h += "<div class='box'><h2>Catalogo <span class='pic'>(" + (v.totCatalogo || 0) + " oggetti di Skyrim e DLC)</span></h2><div class='riga'><select id='rbCkCat' style='flex:1'><option value=''>Tutte le categorie</option>";
    (v.cat || []).forEach(function (c) { h += "<option value='" + esc(c.id) + "'" + (V.cat === c.id ? " selected" : "") + ">" + esc(c.nome) + " (" + c.n + ")</option>"; });
    h += "</select><select id='rbCkGr' style='flex:1'><option value=''>Tutti i gruppi</option>";
    var cc = (v.cat || []).filter(function (c) { return c.id === V.cat; })[0];
    if (cc) cc.gruppi.forEach(function (g) { h += "<option value='" + esc(g[0]) + "'" + (V.gr === g[0] ? " selected" : "") + ">" + esc(g[0]) + " (" + g[1] + ")</option>"; });
    h += "</select></div><div class='riga'><input id='rbCkQ' placeholder='Cerca (es. tavolo, sedia, letto, barile, muro…)' value='" + esc(V.q) + "' style='flex:1'><button data-op='cerca'>Cerca</button></div>";
    h += "<div class='pic'>Clicca un oggetto: compare davanti a te ed è subito pronto da sistemare.</div><div class='lista' id='rbCkRis'></div></div>";
    return h;
  }
  function listaRis() {
    var el = doc.getElementById("rbCkRis"); if (!el) return;
    var r = V.ris;
    if (!r) { el.innerHTML = "<div class='ogg pic'>Scegli una categoria o scrivi cosa cerchi.</div>"; return; }
    var out = "";
    r.lista.forEach(function (x) {
      var nome = nome3(x[4], x[5], x[2]) || hx(x[0]);
      out += "<div class='ogg' data-piazza='" + x[0] + "'><span>" + esc(nome) + (x[5] && x[5] !== nome ? "<div class='pic'>" + esc(x[5]) + "</div>" : "") + "</span><span class='pic' style='text-align:right'>" + esc(tipo(x[1])) + "<br><span style='font-size:10px'>" + esc(x[2] || "") + "</span></span></div>";
    });
    if (r.da + r.lista.length < r.tot) out += "<div class='ogg' data-op='altri'><b>Altri risultati… (" + (r.tot - r.da - r.lista.length) + ")</b></div>";
    el.innerHTML = (r.tot ? "<div class='ogg pic'>" + r.tot + " oggetti" + (r.da ? " (da " + (r.da + 1) + ")" : "") + "</div>" : "") + (out || "<div class='ogg pic'>Nessun oggetto trovato.</div>");
  }
  function modifiche() {
    var m = V.mod, h = "<div class='box'><h2>Modifiche fatte</h2><div class='riga'><button data-op='modVicine'" + (m && !m.tutte ? " class='on'" : "") + ">Vicino a me</button><button data-op='modTutte'" + (m && m.tutte ? " class='on'" : "") + ">Tutte</button><span class='pic'>" + (m ? m.tot + " nel mondo" : "") + "</span></div>";
    if (!m) return h + "<div class='pic'>Caricamento…</div></div>";
    h += "<table>";
    m.lista.forEach(function (x) {
      var nuovo = (Number(x.id) >>> 0) >= 0xff000000;
      h += "<tr><td>" + esc(nome3("", x.it, x.ed) || hx(x.id)) + (nuovo ? "<span class='tag n'>aggiunto</span>" : x.nascosto ? "<span class='tag h'>nascosto</span>" : "<span class='tag'>spostato</span>") +
        "<div class='pic'>" + esc(tipo(x.tipo)) + " · " + (x.d >= 0 ? x.d + " u da te" : "altrove") + (x.autore ? " · " + esc(x.autore) : "") + "</div></td><td style='text-align:right;white-space:nowrap'>" +
        "<button data-scegli='" + x.id + "'>Modifica</button> <button data-vai='" + x.id + "'>Vai</button></td></tr>";
    });
    return h + "</table>" + (m.lista.length ? "" : "<div class='pic'>Nessuna modifica qui.</div>") + "</div>";
  }
  function aiuto() {
    return "<div class='box'><h2>Come si usa</h2><ol style='margin:4px 0 0 18px;padding:0;line-height:1.5'>" +
      "<li><b>Modificare:</b> guarda un oggetto e premi " + esc(INFO.tasto) + ": il menu si apre con quell'oggetto già pronto. Trascina le levette (o usa la tastiera): l'oggetto si muove subito e <b>si salva da solo</b> per tutti.</li>" +
      "<li><b>Scegliere un altro oggetto:</b> 🎯 Mirino, 👁 Davanti a me, oppure la scheda <i>Vicini</i>.</li>" +
      "<li><b>Aggiungere:</b> scheda <i>Aggiungi</i>, clicca un oggetto: compare davanti a te ed è già selezionato.</li>" +
      "<li><b>Togliere:</b> <i>Nascondi</i> (oggetti della mappa) o <i>Elimina</i> (quelli aggiunti da voi). <i>Rimetti com'era</i> riporta un oggetto della mappa all'originale.</li>" +
      "<li><b>✈ Volo:</b> ti stacchi dal personaggio: diventa trasparente, passi attraverso muri e terreno e vai veloce. Ti muovi normalmente (WASD, mouse); premi " + esc(INFO.tasto) + " per tornare al menu. Ripremi ✈ per spegnerlo.</li>" +
      "<li><b>🚶 Muoviti:</b> il menu resta aperto e torni a muoverti; " + esc(INFO.tasto) + " per tornare al menu.</li>" +
      "<li><b>↶</b> annulla le tue ultime modifiche, una alla volta.</li></ol></div>" +
      "<div class='box'><h2>Tastiera (con il menu attivo)</h2><table>" +
      [["↑ ↓ ← →", "sposta avanti, indietro, a sinistra, a destra (rispetto a dove guardi)"], ["PagSu / PagGiù", "su / giù"], ["Q / E", "gira"], ["R / F", "inclina avanti / indietro"], ["Z / C", "inclina di lato"], ["+ / −", "più grande / più piccolo"], ["Maiusc", "tienilo premuto per andare piano"], ["G", "appoggia al suolo"], [INFO.tasto + " o Esc", "chiude il menu"]]
        .map(function (r) { return "<tr><td style='white-space:nowrap'><b>" + esc(r[0]) + "</b></td><td>" + esc(r[1]) + "</td></tr>"; }).join("") + "</table></div>" +
      "<div class='box'><h2>Da sapere</h2><div class='pic' style='font-size:13px;line-height:1.5'>Gli oggetti della mappa non si cancellano dal file del gioco: si nascondono. Montagne, terreno e acqua non sono oggetti e non si possono selezionare. I nomi in italiano sono tradotti dal nome tecnico del gioco. Il catalogo viene letto dai file di Skyrim del server: <button data-op='catalogo_rifai'>Rileggi il catalogo</button></div></div>";
  }
  function disegna() {
    if (!d) return;
    var tabs = [["modifica", "Modifica"], ["aggiungi", "Aggiungi"], ["vicini", "Vicini"], ["modifiche", "Modifiche"], ["aiuto", "Aiuto"]];
    var x = testa() + "<div class='tabs'>";
    tabs.forEach(function (t) { x += "<button data-tab='" + t[0] + "' class='" + (tab === t[0] ? "on" : "") + "'>" + t[1] + "</button>"; });
    x += "</div><div class='corpo'>" + (tab === "modifica" ? modifica() : tab === "aggiungi" ? aggiungi() : tab === "vicini" ? vicini() : tab === "modifiche" ? modifiche() : aiuto()) + "</div><div class='stato' id='rbCkStato'>" + esc(V.msg) + "</div>";
    var foc = doc.activeElement && doc.activeElement.id, posC = foc && doc.activeElement.selectionStart;
    var aperti = !!(d.querySelector && d.querySelector("details[open]"));
    var sc = d.querySelector && d.querySelector(".corpo"), scT = sc ? sc.scrollTop : 0;
    d.innerHTML = x;
    if (aperti) { var de = d.querySelector("details"); if (de) de.open = true; }
    var sc2 = d.querySelector(".corpo"); if (sc2) sc2.scrollTop = scT;
    if (tab === "vicini") listaVicini();
    if (tab === "aggiungi") listaRis();
    if (foc) { var f = doc.getElementById(foc); if (f && f.tagName === "INPUT") { f.focus(); try { f.selectionStart = f.selectionEnd = posC; } catch (e) { } } }
  }
  function stato(t) { V.msg = t || ""; var s = doc.getElementById("rbCkStato"); if (s) s.textContent = V.msg; }
  function val(id) { var e = doc.getElementById(id); return e ? e.value : ""; }
  function cerca(da) { send({ op: "cerca", cat: V.cat, gr: V.gr, q: V.q, da: da || 0 }); stato("Cerco…"); }
  function vaiTab(t) {
    tab = t;
    if (tab === "modifiche") send({ op: "modifiche", tutte: !!(V.mod && V.mod.tutte) });
    if (tab === "aggiungi" && !V.ris) cerca(0);
    if (tab === "vicini") send({ op: "vicini", raggio: V.raggio });
    disegna();
  }
  // ---------------------------------------------------------------- modifica dal vivo
  function mostraValori() {   // aggiorna i numeri senza ridisegnare (non interrompe il trascinamento)
    if (!T) return;
    for (var i = 0; i < 3; i++) {
      var p = doc.getElementById("rbCkP" + i), r = doc.getElementById("rbCkR" + i);
      if (p && doc.activeElement !== p) p.value = r1(T.pos[i]);
      if (r && doc.activeElement !== r) r.value = r1(T.rot[i]);
    }
    var sv = doc.getElementById("rbCkScalaV"); if (sv) sv.textContent = T.scala;
    var sl = doc.getElementById("rbCkScala"); if (sl && doc.activeElement !== sl) sl.value = scalaSlider(T.scala);
  }
  function toccato() { cambiato = Date.now(); daSalvare = true; daInviare = true; mostraValori(); }
  function inviaAnteprima(now) {
    if (!daInviare || !T || now - inviatoT < 50) return;
    inviatoT = now; daInviare = false;
    send({ op: "anteprima", pos: T.pos.slice(), rot: T.rot.slice(), scala: T.scala });
  }
  function salvaOra() {
    if (!daSalvare || !T) return;
    daSalvare = false; daInviare = false;
    send({ op: "salva", pos: T.pos.slice(), rot: T.rot.slice(), scala: T.scala });
    stato("Salvato per tutti.");
  }
  function ang(v) { return ((v % 360) + 360) % 360; }
  function lev(id) { var l = ST[id]; return l ? l : { x: 0, y: 0 }; }
  function curva(v) { return v * Math.abs(v); }   // piccoli spostamenti della levetta = movimenti fini
  function ciclo() {
    var now = Date.now(), dt = Math.min(0.1, (now - ult) / 1000); ult = now;
    if (!d || d.style.display === "none" || !T) return;
    var piano = K.shift ? 0.25 : 1, f = V.vel * piano;
    var m = lev("rbLevMuovi"), su = lev("rbLevSu"), gi = lev("rbLevGira"), ia = lev("rbLevIncA"), il = lev("rbLevIncL");
    var av = (K[38] ? 1 : 0) - (K[40] ? 1 : 0) - curva(m.y), dx = (K[39] ? 1 : 0) - (K[37] ? 1 : 0) + curva(m.x);
    var up = (K[33] ? 1 : 0) - (K[34] ? 1 : 0) - curva(su.y);
    var rz = (K[69] ? 1 : 0) - (K[81] ? 1 : 0) + curva(gi.x), rx = (K[82] ? 1 : 0) - (K[70] ? 1 : 0) + curva(ia.x), ry = (K[67] ? 1 : 0) - (K[90] ? 1 : 0) + curva(il.x);
    var sc = (K[187] || K[107] ? 1 : 0) - (K[189] || K[109] ? 1 : 0);
    if (av || dx || up || rz || rx || ry || sc) {
      var h = V.h * Math.PI / 180, fw = [Math.sin(h), Math.cos(h)], rt = [Math.cos(h), -Math.sin(h)], v = 300 * f * dt;
      T.pos[0] += (fw[0] * av + rt[0] * dx) * v; T.pos[1] += (fw[1] * av + rt[1] * dx) * v; T.pos[2] += up * v;
      var g = 60 * f * dt;
      T.rot[0] = ang(T.rot[0] + rx * g); T.rot[1] = ang(T.rot[1] + ry * g); T.rot[2] = ang(T.rot[2] + rz * g);
      if (sc) T.scala = Math.max(INFO.scalaMin, Math.min(INFO.scalaMax, Math.round(T.scala * Math.pow(1.6, sc * f * dt) * 1000) / 1000));
      toccato();
    }
    inviaAnteprima(now);
    if (daSalvare && now - cambiato > 700 && !ST.attiva && !K.qualcuno()) salvaOra();
  }
  K.qualcuno = function () { for (var k in K) if (K[k] === true) return true; return false; };
  // levette: trascini il pomello, torna al centro quando lasci
  function levGiu(ev) {
    var t = ev.target; while (t && t !== d && !(t.dataset && t.dataset.lev)) t = t.parentNode;
    if (!t || t === d) return false;
    ST.attiva = t.dataset.lev; ST[ST.attiva] = { x: 0, y: 0 };
    levMuovi(ev); ev.preventDefault(); return true;
  }
  function levMuovi(ev) {
    if (!ST.attiva) return;
    var el = doc.getElementById(ST.attiva); if (!el) { ST.attiva = null; return; }
    var b = el.getBoundingClientRect(), rx = b.width / 2, ry = b.height / 2;
    var x = (ev.clientX - b.left - rx) / Math.max(1, rx - 12), y = (ev.clientY - b.top - ry) / Math.max(1, ry - 12);
    var assi = el.getAttribute("data-assi") || "xy";
    if (assi === "y") x = 0; if (assi === "x") y = 0;   // levetta solo su/giu' o solo destra/sinistra
    x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y));
    ST[ST.attiva] = { x: x, y: y };
    var p = el.querySelector(".pomo"); if (p) p.style.transform = "translate(" + (x * (rx - 12)) + "px," + (y * (ry - 12)) + "px)";
  }
  // puntatore disegnato dal menu nel punto esatto dove il browser riceve il mouse (quello di Skyrim puo' essere spostato)
  var punt = null, giuMouse = false, rinviato = false, selT = 0;   // selT: quando e' cambiato l'oggetto selezionato
  function puntatore(ev) {
    if (!d || d.style.display === "none") return;
    if (!punt) { punt = doc.createElement("div"); punt.id = "rbCkPunt"; doc.body.appendChild(punt); }
    punt.style.display = "block"; punt.style.transform = "translate(" + ev.clientX + "px," + ev.clientY + "px)";
  }
  function levSu() {
    if (!ST.attiva) return;
    var el = doc.getElementById(ST.attiva); if (el) { var p = el.querySelector(".pomo"); if (p) p.style.transform = ""; }
    ST[ST.attiva] = { x: 0, y: 0 }; ST.attiva = null;
  }
  // ---------------------------------------------------------------- clic, campi, tastiera
  // Pulsanti che cambiano qualcosa nel mondo: un clic doppio (o il pulsante che subito dopo diventa il suo contrario,
  // come Nascondi -> Mostra di nuovo) li faceva scattare due o tre volte. Ora: niente clic appena si apre il menu,
  // niente secondo clic di un doppio clic, e la stessa azione (o il suo contrario) non si ripete entro un secondo.
  // Nascondi, Elimina e Rimetti com'era chiedono conferma ("Sicuro? Clicca ancora").
  var AZIONI = { nascondi: "mostra", mostra: "nascondi", elimina: 1, ripristina: 1, duplica: 1, appoggia: 1, quiDavanti: 1, annulla: 1, serrSalva: 1, serrChiave: 1, serrTogli: 1 };
  var apertoT = 0, azioneT = 0, azioneOp = "";
  function clic(ev) {
    var t = ev.target;
    var ora = Date.now();
    if (ora - apertoT < 1000) return;   // riaprendo il menu il cursore e' ancora sopra il pulsante di prima
    while (t && t !== d && !(t.dataset && (t.dataset.op || t.dataset.tab || t.dataset.piazza || t.dataset.scegli || t.dataset.vai || t.dataset.vel))) t = t.parentNode;
    if (!t || t === d || t.disabled) return;
    if (ev.preventDefault) ev.preventDefault();
    var ds = t.dataset;
    if (ds.tab) { vaiTab(ds.tab); return; }
    if (ds.vel) { V.vel = Number(ds.vel); disegna(); return; }
    if (ds.piazza) { salvaOra(); send({ op: "piazza", base: Number(ds.piazza) }); stato("Aggiungo l'oggetto…"); return; }
    if (ds.scegli) { salvaOra(); send({ op: "scegli", id: Number(ds.scegli), base: Number(ds.base) || 0 }); stato("Seleziono…"); return; }
    if (ds.vai) { salvaOra(); send({ op: "vai", id: Number(ds.vai) }); stato("Ti porto lì…"); return; }
    var op = ds.op;
    if (AZIONI[op] && ((ev.detail || 1) > 1 || (ora - azioneT < 1000 && (azioneOp === op || AZIONI[op] === azioneOp)))) return;
    if (op === "scala1") { if (T) { T.scala = 1; toccato(); } return; }
    if (op === "raddrizza") { if (T) { T.rot[0] = 0; T.rot[1] = 0; toccato(); } return; }
    if (op === "altri") { cerca(V.ris.da + V.ris.lista.length); return; }
    if (op === "cerca") { V.q = val("rbCkQ"); cerca(0); return; }
    if (op === "vicini") { V.raggio = Number(val("rbCkRaggio")) || INFO.raggio; send({ op: "vicini", raggio: V.raggio }); stato("Cerco gli oggetti vicini…"); return; }
    if (op === "modVicine" || op === "modTutte") { send({ op: "modifiche", tutte: op === "modTutte" }); return; }
    var suOggetto = op === "nascondi" || op === "mostra" || op === "elimina" || op === "ripristina";
    if (suOggetto && Date.now() - selT < 800) { stato("Hai appena cambiato oggetto: controlla quale è selezionato e riprova."); return; }
    if (op === "elimina" || op === "ripristina" || op === "nascondi" || op === "serrTogli") { if (ds.conferma !== "1") { ds.conferma = "1"; t.textContent = "Sicuro? Clicca ancora"; return; } }
    if (AZIONI[op]) { azioneT = ora; azioneOp = op; }
    if (op === "serrSalva" || op === "serrChiave" || op === "serrTogli") { serrClic(op); return; }
    salvaOra();
    send(suOggetto ? { op: op, id: V.sel ? V.sel.id : 0 } : { op: op });
    if (op !== "chiudi" && op !== "volo" && op !== "libero") stato("…");
  }
  function input(ev) {
    var t = ev.target;
    if (t.id === "rbCkFiltro" && ev.type === "input") { V.filtro = t.value; listaVicini(); }
    if (t.id === "rbCkQ") V.q = t.value;
    if (t.id === "rbCkScala" && T) { T.scala = sliderScala(Number(t.value)); toccato(); }
    if (/^rbCk[PR][012]$/.test(t.id || "") && T && ev.type === "change") {
      var n = parseFloat(String(t.value).replace(",", ".")); if (!isFinite(n)) return;
      var i = Number(t.id.charAt(5));
      if (t.id.charAt(4) === "P") T.pos[i] = n; else T.rot[i] = ang(n);
      toccato();
    }
    if (ev.type === "change") {
      if (t.id === "rbCkCat") { V.cat = t.value; V.gr = ""; cerca(0); disegna(); }
      if (t.id === "rbCkGr") { V.gr = t.value; cerca(0); }
      if (t.id === "rbCkRaggio") { V.raggio = Number(t.value); send({ op: "vicini", raggio: V.raggio }); }
    }
  }
  var MOV = { 37: 1, 38: 1, 39: 1, 40: 1, 33: 1, 34: 1, 81: 1, 69: 1, 82: 1, 70: 1, 90: 1, 67: 1, 187: 1, 189: 1, 107: 1, 109: 1 };
  function scrive(ev) { var tg = ev.target && ev.target.tagName; return tg === "INPUT" && ev.target.type !== "range" || tg === "SELECT" || tg === "TEXTAREA"; }
  function giuTasto(ev) {
    if (!d || d.style.display === "none") return;
    K.shift = ev.shiftKey;
    if (ev.keyCode === INFO.js && (ev.repeat || Date.now() - apertoT < 500)) return;   // e' ancora il tasto che ha aperto il menu
    if (ev.keyCode === INFO.js || ev.keyCode === 27) { salvaOra(); send({ op: "chiudi" }); return; }
    if (ev.keyCode === 13 && ev.target && ev.target.id === "rbCkQ") { V.q = ev.target.value; cerca(0); return; }
    if (scrive(ev)) return;
    if (ev.keyCode === 71 && tab === "modifica" && T && !ev.repeat) { salvaOra(); send({ op: "appoggia" }); stato("…"); return; }   // G: appoggia al suolo
    if (MOV[ev.keyCode] && tab === "modifica" && T) { K[ev.keyCode] = true; ev.preventDefault(); }
  }
  function suTasto(ev) { K.shift = ev.shiftKey; if (MOV[ev.keyCode]) K[ev.keyCode] = false; }
  function nuovoT(l) { return l && l.pos ? { pos: l.pos.slice(), rot: l.rot.slice(), scala: Number(l.scala) || 1 } : null; }
  function staModificando(id) { return T && V.sel && V.sel.id === id && (daSalvare || ST.attiva || K.qualcuno() || Date.now() - cambiato < 1500); }
  W.__rbCk = {
    show: function () {
      css();
      if (!d) {
        d = doc.createElement("div"); d.id = "rbCk";
        // I pulsanti scattano quando premi il tasto del mouse (non al rilascio): col cursore di Skyrim che si muove un po'
        // tra pressione e rilascio, o con il menu che si aggiorna in mezzo, il "click" del browser andava perso.
        d.addEventListener("mousedown", function (ev) { giuMouse = true; if (ev.button !== 0) return; if (!levGiu(ev)) clic(ev); });
        d.addEventListener("dblclick", function (ev) { if (ev.preventDefault) ev.preventDefault(); });
        d.addEventListener("input", input); d.addEventListener("change", input);
        doc.addEventListener("mousemove", function (ev) { puntatore(ev); levMuovi(ev); });
        doc.addEventListener("mouseup", function () { giuMouse = false; levSu(); if (rinviato) { rinviato = false; disegna(); } });
        doc.addEventListener("keydown", giuTasto); doc.addEventListener("keyup", suTasto);
        W.addEventListener("blur", function () { for (var k in K) if (K[k] === true) K[k] = false; levSu(); });
        doc.body.appendChild(d);
        setInterval(ciclo, 33);
      }
      d.style.display = "flex";
      apertoT = Date.now();
      disegna();
      send({ op: "mostrato" });   // la parte di gioco sa che il menu e' davvero sullo schermo
    },
    hide: function () { salvaOra(); levSu(); for (var k in K) if (K[k] === true) K[k] = false; if (d) d.style.display = "none"; if (punt) punt.style.display = "none"; },
    dati: function (u) {
      if (!u) return;
      if (u.tipo === "gioco") { V.h = Number(u.h) || 0; return; }   // dove guardi: serve solo per le levette
      if (u.tipo === "volo") { V.volo = !!u.on; disegna(); return; }
      if (u.annullabili !== undefined) V.annullabili = u.annullabili;
      if (u.recenti) V.recenti = u.recenti;
      if (u.tipo === "vista") { V.vista = u; }
      if (u.tipo === "risultati") { V.ris = u; if (tab === "aggiungi") { listaRis(); stato(""); } return; }
      if (u.tipo === "vicini") { V.vicini = u.lista || []; stato(V.vicini.length + " oggetti vicini."); if (tab === "vicini") listaVicini(); return; }
      if (u.tipo === "locale") {
        var stesso = V.sel && V.sel.id === u.sel.id;
        if (!stesso || u.forza || !staModificando(u.sel.id)) T = nuovoT(u.sel);
        if (!stesso) { V.ogg = null; daSalvare = false; daInviare = false; selT = Date.now(); }
        V.sel = u.sel; tab = "modifica";
      }
      if (u.tipo === "selezione" || u.tipo === "piazzato") {
        if (u.ogg) {
          if (!V.sel || V.sel.id !== u.ogg.id) selT = Date.now();
          V.ogg = u.ogg;
          if (u.locale) {
            if (!staModificando(u.ogg.id) || !V.sel || V.sel.id !== u.ogg.id) T = nuovoT(u.locale);
            V.sel = { id: u.ogg.id, base: u.ogg.base, nome: u.ogg.nome || u.locale.nome, dist: u.locale.dist, pos: u.locale.pos, rot: u.locale.rot, scala: u.locale.scala };
          } else if (!V.sel || V.sel.id !== u.ogg.id) { V.sel = { id: u.ogg.id, base: u.ogg.base, nome: u.ogg.nome }; T = null; }
        }
        if (u.tipo === "piazzato") tab = "modifica";
      }
      if (u.tipo === "eliminato") { if (V.sel && V.sel.id === u.id) { V.sel = null; V.ogg = null; T = null; daSalvare = false; } }
      if (u.tipo === "modifiche") { V.mod = u; }
      if (u.msg !== undefined && u.msg !== "") V.msg = u.msg; else if (u.tipo !== "locale" && u.tipo !== "msg") V.msg = /…$/.test(V.msg) ? "" : V.msg;
      if (d && d.style.display !== "none") { if (giuMouse || ST.attiva) { rinviato = true; stato(V.msg); return; } disegna(); }   // mai ridisegnare sotto un clic in corso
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

// ------------------------------------------------------------------ costruzione di creation-kit-client.js
const TIPI_FORM = { ACTI: 24, CONT: 28, DOOR: 29, MISC: 32, STAT: 34, FURN: 40 };   // tipi del gioco (getType) dei record del .esm
function creaClient(cfg) {
  const tasto = Number(cfg.tasto) || 66;
  const D = {
    tasto: tasto,
    distanza: Number(cfg.distanza_piazza) || 250,
    suolo: cfg.appoggia_al_suolo_piazzando !== false,
    ricrea: (Array.isArray(cfg.ricrea_dopo_spostamento) ? cfg.ricrea_dopo_spostamento : ["CONT", "DOOR", "FURN", "ACTI"]).map(function (t) { return TIPI_FORM[t] || 0; }).filter(Boolean),
    raggio: Number(cfg.raggio_vicini) || 1500,
    scalaMin: Number(cfg.scala_min) || 0.1,
    scalaMax: Number(cfg.scala_max) || 10,
    tastoSerr: Number(cfg.tasto_serratura) || 38,
    info: { tasto: String(cfg.tasto_nome || "F8"), js: keyCodeBrowser(tasto), raggio: Number(cfg.raggio_vicini) || 1500, scalaMin: Number(cfg.scala_min) || 0.1, scalaMax: Number(cfg.scala_max) || 10, tastoSerr: String(cfg.tasto_serratura_nome || "L") },
    lib: browserLib.toString(),
  };
  return [
    "// [RB-CREATION-KIT] Creation Kit di Alessio (team/alessio/creation-kit). Generato da creation-kit-client-src.js: non modificarlo a mano.",
    "(function () {",
    "    var sp = skyrimPlatform__WEBPACK_IMPORTED_MODULE_0__;",
    "    var emitter = function () { return _services_spApiInteractor__WEBPACK_IMPORTED_MODULE_13__.SpApiInteractor.getControllerInstance().emitter; };",
    "    var misc = function () { return _worldViewMisc__WEBPACK_IMPORTED_MODULE_12__; };",
    "    var reg = false, nConn = 0, coda = [];   // pacchetti del server per il Creation Kit (non in sp.storage: li' un push puo' perdersi)",
    "    var invia = function (o) { emitter().emit(\"sendMessage\", { message: { t: 1, contentJsonDump: JSON.stringify(o) }, reliability: \"reliable\" }); };",
    "    var dbgSend = function (t) { try { invia({ customPacketType: \"rbDbg\", text: \"[CREATION KIT] \" + t }); } catch (e) { } };",
    "    var ctx = {",
    "        sp: sp, dbg: dbgSend, coda: coda,",
    "        conn: function () { return nConn; }, connesso: function () { return sp.mpClientPlugin.isConnected(); },",
    "        sendEvent: function (req) { try { invia({ customPacketType: \"rbCk\", req: req }); } catch (e) { } },",
    "        toLocal: function (id) { try { return misc().remoteIdToLocalId(id) || 0; } catch (e) { return 0; } },",
    "        toRemote: function (id) { try { return misc().localIdToRemoteId(id) || 0; } catch (e) { return 0; } }",
    "    };",
    "    try {",
    "        sp.on(\"update\", function () {",
    "            if (reg) return;",
    "            try { emitter().on(\"customPacketMessage\", function (e) { try { var c = JSON.parse(e.message.contentJsonDump); if (c.customPacketType === \"rbCkMondo\" || c.customPacketType === \"rbCkUi\" || c.customPacketType === \"rbCkSerr\") coda.push({ t: c.customPacketType, d: c }); } catch (x) { } }); emitter().on(\"connectionAccepted\", function () { nConn++; }); reg = true; } catch (x) { }",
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
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, "creation-kit.json"), "utf8"));
  const out = creaClient(cfg);
  fs.writeFileSync(path.join(dir, "creation-kit-client.js"), out);
  console.log("creation-kit-client.js scritto (" + out.length + " byte)");
}
