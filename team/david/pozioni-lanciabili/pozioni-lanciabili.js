// Atronach RP - pozioni lanciabili, parte server (autore: david)
//
// Il gioco (pozioni-lanciabili-client.js) dice due cose al server:
//   lancia  = "ho lanciato questa pozione da qui, in questa direzione"  -> il server toglie la pozione e avvisa chi e' vicino
//   colpito = "la bottiglia ha colpito questo bersaglio"                -> il server applica gli effetti al bersaglio
// Il server ricontrolla tutto: chi non ha la pozione non lancia, e ogni lancio colpisce al massimo una volta.
//
// Effetti (letti dal file del gioco, quindi vale anche per pozioni aggiunte dopo):
//   * salute, magicka, stamina: li cambia il server, su giocatori e creature
//   * danno persistente: un pezzo al secondo per la durata del veleno
//   * rallentamento e paralisi: li applica il gioco del bersaglio per la durata del veleno
//   * le altre pozioni buone (resistenze, rigenera, invisibilita'...): il giocatore colpito le "beve", come se le usasse lui.
//     Sulle creature non fanno niente.
// Si carica come il mod-menu admin: client_pack/AtronachLauncher/config.json -> gamemode.moduli.

"use strict";

const fs = require("fs");
const path = require("path");

const PAUSA_MS = 1400;        // tempo minimo fra due lanci (il gioco ne aspetta 1500)
const VOLO_MAX_MS = 6000;     // dopo questo tempo un lancio non puo' piu' colpire
const DISTANZA_MAX = 3500;    // distanza massima fra chi lancia e chi viene colpito
const VISTA = 6000;           // chi e' entro questa distanza vede volare la bottiglia
const DURATA_MAX_S = 60;      // tetto di sicurezza per veleni, rallentamento e paralisi

const VITALI = { 24: "Health", 25: "Magicka", 26: "Stamina" };   // numeri dei valori nel file del gioco
const AV_VELOCITA = 30, TIPO_PARALISI = 21, TIPO_PEAK = 34;

// resta vivo quando SkyMP ricarica la gamemode
const S = global.__rbPoz = global.__rbPoz || { voli: {}, ultimo: {}, tempi: {} };

function log(t) { try { fs.appendFileSync(path.join(process.cwd(), "pozioni-lanciabili-log.txt"), new Date().toISOString() + " " + t + "\n"); } catch (e) { } }
function hex(n) { return Number(n).toString(16); }
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function manda(u, o) { try { mp.sendCustomPacket(u, JSON.stringify(o)); } catch (e) { } }
function avvisa(u, t) { if (u >= 0) manda(u, { customPacketType: "rbNotify", text: t }); }
function utenteDi(actor) { try { const u = mp.getUserByActor(actor); return typeof u === "number" && u >= 0 && u !== 65535 && u !== 4294967295 ? u : -1; } catch (e) { return -1; } }
function nomeDi(actor) { try { const a = mp.get(actor, "appearance"); if (a && a.name) return String(a.name); } catch (e) { } return "la creatura"; }
function vivo(actor) { try { return !mp.get(actor, "isDead"); } catch (e) { return false; } }
function vicini(a, b) {
  try { return mp.get(a, "worldOrCellDesc") === mp.get(b, "worldOrCellDesc") ? dist(mp.get(a, "pos"), mp.get(b, "pos")) : Infinity; } catch (e) { return Infinity; }
}
function attore(nome, id, args) { return mp.callPapyrusFunction("method", "Actor", nome, { type: "form", desc: mp.getDescFromId(id) }, args); }
function vitaTesto(id) { try { const p = mp.get(id, "percentages"); return Math.round(p.health * 100) + "/" + Math.round(p.magicka * 100) + "/" + Math.round(p.stamina * 100); } catch (e) { return "?"; } }

// ------------------------------------------------------------------ inventario
function togliUna(actor, base) {
  const inv = mp.get(actor, "inventory"), voci = (inv && inv.entries) || [];
  const v = voci.find(function (e) { return e.baseId === base && e.count > 0; });
  if (!v) return false;
  v.count--;
  mp.set(actor, "inventory", { entries: voci.filter(function (e) { return e.count > 0; }) });
  return true;
}
function daiUna(actor, base) {
  const inv = mp.get(actor, "inventory"), voci = (inv && inv.entries) || [];
  const v = voci.find(function (e) { return e.baseId === base && !e.worn; });
  if (v) v.count++; else voci.push({ baseId: base, count: 1 });
  mp.set(actor, "inventory", { entries: voci });
}

