// Atronach RP - Creation Kit in gioco (autore: alessio)
//
// Un menu solo per gli admin (F8, si cambia in creation-kit.json), separato dal mod-menu (F7), per cambiare
// il panorama della mappa dalla propria sessione di gioco:
//   * AGGIUNGERE edifici, arredamento, props, luci, contenitori, porte, alberi... (catalogo letto dai file .esm di Skyrim)
//   * SELEZIONARE qualsiasi oggetto dell'ambiente (quello che guardi col mirino o dall'elenco degli oggetti vicini),
//     anche quelli originali della mappa
//   * SPOSTARE, RUOTARE, INGRANDIRE/RIMPICCIOLIRE, NASCONDERE, ELIMINARE, DUPLICARE, RIPRISTINARE com'era
//   * ANNULLARE l'ultima modifica
// Le modifiche valgono per tutti i giocatori e restano dopo il riavvio del server (creation-kit-mondo.json).
//
// Come funziona:
//   * gli oggetti nuovi li crea il server (mp.place) e li sposta con Papyrus MoveTo/SetAngle, come fa la gamemode di
//     Davide per il decor degli accampamenti dei giganti: SkyMP li salva nel suo database e li manda a tutti.
//   * gli oggetti originali della mappa (Skyrim.esm e DLC) restano dove sono nel file, il server li nasconde con
//     isDisabled e ricorda posizione, rotazione e scala nuove: la parte di gioco (creation-kit-client.js, inserita dal
//     launcher nel client) le applica a ogni giocatore quando l'oggetto e' caricato. Anche la scala degli oggetti nuovi
//     passa da li', perche' SkyMP non la gestisce sul server (SetScale del server non fa nulla).
//
// Si carica come il mod-menu: il launcher Atronach RP mette questo file accanto a gamemode.js e lo carica da
// atronach-avvio.js. Sul server acceso a mano si aggiunge in fondo a gamemode.js:
//   try { const p = require("path").resolve("creation-kit.js"); delete require.cache[p]; require(p); } catch (e) { }
//
// Sicurezza: il menu e' solo un'interfaccia. Ogni richiesta arriva al server, che controlla che chi la manda sia admin
// (gli stessi admin del mod-menu: proprietario 1, admins.json, "admin" di admin-menu.json e di creation-kit.json).
// Ogni modifica viene scritta in creation-kit-log.txt (chi, cosa, dove).

"use strict";

const fs = require("fs");
const path = require("path");
let zlib = null; try { zlib = require("zlib"); } catch (e) { }
// nomi italiani degli oggetti (creation-kit-nomi.js, accanto a questo file); se manca si usano gli editor ID inglesi
let NOMI = { nomeItaliano: function (ed) { return ed; }, nomeCartella: function (c) { return c; } };
for (const d of [process.cwd(), __dirname]) {
  const pn = path.join(d, "creation-kit-nomi.js");
  if (!fs.existsSync(pn)) continue;
  try { delete require.cache[pn]; NOMI = require(pn); break; } catch (e) { }
}

const DIR = process.cwd();
const OWNER_IDS = [1];
const MONDO_FILE = "creation-kit-mondo.json";
const CATALOGO_FILE = "creation-kit-catalogo.json";
const CATALOGO_VERSIONE = 4;   // 4: anche le chiavi (KEYM), per le serrature

function fileOf(n) { return path.join(DIR, n); }
function readJson(n, def) { try { return JSON.parse(fs.readFileSync(fileOf(n), "utf8")); } catch (e) { return def; } }
function log(t) { try { fs.appendFileSync(fileOf("creation-kit-log.txt"), new Date().toISOString() + " " + t + "\n"); } catch (e) { } }
function hex(n) { return (Number(n) >>> 0).toString(16); }

const CFG_DEF = {
  tasto: 66, tasto_nome: "F8", admin: [],
  distanza_piazza: 250,          // dove compare un oggetto nuovo: unita' davanti a te
  distanza_max: 6000,            // un admin non puo' piazzare/spostare oggetti piu' lontano di cosi' da se'
  raggio_vicini: 1500,           // raggio dell'elenco "oggetti vicini"
  max_oggetti_nuovi: 5000,       // tetto di oggetti creati in tutto il mondo
  scala_min: 0.1, scala_max: 10,
  annulla_max: 50,               // quante modifiche si possono annullare (per admin)
  sposta_dopo_piazzato: true,    // dopo "Aggiungi" parte subito lo spostamento con il tastierino
  blocca_raccolta_oggetti: true, // gli oggetti piccoli piazzati (MISC) non si possono raccogliere: sono decorazioni
  appoggia_al_suolo_piazzando: true, // l'oggetto nuovo compare con la base sul suolo (misurato nel gioco), non all'altezza dei tuoi piedi
  ricrea_dopo_spostamento: ["CONT", "DOOR", "FURN", "ACTI"], // questi oggetti creati da voi, quando li spostate, il server li ricrea nel punto nuovo
  contenitori_vuoti: true,       // i contenitori aggiunti (bauli, sacchi, barili...) nascono vuoti, senza il bottino del gioco
  // serrature (porte e contenitori): proprietario, chiave nell'inventario, scasso
  scasso_minuti: 5,              // dopo uno scasso riuscito la serratura resta aperta per tutti per questi minuti, poi si richiude da sola
  admin_passepartout: false,     // true = gli admin aprono tutte le serrature anche senza chiave
  chiave_base: 0,                // oggetto del gioco usato per le chiavi (0 = il server sceglie una chiave di Skyrim.esm)
  tasto_serratura: 38,           // tasto (DirectX) con cui chi ha la chiave chiude o apre la serratura che guarda (38 = L)
  tasto_serratura_nome: "L",
  // oggetti tolti dall'elenco di "Aggiungi" (quelli gia' piazzati restano e si modificano come prima)
  catalogo_escludi: {
    parole: ["nonavcut", "pozzanghera", "pozzanghere", "fiume", "acqua", "vena", "vene"],   // parole intere nel nome italiano
    nomi: ["Deco appeso braciere (Markarth) 01", "Supporto pugnale"],                        // nome italiano intero; senza numero = tutte le varianti
    editor_id: ["MineOre", "OreVein", "NoNavCut"],                                            // pezzi del nome tecnico (le vene di minerale)
  },
  proteggi_strutture: true,      // Nascondi non vale per muri, pavimenti, scale, ponti, pezzi dei dungeon, marcatori e trigger
};
const CFG = Object.assign({}, CFG_DEF, readJson("creation-kit.json", {}));

// Stato che resta vivo quando SkyMP ricarica la gamemode (si azzera solo al riavvio del server)
const ST = global.__rbCk = global.__rbCk || { annulla: {}, recenti: {}, seq: 0, utenti: {}, catalogo: null, ripristinatoAvvio: false };
if (!ST.ricreati) ST.ricreati = {};   // id vecchio -> id nuovo degli oggetti ricreati dopo uno spostamento (per annulla)
function finale(id) { let x = id; for (let i = 0; i < 1000 && ST.ricreati[x]; i++) x = ST.ricreati[x]; return x; }

// ------------------------------------------------------------------ admin (gli stessi del mod-menu)
function pidOf(actor) { try { const p = mp.get(actor, "profileId"); return typeof p === "number" ? p : -1; } catch (e) { return -1; } }
function isAdmin(actor) {
  const p = pidOf(actor);
  if (p < 0) return false;
  const lista = readJson("admins.json", []);
  const menu = readJson("admin-menu.json", {});
  return OWNER_IDS.includes(p) || (CFG.admin || []).includes(p) || (Array.isArray(menu.admin) && menu.admin.includes(p)) || (Array.isArray(lista) && lista.includes(p));
}
function userOf(actor) { try { const u = mp.getUserByActor(actor); return typeof u === "number" && u !== 65535 && u >= 0 ? u : -1; } catch (e) { return -1; } }
function nomeOf(actor) {
  try { const ap = mp.get(actor, "appearance"); if (ap && ap.name) return String(ap.name); } catch (e) { }
  return "Giocatore " + pidOf(actor);
}
function online() {
  let a = [];
  try { a = mp.get(0, "onlinePlayers") || []; } catch (e) { }
  if (!a.length && global.__rbPlayers) {
    const now = Date.now();
    Object.keys(global.__rbPlayers).forEach(function (u) {
      if (now - global.__rbPlayers[u].t < 12000) { try { const ac = mp.getUserActor(Number(u)); if (ac) a.push(ac); } catch (e) { } }
    });
  }
  Object.keys(ST.utenti).forEach(function (u) { const ac = ST.utenti[u]; if (a.indexOf(ac) < 0) { try { if (mp.getUserActor(Number(u)) === ac) a.push(ac); } catch (e) { } } });
  return a.filter(function (x) { return typeof x === "number" && x > 0; });
}
function luogoOf(actor) {
  let ld = null;
  try { ld = mp.get(actor, "locationalData"); } catch (e) { }
  if (!ld || !ld.pos) { try { ld = { cellOrWorldDesc: mp.get(actor, "worldOrCellDesc"), pos: mp.get(actor, "pos"), rot: mp.get(actor, "angle") || [0, 0, 0] }; } catch (e) { ld = null; } }
  return ld && ld.pos ? ld : null;
}

