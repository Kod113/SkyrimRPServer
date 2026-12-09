// Atronach RP - mod-menu admin (autore: alessio)
//
// Un menu che si apre con un tasto (F7, si cambia in admin-menu.json) e che vedono solo gli admin.
// Dal menu un admin puo':
//   * vedere i giocatori online e controllarli: andare da loro, portarli da se', curarli, espellerli
//   * teletrasportarsi in un punto qualsiasi di Skyrim cliccando sulla mappa (scheda Mappa)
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

const CFG = Object.assign({ tasto: 65, tasto_nome: "F7", admin: [], max_oggetti: 1000, max_creature: 10, velocita_min: 50, velocita_max: 500, creature_extra: [], sblocca_luoghi_admin: true }, readJson("admin-menu.json", {}));
const CATALOGO = readJson("admin-menu-oggetti.json", { categorie: [] });

// Stato che resta vivo quando SkyMP ricarica la gamemode (si azzera solo al riavvio del server)
const ST = global.__rbAdm = global.__rbAdm || { god: {}, noclip: {}, vel: {}, utenti: {}, seq: 0 };
ST.sbloccato = ST.sbloccato || {};   // utenti admin a cui sono gia' stati sbloccati i luoghi sulla mappa in questa connessione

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
    const ld = luogoOf(a), fuori = !!(ld && /^3c:/i.test(String(ld.cellOrWorldDesc || "")));
    return { a: a, pid: pidOf(a), nome: nomeOf(a), dove: doveText(ld), io: a === actor, vita: Math.round(vitaOf(a) * 100), xy: fuori ? [Math.round(ld.pos[0]), Math.round(ld.pos[1])] : null };
  }).sort(function (x, y) { return x.io ? -1 : y.io ? 1 : x.nome.localeCompare(y.nome); });
  return {
    seq: Date.now() * 1000 + (ST.seq = (ST.seq + 1) % 1000),
    admin: true,
    msg: msg || "",
    io: { pid: pid, nome: nomeOf(actor), god: !!ST.god[pid], noclip: !!ST.noclip[pid], vel: ST.vel[pid] || 100, cambiato: !!sessione()[actor] },
    giocatori: giocatori,
    mappa: idMappa(MP.dati),   // il gioco butta la mappa che ha gia' se questa e' cambiata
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

// ------------------------------------------------------------------ mappa di Skyrim (teletrasporto con un clic)
// La mappa si disegna dai file del gioco che il server usa gia' (server-settings.json -> loadOrder): dalle celle esterne
// di Tamriel (CELL + LAND di Skyrim.esm, poi le modifiche di Update, Dawnguard...) si leggono le altezze del terreno e
// l'acqua, e se ne fa un rilievo. Nessuna immagine della Bethesda viene distribuita: ognuno la ricava dal suo Skyrim.esm.
// La prima volta ci vogliono alcuni secondi (lettura senza bloccare il server), poi resta in admin-menu-mappa.json.
// Quando un admin clicca un punto, il server rilegge l'altezza esatta del terreno in quel punto e lo porta li'.
const MAPPA_FILE = "admin-menu-mappa.json";
const MAPPA_VERSIONE = 4;
const CAMPIONI = 4;              // punti della mappa per cella (una cella e' 4096 unita', 33x33 vertici)
const TAMRIEL = 0x3c;
const zlibM = (function () { try { return require("zlib"); } catch (e) { return null; } })();
const MP = global.__rbAdmMappa = global.__rbAdmMappa || { dati: null, inCorso: null, errore: "" };

function loadOrderMappa() {
  const s = readJson("server-settings.json", {});
  return (Array.isArray(s.loadOrder) ? s.loadOrder : []).map(function (p) {
    p = String(p);
    if (path.isAbsolute(p) || /^[A-Za-z]:[\\/]/.test(p)) return p;
    return path.join(DIR, s.dataDir || "data", p);
  });
}
function areaGioco() { const a = CFG.area_di_gioco; return Array.isArray(a) && a.length >= 3 ? a : null; }
function chiaveMappa(files) {
  return MAPPA_VERSIONE + "|area" + JSON.stringify(areaGioco() || []).length + "|" + files.map(function (f) { try { const st = fs.statSync(f); return path.basename(f).toLowerCase() + ":" + st.size + ":" + Math.round(st.mtimeMs); } catch (e) { return path.basename(f).toLowerCase() + ":?"; } }).join("|");
}
// sottorecord di un record (gia' decompresso): {TIPO: Buffer}
function sottorecord(d) {
  const out = {};
  for (let q = 0, big = 0; q + 6 <= d.length;) {
    const ft = d.toString("latin1", q, q + 4); let sz = d.readUInt16LE(q + 4);
    if (big) { sz = big; big = 0; }
    if (ft === "XXXX") { big = d.readUInt32LE(q + 6); q += 10; continue; }
    if (out[ft] === undefined) out[ft] = d.slice(q + 6, q + 6 + sz);
    q += 6 + sz;
  }
  return out;
}
function datiRecord(buf, flags) {
  if (!(flags & 0x40000)) return buf;
  if (!zlibM) return null;
  try { return zlibM.inflateSync(buf.slice(4)); } catch (e) { return null; }
}
// altezze di una cella dal record LAND: 33x33 (riga 0 = sud), in unita' di gioco
function altezzeLand(d) {
  const sr = sottorecord(d), v = sr.VHGT;
  if (!v || v.length < 4 + 1089) return null;
  const h = new Float32Array(1089);
  let riga = v.readFloatLE(0) * 8;
  for (let r = 0; r < 33; r++) {
    riga += v.readInt8(4 + r * 33) * 8;
    let x = riga;
    h[r * 33] = x;
    for (let c = 1; c < 33; c++) { x += v.readInt8(4 + r * 33 + c) * 8; h[r * 33 + c] = x; }
  }
  return h;
}

async function costruisciMappa() {
  const files = loadOrderMappa();
  const nomi = files.map(function (f) { return path.basename(f).toLowerCase(); });
  const iSky = nomi.indexOf("skyrim.esm");
  if (iSky < 0) throw new Error("in server-settings.json (loadOrder) non c'e' Skyrim.esm");
  const mondo = ((iSky << 24) >>> 0) + TAMRIEL;
  const celle = {};      // "x,y" -> { f, off, len, c (compresso), acqua, h (campioni) }
  const marker = {};     // id globale del riferimento -> [x, y, tipo]
  const luoghi = {};     // id globale del riferimento -> id globale del luogo (LCTN) che lo usa come segnalino
  let acquaMondo = 0, confine = null;
  const tex = {}, txst = {};   // texture del terreno (LTEX -> nome e TXST) e set di texture (TXST -> e' neve?)
  const neveDi = function (id) {
    const t = tex[id];
    if (!t) return 0;
    if (t.neve === undefined) t.neve = (/snow|glacier|ice/i.test(t.ed) || txst[t.t]) ? 1 : 0;
    return t.neve;
  };   // confine: il bordo di Skyrim (regione BorderRegionSkyrim), oltre non si va
  for (let fi = 0; fi < files.length; fi++) {
    let fh = null;
    try { fh = await fs.promises.open(files[fi], "r"); } catch (e) { log("[MAPPA] non riesco ad aprire " + files[fi] + ": " + e.message); continue; }
    try {
      const size = (await fh.stat()).size;
      const leggi = async function (pos, n) { const b = Buffer.alloc(n); await fh.read(b, 0, n, pos); return b; };
      let hb = await leggi(0, 24);
      if (hb.toString("latin1", 0, 4) !== "TES4") throw new Error("non e' un file .esm");
      const tes4 = await leggi(24, hb.readUInt32LE(4));
      const masters = [];
      for (let o = 0; o + 6 <= tes4.length;) { const ft = tes4.toString("latin1", o, o + 4), sz = tes4.readUInt16LE(o + 4); if (ft === "MAST") masters.push(tes4.toString("latin1", o + 6, o + 6 + sz).replace(/\0.*$/, "").toLowerCase()); o += 6 + sz; }
      const globale = function (fid) {
        const m = fid >>> 24;
        const i = m < masters.length ? nomi.indexOf(masters[m]) : fi;
        return i < 0 ? -1 : ((i << 24) >>> 0) + (fid & 0xffffff);
      };
      let cella = null;
      // scorre i gruppi annidati dentro [pos, fine)
      const scorri = async function (pos, fine, inTamriel) {
        while (pos + 24 <= fine) {
          const h = await leggi(pos, 24);
          const tipo = h.toString("latin1", 0, 4), sz = h.readUInt32LE(4);
          if (tipo === "GRUP") {
            if (sz < 24) return;
            const gt = h.readInt32LE(12), label = h.readUInt32LE(8);
            if (gt === 1) { if (globale(label) === mondo) await scorri(pos + 24, pos + sz, true); }
            else if (inTamriel && (gt === 4 || gt === 5 || gt === 6)) await scorri(pos + 24, pos + sz, true);
            else if (inTamriel && (gt === 8 || gt === 9)) {
              const g = await leggi(pos + 24, sz - 24);
              for (let o = 0; o + 24 <= g.length;) {
                const rt = g.toString("latin1", o, o + 4), rs = g.readUInt32LE(o + 4), rf = g.readUInt32LE(o + 8), rid = g.readUInt32LE(o + 12);
                if (rt === "GRUP") { o += rs; continue; }
                const ini = o + 24; o = ini + rs;
                if (rf & 0x20) continue;
                if (rt === "LAND" && cella && gt === 9) {
                  const d = datiRecord(g.slice(ini, ini + rs), rf);
                  const alt = d && altezzeLand(d);
                  if (!alt) continue;
                  const k = cella.x + "," + cella.y;
                  const c = celle[k] = celle[k] || { acqua: cella.acqua };
                  c.f = fi; c.off = pos + 24 + ini; c.len = rs; c.c = (rf & 0x40000) ? 1 : 0;
                  c.h = campioni(alt);
                  c.s = campioni(neveLand(d, globale, neveDi));
                } else if (rt === "REFR" && gt === 8) {
                  const d = datiRecord(g.slice(ini, ini + rs), rf);
                  if (!d) continue;
                  const sr = sottorecord(d);
                  if (!sr.XMRK || !sr.DATA) continue;
                  marker[globale(rid)] = [Math.round(sr.DATA.readFloatLE(0)), Math.round(sr.DATA.readFloatLE(4)), sr.TNAM ? sr.TNAM.readUInt8(0) : 0];
                }
              }
            }
            pos += sz;
            continue;
          }
          // record
          if (inTamriel && tipo === "CELL") {
            const d = datiRecord(await leggi(pos + 24, sz), h.readUInt32LE(8));
            const sr = d ? sottorecord(d) : {};
            if (sr.XCLC) {
              const x = sr.XCLC.readInt32LE(0), y = sr.XCLC.readInt32LE(4);
              let acqua = acquaMondo;
              if (sr.XCLW) { const w = sr.XCLW.readFloatLE(0); if (Math.abs(w) < 1e6) acqua = w; }
              const k = x + "," + y;
              cella = { x: x, y: y, acqua: acqua };
              if (celle[k]) celle[k].acqua = acqua;
            } else cella = null;
          } else if (tipo === "WRLD" && globale(h.readUInt32LE(12)) === mondo) {
            const d = datiRecord(await leggi(pos + 24, sz), h.readUInt32LE(8));
            const sr = d ? sottorecord(d) : {};
            if (sr.DNAM && sr.DNAM.length >= 8) acquaMondo = sr.DNAM.readFloatLE(4);
          }
          pos += 24 + sz;
        }
      };
      let pos = 24 + hb.readUInt32LE(4);
      while (pos + 24 <= size) {
        hb = await leggi(pos, 24);
        const gsz = hb.readUInt32LE(4), label = hb.toString("latin1", 8, 12);
        if (hb.toString("latin1", 0, 4) !== "GRUP" || gsz < 24) break;
        if (label === "WRLD") await scorri(pos + 24, pos + gsz, false);
        else if (label === "REGN") {
          const g = await leggi(pos + 24, gsz - 24);
          for (let o = 0; o + 24 <= g.length;) {
            const rt = g.toString("latin1", o, o + 4), rs = g.readUInt32LE(o + 4), rf = g.readUInt32LE(o + 8);
            if (rt === "GRUP") { o += 24; continue; }
            const ini = o + 24; o = ini + rs;
            if (rt !== "REGN" || (rf & 0x20)) continue;
            const d = datiRecord(g.slice(ini, ini + rs), rf);
            if (!d || d.indexOf("BorderRegionSkyrim\0", 0, "latin1") < 0) continue;
            const sr = sottorecord(d);
            if (!sr.EDID || sr.EDID.toString("latin1").replace(/\0.*$/, "") !== "BorderRegionSkyrim") continue;   // non DLC1BorderRegionSkyrim
            if (!sr.RPLD || sr.RPLD.length < 24) continue;
            confine = [];
            for (let q = 0; q + 8 <= sr.RPLD.length; q += 8) confine.push([Math.round(sr.RPLD.readFloatLE(q)), Math.round(sr.RPLD.readFloatLE(q + 4))]);
          }
        }
        else if (label === "LTEX" || label === "TXST") {
          const g = await leggi(pos + 24, gsz - 24);
          for (let o = 0; o + 24 <= g.length;) {
            const rt = g.toString("latin1", o, o + 4), rs = g.readUInt32LE(o + 4), rf = g.readUInt32LE(o + 8), rid = g.readUInt32LE(o + 12);
            if (rt === "GRUP") { o += 24; continue; }
            const ini = o + 24; o = ini + rs;
            if (rt !== label || (rf & 0x20)) continue;
            const d = datiRecord(g.slice(ini, ini + rs), rf);
            const sr = d ? sottorecord(d) : {};
            const ed = sr.EDID ? sr.EDID.toString("latin1").replace(/\0.*$/, "") : "";
            if (rt === "TXST") txst[globale(rid)] = /snow|glacier|ice/i.test(ed + "|" + (sr.TX00 ? sr.TX00.toString("latin1") : ""));
            else tex[globale(rid)] = { ed: ed, t: sr.TNAM && sr.TNAM.length >= 4 ? globale(sr.TNAM.readUInt32LE(0)) : 0 };
          }
        }
        else if (label === "LCTN") {
          const g = await leggi(pos + 24, gsz - 24);
          for (let o = 0; o + 24 <= g.length;) {
            const rt = g.toString("latin1", o, o + 4), rs = g.readUInt32LE(o + 4), rf = g.readUInt32LE(o + 8), rid = g.readUInt32LE(o + 12);
            if (rt === "GRUP") { o += 24; continue; }
            const ini = o + 24; o = ini + rs;
            if (rt !== "LCTN" || (rf & 0x20)) continue;
            const d = datiRecord(g.slice(ini, ini + rs), rf);
            const sr = d ? sottorecord(d) : {};
            if (sr.MNAM && sr.MNAM.length >= 4) luoghi[globale(sr.MNAM.readUInt32LE(0))] = globale(rid);
          }
        }
        pos += gsz;
      }
    } catch (e) {
      log("[MAPPA] errore leggendo " + files[fi] + ": " + (e && e.stack || e));
    } finally { try { await fh.close(); } catch (e) { } }
  }
  return immagineMappa(files, celle, marker, luoghi, confine);
}
// quanta neve c'e' su ogni vertice della cella (0-1), dalle texture del terreno del record LAND:
// BTXT = texture di base di un quarto di cella, ATXT + VTXT = strati sopra con la loro opacita' (17x17 vertici per quarto)
function neveLand(d, globale, neveDi) {
  const v = new Float32Array(1089);
  let strato = null;   // [quarto, neve] dell'ultimo ATXT
  for (let q = 0, big = 0; q + 6 <= d.length;) {
    const ft = d.toString("latin1", q, q + 4); let sz = d.readUInt16LE(q + 4);
    if (big) { sz = big; big = 0; }
    if (ft === "XXXX") { big = d.readUInt32LE(q + 6); q += 10; continue; }
    const p = q + 6;
    if (ft === "BTXT" && sz >= 8) {
      const qu = d.readUInt8(p + 4), n = neveDi(globale(d.readUInt32LE(p)));
      for (let r = 0; r < 17; r++) for (let c = 0; c < 17; c++) v[(r + 16 * (qu >> 1)) * 33 + c + 16 * (qu & 1)] = n;
    } else if (ft === "ATXT" && sz >= 8) {
      strato = [d.readUInt8(p + 4), neveDi(globale(d.readUInt32LE(p)))];
    } else if (ft === "VTXT" && strato) {
      const qu = strato[0], n = strato[1];
      for (let k = 0; k + 8 <= sz; k += 8) {
        const pos = d.readUInt16LE(p + k), a = d.readFloatLE(p + k + 4);
        if (pos > 288 || !(a >= 0)) continue;
        const i = (Math.floor(pos / 17) + 16 * (qu >> 1)) * 33 + (pos % 17) + 16 * (qu & 1);
        v[i] = v[i] * (1 - Math.min(1, a)) + n * Math.min(1, a);
      }
      strato = null;
    }
    q += 6 + sz;
  }
  return v;
}
// media delle altezze in CAMPIONI x CAMPIONI blocchi della cella (riga 0 = nord, per disegnare)
function campioni(alt) {
  const n = CAMPIONI, out = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const r0 = Math.round((n - 1 - j) * 32 / n), r1 = Math.round((n - j) * 32 / n), c0 = Math.round(i * 32 / n), c1 = Math.round((i + 1) * 32 / n);
      let s = 0, k = 0;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { s += alt[r * 33 + c]; k++; }
      out.push(Math.round(s / k));
    }
  }
  return out;
}
// Ogni punto della mappa e' un byte: 0 = niente, 1-31 = acqua (piu' alto = piu' profonda), 32-255 = terra: neve (0-13) * 16 + ombra
function dentro(poli, x, y) {
  if (!poli || poli.length < 3) return true;
  let su = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[i], b = poli[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) su = !su;
  }
  return su;
}
function immagineMappa(files, celle, marker, luoghi, confine) {
  let chiavi = Object.keys(celle).filter(function (k) { return celle[k].h; });
  if (!chiavi.length) throw new Error("nei file del gioco non ho trovato le celle di Tamriel");
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  chiavi.forEach(function (k) { const p = k.split(","), x = +p[0], y = +p[1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const taglio = areaGioco() || confine;
  if (taglio && taglio.length >= 3) {   // la mappa si taglia intorno all'area di gioco (o al confine di Skyrim), piu' 2 celle
    let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity;
    taglio.forEach(function (p) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); e = Math.max(e, p[1]); });
    x0 = Math.max(x0, Math.floor(a / 4096) - 2); x1 = Math.min(x1, Math.floor(b / 4096) + 2); y0 = Math.max(y0, Math.floor(c / 4096) - 2); y1 = Math.min(y1, Math.floor(e / 4096) + 2);
    chiavi = chiavi.filter(function (k) { const p = k.split(","), x = +p[0], y = +p[1]; return x >= x0 && x <= x1 && y >= y0 && y <= y1; });
  }
  const n = CAMPIONI, W = (x1 - x0 + 1) * n, H = (y1 - y0 + 1) * n;
  const alt = new Float32Array(W * H).fill(NaN), acq = new Float32Array(W * H).fill(NaN), nev = new Float32Array(W * H);
  chiavi.forEach(function (k) {
    const p = k.split(","), cx = +p[0] - x0, cy = y1 - +p[1], c = celle[k];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (cy * n + j) * W + cx * n + i; alt[q] = c.h[j * n + i]; acq[q] = c.acqua; nev[q] = c.s ? c.s[j * n + i] : 0; }
  });
  const passo = 4096 / n, img = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const q = y * W + x, h = alt[q];
      if (h !== h) continue;
      if (h <= acq[q]) { img[q] = 1 + Math.min(30, Math.floor((acq[q] - h) / 300)); continue; }
      // ombra: luce da nord-ovest
      const hl = x > 0 && alt[q - 1] === alt[q - 1] ? alt[q - 1] : h, hr = x < W - 1 && alt[q + 1] === alt[q + 1] ? alt[q + 1] : h;
      const hu = y > 0 && alt[q - W] === alt[q - W] ? alt[q - W] : h, hd = y < H - 1 && alt[q + W] === alt[q + W] ? alt[q + W] : h;
      const dx = (hr - hl) / (2 * passo), dy = (hd - hu) / (2 * passo);
      const nx = -dx * 2, ny = -dy * 2, nz = 1, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      const luce = (nx * -0.6 + ny * -0.6 + nz * 0.53) / l / 1.0;   // direzione (-x, -y verso nord-ovest, z)
      const ombra = Math.max(0, Math.min(15, Math.round((luce + 0.15) * 13)));
      const fascia = Math.max(0, Math.min(13, Math.round(nev[q] * 13)));   // quanta neve (dalle texture del terreno), come la mappa di Skyrim
      img[q] = 32 + fascia * 16 + ombra;
    }
  }
  const segni = [];
  Object.keys(marker).forEach(function (r) { const m = marker[r]; if (dentro(confine, m[0], m[1])) segni.push([m[0], m[1], m[2], Number(r), luoghi[r] || 0]); });
  const indice = {};
  chiavi.forEach(function (k) { const c = celle[k]; indice[k] = [c.f, c.off, c.len, c.c, Math.round(c.acqua)]; });
  return {
    chiave: chiaveMappa(files), files: files,
    meta: { x0: x0, y1: y1, n: n, w: W, h: H, confine: confine, area: areaGioco() },
    img: img.toString("base64"),
    segni: segni,
    celle: indice,
  };
}
function idMappa(m) {
  if (!m) return "";
  let k = 0; try { k = fs.statSync(fileOf("mappa-config.json")).size; } catch (e) { }
  return m.chiave.length + ":" + m.img.length + ":" + MAPPA_VERSIONE + ":" + k;
}
function caricaMappa() {
  const files = loadOrderMappa();
  if (MP.dati && MP.dati.chiave === chiaveMappa(files)) return Promise.resolve(MP.dati);   // (dopo un aggiornamento di questo file la mappa si rifa')
  if (MP.inCorso) return MP.inCorso;
  MP.dati = null;
  const salvata = readJson(MAPPA_FILE, null);
  if (salvata && salvata.chiave === chiaveMappa(files)) { MP.dati = salvata; return Promise.resolve(salvata); }
  const t0 = Date.now();
  log("[MAPPA] preparo la mappa dai file del gioco...");
  MP.inCorso = costruisciMappa().then(function (m) {
    MP.dati = m; MP.inCorso = null; MP.errore = "";
    try { fs.writeFileSync(fileOf(MAPPA_FILE), JSON.stringify(m)); } catch (e) { log("[MAPPA] non riesco a salvare " + MAPPA_FILE + ": " + e); }
    log("[MAPPA] pronta in " + ((Date.now() - t0) / 1000).toFixed(1) + " s: " + Object.keys(m.celle).length + " celle, " + m.meta.w + "x" + m.meta.h + " punti, " + m.segni.length + " segnalini");
    return m;
  }, function (e) { MP.inCorso = null; MP.errore = String(e && e.message || e); log("[MAPPA] errore: " + (e && e.stack || e)); throw e; });
  return MP.inCorso;
}
// altezza del terreno (o dell'acqua, se piu' alta) nel punto x, y di Tamriel
function quotaIn(x, y) {
  const m = MP.dati;
  if (!m) return null;
  const cx = Math.floor(x / 4096), cy = Math.floor(y / 4096), c = m.celle[cx + "," + cy];
  if (!c) return null;
  const b = Buffer.alloc(c[2]);
  const fd = fs.openSync(m.files[c[0]], "r");
  try { fs.readSync(fd, b, 0, c[2], c[1]); } finally { fs.closeSync(fd); }
  const d = datiRecord(b, c[3] ? 0x40000 : 0), alt = d && altezzeLand(d);
  if (!alt) return null;
  const fx = (x - cx * 4096) / 128, fy = (y - cy * 4096) / 128;
  const c0 = Math.max(0, Math.min(31, Math.floor(fx))), r0 = Math.max(0, Math.min(31, Math.floor(fy)));
  // il punto piu' alto dei quattro vertici intorno: cosi' non si finisce sotto terra sui pendii
  const h = Math.max(alt[r0 * 33 + c0], alt[r0 * 33 + c0 + 1], alt[(r0 + 1) * 33 + c0], alt[(r0 + 1) * 33 + c0 + 1]);
  return Math.max(h, c[4]);
}
// chi e' finito fuori dal confine di Skyrim (il gioco resta nei caricamenti) torna dentro, vicino a Whiterun
const RIENTRO = [25243, -19528, -3474];   // uno dei punti sicuri della gamemode di Davide
function riportaDentro(actor) {
  const m = MP.dati, ld = luogoOf(actor);
  if (!m || !m.meta.confine || !ld || !/^3c:/i.test(String(ld.cellOrWorldDesc || ""))) return false;
  if (dentro(m.meta.confine, ld.pos[0], ld.pos[1])) return false;
  mp.set(actor, "locationalData", { cellOrWorldDesc: "3c:Skyrim.esm", pos: RIENTRO, rot: [0, 0, 0] });
  log("[RIENTRO] " + nomeOf(actor) + " (" + pidOf(actor) + ") era fuori dal confine in " + ld.pos.map(Math.round).join(", ") + ": riportato vicino a Whiterun");
  return true;
}
// i luoghi sulla mappa: solo quelli che la gamemode di Davide tiene (mappa-config.json: keep, e mv = marcatori spostati)
function segniDelServer(m) {
  const mc = readJson("mappa-config.json", null);
  const area = m.meta.area;
  let segni = m.segni.filter(function (s) { return dentro(area, s[0], s[1]); });
  if (mc && Array.isArray(mc.keep) && mc.keep.length) {
    const tieni = {}; mc.keep.forEach(function (i) { tieni[i] = 1; });
    const sposta = {}; (mc.mv || []).forEach(function (v) { if (v && v.id) { tieni[v.id] = 1; sposta[v.id] = v; } });
    segni = m.segni.filter(function (s) { return tieni[s[3]]; }).map(function (s) { const v = sposta[s[3]]; return v ? [Math.round(v.x), Math.round(v.y), s[2], s[3], s[4]] : s; });
  }
  return segni;
}
const PEZZO = 30000;   // caratteri per pacchetto: la mappa arriva al gioco in piu' pezzi
function mandaMappa(actor) {
  const u = userOf(actor);
  if (u < 0) return;
  const m = MP.dati, id = idMappa(m);
  const testa = { id: id, meta: m.meta, segni: segniDelServer(m) };
  const pezzi = Math.ceil(m.img.length / PEZZO);
  try {
    mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbAdmMappa", parte: -1, di: pezzi, id: id, testa: testa }));
    for (let i = 0; i < pezzi; i++) mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbAdmMappa", parte: i, di: pezzi, id: id, dati: m.img.slice(i * PEZZO, (i + 1) * PEZZO) }));
  } catch (e) { log("[MAPPA] invio fallito: " + e); }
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
  if (op === "ciao") {
    log("[CLIENT] il codice del menu è partito nel gioco del giocatore " + pidOf(actor) + (isAdmin(actor) ? " (admin)" : ""));
    caricaMappa().then(function () { riportaDentro(actor); }, function () { });
    sbloccaLuoghi(userOf(actor), actor);
    return;
  }
  if (op === "apri") log("[APRI] richiesta dal giocatore " + pidOf(actor) + (isAdmin(actor) ? " (admin)" : " (non admin)"));
  if (!isAdmin(actor)) { log("[RIFIUTO] " + op + " da giocatore " + pidOf(actor) + " (non admin)"); rifiuta(actor); return; }
  const chi = nomeOf(actor) + " (" + pidOf(actor) + ")";
  const pid = pidOf(actor);
  const u = userOf(actor);
  if (u >= 0) ST.utenti[u] = actor;

  if (op === "apri" || op === "aggiorna") { CREATURE = creature(); manda(actor); return; }

  if (op === "raggiungi" || op === "richiama") {   // anche da console: raggiungi_<numero> (vai da lui), richiama_<numero> (portalo qui)
    const p = Math.floor(Number(req.pid));
    const t = online().find(function (x) { return pidOf(x) === p; });
    if (!t) { manda(actor, "Il giocatore n. " + req.pid + " non è online."); return; }
    req = { op: op === "raggiungi" ? "vai" : "porta", a: t };
  }
  if (op === "mappa") {
    if (!MP.dati) manda(actor, "Preparo la mappa (solo la prima volta, qualche secondo)…");
    caricaMappa().then(function () { mandaMappa(actor); }, function (e) { manda(actor, "Mappa non disponibile: " + (e && e.message || e)); });
    return;
  }
  if (op === "mappa_tp") {
    const x = Number(req.x), y = Number(req.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e6 || Math.abs(y) > 1e6) { manda(actor, "Punto non valido."); return; }
    caricaMappa().then(function () {
      const z = quotaIn(x, y);
      if (!dentro(MP.dati.meta.confine, x, y)) { manda(actor, "Quel punto è fuori dai confini di Skyrim: lì il gioco non ti fa andare."); return; }
      if (!dentro(MP.dati.meta.area, x, y)) { manda(actor, "Quel punto è fuori dall'area di gioco (Rift ed Eastmarch)."); return; }
      if (z === null) { manda(actor, "In quel punto non c'è terreno."); return; }
      const prima = luogoOf(actor);
      mp.set(actor, "locationalData", { cellOrWorldDesc: "3c:Skyrim.esm", pos: [Math.round(x), Math.round(y), Math.round(z + 60)], rot: (prima && prima.rot) || [0, 0, 0] });
      log("[TP] " + chi + " con la mappa in " + Math.round(x) + ", " + Math.round(y) + ", " + Math.round(z + 60));
      manda(actor, "Teletrasportato (" + Math.round(x) + ", " + Math.round(y) + ").");
    }, function (e) { manda(actor, "Mappa non disponibile: " + (e && e.message || e)); });
    return;
  }
  if (op === "vai" || op === "porta" || req.op === "vai" || req.op === "porta") {
    const opv = req.op === "vai" ? "vai" : req.op === "porta" ? "porta" : op;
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
  delete ST.sbloccato[userId];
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

// ------------------------------------------------------------------ luoghi sbloccati per gli admin
// Appena un admin entra, la mappa di Skyrim gli mostra tutti i luoghi tenuti, anche quelli non ancora scoperti:
// e' il comando sblocca_tutto della gamemode di Davide, acceso da solo (rbMappaSblocca). Le porte chiuse restano chiuse.
// Si spegne scrivendo sblocca_tutto in console. Si disattiva per tutti con "sblocca_luoghi_admin": false in admin-menu.json.
function sbloccaLuoghi(userId, actor) {
  if (CFG.sblocca_luoghi_admin === false || userId < 0 || !actor || !isAdmin(actor)) return;
  global.__rbMappaUnlock = global.__rbMappaUnlock || {};
  global.__rbMappaUnlock[userId] = true;   // cosi' sblocca_tutto in console lo spegne (e' un interruttore)
  if (ST.sbloccato[userId]) return;
  ST.sbloccato[userId] = true;
  try { mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbMappaSblocca", on: true })); } catch (e) { log("[LUOGHI] invio fallito: " + e); return; }
  // e li segna come gia' esplorati (bianchi sulla mappa, come scoperti): lo fa la parte di gioco del menu
  const mc = readJson("mappa-config.json", {});
  const ids = [].concat(mc.keep || [], mc.capitali || [], (mc.mv || []).map(function (v) { return v && v.id; })).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  if (ids.length) setTimeout(function () { try { mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbAdmLuoghi", ids: ids })); } catch (e) { } }, 3000);
  log("[LUOGHI] sbloccati sulla mappa tutti i luoghi per l'admin " + nomeOf(actor) + " (" + pidOf(actor) + "), " + ids.length + " segnati come esplorati");
}

// anche gli admin gia' in gioco quando il modulo si carica (es. dopo un aggiornamento)
setTimeout(function () { online().forEach(function (a) { try { sbloccaLuoghi(userOf(a), a); } catch (e) { } }); }, 3000);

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
  // la gamemode di Davide manda la mappa pulita quando il gioco la chiede (rbMappaHi) e in quel momento spegne sblocca_tutto:
  // subito dopo, per gli admin, si riaccende
  if (c && c.customPacketType === "rbMappaHi" && !c.have) { try { sbloccaLuoghi(userId, mp.getUserActor(userId)); } catch (e) { } }
};
if (!global.__rbCustomPacketRegistered) {   // se la gamemode non l'ha gia' fatto
  global.__rbCustomPacketRegistered = true;
  mp.on("customPacket", function (userId, rawContent) { if (global.__rbCustomPacket) global.__rbCustomPacket(userId, rawContent); });
}

log("[AVVIO] mod-menu admin caricato: tasto " + CFG.tasto_nome + ", " + CREATURE.length + " creature, " + (CATALOGO.categorie || []).reduce(function (s, c) { return s + (c.oggetti || []).length; }, 0) + " oggetti nel catalogo");

// la mappa si prepara in sottofondo all'avvio, cosi' e' pronta quando un admin la apre
// e chi e' online fuori dal confine (per esempio dopo un teletrasporto sbagliato) torna dentro
setTimeout(function () { caricaMappa().then(function () { online().forEach(riportaDentro); }, function () { }); }, MP.dati ? 2000 : 8000);

module.exports = { gestisci: gestisci, isAdmin: isAdmin, caricaMappa: caricaMappa, quotaIn: quotaIn };