// ------------------------------------------------------------------ effetti della pozione, dal file del gioco
function u32(d, o) { return (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0; }
function f32(d, o) { return new DataView(Uint8Array.from(d.slice(o, o + 4)).buffer).getFloat32(0, true); }
function campo(rec, tipo) { const f = (rec.fields || []).find(function (x) { return x.type === tipo; }); return f && f.data; }

// { effetti: [{ av, tipo, dannoso, forza, durata }] } oppure null se non e' una pozione da lanciare
function pozione(base) {
  let r = null;
  try { r = mp.lookupEspmRecordById(base); } catch (e) { }
  const rec = r && r.record;
  if (!rec || rec.type !== "ALCH") return null;
  const enit = campo(rec, "ENIT"), flag = enit ? u32(enit, 4) : 0;
  if (flag & 0x2) return null;   // cibo e bevande
  const effetti = [];
  let magia = null;
  rec.fields.forEach(function (f) {
    if (f.type === "EFID") {
      magia = null;
      const m = mp.lookupEspmRecordById(r.toGlobalRecordId(u32(f.data, 0)));
      const d = m && m.record && campo(m.record, "DATA");
      if (d) magia = { flag: u32(d, 0), tipo: u32(d, 0x40), av: u32(d, 0x44) };
    } else if (f.type === "EFIT" && magia) {
      effetti.push({ av: magia.av, tipo: magia.tipo, dannoso: !!(magia.flag & 0x5), forza: f32(f.data, 0), durata: Math.min(DURATA_MAX_S, u32(f.data, 8)) });
      magia = null;
    }
  });
  return { veleno: !!(flag & 0x20000) || (effetti.length > 0 && effetti.every(function (e) { return e.dannoso; })), effetti: effetti };
}

// ------------------------------------------------------------------ applicazione al bersaglio
// un solo effetto a tempo dello stesso tipo per bersaglio: il nuovo sostituisce il vecchio
function aTempo(chiave, secondi, ogniSecondo, fine) {
  if (S.tempi[chiave]) S.tempi[chiave]();
  let n = 0;
  const ferma = function () { clearInterval(t); delete S.tempi[chiave]; if (fine) { try { fine(); } catch (e) { } } };
  const t = setInterval(function () {
    n++;
    let avanti = true;
    try { if (ogniSecondo) avanti = ogniSecondo(); } catch (e) { avanti = false; }
    if (!avanti || n >= secondi) ferma();
  }, 1000);
  S.tempi[chiave] = ferma;
}

// valore cambiato per un certo tempo (velocita', paralisi)
function valoreATempo(bersaglio, utente, av, cambio, normale, secondi) {
  if (utente >= 0) { manda(utente, { customPacketType: "rbPozEffetto", av: av, cambio: cambio, ms: secondi * 1000 }); return; }
  attore("SetActorValue", bersaglio, [av, normale + cambio]);   // SkyMP lo passa al gioco che guida la creatura
  aTempo(bersaglio + av, secondi, function () { return vivo(bersaglio); }, function () { attore("SetActorValue", bersaglio, [av, normale]); });
}

function applica(bersaglio, base, poz) {
  const utente = utenteDi(bersaglio), fatti = [];
  const soloVitali = poz.effetti.every(function (e) { return VITALI[e.av] && e.tipo !== TIPO_PEAK; });
  if (!poz.veleno && !soloVitali && utente >= 0) {   // la beve il giocatore colpito: stessi effetti di quando la usa lui
    daiUna(bersaglio, base);
    setTimeout(function () { try { if (vivo(bersaglio)) attore("EquipItem", bersaglio, [{ type: "espm", desc: mp.getDescFromId(base) }, false, true]); } catch (e) { log("bere: errore " + e); } }, 500);
    return ["bevuta"];
  }
  poz.effetti.forEach(function (e) {
    const nome = VITALI[e.av];
    if (nome && e.tipo === TIPO_PEAK) return;   // aumenta o "devasta" il massimo: SkyMP non ce l'ha
    if (nome && !e.dannoso) { attore("RestoreActorValue", bersaglio, [nome, e.forza]); fatti.push(nome + " +" + e.forza); }
    else if (nome) {
      const colpo = function () { if (!vivo(bersaglio)) return false; attore("DamageActorValue", bersaglio, [nome, e.forza]); return true; };
      colpo();
      if (e.durata > 1) aTempo(bersaglio + nome, e.durata - 1, colpo);
      fatti.push(nome + " -" + e.forza + (e.durata > 1 ? " x" + e.durata + "s" : ""));
    } else if (e.dannoso && e.av === AV_VELOCITA && e.durata) { valoreATempo(bersaglio, utente, "SpeedMult", -Math.min(90, e.forza), 100, e.durata); fatti.push("rallentato " + e.durata + "s"); }
    else if (e.tipo === TIPO_PARALISI && e.durata) { valoreATempo(bersaglio, utente, "Paralysis", 1, 0, e.durata); fatti.push("paralizzato " + e.durata + "s"); }
  });
  return fatti;
}

// ------------------------------------------------------------------ messaggi dal gioco
function numeri(a, n) { return Array.isArray(a) && a.length === n && a.every(function (x) { return typeof x === "number" && isFinite(x); }); }

function lancia(utente, c) {
  const chi = mp.getUserActor(utente), base = Number(c.base), ora = Date.now();
  if (!chi || !vivo(chi) || !numeri(c.da, 3) || !numeri(c.ang, 2)) return;
  if (ora - (S.ultimo[utente] || 0) < PAUSA_MS) return;
  if (dist(mp.get(chi, "pos"), c.da) > 600) return;
  if (!pozione(base) || !togliUna(chi, base)) { avvisa(utente, "Non puoi lanciare questa pozione."); return; }
  S.ultimo[utente] = ora;
  S.voli[utente] = { n: c.n, base: base, t: ora };
  let altri = []; try { altri = mp.get(0, "onlinePlayers") || []; } catch (e) { }
  altri.forEach(function (a) {
    const u = utenteDi(a);
    if (u >= 0 && u !== utente && vicini(a, chi) < VISTA) manda(u, { customPacketType: "rbPozVolo", base: base, da: c.da, ang: c.ang });
  });
  log(nomeDi(chi) + " lancia " + hex(base));
}

function colpito(utente, c) {
  const chi = mp.getUserActor(utente), v = S.voli[utente], bersaglio = Number(c.id);
  if (!chi || !v || v.n !== c.n) return;
  delete S.voli[utente];
  if (Date.now() - v.t > VOLO_MAX_MS || bersaglio === chi || vicini(chi, bersaglio) > DISTANZA_MAX) return;
  if (mp.get(bersaglio, "type") !== "MpActor" || !vivo(bersaglio)) return;
  const poz = pozione(v.base), prima = vitaTesto(bersaglio), u = utenteDi(bersaglio);
  // per la gamemode un veleno e' un colpo come gli altri (i giganti reagiscono, il godmod vale)
  if (poz.veleno && u < 0 && global.__rbCustomPacket) { try { global.__rbCustomPacket(utente, JSON.stringify({ customPacketType: "rbGodHit", id: bersaglio, src: v.base })); } catch (e) { } }
  const fatti = applica(bersaglio, v.base, poz);
  log(nomeDi(chi) + " colpisce " + hex(bersaglio) + " con " + hex(v.base) + ": " + (fatti.join(", ") || "nessun effetto") + " | salute/magicka/stamina % " + prima + " -> " + vitaTesto(bersaglio));
  avvisa(utente, fatti.length ? "Hai colpito " + nomeDi(bersaglio) + "." : "Hai colpito " + nomeDi(bersaglio) + ", ma la pozione non ha effetto.");
  if (fatti.length) avvisa(u, nomeDi(chi) + " ti ha colpito con una pozione.");
}

const _prevPoz = global.__rbCustomPacket;
global.__rbCustomPacket = function (utente, testo) {
  if (String(testo).indexOf('"rbPoz"') >= 0) {
    try {
      const c = JSON.parse(testo);
      if (c.customPacketType === "rbPoz") { if (c.op === "lancia") lancia(utente, c); else if (c.op === "colpito") colpito(utente, c); return; }
    } catch (e) { log("errore: " + (e && e.stack || e)); return; }
  }
  if (_prevPoz) _prevPoz(utente, testo);
};
if (!global.__rbCustomPacketRegistered) {   // se la gamemode non l'ha gia' fatto
  global.__rbCustomPacketRegistered = true;
  mp.on("customPacket", function (utente, testo) { if (global.__rbCustomPacket) global.__rbCustomPacket(utente, testo); });
}
log("[AVVIO] pozioni lanciabili caricate");