// ------------------------------------------------------------------ il "mondo": le modifiche fatte col Creation Kit
// oggetti[id decimale] = { id, nuovo (creato da noi) o no (originale della mappa), base, ed (editor ID), tipo, pos, rot, scala,
//                          nascosto, cella, orig {pos, rot, scala} (solo originali), autore, data }
function caricaMondo() {
  const m = readJson(MONDO_FILE, null);
  if (m && m.oggetti) return m;
  return { versione: 1, oggetti: {} };
}
const MONDO = global.__rbCkMondo = global.__rbCkMondo || caricaMondo();
let salvaTimer = null;
function salvaMondo() {
  if (salvaTimer) return;
  salvaTimer = setTimeout(function () {
    salvaTimer = null;
    try {
      const tmp = fileOf(MONDO_FILE + ".tmp");
      fs.writeFileSync(tmp, JSON.stringify(MONDO, null, 1));
      fs.renameSync(tmp, fileOf(MONDO_FILE));
    } catch (e) { log("[SALVA] errore " + e); }
  }, 300);
}
function copia(o) { return o ? JSON.parse(JSON.stringify(o)) : null; }
function isNuovo(id) { return (Number(id) >>> 0) >= 0xff000000; }

// ------------------------------------------------------------------ Papyrus del server
function forma(id) { let d = null; try { d = mp.getDescFromId(id); } catch (e) { } if (!d) d = hex(id) + ":Skyrim.esm"; return { type: "form", desc: d }; }
function papyrus(metodo, id, args) { return mp.callPapyrusFunction("method", "ObjectReference", metodo, forma(id), args || []); }
function esiste(id) {
  try { const p = mp.get(id, "pos"); if (!p || !Array.isArray(p)) return false; } catch (e) { return false; }
  if (isNuovo(id)) { try { if (mp.get(id, "isDeleted")) return false; } catch (e) { } }
  return true;
}
function posOf(id) { try { const p = mp.get(id, "pos"); return Array.isArray(p) ? p.slice(0, 3) : null; } catch (e) { return null; } }
function rotOf(id) { try { const r = mp.get(id, "angle"); return Array.isArray(r) ? r.slice(0, 3) : null; } catch (e) { return null; } }
function cellaOf(id) { try { return String(mp.get(id, "worldOrCellDesc") || ""); } catch (e) { return ""; } }

// Sposta un oggetto creato da noi: MoveTo rispetto a un'ancora (l'oggetto stesso se e' gia' nel posto giusto, altrimenti l'admin)
function muoviNuovo(id, pos, rot, ancora) {
  const a = ancora || id;
  const ap = posOf(a);
  if (!ap) throw new Error("non trovo la posizione di " + hex(a));
  // prima la rotazione: MoveTo (senza "matchRotation") tiene quella dell'oggetto, e chi lo vede comparire lo riceve gia' girato
  papyrus("SetAngle", id, [rot[0], rot[1], rot[2]]);
  papyrus("MoveTo", id, [forma(a), pos[0] - ap[0], pos[1] - ap[1], pos[2] - ap[2], false]);
}
// Bauli, porte, mobili, attivatori creati da noi: nel gioco, una volta comparsi, non si ridisegnano dove li spostiamo
// (il gioco aggiorna la posizione ma il modello resta dov'era). Allora il server li ricrea nel punto nuovo: SkyMP li fa
// comparire a tutti gia' nel posto e nella rotazione giusti. Il contenuto del baule passa a quello nuovo.
function daRicreare(e) { return Array.isArray(CFG.ricrea_dopo_spostamento) && CFG.ricrea_dopo_spostamento.indexOf(e.tipo) >= 0; }
function cambiato(e, pos, rot) {
  if (!e.pos || !e.rot) return true;
  const dp = Math.hypot(pos[0] - e.pos[0], pos[1] - e.pos[1], pos[2] - e.pos[2]);
  const da = [0, 1, 2].reduce(function (m, i) { return Math.max(m, Math.abs(((rot[i] - e.rot[i]) % 360 + 540) % 360 - 180)); }, 0);
  return dp > 1 || da > 0.5;
}
// SkyMP riempie un contenitore con il bottino del gioco la prima volta che qualcuno lo apre, se nessuno gli ha mai
// dato un contenuto. Dargli un contenuto vuoto basta: non si riempie piu' (e quelli aggiunti da noi non si "ricaricano").
function svuota(id) {
  try { mp.set(id, "inventory", { entries: [] }); return true; } catch (x) { log("[VUOTO] " + hex(id) + " non svuotato: " + x); return false; }
}
function vuotoDaFare(tipo) { return !!CFG.contenitori_vuoti && tipo === "CONT"; }
function ricrea(actor, id, e, pos, rot) {
  const nid = mp.place(e.base);
  if (!nid) throw new Error("il server non ha ricreato l'oggetto (base 0x" + hex(e.base) + ")");
  const ancora = esiste(id) && cellaOf(id) === e.cella ? id : actor;
  try { muoviNuovo(nid, pos, rot, ancora); } catch (x) { try { papyrus("Delete", nid); } catch (x2) { } throw x; }
  let inv = null; try { inv = mp.get(id, "inventory"); } catch (x) { }
  if (inv && Array.isArray(inv.entries) && inv.entries.length) { try { mp.set(nid, "inventory", inv); } catch (x) { log("[RICREA] contenuto non copiato in " + hex(nid) + ": " + x); } }
  else if (vuotoDaFare(e.tipo)) svuota(nid);
  if (CFG.blocca_raccolta_oggetti && e.tipo === "MISC") { try { papyrus("BlockActivation", nid, [true]); } catch (x) { } }
  if (e.nascosto) { try { papyrus("Disable", nid, [false]); } catch (x) { } }
  try { papyrus("Delete", id); } catch (x) { log("[RICREA] Delete di " + hex(id) + " errore " + x); }
  ST.ricreati[id] = nid;
  spostaSerratura(id, nid);
  return nid;
}
function nascondi(id, si) {
  if (isNuovo(id)) { try { papyrus(si ? "Disable" : "Enable", id, [false]); } catch (e) { log("[NASCONDI] " + hex(id) + " errore " + e); } return; }
  let ok = false;
  try { mp.set(id, "isDisabled", !!si); ok = true; } catch (e) { }
  if (!ok) { try { papyrus(si ? "Disable" : "Enable", id, [false]); } catch (e) { log("[NASCONDI] " + hex(id) + " errore " + e); } }
}
// Gli originali della mappa: il server tiene la posizione nuova (cosi' chi entra dopo la riceve gia' giusta, se SkyMP la manda);
// la parte di gioco la applica comunque a ogni giocatore.
function muoviOriginale(id, pos, rot) {
  try { papyrus("SetPosition", id, [pos[0], pos[1], pos[2]]); } catch (e) { }
  try { papyrus("SetAngle", id, [rot[0], rot[1], rot[2]]); } catch (e) { }
}

// ------------------------------------------------------------------ sincronizzazione con i giocatori
function perClient(e) {
  const o = { i: e.id, p: e.pos, r: e.rot, s: e.scala, h: e.nascosto ? 1 : 0, n: e.nuovo ? 1 : 0 };
  if (e.nuovo && e.base) o.b = e.base;   // la base serve al gioco per riconoscere le copie fantasma dell'oggetto
  return o;
}
function mandaA(u, obj) { try { mp.sendCustomPacket(u, JSON.stringify(obj)); } catch (e) { } }
function mondoCompleto(u) {
  const lista = Object.keys(MONDO.oggetti).map(function (k) { return perClient(MONDO.oggetti[k]); });
  for (let i = 0; i < lista.length || i === 0; i += 400) mandaA(u, { customPacketType: "rbCkMondo", tutti: i === 0, lista: lista.slice(i, i + 400) });
}
function aTutti(diff) {
  online().forEach(function (a) { const u = userOf(a); if (u >= 0) mandaA(u, Object.assign({ customPacketType: "rbCkMondo" }, diff)); });
}
function annuncia(e) { aTutti({ lista: [perClient(e)] }); }
// oggetto tolto dall'elenco: x = applica un'ultima volta e poi dimentica (originale ripristinato o oggetto eliminato)
function annunciaTolto(id, fin) { aTutti({ lista: [Object.assign({ i: id, x: 1 }, fin || {})] }); }

// ------------------------------------------------------------------ catalogo: i record "piazzabili" dei file .esm
// Si legge una volta (qualche secondo) e si tiene in creation-kit-catalogo.json. Legge solo i gruppi principali dei tipi
// che servono (gli altri, tra cui celle e mondi, si saltano senza leggerli).
const TIPI_CATALOGO = ["STAT", "MSTT", "FURN", "CONT", "LIGH", "ACTI", "DOOR", "FLOR", "TREE", "MISC"];
function loadOrder() {
  const s = readJson("server-settings.json", {});
  return (Array.isArray(s.loadOrder) ? s.loadOrder : []).map(function (p) {
    p = String(p);
    if (path.isAbsolute(p) || /^[A-Za-z]:[\\/]/.test(p)) return p;
    return path.join(DIR, s.dataDir || "data", p);
  });
}
function firmaFile(files) {
  return files.map(function (f) { try { const st = fs.statSync(f); return path.basename(f) + ":" + st.size; } catch (e) { return path.basename(f) + ":?"; } }).join("|");
}
function leggiEsm(file, indice, out) {
  const fd = fs.openSync(file, "r");
  try {
    const size = fs.fstatSync(fd).size;
    const hb = Buffer.alloc(24);
    const rd = function (pos, n) { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, pos); return b; };
    // intestazione TES4: quanti master ha il file
    fs.readSync(fd, hb, 0, 24, 0);
    if (hb.toString("latin1", 0, 4) !== "TES4") throw new Error(path.basename(file) + " non sembra un file .esm");
    const tes4 = rd(24, hb.readUInt32LE(4));
    let masters = 0;
    for (let o = 0; o + 6 <= tes4.length;) { const ft = tes4.toString("latin1", o, o + 4), fsz = tes4.readUInt16LE(o + 4); if (ft === "MAST") masters++; o += 6 + fsz; }
    let pos = 24 + hb.readUInt32LE(4);
    while (pos + 24 <= size) {
      fs.readSync(fd, hb, 0, 24, pos);
      const tag = hb.toString("latin1", 0, 4), gsize = hb.readUInt32LE(4);
      if (tag !== "GRUP" || gsize < 24) break;
      const label = hb.toString("latin1", 8, 12), gtype = hb.readInt32LE(12);
      if (gtype === 0 && (TIPI_CATALOGO.indexOf(label) >= 0 || label === "KEYM")) {
        const blocco = rd(pos + 24, gsize - 24);
        let o = 0;
        while (o + 24 <= blocco.length) {
          const rt = blocco.toString("latin1", o, o + 4), rs = blocco.readUInt32LE(o + 4), flags = blocco.readUInt32LE(o + 8), fid = blocco.readUInt32LE(o + 12);
          if (rt === "GRUP") { o += rs; continue; }
          const inizio = o + 24, fine = inizio + rs;
          o = fine;
          if (rt !== label || (flags & 0x20)) continue;           // cancellato
          if ((fid >>> 24) !== masters) continue;                    // e' una modifica a un record di un altro file: c'e' gia'
          let d = blocco.slice(inizio, fine);
          if (flags & 0x40000) { if (!zlib) continue; try { d = zlib.inflateSync(d.slice(4)); } catch (e) { continue; } }
          let ed = "", mod = "";
          for (let q = 0, big = 0; q + 6 <= d.length;) {
            const ft = d.toString("latin1", q, q + 4); let fsz = d.readUInt16LE(q + 4);
            if (big) { fsz = big; big = 0; }
            if (ft === "XXXX") { big = d.readUInt32LE(q + 6); q += 6 + 4; continue; }
            if (ft === "EDID") ed = d.toString("latin1", q + 6, q + 6 + fsz).replace(/\0.*$/, "");
            else if (ft === "MODL") mod = d.toString("latin1", q + 6, q + 6 + fsz).replace(/\0.*$/, "");
            q += 6 + fsz;
          }
          const base = ((indice << 24) >>> 0) + (fid & 0xffffff);
          out.push([base, rt, ed, mod]);
        }
      }
      pos += gsize;
    }
  } finally { fs.closeSync(fd); }
}
const NOMI_CATEGORIE = {
  edifici: "Edifici e architettura", dungeon: "Dungeon, rovine e caverne", arredo: "Arredamento", contenitori: "Contenitori",
  luci: "Luci e fuochi", natura: "Natura (alberi, rocce, piante)", porte: "Porte", piccoli: "Oggetti piccoli (decorativi)",
  decor: "Decorazioni e clutter", effetti: "Effetti (fumo, nebbia, acqua...)", attivatori: "Attivatori e meccanismi", altro: "Altro",
};
// i modelli dei DLC e del Creation Club stanno in una cartella in piu' (DLC01\Architecture\...): si toglie
function senzaDlc(mod) { return String(mod).replace(/\//g, "\\").replace(/^(dlc0?[12]|_byoh|creationclub\\_shared|creationclub\\[^\\]+|creationclub)\\/i, ""); }
function daSaltare(mod, ed) {
  const m = senzaDlc(mod).toLowerCase(), e = String(ed).toLowerCase();
  return /^(sky|loadscreenart|lod|weapons|magic|interface|cameras|test|alphatest|actors|armor|clothes)\\/.test(m) || /\\lod\\|_lod(_|$)|^inv_|^1stperson|^test|loadscreen/.test(m + "|" + e) || /_lod_?\d*$/.test(e);
}
function categoria(tipo, mod, ed) {
  const m = senzaDlc(mod).toLowerCase();
  const e = String(ed).toLowerCase();
  if (tipo === "DOOR") return "porte";
  if (tipo === "CONT") return "contenitori";
  if (tipo === "LIGH") return "luci";
  if (tipo === "FURN") return "arredo";
  if (tipo === "TREE" || tipo === "FLOR") return "natura";
  if (tipo === "MISC") return "piccoli";
  if (tipo === "ACTI") return "attivatori";
  if (/^effects\\|\\fx|fog|smoke|mist/.test(m) || /fx|fog|smoke|mist/.test(e) && tipo === "MSTT") return "effetti";
  if (/^architecture\\/.test(m)) return "edifici";
  if (/^dungeons\\/.test(m)) return "dungeon";
  if (/^furniture\\/.test(m)) return "arredo";
  if (/^(landscape|plants|trees)\\/.test(m)) return "natura";
  if (/^clutter\\/.test(m)) return "decor";
  if (/candle|lantern|brazier|torch|campfire|fire/.test(m)) return "luci";
  return "altro";
}
function gruppo(mod, tipo) {
  const orig = String(mod).replace(/\//g, "\\");
  const dlc = /^dlc0?1\\/i.test(orig) ? " (Dawnguard)" : /^dlc0?2\\/i.test(orig) ? " (Dragonborn)" : /^_byoh\\/i.test(orig) ? " (Hearthfire)" : /^creationclub/i.test(orig) ? " (Creation Club)" : "";
  const p = senzaDlc(orig).split("\\").filter(Boolean);
  let g = p.length > 2 ? p[1] : (p.length === 2 ? p[0] : (tipo === "LIGH" ? "Luci invisibili (senza modello)" : tipo));
  g = NOMI.nomeCartella(g);
  return g.charAt(0).toUpperCase() + g.slice(1) + dlc;
}
function costruisciCatalogo(motivo) {
  const files = loadOrder();
  const firma = CATALOGO_VERSIONE + "#" + firmaFile(files);
  const vecchio = readJson(CATALOGO_FILE, null);
  if (vecchio && vecchio.firma === firma && Array.isArray(vecchio.voci)) { ST.catalogo = indicizza(vecchio.voci, vecchio.chiavi); return ST.catalogo; }
  const t0 = Date.now();
  const grezzi = [];
  files.forEach(function (f, i) { try { leggiEsm(f, i, grezzi); } catch (e) { log("[CATALOGO] " + path.basename(f) + ": " + e); } });
  const voci = [], chiavi = [];
  grezzi.forEach(function (r) {
    const base = r[0], tipo = r[1], ed = r[2], mod = r[3];
    if (tipo === "KEYM") { chiavi.push([base, ed, mod]); return; }   // le chiavi non si piazzano: servono alle serrature
    if (!mod && tipo !== "LIGH") return;                                  // niente modello: non si vede
    if (/marker/i.test(mod) || /marker$/i.test(ed) && tipo === "STAT") return;
    if (mod && daSaltare(mod, ed)) return;                              // cielo, schermate di caricamento, armi in prima persona, LOD...
    const c = categoria(tipo, mod, ed);
    voci.push([base, tipo, ed, mod.replace(/\.nif$/i, ""), c, gruppo(mod, tipo), NOMI.nomeItaliano(ed, mod, tipo)]);
  });
  try { fs.writeFileSync(fileOf(CATALOGO_FILE), JSON.stringify({ firma: firma, creato: new Date().toISOString(), voci: voci, chiavi: chiavi })); } catch (e) { log("[CATALOGO] scrittura fallita " + e); }
  log("[CATALOGO] (" + motivo + ") " + voci.length + " oggetti e " + chiavi.length + " chiavi da " + files.length + " file in " + (Date.now() - t0) + " ms");
  ST.catalogo = indicizza(voci, chiavi);
  return ST.catalogo;
}
// oggetti che non si offrono in "Aggiungi" (catalogo_escludi in creation-kit.json): inutili o senza effetto se piazzati a mano
function esclusoDalCatalogo(v) {
  const x = CFG.catalogo_escludi || {}, ed = String(v[2] || "").toLowerCase(), it = String(v[6] || "").toLowerCase();
  const min = function (l) { return (Array.isArray(l) ? l : []).map(function (t) { return String(t).toLowerCase().trim(); }).filter(Boolean); };
  const parole = it.split(/[^a-z0-9à-ÿ]+/);
  if (min(x.parole).some(function (p) { return parole.indexOf(p) >= 0; })) return true;
  if (min(x.nomi).some(function (n) { return it === n || it.replace(/ \d+$/, "") === n; })) return true;
  return min(x.editor_id).some(function (p) { return ed.indexOf(p) >= 0; });
}
function indicizza(voci, chiavi) {
  const cat = {}, perBase = {}, fuori = {};
  let nFuori = 0;
  voci.forEach(function (v, i) {
    perBase[v[0]] = i;   // anche gli esclusi: servono per riconoscere gli oggetti gia' nella mappa
    if (esclusoDalCatalogo(v)) { fuori[i] = 1; nFuori++; return; }
    const c = cat[v[4]] = cat[v[4]] || { n: 0, g: {} };
    c.n++; c.g[v[5]] = (c.g[v[5]] || 0) + 1;
  });
  const indice = Object.keys(NOMI_CATEGORIE).filter(function (k) { return cat[k]; }).map(function (k) {
    return { id: k, nome: NOMI_CATEGORIE[k], n: cat[k].n, gruppi: Object.keys(cat[k].g).sort().map(function (g) { return [g, cat[k].g[g]]; }) };
  });
  if (nFuori) log("[CATALOGO] " + nFuori + " oggetti tolti dall'elenco Aggiungi (catalogo_escludi)");
  return { voci: voci, fuori: fuori, visibili: voci.length - nFuori, perBase: perBase, indice: indice, chiavi: Array.isArray(chiavi) ? chiavi : [] };
}
function catalogo() {
  if (!ST.catalogo) { try { costruisciCatalogo("primo uso"); } catch (e) { log("[CATALOGO] errore " + (e && e.stack || e)); ST.catalogo = indicizza([]); } }
  return ST.catalogo;
}
function infoBase(base) {
  const c = catalogo();
  const i = c.perBase[base];
  if (i !== undefined) { const v = c.voci[i]; return { base: base, tipo: v[1], ed: v[2], mod: v[3], cat: v[4], it: v[6] || NOMI.nomeItaliano(v[2]) }; }
  let tipo = "", ed = "";
  try { const r = mp.lookupEspmRecordById(base); if (r && r.record) { tipo = String(r.record.type || ""); ed = String(r.record.editorId || ""); } } catch (e) { }
  return { base: base, tipo: tipo, ed: ed, mod: "", cat: "", it: ed ? NOMI.nomeItaliano(ed) : "" };
}
function cerca(req) {
  const c = catalogo();
  const parole = String(req.q || "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const cat = String(req.cat || ""), gr = String(req.gr || "");
  const da = Math.max(0, Math.floor(Number(req.da) || 0));
  const ris = [];
  let tot = 0;
  for (let i = 0; i < c.voci.length; i++) {
    const v = c.voci[i];
    if (c.fuori && c.fuori[i]) continue;
    if (cat && v[4] !== cat) continue;
    if (gr && v[5] !== gr) continue;
    if (parole.length) {
      const t = (v[2] + " " + v[3] + " " + hex(v[0]) + " " + (v[6] || "")).toLowerCase();
      let ok = true; for (let p = 0; p < parole.length; p++) if (t.indexOf(parole[p]) < 0) { ok = false; break; }
      if (!ok) continue;
    }
    if (tot >= da && ris.length < 150) ris.push([v[0], v[1], v[2], v[3], "", v[6] || v[2]]);
    tot++;
  }
  return { tipo: "risultati", da: da, tot: tot, lista: ris, q: req.q || "", cat: cat, gr: gr };
}

// ------------------------------------------------------------------ messaggi al menu dell'admin
function mandaUi(actor, o) {
  const u = userOf(actor);
  if (u < 0) return;
  o.seq = Date.now() * 1000 + (ST.seq = (ST.seq + 1) % 1000);
  mandaA(u, { customPacketType: "rbCkUi", ui: o });
}
function msg(actor, t) { mandaUi(actor, { tipo: "msg", msg: String(t) }); }
function vista(actor, m) {
  const c = catalogo();
  const pid = pidOf(actor);
  return {
    tipo: "vista", admin: true, msg: m || "",
    cat: c.indice, totCatalogo: c.visibili === undefined ? c.voci.length : c.visibili,
    recenti: ST.recenti[pid] || [],
    annullabili: (ST.annulla[pid] || []).length,
    modifiche: Object.keys(MONDO.oggetti).length,
    cfg: { distanza: CFG.distanza_piazza, raggio: CFG.raggio_vicini, scalaMin: CFG.scala_min, scalaMax: CFG.scala_max, sposta: !!CFG.sposta_dopo_piazzato },
  };
}
// ------------------------------------------------------------------ cosa non si nasconde
// Nascondi e' per gli oggetti di scena (piante, casse, fieno, cartelli, tavoli, rovine piccole...). I pezzi che reggono il
// mondo (muri, pavimenti, scale, ponti, soffitti, blocchi delle rovine, stanze e corridoi dei dungeon) non si nascondono:
// si cade nel vuoto (13/12: blocchi del pavimento di un dungeon nascosti). Nemmeno marcatori e trigger: li usano gli
// script di missioni e trappole, e nel gioco non si vedono comunque. Spostarli resta possibile.
const STRUTTURA = /wall|floor|flr|ceil|stair|step|bridge|roof|pillar|column|platform|foundation|hall|corridor|tunnel|ramp|walkway|balcon|block|beam|support|arch|doorway|doorframe|entrance|tower|room|rm[a-z0-9]|plank|deck|dock|scaffold|gate|castle|house|shack|tent/i;
const SCENA = /vine|ivy|moss|rubble|debris|cobweb|spiderweb|banner|rug|carpet|hay|straw|scatter|leaves|clutter|sign|sack|crate|barrel|basket/i;
function baseDiRef(id) {
  try { const b = mp.get(id, "baseId"); if (b) return b; } catch (e) { }
  try {
    const rr = mp.lookupEspmRecordById(id), rec = rr && rr.record;
    const nf = rec && rec.fields && rec.fields.find(function (f) { return f.type === "NAME"; });
    if (nf && nf.data) return ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0);
  } catch (e) { }
  return 0;
}
function nonSiNasconde(id, base) {
  if (!CFG.proteggi_strutture || isNuovo(id)) return "";
  const ib = infoBase(Number(base) || baseDiRef(id));
  const ed = String(ib.ed || "");
  if (/marker|trigger/i.test(ed)) return "è un marcatore o un trigger: lo usano missioni e trappole, e nel gioco non si vede comunque";
  if (ib.cat === "natura" || ib.cat === "arredo" || ib.cat === "decor" || ib.cat === "piccoli" || ib.cat === "contenitori" || ib.cat === "luci") return "";
  if (STRUTTURA.test(ed) && !SCENA.test(ed)) return "è un pezzo di struttura (muro, pavimento, scala, ponte...): nascosto si cadrebbe nel vuoto. Puoi spostarlo";
  return "";
}

function infoOggetto(id, extra) {
  const e = MONDO.oggetti[id];
  const base = Number((extra && extra.base) || (e && e.base) || 0);
  const ib = infoBase(base);
  const o = Object.assign({ id: id, base: base, ed: ib.ed, it: ib.it, tipo: ib.tipo, mod: ib.mod, nuovo: isNuovo(id), modificato: !!e, nascosto: !!(e && e.nascosto), orig: e && e.orig || null }, e ? { pos: e.pos, rot: e.rot, scala: e.scala } : {});
  const sr = MONDO.serrature && MONDO.serrature[id];
  if (sr || ib.tipo === "DOOR" || ib.tipo === "CONT") {
    o.serr = sr ? serrPerAdmin(sr) : null;
    o.giocatori = online().map(function (a) { return [pidOf(a), nomeOf(a)]; }).filter(function (x) { return x[0] >= 0; });
  }
  return o;
}

// ------------------------------------------------------------------ annulla
function ricordaAnnulla(actor, id, prima, cosa) {
  const pid = pidOf(actor);
  const s = ST.annulla[pid] = ST.annulla[pid] || [];
  s.push({ id: id, prima: copia(prima), cosa: cosa });
  while (s.length > CFG.annulla_max) s.shift();
}
function recente(actor, ib) {
  const pid = pidOf(actor);
  const r = (ST.recenti[pid] || []).filter(function (x) { return x[0] !== ib.base; });
  r.unshift([ib.base, ib.tipo, ib.ed, ib.mod, "", ib.it || ib.ed]);
  ST.recenti[pid] = r.slice(0, 15);
}

// ------------------------------------------------------------------ controlli sui numeri che arrivano dal gioco
function vec(v, max) {
  if (!Array.isArray(v) || v.length < 3) return null;
  const o = [Number(v[0]), Number(v[1]), Number(v[2])];
  for (let i = 0; i < 3; i++) if (!Number.isFinite(o[i]) || Math.abs(o[i]) > max) return null;
  return o;
}
function angolo(a) { a = a % 360; if (a < 0) a += 360; return Math.round(a * 100) / 100; }
function rotN(v) { const r = vec(v, 1e5); return r ? r.map(angolo) : null; }
function scalaN(s) { const n = Number(s); if (!Number.isFinite(n)) return 1; return Math.round(Math.max(CFG.scala_min, Math.min(CFG.scala_max, n)) * 1000) / 1000; }
function vicinoA(actor, pos) {
  const ld = luogoOf(actor);
  if (!ld) return false;
  return Math.hypot(pos[0] - ld.pos[0], pos[1] - ld.pos[1], pos[2] - ld.pos[2]) <= CFG.distanza_max;
}

// ------------------------------------------------------------------ le operazioni
function piazza(actor, base, pos, rot, scala, chi) {
  const nNuovi = Object.keys(MONDO.oggetti).filter(isNuovo).length;
  if (nNuovi >= CFG.max_oggetti_nuovi) throw new Error("ci sono già " + nNuovi + " oggetti creati (massimo " + CFG.max_oggetti_nuovi + ", si cambia in creation-kit.json)");
  const id = mp.place(base);
  if (!id) throw new Error("il server non ha creato l'oggetto (base 0x" + hex(base) + ")");
  try { muoviNuovo(id, pos, rot, actor); } catch (e) { try { papyrus("Delete", id); } catch (e2) { } throw e; }
  const ib = infoBase(base);
  if (CFG.blocca_raccolta_oggetti && ib.tipo === "MISC") { try { papyrus("BlockActivation", id, [true]); } catch (e) { } }
  if (vuotoDaFare(ib.tipo)) svuota(id);
  const e = { id: id, nuovo: true, base: base, ed: ib.ed, tipo: ib.tipo, pos: posOf(id) || pos, rot: rot, scala: scala, nascosto: false, cella: cellaOf(id), autore: chi, data: new Date().toISOString() };
  MONDO.oggetti[id] = e;
  salvaMondo();
  annuncia(e);
  return e;
}
function trasforma(actor, id, pos, rot, scala, nascosto, prima, chi) {
  const vecchio = MONDO.oggetti[id];
  let e = vecchio ? copia(vecchio) : null;
  const idPrima = id;
  if (isNuovo(id)) {
    if (!e) throw new Error("questo oggetto l'ha creato un altro sistema della gamemode (per esempio i forzieri dei giganti): non lo tocco per non romperlo");
    if (pos && rot) {
      if (daRicreare(e) && cambiato(e, pos, rot)) {
        id = ricrea(actor, id, e, pos, rot);
        delete MONDO.oggetti[idPrima]; e.id = id;
        annunciaTolto(idPrima, { d: 1 });
      } else muoviNuovo(id, pos, rot, esiste(id) && cellaOf(id) === e.cella ? null : actor);
    }
  } else {
    if (!e) {
      const p0 = posOf(id) || (prima && vec(prima.pos, 1e7)), r0 = rotOf(id) || (prima && rotN(prima.rot)) || [0, 0, 0];
      const ib = infoBase(Number(prima && prima.base) || 0);
      e = { id: id, nuovo: false, base: ib.base, ed: ib.ed, tipo: ib.tipo, orig: { pos: p0 || pos, rot: r0, scala: prima && Number(prima.scala) > 0 ? Number(prima.scala) : 1 }, pos: p0 || pos, rot: r0, scala: prima && Number(prima.scala) > 0 ? Number(prima.scala) : 1, nascosto: false, cella: cellaOf(id), autore: chi, data: new Date().toISOString() };
    }
    if (pos && rot) muoviOriginale(id, pos, rot);
  }
  if (pos) e.pos = pos;
  if (rot) e.rot = rot;
  if (scala) e.scala = scala;
  if (nascosto !== undefined && !!nascosto !== !!e.nascosto) { nascondi(id, nascosto); e.nascosto = !!nascosto; }
  e.modificato_da = chi; e.data = new Date().toISOString();
  if (isNuovo(id)) { const c = cellaOf(id); if (c) e.cella = c; }
  MONDO.oggetti[id] = e;
  salvaMondo();
  annuncia(e);
  return { e: e, prima: vecchio, ricreato: id !== idPrima };
}
// riporta un oggetto allo stato "prima" (null = come non fosse mai stato toccato)
function riportaA(actor, id, prima) {
  const ora = MONDO.oggetti[id];
  if (isNuovo(id)) {
    if (!prima) {   // annullo la creazione: lo elimino
      try { papyrus("Delete", id); } catch (e) { }
      delete MONDO.oggetti[id]; salvaMondo(); annunciaTolto(id, { d: 1 });
      return "eliminato";
    }
    if (!ora || !esiste(id)) {   // era stato eliminato: lo ricreo uguale (con un ID nuovo)
      if (!vicinoA(actor, prima.pos)) throw new Error("per ricrearlo devi essere vicino a dove stava");
      const e = piazza(actor, prima.base, prima.pos, prima.rot, prima.scala, prima.autore || "");
      if (e.id !== id) ST.ricreati[id] = e.id;
      if (prima.nascosto) trasforma(actor, e.id, null, null, null, true, null, prima.autore || "");
      return "ricreato";
    }
    trasforma(actor, id, prima.pos, prima.rot, prima.scala, prima.nascosto, null, "annulla");
    return "riportato com'era";
  }
  if (!prima) {   // originale della mappa: torna com'era nel gioco
    if (!ora) return "era già com'era";
    if (ora.orig) muoviOriginale(id, ora.orig.pos, ora.orig.rot);
    if (ora.nascosto) nascondi(id, false);
    delete MONDO.oggetti[id]; salvaMondo();
    annunciaTolto(id, ora.orig ? { p: ora.orig.pos, r: ora.orig.rot, s: ora.orig.scala, h: 0, eraNascosto: ora.nascosto ? 1 : 0 } : { h: 0, eraNascosto: 1 });
    return "tornato com'era nel gioco";
  }
  if (!ora) {   // era stato ripristinato: si riparte dallo stato originale che avevamo salvato
    const base = copia(prima);
    if (base.orig) { base.pos = base.orig.pos; base.rot = base.orig.rot; base.scala = base.orig.scala; }
    base.nascosto = false;
    MONDO.oggetti[id] = base;
  }
  trasforma(actor, id, prima.pos, prima.rot, prima.scala, prima.nascosto, null, "annulla");
  return "riportato com'era";
}

// ------------------------------------------------------------------ serrature e chiavi
// serrature[id] = { id, base, ed, tipo, prop: {pid, nome}, etichetta, codice, chiave (nome della chiave), chiusa, scass,
//                   livello (0 principiante ... 100 maestro), apertaFino (scasso riuscito), da, data }
// La chiave e' un oggetto vero nell'inventario, con un nome tutto suo ("Chiave: Casa di Mario [K7Q2]"): apre quella
// serratura e solo quella. Il server controlla la chiave quando qualcuno apre la porta o il baule (mp.onActivate).
if (!MONDO.serrature) MONDO.serrature = {};
const LIVELLI = [[0, "Principiante"], [25, "Apprendista"], [50, "Adepto"], [75, "Esperto"], [100, "Maestro"]];
const GRIMALDELLO = 0xA;
function livelloN(v) { v = Number(v); if (!isFinite(v)) v = 50; return LIVELLI.reduce(function (b, x) { return Math.abs(x[0] - v) < Math.abs(b - v) ? x[0] : b; }, 50); }
function nomeLivello(l) { const x = LIVELLI.find(function (y) { return y[0] === l; }); return x ? x[1] : String(l); }
function aperta(s) { return !s.chiusa || (s.apertaFino && Date.now() < s.apertaFino); }
function serrPerAdmin(s) {
  return { prop: s.prop, etichetta: s.etichetta, chiave: s.chiave, chiusa: !!s.chiusa, scass: !!s.scass, livello: s.livello, livNome: nomeLivello(s.livello),
    scassinataFino: s.apertaFino && Date.now() < s.apertaFino ? s.apertaFino : 0, da: s.da, data: s.data };
}
function chiaveBase() {
  if (Number(CFG.chiave_base) > 0) return Number(CFG.chiave_base) >>> 0;
  if (ST.chiaveBase) return ST.chiaveBase;
  const ch = (catalogo().chiavi || []).filter(function (k) { return (k[0] >>> 24) === 0; });   // solo Skyrim.esm
  const pref = ch.filter(function (k) { return /key/i.test(k[2] || "") && !/dlc|cc|test/i.test(k[1] || ""); });
  const k = (pref.length ? pref : ch).sort(function (a, b) { return a[0] - b[0]; })[0];
  if (!k) throw new Error("non trovo nessuna chiave nei file del gioco: metti \"chiave_base\" in creation-kit.json");
  ST.chiaveBase = k[0] >>> 0;
  log("[SERRATURA] per le chiavi uso " + (k[1] || "?") + " [0x" + hex(k[0]) + "]");
  return ST.chiaveBase;
}
function nuovoCodice() {
  const lettere = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c = "";
  for (let i = 0; i < 4; i++) c += lettere.charAt(Math.floor(Math.random() * lettere.length));
  const usati = {}; Object.keys(MONDO.serrature).forEach(function (k) { usati[MONDO.serrature[k].codice] = 1; });
  return usati[c] ? nuovoCodice() : c;
}
function nomeChiave(etichetta, codice) { return "Chiave: " + String(etichetta).slice(0, 60) + " [" + codice + "]"; }
function inventario(actor) { let inv = null; try { inv = mp.get(actor, "inventory"); } catch (e) { } return inv && Array.isArray(inv.entries) ? inv : { entries: [] }; }
function chiaviDi(actor) {   // nomi delle chiavi che il giocatore ha addosso
  const n = {}; inventario(actor).entries.forEach(function (e) { if (e && e.name && e.count > 0 && /^Chiave: .*\[[A-Z0-9]{4}\]$/.test(e.name)) n[e.name] = 1; }); return n;
}
function haChiave(actor, s) { return !!chiaviDi(actor)[s.chiave]; }
function daiChiave(actor, s) {
  const inv = inventario(actor);
  const entries = inv.entries.slice();
  entries.push({ baseId: chiaveBase(), count: 1, name: s.chiave });
  mp.set(actor, "inventory", { entries: entries });
}
function attoreDiPid(pid) { const a = online().find(function (x) { return pidOf(x) === pid; }); return a || 0; }
function spostaSerratura(da, a) {
  const s = MONDO.serrature[da]; if (!s) return;
  delete MONDO.serrature[da]; s.id = a; MONDO.serrature[a] = s; salvaMondo(); sincronizzaSerrature(true);
}
function avvisa(actor, t) { const u = userOf(actor); if (u >= 0) mandaA(u, { customPacketType: "rbNotify", text: String(t) }); }
// Stato delle serrature per un giocatore: k = ha la chiave (o e' admin con il passepartout), a = aperta per tutti
function serrPerGiocatore(actor, admin) {
  const mie = chiaviDi(actor), now = Date.now();
  return Object.keys(MONDO.serrature).map(function (k) {
    const s = MONDO.serrature[k];
    return { i: s.id, c: s.chiusa ? 1 : 0, s: s.scass ? 1 : 0, l: s.livello, a: s.apertaFino && now < s.apertaFino ? 1 : 0, k: mie[s.chiave] || (admin && CFG.admin_passepartout) ? 1 : 0 };
  });
}
function sincronizzaSerrature(subito) {
  if (!ST.serrInviate) ST.serrInviate = {};
  online().forEach(function (a) {
    const u = userOf(a); if (u < 0) return;
    const lista = serrPerGiocatore(a, isAdmin(a)), j = JSON.stringify(lista);
    if (!subito && ST.serrInviate[u] === j) return;
    ST.serrInviate[u] = j;
    mandaA(u, { customPacketType: "rbCkSerr", lista: lista, tasto: CFG.tasto_serratura, tastoNome: CFG.tasto_serratura_nome });
  });
}
// ogni 2 secondi: chi ha preso o perso una chiave, scassi scaduti (la serratura si richiude)
if (ST.serrTimer) clearInterval(ST.serrTimer);
ST.serrTimer = setInterval(function () {
  try {
    const now = Date.now(); let cambio = false;
    Object.keys(MONDO.serrature).forEach(function (k) { const s = MONDO.serrature[k]; if (s.apertaFino && now >= s.apertaFino) { s.apertaFino = 0; cambio = true; log("[SERRATURA] " + descSerr(s) + ": lo scasso e' scaduto, di nuovo chiusa"); } });
    if (cambio) salvaMondo();
    sincronizzaSerrature(false);
  } catch (e) { }
}, 2000);
function descSerr(s) { return (s.etichetta || s.ed || "?") + " (" + hex(s.id) + ", di " + (s.prop && s.prop.nome || "?") + ")"; }
function vicinoOggetto(actor, id, max) {
  const ld = luogoOf(actor), p = posOf(id);
  if (!ld || !p) return false;
  return Math.hypot(ld.pos[0] - p[0], ld.pos[1] - p[1], ld.pos[2] - p[2]) <= max;
}
// Apertura di porte e contenitori: chiuso a chiave e niente chiave -> bloccato
function serraturaBlocca(target, caster) {
  const s = MONDO.serrature[target >>> 0];
  if (!s || aperta(s)) return false;
  if (userOf(caster) < 0) return false;   // non e' un giocatore (NPC, creature): non tocchiamo
  if (haChiave(caster, s)) return false;
  if (CFG.admin_passepartout && isAdmin(caster)) return false;
  const now = Date.now(), k = caster + ":" + target;
  ST.serrAvvisi = ST.serrAvvisi || {};
  if (!ST.serrAvvisi[k] || now - ST.serrAvvisi[k] > 3000) {
    ST.serrAvvisi[k] = now;
    avvisa(caster, s.scass ? "Chiuso a chiave (serratura: " + nomeLivello(s.livello) + "). Serve la chiave, o un grimaldello." : "Chiuso a chiave: serve la chiave.");
  }
  return true;
}
const _prevAttiva = typeof mp.onActivate === "function" ? (mp.onActivate.__rbCk ? mp.onActivate.__prev : mp.onActivate) : null;
const _ckAttiva = function (target, caster) {
  try { if (global.__rbCkPorta && global.__rbCkPorta(target, caster)) return false; } catch (e) { log("[PORTA] errore " + e); }   // porte aggiunte: decorazioni
  try { if (serraturaBlocca(target, caster)) return false; } catch (e) { log("[SERRATURA] errore " + e); }
  return _prevAttiva ? _prevAttiva(target, caster) : true;
};
_ckAttiva.__rbCk = true; _ckAttiva.__prev = _prevAttiva;
mp.onActivate = _ckAttiva;

// richieste dei giocatori (anche non admin): scasso e chiudi/apri con la propria chiave
function gestisciGiocatore(actor, req, op, id) {
  const s = MONDO.serrature[id];
  const chi = nomeOf(actor) + " (" + pidOf(actor) + ")";
  if (op === "scasso") {   // minigioco finito: grimaldelli rotti tolti anche sul server; se e' riuscito la serratura si apre per qualche minuto
    const usati = Math.max(0, Math.min(50, Math.floor(Number(req.usati) || 0)));
    if (usati > 0) {
      const inv = inventario(actor);
      let resto = usati;
      const out = inv.entries.map(function (e) { if (e.baseId !== GRIMALDELLO || resto <= 0) return e; const tolti = Math.min(resto, e.count); resto -= tolti; return Object.assign({}, e, { count: e.count - tolti }); }).filter(function (e) { return e.count > 0; });
      try { mp.set(actor, "inventory", { entries: out }); } catch (e) { }
    }
    if (!s) return true;
    if (!req.ok) { log("[SCASSO] " + chi + " ha provato a scassinare " + descSerr(s) + " senza riuscirci (grimaldelli rotti " + usati + ")"); return true; }
    if (!s.chiusa || aperta(s)) return true;
    if (!s.scass) { log("[SCASSO] " + chi + ": " + descSerr(s) + " non si puo' scassinare, richiesta ignorata"); return true; }
    if (!vicinoOggetto(actor, id, 600)) { log("[SCASSO] " + chi + ": troppo lontano da " + descSerr(s) + ", richiesta ignorata"); return true; }
    s.apertaFino = Date.now() + Math.max(1, Number(CFG.scasso_minuti) || 5) * 60000;
    salvaMondo();
    log("[SCASSO] " + chi + " ha scassinato " + descSerr(s) + " (grimaldelli rotti " + usati + ")");
    avvisa(actor, "Serratura scassinata: resta aperta per " + (Number(CFG.scasso_minuti) || 5) + " minuti.");
    const prop = s.prop && attoreDiPid(s.prop.pid);
    if (prop && prop !== actor) avvisa(prop, "Qualcuno ha scassinato la serratura: " + (s.etichetta || s.ed || "un tuo oggetto") + ".");
    sincronizzaSerrature(true);
    return true;
  }
  if (op === "serratura_gira") {   // chi ha la chiave chiude o apre la serratura che guarda
    if (!s) return true;
    if (!haChiave(actor, s) && !isAdmin(actor)) { avvisa(actor, "Non hai la chiave di questa serratura."); return true; }
    if (!vicinoOggetto(actor, id, 400)) { avvisa(actor, "Sei troppo lontano."); return true; }
    s.chiusa = !s.chiusa; s.apertaFino = 0;
    salvaMondo();
    log("[SERRATURA] " + chi + (s.chiusa ? " chiude a chiave " : " apre ") + descSerr(s));
    avvisa(actor, s.chiusa ? "Chiuso a chiave." : "Serratura aperta: ora chiunque puo' entrare.");
    sincronizzaSerrature(true);
    return true;
  }
  return false;
}
// richieste dell'admin dal Creation Kit
function gestisciSerratura(actor, req, op, id, chi) {
  if (op === "serratura") {   // crea o cambia: proprietario, nome, chiusa, scassinabile, difficolta'
    if (!id) { msg(actor, "Nessun oggetto."); return; }
    const ib = infoBase(Number(req.base) || (MONDO.oggetti[id] && MONDO.oggetti[id].base) || (MONDO.serrature[id] && MONDO.serrature[id].base) || 0);
    if (!MONDO.serrature[id] && ib.tipo !== "DOOR" && ib.tipo !== "CONT") { msg(actor, "Si possono chiudere a chiave solo porte, cancelli e contenitori."); return; }
    if (!MONDO.serrature[id] && portaAggiunta(id)) { msg(actor, "Le porte aggiunte col Creation Kit sono decorazioni e non si aprono: la serratura va su porte originali e contenitori."); return; }
    const pid = Math.floor(Number(req.prop));
    const pa = attoreDiPid(pid);
    let s = MONDO.serrature[id];
    const nuovoProp = !s || !s.prop || s.prop.pid !== pid;
    if (nuovoProp && !pa) { msg(actor, "Scegli un proprietario tra i giocatori collegati: la chiave gli arriva nell'inventario."); return; }
    const etichetta = String(req.etichetta || "").replace(/[\[\]\r\n]/g, " ").trim().slice(0, 60) || (s && s.etichetta) || ib.it || ib.ed || "serratura";
    if (!s) s = MONDO.serrature[id] = { id: id, base: ib.base, ed: ib.ed, tipo: ib.tipo, codice: nuovoCodice(), da: chi, data: new Date().toISOString() };
    if (nuovoProp) { s.codice = nuovoCodice(); s.prop = { pid: pid, nome: nomeOf(pa) }; }   // nuovo proprietario: serratura cambiata, le chiavi vecchie non aprono piu'
    s.etichetta = etichetta;
    s.chiave = nomeChiave(etichetta, s.codice);
    s.chiusa = req.chiusa === undefined ? true : !!req.chiusa;
    s.scass = !!req.scass;
    s.livello = livelloN(req.livello);
    s.apertaFino = 0; s.modificata_da = chi; s.data = new Date().toISOString();
    if (nuovoProp) daiChiave(pa, s);
    salvaMondo();
    log("[SERRATURA] " + chi + (nuovoProp ? " mette la serratura a " : " cambia ") + descSerr(s) + ": " + (s.chiusa ? "chiusa" : "aperta") + ", " + (s.scass ? "scassinabile (" + nomeLivello(s.livello) + ")" : "solo con la chiave") + (nuovoProp ? ", chiave data a " + s.prop.nome : ""));
    if (nuovoProp && pa !== actor) avvisa(pa, "Hai ricevuto una chiave: " + s.chiave);
    sincronizzaSerrature(true);
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id, { base: s.base }), msg: nuovoProp ? "Serratura messa: chiave data a " + s.prop.nome + "." : "Serratura aggiornata." });
    return;
  }
  if (op === "serratura_chiave") {   // una copia della chiave a un altro giocatore
    const s = MONDO.serrature[id]; if (!s) { msg(actor, "Questo oggetto non ha una serratura."); return; }
    const pa = attoreDiPid(Math.floor(Number(req.a)));
    if (!pa) { msg(actor, "Quel giocatore non è collegato."); return; }
    daiChiave(pa, s);
    log("[SERRATURA] " + chi + " da' una copia della chiave di " + descSerr(s) + " a " + nomeOf(pa));
    if (pa !== actor) avvisa(pa, "Hai ricevuto una chiave: " + s.chiave);
    sincronizzaSerrature(true);
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id, { base: s.base }), msg: "Copia della chiave data a " + nomeOf(pa) + "." });
    return;
  }
  if (op === "serratura_togli") {
    const s = MONDO.serrature[id]; if (!s) { msg(actor, "Questo oggetto non ha una serratura."); return; }
    delete MONDO.serrature[id]; salvaMondo();
    log("[SERRATURA] " + chi + " toglie la serratura di " + descSerr(s));
    sincronizzaSerrature(true);
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id, { base: s.base }), msg: "Serratura tolta: ora chiunque lo apre (le chiavi non servono più)." });
    return;
  }
}
const OPS_SERRATURA = { serratura: 1, serratura_chiave: 1, serratura_togli: 1 };

function gestisci(actor, req) {
  if (!actor || !req || typeof req !== "object") return;
  const op = String(req.op || "");
  const u = userOf(actor);
  if (op === "ciao") { log("[CLIENT] la parte di gioco è partita per il giocatore " + pidOf(actor) + (isAdmin(actor) ? " (admin)" : "")); if (u >= 0) { ST.utenti[u] = actor; mondoCompleto(u); if (ST.serrInviate) delete ST.serrInviate[u]; sincronizzaSerrature(false); } return; }
  if (op === "apri") log("[APRI] richiesta dal giocatore " + pidOf(actor) + (isAdmin(actor) ? " (admin)" : " (non admin)"));   // tutti i giocatori: ricevono le modifiche
  if (op === "scasso" || op === "serratura_gira") { gestisciGiocatore(actor, req, op, finale(Number(req.id) >>> 0)); return; }
  if (!isAdmin(actor)) {
    log("[RIFIUTO] " + op + " da giocatore " + pidOf(actor) + " (non admin)");
    mandaUi(actor, { tipo: "vista", admin: false });
    if (u >= 0) mandaA(u, { customPacketType: "rbNotify", text: "Il Creation Kit è riservato agli admin." });
    return;
  }
  if (u >= 0) ST.utenti[u] = actor;
  const chi = nomeOf(actor) + " (" + pidOf(actor) + ")";
  const id = finale(Number(req.id) >>> 0);   // un oggetto ricreato dopo uno spostamento ha un ID nuovo

  if (op === "apri") { mandaUi(actor, vista(actor)); return; }
  if (OPS_SERRATURA[op]) { gestisciSerratura(actor, req, op, id, chi); return; }
  if (op === "cerca") { mandaUi(actor, cerca(req)); return; }
  if (op === "catalogo_rifai") { ST.catalogo = null; try { fs.unlinkSync(fileOf(CATALOGO_FILE)); } catch (e) { } catalogo(); mandaUi(actor, vista(actor, "Catalogo riletto: " + ST.catalogo.voci.length + " oggetti.")); return; }

  if (op === "piazza" || op === "duplica") {
    let base = Math.floor(Number(req.base));
    let rot = rotN(req.rot) || [0, 0, 0], scala = scalaN(req.scala || 1);
    if (op === "duplica") {
      const src = MONDO.oggetti[id];
      base = Number(req.base) || (src && src.base) || 0;
      if (src && !req.rot) rot = src.rot;
      if (src && !req.scala) scala = src.scala || 1;
    }
    const pos = vec(req.pos, 1e7);
    if (!(base > 0) || base > 0xfeffffff) { msg(actor, "Oggetto non valido."); return; }
    if (!pos || !vicinoA(actor, pos)) { msg(actor, "Posizione non valida o troppo lontana da te."); return; }
    const e = piazza(actor, base, pos, rot, scala, chi);
    ricordaAnnulla(actor, e.id, null, "aggiunto " + (e.ed || hex(base)));
    recente(actor, infoBase(base));
    const suolo = op !== "piazza" || req.suolo === undefined ? "" : (req.suolo ? ", suolo misurato" : ", suolo non trovato: altezza dell'admin");
    log("[PIAZZA] " + chi + " aggiunge " + (e.ed || "?") + " [0x" + hex(base) + "] id " + hex(e.id) + " a " + e.pos.map(Math.round).join(",") + " (" + e.cella + suolo + ")");
    mandaUi(actor, { tipo: "piazzato", ogg: infoOggetto(e.id), msg: (op === "duplica" ? "Duplicato: " : "Aggiunto: ") + (e.ed || "0x" + hex(base)) + ".", recenti: ST.recenti[pidOf(actor)], annullabili: ST.annulla[pidOf(actor)].length, sposta: !!CFG.sposta_dopo_piazzato });
    return;
  }

  if (op === "seleziona") {
    if (!id) { msg(actor, "Nessun oggetto."); return; }
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id, { base: Number(req.base) || 0 }) });
    return;
  }

  if (op === "vicini") {
    const lista = (Array.isArray(req.lista) ? req.lista : []).slice(0, 120).map(function (x) {
      const i = Number(x[0]) >>> 0, b = Number(x[1]) >>> 0, ib = infoBase(b), e = MONDO.oggetti[i];
      return [i, b, Math.round(Number(x[2]) || 0), String(x[3] || "").slice(0, 60), ib.ed, ib.tipo, e ? (e.nuovo ? "nuovo" : e.nascosto ? "nascosto" : "modificato") : "", ib.it || ib.ed];
    });
    mandaUi(actor, { tipo: "vicini", lista: lista });
    return;
  }

  if (op === "trasforma") {
    const pos = vec(req.pos, 1e7), rot = rotN(req.rot), scala = scalaN(req.scala);
    if (!id || !pos || !rot) { msg(actor, "Valori non validi."); return; }
    if (!vicinoA(actor, pos)) { msg(actor, "Troppo lontano da te: avvicinati (massimo " + CFG.distanza_max + " unità)."); return; }
    const r = trasforma(actor, id, pos, rot, scala, undefined, req.prima, chi);
    ricordaAnnulla(actor, id, r.prima, "spostato " + (r.e.ed || hex(id)));
    log("[SPOSTA] " + chi + " " + (r.e.ed || "?") + " id " + hex(id) + (r.ricreato ? " (ricreato nel punto nuovo come " + hex(r.e.id) + ")" : "") + " -> pos " + pos.map(Math.round).join(",") + " rot " + rot.join(",") + " scala " + scala);
    mandaUi(actor, Object.assign({ tipo: "selezione", ogg: infoOggetto(r.e.id), msg: "Salvato per tutti.", annullabili: ST.annulla[pidOf(actor)].length }, r.ricreato ? { ricreato: 1, vecchio: id } : {}));
    return;
  }

  if (op === "nascondi" || op === "mostra") {
    if (!id) { msg(actor, "Nessun oggetto."); return; }
    const e0 = MONDO.oggetti[id];
    if (op === "nascondi") {
      const no = nonSiNasconde(id, (e0 && e0.base) || (req.prima && req.prima.base));
      if (no) { log("[NASCONDI] rifiutato " + chi + " id " + hex(id) + ": " + no); msg(actor, "Questo non si nasconde: " + no + "."); return; }
    }
    const p = (req.prima && vec(req.prima.pos, 1e7)) || (e0 && e0.pos) || posOf(id);
    if (!p) { msg(actor, "Non trovo l'oggetto."); return; }
    const r = trasforma(actor, id, null, null, null, op === "nascondi", Object.assign({}, req.prima || {}, { pos: p, rot: (req.prima && req.prima.rot) || (e0 && e0.rot) }), chi);
    if (!r.e.pos) r.e.pos = p;
    ricordaAnnulla(actor, id, r.prima, (op === "nascondi" ? "nascosto " : "mostrato ") + (r.e.ed || hex(id)));
    log("[" + op.toUpperCase() + "] " + chi + " " + (r.e.ed || "?") + " id " + hex(id));
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id), msg: op === "nascondi" ? "Nascosto per tutti." : "Di nuovo visibile.", annullabili: ST.annulla[pidOf(actor)].length });
    return;
  }

  if (op === "elimina") {
    if (!id) { msg(actor, "Nessun oggetto."); return; }
    if (!isNuovo(id)) {   // gli originali della mappa non si possono cancellare dal file: si nascondono
      req.op = "nascondi"; gestisci(actor, req); return;
    }
    const e = MONDO.oggetti[id];
    if (!e) { msg(actor, "Questo oggetto non è stato creato col Creation Kit: non lo elimino."); return; }
    try { papyrus("Delete", id); } catch (x) { log("[ELIMINA] Delete errore " + x); }
    delete MONDO.oggetti[id]; if (MONDO.serrature[id]) { delete MONDO.serrature[id]; sincronizzaSerrature(true); } salvaMondo(); annunciaTolto(id, { d: 1 });
    ricordaAnnulla(actor, id, e, "eliminato " + (e.ed || hex(id)));
    log("[ELIMINA] " + chi + " " + (e.ed || "?") + " id " + hex(id));
    mandaUi(actor, { tipo: "eliminato", id: id, msg: "Eliminato.", annullabili: ST.annulla[pidOf(actor)].length });
    return;
  }

  if (op === "ripristina") {   // originale della mappa: torna com'era nel gioco
    if (!id || isNuovo(id)) { msg(actor, "Si possono ripristinare solo gli oggetti originali della mappa."); return; }
    const e = MONDO.oggetti[id];
    if (!e) { msg(actor, "Questo oggetto è già com'era."); return; }
    const esito = riportaA(actor, id, null);
    ricordaAnnulla(actor, id, e, "ripristinato " + (e.ed || hex(id)));
    log("[RIPRISTINA] " + chi + " " + (e.ed || "?") + " id " + hex(id));
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id, { base: e.base }), msg: "Oggetto " + esito + ".", annullabili: ST.annulla[pidOf(actor)].length });
    return;
  }

  if (op === "annulla") {
    const s = ST.annulla[pidOf(actor)] || [];
    const a = s.pop();
    if (!a) { msg(actor, "Non c'è niente da annullare."); return; }
    let esito;
    const aid = isNuovo(a.id) ? finale(a.id) : a.id;
    try { esito = riportaA(actor, aid, a.prima); } catch (x) { s.push(a); msg(actor, "Non posso annullare: " + (x && x.message || x)); return; }
    const fid = isNuovo(aid) ? finale(aid) : aid;
    log("[ANNULLA] " + chi + " annulla '" + a.cosa + "' (id " + hex(fid) + "): " + esito);
    const o = MONDO.oggetti[fid] ? infoOggetto(fid) : null;
    mandaUi(actor, Object.assign({ tipo: o ? "selezione" : "eliminato", ogg: o, id: o ? fid : aid, msg: "Annullato: " + a.cosa + " (" + esito + ").", annullabili: s.length }, fid !== aid ? { ricreato: 1, vecchio: aid } : {}));
    return;
  }

  if (op === "modifiche") {
    const ld = luogoOf(actor);
    const qui = ld ? String(ld.cellOrWorldDesc || "") : "";
    const tutte = !!req.tutte;
    const lista = Object.keys(MONDO.oggetti).map(function (k) { return MONDO.oggetti[k]; }).map(function (e) {
      const d = ld && e.pos && (!e.cella || !qui || e.cella === qui) ? Math.round(Math.hypot(e.pos[0] - ld.pos[0], e.pos[1] - ld.pos[1])) : -1;
      return { id: e.id, ed: e.ed, it: infoBase(e.base).it || e.ed, tipo: e.tipo, nuovo: e.nuovo, nascosto: e.nascosto, d: d, autore: e.modificato_da || e.autore || "", data: e.data || "" };
    }).filter(function (x) { return tutte || (x.d >= 0 && x.d <= 20000); }).sort(function (a, b) { return (a.d < 0 ? 1e9 : a.d) - (b.d < 0 ? 1e9 : b.d); }).slice(0, 300);
    mandaUi(actor, { tipo: "modifiche", lista: lista, tot: Object.keys(MONDO.oggetti).length, tutte: tutte });
    return;
  }

  if (op === "vai") {   // teletrasporta l'admin vicino a un oggetto modificato
    const e = MONDO.oggetti[id];
    if (!e || !e.pos) { msg(actor, "Non so dove si trova."); return; }
    const ld = luogoOf(actor);
    const cella = e.cella || (ld && ld.cellOrWorldDesc);
    mp.set(actor, "locationalData", { cellOrWorldDesc: cella, pos: [e.pos[0] + 150, e.pos[1], e.pos[2] + 30], rot: ld && ld.rot || [0, 0, 0] });
    log("[VAI] " + chi + " va da " + (e.ed || "?") + " id " + hex(id));
    mandaUi(actor, { tipo: "selezione", ogg: infoOggetto(id), msg: "Sei vicino a " + (e.ed || "l'oggetto") + "." });
    return;
  }

  msg(actor, "Comando sconosciuto: " + op);
}

// ------------------------------------------------------------------ porte aggiunte: non si aprono (spegnerebbero il server)
// Quando si apre una porta, SkyMP cerca dove porta nella scheda dell'oggetto dentro il file del gioco. Un oggetto creato dal
// server (id ff...) quella scheda non ce l'ha e il server si chiude di colpo: successo ad Alessio il 13/12/2026 con una
// RiftenDoorLoad01MinUseDoor aggiunta (mondo spento, mod-menu e Creation Kit spariti a lui e a Giacomo). Quindi le porte
// aggiunte dal Creation Kit restano decorazioni: chi le attiva riceve un avviso e il server non va avanti con l'apertura.
function portaAggiunta(target) { const e = MONDO.oggetti[Number(target) >>> 0]; return !!(e && e.nuovo && e.tipo === "DOOR"); }
global.__rbCkPorta = function (target, caster) {
  if (!portaAggiunta(target)) return false;
  const u = userOf(caster);
  if (u >= 0) mandaA(u, { customPacketType: "rbNotify", text: "Questa porta è stata aggiunta con il Creation Kit: è una decorazione, non si apre." });
  log("[PORTA] " + (u >= 0 ? "giocatore " + pidOf(caster) : "attore " + hex(caster)) + " ha attivato la porta aggiunta " + hex(target) + ": bloccata (aprirla spegnerebbe il server)");
  return true;
};
// Il controllo si fa nell'aggancio a mp.onActivate delle serrature (_ckAttiva), prima della serratura.

// ------------------------------------------------------------------ all'avvio del server: gli originali spostati tornano nella posizione nuova anche sul server
if (!ST.ripristinatoAvvio) {
  ST.ripristinatoAvvio = true;
  setTimeout(function () {
    const ks = Object.keys(MONDO.oggetti).filter(function (k) { const e = MONDO.oggetti[k]; return !e.nuovo; });
    let i = 0, n = 0;
    const t = setInterval(function () {
      for (let c = 0; c < 20 && i < ks.length; c++, i++) {
        const e = MONDO.oggetti[ks[i]]; if (!e) continue;
        try { if (e.pos && e.rot && e.orig && (e.pos.join() !== e.orig.pos.join() || e.rot.join() !== e.orig.rot.join())) muoviOriginale(e.id, e.pos, e.rot); if (e.nascosto) nascondi(e.id, true); n++; } catch (x) { }
      }
      if (i >= ks.length) { clearInterval(t); if (ks.length) log("[AVVIO] " + n + " oggetti originali rimessi come li avete lasciati"); }
    }, 200);
    const mancanti = Object.keys(MONDO.oggetti).filter(function (k) { return MONDO.oggetti[k].nuovo && !esiste(Number(k)); });
    if (mancanti.length) log("[AVVIO] attenzione: " + mancanti.length + " oggetti creati non ci sono più nel database di SkyMP (" + mancanti.slice(0, 10).map(function (k) { return hex(k); }).join(", ") + "...)");
  }, 3000);
  setTimeout(function () { try { catalogo(); } catch (e) { } }, 8000);   // il catalogo si prepara subito dopo l'avvio, cosi' il primo F8 e' veloce
}

// contenitori aggiunti e mai riempiti (anche quelli di prima di questa regola): li segno come vuoti, a ogni caricamento.
// Quelli con dentro qualcosa restano come sono.
setTimeout(function () {
  let nv = 0;
  Object.keys(MONDO.oggetti).forEach(function (k) {
    const e = MONDO.oggetti[k]; if (!e.nuovo || !vuotoDaFare(e.tipo) || !esiste(Number(k))) return;
    let inv = null; try { inv = mp.get(Number(k), "inventory"); } catch (x) { return; }
    if (!inv || !Array.isArray(inv.entries) || !inv.entries.length) { if (svuota(Number(k))) nv++; }
  });
  if (nv) log("[AVVIO] " + nv + " contenitori aggiunti segnati come vuoti (niente bottino del gioco)");
}, 3000);

// ------------------------------------------------------------------ collegamento con il gioco
// Il gioco manda {customPacketType: "rbCk", req} (codice in creation-kit-client.js, inserito dal launcher nel client).
const _prevCk = global.__rbCustomPacket;
global.__rbCustomPacket = function (userId, rawContent) {
  let c = null;
  try { c = JSON.parse(rawContent); } catch (e) { }
  if (c && c.customPacketType === "rbDbg" && /^\[CREATION KIT\]/.test(String(c.text || ""))) log("[GIOCO] " + c.text);
  if (c && c.customPacketType === "rbCk") {
    let actor = 0;
    try { actor = mp.getUserActor(userId); } catch (e) { }
    try { gestisci(actor, c.req); } catch (e) { log("[ERRORE] " + (c.req && c.req.op) + ": " + (e && e.stack || e)); try { msg(actor, "Errore: " + (e && e.message || e)); } catch (e2) { } }
    return;
  }
  if (_prevCk) _prevCk(userId, rawContent);
};
if (!global.__rbCustomPacketRegistered) {
  global.__rbCustomPacketRegistered = true;
  mp.on("customPacket", function (userId, rawContent) { if (global.__rbCustomPacket) global.__rbCustomPacket(userId, rawContent); });
}
if (!global.__rbCkDisconnectReg) {
  global.__rbCkDisconnectReg = true;
  try { mp.on("disconnect", function (userId) { try { delete global.__rbCk.utenti[userId]; } catch (e) { } }); } catch (e) { }
}

log("[AVVIO] Creation Kit caricato: tasto " + CFG.tasto_nome + ", " + Object.keys(MONDO.oggetti).length + " modifiche nel mondo");

module.exports = { gestisci: gestisci, isAdmin: isAdmin, costruisciCatalogo: costruisciCatalogo, leggiEsm: leggiEsm, categoria: categoria, MONDO: MONDO };
