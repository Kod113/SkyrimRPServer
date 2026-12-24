// Reborn RP - creature spawnate da console
//  * cadavere visibile al massimo 30 secondi, poi sparisce (non risorge)
//  * il loot della creatura si prende premendo E sul cadavere
//  * log su file "npc-log.txt" (stessa cartella del server)

const CORPSE_MS = 30000;
const INVALID_USER = 65535;      // UserId a 16 bit: 65535 = nessun giocatore
const LOOT_DISTANCE = 450;       // unità di gioco (circa 6 metri)

// ---------- log su file ----------
let _fs = null;
try { _fs = require("fs"); } catch (e) {}
if (!global.__rbOrigLog) global.__rbOrigLog = console.log;
function log(...a) {
  // niente console.log: se la finestra del server viene cliccata (selezione) Windows blocca tutto il server
  try { if (_fs) _fs.appendFileSync("npc-log.txt", new Date().toISOString() + " " + a.join(" ") + "\n"); } catch (e) {}
}

// ---------- scatola nera: ogni scrittura nativa (set/place/destroyActor) viene annotata PRIMA di partire in npc-trace.txt.
// Se il server crolla, l'ultima riga dice quale chiamata lo ha fatto cadere.
try { if (_fs && _fs.existsSync("npc-trace.txt") && _fs.statSync("npc-trace.txt").size > 3000000) _fs.writeFileSync("npc-trace.txt", ""); } catch (e) {}
function bbox(n, args) {
  try {
    const a = Array.prototype.map.call(args, function (x) { try { return typeof x === "object" ? JSON.stringify(x).slice(0, 140) : String(x); } catch (e) { return "?"; } }).join(" | ");
    _fs.appendFileSync("npc-trace.txt", new Date().toISOString() + " " + n + " " + a + "\n");
  } catch (e) {}
}
function mpSet() { bbox("set", arguments); return mp.set.apply(mp, arguments); }
function mpPlace() { bbox("place", arguments); return mp.place.apply(mp, arguments); }
function mpDestroy() { bbox("destroyActor", arguments); return mp.destroyActor.apply(mp, arguments); }

function isPlayer(actorId) {
  try {
    const u = mp.getUserByActor(actorId);
    return u !== undefined && u !== null && u !== INVALID_USER && u !== 4294967295 && u !== -1;
  } catch (e) {
    return false;
  }
}

function dist(a, b) {
  const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// ---------- niente oggetti magici/incantati: vengono sostituiti con la versione normale o tolti ----------
// Tabella "magic-swap.json" (stessa cartella del server): idOggetto -> idSostituto (0 = togliere dal loot).
// Contiene: oggetti incantati (-> versione normale), bastoni, pergamene, tomi di incantesimi e gemme dell'anima (tolti).
let _swap = null;
function getSwap() {
  if (_swap) return _swap;
  try { _swap = JSON.parse(_fs.readFileSync("magic-swap.json", "utf8")); log("[MAGIA] tabella caricata: " + Object.keys(_swap).length + " oggetti"); }
  catch (e) { log("[MAGIA] tabella NON caricata: " + e); _swap = {}; }
  return _swap;
}
function sanitizeInventory(actorId, tag) {
  try {
    const swap = getSwap();
    const inv = mp.get(actorId, "inventory");
    if (!inv || !inv.entries) return;
    let rep = 0, rem = 0; const out = [];
    for (const e of inv.entries) {
      const r = swap[String(e.baseId)];
      if (r === undefined) { out.push(e); continue; }
      if (!r) { rem++; continue; }
      rep++;
      const ne = Object.assign({}, e, { baseId: r });
      const ex = out.find(x => x.baseId === r && !!x.worn === !!ne.worn);
      if (ex) ex.count += ne.count; else out.push(ne);
    }
    if (rep || rem) {
      mpSet(actorId, "inventory", { entries: out });
      log("[MAGIA] " + tag + " " + actorId.toString(16) + ": sostituiti " + rep + ", tolti " + rem);
    }
  } catch (e) { log("[MAGIA] errore " + e); }
}

// ---------- morte: cadavere sparisce dopo 30 s ----------
mp.onDeath = function (actorId, killerId) {
  try {
    if (isPlayer(actorId)) return;
    global.__rbCorpseNext = 0;
    try { if (global.__rbFortDeath) global.__rbFortDeath(actorId, killerId); } catch (e) { log("[FORTI] errore morte: " + e); }
    const _corpseMs = global.__rbCorpseNext || 0; global.__rbCorpseNext = 0;
    log("[NPC] morto " + actorId.toString(16) + " killer " + killerId);

    // non risorgere dopo 25 s
    try { mpSet(actorId, "spawnDelay", 100000); } catch (e) { log("[NPC] spawnDelay: " + e); }

    // il server aggiunge il loot un istante DOPO l'evento: registro cosa c'è sul cadavere
    setTimeout(function () {
      try {
        sanitizeInventory(actorId, "morte");
        try { if (global.__rbGigPulisci) global.__rbGigPulisci(actorId); } catch (e) { log("[GIGANTI] pulizia loot errore " + e); }   // [gm_v28]
        const inv = mp.get(actorId, "inventory");
        log("[NPC] loot sul cadavere " + actorId.toString(16) + ": " + JSON.stringify(inv && inv.entries ? inv.entries.map(e => e.baseId.toString(16) + "x" + e.count) : []));
      } catch (e) { log("[NPC] lettura loot: " + e); }
    }, 800);

    setTimeout(function () {
      try {
        if (!mp.get(actorId, "isDead")) { log("[NPC] cadavere " + actorId.toString(16) + " NON rimosso: l'id e' gia' di un altro attore vivo"); return; }
        mpDestroy(actorId);
        log("[NPC] cadavere rimosso " + actorId.toString(16));
      } catch (e) {
        log("[NPC] destroyActor fallito (" + e + "), provo a disabilitare");
        try { mpSet(actorId, "isDisabled", true); } catch (e2) { log("[NPC] anche disable fallito: " + e2); }
      }
    }, _corpseMs || global.__rbCorpseMs || CORPSE_MS);
  } catch (e) {
    log("[NPC] errore onDeath: " + e);
  }
};

// ---------- tasto E sul cadavere ----------
function doLoot(userId, targetId, skipDist) {
  const looterId = mp.getUserActor(userId);
  if (!targetId || !looterId) return;
  if (isPlayer(targetId)) return;                       // non si lootano i giocatori
  if (!mp.get(targetId, "isDead")) return;              // solo cadaveri

  const d = dist(mp.get(targetId, "pos"), mp.get(looterId, "pos"));
  if (!skipDist && d > LOOT_DISTANCE) { log("[NPC] E troppo lontano: " + Math.round(d)); return; }

  sanitizeInventory(targetId, "loot");
  const npcInv = mp.get(targetId, "inventory");
  if (!npcInv || !npcInv.entries || npcInv.entries.length === 0) {
    mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbNotify", text: "Non c'è niente da lootare." }));
    return;
  }
  const items = npcInv.entries.filter(it => !it.worn).map(it => ({ baseId: it.baseId, count: it.count }));
  log("[NPC] loot (E) " + items.length + " tipi di oggetto da " + targetId.toString(16) + ": " + JSON.stringify(items.map(i => i.baseId.toString(16) + "x" + i.count)));
  mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbLootData", target: targetId, items: items, titolo: (function () { try { return mp.get(targetId, "private.rbTitle") || undefined; } catch (e) { return undefined; } })() }));
  // controllo: cosa risulta nell'inventario del giocatore dopo qualche secondo
  setTimeout(function () {
    try {
      const pi = mp.get(looterId, "inventory");
      log("[LOOTCHK] inventario giocatore: " + JSON.stringify((pi.entries || []).filter(e => items.some(i => i.baseId === e.baseId)).map(e => e.baseId.toString(16) + "x" + e.count)));
    } catch (e) { log("[LOOTCHK] errore " + e); }
  }, 10000);
}

function applyTaken(userId, targetId, taken) {
  const looterId = mp.getUserActor(userId);
  if (!targetId || !looterId || isPlayer(targetId)) return;
  if (!mp.get(targetId, "isDead")) return;
  if (dist(mp.get(targetId, "pos"), mp.get(looterId, "pos")) > 3000) return;
  const corpse = mp.get(targetId, "inventory") || { entries: [] };
  const inv = mp.get(looterId, "inventory") || { entries: [] };
  const moved = [];
  for (const t of taken) {
    const ce = corpse.entries.find(e => e.baseId === t.baseId && !e.worn);
    if (!ce) continue;
    const n = Math.min(Number(t.count) || 0, ce.count);
    if (n <= 0) continue;
    ce.count -= n;
    const pe = inv.entries.find(e => e.baseId === t.baseId && !e.worn);
    if (pe) pe.count += n; else inv.entries.push({ baseId: t.baseId, count: n });
    moved.push(t.baseId.toString(16) + "x" + n);
  }
  corpse.entries = corpse.entries.filter(e => e.count > 0);
  mpSet(targetId, "inventory", corpse);
  mpSet(looterId, "inventory", inv);
  log("[LOOT] consegnati a " + looterId.toString(16) + ": " + JSON.stringify(moved) + " (restano sul cadavere " + corpse.entries.length + " tipi)");
}

global.__rbCustomPacket = function (userId, rawContent) {
  try {
    const content = JSON.parse(rawContent);
    if (content.customPacketType === "rbLootTaken") { applyTaken(userId, Number(content.target), content.taken || []); return; }
    if (content.customPacketType !== "rbLoot") return;
    doLoot(userId, Number(content.target), false);
  } catch (e) {
    log("[NPC] errore E: " + e);
  }
};

// ================== COMANDO evoca_<animale>_<quantità> ==================
// Si scrive nella console di Skyrim (tasto \ sulla tastiera italiana), es:  evoca_cervo_3
// Chi può usarlo: se STAFF_ONLY è true, solo i profileId in STAFF_PROFILE_IDS.
const STAFF_ONLY = false;
const STAFF_PROFILE_IDS = [];
const MAX_QTY = 10;
// Comandi di PROVA (test, ammazza, apri, inventario, cadavere, locanda, provatutti): spenti di default. Mettere true solo per fare test.
const TEST_COMMANDS = false;
const TEST_KEYS = ["test", "ammazza", "apri", "inventario", "cadavere", "locanda", "provatutti"];

// Skyrim = 0x00xxxxxx, Dawnguard = 0x02xxxxxx, Dragonborn = 0x04xxxxxx (ordine di caricamento del server)
const CREATURES = {
  // --- foresta e pianura ---
  cervo: 0x000CF89D, alce: 0x00023A91, alce_femmina: 0x000ABEDF,
  capra: 0x0002EBE2, capra_domestica: 0x0004359C,
  coniglio: 0x0006DC9D, lepre: 0x0006DC9D,
  volpe: 0x000829B3, volpe_artica: 0x000829B6,
  lupo: 0x00023ABE, lupo_di_ghiaccio: 0x00023ABF, lupo_rosso: 0x0010FE05,
  orso: 0x00023A8A, orso_delle_caverne: 0x00023A8B, orso_delle_nevi: 0x00023A8C,
  gatto_dai_denti_a_sciabola: 0x00023AB5, gatto_dai_denti_a_sciabola_delle_nevi: 0x00023AB6,
  skeever: 0x00023AB7,
  spriggan: 0x00023AB9, megera: 0x00023AB0,
  // --- acqua e coste ---
  granchio_di_fango: 0x000E4010, granchio_di_fango_grande: 0x000E4011, granchio_di_fango_gigante: 0x00021875,
  pesce_macellaio: 0x00023AB8, horker: 0x00023AB1,
  // --- montagna e neve ---
  mammut: 0x00023AB4, gigante: 0x00023AAE,
  troll: 0x00023ABA, troll_del_gelo: 0x00023ABB,
  ragno_del_gelo: 0x00023AAA, ragno_del_gelo_grande: 0x00041FB4, ragno_del_gelo_gigante: 0x00023AAB,
  spettro_di_ghiaccio: 0x00023AB3,
  // --- fattoria ---
  cavallo: 0x00068D5B, cavallo_nero: 0x00068D07, cavallo_grigio: 0x00068D6D,
  mucca: 0x00023A90, gallina: 0x000A91A0, cane: 0x00023A92,
  // --- Solstheim (Dragonborn) ---
  cinghiale: 0x0403284D,
  // --- Draugr e scheletri ---
  draugr: 0x00055944, draugr_inquieto: 0x0001FF1F, draugr_spettrale: 0x00038900, draugr_fustigatore: 0x00038953, signore_della_morte_draugr: 0x00038A12, scheletro: 0x0002D1DE,
  // --- Giganti e draghi ---
  gigante_del_gelo: 0x0200E25A, drago: 0x000F8115,
  // --- Banditi ---
  bandito_fuorilegge: 0x00039D01, bandito_picchiatore: 0x00039D09, bandito_predatore: 0x00039D19, capo_banditi: 0x0003DF02, bandito_mago: 0x00039D49,
  // --- Maghi e negromanti ---
  mago_del_fuoco_principiante: 0x00044CEB, mago_del_fuoco: 0x00045CAA, arcipiromante: 0x001091B3, mago_del_ghiaccio_principiante: 0x00045C76, mago_del_ghiaccio: 0x00045CB2, criomante_supremo: 0x001091C0, mago_della_tempesta_principiante: 0x00045C5E, mago_della_tempesta: 0x00045CBA, elettromante_supremo: 0x001091B6, negromante_principiante: 0x000551B7, negromante_specialista: 0x000551C7, maestro_negromante: 0x000551DF,
  // --- Rinnegati ---
  rinnegato: 0x000AD7B4, ladro_rinnegato: 0x000AD7B8, saccheggiatore_rinnegato: 0x000AD7BD, sciamano_rinnegato: 0x00043BED, signore_della_guerra_rinnegato: 0x000AD7C2,
  // --- Vampiri e licantropi ---
  vampiro_insanguinato: 0x0003386F, vampiro_camminatore_della_nebbia: 0x0003387D, vampiro_errante_della_notte: 0x00033882, antico_vampiro: 0x00033887, lupo_mannaro_selvaggio: 0x000A092B, lupo_mannaro_mutaforma: 0x000A092D, capobestia_lupo_mannaro: 0x000A092E,
  // --- Falmer e chaurus ---
  falmer: 0x00023A99, falmer_emissario_oscuro: 0x00023A9B, falmer_signore_delle_ombre: 0x00023A9D, chaurus: 0x000A5600, chaurus_mietitore: 0x00023A8F, chaurus_cacciatore: 0x02005204,
  // --- Thalmor ---
  soldato_thalmor: 0x000F9611, stregone_thalmor: 0x0007D966,
};

// Titolo italiano mostrato nella finestra del loot per le creature umane/non-animali
const TITLES = {
  draugr: "Draugr",
  draugr_inquieto: "Draugr inquieto",
  draugr_spettrale: "Draugr spettrale",
  draugr_fustigatore: "Draugr fustigatore",
  signore_della_morte_draugr: "Signore della morte draugr",
  scheletro: "Scheletro",
  gigante_del_gelo: "Gigante del gelo",
  drago: "Drago",
  bandito_fuorilegge: "Bandito fuorilegge",
  bandito_picchiatore: "Bandito picchiatore",
  bandito_predatore: "Bandito predatore",
  capo_banditi: "Capo dei banditi",
  bandito_mago: "Bandito mago",
  mago_del_fuoco_principiante: "Mago del fuoco principiante",
  mago_del_fuoco: "Mago del fuoco",
  arcipiromante: "Arcipiromante",
  mago_del_ghiaccio_principiante: "Mago del ghiaccio principiante",
  mago_del_ghiaccio: "Mago del ghiaccio",
  criomante_supremo: "Criomante Supremo",
  mago_della_tempesta_principiante: "Mago della tempesta principiante",
  mago_della_tempesta: "Mago della tempesta",
  elettromante_supremo: "Elettromante Supremo",
  negromante_principiante: "Negromante principiante",
  negromante_specialista: "Negromante specialista",
  maestro_negromante: "Maestro negromante",
  rinnegato: "Rinnegato",
  ladro_rinnegato: "Ladro Rinnegato",
  saccheggiatore_rinnegato: "Saccheggiatore Rinnegato",
  sciamano_rinnegato: "Sciamano Rinnegato",
  signore_della_guerra_rinnegato: "Signore della guerra Rinnegato",
  vampiro_insanguinato: "Vampiro insanguinato",
  vampiro_camminatore_della_nebbia: "Camminatore della Nebbia vampiro",
  vampiro_errante_della_notte: "Errante della Notte vampiro",
  antico_vampiro: "Antico vampiro",
  lupo_mannaro_selvaggio: "Lupo mannaro selvaggio",
  lupo_mannaro_mutaforma: "Lupo mannaro mutaforma",
  capobestia_lupo_mannaro: "Capobestia lupo mannaro",
  falmer: "Falmer",
  falmer_emissario_oscuro: "Falmer emissario oscuro",
  falmer_signore_delle_ombre: "Falmer signore delle ombre",
  chaurus: "Chaurus",
  chaurus_mietitore: "Chaurus mietitore",
  chaurus_cacciatore: "Chaurus cacciatore",
  soldato_thalmor: "Soldato Thalmor",
  stregone_thalmor: "Stregone Thalmor",
};

function normName(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9_]/g, "");
}

// ---------- le creature evocate spariscono al riavvio del server ----------
const EVOKED_FILE = "evoked-ids.json";
function readEvoked() {
  try { return JSON.parse(_fs.readFileSync(EVOKED_FILE, "utf8")); } catch (e) { return []; }
}
function writeEvoked(arr) {
  try { _fs.writeFileSync(EVOKED_FILE, JSON.stringify(arr)); } catch (e) { log("[EVOKED] scrittura fallita: " + e); }
}
function rememberEvoked(id) {
  const arr = readEvoked(); arr.push(id); writeEvoked(arr);
}
if (!global.__rbBootCleanupDone) {
  global.__rbBootCleanupDone = true;
  // Le creature evocate portano il segno "private.rbEvoked" (salvato col mondo). All'avvio si distruggono tutte quelle col segno.
  // LEGACY_MAX: vecchi NPC dei test fatti prima del segno (id 1..49). Da TOGLIERE prima di creare spawn automatici.
  const LEGACY_MAX = 0x31;
  // [david 24/12/2026] P-02: si guardavano solo i primi 1024 id. Con piante, decor e Creation Kit gli animali hanno id piu' alti: restavano
  // nel mondo salvato e a ogni riavvio ne nasceva un altro nello stesso punto (es. 3 tigri insieme). Ora si va avanti finche' gli id finiscono.
  const SCAN_MAX = 0x100000, SCAN_VUOTI = 0x8000;   // ci si ferma dopo 32768 id di fila che non esistono
  let destroyed = 0, vuoti = 0;
  for (let i = 1; i <= SCAN_MAX && vuoti < SCAN_VUOTI; i++) {
    const id = 0xff000000 + i;
    vuoti++;
    try { if (mp.get(id, "pos")) vuoti = 0; } catch (e) { continue; }   // id inesistente
    try {
      if (isPlayer(id)) continue;
      if (mp.get(id, "profileId") !== -1) continue;   // solo NPC, mai personaggi di giocatori
      const tagged = mp.get(id, "private.rbEvoked") === true;
      if (!tagged && i > LEGACY_MAX) continue;
      mpDestroy(id); destroyed++;
    } catch (e) { /* non e' un personaggio (pianta, oggetto) */ }
  }
  writeEvoked([]);
  log("[EVOKED] all'avvio rimosse " + destroyed + " creature evocate");
}


// ================== ADMIN, GUERRA DEGLI ORCHI E FORTI ==================
// ADMIN: il giocatore con profileId in OWNER_PROFILE_IDS o in "admins.json" e' admin. Si dà con  dai_admin_<ID>  (ID = profileId, mostrato in basso a sinistra).
const OWNER_PROFILE_IDS = [1];
const ADMINS_FILE = "admins.json";
function readAdmins() { try { return JSON.parse(_fs.readFileSync(ADMINS_FILE, "utf8")); } catch (e) { return []; } }
function profileOfUser(userId) { try { const a = mp.getUserActor(userId); return a ? mp.get(a, "profileId") : -1; } catch (e) { return -1; } }
function isAdminProfile(pid) { return OWNER_PROFILE_IDS.includes(pid) || readAdmins().includes(pid); }
function isAdminUser(userId) { return isAdminProfile(profileOfUser(userId)); }
function sendTo(userId, obj) { try { mp.sendCustomPacket(userId, JSON.stringify(obj)); } catch (e) { log("[GUERRA] invio fallito a " + userId + ": " + e); } }

// Giocatori online (ogni client si fa vivo ogni 3 s con posizione e mondo)
global.__rbPlayers = global.__rbPlayers || {};
const PLAYERS = global.__rbPlayers;
function onlineUsers() {
  const now = Date.now(), out = [];
  Object.keys(PLAYERS).forEach(function (u) { if (now - PLAYERS[u].t < 12000) out.push(Number(u)); });
  return out;
}
function adminUsers() { return onlineUsers().filter(isAdminUser); }

// Orchi: base = bandito orco del gioco (aggressivo con i giocatori), nomi italiani
const ORC_BASE = { orco: 0x00039D23, orco_guerriero: 0x0003DE6B, orco_furioso: 0x0003DE84, orco_corazzato: 0x0003DEB4, orco_cacciatore: 0x000D944D, orco_capo: 0x0003DF0D };
const ORC_TITLES = { orco: "Orco", orco_guerriero: "Orco guerriero", orco_furioso: "Orco furioso", orco_corazzato: "Orco corazzato", orco_cacciatore: "Orco cacciatore", orco_capo: "Capo orco" };
Object.keys(ORC_BASE).forEach(function (k) { CREATURES[k] = ORC_BASE[k]; TITLES[k] = ORC_TITLES[k]; });

// Loot degli orchi: NIENTE armi/armature orchesche. 55% oricalco grezzo (1-3), 20% lingotti di oricalco (1-3).
// Capo (PROVVISORIO, da definire): 3-5 lingotti di oricalco sempre + 150 monete.
const ORE_ORICHALCUM = 0x0005ACDD, INGOT_ORICHALCUM = 0x0005AD99, GOLD = 0x0000000F;
function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
global.__rbOrcs = global.__rbOrcs || {};
const ORCS = global.__rbOrcs;
const ORCISH_PIECES = [0x13959, 0x13958, 0x13957, 0x13956, 0x13946, 0x13992, 0x13991, 0x13990, 0x1398f, 0x1398e, 0x1398c, 0x1398b];   // equipaggiamento "di oricalco" (orchesco), senza incantesimi
function setOrcLoot(actorId, kind) {
  const entries = [];
  if (kind === "orco_capo") {
    entries.push({ baseId: ORE_ORICHALCUM, count: 5 });
    entries.push({ baseId: INGOT_ORICHALCUM, count: 2 });
    entries.push({ baseId: GOLD, count: rnd(300, 500) });
    if (Math.random() < 0.30) entries.push({ baseId: ORCISH_PIECES[Math.floor(Math.random() * ORCISH_PIECES.length)], count: 1 });
  } else {
    entries.push({ baseId: ORE_ORICHALCUM, count: rnd(1, 3) });
    if (Math.random() < 0.15) entries.push({ baseId: INGOT_ORICHALCUM, count: rnd(1, 2) });
    if (Math.random() < 0.45) entries.push({ baseId: GOLD, count: rnd(10, 20) });
  }
  mpSet(actorId, "inventory", { entries: entries });
  log("[ORCHI] loot " + actorId.toString(16) + ": " + JSON.stringify(entries.map(e => e.baseId.toString(16) + "x" + e.count)));
}

// ---- Forti ----
const WORLD = "3c:Skyrim.esm";
const INSIDE_COUNT = 20, INSIDE_RESPAWN_MS = 4000, PATROL_RESPAWN_MS = 3600000;   // 20 orchi per forte, sempre
const ACTIVATE_R = 18000, GREEN_R = 9500, RED_R = 5500, MAX_SPAWN_PER_TICK = 5;
const YELLOW_R = GREEN_R, HOLD_MS = 15000;   // zona gialla = 9500; dopo l'uscita dalla zona rossa gli orchi aspettano 15 s al confine
const FORTS = [
  { id: 1, name: "Forte di Windhelm", cx: 158054, cy: 10036, cz: -4470, target: 50, patrol: [[157573, 13022, -4676], [155834, 12236, -4875], [155502, 10461, -4889], [157273, 13322, -4676], [155534, 12536, -4875], [155202, 10761, -4889], [156589, 7810, -4752], [157922, 4943, -4198], [160206, 4549, -3668], [159407, 7844, -4038]] },
  { id: 2, name: "Forte di Riften", cx: 135308, cy: -110597, cz: 10760, target: 50, patrol: [[138916, -111379, 10268], [136930, -105548, 10868], [133422, -104482, 11057], [129908, -108318, 11642], [133799, -112693, 11170], [136674, -113447, 11033]] },
];
const FORT_STATE_FILE = "forts-state.json";
function loadFortState() { try { return JSON.parse(_fs.readFileSync(FORT_STATE_FILE, "utf8")); } catch (e) { return {}; } }
function saveFortState() { try { _fs.writeFileSync(FORT_STATE_FILE, JSON.stringify(global.__rbFortSt)); } catch (e) { log("[FORTI] salvataggio fallito " + e); } }
if (!global.__rbFortSt) global.__rbFortSt = {};   // il contatore riparte da 50 a ogni riavvio del server
// 20 punti "di casa" sparsi dentro la zona rossa: prima i punti di pattuglia noti (terreno valido), poi punti attorno al forte.
// Ogni posto ha anche un punto di rinascita DENTRO le mura del forte (i rimpiazzi nascono li', non si vedono apparire).
function buildSlots(f) {
  const homes = [];
  f.patrol.forEach(function (p) { if (Math.hypot(p[0] - f.cx, p[1] - f.cy) <= RED_R - 600) homes.push({ x: p[0], y: p[1], z: p[2] + 40 }); });
  // [v3] punti e quote letti da Skyrim.esm (altezza vera del terreno): niente piu' nascite sottoterra o in aria
  const RING = { 1: [[157280, 10745, -4471], [158185, 8542, -4157], [157463, 9932, -4510], [157666, 11485, -4442], [157084, 10438, -4489], [157534, 9736, -4501], [157194, 11265, -4471], [157799, 8103, -4294], [157005, 10082, -4586], [157668, 9576, -4491], [156825, 10896, -4616], [157053, 9720, -4592]],
    2: [[135908, -110597, 10762], [134534, -109888, 10790], [135439, -112091, 10784], [136495, -109050, 10634], [134717, -110701, 10855], [136194, -111161, 10764], [134920, -109148, 10730], [135872, -110392, 10766], [134338, -110195, 10887], [135942, -111956, 10744], [135894, -108737, 10639], [134788, -110897, 10848], [136333, -110824, 10770], [134448, -109368, 10788], [135768, -110211, 10742], [136369, -111658, 10756], [135223, -108649, 10645]] };
  const INS_Z = { 1: [-4046, -3826, -3717, -4114, -4115, -4221, -4440, -4442, -4461, -4466, -4498, -4513, -4489, -4489, -4446, -4407, -4268, -4193, -4141, -3848],
    2: [10752, 10765, 10746, 10753, 10737, 10726, 10759, 10774, 10755, 10790, 10821, 10870, 10838, 10842, 10836, 10784, 10780, 10762, 10751, 10760] };
  const ring = RING[f.id] || []; let k = 0;
  while (homes.length < INSIDE_COUNT && k < ring.length) { homes.push({ x: ring[k][0], y: ring[k][1], z: ring[k][2] + 60 }); k++; }
  const slots = [];
  for (let i = 0; i < INSIDE_COUNT; i++) {
    const a = i * (360 / INSIDE_COUNT) * Math.PI / 180, r = 350 + (i % 3) * 150, h = homes[i] || homes[homes.length - 1];
    slots.push({ id: 0, due: 0, fresh: true, x: f.cx + Math.cos(a) * r, y: f.cy + Math.sin(a) * r, z: (INS_Z[f.id] ? INS_Z[f.id][i] : f.cz) + 120, hx: h.x, hy: h.y, hz: h.z });
  }
  return slots;
}
if (!global.__rbSlots) global.__rbSlots = {};
FORTS.forEach(function (f) {
  if (!global.__rbFortSt[f.id]) global.__rbFortSt[f.id] = { kills: 0, conquered: false };
  const old = global.__rbSlots[f.id];
  if (old && old.v2 !== 3) {   // versione precedente (15 orchi, avvicinamento): si tolgono gli orchi vecchi e si rifanno i posti
    (old.inside || []).concat(old.patrol || []).forEach(function (sl) { if (sl.id) { try { mpDestroy(sl.id); } catch (e) {} delete ORCS[sl.id]; } });
    delete global.__rbSlots[f.id];
  }
  if (!global.__rbSlots[f.id]) global.__rbSlots[f.id] = { v2: 3, inside: buildSlots(f), patrol: [] };
});
function pickKind(n, f) {   // n = orchi gia' nati nel forte (vivi + uccisi)
  if (n === BOSS_N) return "orco_capo";
  if (n > BOSS_N) return "orco_corazzato";
  const r = Math.random();
  if (r < 0.30) return "orco_furioso";
  return r < 0.65 ? "orco" : "orco_guerriero";   // normali: spada+scudo oppure spadone
}
function insideAlive(f) { let n = 0; global.__rbSlots[f.id].inside.forEach(function (sl) { if (sl.id) n++; }); return n; }
function aliveCount(f) {
  const s = global.__rbSlots[f.id]; let n = 0;
  s.inside.concat(s.patrol).forEach(function (sl) { if (sl.id) n++; });
  return n;
}
function fortOrcIds(f) {
  const s = global.__rbSlots[f.id]; const out = [];
  s.inside.concat(s.patrol).forEach(function (sl) { if (sl.id) out.push(sl.id); });
  return out;
}
// ---- vita in percentuale (proprieta' "percentages" del server) ----
function getHp(id) {
  const p = mp.get(id, "percentages");
  if (p === undefined || p === null) return undefined;
  if (typeof p === "number") return p;
  const k = ("healthPercentage" in p) ? "healthPercentage" : ("health" in p ? "health" : Object.keys(p)[0]);
  return typeof p[k] === "number" ? p[k] : undefined;
}
function setHp(id, v) {
  const p = mp.get(id, "percentages") || {};
  const k = ("healthPercentage" in p) ? "healthPercentage" : ("health" in p ? "health" : "healthPercentage");
  const o = Object.assign({}, p); o[k] = v;
  if (!("magickaPercentage" in o) && !("magicka" in o)) { o.magickaPercentage = 1; o.staminaPercentage = 1; }
  mpSet(id, "percentages", o);
}
// Vita desiderata per tipo (barra piena alla nascita; i danni sono moltiplicati per base/vita, base stimata 225, capo 200)
const ORC_HP = { orco: 36, orco_guerriero: 36, orco_furioso: 29, orco_corazzato: 56, orco_capo: 104, gigante: 200, mammut: 250 };   // [gm_v28] gigante 200 e mammut 250 decisi da Davide il 17/11/2026 (danno invariato; pensati per party da 5-10 con skill tree)   // pensate per giocatori con equip in acciaio (spada 8, spadone 17 di danno)
const BOSS_N = 40;   // i primi 40 orchi sono normali/furiosi, il 41esimo (n = 40) e' il capo, dal 42esimo solo corazzati
const STEEL_SWORD = 0x13989, STEEL_GREATSWORD = 0x13987, STEEL_SHIELD = 0x13955;
let _wid = null;
function getWeaponIds() {
  if (_wid) return _wid;
  try { const j = JSON.parse(_fs.readFileSync("weapon-ids.json", "utf8")); _wid = { w: new Set(j.weapons), s: new Set(j.shields) }; log("[EQUIP] elenco armi caricato: " + j.weapons.length + " armi, " + j.shields.length + " scudi"); }
  catch (e) { log("[EQUIP] weapon-ids.json NON caricato: " + e); _wid = { w: new Set(), s: new Set() }; }
  return _wid;
}
// equipaggiamento dell'orco: tolte le armi e gli scudi di serie, messe armi/scudo d'acciaio
function equipOrc(id, kind) {
  try {
    const ids = getWeaponIds();
    const inv = mp.get(id, "inventory"); if (!inv || !inv.entries) return;
    const before = inv.entries.filter(function (e) { return ids.w.has(e.baseId) || ids.s.has(e.baseId); }).map(function (e) { return e.baseId.toString(16) + (e.worn ? "*" : ""); });
    const out = inv.entries.filter(function (e) { return !ids.w.has(e.baseId) && !ids.s.has(e.baseId); });
    const twoH = kind === "orco_guerriero" || kind === "orco_furioso" || kind === "orco_capo";
    out.push({ baseId: twoH ? STEEL_GREATSWORD : STEEL_SWORD, count: 1, worn: true });
    if (!twoH) out.push({ baseId: STEEL_SHIELD, count: 1, worn: true });
    mpSet(id, "inventory", { entries: out });
    log("[EQUIP] " + kind + " " + id.toString(16) + ": tolti [" + before.join(",") + "], messi " + (twoH ? "spadone" : "spada+scudo") + " d'acciaio");
  } catch (e) { log("[EQUIP] errore " + e); }
}
const ORC_BASE_HP = { orco: 225, orco_guerriero: 225, orco_furioso: 225, orco_corazzato: 225, orco_cacciatore: 225, orco_capo: 200, gigante: 250, mammut: 500 };   // giganti/mammut: vita del server = vita base della razza (GiantRace 250, MammothRace 500) + scarto ACBS 0
// Barra piena: l'orco nasce con percentuale 1 (barra rossa PIENA). Il server toglie danno/base (225), quindi ogni calo viene
// moltiplicato per base/vita_voluta: cosi' i colpi necessari sono quelli di una vita di "ORC_HP" ma la barra parte da piena.
global.__rbHpScale = global.__rbHpScale || {};
function applyOrcHp(id, kind) {
  const want = ORC_HP[kind]; if (!want) return;
  const mul = Math.max(1, (ORC_BASE_HP[kind] || 225) / want);
  global.__rbHpScale[id] = { mul: mul, last: 1, kind: kind, want: want };
  const go = function () { try { const sc = global.__rbHpScale[id]; if (!sc || sc.last < 1) return; setHp(id, 1); log("[VITA] " + kind + " " + id.toString(16) + " nasce a barra piena, vita " + want + "/" + want + " (moltiplicatore danno x" + mul.toFixed(2) + ", letta " + getHp(id) + ")"); } catch (e) { log("[VITA] errore " + e); } };
  go(); setTimeout(go, 800); setTimeout(go, 2500);
}
// Un colpo PARATO dall'orco vale solo il 10% (regola del server). Lo portiamo al 40%: il blocco conta ma non rende l'orco immortale.
const BLOCK_FACTOR = 4;
if (global.__rbScaleTimer) clearInterval(global.__rbScaleTimer);
global.__rbScaleTimer = setInterval(function () {
  const T = global.__rbHpScale;
  Object.keys(T).forEach(function (k) {
    const id = Number(k), sc = T[k];
    try {
      const hp = getHp(id);
      if (typeof hp !== "number" || hp <= 0) { delete T[k]; return; }
      if (sc.ignora && Date.now() < sc.ignora) { sc.last = hp; return; }   // [gm_v28] vita cambiata dal server (prove, rientro a vita piena): non e' un colpo
      if (hp < sc.last - 0.00005) {
        const raw = sc.last - hp;
        let f = sc.mul, blk = false;
        if (sc.pendBlk && Date.now() - sc.pendBlk < 700) { f *= BLOCK_FACTOR; blk = true; }
        sc.pendBlk = 0;
        let nh = sc.last - raw * f;
        if (nh < 0.002) nh = 0;
        sc.lastRaw = raw; sc.lastT = Date.now(); sc.comp = blk; sc.lastBase = sc.last;
        sc.last = nh;
        setHp(id, nh);
        log("[VITA] " + sc.kind + " " + id.toString(16) + " colpito: danno vero " + (raw * (ORC_BASE_HP[sc.kind] || 225)).toFixed(1) + (blk ? " (parato, portato al 40%)" : "") + " -> restano " + (nh * sc.want).toFixed(1) + "/" + sc.want);
      } else sc.last = hp;
    } catch (e) { delete T[k]; }
  });
}, 100);
// colpo parato segnalato dal client: se il calo e' gia' stato applicato lo correggo, altrimenti lo segno per il prossimo calo
function markBlocked(id) {
  const sc = global.__rbHpScale[id]; if (!sc) return;
  try {
    if (sc.lastT && Date.now() - sc.lastT < 700 && !sc.comp) {
      const extra = sc.lastRaw * sc.mul * (BLOCK_FACTOR - 1);
      let nh = sc.last - extra; if (nh < 0.002) nh = 0;
      sc.comp = true; sc.last = nh; setHp(id, nh);
      log("[VITA] " + sc.kind + " " + id.toString(16) + " colpo parato corretto al 40% -> restano " + (nh * sc.want).toFixed(1) + "/" + sc.want);
    } else sc.pendBlk = Date.now();
  } catch (e) { }
}
function spawnOrcAt(f, slot, kind, tipo, at) {
  const id = mpPlace(ORC_BASE[kind]);
  const P = at || slot;
  mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [P.x, P.y, P.z], rot: [0, 0, 0] });
  mpSet(id, "private.rbEvoked", true);
  mpSet(id, "private.rbTitle", ORC_TITLES[kind]);
  (function (aid) { setTimeout(function () { sanitizeInventory(aid, "nascita"); }, 700); })(id);
  slot.id = id;
  log("[FORTI] nasce " + kind + " (" + tipo + ") id " + id.toString(16) + " base " + ORC_BASE[kind].toString(16) + " a " + Math.round(P.x) + "," + Math.round(P.y) + "," + Math.round(P.z));
  ORCS[id] = { fort: f.id, kind: kind, tipo: tipo, slot: slot, born: Date.now() };
  try { if (global.__rbAT && global.__rbAT.onBirth) global.__rbAT.onBirth(id, kind, slot, f); } catch (e) { }
  applyOrcHp(id, kind);
  (function (aid, k) { setTimeout(function () { equipOrc(aid, k); }, 900); })(id, kind);
  return id;
}
function broadcast(text) { onlineUsers().forEach(function (u) { sendTo(u, { customPacketType: "rbNotify", text: text }); }); }
function alertAdmins(text) { setTimeout(function () { alertAdmins2(text); }, 300); }
function alertAdmins2(text) { const a = adminUsers(); log("[GUERRA] avviso admin a " + a.length + " (online " + onlineUsers().length + ")"); a.forEach(function (u) { sendTo(u, { customPacketType: "rbAlert", text: text }); }); }

global.__rbFS = global.__rbFS || {};   // stato di combattimento di ogni forte: patrol | attack | hold | yellow
global.__rbBootAt = global.__rbBootAt || Date.now();
// Gli orchi NON vengono mai spostati ne' ricreati: nascono una volta (all'avvio) e li guida il gioco del giocatore piu' vicino.
// Il server decide solo lo STATO e il BERSAGLIO di ogni orco; il client (gioco del giocatore) cammina/attacca di conseguenza.
function playersList(users) {
  const out = users.map(function (u) { const p = PLAYERS[u]; return { pid: profileOfUser(u), user: u, actor: mp.getUserActor(u), world: p.world, pos: p.pos }; });
  Object.keys(global.__rbFakePlayers || {}).forEach(function (k) { const p = global.__rbFakePlayers[k]; out.push({ pid: k, user: -1, actor: 0, world: p.world, pos: p.pos, fake: true }); });
  return out;
}
function fortAI(f, plist, now) {
  const fs = global.__rbFS[f.id] || (global.__rbFS[f.id] = { mode: "patrol", since: now, holdUntil: 0, targets: {}, elig: [] });
  const dd = function (p) { return p.world === 0x3c ? Math.hypot(p.pos[0] - f.cx, p.pos[1] - f.cy) : 1e9; };
  const inRed = plist.filter(function (p) { return dd(p) < RED_R; });
  const inYel = plist.filter(function (p) { return dd(p) < YELLOW_R; });
  const prev = fs.mode; let m = prev;
  if (inRed.length) m = "attack";
  else if (prev === "attack") { if (inYel.length) { m = "hold"; fs.holdUntil = now + HOLD_MS; } else m = "patrol"; }
  else if (prev === "hold") { if (!inYel.length) m = "patrol"; else if (now >= fs.holdUntil) m = "yellow"; }
  else if (prev === "yellow") { if (!inYel.length) m = "patrol"; }
  if (m !== prev) { fs.mode = m; fs.since = now; log("[FORTI] " + f.name + ": " + prev + " -> " + m + " (zona rossa " + inRed.length + ", gialla " + inYel.length + ")"); }
  const elig = m === "attack" ? inRed : (m === "yellow" ? inYel : []);
  fs.elig = elig.map(function (p) { return p.pid; });
  const prevT = fs.targets || {};
  fs.targets = {};
  if (elig.length) {
    fortOrcIds(f).forEach(function (id) {
      try {
        if (mp.get(id, "isDead")) return;
        const op = mp.get(id, "pos"); let best = null, bd = 1e18, keep = null, kd = 1e18;
        elig.forEach(function (p) {
          const d = Math.hypot(op[0] - p.pos[0], op[1] - p.pos[1]);
          if (d < bd) { bd = d; best = p; }
          if (prevT[id] !== undefined && String(p.pid) === String(prevT[id])) { keep = p; kd = d; }
        });
        // anti-balletto: l'orco resta sul suo bersaglio finche' un altro non e' MOLTO piu' vicino (meta' distanza, almeno 400 unita' di differenza)
        if (keep && !(bd < kd * 0.5 && kd - bd > 400)) best = keep;
        if (best) fs.targets[id] = best.pid;
      } catch (e) { }
    });
  }
  return fs;
}
function sendFortPackets(f, fs, plist) {
  const ids = fortOrcIds(f); if (!ids.length) return;
  const homeOf = {}; global.__rbSlots[f.id].inside.forEach(function (sl) { if (sl.id) homeOf[sl.id] = sl; });
  const o = ids.map(function (id) { const sl = homeOf[id]; return [id, fs.targets[id] === undefined ? -1 : fs.targets[id], sl ? Math.round(sl.hx) : 0, sl ? Math.round(sl.hy) : 0, sl ? Math.round(sl.hz) : 0]; });
  const tp = {}; plist.forEach(function (p) { if (!p.fake) tp[p.pid] = p.actor; });
  plist.forEach(function (p) {
    if (p.fake || p.world !== 0x3c) return;
    if (Math.hypot(p.pos[0] - f.cx, p.pos[1] - f.cy) > ACTIVATE_R) return;
    sendTo(p.user, { customPacketType: "rbFort", f: f.id, mode: fs.mode, cx: f.cx, cy: f.cy, red: RED_R, o: o, tp: tp, elig: fs.elig });
  });
}
function fortTick() {
  global.__rbLastTick = Date.now();
  try {
    const now = Date.now();
    if (now - global.__rbBootAt < 4000) return;   // aspetta la pulizia di avvio
    const users = onlineUsers();
    if (!global.__rbHb || now - global.__rbHb > 10000) { global.__rbHb = now; try { log("[FORTI] battito: online " + users.length + " " + JSON.stringify(Object.keys(PLAYERS).map(function (u) { const p = PLAYERS[u]; return [u, Math.round((now - p.t) / 1000) + "s fa", p.world.toString(16), Math.round(p.pos[0]), Math.round(p.pos[1]), Math.round(p.pos[2])]; })) + " | " + FORTS.map(function (f) { return f.id + ":" + (global.__rbFS[f.id] ? global.__rbFS[f.id].mode : "-") + "/" + aliveCount(f); }).join(" ")); } catch (e) { } }
    const plistAll = playersList(users);
    const plist = plistAll.filter(function (p) { return !(global.__rbPeace && !p.fake); });   // evoca_pace: i giocatori veri sono ignorati (prova della pattuglia da vicino)
    FORTS.forEach(function (f) {
      const st = global.__rbFortSt[f.id];
      if (st.conquered) return;
      try { if (_fs.readFileSync("forts-skip.txt", "utf8").split(",").indexOf(String(f.id)) >= 0) return; } catch (e) { }   // DEBUG: file forts-skip.txt con gli id dei forti da tenere spenti (es. 1)
      const fs = fortAI(f, plist, now);
      // nascite: all'avvio tutti i 20 posti si riempiono nei punti sparsi; dopo una morte il rimpiazzo nasce dentro le mura dopo 4 s
      const s = global.__rbSlots[f.id];
      let spawned = 0;
      for (let i = 0; i < s.inside.length && spawned < MAX_SPAWN_PER_TICK; i++) {
        const sl = s.inside[i];
        if (sl.id || now < sl.due) continue;
        const n = insideAlive(f) + st.kills;      // orchi gia' nati nel forte
        if (n >= f.target) break;                 // obiettivo: mai piu' orchi di quelli che mancano
        try {
          const kind = pickKind(n, f);
          spawnOrcAt(f, sl, kind, sl.fresh ? "campo" : "dentro", sl.fresh ? { x: sl.hx, y: sl.hy, z: sl.hz } : undefined);
          sl.fresh = false;
          ORCS[sl.id].last = n >= BOSS_N;   // capo + corazzati: restano a terra 5 minuti
          spawned++;
          if (kind === "orco_capo") log("[FORTI] " + f.name + ": nato il CAPO (orco " + (n + 1) + " di " + f.target + ")");
        } catch (e) { log("[FORTI] spawn errore " + e); sl.due = now + 5000; }
      }
      // orchi sperduti (fuori dalla zona rossa) con nessun giocatore vicino: tornano a casa (il server puo' spostarli solo se nessuno li comanda)
      if (fs.mode === "patrol" && !plist.some(function (p) { return p.world === 0x3c && Math.hypot(p.pos[0] - f.cx, p.pos[1] - f.cy) < YELLOW_R + 4000; })) {
        s.inside.forEach(function (sl) {
          if (!sl.id) return;
          try {
            if (mp.get(sl.id, "isDead")) return;
            const op = mp.get(sl.id, "pos");
            if (Math.hypot(op[0] - sl.hx, op[1] - sl.hy) > 2500) { mpSet(sl.id, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.hx, sl.hy, sl.hz], rot: [0, 0, 0] }); log("[FORTI] orco " + sl.id.toString(16) + " sperduto, rimesso a casa"); }
          } catch (e) { }
        });
      }
      sendFortPackets(f, fs, plistAll);
    });
  } catch (e) { log("[FORTI] tick errore " + e); }
}
if (global.__rbPatrolTimer) { clearInterval(global.__rbPatrolTimer); global.__rbPatrolTimer = null; }
if (global.__rbFortTimer) clearInterval(global.__rbFortTimer);
global.__rbFortTimer = setInterval(fortTick, 2000);

global.__rbFortDeath = function (actorId, killerId) {
  const o = ORCS[actorId];
  if (!o) return;
  try { if (global.__rbAT && global.__rbAT.onDeath) global.__rbAT.onDeath(actorId, o); } catch (e) { }
  delete ORCS[actorId];
  setTimeout(function () { try { setOrcLoot(actorId, o.kind); } catch (e) { log("[ORCHI] loot errore " + e); } }, 1500);
  if (!o.fort) return;   // orco evocato dallo staff: non conta per la conquista
  const f = FORTS.find(x => x.id === o.fort), st = global.__rbFortSt[f.id];
  o.slot.id = 0;
  o.slot.due = Date.now() + INSIDE_RESPAWN_MS;
  if (o.last) global.__rbCorpseNext = 300000;   // capo e corazzati restano a terra 5 minuti
  st.kills++;
  log("[FORTI] " + f.name + ": orco morto (dentro), uccisi " + st.kills + "/" + f.target);
  if (st.kills >= f.target) {
    st.conquered = true;
    log("[FORTI] " + f.name + " CONQUISTATO");
    broadcast(f.name + " è stato conquistato! Tutti i difensori sono caduti.");
    const bannerText = "FORTE " + (f.id === 1 ? "NARZULBUR" : "LARGASHBUR") + " CONQUISTATO!";
    try { if (global.__rbAT && global.__rbAT.onConquest) global.__rbAT.onConquest(f, bannerText); } catch (e) { }
    onlineUsers().forEach(function (u) { sendTo(u, { customPacketType: "rbBanner", text: bannerText }); });
    alertAdmins("GUERRA - " + f.name + " CONQUISTATO (" + st.kills + "/" + f.target + "). Spawn spenti.");
  }
  saveFortState();
};

// Stato inviato al client (ID, admin, forti): risposta a "rbHello"
function sendState(userId) {
  const pid = profileOfUser(userId);
  sendTo(userId, {
    customPacketType: "rbState", pid: pid, admin: isAdminProfile(pid),
    forts: FORTS.map(function (f) { const st = global.__rbFortSt[f.id]; return { id: f.id, name: f.name, x: f.cx, y: f.cy, green: GREEN_R, red: RED_R, active: !st.conquered, orcs: st.conquered ? [] : fortOrcIds(f) }; }),
  });
}
function fortStatusText() {
  return FORTS.map(function (f) { const st = global.__rbFortSt[f.id]; return f.name + ": " + (st.conquered ? "CONQUISTATO" : (st.kills + "/" + f.target + " uccisi, " + aliveCount(f) + " vivi")); }).join(" | ");
}

const _prevCustom2 = global.__rbCustomPacket;
global.__rbCustomPacket = function (userId, rawContent) {
  try {
    const c = JSON.parse(rawContent);
    if (c.customPacketType === "rbHello") {
      PLAYERS[userId] = { t: Date.now(), pos: c.pos || [0, 0, 0], world: c.world || 0 };
      if (Date.now() - (global.__rbLastTick || 0) > 5000) { if (!global.__rbWdLog || Date.now() - global.__rbWdLog > 30000) { global.__rbWdLog = Date.now(); log("[FORTI] guardiano: il timer dei forti era fermo, lo faccio girare dal segnale del giocatore"); } try { fortTick(); } catch (e) { log("[FORTI] guardiano errore " + e); } try { if (global.__rbFortTimer) clearInterval(global.__rbFortTimer); global.__rbFortTimer = setInterval(fortTick, 2000); } catch (e) { } }
      sendState(userId);
      return;
    }
    if (c.customPacketType === "rbAdmin") {
      const pid = Number(c.id);
      if (!isAdminUser(userId)) { sendTo(userId, { customPacketType: "rbNotify", text: "Solo gli admin possono dare il ruolo admin." }); return; }
      if (!Number.isFinite(pid) || pid < 0) { sendTo(userId, { customPacketType: "rbNotify", text: "ID non valido." }); return; }
      const arr = readAdmins();
      if (!arr.includes(pid)) { arr.push(pid); try { _fs.writeFileSync(ADMINS_FILE, JSON.stringify(arr)); } catch (e) { log("[ADMIN] scrittura fallita " + e); } }
      log("[ADMIN] profileId " + pid + " reso admin da " + profileOfUser(userId));
      sendTo(userId, { customPacketType: "rbNotify", text: "Il giocatore con ID " + pid + " ora è admin." });
      onlineUsers().forEach(function (u) { if (profileOfUser(u) === pid) sendTo(u, { customPacketType: "rbNotify", text: "Ora sei admin." }); });
      return;
    }
    if (c.customPacketType === "rbGodHit") {   // colpo di un giocatore: misura il danno reale; con godmod o spadone daedrico l'NPC muore subito (danno 999)
      const gp = profileOfUser(userId), tid = Number(c.id);
      if (!tid || onlineUsers().some(function (u) { return mp.getUserActor(u) === tid; })) return;
      try { if (global.__rbGigHit) global.__rbGigHit(userId, tid, c.src); } catch (e) { log("[GIGANTI] colpo errore " + e); }   // [gm_v28]
      let hp0; try { hp0 = getHp(tid); } catch (e) { }
      if (c.blocked) markBlocked(tid);
      let okSword = false;
      if (Number(c.src) === 0x139B7) { try { const pi = mp.get(mp.getUserActor(userId), "inventory"); okSword = !!(pi && pi.entries.some(function (x) { return x.baseId === 0x139B7; })); } catch (e) { } }
      const god = isAdminUser(userId) && global.__rbGod && global.__rbGod[gp];
      if (okSword || god) { try { if (!mp.get(tid, "isDead")) mpSet(tid, "isDead", true); log("[GOD] colpo 999 su " + tid.toString(16)); } catch (e) { } return; }
      setTimeout(function () { try { const hp1 = getHp(tid); const o = ORCS[tid]; log("[DANNO] " + (o ? o.kind : "?") + " " + tid.toString(16) + " vita " + (hp0 === undefined ? "?" : hp0.toFixed(3)) + " -> " + (hp1 === undefined ? "?" : hp1.toFixed(3)) + " arma " + Number(c.src).toString(16) + (c.power ? " (potente)" : "") + (c.blocked ? " (PARATO)" : "")); } catch (e) { } }, 500);
      return;
    }
    if (c.customPacketType === "rbHorn") { log("[GUERRA] corni suonati per il forte " + c.fort + " (giocatore " + profileOfUser(userId) + ")"); return; }
  } catch (e) { log("[ADMIN] errore pacchetto: " + e); }
  if (_prevCustom2) _prevCustom2(userId, rawContent);
};
log("[FORTI] caricato: " + fortStatusText());

// conteggio a 0, orchi vivi rimossi (anche i cadaveri dei forti ancora a terra restano al loro timer), forte riacceso
function restartFort(f) {
  global.__rbSlots[f.id].inside.concat(global.__rbSlots[f.id].patrol || []).forEach(function (sl) { sl.fresh = true; if (!sl.id) { sl.due = 0; return; } try { delete ORCS[sl.id]; mpDestroy(sl.id); } catch (e) { } sl.id = 0; sl.due = 0; });
  const st = global.__rbFortSt[f.id]; st.kills = 0; st.conquered = false; global.__rbFS[f.id] = { mode: "patrol", since: Date.now(), holdUntil: 0, targets: {}, elig: [] }; saveFortState();
}

// ================== MAPPA PULITA (marcatori nascosti, porte chiuse) ==================
// mappa-config.json: { hide: [id marcatori da nascondere], lock: [id porte da chiudere] } generato da Skyrim.esm. Il client applica tutto.
global.__rbMappaLast = global.__rbMappaLast || {};
function mappaHi(userId, c) {
  if (c.have) { if (c.nOk !== undefined) log("[MAPPA] client " + userId + ": nascosti " + c.nHide + ", porte chiuse " + c.nLock + ", ok " + c.nOk + ", errori " + c.nErr + " (liste " + c.hide + "/" + c.lock + ") riaccesi: " + (c.nIds || 0) + " id, top " + (c.top || "-")); return; }
  if (Date.now() - (global.__rbMappaLast[userId] || 0) < 8000) return;
  global.__rbMappaLast[userId] = Date.now();
  try { if (global.__rbMappaUnlock && global.__rbMappaUnlock[userId]) { global.__rbMappaUnlock[userId] = false; log("[MAPPA] sblocca_tutto azzerato alla connessione di " + userId); } } catch (e) { }
  let cfg; try { cfg = JSON.parse(_fs.readFileSync("mappa-config.json", "utf8")); } catch (e) { log("[MAPPA] nessun mappa-config.json: " + e); return; }
  const H = cfg.hide || [], L = cfg.lock || [], UH = cfg.unhide || H, UL = cfg.unlock || L, CH = 150;
  const n = Math.max(Math.ceil(H.length / CH), Math.ceil(L.length / CH), Math.ceil(UH.length / CH), Math.ceil(UL.length / CH), 1);
  for (let i = 0; i < n; i++) sendTo(userId, { customPacketType: "rbMappa", first: i === 0, last: i === n - 1, hide: H.slice(i * CH, (i + 1) * CH), lock: L.slice(i * CH, (i + 1) * CH), uh: UH.slice(i * CH, (i + 1) * CH), ul: UL.slice(i * CH, (i + 1) * CH), hp: i === 0 ? (cfg.hideParents || []) : [], st: i === 0 ? (cfg.stubborn || []) : [], ro: i === 0 ? (cfg.reopen || []) : [], kp: i === 0 ? (cfg.keep || []) : [], cap: i === 0 ? (cfg.capitali || []) : [], mv: i === 0 ? (cfg.mv || []) : [] });   // mv = marcatori spostati (accampamenti dei giganti custom)   // cap = icone delle capitali: sempre visibili, sblocca_tutto non le tocca   // kp = luoghi tenuti: sblocca_tutto li mostra tutti sulla mappa   // ro = porte dei luoghi tenuti chiuse da versioni vecchie: il client le riapre   // st = marcatori che il gioco non lascia spegnere: il client li sposta fuori mappa   // hp = "genitori" degli accampamenti militari: spenti loro, sparisce tutto il campo e il suo marcatore
  log("[MAPPA] inviata la mappa pulita a " + userId + ": " + H.length + " marcatori nascosti, " + L.length + " porte chiuse");
}

function spawnCreatures(userId, name, qty) {
  const playerId = mp.getUserActor(userId);
  log("[SPAWN] richiesta " + name + " x" + qty + " user " + userId + " attore " + playerId);
  if (!playerId) return;
  let reply = function (t) { try { mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbNotify", text: t })); } catch (e) {} };

  if (!isAdminUser(userId)) { reply("Comando riservato agli admin."); return; }
  const _k0 = normName(name);
  if (_k0 === "sbloccatutto") {   // sblocca_tutto: solo admin. Mostra sulla mappa tutti i luoghi tenuti, anche non scoperti (NON apre le serrature); richiamato di nuovo torna alla mappa dei giocatori
    global.__rbMappaUnlock = global.__rbMappaUnlock || {};
    const on = !global.__rbMappaUnlock[userId]; global.__rbMappaUnlock[userId] = on;
    sendTo(userId, { customPacketType: "rbMappaSblocca", on: on });
    reply(on ? "Vista admin: vedi sulla mappa tutti i luoghi tenuti, anche quelli non ancora scoperti. Le porte chiuse restano chiuse (scrivi di nuovo sblocca_tutto per tornare alla mappa dei giocatori)." : "Mappa dei giocatori ripristinata.");
    log("[MAPPA] sblocca_tutto " + (on ? "ATTIVO" : "SPENTO") + " per utente " + userId); return;
  }
  if (_k0 === "riattiva") {   // evoca_riattiva_1 (Windhelm) / evoca_riattiva_2 (Riften): azzera il conteggio e riaccende il forte
    const f = FORTS.find(x => x.id === Number(qty));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    const st = global.__rbFortSt[f.id]; st.kills = 0; st.conquered = false; saveFortState();
    reply(f.name + " riacceso."); log("[FORTI] riacceso " + f.name); return;
  }
  if (_k0 === "riavviaforte") {   // riavvia_forte_1 = Riften (id interno 2), riavvia_forte_2 = Windhelm (id interno 1): conteggio a 0, orchi vivi rimossi, forte riacceso
    const f = FORTS.find(x => x.id === (Number(qty) === 1 ? 2 : Number(qty) === 2 ? 1 : -1));
    if (!f) { reply("Forte non valido (riavvia_forte_1 = Riften, riavvia_forte_2 = Windhelm)."); return; }
    restartFort(f);
    reply(f.name + " riavviato: conteggio 0/" + f.target + ", orchi rinnovati."); log("[FORTI] riavviato a mano " + f.name); return;
  }
  if (_k0 === "pace") {   // evoca_pace_1 = gli orchi ignorano i giocatori veri (per guardarli pattugliare da vicino), evoca_pace_0 = normale
    global.__rbPeace = Number(qty) === 1; reply("Pace " + (global.__rbPeace ? "ATTIVA: gli orchi ignorano i giocatori" : "spenta")); log("[FORTI] pace " + global.__rbPeace); return;
  }
  if (_k0 === "bannerconquista") {   // evoca_bannerconquista_1 = Riften, _2 = Windhelm: mostra a te (solo prova) la scritta di conquista
    const f = FORTS.find(x => x.id === (Number(qty) === 1 ? 2 : Number(qty) === 2 ? 1 : -1));
    if (!f) { reply("Forte non valido (1 = Riften, 2 = Windhelm)."); return; }
    sendTo(userId, { customPacketType: "rbBanner", text: "FORTE " + (f.id === 1 ? "NARZULBUR" : "LARGASHBUR") + " CONQUISTATO!" });
    reply("Scritta di prova inviata."); return;
  }
  if (_k0 === "daedrico") {   // daedrico: set daedrico completo (elmo, corazza, guanti, stivali, scudo) + spadone, senza incantesimi
    const inv = mp.get(playerId, "inventory") || { entries: [] };
    [0x0001396D, 0x0001396B, 0x0001396C, 0x0001396A, 0x0001396E, 0x000139B7].forEach(function (bid) {
      const e = inv.entries.find(function (x) { return x.baseId === bid; });
      if (e) e.count += 1; else inv.entries.push({ baseId: bid, count: 1 });
    });
    mpSet(playerId, "inventory", inv);
    reply("Set daedrico + spadone aggiunti (peso 0, spadone danno 999)."); log("[ITEM] set daedrico a " + profileOfUser(userId)); return;
  }
  if (_k0 === "arcodaedrico") {   // 24/11: arco daedrico + 100 frecce daedriche (prove di arceria)
    const inv = mp.get(playerId, "inventory") || { entries: [] };
    [[0x000139B5, 1], [0x000139C0, 100]].forEach(function (p) {
      const e = inv.entries.find(function (x) { return x.baseId === p[0] && !x.worn; });
      if (e) e.count += p[1]; else inv.entries.push({ baseId: p[0], count: p[1] });
    });
    mpSet(playerId, "inventory", inv);
    reply("Arco daedrico + 100 frecce daedriche aggiunti."); log("[ITEM] arco daedrico a " + profileOfUser(userId)); return;
  }
  if (_k0 === "acciaio") {   // give_setacciaio: set d'acciaio completo (elmo, corazza, guanti, stivali, scudo) + spadone
    const inv = mp.get(playerId, "inventory") || { entries: [] };
    [0x00013954, 0x00013952, 0x00013953, 0x00013951, 0x00013955, 0x00013987].forEach(function (bid) {
      const e = inv.entries.find(function (x) { return x.baseId === bid; });
      if (e) e.count += 1; else inv.entries.push({ baseId: bid, count: 1 });
    });
    mpSet(playerId, "inventory", inv);
    reply("Set d'acciaio + spadone aggiunti (peso 0)."); log("[ITEM] set acciaio a " + profileOfUser(userId)); return;
  }
  if (_k0 === "godmod") {   // godmod: attiva/disattiva (solo admin): danno 999 ai colpi del giocatore (vedi pacchetto rbGodHit)
    global.__rbGod = global.__rbGod || {};
    const pr = profileOfUser(userId); global.__rbGod[pr] = !global.__rbGod[pr];
    reply(global.__rbGod[pr] ? "GODMOD ATTIVO: vita 999, danno 999." : "GODMOD SPENTO.");
    mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbGod", on: !!global.__rbGod[pr] }));
    log("[GOD] " + pr + " -> " + global.__rbGod[pr]); return;
  }
  if (_k0 === "stato") { reply(fortStatusText()); return; }
  if (_k0 === "colpisci") {   // evoca_colpisci_<forte>: SOLO PROVA, uccide l'orco del forte piu' vicino
    const f = FORTS.find(x => x.id === Number(qty));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    const me = mp.get(playerId, "pos");
    const c = fortOrcIds(f).map(function (id) { try { if (mp.get(id, "isDead")) return null; return { id: id, d: dist(mp.get(id, "pos"), me) }; } catch (e) { return null; } }).filter(Boolean).sort((p, q) => p.d - q.d)[0];
    if (!c) { reply("Nessun orco vivo."); log("[FORTI] colpisci: nessun orco"); return; }
    mpSet(c.id, "isDead", true); log("[FORTI] colpisci: ucciso " + c.id.toString(16) + " a " + Math.round(c.d)); reply("Orco ucciso."); return;
  }
  if (_k0 === "quasi") {   // evoca_quasi_<forte>: SOLO PROVA, porta il conteggio a un passo dal capo (il prossimo orco che nasce e' il capo)
    const f = FORTS.find(x => x.id === Number(qty));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    global.__rbFortSt[f.id].kills = Math.max(0, BOSS_N - insideAlive(f)); reply("Conteggio a " + global.__rbFortSt[f.id].kills + "/" + f.target); log("[FORTI] conteggio forzato " + global.__rbFortSt[f.id].kills); return;
  }
  if (_k0 === "ultimo") {   // evoca_ultimo_<forte>: SOLO PROVA, porta il conteggio a target-1 (la prossima uccisione conquista il forte)
    const f = FORTS.find(x => x.id === Number(qty));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    global.__rbFortSt[f.id].kills = f.target - 1; reply("Conteggio a " + (f.target - 1) + "/" + f.target); log("[FORTI] conteggio forzato " + (f.target - 1)); return;
  }
  if (_k0 === "vaicentro") {   // evoca_vaicentro_1 / _2: ti porta DENTRO al forte
    const f = FORTS.find(x => x.id === Number(qty));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    mpSet(playerId, "locationalData", { cellOrWorldDesc: WORLD, pos: f.id === 1 ? [157880, 9950, -4400] : [f.cx + 400, f.cy, f.cz + 120], rot: [0, 0, 0] });
    reply("Sei dentro al " + f.name + "."); log("[FORTI] teletrasporto al centro di " + f.name); return;
  }
  if (_k0 === "spegni") {   // evoca_spegni_N: prova: spegne il forte (conquistato, orchi rimossi) senza dover uccidere tutti
    const f = FORTS.find(x => x.id === Number(qty));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    global.__rbFortSt[f.id].conquered = true;
    global.__rbSlots[f.id].inside.forEach(function (sl) { if (!sl.id) return; try { delete ORCS[sl.id]; mpDestroy(sl.id); } catch (e) { } sl.id = 0; });
    reply(f.name + " spento (usa evoca_riattiva_" + f.id + " per riaccenderlo)."); log("[FORTI] spento a mano " + f.name); return;
  }
  if (_k0 === "raggio") {   // evoca_raggio_N: ti porta a N*100 unita' dal centro di Riften (prova della zona rossa)
    const f = FORTS.find(x => x.id === 2); const _pp = f.patrol[0];
    const dx = _pp[0] - f.cx, dy = _pp[1] - f.cy, L = Math.hypot(dx, dy), R = Number(qty) * 100;
    mpSet(playerId, "locationalData", { cellOrWorldDesc: WORLD, pos: [f.cx + dx / L * R, f.cy + dy / L * R, _pp[2] + 120], rot: [0, 0, 0] });
    reply("Sei a " + R + " unita dal centro di Riften."); log("[FORTI] teletrasporto a raggio " + R); return;
  }
  if (_k0.indexOf("vai_") === 0) {   // [david 9/12/2026] S-15: evoca_vai_<animale o ingrediente>_<N>: ti porta sul punto di spawn N (evoca_vai_cervo_0 = quanti punti)
    const cosa = _k0.slice(4), n = Number(qty); let punti = [];
    try { punti = (faunaCarica() || []).filter(function (sl) { return sl.sp === cosa; }).map(function (sl) { return { x: sl.x, y: sl.y, z: sl.z, nome: cosa + " " + sl.fe + " #" + (sl.idx + 1) }; }); } catch (e) { }
    if (!punti.length && global.__rbIngr && global.__rbIngr.punti) { const P = global.__rbIngr.punti; punti = Object.keys(P).map(function (k) { return P[k]; }).filter(function (p) { return p.ingredient === cosa; }).map(function (p) { return { x: p.center.x, y: p.center.y, z: p.center.z, nome: p.id }; }); }
    if (!punti.length) { reply("Nessun punto di spawn per '" + cosa + "'. Animali: " + Object.keys(FAUNA_SPECIE).join(", ") + ". Ingredienti: nome inglese, es. evoca_vai_lavender_1."); return; }
    if (!(n >= 1 && n <= punti.length)) { reply(cosa + ": " + punti.length + " punti di spawn. Scrivi evoca_vai_" + cosa + "_N con N da 1 a " + punti.length + "."); return; }
    const pt = punti[n - 1];
    mpSet(playerId, "locationalData", { cellOrWorldDesc: WORLD, pos: [pt.x, pt.y, pt.z + 120], rot: [0, 0, 0] });
    reply("Sei sul punto di spawn " + pt.nome + " (" + n + " di " + punti.length + ")."); log("[SPAWN] teletrasporto admin sul punto " + pt.nome); return;
  }
  if (_k0 === "vaigiganti") {   // [gm_v28] evoca_vaigiganti_N (1-4): ti porta sul bordo dell'accampamento dei giganti N (fuori dall'area d'attacco)
    const c = gigCampi().find(function (x) { return x.id === Number(qty); });
    if (!c) { reply("Accampamento non valido (1-4)."); return; }
    mpSet(playerId, "locationalData", { cellOrWorldDesc: WORLD, pos: [c.x + 4500, c.y, c.z + 2500], rot: [0, 0, 0] });
    reply("Sei vicino all'accampamento " + c.id + ": " + c.nome + " (" + c.feudo + ")."); log("[GIGANTI] teletrasporto al campo " + c.id); return;
  }
  if (_k0 === "vaiforziere") {   // [gm_v28] evoca_vaiforziere_N: ti porta accanto ai forzieri dell'accampamento N (prova)
    const c = gigCampi().find(function (x) { return x.id === Number(qty); }); const f = c && (c.forzieri || [])[0];
    if (!f) { reply("Accampamento non valido (1-4)."); return; }
    mpSet(playerId, "locationalData", { cellOrWorldDesc: WORLD, pos: [f.x + 250, f.y, f.z + 150], rot: [0, 0, 0] });
    reply("Sei accanto ai forzieri dell'accampamento " + c.id + "."); return;
  }
  if (_k0 === "giganti") {   // [gm_v28] evoca_giganti_0 = stato, evoca_giganti_1 = rinascita subito (solo i morti)
    if (Number(qty) === 1) { reply("Giganti: rinascono subito " + gigCiclo("comando") + " creature."); return; }
    reply(global.__rbGigStato()); return;
  }
  if (_k0 === "vaiforte") {   // evoca_vaiforte_1 (Windhelm) / evoca_vaiforte_2 (Riften): ti porta poco fuori dal forte, prima della zona di guerra
    const _inner = Number(qty) >= 10; const f = FORTS.find(x => x.id === (Number(qty) % 10));
    if (!f) { reply("Forte non valido (1 = Windhelm, 2 = Riften)."); return; }
    const _pp = f.patrol[f.id === 1 ? 3 : 0];
    let p = _inner ? { x: f.cx + 400, y: f.cy, z: f.cz } : { x: _pp[0], y: _pp[1], z: _pp[2] };
    mpSet(playerId, "locationalData", { cellOrWorldDesc: WORLD, pos: [p.x, p.y, p.z + (f.id === 1 ? 600 : 120)], rot: [0, 0, 0] });
    reply("Sei vicino al " + f.name + "."); log("[FORTI] teletrasporto al " + f.name); return;
  }
  const key = normName(name);
  if (!TEST_COMMANDS && TEST_KEYS.includes(key)) { reply("Comando di prova disattivato."); return; }
  if (key === "cadavere") {   // SOLO TEST: durata dei cadaveri in secondi (0 = torna a 30 s); si azzera al riavvio
    global.__rbCorpseMs = Number(qty) > 0 ? Math.min(600, Number(qty)) * 1000 : 0;
    log("[TEST] durata cadavere: " + (global.__rbCorpseMs || CORPSE_MS) + " ms");
    reply("Durata cadavere: " + ((global.__rbCorpseMs || CORPSE_MS) / 1000) + " s");
    return;
  }
  if (key === "locanda") {   // SOLO TEST: porta il giocatore nella sala della locanda (pavimento piatto)
    const pts = { locanda: ["106666:Skyrim.esm", [-117, -400, 70]], p1: ["3c:Skyrim.esm", [25243, -19528, -3474]], p2: ["3c:Skyrim.esm", [19855, -7423, -3283]], p3: ["3c:Skyrim.esm", [18313, -10665, -4290]], p4: ["3c:Skyrim.esm", [31524, -10251, -3820]] };
    const k = Number(qty) === 1 ? "locanda" : "p" + (Number(qty) - 1);
    const pt = pts[k] || pts.locanda;
    mpSet(playerId, "locationalData", { cellOrWorldDesc: pt[0], pos: pt[1], rot: [0, 0, 0] });
    log("[TEST] giocatore portato in " + k);
    return;
  }
  if (key === "apri") {   // SOLO TEST: apre la finestra di loot del cadavere evocato piu' vicino (come premere E)
    const me2 = mp.get(playerId, "pos");
    const dead = readEvoked().map(function (id) {
      try { if (!mp.get(id, "isDead")) return null; return { id: id, d: dist(mp.get(id, "pos"), me2) }; } catch (e) { return null; }
    }).filter(Boolean).sort((a, b) => a.d - b.d);
    if (!dead.length) { reply("Nessun cadavere."); return; }
    doLoot(userId, dead[0].id, true);
    return;
  }
  if (key === "provatutti") {   // SOLO TEST: per ogni creatura: evoca, uccide, controlla il loot (server + client) e la rimuove
    const names = []; const seenB = new Set();
    Object.keys(CREATURES).forEach(function (nm) { if (!seenB.has(CREATURES[nm])) { seenB.add(CREATURES[nm]); names.push(nm); } });
    const start = Math.max(0, (Number(qty) || 1) - 1);
    const ldP = mp.get(playerId, "locationalData");
    let idx = start;
    log("[PROVA] inizio, " + (names.length - start) + " creature");
    const step = function () {
      if (idx >= names.length) { log("[PROVA] FINE"); reply("Prova finita."); return; }
      const nm = names[idx++];
      let id = 0;
      try {
        id = mpPlace(CREATURES[nm]);
        mpSet(id, "locationalData", { cellOrWorldDesc: ldP.cellOrWorldDesc, pos: [ldP.pos[0] + 250, ldP.pos[1] + 250, ldP.pos[2] + 20], rot: [0, 0, 0] });
        mpSet(id, "private.rbEvoked", true); rememberEvoked(id);
        if (TITLES[nm]) mpSet(id, "private.rbTitle", TITLES[nm]);
      } catch (e) { log("[PROVA] " + nm + " ERRORE spawn " + e); setTimeout(step, 500); return; }
      setTimeout(function () {
        try { mpSet(id, "isDead", true); } catch (e) { log("[PROVA] " + nm + " ERRORE kill " + e); }
        setTimeout(function () {
          try {
            const inv = mp.get(id, "inventory");
            const items = ((inv && inv.entries) || []).filter(it => !it.worn).map(it => ({ baseId: it.baseId, count: it.count }));
            log("[PROVA] === " + nm + " (" + id.toString(16) + ") server: " + JSON.stringify(items.map(i => i.baseId.toString(16) + "x" + i.count)) + " INDOSSATI: " + JSON.stringify(((inv && inv.entries) || []).filter(it => it.worn).map(it => it.baseId.toString(16))));
            if (items.length) mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbLootData", target: id, items: items, probe: true, cname: nm, titolo: TITLES[nm] }));
          } catch (e) { log("[PROVA] " + nm + " ERRORE loot " + e); }
          setTimeout(function () { try { mpDestroy(id); } catch (e) {} setTimeout(step, 400); }, 2500);
        }, 2500);
      }, 9000);
    };
    step();
    return;
  }
  if (key === "inventario") {   // SOLO TEST: scrive nel log l'inventario del giocatore
    const pi = mp.get(playerId, "inventory");
    log("[INV] " + JSON.stringify((pi.entries || []).map(e => e.baseId.toString(16) + "x" + e.count)));
    return;
  }
  if (key === "pulisci") {   // rimuove subito tutte le creature evocate ancora nel mondo
    let n = 0;
    readEvoked().forEach(function (id) { try { mpDestroy(id); n++; } catch (e) {} });
    writeEvoked([]);
    log("[EVOKED] pulizia manuale: " + n);
    reply("Rimosse " + n + " creature evocate.");
    return;
  }
  if (key === "ammazza") {   // solo per i test: uccide le N creature evocate piu' vicine (poi vale il loot con E e i 30 s)
    const me = mp.get(playerId, "pos");
    const cand = readEvoked().map(function (id) {
      try { if (mp.get(id, "isDead")) return null; return { id: id, d: dist(mp.get(id, "pos"), me) }; } catch (e) { return null; }
    }).filter(Boolean).sort((a, b) => a.d - b.d).slice(0, Math.max(1, Math.min(MAX_QTY, Number(qty) || 1)));
    cand.forEach(function (c) { try { mpSet(c.id, "isDead", true); log("[KILL] " + c.id.toString(16) + " a " + Math.round(c.d)); } catch (e) { log("[KILL] errore " + e); } });
    reply("Uccise " + cand.length + " creature.");
    return;
  }
  if (key === "test") {
    const seen = new Set(); let okT = 0, bad = [];
    const ldT = mp.get(playerId, "locationalData");
    Object.keys(CREATURES).forEach(function (nm, idx) {
      if (seen.has(CREATURES[nm])) return; seen.add(CREATURES[nm]);
      try {
        const id = mpPlace(CREATURES[nm]);
        const ang = idx * 0.35, r = 600 + 15 * idx;
        mpSet(id, "locationalData", { cellOrWorldDesc: ldT.cellOrWorldDesc, pos: [ldT.pos[0] + Math.cos(ang) * r, ldT.pos[1] + Math.sin(ang) * r, ldT.pos[2] + 20], rot: [0, 0, 0] });
        mpSet(id, "private.rbEvoked", true);
        rememberEvoked(id); okT++;
        log("[TEST] " + nm + " ok id " + id.toString(16));
      } catch (e) { bad.push(nm); log("[TEST] " + nm + " ERRORE " + e); }
    });
    reply("Test: " + okT + " creature ok, " + bad.length + " errori.");
    return;
  }
  let base = CREATURES[key];
  const rndOrc = (key === "orco");   // evoca_orco_N: solo orchi normali, a caso tra spada+scudo e spadone (d'acciaio)
  if (base === undefined && !rndOrc) { reply("Creatura sconosciuta: " + key); log("[SPAWN] sconosciuta " + key); return; }
  qty = Math.max(1, Math.min(MAX_QTY, Number(qty) || 1));

  const ld = mp.get(playerId, "locationalData");
  const pos = ld.pos;
  const cell = ld.cellOrWorldDesc;
  let ok = 0;
  for (let i = 0; i < qty; i++) {
    try {
      const kOrc = rndOrc ? (Math.random() < 0.5 ? "orco" : "orco_guerriero") : key;
      const id = mpPlace(rndOrc ? ORC_BASE[kOrc] : base);
      // davanti al giocatore, a ventaglio (angolo 0 = nord, in senso orario come in Skyrim)
      const facing = (ld.rot && ld.rot[2]) || 0;
      const off = qty > 1 ? (-60 + (120 * i) / (qty - 1)) : 0;
      const ang = ((facing + off) * Math.PI) / 180;
      const r = 250 + 40 * qty;
      mpSet(id, "locationalData", { cellOrWorldDesc: cell, pos: [pos[0] + Math.sin(ang) * r, pos[1] + Math.cos(ang) * r, pos[2] + 20], rot: [0, 0, 0] });
      mpSet(id, "private.rbEvoked", true);
      try { mpSet(id, "private.rbFauna", CREATURES[key]); } catch (e) { }
      if (TITLES[key]) mpSet(id, "private.rbTitle", TITLES[key]);
      if (key === "gigante" || key === "mammut") { applyOrcHp(id, key); if (key === "gigante") mpSet(id, "private.rbGig", true); }   // [gm_v28] stessa vita dei giganti degli accampamenti
      if (ORC_BASE[kOrc] !== undefined) { ORCS[id] = { fort: 0, kind: kOrc, tipo: "staff", slot: null }; applyOrcHp(id, kOrc); (function (aid, k) { setTimeout(function () { equipOrc(aid, k); }, 900); })(id, kOrc); }
      (function (aid) { setTimeout(function () { sanitizeInventory(aid, "nascita"); }, 700); })(id);
      ok++;
      rememberEvoked(id);
      log("[SPAWN] " + key + " id " + id.toString(16));
    } catch (e) {
      log("[SPAWN] errore " + key + ": " + e);
    }
  }
  reply(ok + " x " + key + " evocati.");
}

const _prevCustom = global.__rbCustomPacket;
global.__rbCustomPacket = function (userId, rawContent) {
  try {
    const c = JSON.parse(rawContent);
    if (c.customPacketType === "rbTrade") { try { if (global.__rbTrade) global.__rbTrade(userId, c); } catch (e) { log("[SCAMBIO] errore " + e); } return; }
    if (c.customPacketType === "rbDungDrop") { try { if (global.__rbDungDrop) global.__rbDungDrop(userId, Number(c.count) || 1, (typeof c.ang === "number" && isFinite(c.ang)) ? c.ang : null, (typeof c.dx === "number" && typeof c.dy === "number" && isFinite(c.dx) && isFinite(c.dy)) ? [c.dx, c.dy, Number(c.dz) || 0] : null); } catch (e) { log("[DUNGEON] lascia chiave errore " + e); } return; }
    if (c.customPacketType === "rbDbg") { log("[DBG] console: " + c.text); try { const _mt = /Script command "(trasforma_[a-zA-Z0-9_]+|torna_umano)"/i.exec(String(c.text || "")); const _ma = /\[MOSTRO\] razza applicata: (.+)/.exec(String(c.text || "")); if (_ma && global.__rbMobAck) global.__rbMobAck(userId, _ma[1]); if (global.__rbDungConsole && /elmo_?rotto_|godmod_o(n|ff)|set_player_|reset_dungeon_|reset_all_/i.test(String(c.text || ""))) global.__rbDungConsole(userId, String(c.text || "")); if (global.__rbScambioConsole && /Script command "(scambio|avvia)/i.test(String(c.text || ""))) global.__rbScambioConsole(userId, String(c.text || "")); if (_mt && mp._rbTrasforma) { const _k = userId + ":" + _mt[1].toLowerCase(); global.__rbTrLast = global.__rbTrLast || {}; if (!(global.__rbTrLast[_k] && Date.now() - global.__rbTrLast[_k] < 2000)) { global.__rbTrLast[_k] = Date.now(); mp._rbTrasforma(mp.getUserActor(userId), _mt[1]); } } } catch (e) { log("[MOSTRO] errore console " + e); } return; }
    if (c.customPacketType === "rbSpawn") { if (/^dungeon_/i.test(String(c.name || "")) && global.__rbDungEvoca) { global.__rbDungEvoca(userId, c.name, c.qty); return; } spawnCreatures(userId, c.name, c.qty); return; }
    if (c.customPacketType === "rbMappaHi") { mappaHi(userId, c); return; }
    if (c.customPacketType === "rbMappaTestRes") { atOut("[MAPPA-TEST] utente " + userId + " " + JSON.stringify(c)); return; }
  } catch (e) { log("[SPAWN] errore pacchetto: " + e); }
  if (_prevCustom) _prevCustom(userId, rawContent);
};

if (!global.__rbCustomPacketRegistered) {
  global.__rbCustomPacketRegistered = true;
  mp.on("customPacket", function (userId, rawContent) {
    if (global.__rbCustomPacket) global.__rbCustomPacket(userId, rawContent);
  });
}


// ================== SCAVO DELLE VENE (E sulla vena con un piccone) ==================
// Lo script di Skyrim (MineOreScript) sul server non gira: lo rifacciamo noi. Il client manda "rbMine" quando premi E su un attivatore.
const VEIN_ORE = {"1113104":0,"1113103":0,"1113102":371931,"1109604":371931,"1109567":371931,"1108648":0,"1108378":0,"1108283":0,"1106177":371932,"1110247":371932,"1105106":371931,"1105105":371931,"1105104":371931,"1105103":371931,"1105102":371931,"1105101":371934,"1105100":371934,"1105099":371934,"1105098":371934,"1105097":466163,"1105096":466163,"1105095":466163,"1105094":466163,"1105093":371936,"1105092":371936,"1105091":371936,"1105090":371936,"1105089":371933,"1105088":371933,"1105087":371933,"1105086":371933,"1105085":371938,"1105084":371938,"1105083":371938,"1105082":371938,"1105081":371935,"1105080":371935,"1105079":371935,"1105078":371935,"1105077":371935,"1105076":371935,"1105075":371935,"1105074":371935,"1105073":371938,"1105072":371938,"1105071":371938,"1105070":371938,"1105069":371933,"1105068":371933,"1105067":371933,"1105066":371933,"1105065":371936,"1105064":371936,"1105063":371936,"1105062":371936,"1105061":466163,"1105060":466163,"1105059":466163,"1105058":466163,"1105057":371934,"1105056":371934,"1105055":371934,"1105054":371934,"1105053":371931,"1105052":371931,"1105051":371931,"1105050":371931,"1105049":371931,"1105048":371931,"1105047":371931,"1105046":371931,"1105045":371934,"1105044":371934,"1105043":371934,"1105042":371934,"1105041":466163,"1105040":466163,"1105039":466163,"1105038":466163,"1105037":371936,"1105036":371936,"1105035":371936,"1105034":371936,"1105033":371933,"1105032":371933,"1105031":371933,"1105030":371933,"1105029":371938,"1105028":371938,"1105027":371938,"1105026":371938,"1105025":371935,"1105024":371935,"1105023":371935,"1105022":371935,"1105021":371935,"1105020":371935,"1105019":371935,"1105018":371935,"1105017":371938,"1105016":371938,"1105015":371938,"1105014":371938,"1105013":371933,"1105012":371933,"1105011":371933,"1105010":371933,"1105009":371936,"1105008":371936,"1105007":371936,"1105006":371936,"1105005":466163,"1105004":466163,"1105003":466163,"1105002":466163,"1105001":371934,"1105000":371934,"1104999":371934,"1104998":371934,"1104997":371931,"1104996":371931,"1104995":371931,"1104994":371931,"1104993":371935,"1104992":371935,"1104991":371935,"1104990":371935,"1104989":371938,"1104988":371938,"1104987":371938,"1104986":371938,"1104985":371933,"1104984":371933,"1104983":371933,"1104982":371933,"1104981":371936,"1104980":371936,"1104979":371936,"1104978":371936,"1104977":466163,"1104976":466163,"1104975":466163,"1104974":466163,"1104973":371934,"1104972":371934,"1104971":371934,"1104970":371934,"1104969":371931,"1104968":371935,"1104967":371935,"1104966":371935,"1104965":371935,"1104964":371938,"1104963":371938,"1104962":371938,"1104961":371938,"1104960":371933,"1104959":371933,"1104958":371933,"1104957":371933,"1104956":371936,"1104955":371936,"1104954":371936,"1104953":371936,"1104952":466163,"1104951":466163,"1104950":466163,"1104949":466163,"1104948":371934,"1104947":371934,"1104946":371934,"1104945":371934,"1104944":371931,"1104943":371931,"1104942":371931,"1104941":371931,"1104940":371931,"1104939":371931,"1104938":371931,"1104777":371935,"1104776":371935,"1104775":371935,"1104774":371935,"1104773":371938,"1104772":371938,"1104771":371938,"1104770":371933,"1104769":371933,"1104768":371933,"1104767":371933,"1104766":371936,"1104765":371936,"1104764":371936,"1104763":466163,"1104762":466163,"1104761":466163,"1104760":371934,"1104759":371934,"1104758":371934,"1104757":371931,"1104756":371931,"1104755":371931,"1104753":371935,"1104752":371935,"1104751":371935,"1104750":371935,"1104749":371938,"1104748":371938,"1104747":371938,"1104746":371938,"1104745":371933,"1104744":371933,"1104743":371933,"1104742":371933,"1104741":371936,"1104740":371936,"1104739":371936,"1104738":371936,"1104737":466163,"1104736":466163,"1104735":466163,"1104734":371934,"1104733":371934,"1104732":371934,"1104731":371934,"1104730":371931,"1104729":371931,"1104728":371931,"1104727":371931,"1104725":371938,"1104724":371938,"1104723":371938,"1104722":371938,"1104721":371938,"1104720":371938,"1104719":371938,"1104718":371938,"1104717":371938,"1104716":371938,"1104715":371938,"1104714":371938,"1104713":371938,"1104712":371938,"1104711":371938,"1104710":371938,"1104709":371938,"1104708":371938,"1104707":371938,"1104706":371938,"1104705":371938,"1104704":371938,"1104703":371938,"1104702":371938,"1104701":371933,"1104700":371933,"1104699":371933,"1104698":371933,"1104697":371933,"1104696":371933,"1104695":371933,"1104694":371933,"1104693":371933,"1104692":371933,"1104691":371933,"1104690":371933,"1104689":371933,"1104688":371933,"1104687":371933,"1104686":371933,"1104685":371933,"1104684":371933,"1104683":371933,"1104682":371933,"1104681":371933,"1104680":371933,"1104679":371933,"1104678":371933,"1104677":371936,"1104676":371936,"1104675":371936,"1104674":371936,"1104673":371936,"1104672":371936,"1104671":371936,"1104670":371936,"1104669":371936,"1104668":371936,"1104667":371936,"1104666":371936,"1104665":371936,"1104664":371936,"1104663":371936,"1104662":371936,"1104661":371936,"1104660":371936,"1104659":371936,"1104658":371936,"1104657":371936,"1104656":371936,"1104655":371936,"1104654":371936,"1104653":371935,"1104652":371935,"1104651":371935,"1104650":371935,"1104649":371935,"1104648":371935,"1104647":371935,"1104646":371935,"1104645":371935,"1104644":371935,"1104643":371935,"1104642":371935,"1104641":371935,"1104640":371935,"1104639":371935,"1104638":371935,"1104637":371935,"1104636":371935,"1104635":371935,"1104634":371935,"1104633":371935,"1104632":371935,"1104631":371935,"1104630":371935,"1104629":371934,"1104628":371934,"1104627":371934,"1104626":371934,"1104625":371934,"1104624":371934,"1104623":371934,"1104622":371934,"1104621":371934,"1104620":371934,"1104619":371934,"1104618":371934,"1104617":371934,"1104616":371934,"1104615":371934,"1104614":371934,"1104613":371934,"1104612":371934,"1104611":371934,"1104610":371934,"1104609":371934,"1104608":371934,"1104607":371934,"1104606":371934,"1104605":371931,"1104604":371931,"1104603":371931,"1104602":371931,"1104601":371931,"1104600":371931,"1104599":371931,"1104598":371931,"1104597":371931,"1104596":371931,"1104595":371931,"1104594":371931,"1104593":371931,"1104592":371931,"1104591":371931,"1104590":371931,"1104589":371931,"1104588":371931,"1104587":371931,"1104586":371931,"1104585":371931,"1104584":371931,"1104583":371931,"1104582":371931,"1104581":466163,"1104580":466163,"1104579":466163,"1104578":466163,"1104577":466163,"1104576":466163,"1104575":466163,"1104574":466163,"1104573":466163,"1104572":466163,"1104571":466163,"1104569":466163,"1104552":466163,"1104549":466163,"1104548":466163,"1104547":466163,"1104545":466163,"1104544":466163,"1104543":466163,"1104542":466163,"1104541":466163,"1104539":466163,"1104535":466163,"1104533":466163,"1103816":466163,"1103786":371937,"1103785":371937,"1103768":466163,"1103727":466163,"1103689":466163,"1103632":466163,"1103615":466163,"1103070":371931,"1103067":371936,"1103061":371938,"1103056":371934,"1103044":466163,"1102128":466163,"1101976":371933,"1101974":371935,"1101973":371935,"1101972":371935,"1101971":371935,"1101970":371935,"1101969":371935,"1101968":371935,"1101967":371935,"1101966":371935,"1101965":371935,"1101964":371935,"1101963":371935,"1101962":371938,"1101961":371938,"1101960":371938,"1101959":371938,"1101958":371938,"1101957":371938,"1101956":371938,"1101955":371938,"1101954":371938,"1101953":371938,"1101952":371938,"1101951":371938,"1101950":371933,"1101949":371933,"1101948":371933,"1101947":371933,"1101946":371933,"1101945":371933,"1101944":371933,"1101943":371933,"1101942":371933,"1101941":371933,"1101940":371933,"1101939":371933,"1101938":371936,"1101937":371936,"1101936":371936,"1101935":371936,"1101934":371936,"1101933":371936,"1101932":371936,"1101931":371936,"1101930":371936,"1101929":371936,"1101928":371936,"1101927":371936,"1101926":466163,"1101925":466163,"1101924":466163,"1101923":466163,"1101922":466163,"1101921":466163,"1101920":466163,"1101919":466163,"1101918":466163,"1101917":466163,"1101916":466163,"1101915":466163,"1101914":371934,"1101913":371934,"1101912":371934,"1101911":371934,"1101910":371934,"1101909":371934,"1101908":371934,"1101907":371934,"1101906":371934,"1101905":371934,"1101904":371934,"1101903":371934,"1101902":371931,"1101901":371931,"1101900":371931,"1101899":371931,"1101898":371931,"1101897":371931,"1101895":371931,"1101894":371931,"1101893":371931,"1101892":371931,"1101891":371931,"1101888":371931,"1101887":371931,"1101886":371931,"1101883":371935,"1101882":371935,"1101881":371935,"1101880":371935,"1101879":371938,"1101878":371938,"1101877":371938,"1101876":371938,"1101874":371933,"1101873":371933,"1101872":371933,"1101871":371936,"1101870":371936,"1101869":371936,"1101868":371936,"1101863":466163,"1101862":466163,"1101861":466163,"1101860":466163,"1101859":371934,"1101858":371934,"1101857":371934,"1101856":371934,"1101855":371931,"1101854":371931,"1101853":371931,"1092808":371937,"666801":371935,"666757":371935,"666754":371935,"666753":371935,"666752":371938,"666751":371938,"666750":371938,"666749":371938,"666748":371933,"666747":371933,"666745":371933,"666744":371933,"666743":371937,"666739":371937,"666731":371937,"666728":371937,"666715":371936,"666706":371936,"666703":371936,"666702":371936,"666701":466163,"666700":466163,"666699":466163,"666694":466163,"666690":371934,"666678":371934,"666675":371934,"666622":371934,"666619":371931,"666616":371931,"666614":371931,"666605":371931,"666604":371932,"666598":371932,"666597":371932,"928706":371932};   // baseId vena -> baseId minerale
const PICKAXES = [0xe3c16, 0x6a707, 0x1019d4];
const ORE_NAMES = { 0x5acdb: "corindone", 0x5acdc: "ebano", 0x5acdd: "oricalco grezzo", 0x5acde: "oro grezzo", 0x5acdf: "argento grezzo", 0x5ace0: "pietra di luna", 0x5ace1: "malachite", 0x5ace2: "argento vivo", 0x71cf3: "ferro grezzo" };
const VEIN_YIELD = 2;                 // minerali per ogni scavo
const VEIN_COOLDOWN_MS = 10 * 60 * 1000;   // dopo lo scavo la vena resta esaurita 10 minuti
global.__rbVeins = global.__rbVeins || {};
function doMine(userId, c) {
  const reply = function (t) { try { mp.sendCustomPacket(userId, JSON.stringify({ customPacketType: "rbNotify", text: t })); } catch (e) { } };
  try {
    const pid = mp.getUserActor(userId);
    const ore = VEIN_ORE[Number(c.base)];
    if (!pid || !ore) { log("[SCAVO] ignorato: base " + Number(c.base).toString(16) + " non e' una vena"); return; }
    try {   // miniere spente: si scava solo nelle vene riaccese a mano in raccolta-consentita.json
      const R = global.__rbRaccolta, al = (R && R.off) ? raccoltaLeggiPermessi() : null;
      if (al && !(al.refs[Number(c.ref)] || al.bases[Number(c.base)])) { R.blocked++; log("[SCAVO] BLOCCATO vena " + Number(c.ref).toString(16) + " (base " + Number(c.base).toString(16) + "): miniere spente"); reply("Qui non c'è nulla da estrarre."); return; }
    } catch (e) { log("[SCAVO] errore controllo " + e); }
    const pp = mp.get(pid, "pos");
    if (Math.hypot(pp[0] - c.x, pp[1] - c.y) > 450) { log("[SCAVO] troppo lontano"); return; }
    const inv = mp.get(pid, "inventory") || { entries: [] };
    if (!inv.entries.some(function (e) { return PICKAXES.indexOf(e.baseId) >= 0 && e.count > 0; })) { reply("Ti serve un piccone per scavare."); return; }
    const key = String(c.ref), now = Date.now();
    if (global.__rbVeins[key] && global.__rbVeins[key] > now) { reply("La vena e' esaurita. Riprova piu' tardi."); return; }
    global.__rbVeins[key] = now + VEIN_COOLDOWN_MS;
    const pe = inv.entries.find(function (e) { return e.baseId === ore && !e.worn; });
    if (pe) pe.count += VEIN_YIELD; else inv.entries.push({ baseId: ore, count: VEIN_YIELD });
    mpSet(pid, "inventory", inv);
    reply("Hai estratto " + VEIN_YIELD + " x " + (ORE_NAMES[ore] || "minerale") + ".");
    log("[SCAVO] giocatore " + pid.toString(16) + " vena " + key + " (base " + Number(c.base).toString(16) + "): +" + VEIN_YIELD + " di " + ore.toString(16));
  } catch (e) { log("[SCAVO] errore " + e); }
}
const _prevCustomMine = global.__rbCustomPacket;
global.__rbCustomPacket = function (userId, rawContent) {
  try { const c = JSON.parse(rawContent); if (c.customPacketType === "rbMine") { doMine(userId, c); return; } if (c.customPacketType === "rbProbeRes") { atOut("risposta del gioco (" + c.tag + "): " + JSON.stringify(c.out)); return; } if (c.customPacketType === "rbHideStat") { log("[NASCONDI] client: nascosti " + c.n + ", gia visti " + c.dup + ", errori " + c.err + (c.lastErr ? " (" + c.lastErr + ")" : "") + ", cicli " + c.calls + ", spenti dalla passata sulla cella " + c.sweepN + ", vene " + c.vene + ", piante-albero " + c.piante + ", ancora visibili " + c.ancoraAttivi + " su " + c.tracciati + " | controllo cella: " + JSON.stringify(c.audit || {})); return; } } catch (e) { }
  if (_prevCustomMine) _prevCustomMine(userId, rawContent);
};

// ================== AUTOTEST DELLA CONQUISTA (solo prove) ==================
// Si lancia scrivendo nel file autotest-cmd.txt (cartella del server): "fort 1", "fort 2", "zona 1", "zona 2" oppure "tutto".
// Usa un giocatore FINTO vicino al forte (nessun giocatore vero serve). Risultato in autotest-result.txt.
const AT_FAKE = "fake1";
function atOut(m) { log("[TEST] " + m); try { _fs.appendFileSync("autotest-result.txt", new Date().toISOString().slice(11, 19) + " " + m + "\n"); } catch (e) { } }
function atCheck(T, name, ok, detail) { T.checks.push({ name: name, ok: !!ok }); atOut((ok ? "PASS  " : "FAIL  ") + name + (detail ? " - " + detail : "")); }
function setFake(f, d) { global.__rbFakePlayers = global.__rbFakePlayers || {}; global.__rbFakePlayers[AT_FAKE] = { t: Date.now(), world: 0x3c, pos: [f.cx + d, f.cy, f.cz] }; }
function clearFake() { if (global.__rbFakePlayers) delete global.__rbFakePlayers[AT_FAKE]; }
function isAlive(id) { try { return mp.get(id, "isDead") !== true; } catch (e) { return false; } }
function atSummary(T, titolo) {
  const bad = T.checks.filter(function (c) { return !c.ok; });
  atOut("RISULTATO " + titolo + ": " + (T.checks.length - bad.length) + " controlli riusciti, " + bad.length + " falliti" + (bad.length ? " -> " + bad.map(function (c) { return c.name; }).join("; ") : ""));
}
function lootProblems(rec, entries) {
  const ok = [ORE_ORICHALCUM, INGOT_ORICHALCUM, GOLD].concat(ORCISH_PIECES);
  const g = {}; const probs = [];
  entries.forEach(function (e) { if (e.worn) probs.push("indossato " + e.baseId.toString(16)); if (ok.indexOf(e.baseId) < 0) probs.push("oggetto non previsto " + e.baseId.toString(16)); g[e.baseId] = (g[e.baseId] || 0) + e.count; });
  const ore = g[ORE_ORICHALCUM] || 0, ing = g[INGOT_ORICHALCUM] || 0, gold = g[GOLD] || 0;
  if (rec.kind === "orco_capo") {
    if (ore !== 5) probs.push("oricalco " + ore + " (deve essere 5)");
    if (ing !== 2) probs.push("lingotti " + ing + " (devono essere 2)");
    if (gold < 300 || gold > 500) probs.push("monete " + gold + " (300-500)");
  } else {
    if (ore < 1 || ore > 3) probs.push("oricalco " + ore + " (1-3)");
    if (ing > 2) probs.push("lingotti " + ing + " (0-2)");
    if (gold && (gold < 10 || gold > 20)) probs.push("monete " + gold + " (0 o 10-20)");
    ORCISH_PIECES.forEach(function (pid) { if (g[pid]) probs.push("pezzo orchesco su orco non capo"); });
  }
  return probs;
}
function runFortTest(fid, done) {
  const f = FORTS.find(function (x) { return x.id === fid; }); if (!f) { if (done) done(); return; }
  const T = global.__rbAT = { running: true, checks: [], births: [], deaths: [], gaps: [], bornAt: {}, lootRes: [], banner: null, sawBadHp: [], sawBadEq: [], armor: {} };
  const st = global.__rbFortSt[f.id];
  atOut("=== TEST FORTE " + f.id + " (" + f.name + ") ===");
  restartFort(f);
  setFake(f, 9000);
  T.onBirth = function (id, kind, slot, ff) {
    if (ff && ff.id !== f.id) return;   // conta solo gli orchi di questo forte (l'altro forte puo' rinascere in parallelo)
    const t = Date.now();
    T.births.push({ id: id, kind: kind, t: t });
    T.bornAt[id] = t;
    if (slot._dt) { T.gaps.push(t - slot._dt); slot._dt = 0; }
  };
  T.onDeath = function (id, o) {
    const t = Date.now();
    const rec = { id: id, kind: o.kind, t: t, last: !!o.last, goneT: 0 };
    T.deaths.push(rec);
    if (o.slot) o.slot._dt = t;
    setTimeout(function () {
      try {
        const inv = mp.get(id, "inventory"); const ent = (inv && inv.entries) || [];
        const pr = lootProblems(rec, ent);
        T.lootRes.push({ kind: rec.kind, ok: pr.length === 0, items: ent.map(function (e) { return e.baseId.toString(16) + "x" + e.count; }), pr: pr });
        if (pr.length) atOut("  loot SBAGLIATO su " + rec.kind + " " + id.toString(16) + ": " + pr.join(", ") + " | " + JSON.stringify(ent.map(function (e) { return e.baseId.toString(16) + "x" + e.count; })));
      } catch (e) { T.lootRes.push({ kind: rec.kind, ok: false, pr: ["lettura fallita " + e] }); }
    }, 2800);
  };
  T.onConquest = function (ff, text) { T.banner = text; T.conqAt = Date.now(); };
  // controllo di un orco vivo da almeno 4,5 s: vita piena, moltiplicatore giusto, equipaggiamento giusto
  const ids = getWeaponIds();
  function inspect(id) {
    const o = ORCS[id]; if (!o) return;
    try {
      const hp = getHp(id), sc = global.__rbHpScale[id];
      if (typeof hp !== "number" || hp < 0.999) T.sawBadHp.push(o.kind + " " + id.toString(16) + " vita " + hp);
      else if (!sc || sc.want !== ORC_HP[o.kind]) T.sawBadHp.push(o.kind + " " + id.toString(16) + " moltiplicatore " + JSON.stringify(sc));
      const inv = mp.get(id, "inventory"); const ent = (inv && inv.entries) || [];
      const weap = ent.filter(function (e) { return ids.w.has(e.baseId); });
      const shl = ent.filter(function (e) { return ids.s.has(e.baseId); });
      const twoH = o.kind === "orco_guerriero" || o.kind === "orco_furioso" || o.kind === "orco_capo";
      const wantW = twoH ? STEEL_GREATSWORD : STEEL_SWORD;
      const okW = weap.length === 1 && weap[0].baseId === wantW && weap[0].worn;
      const okS = twoH ? shl.length === 0 : (shl.length === 1 && shl[0].baseId === STEEL_SHIELD && shl[0].worn);
      if (!okW || !okS) T.sawBadEq.push(o.kind + " " + id.toString(16) + " armi " + JSON.stringify(weap.map(function (e) { return e.baseId.toString(16) + (e.worn ? "*" : ""); })) + " scudi " + JSON.stringify(shl.map(function (e) { return e.baseId.toString(16); })));
      if (o.kind === "orco_capo" || o.kind === "orco_corazzato") { T.armor[o.kind] = ent.filter(function (e) { return e.worn && !ids.w.has(e.baseId) && !ids.s.has(e.baseId); }).map(function (e) { return e.baseId.toString(16); }); }
    } catch (e) { T.sawBadEq.push(o.kind + " " + id.toString(16) + " errore " + e); }
  }
  T.cpTimer = setInterval(function () {   // sorveglia i cadaveri: segna l'istante preciso in cui spariscono
    T.deaths.forEach(function (r) { if (r.goneT) return; let gone = false; try { gone = mp.get(r.id, "isDead") !== true; } catch (e) { gone = true; } if (gone) r.goneT = Date.now(); });
  }, 1000);
  const t0 = Date.now();
  const killTimer = setInterval(function () {
    try {
      setFake(f, 9000);
      fortOrcIds(f).forEach(function (id) {
        if (!isAlive(id)) return;
        if (Date.now() - (T.bornAt[id] || 0) < 4500) return;
        inspect(id);
        try { mpSet(id, "isDead", true); } catch (e) { atOut("  uccisione fallita " + e); }
      });
      if (st.conquered || Date.now() - t0 > 600000) { clearInterval(killTimer); after(); }
    } catch (e) { atOut("  errore ciclo " + e); }
  }, 1500);
  function after() {
    atOut("conquista raggiunta dopo " + Math.round((Date.now() - t0) / 1000) + " s, nati " + T.births.length + ", morti " + T.deaths.length);
    const nBirths = T.births.length;
    setTimeout(function () {
      const kinds = T.births.map(function (b) { return b.kind; });
      const first40 = kinds.slice(0, 40), allowed = ["orco", "orco_guerriero", "orco_furioso"];
      atCheck(T, "nati in tutto 50", nBirths === 50, "nati " + nBirths);
      atCheck(T, "primi 40 solo normali/furiosi", first40.length === 40 && first40.every(function (k) { return allowed.indexOf(k) >= 0; }), JSON.stringify(first40.reduce(function (a, k) { a[k] = (a[k] || 0) + 1; return a; }, {})));
      atCheck(T, "il 41esimo e' il capo", kinds[40] === "orco_capo", "41esimo = " + kinds[40]);
      atCheck(T, "dal 42esimo solo corazzati (9)", kinds.slice(41).length === 9 && kinds.slice(41).every(function (k) { return k === "orco_corazzato"; }), kinds.slice(41).join(","));
      atCheck(T, "nessun capo o corazzato prima del 41esimo", kinds.slice(0, 40).every(function (k) { return k !== "orco_capo" && k !== "orco_corazzato"; }));
      atCheck(T, "uccisioni = 50 e forte conquistato", st.kills === 50 && st.conquered, "uccisioni " + st.kills);
      atCheck(T, "nessun orco nato dopo la conquista", T.births.length === nBirths && aliveCount(f) === 0, "vivi " + aliveCount(f));
      atCheck(T, "scritta di conquista corretta", T.banner === "FORTE " + (f.id === 1 ? "NARZULBUR" : "LARGASHBUR") + " CONQUISTATO!", String(T.banner));
      const minGap = T.gaps.length ? Math.min.apply(null, T.gaps) : 0;
      atCheck(T, "rinascita non prima di 4 s", T.gaps.length > 0 && minGap >= 3900, "minimo " + minGap + " ms su " + T.gaps.length + " rinascite, massimo " + (T.gaps.length ? Math.max.apply(null, T.gaps) : 0) + " ms");
      atCheck(T, "tutti gli orchi nascono a barra piena con vita giusta", T.sawBadHp.length === 0, T.sawBadHp.slice(0, 3).join(" | "));
      atCheck(T, "armi d'acciaio giuste su tutti", T.sawBadEq.length === 0, T.sawBadEq.slice(0, 3).join(" | "));
      atOut("  armature indossate dal capo: " + JSON.stringify(T.armor.orco_capo) + "  corazzato: " + JSON.stringify(T.armor.orco_corazzato));
      const lootBad = T.lootRes.filter(function (x) { return !x.ok; });
      atCheck(T, "loot rispetta le regole su ogni cadavere (" + T.lootRes.length + " letti)", T.lootRes.length >= 45 && lootBad.length === 0, lootBad.length + " sbagliati");
      const stat = { ing: 0, gold: 0, n: 0 };
      T.lootRes.forEach(function (x) { if (x.kind === "orco_capo") return; stat.n++; if (x.items.some(function (i) { return i.indexOf(INGOT_ORICHALCUM.toString(16) + "x") === 0; })) stat.ing++; if (x.items.some(function (i) { return i.indexOf("fx") === 0; })) stat.gold++; });
      atOut("  loot normali: lingotti " + stat.ing + "/" + stat.n + " (atteso circa 15%), monete " + stat.gold + "/" + stat.n + " (atteso circa 45%)");
      // cadaveri: capo e corazzati 5 minuti, gli altri 30 s
      let waitUntil = Date.now() + 330000;
      const cp = setInterval(function () {
        const pending = T.deaths.filter(function (r) { return !r.goneT; });
        if (!pending.length || Date.now() > waitUntil) {
          clearInterval(cp); clearInterval(T.cpTimer);
          const norm = T.deaths.filter(function (r) { return !r.last && r.goneT; }), big = T.deaths.filter(function (r) { return r.last && r.goneT; });
          const dn = norm.map(function (r) { return r.goneT - r.t; }), db = big.map(function (r) { return r.goneT - r.t; });
          atCheck(T, "cadaveri normali spariscono dopo 30 s", dn.length > 0 && Math.min.apply(null, dn) >= 29000 && Math.max.apply(null, dn) <= 36000, dn.length ? "tra " + Math.min.apply(null, dn) + " e " + Math.max.apply(null, dn) + " ms su " + dn.length : "nessuno");
          atCheck(T, "capo e corazzati spariscono dopo 5 minuti", db.length === 10 && Math.min.apply(null, db) >= 299000 && Math.max.apply(null, db) <= 306000, db.length ? "tra " + Math.min.apply(null, db) + " e " + Math.max.apply(null, db) + " ms su " + db.length : "nessuno");
          atCheck(T, "nessun cadavere rimasto", pending.length === 0, pending.length + " rimasti");
          // riavvio del forte
          restartFort(f);
          atCheck(T, "riavvio forte: conteggio 0 e riacceso", st.kills === 0 && !st.conquered && aliveCount(f) === 0);
          setFake(f, 9000);
          setTimeout(function () {
            atCheck(T, "dopo il riavvio nascono di nuovo " + INSIDE_COUNT + " orchi", aliveCount(f) === INSIDE_COUNT, "vivi " + aliveCount(f));
            restartFort(f); clearFake(); T.onBirth = null; T.onDeath = null; T.onConquest = null;
            atSummary(T, "FORTE " + f.id);
            T.running = false; global.__rbATResults = (global.__rbATResults || []).concat([{ fort: f.id, checks: T.checks }]);
            if (done) done();
          }, 14000);
        }
      }, 3000);
    }, 12000);
  }
}
// prova degli stati del forte con giocatori FINTI: pattuglia -> attacco (zona rossa) -> attesa 15 s al confine -> zona gialla -> ritorno.
// Controlla anche che nessun orco venga mai distrutto/ricreato (stessi id), che i bersagli siano giusti e che il tick resti veloce con 50 giocatori.
function setFakeN(key, f, d, ang) { global.__rbFakePlayers = global.__rbFakePlayers || {}; const a = ang || 0; global.__rbFakePlayers[key] = { t: Date.now(), world: 0x3c, pos: [f.cx + Math.cos(a) * d, f.cy + Math.sin(a) * d, f.cz] }; }
function clearAllFakes() { global.__rbFakePlayers = {}; }
function runZoneTest(fid, done) {
  const f = FORTS.find(function (x) { return x.id === fid; }); if (!f) { if (done) done(); return; }
  const T = global.__rbAT = { running: true, checks: [] };
  atOut("=== TEST STATI DEL FORTE " + f.id + " (" + f.name + ") ===");
  restartFort(f); clearAllFakes(); setFakeN("fake1", f, 15000);
  const keep = setInterval(function () { Object.keys(global.__rbFakePlayers || {}).forEach(function (k) { global.__rbFakePlayers[k].t = Date.now(); }); }, 2000);
  const fsOf = function () { return global.__rbFS[f.id]; };
  const idsNow = function () { return fortOrcIds(f).slice().sort().join(","); };
  let ids0 = "";
  const step = function (ms, fn) { return new Promise(function (res) { setTimeout(function () { try { fn(); } catch (e) { atOut("  errore passo " + e); } res(); }, ms); }); };
  step(14000, function () {
    ids0 = idsNow();
    atCheck(T, "all'avvio ci sono " + INSIDE_COUNT + " orchi vivi", aliveCount(f) === INSIDE_COUNT, "vivi " + aliveCount(f));
    let outside = 0, same = {};
    global.__rbSlots[f.id].inside.forEach(function (sl) { try { const p = mp.get(sl.id, "pos"); if (Math.hypot(p[0] - f.cx, p[1] - f.cy) > RED_R) outside++; same[Math.round(sl.hx) + "," + Math.round(sl.hy)] = 1; } catch (e) { outside++; } });
    atCheck(T, "tutti gli orchi nascono dentro la zona rossa", outside === 0, outside + " fuori");
    atCheck(T, "i punti di nascita sono sparsi (tutti diversi)", Object.keys(same).length === INSIDE_COUNT, Object.keys(same).length + " punti diversi");
    atCheck(T, "senza nessuno vicino lo stato e' pattuglia", fsOf().mode === "patrol", fsOf().mode);
  }).then(function () {
    setFakeN("fake1", f, 3500);   // dentro la zona rossa
    return step(3500, function () {
      atCheck(T, "un giocatore in zona rossa: gli orchi attaccano", fsOf().mode === "attack", fsOf().mode);
      const tg = fortOrcIds(f).filter(function (id) { return fsOf().targets[id] === "fake1"; }).length;
      atCheck(T, "ogni orco ha come bersaglio quel giocatore", tg === aliveCount(f), tg + "/" + aliveCount(f));
    });
  }).then(function () {
    setFakeN("fake1", f, 7500);   // fuori dalla rossa, dentro la gialla
    return step(3500, function () {
      atCheck(T, "uscito dalla rossa: gli orchi aspettano al confine", fsOf().mode === "hold", fsOf().mode);
      atCheck(T, "durante l'attesa nessun bersaglio", Object.keys(fsOf().targets).length === 0);
    });
  }).then(function () {
    return step(9000, function () { atCheck(T, "dopo 9 s e' ancora attesa (15 s)", fsOf().mode === "hold", fsOf().mode); });
  }).then(function () {
    return step(6500, function () {
      atCheck(T, "dopo 15 s con il giocatore ancora in gialla: attaccano anche in gialla", fsOf().mode === "yellow", fsOf().mode);
      const tg = fortOrcIds(f).filter(function (id) { return fsOf().targets[id] === "fake1"; }).length;
      atCheck(T, "in gialla tutti hanno il bersaglio", tg === aliveCount(f), tg + "/" + aliveCount(f));
    });
  }).then(function () {
    setFakeN("fake1", f, 15000);   // fuori da tutto
    return step(3500, function () {
      atCheck(T, "tutti fuori dalla gialla: gli orchi tornano in pattuglia", fsOf().mode === "patrol", fsOf().mode);
      atCheck(T, "gli stessi orchi di prima (nessuno cancellato o ricreato)", idsNow() === ids0, "prima " + ids0.split(",").length + " dopo " + idsNow().split(",").length);
    });
  }).then(function () {
    setFakeN("fake1", f, 3500);
    return step(3500, function () { atCheck(T, "rientro in rossa: di nuovo attacco", fsOf().mode === "attack", fsOf().mode); });
  }).then(function () {
    setFakeN("fake1", f, 15000);   // esce subito da tutto: attesa, ma senza nessuno in gialla si torna subito in pattuglia
    return step(3500, function () { atCheck(T, "uscita rapida da rossa e gialla: pattuglia senza aspettare", fsOf().mode === "patrol", fsOf().mode); });
  }).then(function () {
    // tre giocatori: ognuno dalla sua parte, ogni orco sceglie il piu' vicino a lui
    clearAllFakes(); setFakeN("g1", f, 3000, 0); setFakeN("g2", f, 3000, 2.1); setFakeN("g3", f, 3000, 4.2);
    return step(3500, function () {
      const cnt = {}; fortOrcIds(f).forEach(function (id) { const t = fsOf().targets[id]; cnt[t] = (cnt[t] || 0) + 1; });
      atCheck(T, "con 3 giocatori in rossa tutti gli orchi hanno un bersaglio", Object.values(cnt).reduce(function (a, b) { return a + b; }, 0) === aliveCount(f), JSON.stringify(cnt));
      atCheck(T, "gli orchi si dividono tra i 3 giocatori", Object.keys(cnt).length === 3, JSON.stringify(cnt));
    });
  }).then(function () {
    // anti-balletto: i giocatori si muovono un poco -> nessun orco cambia bersaglio; se un giocatore sparisce, i suoi orchi passano agli altri
    const before = Object.assign({}, fsOf().targets);
    setFakeN("g1", f, 3200, 0.15); setFakeN("g2", f, 2800, 2.0); setFakeN("g3", f, 3100, 4.35);
    return step(4500, function () {
      const now = fsOf().targets; let changed = 0;
      Object.keys(before).forEach(function (id) { if (now[id] !== before[id]) changed++; });
      atCheck(T, "anti-balletto: piccoli movimenti non fanno cambiare bersaglio a nessun orco", changed === 0, changed + " orchi hanno cambiato bersaglio");
    });
  }).then(function () {
    delete global.__rbFakePlayers["g1"];
    return step(3500, function () {
      const t = fsOf().targets; const onG1 = Object.keys(t).filter(function (id) { return t[id] === "g1"; }).length;
      const n = Object.keys(t).length;
      atCheck(T, "se un giocatore sparisce i suoi orchi passano agli altri", onG1 === 0 && n === aliveCount(f), "su g1: " + onG1 + ", con bersaglio " + n + "/" + aliveCount(f));
    });
  }).then(function () {
    // 50 giocatori: il tick deve restare veloce e ogni orco deve avere un bersaglio
    clearAllFakes();
    for (let i = 0; i < 50; i++) setFakeN("p" + i, f, 1000 + (i % 5) * 900, i * 0.2);
    const t0 = Date.now(); fortTick(); const ms = Date.now() - t0;
    atCheck(T, "con 50 giocatori il calcolo dura meno di 100 ms", ms < 100, ms + " ms");
    const tg = fortOrcIds(f).filter(function (id) { return fsOf().targets[id] !== undefined; }).length;
    atCheck(T, "con 50 giocatori ogni orco ha un bersaglio", tg === aliveCount(f), tg + "/" + aliveCount(f));
    return step(500, function () { });
  }).then(function () {
    clearAllFakes(); setFakeN("fake1", f, 15000);
    return step(5000, function () {
      atCheck(T, "alla fine tutti gli orchi sono ancora gli stessi", idsNow() === ids0, "");
      let badHp = 0; fortOrcIds(f).forEach(function (id) { try { if (getHp(id) < 0.999) badHp++; } catch (e) { badHp++; } });
      atCheck(T, "tutti a barra piena", badHp === 0, badHp + " non pieni");
    });
  }).then(function () {
    clearInterval(keep); restartFort(f); clearAllFakes();
    atSummary(T, "STATI FORTE " + f.id);
    T.running = false; global.__rbATResults = (global.__rbATResults || []).concat([{ zona: f.id, checks: T.checks }]);
    if (done) done();
  });
}
function runAutotest(cmd) {
  if (global.__rbAT && global.__rbAT.running) { atOut("un test e' gia' in corso, ignoro '" + cmd + "'"); return; }
  const parts = String(cmd).trim().split(/\s+/); const what = parts[0], n = Number(parts[1]);
  atOut(">>> avvio autotest: " + cmd);
  if (what === "diag") {   // stato dei giocatori collegati: morto?, vita, inventario, equipaggiamento
    onlineUsers().forEach(function (u) {
      try {
        const a = mp.getUserActor(u);
        const inv = mp.get(a, "inventory"), eq = mp.get(a, "equipment");
        atOut("giocatore " + u + " attore " + (a || 0).toString(16) + " morto=" + mp.get(a, "isDead") + " vita=" + JSON.stringify(mp.get(a, "percentages")) + " pos=" + JSON.stringify(mp.get(a, "pos")));
        atOut("  inventario: " + JSON.stringify(((inv && inv.entries) || []).map(function (e) { return e.baseId.toString(16) + "x" + e.count + (e.worn ? "*" : ""); })));
        atOut("  equipaggiamento: " + JSON.stringify(eq).slice(0, 600));
      } catch (e) { atOut("diag errore " + e); }
    });
    return;
  }
  if (what === "mappa") {   // TEST MAPPA (gm_v25): mappa stato | mappa sblocca 1/0 | mappa porta <hex> | mappa guarda <hex> | mappa esci <hex>
    const users = onlineUsers(); if (!users.length) { atOut("MAPPA: nessun giocatore online"); return; }
    const op = parts[1];
    users.forEach(function (u) {
      if (op === "sblocca") {
        global.__rbMappaUnlock = global.__rbMappaUnlock || {}; const on = parts[2] === "1"; global.__rbMappaUnlock[u] = on;
        sendTo(u, { customPacketType: "rbMappaSblocca", on: on }); atOut("MAPPA: sblocca_tutto " + (on ? "ACCESO" : "SPENTO") + " per utente " + u);
      } else if (op === "stato" || op === "porta" || op === "guarda" || op === "esci" || op === "prova" || op === "sposta") {
        sendTo(u, { customPacketType: "rbMappaTest", op: op, id: parts[2] ? parseInt(parts[2], 16) : 0, x: Number(parts[3]) || 0, y: Number(parts[4]) || 0, z: Number(parts[5]) || 0 }); atOut("MAPPA: richiesta '" + op + "' inviata a utente " + u);
      } else atOut("MAPPA: comando sconosciuto " + op);
    });
    return;
  }
  if (what === "verifica") {   // [gm_v27] verifica marcatori: posizione/tipo di TUTTI i marcatori della mappa (da Skyrim.esm e DLC) -> verifica-marcatori.json ; verifica loot: nome/tipo veri degli oggetti del loot fauna -> verifica-loot.json
    if (parts[1] === "id") {   // verifica id 6bc00,6bc01 : tipo e nome interno dei record
      const out = {}; String(parts[2] || "").split(",").forEach(function (h) { try { const rr = mp.lookupEspmRecordById(parseInt(h, 16)); const r = rr && rr.record; out[h] = r ? (String(r.type) + " " + String(r.editorId || "")) : "NON TROVATO"; } catch (e) { out[h] = "errore"; } });
      atOut("VERIFICA id: " + JSON.stringify(out)); return;
    }
    if (parts[1] === "loot") {
      const out = {}; const ids = {};
      Object.keys(FAUNA).forEach(function (b) { FAUNA[b].loot.forEach(function (l) { ids[l[0]] = 1; }); ids[Number(b)] = 1; });
      [SCAGLIE, PESCE_BASE].forEach(function (x) { ids[x] = 1; });
      Object.keys(ids).forEach(function (k) { try { const rr = mp.lookupEspmRecordById(Number(k)); const r = rr && rr.record; out[Number(k).toString(16)] = r ? (String(r.type) + " " + String(r.editorId || "")) : "NON TROVATO"; } catch (e) { out[Number(k).toString(16)] = "errore " + e; } });
      try { _fs.writeFileSync("verifica-loot.json", JSON.stringify(out, null, 1)); } catch (e) { }
      atOut("VERIFICA loot: " + Object.keys(out).length + " oggetti (verifica-loot.json)"); return;
    }
    const starts = [0x0, 0x1000000, 0x2000000, 0x3000000, 0x4000000]; let si = 0, id = 0; const out = []; const t0 = Date.now();
    atOut("VERIFICA marcatori: inizio");
    const tick = function () {
      const lim = Math.min(id + 25000, 0x180000);
      for (; id < lim; id++) {
        try {
          const gid = starts[si] + id; const rr = mp.lookupEspmRecordById(gid); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
          const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); if (!nf) continue;
          const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0); if (base !== 0x10) continue;
          const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!df) continue;
          const dv = new DataView(new ArrayBuffer(12)); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
          const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
          const tn = rec.fields.find(function (f) { return f.type === "TNAM"; });
          out.push({ id: gid, ed: String(rec.editorId || ""), t: tn && tn.data ? tn.data[0] : -1, x: Math.round(fx), y: Math.round(fy), z: Math.round(fz) });
        } catch (e) { }
      }
      if (id >= 0x180000) { si++; id = 0; }
      if (si >= starts.length) {
        try { _fs.writeFileSync("verifica-marcatori.json", JSON.stringify(out)); } catch (e) { atOut("VERIFICA: scrittura fallita " + e); }
        atOut("VERIFICA marcatori finito in " + Math.round((Date.now() - t0) / 1000) + " s: " + out.length + " marcatori (verifica-marcatori.json)"); return;
      }
      setTimeout(tick, 30);
    };
    tick(); return;
  }
  if (what === "giganti") { try { global.__rbGigCmd(parts); } catch (e) { atOut("giganti errore " + e); } return; }
  if (what === "dungeon") { try { global.__rbDungCmd(parts); } catch (e) { atOut("dungeon errore " + e); } return; }   // [gm_v30] dungeon stato | esm | finti <n> [morti] | ripulisci
  if (what === "fauna") { try { global.__rbFaunaCmd(parts); } catch (e) { atOut("fauna errore " + e); } return; }
  if (what === "macellaio") { try { global.__rbPesciCmd(parts); } catch (e) { atOut("macellaio errore " + e); } return; }
  if (what === "raccolta") {   // raccolta <riferimento in esadecimale>: dice cosa e' e se verrebbe bloccato; raccolta scan: elenca le basi di piante/ingredienti/miniere
    if (parts[1] === "critter") {   // raccolta critter: elenca (a pezzi) gli "animaletti d'ambiente" del gioco (pesci, farfalle, libellule, uccelli...) con quanti ne vengono messi nel mondo -> raccolta-critter.txt
      const rx = /critter|butterfly|dragonfly|moth|firefly|fireflies|bird|seagull|hawk|crow|raven|bat0|bats\b|fish|salmon|bee\b|bees\b|fly\b|flies|insect|mite|swarm|frog|toad|ambientanimal|ambanim/i;
      const starts = [0x0, 0x1000000, 0x2000000, 0x3000000, 0x4000000]; let si = 0, id = 0; const bases = {}; const cnt = {}; const t0 = Date.now(); atOut("critter: inizio");
      const tick = function () {
        const lim = Math.min(id + 25000, 0x180000);
        for (; id < lim; id++) {
          try {
            const gid = starts[si] + id; const rr = mp.lookupEspmRecordById(gid); const rec = rr && rr.record; if (!rec) continue;
            if (rec.type === "ACTI") { const ed = String(rec.editorId || ""); if (rx.test(ed)) bases[gid] = ed; }
            else if (rec.type === "REFR" && rec.fields) {
              const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); if (!nf) continue;
              const b = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0); cnt[b] = (cnt[b] || 0) + 1;
            }
          } catch (e) { }
        }
        if (id >= 0x180000) { si++; id = 0; }
        if (si >= starts.length) {
          const out = Object.keys(bases).map(function (k) { return Number(k).toString(16) + " " + bases[k] + " x" + (cnt[k] || 0); });
          try { _fs.writeFileSync("raccolta-critter.txt", out.join("\n") + "\n"); } catch (e) { atOut("critter: scrittura fallita " + e); }
          atOut("critter finito in " + Math.round((Date.now() - t0) / 1000) + " s: " + out.length + " basi (elenco in raccolta-critter.txt)"); return;
        }
        setTimeout(tick, 30);
      };
      tick(); return;
    }
    if (parts[1] === "terra") {   // raccolta terra: elenca animali piazzati dal gioco e alberi (per avere punti di terra con la quota giusta) nella zona Windhelm-Riften -> raccolta-terra.txt
      const rxA = /deer|elk|wolf|fox|rabbit|hare|goat|bear|sabre|spider|frostbite|mudcrab|skeever|horker|mammoth|troll|snowfox|boar/i;
      const rxT = /^tree/i;
      const starts = [0x0, 0x1000000, 0x2000000, 0x3000000, 0x4000000]; let si = 0, id = 0; const out = []; const t0 = Date.now(); const cache = {}; atOut("terra: inizio");
      const info = function (b) { if (cache[b] !== undefined) return cache[b]; let r = null; try { const rr = mp.lookupEspmRecordById(b); const rec = rr && rr.record; if (rec) { const ed = String(rec.editorId || ""); const ty = String(rec.type); if ((ty === "NPC_" || ty === "LVLN") && rxA.test(ed)) r = "A:" + ty + ":" + ed; else if (ty === "TREE" && rxT.test(ed)) r = "T:" + ed; } } catch (e) { } cache[b] = r; return r; };
      const tick = function () {
        const lim = Math.min(id + 25000, 0x180000);
        for (; id < lim; id++) {
          try {
            const gid = starts[si] + id; const rr = mp.lookupEspmRecordById(gid); const rec = rr && rr.record; if (!rec || (rec.type !== "REFR" && rec.type !== "ACHR") || !rec.fields) continue;
            const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!nf || !df) continue;
            const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0); const inf = info(base); if (!inf) continue;
            const dv = new DataView(new ArrayBuffer(12)); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
            const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
            if (fx < 60000 || fx > 200000 || fy < -115000 || fy > 125000) continue;
            out.push(inf + " " + gid.toString(16) + " " + Math.round(fx) + " " + Math.round(fy) + " " + Math.round(fz));
          } catch (e) { }
        }
        if (id >= 0x180000) { si++; id = 0; }
        if (si >= starts.length) {
          try { _fs.writeFileSync("raccolta-terra.txt", out.join("\n") + "\n"); } catch (e) { atOut("terra: scrittura fallita " + e); }
          atOut("terra finito in " + Math.round((Date.now() - t0) / 1000) + " s: " + out.length + " righe"); return;
        }
        setTimeout(tick, 30);
      };
      tick(); return;
    }
    if (parts[1] === "punti") {   // raccolta punti: elenca dove il gioco originale mette punti pesca, nidi, vongole e pesci macellaio (solo mondo aperto) in raccolta-punti-pesca.txt
      const want = { 0x106d28: "pesca1", 0x106d29: "pesca2", 0x106d2a: "pesca3", 0x106d2b: "pesca4", 0x106d2c: "pesca5", 0x26d75: "FishSpawner", 0x10638e: "SpawnStagnoPesci", 0x7e8c6: "nido-uova", 0x85f80: "vongola", 0x85f82: "vongola-sottile", 0x85f83: "vongola-grande", 0x23ab8: "pesce-macellaio", 0xad0cc: "salmone-ambiente2", 0xd337f: "salmone-ambiente1", 0x176b2: "salmone-morto2", 0x176cd: "salmone-morto1" };
      let id = 0; const out = []; const t0 = Date.now(); atOut("punti pesca: inizio");
      const tick = function () {
        const lim = Math.min(id + 30000, 0x180000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
            const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!nf || !df) continue;
            const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0); if (!want[base]) continue;
            const buf = new ArrayBuffer(12); const dv = new DataView(buf); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
            const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
            out.push(want[base] + " " + id.toString(16) + " " + Math.round(fx) + " " + Math.round(fy) + " " + Math.round(fz));
          } catch (e) { }
        }
        if (id < 0x180000) { setTimeout(tick, 30); return; }
        try { _fs.writeFileSync("raccolta-punti-pesca.txt", out.join("\n") + "\n"); } catch (e) { atOut("punti pesca: scrittura fallita " + e); }
        atOut("punti pesca finito in " + Math.round((Date.now() - t0) / 1000) + " s: " + out.length + " righe");
      };
      tick(); return;
    }
    if (parts[1] === "pesci") {   // raccolta pesci: cerca nei file del gioco tutto cio' che e' legato ai pesci (creature, ingredienti, piante/nidi) e scrive raccolta-pesci.txt con gli effetti alchemici
      const rx = /fish|salmon|roe|pearl|scale|longfin|spadetail|histcarp|angler|eel\b|oyster|clam|crab|chitin|char\b|carp|trout|bass|lamprey|glass/i;
      const rd32 = function (d, o) { return ((d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0); };
      const starts = [0x0, 0x1000000, 0x2000000, 0x3000000, 0x4000000]; let si = 0, id = 0; const out = []; const t0 = Date.now();
      const mg = function (m) { try { const r = mp.lookupEspmRecordById(m); return r && r.record ? String(r.record.editorId || m.toString(16)) : m.toString(16); } catch (e) { return m.toString(16); } };
      atOut("pesci: inizio");
      const tick = function () {
        const lim = Math.min(id + 20000, 0x180000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(starts[si] + id); const rec = rr && rr.record; if (!rec) continue;
            const ty = String(rec.type); if (ty !== "INGR" && ty !== "NPC_" && ty !== "FLOR" && ty !== "ACTI" && ty !== "ALCH" && ty !== "MISC" && ty !== "CONT") continue;
            const ed = String(rec.editorId || ""); if (!rx.test(ed)) continue;
            let line = ty + " " + (starts[si] + id).toString(16) + " " + ed;
            if (ty === "INGR") {
              const ef = (rec.fields || []).filter(function (f) { return f.type === "EFID"; }).map(function (f) { return mg(rd32(f.data, 0)); });
              const fit = (rec.fields || []).filter(function (f) { return f.type === "EFIT"; }).map(function (f) { try { const b = new DataView(new ArrayBuffer(12)); for (let i = 0; i < 12; i++) b.setUint8(i, f.data[i]); return Math.round(b.getFloat32(0, true) * 100) / 100 + "/" + b.getUint32(8, true) + "s"; } catch (e) { return "?"; } });
              const dt = (rec.fields || []).find(function (f) { return f.type === "DATA"; });
              let w = ""; try { if (dt && dt.data && dt.data.length >= 8) { const b = new DataView(new ArrayBuffer(8)); for (let i = 0; i < 8; i++) b.setUint8(i, dt.data[i]); w = " valore=" + b.getUint32(0, true) + " peso=" + Math.round(b.getFloat32(4, true) * 100) / 100; } } catch (e) { }
              line += w + " | effetti: " + ef.map(function (n, i) { return n + "(" + (fit[i] || "") + ")"; }).join(" ; ");
            }
            out.push(line);
          } catch (e) { }
        }
        if (id >= 0x180000) { si++; id = 0; }
        if (si >= starts.length) {
          try { _fs.writeFileSync("raccolta-pesci.txt", out.join("\n") + "\n"); } catch (e) { atOut("pesci: scrittura fallita " + e); }
          atOut("pesci finito in " + Math.round((Date.now() - t0) / 1000) + " s: " + out.length + " righe in raccolta-pesci.txt"); return;
        }
        setTimeout(tick, 30);
      };
      tick(); return;
    }
    if (parts[1] === "scan2") {   // elenca (a pezzi) le basi di OGGETTI messi nel mondo dai file del gioco: libri, contenitori, armi, armature, pozioni, ecc.
      const TY = { BOOK: 1, CONT: 1, MISC: 1, WEAP: 1, ARMO: 1, AMMO: 1, ALCH: 1, SCRL: 1, SLGM: 1, KEYM: 1, INGR: 1, FLOR: 1 };
      const starts = [0x00000000, 0x01000000, 0x02000000, 0x03000000, 0x04000000, 0x05000000, 0x06000000, 0x07000000, 0x08000000, 0x09000000]; let si = 0, id = 0;
      const seen = {}, cnt = {}; const t0 = Date.now(); const baseTy = {};
      atOut("scan2: inizio");
      const tick = function () {
        const lim = Math.min(id + 20000, 0x180000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(starts[si] + id); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
            const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); if (!nf || !nf.data) continue;
            const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0);
            if (seen[base] !== undefined) { if (seen[base]) seen[base]++; continue; }
            const br = mp.lookupEspmRecordById(base); const b = br && br.record; const ty = b ? String(b.type || "") : "";
            if (TY[ty]) { seen[base] = 1; baseTy[base] = ty + " " + String(b.editorId || ""); cnt[ty] = (cnt[ty] || 0) + 1; } else seen[base] = 0;
          } catch (e) { }
        }
        if (id >= 0x180000) { si++; id = 0; }
        if (si >= starts.length) {
          const out = Object.keys(baseTy).map(function (k) { return Number(k).toString(16) + " " + baseTy[k] + " x" + seen[k]; });
          try { _fs.writeFileSync("raccolta-oggetti.txt", out.join("\n") + "\n"); } catch (e) { atOut("scan2: scrittura fallita " + e); }
          atOut("scan2 finito in " + Math.round((Date.now() - t0) / 1000) + " s: " + JSON.stringify(cnt) + " (elenco in raccolta-oggetti.txt)");
          return;
        }
        setTimeout(tick, 30);
      };
      tick(); return;
    }
    if (parts[1] === "scan") { raccoltaScan(); return; }
    if (parts[1] === "tp") {   // prova: ti porta davanti alla pianta raccoglibile piu' vicina (dalle schede del gioco), guardandola
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const u = us[0], a = mp.getUserActor(u), pp = PLAYERS[u].pos; let best = null, bd = 1e18;
      const skip = String(parts[2] || "");
      for (let id = 0x50000; id < 0x60000; id++) {
        try {
          const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
          const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!nf || !df) continue;
          const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0);
          const br = mp.lookupEspmRecordById(base); const b = br && br.record; if (!b || b.type !== "TREE" || !/Flora/i.test(String(b.editorId || ""))) continue;
          const buf = new ArrayBuffer(12); const dv = new DataView(buf); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
          const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
          if (skip && skip.split(",").indexOf(id.toString(16)) >= 0) continue;
          const d = Math.hypot(fx - pp[0], fy - pp[1]); if (d < bd) { bd = d; best = { id: id, base: base, ed: b.editorId, x: fx, y: fy, z: fz }; }
        } catch (e) { }
      }
      if (!best) { atOut("nessuna pianta trovata vicino"); return; }
      const sx = best.x, sy = best.y + 130, yaw = 180;   // ti metto a nord della pianta: guardando a sud (-Y) l'hai davanti
      atOut("pianta piu' vicina: riferimento " + best.id.toString(16) + " " + best.ed + " a " + Math.round(bd) + " unita'; ti porto davanti a lei (guarda a " + Math.round(yaw) + " gradi)");
      mpSet(a, "locationalData", { cellOrWorldDesc: WORLD, pos: [sx, sy, best.z + 20], rot: [0, 0, yaw] });
      return;
    }
    if (parts[1] === "srv") {   // raccolta srv <rif esadecimale>: prova a spegnere un oggetto direttamente dal server (isDisabled) e dice cosa risulta
      const ref = parseInt(parts[2], 16); let r = "rif " + ref.toString(16) + ":";
      try { r += " baseId=" + mp.get(ref, "baseId"); } catch (e) { r += " baseId errore " + e; }
      try { r += " isDisabled(prima)=" + mp.get(ref, "isDisabled"); } catch (e) { r += " isDisabled(prima) errore " + e; }
      try { mp.set(ref, "isDisabled", true); r += " set ok"; } catch (e) { r += " set errore " + e; }
      try { r += " isDisabled(dopo)=" + mp.get(ref, "isDisabled"); } catch (e) { r += " dopo errore " + e; }
      atOut(r); return;
    }
    if (parts[1] === "bottino") {   // raccolta bottino: per ogni creatura della tabella legge dal gioco originale il DeathItem e scrive raccolta-bottino.txt
      const rd32 = function (d, o) { return ((d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0); };
      const nm = function (id) { try { const r = mp.lookupEspmRecordById(id); const rc = r && r.record; return rc ? (String(rc.type) + ":" + String(rc.editorId || "") + "(" + id.toString(16) + ")") : id.toString(16); } catch (e) { return id.toString(16); } };
      const expand = function (id, depth, ind, out) {
        let rr = null; try { rr = mp.lookupEspmRecordById(id); } catch (e) { }
        const rc = rr && rr.record; if (!rc) { out.push(ind + "? " + id.toString(16)); return; }
        if (rc.type === "LVLI" && depth < 5) {
          const ld = (rc.fields || []).find(function (f) { return f.type === "LVLD"; });
          out.push(ind + "LISTA " + String(rc.editorId || "") + " (" + id.toString(16) + ") probabilita-di-niente=" + (ld && ld.data ? ld.data[0] : "?") + "%");
          (rc.fields || []).filter(function (f) { return f.type === "LVLO"; }).forEach(function (f) {
            const lvl = f.data[0] | (f.data[1] << 8), ref = rd32(f.data, 4), cnt = f.data[8] | (f.data[9] << 8);
            out.push(ind + "  livello>=" + lvl + " x" + cnt + " -> " + nm(ref)); if (depth < 4) { try { const t = mp.lookupEspmRecordById(ref); if (t && t.record && t.record.type === "LVLI") expand(ref, depth + 1, ind + "      ", out); } catch (e) { } }
          });
        } else out.push(ind + nm(id));
      };
      const out = []; const seen = {};
      Object.keys(CREATURES).forEach(function (k) {
        const b = CREATURES[k]; if (seen[b]) { out.push("== " + k + " = come " + seen[b]); return; } seen[b] = k;
        out.push("== " + k + " (" + b.toString(16) + ")");
        try {
          const rr = mp.lookupEspmRecordById(b); const rc = rr && rr.record; if (!rc) { out.push("  nessuna scheda"); return; }
          out.push("  nome: " + String(rc.editorId || ""));
          const inam = (rc.fields || []).find(function (f) { return f.type === "INAM"; });
          if (!inam) { out.push("  nessun DeathItem (INAM)"); } else expand(rd32(inam.data, 0), 0, "  ", out);
        } catch (e) { out.push("  errore " + e); }
      });
      try { _fs.writeFileSync("raccolta-bottino.txt", out.join("\n") + "\n"); atOut("bottino scritto: " + out.length + " righe in raccolta-bottino.txt"); } catch (e) { atOut("bottino errore scrittura " + e); }
      return;
    }
    if (parts[1] === "cella") {   // raccolta cella <testo>: cerca nelle schede del gioco le CELL con quel testo nel nome e dice id e struttura della scheda
      const want = String(parts[2] || "").toLowerCase(); let id = 0; const found = []; let keysTxt = "";
      const tick = function () {
        const lim = Math.min(id + 40000, 0x200000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (!rec || rec.type !== "CELL") continue;
            const ed = String(rec.editorId || ""); if (ed.toLowerCase().indexOf(want) < 0) continue;
            if (!keysTxt) keysTxt = " chiavi rr=" + Object.keys(rr).join(",") + " rec=" + Object.keys(rec).join(",") + " campi=" + (rec.fields || []).map(function (f) { return f.type; }).join(",");
            found.push(id.toString(16) + ":" + ed);
          } catch (e) { }
        }
        if (id < 0x200000) { setTimeout(tick, 30); return; }
        atOut("celle '" + want + "': " + (found.slice(0, 15).join(" ") || "nessuna") + keysTxt);
      };
      tick(); return;
    }
    if (parts[1] === "tpcella") {   // raccolta tpcella <cella esadecimale> <x> <y> <z>: ti porta dentro quella cella interna
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const a = mp.getUserActor(us[0]); const cid = parseInt(parts[2], 16);
      mpSet(a, "locationalData", { cellOrWorldDesc: cid.toString(16) + ":Skyrim.esm", pos: [Number(parts[3] || 0), Number(parts[4] || 0), Number(parts[5] || 0)], rot: [0, 0, 0] });
      atOut("portato nella cella " + cid.toString(16)); return;
    }
    if (parts[1] === "custom") {   // raccolta custom: crea DAL SERVER 4 oggetti con basi vanilla (barile, boccale, libro, pianta) intorno al giocatore e chiede al gioco se li vede accesi
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const u = us[0], a = mp.getUserActor(u), ld = mp.get(a, "locationalData"); const bases = [0x845, 0x319e3, 0x15475, 0x134aa], names = ["barile", "boccale", "libro", "cardo"]; const ids = [], rep = [];
      for (let i = 0; i < bases.length; i++) {
        try {
          const id = mpPlace(bases[i]); const ang = (i * 90 + 45) * Math.PI / 180;
          try { mp.set(id, "worldOrCellDesc", ld.cellOrWorldDesc); } catch (e1) { rep.push("wocd:" + e1); }
          try { mp.set(id, "pos", [ld.pos[0] + Math.cos(ang) * 220, ld.pos[1] + Math.sin(ang) * 220, ld.pos[2] + 10]); } catch (e2) { rep.push("pos:" + e2); }
          try { mp.set(id, "angle", [0, 0, 0]); } catch (e3) { }
          ids.push(id); rep.push(names[i] + "=" + id.toString(16));
        } catch (e) { rep.push(names[i] + " ERRORE " + e); }
      }
      atOut("oggetti custom creati: " + rep.join(" ") + "; tra 8 s chiedo al gioco");
      setTimeout(function () { try { mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbProbe", tag: "custom", ids: ids })); } catch (e) { atOut("probe errore " + e); } }, 8000);
      return;
    }
    if (parts[1] === "hide") {   // raccolta hide off|on: spegne/riaccende il nascondimento nel gioco del primo giocatore (per confrontare prima/dopo)
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const on = parts[2] !== "off";
      try { mp.sendCustomPacket(us[0], JSON.stringify({ customPacketType: "rbHide", on: on })); atOut("nascondimento " + (on ? "ACCESO" : "SPENTO") + " (richiesta inviata al gioco)"); } catch (e) { atOut("errore " + e); }
      return;
    }
    if (parts[1] === "srvtest") {   // prova: spegne dal server un contenitore LONTANO, ti porta li' e chiede al gioco se lo vede spento
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const u = us[0], a = mp.getUserActor(u), pp = PLAYERS[u].pos; let best = null, bd = 1e18, id = 0x0; const t0 = Date.now(); const minD = Number(parts[2] || 15000);
      atOut("cerco un contenitore lontano...");
      const tick = function () {
        const lim = Math.min(id + 30000, 0x180000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
            const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!nf || !df) continue;
            const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0);
            const br = mp.lookupEspmRecordById(base); const b = br && br.record; if (!b || b.type !== "CONT") continue;
            const buf = new ArrayBuffer(12); const dv = new DataView(buf); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
            const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
            if (Math.abs(fx) > 400000 || Math.hypot(fx, fy) < 30000) continue;
            const d = Math.hypot(fx - pp[0], fy - pp[1]); if (d < minD) continue; if (d < bd) { bd = d; best = { id: id, base: base, ed: b.editorId, x: fx, y: fy, z: fz }; }
          } catch (e) { }
        }
        if (id < 0x180000) { setTimeout(tick, 30); return; }
        if (!best) { atOut("nessun contenitore trovato"); return; }
        let r = "contenitore " + best.id.toString(16) + " " + best.ed + " a " + Math.round(bd) + " unita'";
        try { mp.set(best.id, "isDisabled", true); r += ", spento dal server"; } catch (e) { r += ", set errore " + e; }
        atOut(r + "; ti porto li' e tra 20 s chiedo al gioco");
        mpSet(a, "locationalData", { cellOrWorldDesc: WORLD, pos: [best.x + 120, best.y, best.z + 40], rot: [0, 0, 90] });
        setTimeout(function () { try { mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbProbe", tag: "srvtest", ids: [best.id] })); } catch (e) { atOut("probe errore " + e); } }, 20000);
      };
      tick(); return;
    }
    if (parts[1] === "tpbase") {   // raccolta tpbase <base esadecimale>: ti porta accanto all'oggetto piu' vicino con quella base (solo mondo aperto, cerca a pezzi)
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const want = parseInt(parts[2], 16), u = us[0], a = mp.getUserActor(u), pp = PLAYERS[u].pos; let best = null, bd = 1e18, id = 0x0; const t0 = Date.now();
      atOut("cerco la base " + want.toString(16) + "...");
      const tick = function () {
        const lim = Math.min(id + 30000, 0x180000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
            const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!nf || !df) continue;
            const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0); if (base !== want) continue;
            const buf = new ArrayBuffer(12); const dv = new DataView(buf); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
            const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
            if (Math.abs(fx) > 400000 || Math.hypot(fx, fy) < 30000) continue;
            const d = Math.hypot(fx - pp[0], fy - pp[1]); if (d < bd) { bd = d; best = { id: id, x: fx, y: fy, z: fz }; }
          } catch (e) { }
        }
        if (id < 0x180000) { setTimeout(tick, 30); return; }
        if (!best) { atOut("base " + want.toString(16) + ": nessun oggetto in mondo aperto"); return; }
        atOut("base " + want.toString(16) + ": oggetto " + best.id.toString(16) + " a " + Math.round(bd) + " unita'; ti porto accanto (ricerca " + Math.round((Date.now() - t0) / 1000) + " s)");
        mpSet(a, "locationalData", { cellOrWorldDesc: WORLD, pos: [best.x + 150, best.y, best.z + 40], rot: [0, 0, 90] });
      };
      tick(); return;
    }
    if (parts[1] === "tpvena") {   // prova: cerca (a pezzi) la vena di minerale piu' vicina nelle schede del gioco e ti porta li accanto
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const u = us[0], a = mp.getUserActor(u), pp = PLAYERS[u].pos; let best = null, bd = 1e18, id = 0x0; const t0 = Date.now();
      atOut("cerco una vena di minerale...");
      const tick = function () {
        const lim = Math.min(id + 30000, 0x100000);
        for (; id < lim; id++) {
          try {
            const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (!rec || rec.type !== "REFR" || !rec.fields) continue;
            const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!nf || !df) continue;
            const base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0);
            if (!VEIN_ORE[base]) continue;
            const buf = new ArrayBuffer(12); const dv = new DataView(buf); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
            const fx = dv.getFloat32(0, true), fy = dv.getFloat32(4, true), fz = dv.getFloat32(8, true);
            if (Math.abs(fx) > 400000 || Math.hypot(fx, fy) < 30000) continue;   // niente celle interne (coordinate piccole)
            const d = Math.hypot(fx - pp[0], fy - pp[1]); if (d < bd) { bd = d; best = { id: id, base: base, x: fx, y: fy, z: fz }; }
          } catch (e) { }
        }
        if (id < 0x100000) { setTimeout(tick, 30); return; }
        if (!best) { atOut("nessuna vena trovata"); return; }
        atOut("vena piu' vicina: riferimento " + best.id.toString(16) + " base " + best.base.toString(16) + " a " + Math.round(bd) + " unita' (ricerca " + Math.round((Date.now() - t0) / 1000) + " s); ti porto accanto");
        mpSet(a, "locationalData", { cellOrWorldDesc: WORLD, pos: [best.x + 200, best.y, best.z + 40], rot: [0, 0, 90] });
      };
      tick(); return;
    }
    if (parts[1] === "scavo") {   // prova: finge che il primo giocatore scavi una vena (base data in esadecimale, rif finto 0xdead01) e dice se e' arrivato minerale
      const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
      const u = us[0], a = mp.getUserActor(u), pp = PLAYERS[u].pos, bs = parseInt(parts[2] || "a2c46", 16);
      const b0 = raccoltaInvMap(a); const nb = global.__rbRaccolta.blocked;
      global.__rbVeins = {};
      global.__rbCustomPacket(u, JSON.stringify({ customPacketType: "rbMine", ref: 0xdead01, base: bs, x: pp[0], y: pp[1] }));
      const b1 = raccoltaInvMap(a); const gain = [];
      Object.keys(b1).forEach(function (k) { if (b1[k] > (b0[k] || 0)) gain.push(Number(k).toString(16) + "+" + (b1[k] - (b0[k] || 0))); });
      atOut("scavo vena base " + bs.toString(16) + ": " + (global.__rbRaccolta.blocked > nb ? "BLOCCATO" : "non bloccato") + " | minerale ricevuto: " + (gain.join(", ") || "nessuno"));
      return;
    }
    const ref = parseInt(parts[1], 16);
    const t = raccoltaTipo(ref); const bl = raccoltaDaBloccare(ref);
    atOut("riferimento " + ref.toString(16) + " -> base " + t.base.toString(16) + " tipo " + (t.type || "?") + " edid " + (t.edid || "?") + " | " + (bl ? "VERREBBE BLOCCATO" : "non bloccato") + (t.diag || ""));
    return;
  }
  if (what === "fort") runFortTest(n);
  else if (what === "zona") runZoneTest(n);
  else if (what === "tutto") {
    global.__rbATResults = [];
    runZoneTest(1, function () { runZoneTest(2, function () { runFortTest(1, function () { runFortTest(2, function () {
      let tot = 0, bad = 0; global.__rbATResults.forEach(function (r) { r.checks.forEach(function (c) { tot++; if (!c.ok) bad++; }); });
      atOut("##### AUTOTEST COMPLETO: " + tot + " controlli, " + bad + " falliti #####");
    }); }); }); });
  } else atOut("comando autotest sconosciuto: " + cmd);
}
if (global.__rbATPoll) clearInterval(global.__rbATPoll);
global.__rbATPoll = setInterval(function () {
  try {
    if (!_fs.existsSync("autotest-cmd.txt")) return;
    const c = _fs.readFileSync("autotest-cmd.txt", "utf8").trim();
    if (!c) return;
    _fs.writeFileSync("autotest-cmd.txt", "");
    runAutotest(c);
  } catch (e) { }
}, 3000);

log("[NPC] gamemode caricato: 30 s + loot con E");


// ---- Vita extra del giocatore (server): godmod = +899 (999 totali), ogni pezzo daedrico indossato = +200 ----
const PLAYER_BASE_HP = 100;   // vita base stimata del giocatore (da correggere dopo i test)
const DAEDRIC_PIECES = [0x0001396D, 0x0001396B, 0x0001396C, 0x0001396A, 0x0001396E];
function extraHpOf(userId, actorId) {
  let b = 0;
  if (global.__rbGod && global.__rbGod[profileOfUser(userId)]) b += 899;
  try {
    const inv = mp.get(actorId, "inventory");
    const worn = ((inv && inv.entries) || []).filter(function (e) { return e.worn && DAEDRIC_PIECES.indexOf(e.baseId) >= 0; });
    b += worn.length * 200;
  } catch (e) { }
  return b;
}
global.__rbHpLast = global.__rbHpLast || {};
if (global.__rbHpTimer) clearInterval(global.__rbHpTimer);
let __hpLogT = 0;
global.__rbHpTimer = setInterval(function () {
  try {
    onlineUsers().forEach(function (u) {
      const a = mp.getUserActor(u); if (!a) return;
      const hp = getHp(a); if (typeof hp !== "number") return;
      if (global.__rbGiroProt && hp > 0 && hp < 0.999) { setHp(a, 1); global.__rbHpLast[a] = 1; return; }   // [gm_v30] durante il giro di prova il personaggio non puo' morire
      const last = global.__rbHpLast[a];
      const bonus = extraHpOf(u, a);
      if (bonus > 0 && typeof last === "number" && hp < last - 0.0001 && hp > 0) {
        const refund = (last - hp) * bonus / (PLAYER_BASE_HP + bonus);
        const nh = Math.min(1, hp + refund);
        setHp(a, nh); global.__rbHpLast[a] = nh;
        if (Date.now() - __hpLogT > 3000) { __hpLogT = Date.now(); log("[VITA] giocatore " + profileOfUser(u) + " colpito: " + hp.toFixed(3) + " -> " + nh.toFixed(3) + " (bonus " + bonus + ")"); }
      } else { if (typeof last === "number" && hp < last - 0.0001 && hp > 0 && !(bonus > 0)) log("[DANNO-GIOCATORE] " + profileOfUser(u) + " perde " + ((last - hp) * PLAYER_BASE_HP).toFixed(1) + " di vita (restano " + (hp * PLAYER_BASE_HP).toFixed(0) + "/" + PLAYER_BASE_HP + ")"); global.__rbHpLast[a] = hp; }
    });
  } catch (e) { }
}, 150);

// ===== [RACCOLTA] spawn di ingredienti e miniere SPENTI =====
// Niente piu' raccolta di piante/alberi (FLOR, TREE), ingredienti sparsi per il mondo (INGR) e vene di minerale (MineOre*).
// Gli ingredienti che cadono dalle creature uccise NON passano da qui: restano invariati.
// Per riaccendere a mano UN punto: aggiungere il suo id (hex) in "refs" o l'id della base in "bases" nel file raccolta-consentita.json
// (esempio: {"refs":["0x0001a2b3"],"bases":["0x00012345"]}); il file viene riletto ogni 5 secondi, senza riavviare.
const RACCOLTA_FILE = "raccolta-consentita.json";
global.__rbRaccolta = global.__rbRaccolta || { off: true, allow: { refs: {}, bases: {} }, at: 0, seen: {}, blocked: 0, nSeen: 0, nDiag: 0 };
global.__rbRaccolta.nDiag = global.__rbRaccolta.nDiag || 0; global.__rbRaccolta.seen = {}; global.__rbRaccolta.nSeen = 0;
function raccoltaLeggiPermessi() {
  const R = global.__rbRaccolta, now = Date.now();
  if (now - R.at < 5000) return R.allow; R.at = now;
  try {
    const j = JSON.parse(_fs.readFileSync(RACCOLTA_FILE, "utf8"));
    const a = { refs: {}, bases: {} };
    (j.refs || []).forEach(function (x) { a.refs[Number(x)] = 1; });
    (j.bases || []).forEach(function (x) { a.bases[Number(x)] = 1; });
    R.allow = a;
  } catch (e) { R.allow = { refs: {}, bases: {} }; }
  return R.allow;
}
function raccoltaTipo(target) {
  let base = 0; try { base = mp.get(target, "baseId") || 0; } catch (e) { }
  let type = "", edid = "", diag = "";
  try {
    if (!base) {   // il riferimento non e' caricato come oggetto: si legge la sua scheda nel file del gioco e si prende la base dal campo NAME
      const rr = mp.lookupEspmRecordById(target);
      const rec = rr && rr.record;
      if (global.__rbRaccolta.nDiag < 6) { global.__rbRaccolta.nDiag++; diag = " DIAG " + JSON.stringify(rr).slice(0, 600); }
      if (rec && rec.type === "REFR" && rec.fields) { const nf = rec.fields.find(function (f) { return f.type === "NAME"; }); if (nf && nf.data) base = ((nf.data[0] | (nf.data[1] << 8) | (nf.data[2] << 16) | (nf.data[3] << 24)) >>> 0); }
    }
  } catch (e) { diag += " errRef " + e; }
  try { const rec = mp.lookupEspmRecordById(base); const r = rec && rec.record; if (r) { type = String(r.type || ""); edid = String(r.editorId || r.edid || ""); } } catch (e) { }
  return { base: base, type: type, edid: edid, diag: diag };
}
const RACC_ITEMS = { BOOK: 1, CONT: 1, MISC: 1, WEAP: 1, ARMO: 1, AMMO: 1, ALCH: 1, SCRL: 1, SLGM: 1, KEYM: 1 };
function raccoltaDaBloccare(target) {
  const t = raccoltaTipo(target);
  const R = global.__rbRaccolta;
  const key = t.type + "|" + t.edid;
  if (R.nSeen < 200 && !R.seen[key]) { R.seen[key] = 1; R.nSeen++; log("[RACCOLTA] attivato: tipo " + (t.type || "?") + " edid " + (t.edid || "?") + " base " + t.base.toString(16) + " riferimento " + Number(target).toString(16) + (t.diag || "")); }
  const isFlora = t.type === "FLOR" || t.type === "TREE" || t.type === "INGR" || (RACC_ITEMS[t.type] && Number(target) < 0x05000000);   // anche libri, contenitori, armi, ecc. del mondo originale (non quelli creati dal server)
  if (/CoinPurse/i.test(t.edid)) return null;   // le borse di monete non sono ingredienti: restano come nel gioco originale
  const isMine = /^MineOre/i.test(t.edid);
  if (!isFlora && !isMine) return null;
  const al = raccoltaLeggiPermessi();
  if (al.refs[Number(target)] || al.bases[t.base]) return null;
  return t;
}

// Il blocco "return false" da solo non basta (il server consegna comunque l'oggetto): quindi si segna la pianta come gia' raccolta
// e, per sicurezza, si toglie dall'inventario di chi ha raccolto quello che e' arrivato (solo ingredienti e minerali, entro 1,5 secondi).
function raccoltaInvMap(actor) { const m = {}; try { const inv = mp.get(actor, "inventory"); ((inv && inv.entries) || []).forEach(function (e) { m[e.baseId] = (m[e.baseId] || 0) + e.count; }); } catch (e) { } return m; }
function raccoltaEIngrediente(base) { try { const rr = mp.lookupEspmRecordById(base); const r = rr && rr.record; if (!r) return false; const ty = String(r.type || ""), ed = String(r.editorId || ""); return ty === "INGR" || (ty === "MISC" && /^ore/i.test(ed)) || !!RACC_ITEMS[ty]; } catch (e) { return false; } }
function raccoltaAnnulla(target, caster, t) {
  const before = raccoltaInvMap(caster);
  try { mp.set(target, "isHarvested", true); } catch (e) { log("[RACCOLTA] isHarvested non impostabile: " + e); }
  [400, 1500].forEach(function (ms) {
    setTimeout(function () {
      try {
        const after = raccoltaInvMap(caster); const rem = {};
        Object.keys(after).forEach(function (b) { const d = after[b] - (before[b] || 0); if (d > 0 && raccoltaEIngrediente(Number(b))) rem[b] = d; });
        const keys = Object.keys(rem); if (!keys.length) return;
        const inv = mp.get(caster, "inventory"); const out = [];
        ((inv && inv.entries) || []).forEach(function (e) { const r = rem[e.baseId]; if (r) { const c = e.count - r; rem[e.baseId] = 0; if (c > 0) out.push(Object.assign({}, e, { count: c })); } else out.push(e); });
        mpSet(caster, "inventory", { entries: out });
        log("[RACCOLTA] tolto dall'inventario quanto raccolto: " + keys.map(function (b) { return Number(b).toString(16) + "x" + (after[b] - (before[b] || 0)); }).join(", "));
      } catch (e) { log("[RACCOLTA] annulla errore " + e); }
    }, ms);
  });
}
if (!global.__rbActBase) global.__rbActBase = { prev: (typeof mp.onActivate === "function") ? mp.onActivate : null };
function rbPortaChiusa(target, caster) {   // [MAPPA] porte dei luoghi eliminati: chiuse anche lato server (per tutti, admin compresi)
  try {
    let st = global.__rbPorte; const now = Date.now();
    if (!st || now - st.t > 60000) {
      let set = {}; try { const c = JSON.parse(_fs.readFileSync("mappa-config.json", "utf8")); (c.lock || []).forEach(function (i) { set[i] = 1; }); } catch (e) { set = (st && st.set) || {}; }
      st = global.__rbPorte = { t: now, set: set };
    }
    if (!st.set[target]) return false;
    const u = onlineUsers().find(function (x) { return mp.getUserActor(x) === caster; });
    if (u === undefined) return false;   // non e' un giocatore (NPC/creatura): non tocchiamo
    // sblocca_tutto NON apre le serrature: nessuna eccezione per gli admin
    global.__rbPorteBloccate = (global.__rbPorteBloccate || 0) + 1;
    log("[MAPPA] porta chiusa " + Number(target).toString(16) + " per utente " + u + " (totale " + global.__rbPorteBloccate + ")");
    return true;
  } catch (e) { return false; }
}
mp.onActivate = function (target, caster) {
  try { if (rbPortaChiusa(target, caster)) return false; } catch (e) { }
  try { if (global.__rbGigChiusi && global.__rbGigChiusi[target] && onlineUsers().some(function (u) { return mp.getUserActor(u) === caster; })) { log("[GIGANTI] forziere " + Number(target).toString(16) + " chiuso: il server non lo apre"); return false; } } catch (e) { }   // [gm_v28] forzieri dei giganti chiusi a chiave
  try {
    const R = global.__rbRaccolta;
    if (R && R.off) {
      const t = raccoltaDaBloccare(target);
      if (t) {
        R.blocked++;
        raccoltaAnnulla(target, caster, t);
        log("[RACCOLTA] BLOCCATO " + (t.type || "?") + " " + (t.edid || "?") + " rif " + Number(target).toString(16) + " (totale bloccati " + R.blocked + ")");
        try { const u = onlineUsers().find(function (x) { return mp.getUserActor(x) === caster; }); if (u !== undefined) sendTo(u, { customPacketType: "rbNotify", text: "Qui non c'è nulla da raccogliere." }); } catch (e) { }
        return false;
      }
    }
  } catch (e) { log("[RACCOLTA] errore " + e); }
  const p = global.__rbActBase.prev;
  return p ? p(target, caster) : true;
};
log("[RACCOLTA] caricato: raccolta di piante, ingredienti sparsi e miniere SPENTA");
try { eval(_fs.readFileSync("ingredienti-spawn.js", "utf8")); } catch (e) { log("[INGREDIENTI] non caricato: " + e); }   // [david 9/12/2026] S-08 / T-008: piante degli ingredienti (team/david/ingredienti-spawn, scaricato dal launcher come modulo)
// [david 9/12/2026] S-13: suoni dei muri delle parole spenti per tutti. Il server cerca una volta in Skyrim.esm gli attivatori e i suoni con
// "WordWall" nel nome interno (piu' i suoni "Chant", non quelli di incantamento), li salva in suoni-spenti.json e li manda ai giocatori ogni 30 s:
// il client li nasconde come le piante ([RB-NASCONDI]). I muri veri e propri sono statici e restano.
(function () {
  const FILE = "suoni-spenti.json", VER = 1, S = global.__rbSuoni = global.__rbSuoni || {};
  if (S.timer) clearInterval(S.timer);
  if (!S.basi) { try { const j = JSON.parse(_fs.readFileSync(FILE, "utf8")); if (j && j.ver === VER) S.basi = j.basi; } catch (e) { } }
  const vale = function (rec) {
    const ed = String(rec.editorId || ""), ty = String(rec.type || "");
    if (ty !== "ACTI" && ty !== "SOUN") return false;
    return /wordwall|wallword/i.test(ed) || (ty === "SOUN" && /chant/i.test(ed) && !/enchant/i.test(ed));
  };
  if (!S.basi && !S.cerca) {
    S.cerca = true; let id = 0; const fine = 0x110000, out = [], t0 = Date.now();
    const passo = function () {
      const lim = Math.min(id + 20000, fine);
      for (; id < lim; id++) { try { const rr = mp.lookupEspmRecordById(id); const rec = rr && rr.record; if (rec && vale(rec)) out.push({ id: id, ed: String(rec.editorId || ""), ty: String(rec.type) }); } catch (e) { } }
      if (id < fine) { setTimeout(passo, 20); return; }
      S.basi = out; S.cerca = false;
      try { _fs.writeFileSync(FILE, JSON.stringify({ ver: VER, basi: out })); } catch (e) { }
      log("[SUONI] muri delle parole: " + out.length + " oggetti da spegnere in " + Math.round((Date.now() - t0) / 1000) + " s: " + out.map(function (b) { return b.ty + " " + b.ed; }).join(", "));
    };
    setTimeout(passo, 30000);   // dopo l'avvio, per non rallentarlo
  }
  S.timer = setInterval(function () {
    if (!S.basi || !S.basi.length) return;
    const ids = S.basi.map(function (b) { return b.id; });
    onlineUsers().forEach(function (u) { sendTo(u, { customPacketType: "rbNascondiBasi", basi: ids }); });
  }, 30000);
})();

// elenco (a pezzi, senza bloccare il server) di tutte le basi di piante, alberi, ingredienti e vene di minerale nei file del gioco
function raccoltaScan() {
  const out = []; let cnt = { FLOR: 0, TREE: 0, INGR: 0, MINE: 0 }; const t0 = Date.now();
  const starts = [0x00000000, 0x01000000, 0x02000000, 0x03000000, 0x04000000, 0x05000000, 0x06000000, 0x07000000, 0x08000000, 0x09000000]; let si = 0, id = 0;   // piu' file del gioco, id fino a 0x180000
  atOut("scan raccolta: inizio");
  const tick = function () {
    const lim = Math.min(id + 20000, 0x180000);
    for (; id < lim; id++) {
      try {
        const rr = mp.lookupEspmRecordById(starts[si] + id); const r = rr && rr.record; if (!r) continue;
        const ty = String(r.type || ""), ed = String(r.editorId || "");
        const mine = /^MineOre/i.test(ed) || (/ore|vein/i.test(ed) && (ty === "ACTI" || ty === "FURN"));
        if (ty === "FLOR" || ty === "TREE" || ty === "INGR" || mine) { const k = mine ? "MINE" : ty; cnt[k]++; out.push((starts[si] + id).toString(16) + " " + ty + " " + ed); }
      } catch (e) { }
    }
    if (id >= 0x180000) { si++; id = 0; }
    if (si >= starts.length) {
      try { _fs.writeFileSync("raccolta-basi2.txt", out.join("\n") + "\n"); } catch (e) { atOut("scan: scrittura fallita " + e); }
      atOut("scan raccolta finito in " + Math.round((Date.now() - t0) / 1000) + " s: FLOR " + cnt.FLOR + ", TREE " + cnt.TREE + ", INGR " + cnt.INGR + ", miniere " + cnt.MINE + " (elenco in raccolta-basi2.txt)");
      return;
    }
    setTimeout(tick, 30);
  };
  tick();
}


// ================== PESCI MACELLAIO: spawn a punti fissi, rinascita ogni 30 minuti, loot 1-5 scaglie ==================
// Regole (Davide): ogni zona d'acqua ha un tetto di pesci vivi (5; il mare 10 = 5 vicino a riva + 5 al largo).
// Ogni 30 minuti il sistema conta i vivi di ogni zona e ne crea tanti quanti ne mancano, su punti a caso della zona.
// Nessuna IA nostra: il pesce e' l'EncSlaughterfish originale (0x23AB8), si comporta come in Skyrim.
// Loot: 100% scaglie di pesce macellaio (0x3AD70), da 1 a 5 a caso.
const PESCE_BASE = 0x00023AB8, SCAGLIE = 0x0003AD70;
const PESCI_CICLO_MS = 30 * 60 * 1000;
const PESCI_ZONE = {
  FB: { nome: "Fiume Bianco", cap: 5 }, DW: { nome: "Fiume Darkwater", cap: 5 }, RE: { nome: "Ruscello di Eastmarch", cap: 5 },
  FR: { nome: "Fiume centrale del Rift", cap: 5 }, LG: { nome: "Lago Geir", cap: 5 }, LH: { nome: "Lago Honrich", cap: 5 },
  MFc: { nome: "Mare dei Fantasmi (vicino a riva)", cap: 5 }, MFl: { nome: "Mare dei Fantasmi (al largo)", cap: 5 },
};
global.__rbPesci = global.__rbPesci || { fish: {}, nasciti: 0, morti: 0, cicli: 0 };
if (global.__rbPesci.ver !== 3) {   // [gm_v27] punti nuovi: via i pesci nati sui punti vecchi, il ciclo li rifa'
  Object.keys(global.__rbPesci.fish).forEach(function (sid) { try { mpDestroy(Number(sid)); } catch (e) { } });
  global.__rbPesci.fish = {}; global.__rbPesci.ver = 3;
}
function pesciPunti() {
  try { return JSON.parse(_fs.readFileSync("pesci-punti-v3.json", "utf8")); } catch (e) { }   // [gm_v29] v3: tolto il punto 0 del Darkwater (a 560 unita' dall'ingresso di una caverna)
  try { return JSON.parse(_fs.readFileSync("pesci-punti-v2.json", "utf8")); } catch (e) { }   // [gm_v27] v2: tolti doppioni e punti vicini a luoghi sicuri / zona di guerra di Largashbur
  try { return JSON.parse(_fs.readFileSync("pesci-punti.json", "utf8")); } catch (e) { }
  try { return JSON.parse(_fs.readFileSync("pesci-candidati.json", "utf8")); } catch (e) { log("[PESCI] nessun file punti: " + e); return {}; }
}
function pesceVivo(id) { try { return mp.get(id, "isDead") !== true; } catch (e) { return false; } }
function pesciSpawn(zona, idx, pt) {
  const id = mpPlace(PESCE_BASE);
  mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [pt.x, pt.y, pt.z], rot: [0, 0, Math.floor(Math.random() * 360)] });
  mpSet(id, "private.rbEvoked", true);
  mpSet(id, "private.rbTitle", "Pesce macellaio");
  global.__rbPesci.fish[id] = { zona: zona, idx: idx };
  global.__rbPesci.nasciti++;
  log("[PESCI] nato " + id.toString(16) + " in " + PESCI_ZONE[zona].nome + " punto " + idx + " (" + pt.x + "," + pt.y + "," + pt.z + ")");
  return id;
}
function pesciCiclo(motivo) {
  const P = global.__rbPesci, pts = pesciPunti(), rep = [];
  P.cicli++;
  Object.keys(PESCI_ZONE).forEach(function (z) {
    const list = pts[z] || [];
    const vivi = [], usati = {};
    Object.keys(P.fish).forEach(function (sid) {
      const f = P.fish[sid]; if (f.zona !== z) return;
      if (pesceVivo(Number(sid))) { vivi.push(sid); usati[f.idx] = true; }
    });
    const manca = PESCI_ZONE[z].cap - vivi.length;
    let nati = 0;
    for (let i = 0; i < manca; i++) {
      const liberi = []; list.forEach(function (p, ix) { if (!usati[ix]) liberi.push(ix); });
      if (!liberi.length) break;
      const ix = liberi[Math.floor(Math.random() * liberi.length)]; usati[ix] = true;
      try { pesciSpawn(z, ix, list[ix]); nati++; } catch (e) { log("[PESCI] errore nascita " + z + ": " + e); }
    }
    rep.push(z + ":" + vivi.length + "+" + nati);
  });
  log("[PESCI] ciclo " + P.cicli + " (" + motivo + "): " + rep.join(" "));
  return rep.join(" ");
}
global.__rbFishDeath = function (actorId) {
  const P = global.__rbPesci, f = P.fish[actorId]; if (!f) return false;
  P.morti++;
  const n = 1 + Math.floor(Math.random() * 5);
  setTimeout(function () {
    try { mpSet(actorId, "inventory", { entries: [{ baseId: SCAGLIE, count: n }] }); log("[PESCI] morto " + actorId.toString(16) + " (" + PESCI_ZONE[f.zona].nome + "): loot " + n + " scaglie"); }
    catch (e) { log("[PESCI] loot errore " + e); }
  }, 1500);
  return true;
};
(function () {   // si aggancia alla morte degli NPC (dopo la funzione dei forti)
  const prev = global.__rbFortDeath;
  global.__rbFortDeath = function (a, k) { try { global.__rbFishDeath(a); } catch (e) { log("[PESCI] errore morte " + e); } if (prev) return prev(a, k); };
})();
if (global.__rbPesciTimer) clearInterval(global.__rbPesciTimer);
global.__rbPesciTimer = setInterval(function () { try { pesciCiclo("30 minuti"); } catch (e) { log("[PESCI] errore ciclo " + e); } }, PESCI_CICLO_MS);
if (!global.__rbPesciBoot) { global.__rbPesciBoot = true; setTimeout(function () { try { pesciCiclo("avvio"); } catch (e) { log("[PESCI] errore avvio " + e); } }, 20000); }

// ---- risposta del gioco al controllo "sto nuotando?" (prova dei punti) ----
(function () {
  const prevCP = global.__rbCustomPacket;
  global.__rbCustomPacket = function (userId, rawContent) {
    try { const c = JSON.parse(rawContent); if (c.customPacketType === "rbSwimRes") { if (global.__rbSwimCb) global.__rbSwimCb(c); return; } } catch (e) { }
    if (prevCP) prevCP(userId, rawContent);
  };
})();

// ---- comandi di prova: macellaio stato | ciclo | uccidi N | pulisci | vai <zona> [indice] | acqua [zona] ----
global.__rbPesciCmd = function (parts) {
  const P = global.__rbPesci, cmd = parts[1] || "stato", pts = pesciPunti();
  if (cmd === "stato") {
    const r = {}; Object.keys(PESCI_ZONE).forEach(function (z) { r[z] = 0; });
    Object.keys(P.fish).forEach(function (sid) { if (pesceVivo(Number(sid))) r[P.fish[sid].zona]++; });
    atOut("PESCI vivi per zona: " + JSON.stringify(r) + " | nati " + P.nasciti + ", morti " + P.morti + ", cicli " + P.cicli + " | punti: " + Object.keys(PESCI_ZONE).map(function (z) { return z + "=" + (pts[z] || []).length; }).join(" "));
    return;
  }
  if (cmd === "ciclo") { atOut("ciclo forzato: " + pesciCiclo("a mano")); return; }
  if (cmd === "pulisci") { let n = 0; Object.keys(P.fish).forEach(function (sid) { try { mpDestroy(Number(sid)); n++; } catch (e) { } delete P.fish[sid]; }); atOut("pesci rimossi: " + n); return; }
  if (cmd === "uccidi") {   // uccide N pesci vivi a caso (come se fossero stati uccisi dai giocatori)
    const vivi = Object.keys(P.fish).filter(function (s) { return pesceVivo(Number(s)); });
    const n = Math.min(Number(parts[2]) || 1, vivi.length); const zonaF = parts[3];
    const cand = zonaF ? vivi.filter(function (s) { return P.fish[s].zona === zonaF; }) : vivi;
    for (let i = 0; i < Math.min(n, cand.length); i++) { const s = cand[i]; try { mpSet(Number(s), "isDead", true); } catch (e) { atOut("uccisione errore " + e); } }
    atOut("uccisi " + Math.min(n, cand.length) + " pesci"); return;
  }
  if (cmd === "vai") {
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const l = pts[parts[2]] || [], p = l[Number(parts[3] || 0)]; if (!p) { atOut("punto inesistente"); return; }
    mpSet(mp.getUserActor(us[0]), "locationalData", { cellOrWorldDesc: WORLD, pos: [p.x, p.y, p.z + Number(parts[4] || 0)], rot: [0, 0, 0] });
    atOut("portato a " + parts[2] + "[" + (parts[3] || 0) + "] " + JSON.stringify(p)); return;
  }
  if (cmd === "loot") {   // dice cosa c'e' sui cadaveri dei pesci uccisi
    const r = []; Object.keys(P.fish).forEach(function (s) { try { if (mp.get(Number(s), "isDead")) r.push(Number(s).toString(16) + ":" + JSON.stringify((mp.get(Number(s), "inventory") || { entries: [] }).entries.map(function (e) { return e.baseId.toString(16) + "x" + e.count; }))); } catch (e) { } });
    atOut("cadaveri pesci: " + (r.join(" ") || "nessuno")); return;
  }
  if (cmd === "acqua") {   // porta il giocatore su ogni punto candidato e chiede al gioco se sta nuotando; scrive pesci-punti.json con i soli punti in acqua
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const u = us[0], a = mp.getUserActor(u), cand = (function () { try { return JSON.parse(_fs.readFileSync("pesci-candidati.json", "utf8")); } catch (e) { return {}; } })();
    const jobs = []; Object.keys(PESCI_ZONE).forEach(function (z) { if (parts[2] && parts[2].split(",").indexOf(z) < 0) return; (cand[z] || []).forEach(function (p, ix) { jobs.push({ z: z, ix: ix, p: p }); }); });
    const res = {}; let i = 0; atOut("ACQUA: provo " + jobs.length + " punti");
    const next = function () {
      if (i >= jobs.length) {
        const ok = {}; Object.keys(res).forEach(function (z) { ok[z] = res[z].filter(function (r) { return r.nuota; }).map(function (r) { return r.p; }); });
        try { _fs.writeFileSync("pesci-acqua-risultato.json", JSON.stringify(res)); _fs.writeFileSync("pesci-punti-verificati.json", JSON.stringify(ok)); } catch (e) { }
        atOut("ACQUA FINITA: " + Object.keys(ok).map(function (z) { return z + " " + ok[z].length + "/" + res[z].length; }).join(" | "));
        global.__rbSwimCb = null; return;
      }
      const j = jobs[i]; let done = false;
      mpSet(a, "locationalData", { cellOrWorldDesc: WORLD, pos: [j.p.x, j.p.y, j.p.z], rot: [0, 0, 0] });
      setTimeout(function () { try { mp.sendCustomPacket(u, JSON.stringify({ customPacketType: "rbSwim", tag: i, delay: 12000 })); } catch (e) { } }, 1500);
      const fin = function (c) { if (done) return; done = true; (res[j.z] = res[j.z] || []).push({ ix: j.ix, p: j.p, nuota: !!(c && c.out && c.out.sw), z: c && c.out ? c.out.z : null, err: c && c.out ? c.out.err : "nessuna risposta" }); atOut("ACQUA " + j.z + "[" + j.ix + "] " + j.p.x + "," + j.p.y + "," + j.p.z + " -> " + (c && c.out && c.out.sw ? "NUOTA" : "NO") + " " + JSON.stringify(c && c.out)); i++; setTimeout(next, 500); };
      global.__rbSwimCb = function (c) { if (Number(c.tag) === i) fin(c); };
      setTimeout(function () { if (!done) { atOut("ACQUA: nessuna risposta, il gioco forse si e' chiuso: mi fermo"); i = jobs.length; done = true; setTimeout(next, 200); } }, 32000);
    };
    next(); return;
  }
  if (cmd === "provaloot") {   // crea un pesce accanto al giocatore, lo uccide, apre la finestra del loot (come premendo E) e poi "prende" le scaglie
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const u = us[0], a = mp.getUserActor(u), pp = mp.get(a, "pos");
    const id = pesciSpawn("LG", -1, { x: pp[0] + 120, y: pp[1], z: pp[2] + 30 });
    atOut("PROVALOOT: pesce " + id.toString(16) + " creato accanto a te");
    setTimeout(function () {
      try { mpSet(id, "isDead", true); } catch (e) { atOut("PROVALOOT uccisione errore " + e); }
      setTimeout(function () {
        const inv0 = mp.get(a, "inventory") || { entries: [] }; const q0 = (inv0.entries.find(function (e) { return e.baseId === SCAGLIE; }) || { count: 0 }).count;
        const corpo = (mp.get(id, "inventory") || { entries: [] }).entries.map(function (e) { return e.baseId.toString(16) + "x" + e.count; });
        atOut("PROVALOOT cadavere contiene: " + JSON.stringify(corpo) + "; scaglie nel tuo inventario prima: " + q0);
        doLoot(u, id, true);
        atOut("PROVALOOT: finestra del loot inviata al gioco (guarda lo schermo)");
        setTimeout(function () {
          const n = ((mp.get(id, "inventory") || { entries: [] }).entries.find(function (e) { return e.baseId === SCAGLIE; }) || { count: 0 }).count;
          applyTaken(u, id, [{ baseId: SCAGLIE, count: n }]);
          const inv1 = mp.get(a, "inventory") || { entries: [] }; const q1 = (inv1.entries.find(function (e) { return e.baseId === SCAGLIE; }) || { count: 0 }).count;
          atOut("PROVALOOT dopo aver preso: scaglie " + q0 + " -> " + q1 + " (attese +" + n + ") -> " + (n > 0 && q1 === q0 + n ? "PASS" : "FAIL"));
        }, 12000);
      }, 2500);
    }, 1500);
    return;
  }
  if (cmd === "prova") {   // prova completa: pulisce, crea 40 pesci, li uccide tutti, controlla il loot (1-5 scaglie), riempie di nuovo, controlla i cadaveri dopo 35 s
    const verifica = function (titolo) {
      const r = {}; let tot = 0;
      Object.keys(PESCI_ZONE).forEach(function (z) { r[z] = 0; });
      Object.keys(P.fish).forEach(function (sid) { if (pesceVivo(Number(sid))) { r[P.fish[sid].zona]++; tot++; } });
      const ok = Object.keys(PESCI_ZONE).every(function (z) { return r[z] === PESCI_ZONE[z].cap; });
      atOut(titolo + ": vivi " + tot + " " + JSON.stringify(r) + " -> " + (ok ? "PASS (tutte le zone al tetto)" : "FAIL"));
    };
    atOut("PROVA: pulisco e creo");
    Object.keys(P.fish).forEach(function (sid) { try { mpDestroy(Number(sid)); } catch (e) { } delete P.fish[sid]; });
    atOut("PROVA ciclo: " + pesciCiclo("prova")); verifica("PROVA 1 dopo la nascita");
    setTimeout(function () {
      const ids = Object.keys(P.fish).filter(function (s) { return pesceVivo(Number(s)); });
      ids.forEach(function (s) { try { mpSet(Number(s), "isDead", true); } catch (e) { atOut("PROVA uccisione errore " + e); } });
      atOut("PROVA: uccisi " + ids.length + " pesci");
      setTimeout(function () {
        const dist = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, altro: 0 }; let tipi = 0, strani = 0;
        ids.forEach(function (s) {
          try { const e = (mp.get(Number(s), "inventory") || { entries: [] }).entries; if (e.length === 1 && e[0].baseId === SCAGLIE && e[0].count >= 1 && e[0].count <= 5) dist[e[0].count]++; else { dist.altro++; strani++; atOut("PROVA loot strano " + Number(s).toString(16) + ": " + JSON.stringify(e)); } } catch (er) { dist.altro++; }
        });
        atOut("PROVA 2 loot (scaglie per pesce): " + JSON.stringify(dist) + " -> " + (strani === 0 && ids.length > 0 ? "PASS (solo scaglie, sempre 1-5)" : "FAIL"));
        verifica("PROVA 3 subito dopo la morte (devono essere 0 vivi)");
        atOut("PROVA ciclo rinascita: " + pesciCiclo("prova dopo uccisioni")); verifica("PROVA 4 dopo la rinascita");
        setTimeout(function () {
          let resti = 0; ids.forEach(function (s) { try { if (mp.get(Number(s), "isDead")) resti++; } catch (e) { } });
          atOut("PROVA 5 cadaveri ancora presenti dopo 35 s: " + resti + " -> " + (resti === 0 ? "PASS" : "FAIL"));
        }, 35000);
      }, 4000);
    }, 3000);
    return;
  }
  atOut("macellaio: comando sconosciuto " + cmd);
};

// ================== FAUNA DEI BOSCHI: LOOT (regole di Davide) ==================
// Nessun animale lascia il "tesoro"; le corna escono sempre (100%); tutto il resto resta identico a Skyrim. Nomi in italiano.
const FAUNA = {
  0x0006DC9D: { nome: "Coniglio", loot: [[0x65C9E, 1]] },
  0x000CF89D: { nome: "Cervo", loot: [[0x669A2, 1], [0xD284D, 1], [0x6BC0A, 1]] },
  0x00023A91: { nome: "Alce", loot: [[0x669A2, 1], [0x3AD90, 1], [0x6BC0A, 1]] },
  0x000ABEDF: { nome: "Alce femmina", loot: [[0x669A2, 1], [0x3AD90, 1], [0x6BC0B, 1]] },
  0x0002EBE2: { nome: "Capra", loot: [[0x3AD8E, 1], [0x65C9A, 1]] },   // [gm_v27] verificato su Skyrim.esm (DeathItemGoat): solo pelle e carne, le corna di capra in Skyrim non esistono
  0x0004359C: { nome: "Capra domestica", loot: [[0x3AD8E, 1], [0x65C9A, 1]] },
  0x000829B3: { nome: "Volpe", loot: [[0xD4B35, 1]] },
  0x000829B6: { nome: "Volpe artica", loot: [[0xD4BE7, 1]] },
  0x00023ABE: { nome: "Lupo", loot: [[0x3AD74, 1]] },
  0x00023ABF: { nome: "Lupo di ghiaccio", loot: [[0x3AD75, 1]] },
  0x00023AB5: { nome: "Gatto dai denti a sciabola", loot: [[0x3AD6D, 1], [0x6BC07, 1, "uno"], [0x6BC04, 1, "uno"]] },   // [gm_v27] come in Skyrim (LootSabrecatBodyParts): sempre UNO tra occhio e dente, 50% ciascuno
  0x00023AB6: { nome: "Gatto dai denti a sciabola delle nevi", loot: [[0x3AD6E, 1], [0x6BC07, 1, "uno"], [0x6BC04, 1, "uno"]] },
  0x0010FE05: { nome: "Lupo rosso", loot: [[0x3AD74, 1]] },
  0x00023A8A: { nome: "Orso", loot: [[0x3AD52, 1], [0x6BC02, 1]] },
  0x00023A8B: { nome: "Orso delle caverne", loot: [[0x3AD53, 1], [0x6BC02, 1]] },
  0x00023A8C: { nome: "Orso delle nevi", loot: [[0x3AD54, 1], [0x6BC02, 1]] },
};
Object.keys(CREATURES).forEach(function (k) { const f = FAUNA[CREATURES[k]]; if (f) TITLES[k] = f.nome; });
function faunaTiraLoot(f) {   // [gm_v27] voci fisse sempre; voci "uno" = ne esce una sola a caso (come le liste di Skyrim); voci con numero = probabilita'
  const uno = f.loot.filter(function (l) { return l[2] === "uno"; }); const scelta = uno.length ? uno[Math.floor(Math.random() * uno.length)] : null;
  return f.loot.filter(function (l) { if (l.length < 3) return true; if (l[2] === "uno") return l === scelta; return Math.random() < l[2]; }).map(function (l) { return { baseId: l[0], count: l[1] }; });
}
global.__rbFaunaDeath = function (actorId) {
  let base = 0; try { base = mp.get(actorId, "private.rbFauna") || 0; } catch (e) { }
  if (!base) { try { base = mp.get(actorId, "baseId") || 0; } catch (e) { } }
  const f = FAUNA[base]; if (!f) return false;
  setTimeout(function () {
    try {
      const ent = faunaTiraLoot(f);
      mpSet(actorId, "inventory", { entries: ent });
      log("[FAUNA] morto " + actorId.toString(16) + " (" + f.nome + "): loot " + JSON.stringify(ent.map(function (l) { return l.baseId.toString(16) + "x" + l.count; })));
    } catch (e) { log("[FAUNA] loot errore " + e); }
  }, 1500);
  return true;
};
(function () {
  const prev = global.__rbFortDeath;
  global.__rbFortDeath = function (a, k) { try { global.__rbFaunaDeath(a); } catch (e) { log("[FAUNA] errore morte " + e); } if (prev) return prev(a, k); };
})();
// fauna provaloot <nome>|tutti : crea l'animale morto accanto a te, controlla il loot atteso (niente tesoro, corna sempre), apre la finestra come con E e "prende" tutto
global.__rbFaunaCmd = function (parts) {
  const cmd = parts[1];
  if (cmd !== "provaloot") { atOut("fauna: comando sconosciuto " + cmd); return; }
  const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
  const u = us[0], a = mp.getUserActor(u);
  const want = (parts[2] || "").toLowerCase();
  const names = Object.keys(CREATURES).filter(function (k) { const f = FAUNA[CREATURES[k]]; return f && (want === "tutti" || k === want); });
  if (!names.length) { atOut("fauna: animale sconosciuto '" + want + "' (uso: fauna provaloot cervo | tutti)"); return; }
  const qty = function (inv, b) { return ((inv && inv.entries || []).find(function (e) { return e.baseId === b && !e.worn; }) || { count: 0 }).count; };
  let i = 0;
  const next = function () {
    if (i >= names.length) { atOut("FAUNA: prova finita (" + names.length + " animali)"); return; }
    const nm = names[i++], base = CREATURES[nm], f = FAUNA[base];
    const pp = mp.get(a, "pos");
    const id = mpPlace(base);
    mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [pp[0] + 150, pp[1], pp[2] + 20], rot: [0, 0, 0] });
    mpSet(id, "private.rbEvoked", true); mpSet(id, "private.rbFauna", base); mpSet(id, "private.rbTitle", f.nome);
    setTimeout(function () {
      try { mpSet(id, "isDead", true); } catch (e) { atOut("FAUNA " + nm + " uccisione errore " + e); }
      setTimeout(function () {
        const inv = (mp.get(id, "inventory") || { entries: [] }).entries;
        const exp = {}, opz = {}; f.loot.forEach(function (l) { if (l.length < 3) exp[l[0]] = l[1]; else opz[l[0]] = l[1]; });
        const got = {}; inv.forEach(function (e) { got[e.baseId] = (got[e.baseId] || 0) + e.count; });
        const same = Object.keys(exp).every(function (k) { return got[k] === exp[k]; }) && Object.keys(got).every(function (k) { return exp[k] !== undefined || (opz[k] !== undefined && got[k] === opz[k]); })
          && (function () { const u = f.loot.filter(function (l) { return l[2] === "uno"; }); return !u.length || u.filter(function (l) { return got[l[0]]; }).length === 1; })();
        atOut("FAUNA " + nm + " cadavere: " + JSON.stringify(inv.map(function (e) { return e.baseId.toString(16) + "x" + e.count; })) + " -> " + (same ? "PASS (solo il loot previsto, niente tesoro)" : "FAIL (diverso dal previsto)"));
        const before = {}; f.loot.forEach(function (l) { before[l[0]] = qty(mp.get(a, "inventory"), l[0]); });
        const sulCorpo = {}; inv.forEach(function (e) { sulCorpo[e.baseId] = (sulCorpo[e.baseId] || 0) + e.count; });
        doLoot(u, id, true);
        atOut("FAUNA " + nm + ": finestra del loot aperta (guarda lo schermo)");
        setTimeout(function () {
          const taken = f.loot.map(function (l) { return { baseId: l[0], count: qty(mp.get(id, "inventory"), l[0]) }; });
          applyTaken(u, id, taken);
          const ok = f.loot.every(function (l) { return qty(mp.get(a, "inventory"), l[0]) === before[l[0]] + (sulCorpo[l[0]] || 0); });
          atOut("FAUNA " + nm + " dopo aver preso: " + (ok ? "PASS (tutto nel tuo inventario)" : "FAIL"));
          try { mpDestroy(id); } catch (e) { }
          setTimeout(next, 1500);
        }, 8000);
      }, 2500);
    }, 1500);
  };
  next();
};

// ================== FAUNA DEI BOSCHI: SPAWN, AREA DI MOVIMENTO, RINASCITA ==================
// Punti da terra-punti.json (mappa approvata). Ogni punto ha il suo animale (3 lupi a branco, gli altri singoli).
// Ogni 30 minuti (come i pesci) si conta chi e' vivo e si rimettono SOLO quelli uccisi, nello stesso punto.
// L'IA e' quella di Skyrim; l'unica regola in piu': fuori dall'area (raggio FAUNA_RAGGIO) l'animale torna a piedi (lo fa il gioco, vedi client rbFauna).
const FAUNA_RAGGIO = 3000;
const FAUNA_RAGGI = { coniglio: 1800, volpe: 2600, cervo: 3000, capra: 3000, alce: 3500, lupo: 4500, orso: 4500, gatto_sciabola: 4000, gatto_nevi: 4000, lupo_ghiaccio: 4500, volpe_artica: 2600, orso_nevi: 4500 };
const FAUNA_OSTILI = { lupo: 1, orso: 1, gatto_sciabola: 2, gatto_nevi: 2, lupo_ghiaccio: 1, orso_nevi: 1 };   // 2 = attacca a vista anche se il gioco da solo non parte (gatti)
const FAUNA_BRANCO = { lupo: 3, lupo_ghiaccio: 3 };   // piccolo per i conigli, medio per cervi e volpi, grande per lupi e orsi
const FAUNA_CICLO_MS = 30 * 60 * 1000;
const FAUNA_SPECIE = { coniglio: 0x0006DC9D, cervo: 0x000CF89D, capra: 0x0002EBE2, volpe: 0x000829B3, alce: 0x00023A91, lupo: 0x00023ABE, orso: 0x00023A8A, gatto_sciabola: 0x00023AB5, gatto_nevi: 0x00023AB6, lupo_ghiaccio: 0x00023ABF, volpe_artica: 0x000829B6, orso_nevi: 0x00023A8C };
global.__rbFauna = global.__rbFauna || { slots: null, actors: {}, nasciti: 0, cicli: 0 };
// [david 9/12/2026] S-06: niente animali nei luoghi d'interesse (segnalazione di Giacomo: orso, tigre e cervo a Darkwater Crossing e Forte Amol).
// I luoghi sono i marcatori tenuti della mappa pulita (mappa-config.json -> keep), con posizione e tipo letti da Skyrim.esm.
// Tipi protetti (TNAM del marcatore): citta' 1, paese 2, insediamento 3, forte 6, miniera 15, stalle 21, torre 22, fortezza orca 28, baracca 30, moli 33.
// 1) un punto animali la cui area arriva a meno di FAUNA_LUOGHI_R da un luogo protetto non si usa;
// 2) un animale che entra in un luogo protetto torna al suo punto, se nessun giocatore lo vede da vicino.
const FAUNA_LUOGHI_R = 2500;
const FAUNA_LUOGHI_TIPI = { 1: 1, 2: 1, 3: 1, 6: 1, 15: 1, 21: 1, 22: 1, 28: 1, 30: 1, 33: 1 };
function faunaLuoghi() {
  if (global.__rbFaunaLuoghi) return global.__rbFaunaLuoghi;
  const out = []; let cfg = {}; try { cfg = JSON.parse(_fs.readFileSync("mappa-config.json", "utf8")); } catch (e) { }
  const spostati = {}; (cfg.mv || []).forEach(function (m) { spostati[m.id] = 1; });   // marcatori dei giganti spostati sugli accampamenti custom: non sono luoghi
  // [david 24/12/2026] P-01: dei luoghi tolti dalla mappa si proteggono lo stesso i forti (tipo 6): l'edificio c'e' ancora
  const tenuti = {}; (cfg.keep || []).forEach(function (id) { tenuti[id] = 1; });
  (cfg.keep || []).concat((cfg.hide || []).filter(function (id) { return !tenuti[id]; })).forEach(function (id) {
    if (spostati[id]) return;
    try {
      const rr = mp.lookupEspmRecordById(Number(id)); const rec = rr && rr.record; if (!rec || !rec.fields) return;
      const df = rec.fields.find(function (f) { return f.type === "DATA"; }); if (!df) return;
      const dv = new DataView(new ArrayBuffer(12)); for (let i = 0; i < 12; i++) dv.setUint8(i, df.data[i]);
      const tn = rec.fields.find(function (f) { return f.type === "TNAM"; }); const t = tn && tn.data ? tn.data[0] : -1;
      if (!FAUNA_LUOGHI_TIPI[t] || (!tenuti[id] && t !== 6)) return;
      out.push({ id: Number(id), ed: String(rec.editorId || ""), t: t, x: dv.getFloat32(0, true), y: dv.getFloat32(4, true) });
    } catch (e) { }
  });
  if (out.length || !global.__rbFaunaLuoghiAvvisato) { global.__rbFaunaLuoghiAvvisato = true; log("[FAUNA] luoghi protetti dagli animali: " + out.length + " (marcatori tenuti di citta', paesi, insediamenti, forti, miniere, stalle, torri, fortezze, baracche, moli)"); }
  if (out.length) global.__rbFaunaLuoghi = out;   // vuoto = Skyrim.esm non ancora leggibile: si riprova la volta dopo
  return out;
}
function faunaLuogoVicino(x, y, d) { return faunaLuoghi().find(function (l) { return Math.hypot(x - l.x, y - l.y) < d; }) || null; }
function faunaFuoriDaiLuoghi() {   // ogni 5 s: un animale entrato in un luogo protetto torna al suo punto (solo se nessun giocatore e' a meno di 3000 da lui)
  try {
    const F = global.__rbFauna; if (!F || !F.actors) return;
    const pl = playersList(onlineUsers()).filter(function (p) { return !p.fake && p.world === 0x3c && p.pos; });
    Object.keys(F.actors).forEach(function (k) {
      const id = Number(k), sl = F.actors[k]; if (!sl || sl.campo || !faunaVivo(id)) return;   // i giganti hanno le loro regole
      let p = null; try { p = mp.get(id, "pos"); } catch (e) { } if (!p) return;
      const l = faunaLuogoVicino(p[0], p[1], FAUNA_LUOGHI_R); if (!l) return;
      if (pl.some(function (q) { return Math.hypot(q.pos[0] - p[0], q.pos[1] - p[1]) < 3000; })) return;
      try { mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x, sl.y, sl.z + 60], rot: [0, 0, Math.floor(Math.random() * 360)] }); log("[FAUNA] " + sl.sp + " entrato nel luogo " + (l.ed || l.id.toString(16)) + ": rimesso al suo punto"); } catch (e) { }
    });
  } catch (e) { log("[FAUNA] luoghi errore " + e); }
}
if (global.__rbFaunaLuoghiTimer) clearInterval(global.__rbFaunaLuoghiTimer);
global.__rbFaunaLuoghiTimer = setInterval(faunaFuoriDaiLuoghi, 5000);
const FAUNA_VER = 12;
function faunaCarica() {
  const F = global.__rbFauna;
  let pts = {}; try { pts = JSON.parse(_fs.readFileSync("terra-punti-v8.json", "utf8")); } catch (e) { log("[FAUNA] nessun file punti v8: " + e); }   // [gm_v29] 18/11/2026 v8 = v7 con 41 punti spostati: dentro il confine del gioco (BorderRegionSkyrim), lontani da caverne/rovine/tane, Riften neve solo sopra quota 14000   // [gm_v28] v7 = v6 con 2 punti spostati lontano dagli accampamenti dei giganti (volpe artica Riften 4, alce Riften 2)   // [gm_v27] v6 = punti su terreno percorribile (niente pareti o versanti da scalare), quote vere da Skyrim.esm, lontani da forti e luoghi sicuri
  if (F.ver !== FAUNA_VER) {   // [david 24/12/2026] 12 = scartati anche i punti vicino ai forti tolti dalla mappa (P-01); 11 = punti nei luoghi protetti scartati (S-06)   // cambio versione punti: via gli animali nati sui punti vecchi (quote sbagliate), si rifanno tutti
    Object.keys(F.actors).forEach(function (id) { try { mpDestroy(Number(id)); } catch (e) { } });
    F.actors = {}; F.slots = null; F.ver = FAUNA_VER; global.__rbFaunaLuoghi = null; try { (global.__rbGiganti && global.__rbGiganti.posti || []).forEach(function (sl) { sl.ids = []; }); } catch (e) { } log("[FAUNA] punti v8: animali vecchi rimossi, ricreo tutto");
  }
  const nuovo = !F.slots; if (!F.slots) F.slots = [];
  const gia = {}; F.slots.forEach(function (sl) { gia[sl.sp] = 1; });
  if (!nuovo && Object.keys(pts).every(function (sp) { return gia[sp] || !FAUNA_SPECIE[sp]; })) return F.slots;   // niente di nuovo
  Object.keys(pts).forEach(function (sp) {
    if (!FAUNA_SPECIE[sp] || (!nuovo && gia[sp])) return;
    ["Windhelm", "Riften"].forEach(function (fe) {
      (pts[sp][fe] || []).forEach(function (p, i) {
        const vicino = FORTS.filter(function (f) { return Math.hypot(p.x - f.cx, p.y - f.cy) < GREEN_R + (FAUNA_RAGGI[sp] || FAUNA_RAGGIO) + 1500; })[0];   // [gm_v27] sicurezza: mai un'area animale dentro la zona di guerra di un forte orco
        if (vicino) { log("[FAUNA] punto " + sp + "/" + fe + "/" + i + " SCARTATO: troppo vicino a " + vicino.name); return; }
        const luogo = faunaLuogoVicino(p.x, p.y, (FAUNA_RAGGI[sp] || FAUNA_RAGGIO) + FAUNA_LUOGHI_R);   // [david 9/12/2026] S-06
        if (luogo) { log("[FAUNA] punto " + sp + "/" + fe + "/" + i + " SCARTATO: la sua area arriva nel luogo " + (luogo.ed || luogo.id.toString(16))); return; }
        F.slots.push({ sp: sp, fe: fe, idx: i, x: p.x, y: p.y, z: p.z, m: p.m || null, n: FAUNA_BRANCO[sp] || 1, ids: [] }); });
    });
  });
  log("[FAUNA] punti caricati: " + F.slots.length);
  return F.slots;
}
function faunaVivo(id) { try { return global.__rbFauna.actors[id] && mp.get(id, "isDead") !== true; } catch (e) { return false; } }
function faunaNasci(sl, k) {
  const base = FAUNA_SPECIE[sl.sp];
  const id = mpPlace(base);
  const mem = sl.m && sl.m[k] ? sl.m[k] : { x: sl.x, y: sl.y, z: sl.z };   // ogni membro del branco ha il suo punto con la sua altezza vera (da Skyrim.esm)
  mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [mem.x, mem.y, mem.z + 60], rot: [0, 0, Math.floor(Math.random() * 360)] });
  mpSet(id, "private.rbEvoked", true); mpSet(id, "private.rbFauna", base);
  const f = FAUNA[base]; if (f) mpSet(id, "private.rbTitle", f.nome);
  global.__rbFauna.actors[id] = sl; sl.ids.push(id); global.__rbFauna.nasciti++;
  return id;
}
function faunaCiclo(motivo) {
  if (global.__rbMisuraOn && motivo !== 'comando') return 0;   // durante le misure in gioco non nascono animali
  const F = global.__rbFauna, slots = faunaCarica(); F.cicli++;
  const coda = []; let manc = 0;
  slots.forEach(function (sl) {
    sl.ids = sl.ids.filter(function (id) { if (faunaVivo(id)) return true; delete F.actors[id]; return false; });
    for (let k = sl.ids.length; k < sl.n; k++) { coda.push([sl, k]); manc++; }
  });
  log("[FAUNA] ciclo (" + motivo + "): punti " + slots.length + ", mancano " + manc);
  let i = 0;
  const t = setInterval(function () {   // pochi alla volta, per non appesantire il server
    for (let c = 0; c < 6 && i < coda.length; c++, i++) { try { if (coda[i][0].ids.length < coda[i][0].n) faunaNasci(coda[i][0], coda[i][1]); } catch (e) { log("[FAUNA] nascita errore " + e); } }
    if (i >= coda.length) clearInterval(t);
  }, 400);
  return manc;
}
global.__rbFaunaDeathReg = function (actorId) { const F = global.__rbFauna; if (F.actors[actorId]) { const sl = F.actors[actorId]; sl.ids = sl.ids.filter(function (x) { return x !== actorId; }); delete F.actors[actorId]; } };
(function () {
  const prev = global.__rbFortDeath;
  global.__rbFortDeath = function (a, k) { try { global.__rbFaunaDeathReg(a); } catch (e) { } if (prev) return prev(a, k); };
})();
// ai giocatori vicini: elenco degli animali con il loro punto-casa, cosi' il gioco li fa tornare a piedi se escono dall'area
function faunaInvia() {
  try {
    const F = global.__rbFauna; const ids = Object.keys(F.actors); if (!ids.length) return;
    const users = onlineUsers(); if (!users.length) return;
    playersList(users).forEach(function (p) {
      if (p.fake || p.world !== 0x3c) return;
      const list = [];
      ids.forEach(function (sid) {
        const sl = F.actors[sid]; if (!sl) return;
        if (Math.hypot(p.pos[0] - sl.x, p.pos[1] - sl.y) > 22000) return;
        list.push([Number(sid), sl.x, sl.y, sl.z, FAUNA_RAGGI[sl.sp] || FAUNA_RAGGIO, (global.__rbGiroProt ? 0 : (sl.ostile !== undefined ? sl.ostile : (FAUNA_OSTILI[sl.sp] || 0))), sl.aggro || null, sl.bersaglio !== undefined ? sl.bersaglio : null, sl.campo ? 1 : 0]);   // 8 = 1: creature degli accampamenti (calme finche' il server non dice di attaccare)   // [gm_v28] 6 = distanza d'attacco, 7 = bersaglio imposto (giganti)   // [gm_v28] ostile per singolo animale (giganti: dipende dall'area e da chi li colpisce)
      });
      const tp = {}; playersList(users).forEach(function (q) { if (!q.fake && q.world === 0x3c) tp[q.pid] = q.actor; });
      if (list.length) sendTo(p.user, { customPacketType: "rbFauna", list: list, tp: tp });
    });
  } catch (e) { log("[FAUNA] invio errore " + e); }
}
if (global.__rbFaunaTimer) clearInterval(global.__rbFaunaTimer);
global.__rbFaunaTimer = setInterval(function () { try { faunaCiclo("30 minuti"); } catch (e) { log("[FAUNA] errore ciclo " + e); } }, FAUNA_CICLO_MS);
if (global.__rbFaunaSend) clearInterval(global.__rbFaunaSend);
global.__rbFaunaSend = setInterval(faunaInvia, 3000);
if (!global.__rbFaunaBoot) { global.__rbFaunaBoot = true; setTimeout(function () { try { faunaCiclo("avvio"); } catch (e) { log("[FAUNA] errore avvio " + e); } }, 30000); }
// ================== ACCAMPAMENTI DEI GIGANTI [gm_v28] ==================
// Regole di Davide (15/11/2026): 4 accampamenti custom sulle montagne (2 Windhelm, 2 Riften), punti in giganti-punti.json.
// v2 (17/11/2026): punti e quote VERE da Skyrim.esm (comando "giganti esm"): ogni membro ha il suo posto in piano con la sua quota.
// Ogni accampamento: 2 giganti + 3 mammut (deciso il 17/11/2026, prima 3+4). Ogni ora e mezza si contano e rinascono SOLO quelli morti.
// Comportamento (IA di Skyrim + sistema rbFauna gia' nel client):
//  - finche' nessun giocatore entra nell'area (GIG_AREA dal centro) pascolano tranquilli (IA di Skyrim);
//  - appena un giocatore entra nell'area, i GIGANTI di quell'accampamento attaccano (tipo 2 = attacco a vista) e inseguono;
//  - i MAMMUT pascolano tranquilli finche' non vengono colpiti o un giocatore gli arriva entro 1500 (bestiame dei giganti);
//  - lore: i giganti hanno sensi poco sviluppati: se ne colpisci uno da lontano, gli altri lontani non se ne accorgono (si puo' attirarli uno alla volta);
//  - oltre il limite di inseguimento (~8000) tornano a piedi al loro posto e, arrivati, riprendono la vita PIENA (anti-abuso);
//  - chi viene colpito da lontano (freccia/incantesimo) lascia il bersaglio "piu' vicino" e reagisce come in Skyrim contro chi l'ha colpito;
//  - quando tutti i giocatori sono oltre il limite, l'accampamento torna tranquillo.
const GIG_SPECIE = { gigante: 0x00023AAE, mammut: 0x00023AB4 };
const GIG_RAGGIO = 7000;   // il client li riporta a casa oltre 7000 x 1,15 = ~8000 unita' (limite di inseguimento), rientrano sotto 7000 x 0,9
const GIG_AREA = 3500;     // area dell'accampamento: entrandoci si viene attaccati
const GIG_DISTANZA = 900;  // colpo da piu' lontano di cosi' = colpo a distanza (arco, incantesimo)
const GIG_MAMMUT_VICINO = 1500;   // i mammut reagiscono solo se colpiti o con un giocatore entro questa distanza (deciso il 17/11/2026)
const GIG_CICLO_MS = 90 * 60 * 1000;   // [g41] 18/11/2026: giganti e mammut rinascono ogni ora e mezza
const GIG_VER = 7;   // v3 (17/11/2026): 2 giganti + 3 mammut per accampamento
FAUNA_RAGGI.gigante = GIG_RAGGIO; FAUNA_RAGGI.mammut = GIG_RAGGIO;
global.__rbGiganti = global.__rbGiganti || { posti: null, nati: 0, cicli: 0, rientri: 0 };
global.__rbGigMam = global.__rbGigMam || {}; try { (global.__rbGiganti.posti || []).forEach(function (q) { if (q.sp === "mammut") q.ids.forEach(function (x) { global.__rbGigMam[x] = true; }); }); } catch (e) { }   // [g41]
function gigTerreno(x, y) {   // quota del terreno da Skyrim.esm (giganti-esm.json: celle attorno agli accampamenti)
  if (!global.__rbGigEsm) { try { global.__rbGigEsm = JSON.parse(_fs.readFileSync("giganti-esm.json", "utf8")).celle; } catch (e) { global.__rbGigEsm = {}; } }
  const gx = Math.floor(x / 4096), gy = Math.floor(y / 4096); let H = global.__rbGigEsm[gx + "," + gy];
  if (!H) { if (!global.__rbGigEsmT) { try { const T = JSON.parse(_fs.readFileSync("giganti-esm-tutto.json", "utf8")); global.__rbGigEsmT = T.celle || T; } catch (e) { global.__rbGigEsmT = {}; } } H = global.__rbGigEsmT[gx + "," + gy]; }
  if (!H) return null;
  const fx = (x - gx * 4096) / 128, fy = (y - gy * 4096) / 128, c0 = Math.min(Math.floor(fx), 31), r0 = Math.min(Math.floor(fy), 31), tx = fx - c0, ty = fy - r0;
  const h = function (r, c) { return H[r * 33 + c]; };
  return Math.round(h(r0, c0) * (1 - tx) * (1 - ty) + h(r0, c0 + 1) * tx * (1 - ty) + h(r0 + 1, c0) * (1 - tx) * ty + h(r0 + 1, c0 + 1) * tx * ty);
}
function gigCampi() {
  try { return JSON.parse(_fs.readFileSync("giganti-punti.json", "utf8")).campi || []; } catch (e) { log("[GIGANTI] nessun giganti-punti.json: " + e); return []; }
}
function gigPosti() {   // un "posto" per ogni membro, con la quota vera del suo punto (giganti-punti.json -> membri)
  const G = global.__rbGiganti;
  if (G.ver !== GIG_VER) {   // punti cambiati: via i giganti nati sui punti vecchi, si rifanno
    (G.posti || []).forEach(function (sl) { sl.ids.forEach(function (id) { try { delete global.__rbFauna.actors[id]; mpDestroy(id); } catch (e) { } }); });
    G.posti = null; G.ver = GIG_VER; log("[GIGANTI] punti v" + GIG_VER + " (quote vere da Skyrim.esm): giganti vecchi rimossi");
  }
  if (G.posti) return G.posti;
  G.posti = [];
  gigCampi().forEach(function (c) {
    const vicino = FORTS.filter(function (f) { return Math.hypot(c.x - f.cx, c.y - f.cy) < GREEN_R + GIG_RAGGIO * 1.15 + 1500; })[0];
    if (vicino) { log("[GIGANTI] accampamento " + c.id + " SCARTATO: troppo vicino a " + vicino.name); return; }
    (c.membri || []).forEach(function (m, k) {
      G.posti.push({ sp: m.sp, fe: c.feudo, campo: c.id, cx: c.x, cy: c.y, nomeCampo: c.nome, idx: k, x: m.x, y: m.y, z: m.z, n: 1, ids: [], fuori: {}, ostile: 0, colpiti: {} });
    });
  });
  log("[GIGANTI] accampamenti caricati: " + G.posti.length + " posti (" + gigCampi().length + " accampamenti)");
  return G.posti;
}
function gigNasci(sl) {
  const id = mpPlace(GIG_SPECIE[sl.sp]);
  mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x, sl.y, sl.z + 60], rot: [0, 0, Math.floor(Math.random() * 360)] });   // quota vera del terreno + 60
  mpSet(id, "private.rbEvoked", true);   // tolti a ogni riavvio del server e rifatti
  mpSet(id, "private.rbTitle", sl.sp === "gigante" ? "Gigante" : "Mammut");
  if (sl.sp === "gigante") mpSet(id, "private.rbGig", true);
  if (sl.sp === "mammut") { global.__rbGigMam = global.__rbGigMam || {}; global.__rbGigMam[id] = true; }   // [g41] per il loot (alla morte la fauna lo toglie dalle liste)
  try { setHp(id, 1); } catch (e) { }
  applyOrcHp(id, sl.sp);   // vita voluta: gigante 150, mammut 200 (barra piena)
  global.__rbFauna.actors[id] = sl; sl.ids.push(id); global.__rbGiganti.nati++;
  return id;
}
// ---------- FORZIERI DI RICOMPENSA [gm_v28] ----------
// 2 per accampamento (giganti-punti.json -> forzieri), proposta di team/david/db/spawn_rules.json (giant_camps.chests).
// Quando i giganti/mammut di un accampamento tornano in vita (ciclo di 1 ora e mezza) il contenuto dei suoi forzieri viene RIFATTO da capo: niente accumulo.
const GIG_FORZIERE_BASE = { fuoco: 0x000774C6, tesoro: 0x000774BF };   // TreasGiantChest / TreasGiantChestBoss (il contenuto di Skyrim viene sostituito)
const GIG_OGGETTI = { oro: 0xF, cheese: 0x669A3, zanna: 0x3AD6C, dito: 0x3AD64, pozioneCura: 0x3EADE, carne: 0x669A2, carneCotta: 0x722BD, pelleCervo: 0x3AD90, pellicciaLupo: 0x3AD74,
  gemme: [0x63B45, 0x63B46, 0x63B42, 0x63B44, 0x63B43], diamante: 0x63B47, lingottoAcciaio: 0x5ACE5, anelloArgento: 0x3B97C, pozioneFreddo: 0x39B8A };
function gigTiraForziere(tipo) {
  const O = GIG_OGGETTI, e = []; const add = function (id, n) { if (n > 0) e.push({ baseId: id, count: n }); }; const ch = function (p) { return Math.random() < p; };
  if (tipo === "fuoco") {
    add(O.cheese, 3); add(O.zanna, 2); add(O.dito, 2); add(O.oro, 250);
    if (ch(0.45)) add(O.pozioneCura, 2);
    if (ch(0.6)) add(ch(0.5) ? O.carne : O.carneCotta, 3);
    if (ch(0.4)) add(ch(0.5) ? O.pelleCervo : O.pellicciaLupo, 2);
  } else {
    add(O.oro, 400); add(O.gemme[Math.floor(Math.random() * O.gemme.length)], 1);
    if (ch(0.5)) add(O.gemme[Math.floor(Math.random() * O.gemme.length)], 1);
    if (ch(0.1)) add(O.diamante, 1);
    if (ch(0.4)) add(O.lingottoAcciaio, 3);
    if (ch(0.15)) add(O.anelloArgento, 1);
    if (ch(0.3)) add(O.pozioneFreddo, 1);
  }
  const m = {}; e.forEach(function (x) { m[x.baseId] = (m[x.baseId] || 0) + x.count; });
  return Object.keys(m).map(function (k) { return { baseId: Number(k), count: m[k] }; });
}
global.__rbGigForzieri = global.__rbGigForzieri || null;
// ---------- FORZIERI CHIUSI A CHIAVE [gm_v28] (deciso da Davide il 17/11/2026, contro power play e abusi) ----------
// Il reward si prende quando si ripulisce l'accampamento: i forzieri sono chiusi con una serratura MEDIA (Esperto/Adept, livello 50)
// e servono i grimaldelli. Appena un giocatore prova a scassinare, uno dei giganti vivi dell'accampamento lo prende come bersaglio.
// Ogni volta che i forzieri si riempiono, si richiudono. Il minigioco e' quello di Skyrim (client); il server non apre un forziere chiuso.
const GIG_SERRATURA = 50, GRIMALDELLO = 0x0000000A;
global.__rbGigChiusi = global.__rbGigChiusi || {};
function gigForziereDi(id) { const F = global.__rbGigForzieri || {}; const k = Object.keys(F).find(function (x) { return Number(F[x]) === Number(id); }); return k ? { k: k, campo: Number(k.split("_")[0]) } : null; }
function gigInviaForzieri() {
  try {
    const ids = Object.keys(global.__rbGigChiusi).map(Number); const tutti = Object.values(global.__rbGigForzieri || {}).map(Number);
    onlineUsers().forEach(function (u) { let extra = []; try { if (global.__rbDungChiusi) extra = global.__rbDungChiusi(u); } catch (e) { } sendTo(u, { customPacketType: "rbGigForzieri", chiusi: ids.concat(extra), tutti: tutti, lvl: GIG_SERRATURA }); });   // [gm_v30] + ceste/porte chiuse del dungeon per questo giocatore
  } catch (e) { }
}
if (global.__rbGigForzTimer) clearInterval(global.__rbGigForzTimer);
global.__rbGigForzTimer = setInterval(gigInviaForzieri, 4000);
(function () {   // pacchetti del client: tentativo di scasso e serratura aperta
  const prev = global.__rbCustomPacket;
  global.__rbCustomPacket = function (userId, raw) {
    let c = null; try { c = JSON.parse(raw); } catch (e) { }
    if (c && c.customPacketType === "rbGigScasso") { try { gigScasso(userId, Number(c.id)); } catch (e) { log("[GIGANTI] scasso errore " + e); } return; }
    if (c && c.customPacketType === "rbGigAperto") { try { gigAperto(userId, Number(c.id), Number(c.usati) || 0, c.aperto !== false); } catch (e) { log("[GIGANTI] apertura errore " + e); } return; }
    if (prev) return prev(userId, raw);
  };
})();
function gigScasso(userId, id) {
  const fz = gigForziereDi(id); if (!fz || !global.__rbGigChiusi[id]) return;
  global.__rbGigScassi = global.__rbGigScassi || {}; global.__rbGigScassi[id + ":" + userId] = Date.now();   // [g40] ricorda chi ha davvero aperto il minigioco
  const pid = profileOfUser(userId); let pp = null; try { pp = playersList([userId])[0].pos; } catch (e) { }
  const giganti = (global.__rbGiganti.posti || []).filter(function (sl) { return sl.campo === fz.campo && sl.sp === "gigante" && sl.ids.some(faunaVivo); });
  if (!giganti.length) { log("[GIGANTI] scasso forziere " + fz.k + " da " + pid + ": nessun gigante vivo, accampamento ripulito"); return; }
  giganti.sort(function (a, b) { const da = pp ? Math.hypot(a.x - pp[0], a.y - pp[1]) : 0, db = pp ? Math.hypot(b.x - pp[0], b.y - pp[1]) : 0; return da - db; });
  const sl = giganti[0], gid = sl.ids.find(faunaVivo);
  sl.colpiti[gid] = { pid: pid, t: Date.now() }; sl.allarme = true;
  log("[GIGANTI] scasso forziere " + fz.k + " da " + pid + ": il gigante " + Number(gid).toString(16) + " lo prende come bersaglio");
}
function gigAperto(userId, id, usati, aperto) {
  const fz = gigForziereDi(id); if (!fz) return;
  const pid = profileOfUser(userId), act = mp.getUserActor(userId);
  if (usati > 0) {   // grimaldelli rotti nel minigioco: tolti anche sul server (altrimenti tornerebbero)
    try { const inv = mp.get(act, "inventory"); const out = (inv.entries || []).map(function (e) { return e.baseId === GRIMALDELLO ? { baseId: e.baseId, count: Math.max(0, e.count - usati), worn: e.worn } : e; }).filter(function (e) { return e.count > 0; }); mpSet(act, "inventory", { entries: out }); } catch (e) { log("[GIGANTI] grimaldelli errore " + e); }
  }
  if (!aperto) { log("[GIGANTI] forziere " + fz.k + ": tentativo fallito di " + pid + " (grimaldelli rotti " + usati + ")"); return; }
  const t0 = (global.__rbGigScassi || {})[id + ":" + userId];
  if (global.__rbGigChiusi[id] && !(t0 && Date.now() - t0 < 600000)) { log("[GIGANTI] forziere " + fz.k + ": " + pid + " dice di averlo aperto SENZA aver fatto lo scasso: ignorato (resta chiuso)"); gigInviaForzieri(); return; }   // [g40] anti-abuso
  log("[GIGANTI] forziere " + fz.k + ": " + (global.__rbGigChiusi[id] ? "SCASSINATO" : "gia' aperto") + " da " + pid + " (grimaldelli rotti " + usati + ")");
  delete global.__rbGigChiusi[id]; gigInviaForzieri();
}

function gigAncoraRiserva(campo, escluso) {   // [david 9/12/2026] S-02: un oggetto dell'accampamento che esiste (l'altro forziere o un pezzo di decor) per spostare i forzieri con MoveTo
  const F = global.__rbGigForzieri || {}; let cand = [F[campo + "_fuoco"], F[campo + "_tesoro"]];
  try { const IDS = JSON.parse(_fs.readFileSync("giganti-decor-ids.json", "utf8")); cand = cand.concat(IDS[campo] || []); } catch (e) { }
  return cand.filter(function (x) { if (!x || Number(x) === Number(escluso)) return false; try { return !!mp.get(x, "pos"); } catch (e) { return false; } })[0] || null;
}
function gigForzieri(motivo, soloCampi) {   // [g41] soloCampi: rifa' il contenuto solo di questi campi (gli altri restano come sono)
  if (!global.__rbGigForzieri) { try { global.__rbGigForzieri = JSON.parse(_fs.readFileSync("giganti-forzieri.json", "utf8")); } catch (e) { global.__rbGigForzieri = {}; } }
  const F = global.__rbGigForzieri; let nuovi = 0, pieni = 0;
  gigCampi().forEach(function (c) {
    (c.forzieri || []).forEach(function (f) {
      const k = c.id + "_" + f.tipo; let id = F[k]; let appenaCreato = false;
      let pos0 = null; try { pos0 = id ? mp.get(id, "pos") : null; } catch (e) { pos0 = null; }
      if (id && !pos0) { log("[GIGANTI] forziere " + k + ": l'oggetto " + Number(id).toString(16) + " non esiste piu' (mondo nuovo o file vecchio): lo ricreo"); delete global.__rbGigChiusi[id]; delete F[k]; id = undefined; }   // [david 9/12/2026] S-02: forzieri che non comparivano
      const fuoriPosto = !pos0 || Math.hypot(pos0[0] - f.x, pos0[1] - f.y) > 50 || Math.abs(pos0[2] - (f.z + 5)) > 15;
      if (!pos0 || fuoriPosto) {
        // i riferimenti (non attori) non si spostano con mp.set: si usa Papyrus del server (PlaceAtMe sul gigante del campo, poi SetPosition)
        const forma = function (x) { let d = null; try { d = mp.getDescFromId(x); } catch (e) { } if (!d) d = x.toString(16) + ":Skyrim.esm"; return { type: "form", desc: d }; };
        try { if (id) mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(id), [false]); } catch (e) { }
        let ancora = (global.__rbGiganti.posti || []).filter(function (sl) { return sl.campo === c.id; }).map(function (sl) { return sl.ids.find(faunaVivo); }).filter(Boolean)[0];
        if (!ancora) ancora = gigAncoraRiserva(c.id, id);   // [david 9/12/2026] S-02: nessun gigante vivo (accampamento ripulito): ci si appoggia all'altro forziere o al decor del campo
        let nuovo = null;
        if (!id) { id = mpPlace(GIG_FORZIERE_BASE[f.tipo]); F[k] = id; nuovi++; appenaCreato = true; }   // forziere nuovo (mp.place), poi spostato con MoveTo
        if (!nuovo && id) {   // piano B: sposto il forziere gia' creato
          try { mp.callPapyrusFunction("method", "ObjectReference", "MoveTo", forma(id), [forma(ancora), f.x - (mp.get(ancora, "pos") || [0])[0], f.y - (mp.get(ancora, "pos") || [0, 0])[1], f.z + 5 - (mp.get(ancora, "pos") || [0, 0, 0])[2], true]); log("[GIGANTI] forziere " + k + ": MoveTo fatto"); } catch (e) { log("[GIGANTI] forziere " + k + " MoveTo fallito: " + e); }
          try { mp.callPapyrusFunction("method", "ObjectReference", "Enable", forma(id), [false]); } catch (e) { }
        }
        if (nuovo) {
          id = nuovo; F[k] = id; nuovi++;
          try { mp.callPapyrusFunction("method", "ObjectReference", "SetPosition", forma(id), [f.x, f.y, f.z + 5]); } catch (e) { log("[GIGANTI] forziere " + k + " SetPosition fallito: " + e); }
          try { mp.callPapyrusFunction("method", "ObjectReference", "SetAngle", forma(id), [0, 0, f.rot || 0]); } catch (e) { }
        }
      }
      try { if (id && mp.get(id, "isDisabled") === true) { mp.callPapyrusFunction("method", "ObjectReference", "Enable", { type: "form", desc: mp.getDescFromId(id) || (Number(id).toString(16) + ":Skyrim.esm") }, [false]); log("[GIGANTI] forziere " + k + " era spento: riacceso"); } } catch (e) { }   // [david 9/12/2026] S-02
      if (soloCampi && !soloCampi[c.id] && !appenaCreato) return;   // [david 9/12/2026] un forziere appena ricreato si riempie subito   // [g41] in questo campo non e' rinato nessuno: forziere lasciato com'e'
      global.__rbGigChiusi[id] = true;   // ogni riempimento lo richiude
      try { mpSet(id, "inventory", { entries: gigTiraForziere(f.tipo) }); pieni++; } catch (e) { log("[GIGANTI] forziere " + k + " errore riempimento " + e); }
    });
  });
  try { _fs.writeFileSync("giganti-forzieri.json", JSON.stringify(F)); } catch (e) { }
  log("[GIGANTI] forzieri (" + motivo + "): " + pieni + " riempiti, " + nuovi + " creati");
  gigInviaForzieri();
}
// ---------- DECOR DEGLI ACCAMPAMENTI [gm_v28] (17/11/2026: "gli accampamenti come in Skyrim") ----------
// Copia dell'accampamento di giganti di Skyrim (fuoco, pietre, pali con ossa, pelli, spiedi, fieno) messa al centro di ogni accampamento custom,
// con le quote adattate al terreno vero (giganti-decor.json, generato da Skyrim.esm). Si piazza una volta sola (id in giganti-decor-ids.json).
function gigDecor(rifai) {
  let D = {}; try { D = JSON.parse(_fs.readFileSync("giganti-decor.json", "utf8")); } catch (e) { log("[GIGANTI] nessun giganti-decor.json"); return; }
  let IDS = {}; try { IDS = JSON.parse(_fs.readFileSync("giganti-decor-ids.json", "utf8")); } catch (e) { }
  // [david 9/12/2026] S-03: quando cambia giganti-decor.json (es. quote corrette) il decor gia' piazzato si rifa' da solo, una volta (firma in giganti-decor-firma.txt)
  let firmaDecor = 0; try { const s = JSON.stringify(D); for (let i = 0; i < s.length; i++) firmaDecor = (firmaDecor * 31 + s.charCodeAt(i)) | 0; } catch (e) { }
  let firmaVecchia = null; try { firmaVecchia = String(_fs.readFileSync("giganti-decor-firma.txt", "utf8")).trim(); } catch (e) { }
  if (firmaVecchia !== String(firmaDecor) && !rifai) { rifai = true; log("[GIGANTI] decor cambiato (giganti-decor.json): lo rifaccio"); }
  const forma = function (x) { let d = null; try { d = mp.getDescFromId(x); } catch (e) { } if (!d) d = x.toString(16) + ":Skyrim.esm"; return { type: "form", desc: d }; };
  const F = global.__rbGigForzieri || {}; const coda = [];
  Object.keys(D).forEach(function (cid) {
    if (IDS[cid] && IDS[cid].length && !rifai) return;
    (IDS[cid] || []).forEach(function (id) { try { mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(id), [false]); } catch (e) { } });
    IDS[cid] = [];
    const ancora = F[cid + "_fuoco"]; if (!ancora) { log("[GIGANTI] decor campo " + cid + ": manca il forziere (ancora)"); return; }
    D[cid].forEach(function (e) { coda.push({ cid: cid, e: e, ancora: ancora }); });
  });
  if (!coda.length) return;
  let i = 0, ok = 0, err = 0;
  const t = setInterval(function () {
    for (let c = 0; c < 8 && i < coda.length; c++, i++) {
      const q = coda[i];
      try {
        const id = mpPlace(q.e.base); const ap = mp.get(q.ancora, "pos");
        mp.callPapyrusFunction("method", "ObjectReference", "MoveTo", forma(id), [forma(q.ancora), q.e.x - ap[0], q.e.y - ap[1], q.e.z - ap[2], false]);
        mp.callPapyrusFunction("method", "ObjectReference", "SetAngle", forma(id), [q.e.r[0] || 0, q.e.r[1] || 0, q.e.r[2] || 0]);
        IDS[q.cid].push(id); ok++;
      } catch (x) { err++; if (err < 5) log("[GIGANTI] decor " + q.e.ed + " errore " + x); }
    }
    if (i >= coda.length) { clearInterval(t); try { _fs.writeFileSync("giganti-decor-ids.json", JSON.stringify(IDS)); } catch (e) { } try { _fs.writeFileSync("giganti-decor-firma.txt", String(firmaDecor)); } catch (e) { } log("[GIGANTI] decor piazzato: " + ok + " oggetti, " + err + " errori"); }
  }, 250);
}
function gigCiclo(motivo) {
  try { faunaCarica(); } catch (e) { }   // prima la fauna (che al cambio versione rifa' tutto), poi i giganti
  const G = global.__rbGiganti, posti = gigPosti(); G.cicli++;
  const coda = [];
  posti.forEach(function (sl) {
    sl.ids = sl.ids.filter(function (id) { if (faunaVivo(id)) return true; delete global.__rbFauna.actors[id]; return false; });
    if (!sl.ids.length) coda.push(sl);
  });
  log("[GIGANTI] ciclo (" + motivo + "): posti " + posti.length + ", rinascono " + coda.length);
  const conForzieri = motivo !== "prova" && motivo.indexOf("prova") !== 0;
  // [g41] 18/11/2026: i forzieri di un accampamento si rifanno appena i suoi giganti/mammut tornano in vita (all'avvio del server: tutti)
  const campiRinati = {}; coda.forEach(function (sl) { campiRinati[sl.campo] = true; });
  const soloCampi = motivo === "avvio" ? null : campiRinati;   // i forzieri si rifanno (non nelle rinascite delle prove), DOPO le nascite (servono i giganti vivi per spostarli)
  let i = 0;
  const t = setInterval(function () {   // 2 alla volta: giganti e mammut sono pesanti
    for (let c = 0; c < 2 && i < coda.length; c++, i++) { try { gigNasci(coda[i]); } catch (e) { log("[GIGANTI] nascita errore " + e); } }
    if (i >= coda.length) { clearInterval(t); if (conForzieri) setTimeout(function () { try { gigForzieri(motivo, soloCampi); gigDecor(false); } catch (e) { log("[GIGANTI] forzieri errore " + e); } }, 1500); }
  }, 700);
  return coda.length;
}
// ogni 2 s: area d'attacco, colpiti da lontano, rientro a vita piena
function gigControlla() {
  try {
    const posti = global.__rbGiganti.posti || []; if (!posti.length) return;
    const users = onlineUsers();
    const pl = playersList(users).filter(function (p) { return (!p.fake || global.__rbGigProvaFake) && p.world === 0x3c && p.pos; });   // i giocatori finti contano solo durante "giganti prova"
    const now = Date.now(); const campi = {};
    posti.forEach(function (sl) { if (!campi[sl.campo]) campi[sl.campo] = { cx: sl.cx, cy: sl.cy, posti: [] }; campi[sl.campo].posti.push(sl); });
    Object.keys(campi).forEach(function (k) {
      const c = campi[k];
      const dentro = pl.some(function (p) { return Math.hypot(p.pos[0] - c.cx, p.pos[1] - c.cy) < GIG_AREA; });
      const vicini = pl.some(function (p) { return Math.hypot(p.pos[0] - c.cx, p.pos[1] - c.cy) < GIG_RAGGIO * 1.15 + 1500; });
      if (dentro && c.posti.some(function (sl) { return !sl.allarme; })) { c.posti.forEach(function (sl) { sl.allarme = true; }); log("[GIGANTI] campo " + k + ": giocatore nell'area, attaccano"); }
      if (!vicini) {   // nessun giocatore nei paraggi: chi e' rimasto lontano da casa (nessuno lo "guida") torna al suo posto, e tutti tornano a vita piena (anti-abuso)
        c.posti.forEach(function (sl) { (sl.ids || []).forEach(function (id) {
          if (!faunaVivo(id)) return; let ps = null; try { ps = mp.get(id, "pos"); } catch (e) { }
          if (ps && Math.hypot(ps[0] - sl.x, ps[1] - sl.y) > 1500) { try { mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x, sl.y, sl.z + 60], rot: [0, 0, sl.rz || 0] }); log("[GIGANTI] " + sl.sp + " del campo " + sl.campo + " rimasto lontano: rimesso al suo posto"); } catch (e) { } }
          let hp = 1; try { hp = getHp(id); } catch (e) { } if (hp !== null && hp < 0.999) { try { if (global.__rbHpScale[id]) global.__rbHpScale[id].ignora = Date.now() + 1500; setHp(id, 1); log("[GIGANTI] " + sl.sp + " del campo " + sl.campo + ": vita piena (nessun giocatore vicino)"); } catch (e) { } }
          if (sl.fuori) delete sl.fuori[id];
        }); });
      }
      if (!vicini && c.posti.some(function (sl) { return sl.allarme || sl.provocato; })) { c.posti.forEach(function (sl) { sl.allarme = false; sl.provocato = false; sl.colpiti = {}; }); log("[GIGANTI] campo " + k + ": nessun giocatore vicino, tornano tranquilli"); }
      c.posti.forEach(function (sl) {
        // colpito da lontano: reazione di Skyrim contro chi ha colpito (finche' l'arciere/mago resta entro il limite)
        let mira = false; sl.bersaglio = null;
        sl.colpiti = sl.colpiti || {}; sl.fuori = sl.fuori || {};
        Object.keys(sl.colpiti).forEach(function (id) {
          const r = sl.colpiti[id]; const p = pl.find(function (q) { return String(q.pid) === String(r.pid); });
          if (!p || Math.hypot(p.pos[0] - sl.x, p.pos[1] - sl.y) > GIG_RAGGIO * 1.15 || now - r.t > 60000) delete sl.colpiti[id]; else { mira = true; sl.bersaglio = r.pid; }
        });
        sl.aggro = sl.sp === "gigante" ? GIG_AREA + 1000 : 2500;   // giganti: attaccano chi e' dentro l'area anche se lontano dal gigante
        if (sl.sp === "mammut") {   // mammut: bestiame dei giganti, pacifici finche' non vengono colpiti o un giocatore gli arriva vicino (GIG_MAMMUT_VICINO)
          if (!sl.provocato) sl.ids.forEach(function (id) { let p = null; try { p = mp.get(id, "pos"); } catch (e) { } if (p && pl.some(function (q) { return Math.hypot(q.pos[0] - p[0], q.pos[1] - p[1]) < GIG_MAMMUT_VICINO; })) { sl.provocato = true; log("[GIGANTI] mammut del campo " + sl.campo + ": giocatore troppo vicino, attacca"); } });
          sl.ostile = (mira || sl.provocato) ? 2 : 0;
        } else sl.ostile = (mira || sl.allarme) ? 2 : 0;   // giganti: attaccano appena un giocatore entra nell'area; colpiti da lontano puntano chi li ha colpiti (campo bersaglio)
        sl.ids.forEach(function (id) {
          if (!faunaVivo(id)) return;
          let p = null; try { p = mp.get(id, "pos"); } catch (e) { } if (!p) return;
          const d = Math.hypot(p[0] - sl.x, p[1] - sl.y);
          if (d > GIG_RAGGIO * 1.15) { if (!sl.fuori[id]) log("[GIGANTI] " + sl.sp + " del campo " + sl.campo + " oltre il limite (" + Math.round(d) + "): torna indietro"); sl.fuori[id] = true; delete sl.colpiti[id]; }
          else if (sl.fuori[id] && d < GIG_RAGGIO * 0.9) { delete sl.fuori[id]; try { if (global.__rbHpScale[id]) global.__rbHpScale[id].ignora = Date.now() + 1500; setHp(id, 1); } catch (e) { } global.__rbGiganti.rientri++; log("[GIGANTI] " + sl.sp + " del campo " + sl.campo + " rientrato: vita piena"); }
        });
      });
    });
  } catch (e) { log("[GIGANTI] controllo errore " + e); }
}
// [david 9/12/2026] S-04: "Accampamento liberato". Quando muore l'ultima creatura di un accampamento, chi e' nei paraggi riceve il messaggio
// con distanza e direzione dei forzieri. Si riarma quando l'accampamento rinasce (ciclo di 1 ora e mezza).
const GIG_DIREZIONI = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ovest", "ovest", "nord-ovest"];
function gigLiberati() {
  try {
    const posti = global.__rbGiganti.posti || []; if (!posti.length) return;
    const S = global.__rbGigLiberi = global.__rbGigLiberi || {};
    const campi = {}; posti.forEach(function (sl) { const c = campi[sl.campo] || (campi[sl.campo] = { cx: sl.cx, cy: sl.cy, nome: sl.nomeCampo, vivi: 0 }); c.vivi += (sl.ids || []).filter(faunaVivo).length; });
    const pl = playersList(onlineUsers()).filter(function (p) { return !p.fake && p.world === 0x3c && p.pos; });
    Object.keys(campi).forEach(function (k) {
      const c = campi[k];
      if (c.vivi > 0) { S[k] = "vivo"; return; }
      if (S[k] !== "vivo") return;   // gia' annunciato, oppure mai visto vivo (avvio del server)
      S[k] = "libero";
      const F = global.__rbGigForzieri || {}; let fp = null; try { fp = mp.get(F[k + "_fuoco"] || F[k + "_tesoro"], "pos"); } catch (e) { }
      const vicini = pl.filter(function (p) { return Math.hypot(p.pos[0] - c.cx, p.pos[1] - c.cy) < GIG_RAGGIO * 1.15 + 1500; });
      vicini.forEach(function (p) {
        let testo = "ACCAMPAMENTO LIBERATO! " + (c.nome || "");
        if (fp) {
          const dx = fp[0] - p.pos[0], dy = fp[1] - p.pos[1], m = Math.round(Math.hypot(dx, dy) / 70);   // 70 unita' = circa 1 metro
          const dir = GIG_DIREZIONI[Math.round(((Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360) / 45) % 8];   // y = nord, x = est
          testo += m < 5 ? " - I forzieri sono qui accanto." : " - I forzieri sono a " + m + " m verso " + dir + ".";
        }
        if (p.user >= 0) sendTo(p.user, { customPacketType: "rbBanner", text: testo });
      });
      log("[GIGANTI] campo " + k + " liberato: messaggio a " + vicini.length + " giocatori");
    });
  } catch (e) { log("[GIGANTI] liberati errore " + e); }
}
if (global.__rbGigLiberiTimer) clearInterval(global.__rbGigLiberiTimer);
global.__rbGigLiberiTimer = setInterval(gigLiberati, 2000);
// chiamata dal pacchetto rbGodHit (colpo di un giocatore): se il colpo viene da lontano, quel gigante/mammut punta chi l'ha colpito
// loot del gigante (deciso da Davide il 17/11/2026): via la mazza, la zanna di horker e la pelle di mucca. Vale anche per i giganti evocati da console.
const GIG_LOOT_VIA = { CrGiantClub: 1, HorkerTusk: 1, CowHide: 1 };
global.__rbGigPulisci = function (actorId) {
  let mam = false; try { const slm = global.__rbFauna && global.__rbFauna.actors[actorId]; mam = !!(slm && slm.sp === "mammut" && slm.campo); } catch (e) { }
  if (!mam) mam = !!(global.__rbGigMam || {})[actorId];   // [g41] mammut degli accampamenti (registrati alla nascita)
  if (mam) {   // DeathItemMammoth: carne di mammut + zanna di mammut (+10% piccolo tesoro: qualche moneta)
    const iv = mp.get(actorId, "inventory") || { entries: [] }; const en = iv.entries || [];
    if (!en.some(function (e) { return e.baseId === 0x3AD6C; })) { en.push({ baseId: 0x669A4, count: 1 }); en.push({ baseId: 0x3AD6C, count: 1 }); if (Math.random() < 0.1) en.push({ baseId: 0xF, count: 1 + Math.floor(Math.random() * 9) }); log("[GIGANTI] loot " + actorId.toString(16) + ": aggiunto il bottino di Skyrim del mammut"); }
    const zn = 1 + Math.floor(Math.random() * 2); en.forEach(function (e) { if (e.baseId === 0x3AD6C) e.count = zn; });   // [g41] zanne di mammut: da 1 a 2
    mpSet(actorId, "inventory", { entries: en }); log("[GIGANTI] loot " + actorId.toString(16) + ": zanne di mammut " + zn);
    return;
  }
  let gig = false; try { gig = mp.get(actorId, "private.rbGig") === true || mp.get(actorId, "private.rbFauna") === GIG_SPECIE.gigante; } catch (e) { }
  if (!gig) return;
  const inv = mp.get(actorId, "inventory") || { entries: [] }; inv.entries = inv.entries || [];
  // se il server non ha messo il bottino di Skyrim (DeathItemGiant: sempre 1 dito del gigante + 3 tiri al 75% tra pelli/zanne) lo aggiungo io, senza mazza/pelle di vacca/zanna di horker
  if (!inv.entries.some(function (e) { return e.baseId === 0x3AD64; })) {
    const PARTI = [0x3AD52, 0x3AD90, 0x3AD93, 0x3AD74, 0x3AD8E, 0x3AD6C, 0x3AD75];   // pelle d'orso, di cervo, di cavallo, di lupo, di capra, zanna di mammut, pelle di lupo dei ghiacci
    const ag = function (b, n) { const e = inv.entries.find(function (x) { return x.baseId === b; }); if (e) e.count += n; else inv.entries.push({ baseId: b, count: n }); };
    ag(0x3AD64, 1); for (let i = 0; i < 3; i++) if (Math.random() < 0.75) ag(PARTI[Math.floor(Math.random() * PARTI.length)], 1);
    mpSet(actorId, "inventory", { entries: inv.entries }); log("[GIGANTI] loot " + actorId.toString(16) + ": aggiunto il bottino di Skyrim (dito + parti)");
  }
  const dn = 1 + Math.floor(Math.random() * 3); inv.entries.forEach(function (e) { if (e.baseId === 0x3AD64) e.count = dn; });   // [g41] dita di gigante: da 1 a 3
  mpSet(actorId, "inventory", { entries: inv.entries }); log("[GIGANTI] loot " + actorId.toString(16) + ": dita di gigante " + dn);
  const tolti = []; const out = inv.entries.filter(function (e) { let ed = ""; try { const rr = mp.lookupEspmRecordById(e.baseId); ed = rr && rr.record ? String(rr.record.editorId || "") : ""; } catch (x) { } if (GIG_LOOT_VIA[ed]) { tolti.push(ed); return false; } return true; });
  if (tolti.length) { mpSet(actorId, "inventory", { entries: out }); log("[GIGANTI] loot " + actorId.toString(16) + ": tolti " + tolti.join(", ")); }
};
global.__rbGigHit = function (userId, tid, src) {
  const sl = global.__rbFauna.actors[tid]; if (!sl || !GIG_SPECIE[sl.sp] || !sl.colpiti) return;
  let pa = null, pt = null; try { pa = playersList([userId])[0].pos; } catch (e) { } try { pt = mp.get(tid, "pos"); } catch (e) { } if (!pa || !pt) { log("[GIGANTI] colpo: posizione mancante"); return; }
  const d = Math.hypot(pa[0] - pt[0], pa[1] - pt[1]);
  let tipo = ""; try { const rr = mp.lookupEspmRecordById(Number(src)); tipo = rr && rr.record ? String(rr.record.type) : ""; } catch (e) { }
  if (sl.sp === "mammut" && !sl.provocato) { sl.provocato = true; log("[GIGANTI] mammut del campo " + sl.campo + " colpito: attacca"); }
  // ogni colpo (anche da vicino) fa puntare chi ha colpito per 60 s: cosi' una creatura attirata col pull non si "calma" a meta' combattimento.
  // Lore: i giganti hanno sensi poco sviluppati, gli altri lontani non se ne accorgono.
  gigColpitoDaLontano(sl, tid, profileOfUser(userId), d, tipo);
};
// pull: SOLO la creatura colpita reagisce (punta chi l'ha colpita); gli altri dell'accampamento non se ne accorgono (lore: sensi poco sviluppati)
function gigColpitoDaLontano(sl, tid, pid, d, tipo) {
  sl.colpiti[tid] = { pid: pid, t: Date.now() };
  if (sl.sp === "gigante") sl.allarme = true; else sl.provocato = true;
  log("[GIGANTI] " + sl.sp + " del campo " + sl.campo + " colpito da lontano (" + Math.round(d) + ", " + (tipo || "?") + ") dal giocatore " + pid + ": punta lui, gli altri non se ne accorgono");
}
// quando un gigante muore, dopo 5 secondi l'altro gigante del suo accampamento attacca se ci sono giocatori dentro l'area (deciso da Davide il 17/11/2026)
const GIG_VENDETTA_MS = 5000;
(function () {   // come la fauna: il gancio si rifa' a ogni caricamento (la catena di __rbFortDeath riparte da capo)
  const prevG = global.__rbFortDeath;
  global.__rbFortDeath = function (a, k) { try { if (global.__rbGigMorte) global.__rbGigMorte(a); } catch (e) { log("[GIGANTI] errore morte " + e); } if (prevG) return prevG(a, k); };
})();
global.__rbGigMorte = function (actorId) {
  const sl = global.__rbFauna.actors[actorId]; if (!sl || sl.sp !== "gigante" || !sl.campo) return;
  log("[GIGANTI] gigante del campo " + sl.campo + " ucciso: tra " + (GIG_VENDETTA_MS / 1000) + " s l'altro gigante attacca");
  setTimeout(function () {
    try {
      (global.__rbGiganti.posti || []).forEach(function (o) {
        if (o.campo !== sl.campo || o.sp !== "gigante" || o === sl || !o.ids.some(faunaVivo)) return;
        // attacca solo se c'e' ancora qualcuno DENTRO L'AREA dell'accampamento (cerchio pieno, GIG_AREA); fuori dall'area (anche se dentro il cerchio giallo) resta fermo (deciso il 17/11/2026)
        const users = onlineUsers(); const dentro = playersList(users).some(function (p) { return (!p.fake || global.__rbGigProvaFake) && p.world === 0x3c && p.pos && Math.hypot(p.pos[0] - o.cx, p.pos[1] - o.cy) < GIG_AREA; });
        if (!dentro) { log("[GIGANTI] campo " + o.campo + ": nessuno dentro l'area, l'altro gigante resta fermo"); return; }
        o.allarme = true; log("[GIGANTI] campo " + o.campo + ": l'altro gigante attacca (vendetta)");
      });
    } catch (e) { log("[GIGANTI] vendetta errore " + e); }
  }, GIG_VENDETTA_MS);
};
if (global.__rbGigTimer) clearInterval(global.__rbGigTimer);
global.__rbGigTimer = setInterval(function () { try { gigCiclo("ogni ora e mezza"); } catch (e) { log("[GIGANTI] errore ciclo " + e); } }, GIG_CICLO_MS);
if (global.__rbGigRientri) clearInterval(global.__rbGigRientri);
global.__rbGigRientri = setInterval(gigControlla, 2000);
if (!global.__rbGigBoot) { global.__rbGigBoot = true; setTimeout(function () { try { gigCiclo("avvio"); } catch (e) { log("[GIGANTI] errore avvio " + e); } }, 45000); }
else if (global.__rbGiganti.ver !== GIG_VER || global.__rbFauna.ver !== FAUNA_VER) setTimeout(function () { try { faunaCiclo("punti nuovi"); gigCiclo("punti nuovi"); } catch (e) { log("[GIGANTI] errore aggiornamento " + e); } }, 5000);
try { (global.__rbGiganti.posti || []).forEach(function (sl) { sl.ids.forEach(function (id) { if (faunaVivo(id) && !(global.__rbHpScale[id] && global.__rbHpScale[id].want === ORC_HP[sl.sp])) applyOrcHp(id, sl.sp); }); }); } catch (e) { log("[GIGANTI] vita: " + e); }   // giganti gia' vivi: nuova vita subito
global.__rbGigStato = function () {
  const per = {}; (global.__rbGiganti.posti || gigPosti()).forEach(function (sl) { const k = "campo " + sl.campo; per[k] = per[k] || { giganti: 0, mammut: 0, allarme: !!sl.allarme }; sl.ids.forEach(function (id) { if (faunaVivo(id)) per[k][sl.sp === "gigante" ? "giganti" : "mammut"]++; }); });
  return "GIGANTI vivi " + JSON.stringify(per) + " | nati " + global.__rbGiganti.nati + ", cicli " + global.__rbGiganti.cicli + ", rientri a vita piena " + global.__rbGiganti.rientri;
};
global.__rbGigCmd = function (parts) {   // [gm_v28] autotest: giganti stato | giganti ciclo | giganti sonda <hex>[,<hex>] | giganti scan <tipo> <da hex> <a hex>
  const op = parts[1];
  if (op === "stato") { atOut(global.__rbGigStato()); return; }
  if (op === "tp" || op === "tpforziere" || op === "colpisci" || op === "uccidi" || op === "guarda" || op === "ferisci") {   // [gm_v28] comandi per i TEST IN GIOCO col giocatore collegato
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; } const u = us[0], act = mp.getUserActor(u), pid = profileOfUser(u);
    const c = gigCampi().find(function (x) { return x.id === Number(parts[2]); }); if (!c) { atOut("campo non valido"); return; }
    const faccia = function (x, y, tx, ty) { return Math.atan2(tx - x, ty - y) * 180 / Math.PI; };
    if (op === "tp") {   // giganti tp <campo> <distanza> [direzione in gradi dal nord]
      const d = Number(parts[3]) || 0, a = (Number(parts[4]) || 90) * Math.PI / 180; const x = c.x + Math.sin(a) * d, y = c.y + Math.cos(a) * d;
      const z = gigTerreno(x, y); mpSet(act, "locationalData", { cellOrWorldDesc: WORLD, pos: [x, y, (z === null ? c.z : z) + 150], rot: [0, 0, faccia(x, y, c.x, c.y)] });
      atOut("TP campo " + c.id + " a " + d + " dal centro, terreno " + z); return;
    }
    if (op === "tpforziere") {   // giganti tpforziere <campo> <fuoco|tesoro>
      const f = (c.forzieri || []).find(function (x) { return x.tipo === (parts[3] || "fuoco"); }); const a = ((f.rot || 0) + 0) * Math.PI / 180;
      const x = f.x + Math.sin(a) * 110, y = f.y + Math.cos(a) * 110; const z = gigTerreno(x, y);
      mpSet(act, "locationalData", { cellOrWorldDesc: WORLD, pos: [x, y, (z === null ? f.z : z) + 60], rot: [0, 0, faccia(x, y, f.x, f.y)] });
      atOut("TP davanti al forziere " + c.id + "_" + f.tipo); return;
    }
    const sl = (global.__rbGiganti.posti || []).filter(function (q) { return q.campo === c.id && q.sp === (parts[3] || "gigante"); })[Number(parts[4]) || 0];
    const id = sl && sl.ids.find(faunaVivo); if (!id) { atOut("nessuna creatura viva"); return; }
    if (op === "colpisci") { let pa = null; try { pa = playersList([u])[0].pos; } catch (e) { } gigColpitoDaLontano(sl, id, pid, pa ? Math.hypot(pa[0] - sl.x, pa[1] - sl.y) : 0, "PROVA"); atOut("COLPITO (finto) " + sl.sp + " " + id.toString(16) + " dal giocatore " + pid); return; }
    if (op === "uccidi") { mpSet(id, "isDead", true); atOut("UCCISO " + sl.sp + " " + id.toString(16)); return; }
    if (op === "ferisci") { if (global.__rbHpScale[id]) global.__rbHpScale[id].ignora = Date.now() + 1500; setHp(id, Number(parts[5]) || 0.5); atOut("FERITO " + sl.sp + " " + id.toString(16) + " vita " + (Number(parts[5]) || 0.5)); return; }
    if (op === "guarda") { const p = mp.get(id, "pos"), pa = playersList([u])[0].pos; mpSet(act, "locationalData", { cellOrWorldDesc: WORLD, pos: pa, rot: [0, 0, faccia(pa[0], pa[1], p[0], p[1])] }); atOut("GUARDA " + sl.sp + " " + id.toString(16)); return; }
  }
  if (op === "vicino" || op === "svuota") {   // prova: elenca (vicino) o porta via (svuota) le creature del server entro R da x,y
    const x = Number(parts[2]), y = Number(parts[3]), R = Number(parts[4]) || 12000; const A = global.__rbFauna.actors; const out = [];
    Object.keys(A).forEach(function (k) { const id = Number(k); let ps = null; try { ps = mp.get(id, "pos"); } catch (e) { } if (!ps) return; const d = Math.hypot(ps[0] - x, ps[1] - y); if (d > R) return;
      out.push(A[k].sp + ":" + id.toString(16) + "@" + Math.round(d)); if (op === "svuota") { try { mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [ps[0], ps[1], -60000], rot: [0, 0, 0] }); } catch (e) { } } });
    atOut((op === "svuota" ? "SVUOTATE " : "VICINO ") + out.length + ": " + out.join(", ")); return;
  }
  if (op === "tpxy") {   // prova: giganti tpxy <x> <y> : porta il personaggio ff000000 in un punto qualsiasi (z dal terreno, se noto)
    const x = Number(parts[2]), y = Number(parts[3]); let z = null; try { z = gigTerreno(x, y); } catch (e) { }
    if (z === null || z === undefined) z = Number(parts[4]) || 0;
    mpSet(0xff000000, "locationalData", { cellOrWorldDesc: WORLD, pos: [x, y, z + 150], rot: [0, 0, 0] }); atOut("TPXY " + x + "," + y + " z " + z); return;
  }
  if (op === "tpattore") {   // prova: giganti tpattore <hex attore> <campo> <distanza> : sposta un personaggio anche se il giocatore e' scollegato (rientrera' li')
    const c = gigCampi().find(function (x) { return x.id === Number(parts[3]); }); const d = Number(parts[4]) || 4000; if (!c) { atOut("campo?"); return; }
    const x = c.x + d, y = c.y; const z = gigTerreno(x, y);
    mpSet(parseInt(parts[2], 16), "locationalData", { cellOrWorldDesc: WORLD, pos: [x, y, (z === null ? c.z : z) + 100], rot: [0, 0, -90] }); atOut("TPATTORE " + parts[2] + " -> campo " + c.id + " a " + d); return;
  }
  if (op === "scassina") {   // prova: simula un minigioco riuscito sul forziere <hex> con <n> grimaldelli rotti (come il pacchetto rbGigAperto del client)
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    if (parts[4] !== "senza") gigScasso(us[0], parseInt(parts[2], 16));   // "senza" = prova dell'anti-abuso (aperto senza minigioco)
    gigAperto(us[0], parseInt(parts[2], 16), Number(parts[3]) || 0, true); atOut("SCASSINATO (prova) " + parts[2] + ": chiuso ora? " + !!(global.__rbGigChiusi || {})[parseInt(parts[2], 16)]); return;
  }
  if (op === "inv") {   // giganti inv <hex>: inventario di un cadavere o forziere + stato serratura
    const id = parseInt(parts[2], 16); let inv = null, lk = null; try { inv = mp.get(id, "inventory"); } catch (e) { } try { lk = (global.__rbGigChiusi || {})[id] ? "CHIUSO" : "aperto"; } catch (e) { }
    atOut("INV " + id.toString(16) + " [" + lk + "]: " + ((inv && inv.entries) || []).map(function (e) { let ed = ""; try { const r = mp.lookupEspmRecordById(e.baseId); ed = r && r.record ? r.record.editorId : ""; } catch (x) { } return e.baseId.toString(16) + (ed ? "(" + ed + ")" : "") + "x" + e.count; }).join(", ")); return;
  }
  if (op === "dai") {   // giganti dai <hex> <n>: da' oggetti al giocatore collegato (prove: grimaldelli = a)
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; } const act = mp.getUserActor(us[0]);
    const b = parseInt(parts[2], 16), n = Number(parts[3]) || 1; const inv = mp.get(act, "inventory") || { entries: [] }; const out = (inv.entries || []).slice(); const e = out.find(function (x) { return x.baseId === b; });
    if (e) e.count += n; else out.push({ baseId: b, count: n }); mpSet(act, "inventory", { entries: out }); atOut("DATI " + n + " x " + b.toString(16)); return;
  }
  if (op === "stato2") {   // posizione VERA (simulata dal gioco) di ogni gigante/mammut rispetto al terreno di Skyrim.esm
    const us = onlineUsers(); let pa = null, hpP = null; if (us.length) { try { const pl0 = playersList(us).find(function (q) { return !q.fake; }); pa = pl0 && pl0.pos; hpP = getHp(mp.getUserActor(us[0])); } catch (e) { } }
    atOut("posti " + (global.__rbGiganti.posti || []).length + ", vivi " + (global.__rbGiganti.posti || []).filter(function (q) { return q.ids.some(faunaVivo); }).length);
    atOut("GIOCATORE pos " + JSON.stringify(pa && pa.map(Math.round)) + " vita " + hpP + (pa ? " terreno " + gigTerreno(pa[0], pa[1]) : ""));
    (global.__rbGiganti.posti || []).filter(function (q) { return !parts[2] || q.campo === Number(parts[2]); }).forEach(function (q) {
      q.ids.forEach(function (id) { if (!faunaVivo(id)) return; const p = mp.get(id, "pos"); const t = gigTerreno(p[0], p[1]);
        atOut("  campo " + q.campo + " " + q.sp + " " + id.toString(16) + " pos " + p.map(Math.round).join(",") + " terreno " + t + " dz " + (t === null ? "?" : Math.round(p[2] - t)) + " da casa " + Math.round(Math.hypot(p[0] - q.x, p[1] - q.y)) + (pa ? " dal giocatore " + Math.round(Math.hypot(p[0] - pa[0], p[1] - pa[1])) : "") + " vita " + (getHp(id) || 0).toFixed(2) + " ostile " + q.ostile + (q.bersaglio ? " bersaglio " + q.bersaglio : "") + (q.allarme ? " ALLARME" : "") + (q.provocato ? " PROVOCATO" : "") + (q.fuori[id] ? " FUORI" : "")); });
    });
    return;
  }
  if (op === "decorsolo") {   // prova: accende solo il decor delle basi indicate (hex separati da virgola), spegne il resto
    let IDS = {}, D = {}; try { IDS = JSON.parse(_fs.readFileSync("giganti-decor-ids.json", "utf8")); D = JSON.parse(_fs.readFileSync("giganti-decor.json", "utf8")); } catch (e) { }
    const vuoi = String(parts[2] || "").split(",").map(function (h) { return parseInt(h, 16); }); let on = 0, off = 0;
    Object.keys(IDS).forEach(function (k) { IDS[k].forEach(function (id, j) { const b = D[k] && D[k][j] ? D[k][j].base : -1; const acc = vuoi.indexOf(b) >= 0; try { mp.callPapyrusFunction("method", "ObjectReference", acc ? "Enable" : "Disable", { type: "form", desc: mp.getDescFromId(id) }, [false]); acc ? on++ : off++; } catch (e) { } }); });
    atOut("DECOR solo " + parts[2] + ": accesi " + on + ", spenti " + off); return;
  }
  if (op === "decorspegni" || op === "decoraccendi") {   // prova: spegne/riaccende tutto il decor degli accampamenti
    let IDS = {}; try { IDS = JSON.parse(_fs.readFileSync("giganti-decor-ids.json", "utf8")); } catch (e) { }
    const fn = op === "decorspegni" ? "Disable" : "Enable"; let n = 0;
    Object.keys(IDS).forEach(function (k) { if (parts[2] && String(parts[2]) !== String(k)) return; IDS[k].forEach(function (id) { try { mp.callPapyrusFunction("method", "ObjectReference", fn, { type: "form", desc: mp.getDescFromId(id) }, [false]); n++; } catch (e) { } }); });
    atOut("DECOR " + fn + ": " + n); return;
  }
  if (op === "decorpiazza") { gigForzieri("comando"); gigDecor(parts[2] === "rifai"); atOut("DECOR: piazzamento avviato (vedi log [GIGANTI] decor)"); return; }
  if (op === "forzieri") {   // giganti forzieri: crea/riempie subito i forzieri e dice cosa c'e' dentro
    gigForzieri("comando"); const F = global.__rbGigForzieri || {};
    Object.keys(F).forEach(function (k) { let inv = null, pos = null; try { inv = mp.get(F[k], "inventory"); pos = mp.get(F[k], "pos"); } catch (e) { } atOut("FORZIERE " + k + " id " + Number(F[k]).toString(16) + " pos " + JSON.stringify(pos && pos.map(Math.round)) + ": " + JSON.stringify((inv && inv.entries || []).map(function (e) { return e.baseId.toString(16) + "x" + e.count; }))); });
    return;
  }
  if (op === "ciclo") { atOut("GIGANTI: rinascono " + gigCiclo("autotest")); return; }
  if (op === "sonda") {
    String(parts[2] || "").split(",").forEach(function (h) {
      try {
        const rr = mp.lookupEspmRecordById(parseInt(h, 16)); if (!rr) { atOut("SONDA " + h + ": nulla"); return; }
        const r = rr.record; const o = { keys: Object.keys(rr) };
        Object.keys(rr).forEach(function (k) { if (k !== "record") { try { o[k] = JSON.stringify(rr[k]).slice(0, 300); } catch (e) { } } });
        if (r) { o.recKeys = Object.keys(r); o.type = r.type; o.ed = r.editorId; o.id = r.id; o.flags = r.flags; o.fields = (r.fields || []).map(function (f) { if (f.type === "DATA" && f.data && f.data.length === 24) { try { const b = Buffer.from(f.data); return "POS[" + [0, 4, 8].map(function (i) { return Math.round(b.readFloatLE(i)); }).join(",") + "]"; } catch (e) { } } return f.type + ":" + (f.data ? f.data.length : 0) + (f.data && f.data.length <= 16 ? "[" + Array.prototype.slice.call(f.data).join(",") + "]" : ""); }); }
        atOut("SONDA " + h + ": " + JSON.stringify(o));
      } catch (e) { atOut("SONDA " + h + " errore " + e); }
    });
    return;
  }
  if (op === "dati") {   // giganti dati <hex>,<hex>: campi grezzi dei record (per calcolare vita e danni) -> giganti-dati.json
    const out = {}; let zlib = null; try { zlib = require("zlib"); } catch (e) { }
    String(parts[2] || "").split(",").forEach(function (h) {
      try { const rr = mp.lookupEspmRecordById(parseInt(h, 16)); const r = rr && rr.record; if (!r) { out[h] = null; return; }
        out[h] = { type: r.type, ed: r.editorId, flags: r.flags, fields: (r.fields || []).filter(function (f) { return f.data && f.data.length <= 400; }).map(function (f) { return [f.type, Array.prototype.slice.call(f.data)]; }) };
      } catch (e) { out[h] = "errore " + e; }
    });
    _fs.writeFileSync("giganti-dati.json", JSON.stringify(out)); atOut("DATI: " + Object.keys(out).length + " record -> giganti-dati.json"); return;
  }
  if (op === "prova") {   // [gm_v28] TEST COMPLETO lato server: nascita, loot, rinascita, area d'attacco, limite e vita piena
    const posti = gigPosti(); const W = function (ms, f) { setTimeout(function () { try { f(); } catch (e) { atOut("PROVA errore " + e); } }, ms); };
    const nome = function (b) { try { const rr = mp.lookupEspmRecordById(b); const r = rr && rr.record; if (!r) return b.toString(16); const fu = (r.fields || []).find(function (f) { return f.type === "FULL"; }); return String(r.type) + " " + String(r.editorId || b.toString(16)); } catch (e) { return b.toString(16); } };
    atOut("===== PROVA GIGANTI =====");
    // 1) nascita
    const perCampo = {}; let errPos = 0, tot = 0;
    posti.forEach(function (sl) { const k = sl.campo; perCampo[k] = perCampo[k] || { gigante: 0, mammut: 0 }; sl.ids.forEach(function (id) { if (!faunaVivo(id)) return; perCampo[k][sl.sp]++; tot++; const p = mp.get(id, "pos"); const d = Math.hypot(p[0] - sl.x, p[1] - sl.y), dz = p[2] - sl.z; if (d > 50 || dz < 0 || dz > 300) { errPos++; atOut("  posizione strana " + sl.sp + " campo " + k + ": distanza " + Math.round(d) + ", quota +" + Math.round(dz)); } }); });
    Object.keys(perCampo).forEach(function (k) { const c = perCampo[k]; atCheck({ checks: [] }, "campo " + k + ": 2 giganti + 3 mammut vivi", c.gigante === 2 && c.mammut === 3, JSON.stringify(c)); });
    let okHp = 0, nHp = 0; posti.forEach(function (sl) { sl.ids.forEach(function (id) { if (!faunaVivo(id)) return; nHp++; const sc = global.__rbHpScale[id]; if (sc && sc.want === ORC_HP[sl.sp]) okHp++; }); });
    atCheck({ checks: [] }, "vita: gigante 200, mammut 250 (barra piena)", okHp === nHp, okHp + "/" + nHp);
    atCheck({ checks: [] }, "posizioni e quote dei " + tot + " (sul terreno vero, +60)", errPos === 0, errPos + " strani");
    // 2) loot: 6 giganti e 6 mammut di prova uccisi in un posto isolato (campo 2 + 3000 a sud)
    const c2 = gigCampi().find(function (c) { return c.id === 2; }); const prova = [];
    for (let i = 0; i < 12; i++) { const sp = i < 6 ? "gigante" : "mammut"; const id = mpPlace(GIG_SPECIE[sp]); mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [c2.x + (i % 6) * 300 - 750, c2.y - 3000 - (i < 6 ? 0 : 400), c2.z + 400], rot: [0, 0, 0] }); mpSet(id, "private.rbEvoked", true); if (sp === "gigante") mpSet(id, "private.rbGig", true); prova.push({ id: id, sp: sp }); }
    W(1500, function () { prova.forEach(function (t) { mpSet(t.id, "isDead", true); }); atOut("  uccisi 12 di prova (6 giganti, 6 mammut), leggo il loot..."); });
    W(4000, function () {
      const agg = { gigante: {}, mammut: {} }; let magici = 0;
      prova.forEach(function (t) {
        let inv = null; try { inv = mp.get(t.id, "inventory"); } catch (e) { }
        const L = (inv && inv.entries || []).map(function (e) { const n = nome(e.baseId); agg[t.sp][n] = (agg[t.sp][n] || 0) + 1; if (/ENCH|SoulGem|Staff|Scroll/i.test(n)) magici++; return n + " x" + e.count; });
        atOut("  loot " + t.sp + " " + t.id.toString(16) + ": " + (L.join(", ") || "VUOTO"));
      });
      ["gigante", "mammut"].forEach(function (sp) { atOut("  RIEPILOGO " + sp + " (su 6): " + Object.keys(agg[sp]).map(function (k) { return k + " " + agg[sp][k] + "/6"; }).join(" | ")); });
      atCheck({ checks: [] }, "loot gigante: Dito di gigante sempre", Object.keys(agg.gigante).some(function (k) { return /GiantToe/i.test(k) && agg.gigante[k] === 6; }));
      atCheck({ checks: [] }, "loot mammut: zanna sempre", Object.keys(agg.mammut).some(function (k) { return /MammothTusk/i.test(k) && agg.mammut[k] === 6; }));
      atCheck({ checks: [] }, "nessun oggetto magico nel loot", magici === 0, magici + " trovati");
      atCheck({ checks: [] }, "loot gigante senza mazza, zanna di horker e pelle di mucca", !Object.keys(agg.gigante).some(function (k) { return /CrGiantClub|HorkerTusk|CowHide/.test(k); }));
      prova.forEach(function (t) { try { mpDestroy(t.id); } catch (e) { } });
    });
    // 3) rinascita: uccido i 5 del campo 1, poi ciclo orario anticipato: devono rinascere SOLO quei 5
    W(5000, function () {
      const c1 = posti.filter(function (sl) { return sl.campo === 1; }); let k = 0;
      c1.forEach(function (sl) { sl.ids.forEach(function (id) { if (faunaVivo(id)) { mpSet(id, "isDead", true); k++; } }); });
      atOut("  uccisi " + k + " del campo 1 (simulo dei giocatori)");
      W(2500, function () { const n = gigCiclo("prova"); atCheck({ checks: [] }, "rinascita oraria: rinascono solo i morti (5)", n === 5, "rinascono " + n); });
      W(9000, function () { let v = 0; c1.forEach(function (sl) { sl.ids.forEach(function (id) { if (faunaVivo(id)) v++; }); }); atCheck({ checks: [] }, "campo 1 di nuovo pieno", v === 5, v + " vivi"); });
    });
    // 4) area d'attacco con un giocatore finto al campo 3
    const c3 = gigCampi().find(function (c) { return c.id === 3; }); const sl3 = posti.find(function (sl) { return sl.campo === 3 && sl.sp === "gigante"; });
    const finto = function (d) { global.__rbFakePlayers = global.__rbFakePlayers || {}; global.__rbFakePlayers.gigprova = { t: Date.now(), world: 0x3c, pos: [c3.x + d, c3.y, c3.z] }; };
    W(16000, function () { global.__rbGigProvaFake = true; finto(5000); });
    W(19000, function () { atCheck({ checks: [] }, "giocatore a 5000 dal centro (fuori area): tranquilli", !sl3.allarme && sl3.ostile === 0, "ostile " + sl3.ostile); finto(3000); });
    W(22000, function () { atCheck({ checks: [] }, "giocatore a 3000 (dentro area): i giganti attaccano (tipo 2)", sl3.allarme && sl3.ostile === 2, "ostile " + sl3.ostile);
      const mm = posti.filter(function (sl) { return sl.campo === 3 && sl.sp === "mammut"; }); atCheck({ checks: [] }, "giocatore a 3000: i mammut restano pacifici", mm.every(function (sl) { return sl.ostile === 0; }), mm.map(function (sl) { return sl.ostile; }).join(","));
      const m0 = mm[0]; const L0 = Math.hypot(m0.x - m0.cx, m0.y - m0.cy); global.__rbFakePlayers.gigprova.pos = [m0.x + (m0.x - m0.cx) / L0 * 900, m0.y + (m0.y - m0.cy) / L0 * 900, m0.z]; });
    W(24400, function () { const mm = posti.filter(function (sl) { return sl.campo === 3 && sl.sp === "mammut"; }); atCheck({ checks: [] }, "giocatore a 900 da un mammut (verso l'esterno): quel mammut attacca, gli altri no", mm[0].ostile === 2 && mm.slice(1).every(function (sl) { return sl.ostile === 0; }), mm.map(function (sl) { return sl.ostile; }).join(",")); finto(6000); });
    W(25000, function () { atCheck({ checks: [] }, "giocatore a 6000 (fuggito, entro il limite): continuano", sl3.allarme && sl3.ostile === 2, "ostile " + sl3.ostile); finto(11000); });
    W(28000, function () { atCheck({ checks: [] }, "giocatore a 11000 (oltre il limite): tornano tranquilli", !sl3.allarme && sl3.ostile === 0, "ostile " + sl3.ostile); delete global.__rbFakePlayers.gigprova; global.__rbGigProvaFake = false; });
    // 5) limite di inseguimento e vita piena: porto un gigante del campo 4 a 9000 dal suo posto con vita al 30%, poi lo riporto a casa
    const sl4 = posti.find(function (sl) { return sl.campo === 4 && sl.sp === "gigante"; }); const g4 = sl4 && sl4.ids.find(faunaVivo);
    W(30000, function () { if (!g4) { atOut("  nessun gigante vivo al campo 4"); return; } mpSet(g4, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl4.x + 9000, sl4.y, sl4.z + 2000], rot: [0, 0, 0] }); if (global.__rbHpScale[g4]) global.__rbHpScale[g4].ignora = Date.now() + 1500; setHp(g4, 0.3); });
    W(33500, function () { if (g4) atCheck({ checks: [] }, "gigante oltre il limite (9000): segnato come 'torna indietro'", !!sl4.fuori[g4]); if (g4) mpSet(g4, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl4.x, sl4.y, sl4.z + 60], rot: [0, 0, 0] }); });
    W(37000, function () { if (g4) atCheck({ checks: [] }, "rientrato al suo posto: vita piena", Math.abs((getHp(g4) || 0) - 1) < 0.01 && !sl4.fuori[g4], "vita " + getHp(g4)); });
    // 6) vendetta: muore un gigante del campo 2; dopo 5 s l'altro attacca SOLO se un giocatore e' ancora dentro il cerchio giallo (~8000)
    const c2b = gigCampi().find(function (c) { return c.id === 2; }); const g2 = posti.filter(function (sl) { return sl.campo === 2 && sl.sp === "gigante"; });
    const finto2 = function (d) { global.__rbGigProvaFake = true; global.__rbFakePlayers = global.__rbFakePlayers || {}; global.__rbFakePlayers.gigprova = { t: Date.now(), world: 0x3c, pos: [c2b.x + d, c2b.y, c2b.z] }; };
    W(38000, function () { finto2(6000); });
    W(40000, function () { const v = g2[0].ids.find(faunaVivo); if (v) mpSet(v, "isDead", true); });
    W(46000, function () { atCheck({ checks: [] }, "gigante ucciso, giocatore a 6000 (fuori dall'area): l'altro NON attacca", !g2[1].allarme, "ostile " + g2[1].ostile); gigCiclo("prova vendetta"); });
    W(52000, function () { finto2(6000); });
    W(54000, function () { atCheck({ checks: [] }, "campo 2 tranquillo con il giocatore a 6000 (fuori area)", !g2[1].allarme); const v = g2[0].ids.find(faunaVivo); if (v) mpSet(v, "isDead", true); finto2(2500); });
    W(57000, function () { atCheck({ checks: [] }, "giocatore entrato nell'area: l'altro gigante attacca (regola dell'area)", g2[1].allarme); });
    W(60500, function () { atCheck({ checks: [] }, "5 s dopo la morte, giocatore dentro l'area: l'altro gigante attacca", g2[1].allarme && g2[1].ostile === 2, "ostile " + g2[1].ostile); finto2(11000); gigCiclo("prova pull"); });
    // 7) pull: giocatore a 6000 dal campo 4 (fuori area) colpisce con l'arco UN gigante: solo quello lo punta, gli altri restano tranquilli
    const c4 = gigCampi().find(function (c) { return c.id === 4; }); const p4 = posti.filter(function (sl) { return sl.campo === 4; });
    W(66000, function () { global.__rbFakePlayers.gigprova = { t: Date.now(), world: 0x3c, pos: [c4.x + 6000, c4.y, c4.z] }; });
    W(68000, function () { const gA = p4.find(function (sl) { return sl.sp === "gigante"; }); const id = gA.ids.find(faunaVivo); gigColpitoDaLontano(gA, id, "gigprova", 6000, "WEAP"); });
    W(71000, function () { const gs = p4.filter(function (sl) { return sl.sp === "gigante"; }), ms = p4.filter(function (sl) { return sl.sp === "mammut"; });
      atCheck({ checks: [] }, "pull: il gigante colpito punta l'arciere (bersaglio imposto)", gs[0].allarme && String(gs[0].bersaglio) === "gigprova" && gs[0].ostile === 2, "ostile " + gs[0].ostile + ", bersaglio " + gs[0].bersaglio);
      atCheck({ checks: [] }, "pull: l'altro gigante non se ne accorge", !gs[1].allarme && gs[1].ostile === 0, "ostile " + gs[1].ostile);
      atCheck({ checks: [] }, "pull: i mammut non se ne accorgono", ms.every(function (sl) { return sl.ostile === 0; }), ms.map(function (sl) { return sl.ostile; }).join(","));
      delete global.__rbFakePlayers.gigprova; global.__rbGigProvaFake = false; gigCiclo("fine prova"); atOut("===== FINE PROVA GIGANTI ====="); });
    return;
  }
  if (op === "decor") {   // giganti decor <x> <y> <raggio>: tutti i riferimenti (REFR) di Skyrim.esm attorno a un accampamento di Skyrim -> giganti-decor-sorgente.json
    const cx = Number(parts[2]), cy = Number(parts[3]), R = Number(parts[4]) || 2500; const t0 = Date.now();
    let zlib = null; try { zlib = require("zlib"); } catch (e) { }
    const want = {}; for (let gx = Math.floor((cx - R) / 4096); gx <= Math.floor((cx + R) / 4096); gx++) for (let gy = Math.floor((cy - R) / 4096); gy <= Math.floor((cy + R) / 4096); gy++) want[gx + "," + gy] = 1;
    let path = null; try { path = JSON.parse(_fs.readFileSync("server-settings.json", "utf8")).loadOrder[0]; } catch (e) { }
    const fd = _fs.openSync(path, "r"); const hb = Buffer.alloc(24);
    const rd = function (pos, n) { const b = Buffer.alloc(n); _fs.readSync(fd, b, 0, n, pos); return b; };
    const recData = function (pos, h) { let d = rd(pos + 24, h.size); if (h.flags & 0x40000) d = zlib.inflateSync(d.slice(4)); return d; };
    const hdr = function (pos) { _fs.readSync(fd, hb, 0, 24, pos); return { tag: hb.toString("latin1", 0, 4), size: hb.readUInt32LE(4), a: hb.readUInt32LE(8), b: hb.readInt32LE(12), flags: hb.readUInt32LE(8), id: hb.readUInt32LE(12) }; };
    const out = []; let cur = null;
    const walk = function (pos, end, depth) {
      while (pos < end) {
        const h = hdr(pos);
        if (h.tag === "GRUP") {
          const gtype = h.b, label = h.a, gend = pos + h.size; let enter = false;
          if (depth === 0) enter = hb.toString("latin1", 8, 12) === "WRLD"; else if (gtype === 1) enter = label === 0x3c; else if (gtype === 4 || gtype === 5) enter = true; else if (gtype === 6 || gtype === 8 || gtype === 9) enter = !!(cur && want[cur]);
          if (enter) walk(pos + 24, gend, depth + 1); pos = gend; continue;
        }
        if (h.tag === "CELL" && depth >= 2) { cur = null; try { const d = recData(pos, h); let o = 0; while (o < d.length) { const ft = d.toString("latin1", o, o + 4), fs = d.readUInt16LE(o + 6 - 2); if (ft === "XCLC") { cur = d.readInt32LE(o + 6) + "," + d.readInt32LE(o + 10); break; } o += 6 + fs; } } catch (e) { } }
        else if (h.tag === "REFR" && cur && want[cur]) {
          try { const d = recData(pos, h); let o = 0, base = 0, P = null, sc = 1, dis = (h.flags & 0x800) ? 1 : 0; const id = h.id;
            while (o < d.length) { const ft = d.toString("latin1", o, o + 4), fs = d.readUInt16LE(o + 4); if (ft === "NAME") base = d.readUInt32LE(o + 6); if (ft === "DATA") P = [d.readFloatLE(o + 6), d.readFloatLE(o + 10), d.readFloatLE(o + 14), d.readFloatLE(o + 18), d.readFloatLE(o + 22), d.readFloatLE(o + 26)]; if (ft === "XSCL") sc = d.readFloatLE(o + 6); o += 6 + fs; }
            if (P && Math.hypot(P[0] - cx, P[1] - cy) <= R) { let bt = "", be = ""; try { const rr = mp.lookupEspmRecordById(base); if (rr && rr.record) { bt = String(rr.record.type); be = String(rr.record.editorId || ""); } } catch (e) { } out.push({ id: id, base: base, t: bt, ed: be, p: P.slice(0, 3).map(Math.round), r: P.slice(3, 6).map(function (v) { return Math.round(v * 1800 / Math.PI) / 10; }), s: Math.round(sc * 100) / 100, dis: dis }); }
          } catch (e) { }
        }
        pos += 24 + h.size;
      }
    };
    try { walk(0, _fs.fstatSync(fd).size, 0); } catch (e) { atOut("DECOR errore " + e); }
    try { _fs.closeSync(fd); } catch (e) { }
    _fs.writeFileSync("giganti-decor-sorgente.json", JSON.stringify({ cx: cx, cy: cy, R: R, refs: out }));
    atOut("DECOR: " + out.length + " riferimenti attorno a " + cx + "," + cy + " in " + (Date.now() - t0) + " ms -> giganti-decor-sorgente.json"); return;
  }
  if (op === "esm") {   // giganti esm [raggio]: legge le altezze VERE del terreno da Skyrim.esm attorno ai 4 accampamenti -> giganti-esm.json
    const R = Number(parts[2]) || 10000; const t0 = Date.now();
    let zlib = null; try { zlib = require("zlib"); } catch (e) { }
    if (!zlib) { atOut("ESM: zlib non disponibile"); return; }
    const want = {}; if (parts[2] === "tutto") { for (let gx = 13; gx <= 55; gx++) for (let gy = -38; gy <= 21; gy++) want[gx + "," + gy] = 1; } else gigCampi().forEach(function (c) { for (let gx = Math.floor((c.x - R) / 4096); gx <= Math.floor((c.x + R) / 4096); gx++) for (let gy = Math.floor((c.y - R) / 4096); gy <= Math.floor((c.y + R) / 4096); gy++) want[gx + "," + gy] = 1; });
    let path = null; try { path = JSON.parse(_fs.readFileSync("server-settings.json", "utf8")).loadOrder[0]; } catch (e) { }
    const fd = _fs.openSync(path, "r"); const hb = Buffer.alloc(24);
    const rd = function (pos, n) { const b = Buffer.alloc(n); _fs.readSync(fd, b, 0, n, pos); return b; };
    const recData = function (pos, h) { let d = rd(pos + 24, h.size); if (h.flags & 0x40000) d = zlib.inflateSync(d.slice(4)); return d; };
    const hdr = function (pos) { _fs.readSync(fd, hb, 0, 24, pos); return { tag: hb.toString("latin1", 0, 4), size: hb.readUInt32LE(4), a: hb.readUInt32LE(8), b: hb.readInt32LE(12), flags: hb.readUInt32LE(8), id: hb.readUInt32LE(12) }; };
    const fileSize = _fs.fstatSync(fd).size; const out = {}; let cur = null, nCell = 0, nLand = 0;
    const walk = function (pos, end, depth) {
      while (pos < end) {
        const h = hdr(pos);
        if (h.tag === "GRUP") {
          const gtype = h.b, label = h.a, gend = pos + h.size;
          let enter = false;
          if (depth === 0) enter = hb.toString("latin1", 8, 12) === "WRLD";
          else if (gtype === 1) enter = label === 0x3c;
          else if (gtype === 4 || gtype === 5) enter = true;
          else if (gtype === 6) enter = !!(cur && want[cur]);
          else if (gtype === 9) enter = !!(cur && want[cur]);
          if (enter) walk(pos + 24, gend, depth + 1);
          pos = gend; continue;
        }
        if (h.tag === "CELL" && depth >= 2) {
          cur = null; nCell++;
          try { const d = recData(pos, h); let o = 0; while (o < d.length) { const ft = d.toString("latin1", o, o + 4), fs = d.readUInt16LE(o + 4); if (ft === "XCLC") { cur = d.readInt32LE(o + 6) + "," + d.readInt32LE(o + 10); break; } o += 6 + fs; } } catch (e) { }
        } else if (h.tag === "LAND" && cur && want[cur] && !out[cur]) {
          try {
            const d = recData(pos, h); let o = 0;
            while (o < d.length) { const ft = d.toString("latin1", o, o + 4), fs = d.readUInt16LE(o + 4);
              if (ft === "VHGT") { let off = d.readFloatLE(o + 6) * 8; const H = []; for (let r = 0; r < 33; r++) { off += d.readInt8(o + 10 + r * 33) * 8; let col = off; for (let c = 0; c < 33; c++) { if (c > 0) col += d.readInt8(o + 10 + r * 33 + c) * 8; H.push(Math.round(col)); } } out[cur] = H; nLand++; break; }
              o += 6 + fs; }
          } catch (e) { atOut("ESM: LAND errore " + e); }
        }
        pos += 24 + h.size;
      }
    };
    try { walk(0, fileSize, 0); } catch (e) { atOut("ESM: errore lettura " + e); }
    try { _fs.closeSync(fd); } catch (e) { }
    _fs.writeFileSync(parts[2] === "tutto" ? "giganti-esm-tutto.json" : "giganti-esm.json", JSON.stringify({ R: R, campi: gigCampi(), celle: out })); global.__rbGigEsm = null;
    atOut("ESM: celle volute " + Object.keys(want).length + ", celle lette " + nCell + ", terreni trovati " + nLand + " in " + (Date.now() - t0) + " ms -> giganti-esm.json");
    return;
  }
  if (op === "acqua") {   // giganti acqua: per ogni cella della zona dei due feudi legge da Skyrim.esm se ha acqua e a che quota (XCLW) -> giganti-acqua.json
    let zlib = null; try { zlib = require("zlib"); } catch (e) { }
    let path = null; try { path = JSON.parse(_fs.readFileSync("server-settings.json", "utf8")).loadOrder[0]; } catch (e) { }
    const fd = _fs.openSync(path, "r"); const hb = Buffer.alloc(24);
    const rd = function (pos, n) { const b = Buffer.alloc(n); _fs.readSync(fd, b, 0, n, pos); return b; };
    const hdr = function (pos) { _fs.readSync(fd, hb, 0, 24, pos); return { tag: hb.toString("latin1", 0, 4), size: hb.readUInt32LE(4), a: hb.readUInt32LE(8), b: hb.readInt32LE(12), flags: hb.readUInt32LE(8) }; };
    const out = {}; let n = 0;
    const walk = function (pos, end, depth) {
      while (pos < end) {
        const h = hdr(pos);
        if (h.tag === "GRUP") { const gtype = h.b, label = h.a, gend = pos + h.size; let enter = false;
          if (depth === 0) enter = hb.toString("latin1", 8, 12) === "WRLD"; else if (gtype === 1) enter = label === 0x3c; else if (gtype === 4 || gtype === 5) enter = true;
          if (enter) walk(pos + 24, gend, depth + 1); pos = gend; continue; }
        if (h.tag === "CELL" && depth >= 2) {
          try { let d = rd(pos + 24, h.size); if (h.flags & 0x40000) d = zlib.inflateSync(d.slice(4)); let o = 0, key = null, w = null, fl = 0;
            while (o < d.length) { const ft = d.toString("latin1", o, o + 4), fs = d.readUInt16LE(o + 4);
              if (ft === "XCLC") key = d.readInt32LE(o + 6) + "," + d.readInt32LE(o + 10); else if (ft === "XCLW") w = d.readFloatLE(o + 6); else if (ft === "DATA") fl = d.readUInt8(o + 6);
              o += 6 + fs; }
            if (key) { const gx = Number(key.split(",")[0]), gy = Number(key.split(",")[1]); if (gx >= 13 && gx <= 55 && gy >= -38 && gy <= 21) { out[key] = (fl & 2) ? (w === null ? -14000 : Math.round(w)) : null; n++; } }
          } catch (e) { }
        }
        pos += 24 + h.size;
      }
    };
    try { walk(0, _fs.fstatSync(fd).size, 0); } catch (e) { atOut("ACQUA errore " + e); }
    try { _fs.closeSync(fd); } catch (e) { }
    _fs.writeFileSync("giganti-acqua.json", JSON.stringify(out)); atOut("ACQUA: " + n + " celle -> giganti-acqua.json"); return;
  }
  if (op === "scan") {   // conta i record di un tipo in un intervallo di id (per trovare LAND / CELL)
    const tipo = parts[2], da = parseInt(parts[3], 16), a = parseInt(parts[4], 16); const trov = []; let n = 0;
    for (let id = da; id < a; id++) { try { const rr = mp.lookupEspmRecordById(id); const r = rr && rr.record; if (r && r.type === tipo) { n++; if (trov.length < 15) trov.push(id.toString(16)); } } catch (e) { } }
    atOut("SCAN " + tipo + " " + parts[3] + "-" + parts[4] + ": " + n + " trovati, primi " + trov.join(","));
    return;
  }
  if (op === "cerca2") {   // giganti cerca2 MISC:gem,ALCH:mammoth,... (piu' ricerche in un solo giro) -> giganti-cerca.json
    const Q = String(parts[2] || "").split(",").map(function (x) { const a = x.split(":"); return { t: a[0], s: String(parts[2] || "").toLowerCase() }; }); const out = [];
    for (let id = 0; id < 0x110000; id++) { try { const rr = mp.lookupEspmRecordById(id); const r = rr && rr.record; if (!r) continue; const ed = String(r.editorId || "").toLowerCase(); if (Q.some(function (q) { return r.type === q.t && ed.indexOf(q.s) >= 0; })) out.push(r.type + " " + id.toString(16) + " " + r.editorId); } catch (e) { } }
    _fs.writeFileSync("giganti-cerca.json", JSON.stringify(out)); atOut("CERCA2: " + out.length + " -> giganti-cerca.json"); return;
  }
  if (op === "cerca") {   // giganti cerca <TIPO> <testo>: record di quel tipo con l'editorId che contiene il testo -> giganti-cerca.json
    const tipo = parts[2], txt = String(parts[3] || "").toLowerCase(); const out = [];
    for (let id = 0; id < 0x110000; id++) { try { const rr = mp.lookupEspmRecordById(id); const r = rr && rr.record; if (r && r.type === tipo && String(r.editorId || "").toLowerCase().indexOf(txt) >= 0) out.push(id.toString(16) + " " + r.editorId); } catch (e) { } }
    _fs.writeFileSync("giganti-cerca.json", JSON.stringify(out)); atOut("CERCA " + tipo + " '" + txt + "': " + out.length + " -> giganti-cerca.json");
    return;
  }
  atOut("giganti: comando sconosciuto " + op);
};
const __faunaCmdProva = global.__rbFaunaCmd;
global.__rbFaunaCmd = function (parts) {
  const cmd = parts[1];
  if (cmd === "stato") {
    const F = global.__rbFauna, slots = faunaCarica(), per = {};
    slots.forEach(function (sl) { const k = sl.sp + "/" + sl.fe; per[k] = per[k] || { punti: 0, vivi: 0 }; per[k].punti++; sl.ids.forEach(function (id) { if (faunaVivo(id)) per[k].vivi++; }); });
    atOut("FAUNA stato: nati " + F.nasciti + ", cicli " + F.cicli + " " + JSON.stringify(per)); return;
  }
  if (cmd === "ciclo") { atOut("FAUNA ciclo forzato: mancano " + faunaCiclo("comando")); return; }
  if (cmd === "pulisci") { const F = global.__rbFauna; let n = 0; Object.keys(F.actors).forEach(function (id) { try { mpDestroy(Number(id)); n++; } catch (e) { } }); F.actors = {}; (F.slots || []).forEach(function (sl) { sl.ids = []; }); atOut("FAUNA: tolti " + n + " animali"); return; }
  if (cmd === "uccidi") { const F = global.__rbFauna; const ids = Object.keys(F.actors).filter(function (id) { return !want2(parts[3]) || F.actors[id].sp === parts[3]; }).slice(0, Number(parts[2]) || 1); ids.forEach(function (id) { try { mpSet(Number(id), "isDead", true); } catch (e) { } }); atOut("FAUNA: uccisi " + ids.length); return; }
  if (cmd === "vai") {   // fauna vai <specie> [n] : ti porta sul punto
    const sl = faunaCarica().filter(function (s) { return s.sp === parts[2]; })[Number(parts[3]) || 0]; const us = onlineUsers();
    if (!sl || !us.length) { atOut("FAUNA vai: niente"); return; }
    mpSet(mp.getUserActor(us[0]), "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x + 300, sl.y, sl.z + 40], rot: [0, 0, 0] });
    atOut("FAUNA vai: " + sl.sp + " " + sl.fe + " " + sl.idx + " (" + sl.x + "," + sl.y + "," + sl.z + ")"); return;
  }
  if (cmd === "misura") {   // misura l'altezza vera su TUTTI i punti (anche sopra rocce e tetti): ti porta sopra il punto, aspetta che atterri, legge la quota -> misura-fauna.json
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const me = mp.getUserActor(us[0]); const home = mp.get(me, "pos");
    const lista = []; faunaCarica().forEach(function (sl) { lista.push({ sp: sl.sp, fe: sl.fe, idx: String(sl.idx), x: sl.x, y: sl.y, z: sl.z }); });   // solo i centri (i membri del branco sono a 350 unita')
    const res = []; let i = Number(parts[2]) || 0;   // [gm_v27] "fauna misura 40" riparte dal punto 40
    global.__rbMisuraOn = true; atOut("MISURA: " + lista.length + " punti (circa " + Math.round(lista.length * 12 / 60) + " minuti): non muovere il personaggio");
    (function passo() {
      if (i >= lista.length) {
        try { _fs.writeFileSync("misura-fauna.json", JSON.stringify(res)); } catch (e) { }
        mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] });
        const bad = res.filter(function (r) { return r.z === null || Math.abs(r.z - r.zf) > 120; });
        global.__rbMisuraOn = false; atOut("MISURA: finito " + res.length + " punti, " + bad.length + " con altezza diversa dal file (oltre 120): misura-fauna.json"); return;
      }
      let vivo = false; try { vivo = !!mp.getUserActor(us[0]); } catch (e) { }
      if (!vivo) { global.__rbMisuraOn = false; atOut("MISURA: il giocatore si e' scollegato, mi fermo dopo " + res.length + " punti (misura-fauna.json)"); return; }   // [gm_v27] niente misure finte
      const sl = lista[i]; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x, sl.y, sl.z + 700], rot: [0, 0, 0] });
      setTimeout(function () {
        let z = null; try { z = mp.get(me, "pos")[2]; } catch (e) { }
        res.push({ sp: sl.sp, fe: sl.fe, idx: sl.idx, x: sl.x, y: sl.y, zf: sl.z, z: z });
        try { _fs.writeFileSync("misura-fauna.json", JSON.stringify(res)); } catch (e) { }   // [gm_v27] salvata a ogni punto
        if (res.length % 10 === 0) atOut("MISURA: " + res.length + "/" + lista.length);
        try { setHp(me, 1); } catch (e) { }
        i++; passo();
      }, 12000);
    })();
    return;
  }
  if (cmd === "misurafort") {   // come "misura" ma sui punti dei forti: nascite interne e punti-casa -> misura-forti.json
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const me = mp.getUserActor(us[0]); const home = mp.get(me, "pos"); const lista = [];
    FORTS.forEach(function (f) { global.__rbSlots[f.id].inside.forEach(function (sl, i) { lista.push({ f: f.id, k: "nascita" + i, x: sl.x, y: sl.y, z: sl.z }); lista.push({ f: f.id, k: "casa" + i, x: sl.hx, y: sl.hy, z: sl.hz }); }); });
    const res = []; let i = 0; global.__rbMisuraOn = true; atOut("MISURAFORT: " + lista.length + " punti (circa " + Math.round(lista.length * 12 / 60) + " minuti)");
    (function passo() {
      if (i >= lista.length) { try { _fs.writeFileSync("misura-forti.json", JSON.stringify(res)); } catch (e) { } mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] }); global.__rbMisuraOn = false; atOut("MISURAFORT: finito " + res.length + " punti: misura-forti.json"); return; }
      const sl = lista[i]; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x, sl.y, sl.z + 700], rot: [0, 0, 0] });
      setTimeout(function () { let z = null; try { z = mp.get(me, "pos")[2]; } catch (e) { } res.push({ f: sl.f, k: sl.k, x: sl.x, y: sl.y, zf: sl.z, z: z }); try { setHp(me, 1); } catch (e) { } i++; passo(); }, 12000);
    })();
    return;
  }
  if (cmd === "giro") {   // prova in gioco: per ~2 punti di ogni specie porta il giocatore, aspetta, e registra DOVE sono davvero gli animali (due letture a 10 s) e dove atterra il giocatore -> osserva-fauna.json
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const me = mp.getUserActor(us[0]); const home = mp.get(me, "pos"); const F = global.__rbFauna, slots = faunaCarica(); const per = {}, lista = [];
    slots.forEach(function (sl) { per[sl.sp] = per[sl.sp] || []; per[sl.sp].push(sl); });
    Object.keys(per).forEach(function (sp) { const a = per[sp]; const pick = [a[0], a[Math.floor(a.length / 2)], a[a.length - 1]].filter(function (x, i, arr) { return arr.indexOf(x) === i; }); (parts[2] === 'tutti' ? a : pick.slice(0, Number(parts[2]) || 2)).forEach(function (x) { lista.push(x); }); });
    if (parts[2] === 'lista') { lista.length = 0; String(parts[3] || '').split(',').forEach(function (t) { const q = t.split(':'); const f = slots.filter(function (x) { return x.sp === q[0] && x.fe === q[1] && String(x.idx) === q[2]; })[0]; if (f) lista.push(f); }); }
    const res = []; let i = 0; global.__rbMisuraOn = true; global.__rbGiroProt = true;   // [gm_v30] animali non ostili + vita piena durante il giro
    const snap = function () { const out = []; let pp = null; try { pp = mp.get(me, "pos"); } catch (e) { } Object.keys(F.actors).forEach(function (id) { try { const sl = F.actors[id]; const p = mp.get(Number(id), "pos"); if (pp && Math.hypot(p[0] - pp[0], p[1] - pp[1]) < 6000 && mp.get(Number(id), "isDead") !== true) out.push({ id: Number(id), sp: sl.sp, hx: sl.x, hy: sl.y, hz: sl.z, p: p }); } catch (e) { } }); return { pl: pp, a: out }; };
    atOut("GIRO: " + lista.length + " punti (circa " + Math.round(lista.length * 30 / 60) + " minuti)");
    (function passo() {
      if (i >= lista.length) { try { _fs.writeFileSync("osserva-fauna.json", JSON.stringify(res)); } catch (e) { } global.__rbMisuraOn = false; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] }); global.__rbGiroProt = false; atOut("GIRO: finito " + res.length + " punti (osserva-fauna.json)"); return; }
      if (!onlineUsers().length) { global.__rbMisuraOn = false; global.__rbGiroProt = false; try { _fs.writeFileSync("osserva-fauna.json", JSON.stringify(res)); } catch (e) { } atOut("GIRO: il giocatore si e' scollegato, mi fermo dopo " + res.length + " punti"); return; }   // [gm_v30] niente letture finte
      const sl = lista[i]; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] });
      setTimeout(function () {   // [gm_v30] il giocatore arriva 450 a sud dell'animale del punto (guarda a nord, quindi lo vede davanti)
        let ap = null; try { const aid = Object.keys(F.actors).map(Number).filter(function (id) { const q = F.actors[id]; return q && q.sp === sl.sp && Math.abs(q.x - sl.x) < 2 && Math.abs(q.y - sl.y) < 2 && mp.get(id, "isDead") !== true; })[0]; if (aid) ap = mp.get(aid, "pos"); } catch (e) { }
        if (!ap || Math.hypot(ap[0] - sl.x, ap[1] - sl.y) > 6000) ap = [sl.x, sl.y, sl.z];
        mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: [ap[0], ap[1] - 450, ap[2] + 80], rot: [0, 0, 0] });   // a sud dell'animale: il personaggio guarda a nord e lo ha davanti
        atOut("GIRO " + (i + 1) + "/" + lista.length + " arrivato: " + sl.sp + ":" + sl.fe + ":" + sl.idx + " animale a " + Math.round(ap[0]) + "," + Math.round(ap[1]) + "," + Math.round(ap[2]));
      }, 6000);
      setTimeout(function () { const s1 = snap(); setTimeout(function () { const s2 = snap(); res.push({ sp: sl.sp, fe: sl.fe, idx: sl.idx, x: sl.x, y: sl.y, z: sl.z, s1: s1, s2: s2 }); try { _fs.writeFileSync("osserva-fauna.json", JSON.stringify(res)); } catch (e) { } i++; passo(); }, 8000); }, (parts[2] === 'lista' ? 46000 : 28000));
    })();
    return;
  }
  if (cmd === "giroforti") {   // prova in gioco sui forti: porta il giocatore dentro/attorno a ogni forte e registra dove sono davvero gli orchi (2 letture) -> osserva-forti.json
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const me = mp.getUserActor(us[0]); const home = mp.get(me, "pos"); const lista = [];
    FORTS.forEach(function (f) { const sl0 = global.__rbSlots[f.id].inside; lista.push({ f: f.id, k: "centro", x: f.cx, y: f.cy, z: f.cz + 400 }); [0, 5, 10, 15].forEach(function (i) { if (sl0[i]) lista.push({ f: f.id, k: "slot" + i, x: sl0[i].x, y: sl0[i].y, z: sl0[i].z + 300 }); }); f.patrol.slice(0, 3).forEach(function (p, j) { lista.push({ f: f.id, k: "pattuglia" + j, x: p[0], y: p[1], z: p[2] + 300 }); }); });
    if (parts[2]) { const want = String(parts[2]).split(','); for (let q = lista.length - 1; q >= 0; q--) { if (want.indexOf(lista[q].f + ':' + lista[q].k) < 0) lista.splice(q, 1); } }
    const res = []; let i = 0; global.__rbMisuraOn = true;
    const snap = function () { const out = []; let pp = null; try { pp = mp.get(me, "pos"); } catch (e) { } FORTS.forEach(function (f) { global.__rbSlots[f.id].inside.forEach(function (sl) { if (!sl.id) return; try { const p = mp.get(sl.id, "pos"); if (pp && Math.hypot(p[0] - pp[0], p[1] - pp[1]) < 6000) out.push({ f: f.id, id: sl.id, sx: sl.x, sy: sl.y, sz: sl.z, hx: sl.hx, hy: sl.hy, hz: sl.hz, p: p, dead: mp.get(sl.id, "isDead") === true }); } catch (e) { } }); }); return { pl: pp, a: out }; };
    atOut("GIROFORTI: " + lista.length + " punti (circa " + Math.round(lista.length * 32 / 60) + " minuti)");
    (function passo() {
      if (i >= lista.length) { global.__rbMisuraOn = false; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] }); atOut("GIROFORTI: finito " + res.length + " punti (osserva-forti.json)"); return; }
      const t = lista[i]; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] });
      setTimeout(function () { mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: [t.x, t.y, t.z], rot: [0, 0, 0] }); }, 6000);
      setTimeout(function () { const s1 = snap(); setTimeout(function () { const s2 = snap(); res.push({ f: t.f, k: t.k, x: t.x, y: t.y, z: t.z, s1: s1, s2: s2 }); try { _fs.writeFileSync("osserva-forti.json", JSON.stringify(res)); } catch (e) { } i++; passo(); }, 8000); }, 46000);
    })();
    return;
  }
  if (cmd === "tp") {   // PROVA: ti porta a x y z (es. fauna tp 19200 8960 -4076) e dice dove atterri
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const me = mp.getUserActor(us[0]); const t = [Number(parts[2]), Number(parts[3]), Number(parts[4])];
    if (t.some(isNaN)) { atOut("TP: uso: fauna tp x y z"); return; }
    mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: t, rot: [0, 0, 0] });
    setTimeout(function () { try { const q = mp.get(me, "pos"); atOut("TP: arrivato a " + Math.round(q[0]) + "," + Math.round(q[1]) + "," + Math.round(q[2])); } catch (e) { atOut("TP: errore lettura"); } }, 20000);
    return;
  }
  if (cmd === "quota") {   // misura l'altezza vera del terreno sui punti di montagna: ti porta li' (poco sopra), aspetta che atterri e legge la quota
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const me = mp.getUserActor(us[0]); const home = mp.get(me, "pos");
    const MONT = { gatto_sciabola: 1, gatto_nevi: 1, lupo_ghiaccio: 1, volpe_artica: 1, orso_nevi: 1 };
    const lista = faunaCarica().filter(function (x) { return MONT[x.sp]; }); const res = []; let i = 0;
    atOut("QUOTA: misuro " + lista.length + " punti (circa " + Math.round(lista.length * 12 / 60) + " minuti)");
    (function passo() {
      if (i >= lista.length) {
        try { _fs.writeFileSync("quote-montagna.json", JSON.stringify(res)); } catch (e) { }
        mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: home, rot: [0, 0, 0] });
        atOut("QUOTA: finito, " + res.filter(function (r) { return r.ok; }).length + "/" + lista.length + " misurati (file quote-montagna.json); ti ho rimesso dove eri"); return;
      }
      const sl = lista[i]; mpSet(me, "locationalData", { cellOrWorldDesc: WORLD, pos: [sl.x, sl.y, sl.z + 900], rot: [0, 0, 0] });
      setTimeout(function () {
        let z = null; try { z = mp.get(me, "pos")[2]; } catch (e) { }
        let ok = z !== null && z < sl.z + 850;
        res.push({ sp: sl.sp, fe: sl.fe, idx: sl.idx, x: sl.x, y: sl.y, z: z, ok: ok });
        try { setHp(me, 1); } catch (e) { }
        i++; passo();
      }, 12000);
    })();
    return;
  }
  if (cmd === "provatarget") {   // un lupo con casa vicino a te: il gioco deve fargli scegliere il giocatore piu' vicino e tenerlo (guarda npc-log: "[FAUNA] ... sceglie / mantiene")
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const pp = mp.get(mp.getUserActor(us[0]), "pos"); const sp0 = parts[2] || "lupo";
    const dst = Number(parts[3]) || 1200; const sl = { sp: sp0, fe: "prova", idx: 0, x: pp[0] + dst, y: pp[1], z: pp[2], n: 1, ids: [] };
    const id = faunaNasci(sl, 0); atOut("TARGET: " + sp0 + " " + id.toString(16) + " creato a 1200 unita' da te: se ti attacca, il log mostra quale giocatore sceglie");
    setTimeout(function () { try { mpDestroy(id); } catch (e) { } delete global.__rbFauna.actors[id]; atOut("TARGET: prova finita (animale rimosso)"); }, 60000);
    return;
  }
  if (cmd === "provaarea") {   // prova dell'area: l'animale (casa lontana dal giocatore) viene messo FUORI area, a 3500 unita' da te, e deve tornare camminando verso casa
    const us = onlineUsers(); if (!us.length) { atOut("nessun giocatore online"); return; }
    const pp = mp.get(mp.getUserActor(us[0]), "pos"); const sp0 = parts[2] || "cervo"; const RR = (typeof FAUNA_RAGGI !== "undefined" && FAUNA_RAGGI[sp0]) || FAUNA_RAGGIO;
    const hx = pp[0], hy = pp[1] + 1000, ax = hx + Math.round(RR * 1.2 + 500), ay = hy;
    const sl = { sp: sp0, fe: "prova", idx: 0, x: hx, y: hy, z: pp[2], n: 1, ids: [] };
    const id = faunaNasci(sl, 0); atOut("AREA: " + sp0 + " " + id.toString(16) + " casa a " + Math.round(sl.x) + "," + Math.round(sl.y) + " raggio " + RR + " (giocatore a " + Math.round(pp[0]) + "," + Math.round(pp[1]) + ")");
    setTimeout(function () {
      mpSet(id, "locationalData", { cellOrWorldDesc: WORLD, pos: [ax, ay, pp[2] + 30], rot: [0, 0, 0] });
      atOut("AREA: messo fuori area a " + Math.round(ax) + "," + Math.round(ay) + " (distanza dalla casa " + Math.round(RR * 1.2 + 500) + ")");
      let t = 0, dmin = 1e9, dmax = 0; const chk = setInterval(function () {
        t += 6; let d = -1, dp = -1; try { const q = mp.get(id, "pos"); d = Math.round(Math.hypot(q[0] - sl.x, q[1] - sl.y)); const p2 = mp.get(mp.getUserActor(us[0]), "pos"); dp = Math.round(Math.hypot(q[0] - p2[0], q[1] - p2[1])); } catch (e) { }
        if (d >= 0) { dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); }
        atOut("AREA: dopo " + t + " s: " + d + " dalla casa, " + dp + " dal giocatore" + (d >= 0 && d < RR * 1.15 ? " (DENTRO l'area)" : ""));
        if (t >= 120 || (d >= 0 && d < RR * 1.1)) { clearInterval(chk); atOut("AREA: " + (d >= 0 && d < RR * 1.15 ? "PASS (tornato camminando in " + t + " s)" : "FAIL (non e' tornato; min " + dmin + ", max " + dmax + ")")); try { mpDestroy(id); } catch (e) { } delete global.__rbFauna.actors[id]; }
      }, 6000);
    }, 8000);
    return;
  }
  if (cmd === "prova") {   // spawn -> conteggi -> uccisione -> rinascita
    const F = global.__rbFauna, slots = faunaCarica(); const tot = slots.reduce(function (a, s) { return a + s.n; }, 0);
    const conta = function () { let v = 0; slots.forEach(function (sl) { sl.ids.forEach(function (id) { if (faunaVivo(id)) v++; }); }); return v; };
    atOut("FAUNA PROVA 1: previsti " + tot + ", vivi " + conta() + " -> " + (conta() === tot ? "PASS" : "FAIL"));
    const ids = Object.keys(F.actors).slice(0, 12); ids.forEach(function (id) { try { mpSet(Number(id), "isDead", true); } catch (e) { } });
    setTimeout(function () {
      atOut("FAUNA PROVA 2: uccisi " + ids.length + ", vivi " + conta() + " -> " + (conta() === tot - ids.length ? "PASS" : "FAIL"));
      faunaCiclo("prova");
      setTimeout(function () { atOut("FAUNA PROVA 3: dopo la rinascita vivi " + conta() + " su " + tot + " -> " + (conta() === tot ? "PASS" : "FAIL")); }, 6000);
    }, 3000);
    return;
  }
  return __faunaCmdProva(parts);
};
function want2(x) { return !!x; }


// ================== TRASFORMA IN MOSTRO (trasforma_<mostro> / torna_umano) ==================
// Solo admin. Si scrive nella console di Skyrim (tasto \): trasforma_troll, trasforma_draugr, ... ; torna_umano per tornare come prima.
// Come funziona: come il lupo mannaro di Skyrim, cambia la RAZZA del giocatore (corpo, animazioni, attacchi e poteri del mostro).
//  * server: cambia l'aspetto (razza) -> gli altri giocatori ti vedono come il mostro
//  * client: il codice qui sotto viene mandato dal server al gioco (sistema ufficiale SkyMP makeProperty/makeEventSource),
//    quindi NON serve cambiare skymp5-client.js
//  * terza persona obbligata (i mostri non hanno la prima persona); le bestie si tolgono armi e armature e le rimettono al ritorno
//  * se il mostro muore, alla rinascita torni umano; se il server si riavvia mentre sei mostro, torni umano
// Razze lette da Skyrim.esm/DLC all'avvio (cache in mob-razze.json). Log con [MOSTRO] in npc-log.txt.
(function () {
  // nome comando -> [editorId della razza (in ordine di preferenza), nome italiano, bestia (true = toglie armi/armature)]
  const MOB = {
    // livello 1: gia' pronti per il giocatore
    lupo_mannaro: [["WerewolfBeastRace"], "Lupo mannaro", true],
    signore_dei_vampiri: [["DLC1VampireBeastRace"], "Signore dei vampiri", true],
    orso_mannaro: [["DLC2WerebearBeastRace"], "Orso mannaro", true],
    // livello 2: corpo da umano
    draugr: [["DraugrRace", "DraugrMagicRace"], "Draugr", false],
    scheletro: [["SkeletonRace", "SkeletonNecroRace"], "Scheletro", false],
    falmer: [["FalmerRace"], "Falmer", false],
    sacerdote_dei_draghi: [["DragonPriestRace"], "Sacerdote dei draghi", false],
    dremora: [["DremoraRace"], "Dremora", false],
    orco: [["OrcRace"], "Orco", false],
    // livello 3: corpo da bestia
    troll: [["TrollRace"], "Troll", true],
    troll_del_gelo: [["TrollFrostRace"], "Troll del gelo", true],
    gigante: [["GiantRace"], "Gigante", true],
    spriggan: [["SprigganRace"], "Spriggan", true],
    megera: [["HagravenRace"], "Megera", true],
    ragno_del_gelo: [["FrostbiteSpiderRace"], "Ragno del gelo", true],
    ragno_del_gelo_gigante: [["FrostbiteSpiderRaceGiant", "FrostbiteSpiderRaceLarge"], "Ragno del gelo gigante", true],
    chaurus: [["ChaurusRace"], "Chaurus", true],
    chaurus_mietitore: [["ChaurusReaperRace"], "Chaurus mietitore", true],
    atronach_di_fuoco: [["AtronachFlameRace"], "Atronach di fuoco", true],
    atronach_del_gelo: [["AtronachFrostRace"], "Atronach del gelo", true],
    atronach_della_tempesta: [["AtronachStormRace"], "Atronach della tempesta", true],
    spettro_di_ghiaccio: [["IceWraithRace"], "Spettro di ghiaccio", true],
    sfera_nanica: [["DwarvenSphereRace"], "Sfera nanica", true],
    ragno_nanico: [["DwarvenSpiderRace"], "Ragno nanico", true],
    centurione_nanico: [["DwarvenCenturionRace"], "Centurione nanico", true],
    gargoyle: [["DLC1GargoyleRace", "DLC1GargoyleVariantBossRace"], "Gargoyle", true],
    riekling: [["DLC2RieklingRace"], "Riekling", true],
    lurker: [["DLC2LurkerRace"], "Lurker", true],
  };
  global.__rbMOB = MOB;
  // incantesimi dati in mano quando ti trasformi (come in Skyrim): [id, mano] con mano 1 = destra, 0 = sinistra
  const MOB_SPELLS = {
    signore_dei_vampiri: [[0x2019324, 1], [0x200BA54, 0]],   // Risucchio vampirico (DLC1VampireDrain05Alt), Rianimare i morti (DLC1VampireRaiseDeadLeftHand01)
  };
  const RAZZE_FILE = "mob-razze.json";
  const mlog = function (t) { log("[MOSTRO] " + t); };
  const userOf = function (actorId) { try { return mp.getUserByActor(actorId); } catch (e) { return -1; } };
  const say = function (actorId, t) { const u = userOf(actorId); if (u !== undefined && u !== null && u >= 0 && u !== 65535) sendTo(u, { customPacketType: "rbNotify", text: t }); };

  // ---------- razze: editorId -> id (letti dai file del gioco) ----------
  global.__rbMobRaces = global.__rbMobRaces || null;
  function razzeCarica() {
    if (global.__rbMobRaces) return;
    try { const c = JSON.parse(_fs.readFileSync(RAZZE_FILE, "utf8")); if (c && c.v === 1 && c.races) { global.__rbMobRaces = c.races; mlog("razze dalla cache: " + Object.keys(c.races).length); return; } } catch (e) { }
    if (global.__rbMobScan) return; global.__rbMobScan = true;
    const starts = [0x0, 0x2000000, 0x4000000]; let si = 0, id = 0; const races = {}; const t0 = Date.now();
    mlog("lettura delle razze da Skyrim.esm, Dawnguard, Dragonborn: inizio");
    const tick = function () {
      const lim = Math.min(id + 25000, 0x180000);
      for (; id < lim; id++) {
        try { const rr = mp.lookupEspmRecordById(starts[si] + id); const r = rr && rr.record; if (r && r.type === "RACE") races[String(r.editorId || "")] = starts[si] + id; } catch (e) { }
      }
      if (id >= 0x180000) { si++; id = 0; }
      if (si >= starts.length) {
        global.__rbMobRaces = races; global.__rbMobScan = false;
        try { _fs.writeFileSync(RAZZE_FILE, JSON.stringify({ v: 1, races: races }, null, 1)); } catch (e) { }
        const miss = Object.keys(MOB).filter(function (k) { return !razzaDi(k); });
        mlog("razze lette in " + Math.round((Date.now() - t0) / 1000) + " s: " + Object.keys(races).length + " razze; mostri senza razza: " + (miss.length ? miss.join(", ") : "nessuno"));
        return;
      }
      setTimeout(tick, 20);
    };
    tick();
  }
  function razzaDi(key) {
    const R = global.__rbMobRaces; if (!R || !MOB[key]) return 0;
    for (const ed of MOB[key][0]) if (R[ed]) return R[ed];
    return 0;
  }
  razzeCarica();

  // ---------- codice che gira nel gioco del giocatore (proprieta' rbMob) ----------
  // valore: { n: numero del cambio, r: id razza, mob: true/false, u: togli armi, eq: [id da rimettere], nm: nome }
  const OWNER_JS = [
    "var v = ctx.value; if (!v || !v.n) return;",
    "var sp = ctx.sp, st = ctx.state, p = sp.Game.getPlayer(); if (!p) return;",
    "var now = Date.now();",
    // diagnostica: scrive in console quando cambiano magicka/vigore del giocatore trasformato (per vedere se attacchi e incantesimi partono)
    "if (v.mob && now - (st.rbMobAvT || 0) > 250) { st.rbMobAvT = now; try { var mg = Math.round(p.getActorValue('Magicka')), sta = Math.round(p.getActorValue('Stamina')); if (st.rbMobMg !== undefined && (mg < st.rbMobMg - 2 || sta < st.rbMobSt - 2)) sp.printConsole('[MOSTRO] magicka ' + st.rbMobMg + '->' + mg + ' vigore ' + st.rbMobSt + '->' + sta); st.rbMobMg = mg; st.rbMobSt = sta; } catch (e) { } }",
    "if (st.rbMobN !== v.n) {",
    "  if (!st.rbMobT) { st.rbMobT = now; try { st.rbMobWasFp = sp.Game.getCameraState() === 0; } catch (e) { st.rbMobWasFp = false; } if (v.mob) { try { sp.Game.forceThirdPerson(); } catch (e) { } } return; }",
    "  if (now - st.rbMobT < 400) return;",
    "  var r = sp.Race.from(sp.Game.getFormEx(v.r)); st.rbMobT = 0;",
    "  if (!r) { st.rbMobN = v.n; sp.printConsole('[MOSTRO] razza non trovata ' + v.r); return; }",
    "  if (v.u) { try { p.unequipAll(); } catch (e) { } }",
    "  try { p.setRace(r); } catch (e) { sp.printConsole('[MOSTRO] setRace errore ' + e); }",
    "  st.rbMobN = v.n; st.rbMobChk = now; st.rbMobEq = (v.eq && v.eq.length) ? now : 0; st.rbMobCam = 0; st.rbMobCamT = now; st.rbMobFpAt = (v.fp && (v.mob || st.rbMobWasFp)) ? now : 0;",
    "  sp.printConsole('[MOSTRO] razza applicata: ' + (v.nm || v.r));",
    "  return;",
    "}",
    // incantesimi del mostro (es. signore dei vampiri: Risucchio vampirico a destra, Rianimare i morti a sinistra) / rimozione al ritorno umano
    "if (st.rbMobSpAt === undefined) st.rbMobSpAt = 0;",
    "if (st.rbMobSpN !== v.n && st.rbMobN === v.n && now - (st.rbMobChk || 0) > 1200) { st.rbMobSpN = v.n;",
    "  (v.rm || []).forEach(function (id) { try { var f = sp.Spell.from(sp.Game.getFormEx(id)); if (f) { p.unequipSpell(f, 0); p.unequipSpell(f, 1); p.removeSpell(f); } } catch (e) { } });",
    "  (v.sp || []).forEach(function (x) { try { var f = sp.Spell.from(sp.Game.getFormEx(x[0])); if (f) { p.addSpell(f, false); p.equipSpell(f, x[1]); sp.printConsole('[MOSTRO] incantesimo ' + x[0].toString(16) + ' in mano ' + x[1]); } } catch (e) { sp.printConsole('[MOSTRO] incantesimo errore ' + e); } });",
    "}",
    "if (st.rbMobEq && now - st.rbMobEq > 1500) { st.rbMobEq = 0; (v.eq || []).forEach(function (id) { try { var f = sp.Game.getFormEx(id); if (f) p.equipItem(f, false, true); } catch (e) { } }); }",
    // terza persona: al massimo un tentativo ogni 3 s e solo 3 tentativi per trasformazione (chiamarla a ogni frame faceva crashare il gioco)
    // corpo da umano (draugr, scheletro...): si gioca come prima, anche in prima persona (tasto F); se eri in prima persona ci torni
    // mostri dal corpo umano: SEMPRE prima persona (in terza persona la telecamera finisce sotto il corpo del mostro)
    "try { var csd = sp.Game.getCameraState(); if (csd !== st.rbMobCsLog) { st.rbMobCsLog = csd; sp.printConsole('[MOSTRO] telecamera stato ' + csd); } } catch (e) { }",
    "if (v.mob && v.fp && !st.rbMobFpAt && now - (st.rbMobFpChk || 0) > 1000) { st.rbMobFpChk = now; try { var cs = sp.Game.getCameraState(); if (cs === 8 || cs === 9) { sp.Game.forceFirstPerson(); } } catch (e) { } }",
    "if (st.rbMobFpAt && now - st.rbMobFpAt > 1500) { st.rbMobFpAt = 0; try { sp.Game.forceFirstPerson(); sp.printConsole('[MOSTRO] prima persona'); } catch (e) { } }",
    "if (v.mob && !v.fp && (st.rbMobCam || 0) < 3 && now - (st.rbMobCamT || 0) > 3000) { try { if (sp.Game.getCameraState() === 0) { st.rbMobCamT = now; st.rbMobCam = (st.rbMobCam || 0) + 1; sp.Game.forceThirdPerson(); sp.printConsole('[MOSTRO] terza persona, tentativo ' + st.rbMobCam); } } catch (e) { } }",
    "if (now - (st.rbMobChk || 0) > 2000) { st.rbMobChk = now;",
    "  try { var cr = p.getRace(); if (cr && cr.getFormID() !== v.r) { var r2 = sp.Race.from(sp.Game.getFormEx(v.r)); if (r2) { p.setRace(r2); sp.printConsole('[MOSTRO] razza riapplicata'); } } } catch (e) { }",
    "}",
  ].join("\n");
  // ---------- codice che gira nel gioco: legge la console e manda il comando al server ----------
  const EVENT_JS = [
    "ctx.sp.storage['rbTrCtx'] = ctx;",
    "if (ctx.sp.storage['rbTrOn']) return; ctx.sp.storage['rbTrOn'] = true;",
    "var last = '', lastAt = 0;",
    "ctx.sp.on('consoleMessage', function (e) {",
    "  try {",
    "    var txt = String(e && e.message !== undefined ? e.message : e);",
    "    var m = /Script command \"(trasforma_[a-zA-Z0-9_]+|torna_umano)\"/i.exec(txt); if (!m) return;",
    "    var now = Date.now(); if (m[1] === last && now - lastAt < 2000) return; last = m[1]; lastAt = now;",
    "    var c = ctx.sp.storage['rbTrCtx']; if (c && c.sendEvent) c.sendEvent(m[1].toLowerCase());",
    "  } catch (err) { }",
    "});",
  ].join("\n");
  {   // registrate a ogni caricamento: quando il gamemode si ricarica, SkyMP dimentica proprieta' e comandi
    try { mp.makeProperty("rbMob", { isVisibleByOwner: true, isVisibleByNeighbors: false, updateOwner: OWNER_JS, updateNeighbor: "" }); mlog("proprieta' rbMob registrata"); } catch (e) { mlog("makeProperty errore: " + e); }
    try { mp.makeEventSource("_rbTrasforma", EVENT_JS); mlog("comando trasforma_ registrato"); } catch (e) { mlog("makeEventSource errore: " + e); }
  }

  // ---------- trasformazione ----------
  global.__rbMobLive = global.__rbMobLive || {};   // attori trasformati in questa accensione del server
  function aspetto(actorId) { try { return mp.get(actorId, "appearance"); } catch (e) { return null; } }
  // Bestie (livello 3): come giocatore fanno CRASHARE Skyrim (crash del motore di gioco dopo pochi secondi, provato col troll 3 volte).
  // Restano bloccate finche' non c'e' un metodo sicuro. Per riattivarne una a scopo di prova: aggiungila a MOB_SBLOCCATI.
  const MOB_BESTIE = ["sacerdote_dei_draghi", "troll", "troll_del_gelo", "gigante", "spriggan", "megera", "ragno_del_gelo", "ragno_del_gelo_gigante", "chaurus", "chaurus_mietitore", "atronach_di_fuoco", "atronach_del_gelo", "atronach_della_tempesta", "spettro_di_ghiaccio", "sfera_nanica", "ragno_nanico", "centurione_nanico", "gargoyle", "riekling", "lurker"];
  const MOB_SBLOCCATI = [];
  function trasforma(actorId, key) {
    const M = MOB[key];
    if (!M) { say(actorId, "Mostro sconosciuto: " + key + ". Mostri: " + Object.keys(MOB).filter(function (k) { return MOB_BESTIE.indexOf(k) < 0 || MOB_SBLOCCATI.indexOf(k) >= 0; }).join(", ")); return false; }
    if (MOB_BESTIE.indexOf(key) >= 0 && MOB_SBLOCCATI.indexOf(key) < 0) { say(actorId, M[1] + ": trasformazione non ancora disponibile (fa crashare il gioco). In lavorazione."); mlog("bloccato " + key + " (bestia, crash)"); return false; }
    const race = razzaDi(key);
    if (!race) { say(actorId, global.__rbMobRaces ? ("Razza di " + M[1] + " non trovata nei file del gioco.") : "Sto ancora leggendo le razze dai file del gioco: riprova tra un minuto."); mlog("razza mancante per " + key); return false; }
    let orig = null; try { orig = mp.get(actorId, "private.rbMobOrig"); } catch (e) { }
    const cur = aspetto(actorId);
    if (!cur) { say(actorId, "Non riesco a leggere il tuo aspetto: trasformazione annullata."); mlog("appearance nulla per " + actorId.toString(16)); return false; }
    if (!orig) {   // prima trasformazione: salvo aspetto e oggetti indossati
      let eq = [];
      try { const e = mp.get(actorId, "equipment"); const ent = (e && e.inv && e.inv.entries) || []; eq = ent.filter(function (x) { return x.worn || x.wornLeft; }).map(function (x) { return x.baseId; }); } catch (e) { }
      orig = { app: cur, eq: eq };
      mpSet(actorId, "private.rbMobOrig", orig);
    }
    const app = JSON.parse(JSON.stringify(orig.app));
    app.raceId = race; app.headpartIds = []; app.tints = []; app.headTextureSetId = 0;
    // ORDINE IMPORTANTE: prima il gioco del giocatore cambia razza (setRace), POI il server cambia l'aspetto.
    // Al contrario (aspetto prima) il gioco crasha con le bestie (scheletro diverso). L'aspetto parte quando il client conferma.
    const n = Date.now();
    global.__rbMobLive[actorId] = { key: key, dead: false, pendingApp: app, pendingAt: n };
    const prevSp = []; Object.keys(MOB_SPELLS).forEach(function (k) { if (k !== key) MOB_SPELLS[k].forEach(function (x) { prevSp.push(x[0]); }); });
    mpSet(actorId, "rbMob", { n: n, r: race, mob: true, u: M[2], fp: !M[2], eq: [], nm: M[1], sp: MOB_SPELLS[key] || [], rm: prevSp });
    mpSet(actorId, "private.rbMobKey", key);
    say(actorId, "Ora sei: " + M[1] + ". Scrivi torna_umano per tornare come prima.");
    mlog(actorId.toString(16) + " trasformato in " + key + " (razza " + race.toString(16) + ")");
    return true;
  }
  function tornaUmano(actorId, why) {
    let orig = null; try { orig = mp.get(actorId, "private.rbMobOrig"); } catch (e) { }
    if (!orig || !orig.app) { delete global.__rbMobLive[actorId]; say(actorId, "Non sei trasformato."); return false; }
    const online = onlineUsers().indexOf(userOf(actorId)) >= 0;
    if (online && why !== "server riavviato") {   // prima la razza nel gioco, poi l'aspetto (quando il client conferma)
      global.__rbMobLive[actorId] = { key: "umano", dead: false, back: true, pendingApp: orig.app, pendingAt: Date.now() };
    } else {   // giocatore non in gioco (o server appena riavviato): aspetto subito, cosi' al prossimo ingresso e' umano
      delete global.__rbMobLive[actorId];
      mpSet(actorId, "appearance", orig.app);
    }
    const allSp = []; Object.keys(MOB_SPELLS).forEach(function (k) { MOB_SPELLS[k].forEach(function (x) { allSp.push(x[0]); }); });
    mpSet(actorId, "rbMob", { n: Date.now(), r: orig.app.raceId, mob: false, u: false, fp: true, eq: orig.eq || [], nm: "umano", sp: [], rm: allSp });
    mpSet(actorId, "private.rbMobOrig", false);
    mpSet(actorId, "private.rbMobKey", false);
    say(actorId, "Sei tornato umano.");
    mlog(actorId.toString(16) + " tornato umano (" + why + ")");
    return true;
  }
  global.__rbMobTrasforma = trasforma; global.__rbMobTorna = tornaUmano;
  // conferma dal gioco ("[MOSTRO] razza applicata" nella console, arriva al server come rbDbg): ora si puo' cambiare l'aspetto
  // il client conferma con un messaggio in console; se la conferma non arriva al server, l'aspetto parte comunque dopo 3 secondi
  if (global.__rbMobPend) clearInterval(global.__rbMobPend);
  global.__rbMobPend = setInterval(function () {
    Object.keys(global.__rbMobLive).forEach(function (k) {
      const L = global.__rbMobLive[k]; if (!L || !L.pendingApp || Date.now() - L.pendingAt < 3000) return;
      try { mpSet(Number(k), "appearance", L.pendingApp); mlog(Number(k).toString(16) + " aspetto aggiornato per gli altri giocatori (" + (L.back ? "umano" : L.key) + ")"); } catch (e) { mlog("errore aspetto: " + e); }
      L.pendingApp = null; if (L.back) delete global.__rbMobLive[k];
    });
  }, 500);
  global.__rbMobAck = function (userId, txt) {
    try {
      const a = mp.getUserActor(userId); const L = global.__rbMobLive[a];
      if (!L || !L.pendingApp) return;
      mpSet(a, "appearance", L.pendingApp); L.pendingApp = null;
      mlog(a.toString(16) + " conferma dal gioco (" + txt + "): aspetto aggiornato per gli altri giocatori");
      if (L.back) delete global.__rbMobLive[a];
    } catch (e) { mlog("errore conferma: " + e); }
  };

  // all'avvio (e a ogni ricarica): chi era rimasto mostro (crash, uscita, riavvio) torna umano PRIMA di rientrare in gioco
  (function () {
    let n = 0;
    for (let i = 0; i <= 0x400; i++) {
      const id = 0xff000000 + i;
      try {
        if (mp.get(id, "profileId") === -1) continue;
        const o = mp.get(id, "private.rbMobOrig"); if (!o || !o.app) continue;
        if (global.__rbMobLive[id]) continue;   // trasformato in questa accensione: lo gestisce la sorveglianza
        mpSet(id, "appearance", o.app);
        try { mpSet(id, "rbMob", { n: Date.now(), r: o.app.raceId, mob: false, u: false, eq: o.eq || [], nm: "umano" }); } catch (e) { }
        mpSet(id, "private.rbMobOrig", false); mpSet(id, "private.rbMobKey", false); n++;
        mlog(id.toString(16) + " era rimasto trasformato: tornato umano all'avvio");
      } catch (e) { }
    }
    mlog("controllo all'avvio: " + n + " giocatori riportati umani");
  })();

  // comando dalla console del gioco
  mp._rbTrasforma = function (actorId, cmd) {
    try {
      const u = userOf(actorId); const c = String(cmd || "").toLowerCase();
      global.__rbTrLast2 = global.__rbTrLast2 || {}; const dk = actorId + ":" + c; if (global.__rbTrLast2[dk] && Date.now() - global.__rbTrLast2[dk] < 2000) return; global.__rbTrLast2[dk] = Date.now();
      mlog("comando '" + c + "' da attore " + Number(actorId).toString(16) + " utente " + u);
      if (!isAdminUser(u)) { say(actorId, "Comando riservato agli admin."); return; }
      if (c === "torna_umano") { tornaUmano(actorId, "comando"); return; }
      trasforma(actorId, normName(c.replace(/^trasforma_/, "")));
    } catch (e) { mlog("errore comando: " + e); }
  };

  // sorveglianza: morte -> umano alla rinascita; riavvio del server -> umano
  if (global.__rbMobTimer) clearInterval(global.__rbMobTimer);
  global.__rbMobTimer = setInterval(function () {
    try {
      onlineUsers().forEach(function (u) {
        const a = mp.getUserActor(u); if (!a) return;
        let orig = null; try { orig = mp.get(a, "private.rbMobOrig"); } catch (e) { }
        if (!orig) return;
        const L = global.__rbMobLive[a];
        if (!L) { tornaUmano(a, "server riavviato"); return; }
        if (L.back) return;
        let dead = false; try { dead = !!mp.get(a, "isDead"); } catch (e) { }
        if (dead) { if (!L.dead) mlog(a.toString(16) + " (" + L.key + ") e' morto"); L.dead = true; return; }
        if (L.dead) tornaUmano(a, "morto e rinato");
      });
      // chi esce dal gioco da mostro torna umano sul server (al prossimo ingresso entra normale)
      const on = {}; onlineUsers().forEach(function (u) { try { on[mp.getUserActor(u)] = 1; } catch (e) { } });
      Object.keys(global.__rbMobLive).forEach(function (k) { const a = Number(k); if (!on[a]) { mlog(a.toString(16) + " uscito dal gioco da trasformato"); tornaUmano(a, "uscito dal gioco"); } });
    } catch (e) { mlog("errore sorveglianza: " + e); }
  }, 2000);

  // prove senza gioco: scrivi nel file mob-cmd.txt  "razze"  oppure  "trasforma <mostro>" / "torna"  (sul primo giocatore online)
  if (global.__rbMobPoll) clearInterval(global.__rbMobPoll);
  global.__rbMobPoll = setInterval(function () {
    try {
      if (!_fs.existsSync("mob-cmd.txt")) return;
      const c = _fs.readFileSync("mob-cmd.txt", "utf8").trim(); if (!c) return;
      _fs.writeFileSync("mob-cmd.txt", "");
      const out = function (t) { mlog("PROVA " + t); try { _fs.appendFileSync("mob-result.txt", new Date().toISOString().slice(11, 19) + " " + t + "\n"); } catch (e) { } };
      const p = c.split(/\s+/);
      if (p[0] === "cerca") {   // cerca TIPO regex  (es: cerca SPEL VampireDrain) -> elenco in mob-result.txt
        const ty = p[1], rx = new RegExp(p[2] || ".", "i"); const starts = [0x0, 0x2000000, 0x4000000]; let si = 0, id = 0; const found = [];
        const tick = function () {
          const lim = Math.min(id + 30000, 0x180000);
          for (; id < lim; id++) { try { const rr = mp.lookupEspmRecordById(starts[si] + id); const r = rr && rr.record; if (r && r.type === ty && rx.test(String(r.editorId || ""))) found.push((starts[si] + id).toString(16) + " " + r.editorId); } catch (e) { } }
          if (id >= 0x180000) { si++; id = 0; }
          if (si >= starts.length) { out("cerca " + ty + " " + p[2] + ": " + found.length + " risultati"); found.slice(0, 400).forEach(function (f) { out("  " + f); }); return; }
          setTimeout(tick, 10);
        };
        tick(); return;
      }
      if (p[0] === "razze") { out("razze lette: " + (global.__rbMobRaces ? Object.keys(global.__rbMobRaces).length : "non ancora")); Object.keys(MOB).forEach(function (k) { const r = razzaDi(k); out("  " + k + " -> " + (r ? r.toString(16) : "MANCANTE")); }); return; }
      const us = onlineUsers(); const a = us.length ? mp.getUserActor(us[0]) : 0;
      if (!a) { out("nessun giocatore online"); return; }
      if (p[0] === "trasforma") { out("trasforma " + p[1] + ": " + trasforma(a, p[1])); setTimeout(function () { try { const ap = aspetto(a); out("aspetto ora: razza " + (ap ? Number(ap.raceId).toString(16) : "?") + ", rbMob " + JSON.stringify(mp.get(a, "rbMob"))); } catch (e) { out("lettura errore " + e); } }, 1000); return; }
      if (p[0] === "torna") { out("torna: " + tornaUmano(a, "prova")); setTimeout(function () { try { const ap = aspetto(a); out("aspetto ora: razza " + (ap ? Number(ap.raceId).toString(16) : "?")); } catch (e) { } }, 1000); return; }
      out("comando sconosciuto: " + c);
    } catch (e) { mlog("errore prova: " + e); }
  }, 1500);
  mlog("modulo trasformazioni caricato (" + Object.keys(MOB).length + " mostri)");
})();

// ================== DUNGEON: VALLE DELL'ELMO ROTTO [gm_v30] (21/11/2026) ==================
// Regole di Davide:
//  * dungeon di banditi (grotta BrokenHelmHollow, feudo di Riften); si scopre esplorando come in Skyrim normale (e' gia' tra i luoghi tenuti della mappa)
//  * IA di Skyrim; attaccano appena un giocatore supera la grande roccia dell'entrata (punto "roccia")
//  * atrio: 3 banditi spada+scudo + 1 capo spada+scudo; 4 arcieri nei punti alti; vita come la modalita' conquista
//    (bandito ~5 colpi di spada d'acciaio come l'orco normale, capo ~8 come l'orco corazzato, arciere come il bandito)
//  * cesta al centro, serratura semplice (Novizio): 40-100 monete, 1-3 ingredienti comuni da 1-5 dosi, 1 faretra 10-20 frecce
//    di ferro o d'acciaio, 1-5 porzioni di cibo; tutto al 100%. Reset del dungeon una volta all'ora (bloccato durante la conquista)
//  * RECLAMARE IL LUOGO: dungeon ripulito + almeno 8 giocatori VIVI dentro -> dopo 5 min "MODALITA' CONQUISTA SI AVVIERA' FRA 5 MINUTI",
//    al minuto 10 e al minuto 20 entrano dall'entrata 24 banditi normali (per ondata, "tornano a casa"). Sotto gli 8: conquista sospesa,
//    se entro 2 minuti non tornano 8 si annulla. Finiti i 20 minuti e uccisa l'ultima ondata: luogo conquistato per sempre
//    (spawn spenti), 3 chiavi uguali a ognuno dei presenti, porta con serratura Esperto, cesta = deposito di gilda (serratura Adepto)
//  * comandi staff (console, solo admin): elmorotto_on (riattiva il dungeon), elmorotto_status (on = attivo, off = conquistato)
//    e quelli di prova: elmorotto_vai, elmorotto_reset, elmorotto_test, elmorotto_test_veloce, elmorotto_conquista, elmorotto_punti, elmorotto_qui_<punto>
// Il codice che gira nel gioco (serrature, scasso, comandi da console) viene mandato dal server (makeProperty/makeEventSource):
// NON serve cambiare skymp5-client.js. L'IA dei banditi usa il sistema rbFauna gia' nel client (come giganti e animali).
(function () {
  const DG = global.__rbDung = global.__rbDung || { attori: {}, base: null, claim: null, triggered: false, prossimoReset: 0, permessi: {}, cestaAperta: false, avviato: false, ultimoInvio: {}, prop: {}, msgN: 0 };
  if (DG.ver === 3 || DG.ver === 4) {   // v5 (23/11): vita giusta dei banditi; v4: arcieri: arcieri con la base da arciere di Skyrim -> banditi rifatti
    Object.keys(DG.attori || {}).forEach(function (k) { try { mpDestroy(Number(k)); } catch (e) { } });
    DG.ver = 5; DG.base = null; DG.avviato = false; DG.attori = {}; DG.baseNati = false;
  }
  if (DG.ver !== 5) {   // v3: punti ricaricati (cesta nuova nell'atrio); v2: nome della cella con la maiuscola ("Skyrim.esm"); via i banditi rimasti senza posto dalla v1
    DG.ver = 5; DG.E = null; DG.P = null; DG.base = null; DG.avviato = false; DG.attori = {};
    let n = 0; for (let i = 1; i <= 0x2000; i++) { const id = 0xff000000 + i; try { if (mp.get(id, "profileId") !== -1) continue; const ld = mp.get(id, "locationalData"); if (ld && ld.cellOrWorldDesc) continue; if (mp.get(id, "private.rbTitle")) continue; mpDestroy(id); n++; } catch (e) { } }
    if (n) log("[DUNGEON] tolti " + n + " banditi nati senza posto (v1)");
  }
  const NOME = "Valle dell'Elmo Rotto";
  const ESM_FILE = "dungeon-elmorotto-esm.json";     // dati letti da Skyrim.esm (cella, porte, banditi e cesta originali)
  const PUNTI_FILE = "dungeon-elmorotto.json";       // punti di spawn (modificabili in gioco con elmorotto_qui_<punto>)
  const STATO_FILE = "dungeon-stato.json";           // conquistato si/no, generazione delle chiavi, deposito di gilda (resta dopo i riavvii)
  const RESET_MS = 60 * 60 * 1000;
  const CLAIM_MIN_DEF = 8, AVVISO_MS = 5 * 60 * 1000, ONDATE_MS = [10 * 60 * 1000, 20 * 60 * 1000], ONDATA_N = 24, PAUSA_MAX_MS = 2 * 60 * 1000;
  const LVL_CESTA = 1, LVL_GILDA = 50, LVL_PORTA = 75;   // Skyrim: Novizio 1, Apprendista 25, Adepto 50, Esperto 75, Maestro 100
  // 27/11 b: in Skyrim le chiavi vere (KEYM) non si possono gettare (regola fissa). La chiave del dungeon ora e' un oggetto "varie" (0xAADB6,
  // nel gioco il teschio di Saerek, di un luogo fuori dai nostri feudi) a cui il client (skymp5-client.js, RB-DUNGEON 27/11 b) da' modello e nome
  // della chiave vera: si getta e si raccoglie come un lingotto e apre porta e cesta (il controllo della chiave lo fa il server).
  // CHIAVE_VECCHIA = la chiave di prima (Forte Sungard): vale ancora e viene cambiata da sola in quella nuova.
  const CHIAVE = 0x000AADB6, CHIAVE_VECCHIA = 0x000798C1, CHIAVI_N = 3, CHIAVE_NOME = "Chiave della Valle dell'Elmo Rotto";
  const PERMESSO_MS = 5 * 60 * 1000;   // dopo uno scasso riuscito della porta/cesta di gilda si passa per 5 minuti
  const BASE_BANDITO = 0x00039D01, BASE_CAPO = 0x0003DF02, BASE_ARCIERE = 0x00037C05;   // EncBandit02Melee1HNordM, EncBandit05Boss2HNordM, EncBandit02MissileNordM (stile di combattimento da arciere)   // bandito fuorilegge, capo dei banditi (gli arcieri: bandito fuorilegge con arco)
  const LONGBOW = 0x0003B562, FRECCIA_FERRO = 0x0001397D, FRECCIA_ACCIAIO = 0x0001397F, GRIMALDELLO = 0x0000000A;
  const FRECCE = [0x1397D, 0x1397F, 0x139BB, 0x139BC, 0x139BD, 0x139BE, 0x139BF, 0x20DDF, 0x34182, 0x38341];
  const INGREDIENTI = [0x77E1C, 0x77E1D, 0x77E1E, 0x45C28, 0x134AA, 0x4B0BA, 0x1B3BD, 0x3F7F8];   // fiore di montagna blu/rosso/viola, lavanda, cardo, grano, bacche di neve, cotone della tundra
  const CIBO = [0x65C97, 0x64B2E, 0x64B31, 0x64B3F, 0x64B41, 0x669A5, 0x64B40, 0x722BD];   // pane, mela, spicchio di formaggio, cavolo, patata, porro, carota, carne di cervo cotta
  const TITOLI = { bandito: "Bandito", bandito_capo: "Capo dei banditi", bandito_arciere: "Bandito arciere" };
  // vita (stesso sistema dei forti: barra piena alla nascita, colpi necessari come una vita di N con armi d'acciaio)
  ORC_HP.bandito = 36; ORC_HP.bandito_arciere = 36; ORC_HP.bandito_capo = 56;
  ORC_BASE_HP.bandito = 65; ORC_BASE_HP.bandito_arciere = 65; ORC_BASE_HP.bandito_capo = 175;   // 23/11: vita vera del server = vita della razza (Nord 50) + scarto ACBS (bandito 15, capo 125); l'orco e' 50 + 175 = 225

  const dlog = function (t) { log("[DUNGEON] " + t); };
  const leggi = function (f, d) { try { return JSON.parse(_fs.readFileSync(f, "utf8")); } catch (e) { return d; } };
  const scrivi = function (f, o) { try { _fs.writeFileSync(f, JSON.stringify(o, null, 1)); } catch (e) { dlog("scrittura " + f + " fallita " + e); } };
  let STATO = global.__rbDungStato = global.__rbDungStato || leggi(STATO_FILE, null) || {};
  if (!STATO.elmorotto) STATO.elmorotto = { conquistato: false, gen: 1, quando: 0, gilda: null, cesta: 0, attori: [] };
  const ST = STATO.elmorotto;
  const minimo = function () { return CLAIM_MIN_DEF; };   // 25/11: sempre 8 giocatori (per le prove si usa set_player_N, non piu' il file: c'era rimasto minGiocatori 1)
  const salva = function () { ST.attori = Object.keys(DG.attori).map(Number); scrivi(STATO_FILE, STATO); };
  const forma = function (x) { let d = null; try { d = mp.getDescFromId(x); } catch (e) { } if (!d) d = Number(x).toString(16) + ":Skyrim.esm"; return { type: "form", desc: d }; };
  const scala = function () { return DG.claim && DG.claim.veloce ? 10 : 1; };   // elmorotto_test_veloce: tempi della conquista divisi per 10

  // ---------- 1) dati da Skyrim.esm: cella, porte verso l'esterno, banditi e cesta originali ----------
  function leggiEsm() {
    let zlib = null; try { zlib = require("zlib"); } catch (e) { }
    let path = null; try { path = JSON.parse(_fs.readFileSync("server-settings.json", "utf8")).loadOrder[0]; } catch (e) { }
    if (!path) { dlog("ESM: percorso di Skyrim.esm non trovato in server-settings.json"); return null; }
    const t0 = Date.now(); const fd = _fs.openSync(path, "r"); const hb = Buffer.alloc(24);
    const rd = function (pos, n) { const b = Buffer.alloc(n); _fs.readSync(fd, b, 0, n, pos); return b; };
    const hdr = function (pos) { _fs.readSync(fd, hb, 0, 24, pos); return { tag: hb.toString("latin1", 0, 4), size: hb.readUInt32LE(4), a: hb.readUInt32LE(8), b: hb.readInt32LE(12), flags: hb.readUInt32LE(8), id: hb.readUInt32LE(12) }; };
    const dati = function (pos, h) { let d = rd(pos + 24, h.size); if (h.flags & 0x40000) d = zlib.inflateSync(d.slice(4)); return d; };
    const campi = function (d) { const o = {}; let i = 0; while (i + 6 <= d.length) { const t = d.toString("latin1", i, i + 4), n = d.readUInt16LE(i + 4); if (!o[t]) o[t] = d.slice(i + 6, i + 6 + n); i += 6 + n; } return o; };
    const celle = []; let target = null; const refs = [];
    const walk = function (pos, end, depth) {
      while (pos < end) {
        const h = hdr(pos);
        if (h.tag === "GRUP") {
          const gtype = h.b, gend = pos + h.size, label = hb.toString("latin1", 8, 12), lab = h.a; let enter = false;
          if (depth === 0) enter = label === "CELL";
          else if (gtype === 2 || gtype === 3) enter = true;
          else if (gtype === 6) enter = !!(target && lab === target.id);
          else if (gtype === 8 || gtype === 9) enter = true;
          if (enter) walk(pos + 24, gend, depth + 1);
          pos = gend; continue;
        }
        if (h.tag === "CELL") {
          try { const f = campi(dati(pos, h)); const ed = f.EDID ? f.EDID.toString("latin1").replace(/\0.*$/, "") : ""; if (/brokenhelm/i.test(ed)) { celle.push({ id: h.id, ed: ed }); if (!target) target = { id: h.id, ed: ed }; } } catch (e) { }
        } else if ((h.tag === "REFR" || h.tag === "ACHR") && target) {
          try {
            const f = campi(dati(pos, h)); const r = { tag: h.tag, id: h.id, base: f.NAME ? f.NAME.readUInt32LE(0) : 0, dis: (h.flags & 0x800) ? 1 : 0 };
            if (f.DATA && f.DATA.length >= 24) { r.p = [f.DATA.readFloatLE(0), f.DATA.readFloatLE(4), f.DATA.readFloatLE(8)].map(Math.round); r.rz = Math.round(f.DATA.readFloatLE(20) * 180 / Math.PI); }
            if (f.XTEL && f.XTEL.length >= 16) r.tel = { porta: f.XTEL.readUInt32LE(0), p: [f.XTEL.readFloatLE(4), f.XTEL.readFloatLE(8), f.XTEL.readFloatLE(12)].map(Math.round) };
            if (f.XLOC && f.XLOC.length >= 1) r.lock = f.XLOC.readUInt8(0);
            refs.push(r);
          } catch (e) { }
        }
        pos += 24 + h.size;
      }
    };
    try { walk(0, _fs.fstatSync(fd).size, 0); } catch (e) { dlog("ESM: errore lettura " + e); }
    try { _fs.closeSync(fd); } catch (e) { }
    if (!target) { dlog("ESM: cella BrokenHelmHollow NON trovata"); return null; }
    // nome e tipo delle basi
    refs.forEach(function (r) { try { const rr = mp.lookupEspmRecordById(r.base); const rc = rr && rr.record; if (rc) { r.t = String(rc.type); r.ed = String(rc.editorId || ""); } } catch (e) { } });
    // porta esterna: la destinazione delle porte interne; dalla porta esterna si legge il punto d'arrivo dentro la grotta
    const esterne = [];
    refs.filter(function (r) { return r.tel; }).forEach(function (r) {
      const e = { id: r.tel.porta, fuori: r.tel.p, interna: r.id, arrivo: null, pos: null };
      try {
        const rr = mp.lookupEspmRecordById(r.tel.porta); const rc = rr && rr.record; const fl = (rc && rc.fields) || [];
        const bytes = function (t) { const x = fl.find(function (q) { return q.type === t; }); if (!x) return null; const b = Buffer.alloc(x.data.length); for (let i = 0; i < x.data.length; i++) b[i] = x.data[i]; return b; };
        const xt = bytes("XTEL"), da = bytes("DATA");
        if (xt && xt.length >= 16) e.arrivo = [xt.readFloatLE(4), xt.readFloatLE(8), xt.readFloatLE(12)].map(Math.round);
        if (da && da.length >= 12) e.pos = [da.readFloatLE(0), da.readFloatLE(4), da.readFloatLE(8)].map(Math.round);
      } catch (x) { }
      esterne.push(e);
    });
    const out = { cella: target.id, cellaEd: target.ed, celleTrovate: celle, porte: esterne, refs: refs, letto: new Date().toISOString(), ms: Date.now() - t0 };
    scrivi(ESM_FILE, out);
    dlog("ESM: cella " + target.ed + " (" + target.id.toString(16) + "), " + refs.length + " riferimenti, porte verso l'esterno " + esterne.map(function (e) { return e.id.toString(16); }).join(",") + " in " + out.ms + " ms");
    return out;
  }

  // ---------- 2) punti di spawn: dai banditi originali di Skyrim (stessi posti), modificabili in gioco ----------
  const d2 = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  function puntiDefault(E) {
    const ach0 = E.refs.filter(function (r) { return r.tag === "ACHR" && r.p; });
    const ach = ach0.some(function (r) { return /bandit/i.test(r.ed || ""); }) ? ach0.filter(function (r) { return /bandit/i.test(r.ed || ""); }) : ach0;   // solo i banditi (niente animali o prigionieri)
    const arcieri = ach.filter(function (r) { return /missile|archer|bow/i.test(r.ed || ""); });
    const boss = ach.filter(function (r) { return /boss|chief/i.test(r.ed || "") && arcieri.indexOf(r) < 0; });
    const mischia = ach.filter(function (r) { return arcieri.indexOf(r) < 0 && boss.indexOf(r) < 0; });
    const porta = E.porte[0] || {};
    const intDoor = E.refs.find(function (r) { return r.id === porta.interna; });
    const entrata = porta.arrivo || (intDoor && intDoor.p) || (ach[0] && ach[0].p) || [0, 0, 0];
    const conts = E.refs.filter(function (r) { return r.t === "CONT" && r.p && !r.dis; });
    let cesta = conts.find(function (r) { return /banditchestboss/i.test(r.ed || ""); }) || conts.find(function (r) { return /boss/i.test(r.ed || ""); });
    if (!cesta) { const cx = ach.length ? [ach.reduce(function (s, r) { return s + r.p[0]; }, 0) / ach.length, ach.reduce(function (s, r) { return s + r.p[1]; }, 0) / ach.length] : entrata; cesta = conts.filter(function (r) { return /treas/i.test(r.ed || ""); }).sort(function (a, b) { return d2(a.p, cx) - d2(b.p, cx); })[0]; }
    const c = cesta ? cesta.p : (ach[0] ? ach[0].p : entrata);
    const pt = function (r) { return { x: r.p[0], y: r.p[1], z: r.p[2], r: r.rz || 0 }; };
    const intorno = function (k, R) { const a = k * 1.3; return { x: Math.round(c[0] + Math.cos(a) * R), y: Math.round(c[1] + Math.sin(a) * R), z: c[2], r: 0 }; };
    const usati = [];
    const prendi = function (lista) { const r = lista.find(function (q) { return usati.indexOf(q) < 0; }); if (r) usati.push(r); return r; };
    const capoR = prendi(boss) || prendi(mischia.slice().sort(function (a, b) { return d2(b.p, entrata) - d2(a.p, entrata); }));
    const P = { capo: capoR ? pt(capoR) : intorno(0, 250), banditi: [], arcieri: [] };
    const vicini = mischia.slice().sort(function (a, b) { return d2(a.p, c) - d2(b.p, c); });
    for (let i = 0; i < 3; i++) { const r = prendi(vicini); P.banditi.push(r ? pt(r) : intorno(i + 1, 300)); }
    for (let i = 0; i < 4; i++) { const r = prendi(arcieri) || prendi(ach); P.arcieri.push(r ? pt(r) : intorno(i + 4, 650)); }
    const dx = c[0] - entrata[0], dy = c[1] - entrata[1], L = Math.hypot(dx, dy) || 1;
    P.entrata = { x: entrata[0], y: entrata[1], z: entrata[2] };
    P.roccia = { x: Math.round(entrata[0] + dx / L * 600), y: Math.round(entrata[1] + dy / L * 600), z: entrata[2] };   // da tarare in gioco: elmorotto_qui_roccia
    P.cesta = cesta ? { id: cesta.id, base: cesta.base, x: c[0], y: c[1], z: c[2] } : null;
    P.nota = "Punti presi dai banditi originali di Skyrim in questa grotta (" + ach.length + " trovati: " + arcieri.length + " arcieri, " + boss.length + " capi). Si cambiano in gioco con elmorotto_qui_<punto>.";
    return P;
  }
  function carica() {
    if (DG.E && DG.P) return true;
    let E = leggi(ESM_FILE, null);
    if (!E || !E.cella) { if (Date.now() - (DG.esmProva || 0) < 600000) return false; DG.esmProva = Date.now(); E = leggiEsm(); }   // se fallisce riprova ogni 10 minuti
    if (!E) return false;
    DG.E = E; DG.cella = E.cella.toString(16) + ":Skyrim.esm"; DG.cellaMin = DG.cella.toLowerCase();   // il server vuole "Skyrim.esm" con la maiuscola
    DG.porte = E.porte.map(function (p) { return p.id; });
    let P = leggi(PUNTI_FILE, null);
    if (!P || !P.entrata) { P = puntiDefault(E); scrivi(PUNTI_FILE, P); dlog("punti di spawn creati da Skyrim.esm -> " + PUNTI_FILE); }
    DG.P = P;
    return true;
  }

  // ---------- 3) giocatori dentro la grotta ----------
  function dentro() {
    const out = [];
    onlineUsers().forEach(function (u) {
      try {
        const a = mp.getUserActor(u); if (!a) return; const ld = mp.get(a, "locationalData");
        if (!ld || String(ld.cellOrWorldDesc).toLowerCase() !== DG.cellaMin) return;
        out.push({ u: u, a: a, pid: profileOfUser(u), pos: ld.pos, vivo: mp.get(a, "isDead") !== true });
      } catch (e) { }
    });
    Object.keys(global.__rbFakePlayers || {}).forEach(function (k) { const f = global.__rbFakePlayers[k]; if (f.cella === DG.cella) out.push({ u: -1, a: 0, pid: k, pos: f.pos, vivo: f.vivo !== false, finto: true }); });
    // set_player_N (prove): con i giocatori veri dentro ci sono altri giocatori SIMULATI, fino ad arrivare a N in tutto.
    // Stanno dove sta il primo giocatore vero, sono vivi finche' e' vivo almeno un giocatore vero, escono quando escono i veri.
    if (DG.setPlayer) {
      const veri = out.filter(function (p) { return !p.finto && p.u >= 0; });
      if (veri.length) { const vivoVero = veri.some(function (p) { return p.vivo; }); for (let i = veri.length; i < DG.setPlayer; i++) out.push({ u: -1, a: 0, pid: "simulato" + i, pos: veri[0].pos, vivo: vivoVero, finto: true, sim: true }); }
    }
    return out;
  }
  function vicinoPorta() {   // giocatori fuori, vicino alla porta esterna (per la serratura della porta)
    const out = []; const pe = (DG.E.porte[0] || {}).pos; if (!pe) return out;
    onlineUsers().forEach(function (u) { const p = PLAYERS[u]; if (p && p.world === 0x3c && Math.hypot(p.pos[0] - pe[0], p.pos[1] - pe[1]) < 4000) out.push({ u: u, a: mp.getUserActor(u), pid: profileOfUser(u) }); });
    return out;
  }
  const banner = function (lista, testo) { lista.forEach(function (p) { if (p.u >= 0) sendTo(p.u, { customPacketType: "rbBanner", text: testo }); }); dlog("scritta a " + lista.length + " giocatori: " + testo); };
  const avviso = function (lista, testo) { lista.forEach(function (p) { if (p.u >= 0) sendTo(p.u, { customPacketType: "rbNotify", text: testo }); }); };

  // ---------- 4) banditi ----------
  function vivo(id) { try { return !!DG.attori[id] && mp.get(id, "isDead") !== true; } catch (e) { return false; } }
  function equipaggia(id, kind) {
    try {
      const W = getWeaponIds(); const inv = mp.get(id, "inventory"); if (!inv || !inv.entries) return;
      const out = inv.entries.filter(function (e) { return !W.w.has(e.baseId) && !W.s.has(e.baseId) && FRECCE.indexOf(e.baseId) < 0; });
      if (kind === "bandito_arciere") { out.push({ baseId: LONGBOW, count: 1, worn: true }); out.push({ baseId: FRECCIA_FERRO, count: 40, worn: true }); }
      else { out.push({ baseId: STEEL_SWORD, count: 1, worn: true }); out.push({ baseId: STEEL_SHIELD, count: 1, worn: true }); }
      mpSet(id, "inventory", { entries: out });
    } catch (e) { dlog("equipaggiamento errore " + e); }
  }
  function nasci(p, kind, tipo, slot) {
    const id = mpPlace(kind === "bandito_capo" ? BASE_CAPO : (kind === "bandito_arciere" ? BASE_ARCIERE : BASE_BANDITO));
    mpSet(id, "locationalData", { cellOrWorldDesc: DG.cella, pos: [p.x, p.y, p.z + 20], rot: [0, 0, p.r || 0] });
    mpSet(id, "private.rbEvoked", true); mpSet(id, "private.rbTitle", TITOLI[kind]);
    DG.attori[id] = { kind: kind, tipo: tipo, slot: slot, home: [p.x, p.y, p.z], nato: Date.now() };
    if (slot) slot.id = id;
    (function (a) { setTimeout(function () { sanitizeInventory(a, "nascita"); }, 700); setTimeout(function () { equipaggia(a, kind); }, 900); })(id);
    applyOrcHp(id, kind);
    return id;
  }
  function slotsBase() {
    if (DG.base) return DG.base;
    const P = DG.P; DG.base = [{ p: P.capo, kind: "bandito_capo", id: 0 }];
    P.banditi.forEach(function (p) { DG.base.push({ p: p, kind: "bandito", id: 0 }); });
    P.arcieri.forEach(function (p) { DG.base.push({ p: p, kind: "bandito_arciere", id: 0 }); });
    return DG.base;
  }
  function baseRipulito() { const S = slotsBase(); return DG.baseNati && S.every(function (s) { return !s.id || !vivo(s.id); }); }
  function rinasciBase(motivo) {
    if (ST.conquistato) return 0;
    let n = 0; const S = slotsBase(); const coda = [];
    const tutti = /reset_dungeon|reset_all/.test(String(motivo || ""));   // comandi admin: rifaccio TUTTI i banditi (anche i vivi feriti o spostati), nuovi al loro posto
    S.forEach(function (s) { if (s.id && vivo(s.id) && !tutti) return; if (s.id) { if (tutti && vivo(s.id)) { try { mpDestroy(s.id); } catch (e) { } try { delete global.__rbHpScale[s.id]; } catch (e) { } } delete DG.attori[s.id]; } s.id = 0; coda.push(s); });
    n = coda.length; if (tutti) DG.triggered = false;
    if (coda.length) { DG.baseNati = false; DG.ripulitoGestito = false; }   // 24/11: finche' non sono nati tutti, la conquista non deve partire (prima partiva da sola dopo elmorotto_on)
    let i = 0; const t = setInterval(function () {
      for (let c = 0; c < 2 && i < coda.length; c++, i++) { try { nasci(coda[i].p, coda[i].kind, "base", coda[i]); } catch (e) { dlog("nascita errore " + e); } }
      if (i >= coda.length) { clearInterval(t); DG.baseNati = true; salva(); }
    }, 600);
    if (!cestaId() && !DG.cestaInCreazione) {   // cesta creata dal server (quella di Skyrim nel gioco e' spenta): nasce accanto a un bandito appena nato
      DG.cestaInCreazione = true;
      setTimeout(function () { DG.cestaInCreazione = false; try { if (creaCestaAccanto()) riempiCesta(motivo + ", cesta nuova"); } catch (x) { dlog("cesta nuova errore " + x); } }, 6000);
    } else riempiCesta(motivo);
    DG.prossimoReset = Date.now() + RESET_MS; DG.triggered = false;
    dlog("reset (" + motivo + "): rinascono " + coda.length + " banditi, cesta rifatta; prossimo reset tra 60 minuti");
    return coda.length;
  }
  function rimettiACasa(motivo) {   // nessuno dentro: i banditi vivi tornano al LORO punto di spawn a vita piena (rifatti nuovi); i morti restano morti fino al reset dell'ora
    const S = slotsBase(); let n = 0;
    S.forEach(function (s) {
      if (!s.id || !vivo(s.id)) return;
      const A0 = DG.attori[s.id]; if (A0 && Date.now() - (A0.nato || 0) < 30000) return;   // appena nato: e' gia' al suo posto
      let lontano = false, ferito = false;
      try { const ps = mp.get(s.id, "pos"); lontano = !!ps && Math.hypot(ps[0] - s.p.x, ps[1] - s.p.y) > 250 || Math.abs(ps[2] - s.p.z) > 250; } catch (e) { }
      try { const sc = global.__rbHpScale[s.id]; ferito = sc ? sc.last < 0.999 : (getHp(s.id) < 0.999); } catch (e) { }
      if (!lontano && !ferito) return;
      const old = s.id; try { mpDestroy(old); } catch (e) { } delete DG.attori[old]; try { delete global.__rbHpScale[old]; } catch (e) { }
      s.id = 0; nasci(s.p, s.kind, "base", s); n++;
    });
    if (n) { salva(); dlog("nessun giocatore dentro (" + motivo + "): " + n + " banditi rifatti al loro punto di spawn"); }
    return n;
  }

  // ---------- 5) cesta ----------
  function cestaId() {
    if (ST.cesta) return ST.cesta;
    const C = DG.P.cesta; if (!C) return 0;
    if (C.id && !C.nuova) return C.id;
    return 0;
  }
  // 24/11: loot della cesta prima della conquista (deciso da Davide)
  const ARCO_CACCIA = 0x00013985;
  const SET_ACCIAIO = [0x13955, 0x13987, 0x13989, 0x1398A, 0x13984, 0x13983, 0x13954, 0x13951, 0x13953, 0x13952];   // scudo, spadone, spada, martello, ascione, ascia, elmo, stivali/gambali, guanti, armatura
  const FERRO_GREZZO = 0x00071CF3, LINGOTTO_FERRO = 0x0005ACE4, LINGOTTO_ACCIAIO = 0x0005ACE5, AMETISTA = 0x00063B46, LINGOTTO_ORICALCO = 0x0005AD99;
  function tiraCesta() {
    const e = []; const add = function (b, n) { const x = e.find(function (q) { return q.baseId === b; }); if (x) x.count += n; else e.push({ baseId: b, count: n }); };
    const uno = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    // 100%
    add(ARCO_CACCIA, 1);
    add(FRECCIA_ACCIAIO, 10);
    add(GOLD, rnd(40, 100));
    add(uno(SET_ACCIAIO), 1);
    const porz = rnd(1, 5); for (let i = 0; i < porz; i++) add(uno(CIBO), 1);
    // 30%: uno fra ferro grezzo (1-5), lingotti di ferro (1-2), lingotto d'acciaio
    if (Math.random() < 0.30) { const t = rnd(1, 3); if (t === 1) add(FERRO_GREZZO, rnd(1, 5)); else if (t === 2) add(LINGOTTO_FERRO, rnd(1, 2)); else add(LINGOTTO_ACCIAIO, 1); }
    // 10%: uno fra ametista e lingotto d'oricalco
    if (Math.random() < 0.10) add(Math.random() < 0.5 ? AMETISTA : LINGOTTO_ORICALCO, 1);
    return e;
  }
  function riempiCesta(motivo) {
    const id = cestaId(); if (!id) { dlog("cesta: nessuna cesta trovata (usa elmorotto_qui_cesta)"); return; }
    try { const e = tiraCesta(); mpSet(id, "inventory", { entries: e }); DG.cestaAperta = false; dlog("cesta " + id.toString(16) + " riempita (" + motivo + "): " + e.map(function (x) { return x.baseId.toString(16) + "x" + x.count; }).join(", ")); }
    catch (e) {
      dlog("cesta " + id.toString(16) + " errore riempimento: " + e);
      if (!ST.cesta && !DG.cestaRifatta) { DG.cestaRifatta = true; setTimeout(function () { try { if (creaCestaAccanto()) riempiCesta(motivo + ", cesta nuova"); } catch (x) { dlog("cesta nuova errore " + x); } }, 6000); }
    }
  }
  function creaCestaAccanto() {   // la cesta di Skyrim non risponde al server: ne metto una uguale nello stesso punto (spostata accanto a un bandito vivo, come i forzieri dei giganti)
    const C = DG.P.cesta; if (!C) return 0;
    const anc = Object.keys(DG.attori).map(Number).find(function (k) { return vivo(k) && DG.attori[k].tipo === "base"; }); if (!anc) { dlog("cesta nuova: nessun bandito vivo come riferimento"); return 0; }
    const ap = mp.get(anc, "pos"); const id = mpPlace(C.base || 0x0002064F);
    mp.callPapyrusFunction("method", "ObjectReference", "MoveTo", forma(id), [forma(anc), C.x - ap[0], C.y - ap[1], C.z - ap[2], false]);
    try { mp.callPapyrusFunction("method", "ObjectReference", "Enable", forma(id), [false]); } catch (e) { }
    try { if (C.id) mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(C.id), [false]); } catch (e) { }
    ST.cesta = id; salva(); dlog("cesta nuova " + id.toString(16) + " al posto di quella di Skyrim"); return id;
  }
  function creaCestaQui(actor) {   // elmorotto_qui_cesta: nuova cesta dove sta l'admin (la cesta originale di Skyrim viene spenta)
    const C = DG.P.cesta || {}; const base = C.base || 0x0002064F;   // TreasBanditChestBoss
    const id = mpPlace(base);
    mp.callPapyrusFunction("method", "ObjectReference", "MoveTo", forma(id), [forma(actor), 0, 0, 0, true]);
    try { mp.callPapyrusFunction("method", "ObjectReference", "Enable", forma(id), [false]); } catch (e) { }
    const vecchia = cestaId(); if (vecchia) { try { mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(vecchia), [false]); } catch (e) { } }
    ST.cesta = id; salva();
    if (!ST.conquistato) riempiCesta("cesta nuova");
    return id;
  }
  function haChiave(actor) {
    try { const inv = mp.get(actor, "inventory"); return !!(inv && inv.entries && inv.entries.some(function (e) { return (e.baseId === CHIAVE || e.baseId === CHIAVE_VECCHIA) && e.count > 0; })); } catch (e) { return false; }
  }
  function permesso(actor, rid) { const t = DG.permessi[actor + ":" + rid]; return !!(t && Date.now() - t < PERMESSO_MS); }

  // ---------- 6) codice che gira nel gioco ----------
  // serrature: valore { n, l: [[id server, livello, apri]], m: {n, t} }  (apri = questo giocatore ha la chiave o ha scassinato)
  // Il client di Reborn RP manda al server le righe della console che contengono 'Script command ... not found' (pacchetto rbDbg):
  // i comandi elmorotto_ e gli eventi dello scasso passano da li' (come i comandi trasforma_).
  // Nel gioco le ceste/porte create dal server hanno l'attivazione bloccata da SkyMP (le apre il server). Per avere il minigioco dello scasso
  // si usa il sistema dei forzieri dei giganti: elenco globalThis.__rbGigChiusiLocal + pacchetti rbGigScasso / rbGigAperto (vedi skymp5-client.js).
  // valore: { n, l: [[id server, livello, apri, (x, y, z, angolo per la cesta creata dal server)]], m: {n, t} }
  const OWNER_JS = [
    "var sp = ctx.sp, st = ctx.state, now = Date.now();",
    "var say = function (t) { try { sp.printConsole(t); } catch (e) { } };",
    // comandi corti: il client di Reborn RP inoltra al server le righe 'evoca_<nome>_<numero>' senza limite (le righe 'Script command' solo le prime 20)
    "var v = ctx.value; if (!v) return;",
    "if (v.m && st.dgM !== v.m.n) { st.dgM = v.m.n; if (!v.m.ts || Math.abs(now - v.m.ts) < 15000) say(v.m.t); }",
    "if (v.q && st.dgQ !== v.q.n) { st.dgQ = v.q.n; for (var j = 0; j < v.q.b.length; j++) { try { var bid = ctx.getFormIdInClientFormat(v.q.b[j][0]); var a = sp.Actor.from(sp.Game.getFormEx(bid)); if (!a) { say('[DGSONDA] ' + v.q.b[j][1] + ' non caricato'); continue; } var w = a.getEquippedWeapon(false), w2 = a.getEquippedWeapon(true), sh = a.getEquippedShield(); say('[DGSONDA2] ' + v.q.b[j][1] + ' frecce ferro=' + a.getItemCount(sp.Game.getFormEx(0x1397D)) + ' acciaio=' + a.getItemCount(sp.Game.getFormEx(0x1397F)) + ' combatte=' + a.isInCombat() + ' bersaglio=' + (a.getCombatTarget() ? a.getCombatTarget().getFormID().toString(16) : '-') + ' arma=' + (w ? w.getName() : '-')); say('[DGSONDA] ' + v.q.b[j][1] + ' ' + v.q.b[j][0].toString(16) + ' vitaBase=' + a.getBaseActorValue('Health') + ' vita=' + Math.round(a.getActorValue('Health')) + ' livello=' + a.getLevel() + ' arma=' + (w ? w.getName() : '-') + ' sinistra=' + (w2 ? w2.getName() : '-') + ' scudo=' + (sh ? sh.getName() : '-') + ' arco=' + (a.getEquippedItemType(1) === 7) + ' pos=' + Math.round(a.getPositionX()) + ',' + Math.round(a.getPositionY()) + ',' + Math.round(a.getPositionZ()) + ' combatte=' + a.isInCombat() + ' scudiAcciaio=' + a.getItemCount(sp.Game.getFormEx(0x13955)) + ' frecceFerro=' + a.getItemCount(sp.Game.getFormEx(0x1397D)) + ' bersaglio=' + (a.getCombatTarget() ? a.getCombatTarget().getFormID().toString(16) : '-')); } catch (e) { say('[DGSONDA] errore ' + e); } } }",
    "if (now - (st.dgT || 0) < 300) return; st.dgT = now;",
    // banditi del dungeon: finche' sono calmi (nessuno ha superato la roccia) stanno fermi al loro posto; spada+scudo e arco sempre in mano
    "var H = v.h || [];",
    "for (var k = 0; k < H.length; k++) {",
    "  try {",
    "    var hid = ctx.getFormIdInClientFormat(H[k][0]); if (!hid) continue; var ba = sp.Actor.from(sp.Game.getFormEx(hid)); if (!ba || ba.isDead()) continue;",
    "    st.eq = st.eq || {}; if (!st.eq[hid] || now - st.eq[hid] > 5000) { st.eq[hid] = now; try { if (H[k][5] === 1 && !ba.getEquippedShield()) { var shf = sp.Game.getFormEx(0x13955); if (shf) ba.equipItem(shf, false, true); } if (H[k][5] === 2) { var arF = sp.Game.getFormEx(0x1397D); if (arF && ba.getItemCount(arF) < 10) { ba.addItem(arF, 40, true); ba.equipItem(arF, false, true); } } if (H[k][5] === 2 && ba.getEquippedItemType(1) !== 7) { var bw = sp.Game.getFormEx(0x3B562); if (bw && ba.getItemCount(bw) > 0) ba.equipItem(bw, false, true); var ar = sp.Game.getFormEx(0x1397D); if (ar && ba.getItemCount(ar) > 0) ba.equipItem(ar, false, true); } } catch (e) { } }",
    // dopo la roccia: tolgo la calma (Aggressione 0 messa dal sistema fauna) e li mando all'attacco se non combattono
    // 27/11: banditi della conquista (tipo 3). Il gioco a volte li fa comparire davanti al giocatore e poi li sposta: finche' non sono stati visti
    // almeno una volta vicino all'entrata li tengo INVISIBILI (alpha 0) e li rimetto all'entrata; appena ci sono, tornano visibili.
    "    if (H[k][5] === 3) { st.wok = st.wok || {}; var wx = ba.getPositionX() - H[k][1], wy = ba.getPositionY() - H[k][2]; var wd = wx * wx + wy * wy;",
    "      if (!st.wok[hid]) { if (wd < 500 * 500) { st.wok[hid] = now; try { ba.setAlpha(1.0, false); } catch (x) { } } else { try { ba.setAlpha(0.0, false); ba.setPosition(H[k][1], H[k][2], H[k][3] + 10); } catch (x) { } } }",
    "    }",
    // 27/11: bandito in combattimento ma fermo (non si avvicina) per 6 s e lontano dal giocatore: lo tolgo dal combattimento e lo rimando all'attacco
    "    if (!v.c) { try { st.mv = st.mv || {}; var pl6 = sp.Game.getPlayer(); var m6 = st.mv[hid]; var px6 = ba.getPositionX(), py6 = ba.getPositionY();",
    "      if (!m6 || Math.abs(px6 - m6.x) + Math.abs(py6 - m6.y) > 60) { st.mv[hid] = { x: px6, y: py6, t: now }; }",
    "      else if (now - m6.t > 6000 && pl6 && !pl6.isDead() && ba.getDistance(pl6) > 350 && ba.getDistance(pl6) < 6000) { st.mv[hid] = { x: px6, y: py6, t: now }; try { ba.stopCombat(); ba.evaluatePackage(); ba.startCombat(sp.Actor.from(pl6)); } catch (x) { } }",
    "    } catch (x) { } }",
    "    if (!v.c) { try { if (ba.getActorValue('Aggression') < 1) ba.setActorValue('Aggression', 1); if (ba.getActorValue('Confidence') < 3) ba.setActorValue('Confidence', 4); } catch (x) { }",
    "      try { if (!ba.isInCombat()) { var pl = sp.Game.getPlayer(); st.sc = st.sc || {}; if (pl && !pl.isDead() && ba.getDistance(pl) < 6000 && (!st.sc[hid] || now - st.sc[hid] > 1500)) { st.sc[hid] = now; ba.startCombat(sp.Actor.from(pl)); } } } catch (x) { }",
    "      continue; }",
    "    if (ba.isInCombat()) continue;",
    "    var ddx = ba.getPositionX() - H[k][1], ddy = ba.getPositionY() - H[k][2], ddz = ba.getPositionZ() - H[k][3];",
    "    if (Math.sqrt(ddx * ddx + ddy * ddy) > 300 || Math.abs(ddz) > 250) { ba.setPosition(H[k][1], H[k][2], H[k][3] + 10); ba.setAngle(0, 0, H[k][4] || 0); }",
    "  } catch (e) { }",
    "}",
    // 27/11: chiavi del dungeon a terra (oggetti del server). Il gioco a volte le crea senza modello o spente: le accendo, ricarico il modello
    // e le rimetto nel punto del server (al massimo ogni 2 s per chiave).
    "var K = v.k || []; st.kk = st.kk || {};",
    "for (var q = 0; q < K.length; q++) { try {",
    "  var kl = ctx.getFormIdInClientFormat(K[q][0]); if (!kl) continue; var kr = sp.ObjectReference.from(sp.Game.getFormEx(kl)); if (!kr) continue;",
    "  var ks = st.kk[kl] || (st.kk[kl] = { t: 0, n: 0 }); if (now - ks.t < 2000) continue; ks.t = now;",
    "  var kpl = sp.Game.getPlayer(); if (!kpl) continue; var kdx = kpl.getPositionX() - K[q][1], kdy = kpl.getPositionY() - K[q][2]; if (kdx * kdx + kdy * kdy > 4000 * 4000) continue;",   // distanza dal punto del SERVER (la copia nel gioco puo' essere lontanissima)
    "  if (kr.isDisabled()) { kr.enable(false); }",
    "  if (Math.abs(kr.getPositionX() - K[q][1]) > 30 || Math.abs(kr.getPositionY() - K[q][2]) > 30 || Math.abs(kr.getPositionZ() - K[q][3]) > 60) { kr.setPosition(K[q][1], K[q][2], K[q][3]); }",
    "  if (!kr.is3DLoaded()) { kr.disable(false); kr.enable(false); }",
    "} catch (e) { } }",
    "var L = v.l || [], G = globalThis.__rbGigChiusiLocal = globalThis.__rbGigChiusiLocal || {};",
    "for (var i = 0; i < L.length; i++) {",
    "  var rid = L[i][0], lvl = L[i][1], ok = L[i][2], lid = rid, porta = rid < 0xff000000;",
    "  if (!porta) { try { lid = ctx.getFormIdInClientFormat(rid); } catch (e) { lid = 0; } }",
    "  if (!lid) continue; var r = null; try { r = sp.ObjectReference.from(sp.Game.getFormEx(lid)); } catch (e) { } if (!r) continue;",
    // 27/11 sera: il gioco crea la cesta spenta accanto al giocatore e poi la porta al suo posto e la accende da solo (come i personaggi).
    // Se il nostro codice la accendeva/spostava in quel momento, restava invisibile: ora aspetto 6 s dalla prima volta che la vedo.
    "  st.cv = st.cv || {}; if (!st.cv[lid]) st.cv[lid] = now;",
    "  if (L[i].length >= 6 && now - st.cv[lid] > 6000) { try { if (r.isDisabled()) r.enable(false); if (Math.abs(r.getPositionX() - L[i][3]) > 25 || Math.abs(r.getPositionY() - L[i][4]) > 25 || Math.abs(r.getPositionZ() - L[i][5]) > 25) { r.setPosition(L[i][3], L[i][4], L[i][5]); r.setAngle(0, 0, L[i][6] || 0); } } catch (e) { }",
    // 24/11: la cesta creata dal server nasceva spenta all'entrata; riaccesa e spostata restava INVISIBILE (modello 3D non ricaricato) ma apribile.
    // Se e' accesa, il giocatore e' vicino e il modello non e' caricato: la spengo e la riaccendo (ricarica il modello), al massimo ogni 3 s.
    "    try { st.r3 = st.r3 || {}; var pl3 = sp.Game.getPlayer(); if (!r.isDisabled() && !r.is3DLoaded() && pl3 && r.getDistance(pl3) < 5000) { var f3 = st.r3[lid] || (st.r3[lid] = { t: 0, fase: 0 }); if (f3.fase === 1 && now - f3.t > 250) { r.enable(false); f3.fase = 0; f3.t = now; f3.n = (f3.n || 0) + 1; } else if (f3.fase === 0 && now - f3.t > 3000) { r.disable(false); f3.fase = 1; f3.t = now; } } else if (st.r3[lid] && st.r3[lid].fase === 1 && r.isDisabled()) { r.enable(false); st.r3[lid].fase = 0; } } catch (e) { } }",
    "  try {",
    "    if (ok) { if (G[lid]) { delete G[lid]; } if (r.isLocked()) r.lock(false, false); r.blockActivation(true);",
    "      continue; }",
    "    var e = G[lid] || (G[lid] = { rid: rid, lvl: lvl, chiuso: false, picked: false, dg: 1 }); e.lvl = lvl;",
    "    if (e.picked) { r.blockActivation(true); continue; }",   // 24/11: la cesta scassinata la fa aprire dal server il client (skymp5-client.js, RB-DUNGEON)
    "    var lpAperto = false; try { lpAperto = sp.Ui.isMenuOpen('Lockpicking Menu'); } catch (x) { } if (lpAperto) continue;",   // durante lo scasso non richiudo (prima la serratura si richiudeva appena scassinata)
    "    r.blockActivation(false); if (!r.isLocked()) r.lock(true, false); if (r.getLockLevel() !== lvl) r.setLockLevel(lvl);",
    "  } catch (e) { }",
    "}",
  ].join("\n");
  try { mp.makeProperty("rbDung", { isVisibleByOwner: true, isVisibleByNeighbors: false, updateOwner: OWNER_JS, updateNeighbor: "" }); dlog("proprieta' rbDung registrata"); } catch (e) { dlog("makeProperty errore: " + e); }
  // 24/11: i comandi corti arrivano dal pacchetto rbDbg del client (skymp5-client.js inoltra le righe 'Script command ... not found').
  // Nota: il codice mandato dal server NON puo' agganciare la console (sp.on / execute danno 'hook inside hook context'),
  // quindi il limite di 20 righe del client va tolto nel file skymp5-client.js del gioco (vedi dungeon-elmo-rotto.md).
  function normCmd(c) {   // accetta anche le forme senza trattino basso / senza numero
    c = String(c || "").toLowerCase();
    c = c.replace(/^godmod_?on$/, "godmod_on").replace(/^godmod_?off$/, "godmod_off");
    c = c.replace(/^set_?player(_\d+)?$/, function (x, n) { return "set_player" + (n || ""); });
    c = c.replace(/^reset_?dungeon(_\d+)?$/, function (x, n) { return "reset_dungeon" + (n || "_1"); });
    c = c.replace(/^reset_?all(_\d+)?$/, function (x, n) { return "reset_all" + (n || "_1"); });
    return c;
  }
  mp._rbDungCmd = function (actorId, cmd) {
    try {
      const c = normCmd(cmd); const u = mp.getUserByActor(actorId);
      const k = u + ":" + c; DG.ultimoCmd = DG.ultimoCmd || {}; if (DG.ultimoCmd[k] && Date.now() - DG.ultimoCmd[k] < 1500) return; DG.ultimoCmd[k] = Date.now();
      dlog("comando console (canale nuovo) da " + u + ": " + c);
      if (c === "set_player") { messaggioConsole(actorId, "Scrivi il numero attaccato con il trattino basso: set_player_8 (oppure set_player_1 ... set_player_7, set_player_0 per spegnere)"); return; }
      mp._rbDungeon(actorId, "cmd", c, 0);
    } catch (e) { dlog("errore comando console: " + e); }
  };
  global.__rbDungEvoca = function (userId, nome, qta) {   // arriva come pacchetto rbSpawn con nome 'dungeon_<comando>'
    const b = String(nome || "").toLowerCase().replace(/^dungeon_/, ""); const n = Number(qta);
    let c = b;
    if (b === "set_player" || b === "reset_dungeon" || b === "reset_all") c = (n === 99) ? (b === "set_player" ? "set_player" : b + "_1") : b + "_" + n;
    const actor = mp.getUserActor(userId); if (!actor) return;
    dlog("comando console (via evoca) da " + userId + ": " + c);
    mp._rbDungCmd(actor, c);
  };
  global.__rbDungConsole = function (userId, testo) {   // chiamata dal gestore rbDbg (righe della console del giocatore)
    const ev = /elmorotto_evento_(scasso|aperto)_(\d+)_(\d+)_\d+/i.exec(testo);
    const actor = mp.getUserActor(userId); if (!actor) return;
    if (ev) { mp._rbDungeon(actor, ev[1].toLowerCase(), Number(ev[2]), Number(ev[3])); return; }
    const m = /Script command "(elmo_?rotto_[a-zA-Z0-9_]+|godmod_on|godmod_off|set_player_\d+|reset_dungeon_\d+|reset_all_\d+)"/i.exec(testo); if (!m) return;
    const k = userId + ":" + m[1].toLowerCase(); DG.ultimoCmd = DG.ultimoCmd || {}; if (DG.ultimoCmd[k] && Date.now() - DG.ultimoCmd[k] < 1500) return; DG.ultimoCmd[k] = Date.now();
    mp._rbDungeon(actor, "cmd", m[1].toLowerCase(), 0);
  };

  function messaggioConsole(actor, testo) {   // scritta nella console del giocatore (e notifica in alto a sinistra)
    DG.msgN++; const v = Object.assign({}, DG.prop[actor] || { n: 0, l: [] }, { m: { n: DG.msgN, t: testo, ts: Date.now() } }); DG.prop[actor] = v;
    try { mpSet(actor, "rbDung", v); } catch (e) { }   // 27/11: solo in console (niente scritte di prova sullo schermo)
  }
  DG.chiusiPer = {};
  global.__rbDungChiusi = function (u) { return DG.chiusiPer[u] || []; };   // usato da gigInviaForzieri (elenco dei forzieri chiusi per quel giocatore)
  function casaLista() {   // [id, x, y, z, angolo, 1 = spada e scudo | 2 = arco] dei banditi del dungeon vivi
    const out = []; (DG.base || []).forEach(function (s) { if (s.id && vivo(s.id)) out.push([s.id, s.p.x, s.p.y, s.p.z, s.p.r || 0, s.kind === "bandito_arciere" ? 2 : 1]); });
    Object.keys(DG.attori).forEach(function (k) { const A = DG.attori[k]; if (A.tipo === "ondata" && vivo(Number(k))) out.push([Number(k), A.home[0], A.home[1], A.home[2], 0, 3]); });   // 24/11: banditi della conquista
    return out;
  }
  function inviaSerrature() {   // ogni 2 s, ai giocatori dentro la grotta o vicini alla porta
    nomeChiavi();
    // tutti i giocatori online ricevono la proprieta' (anche lontani dal dungeon): serve per i comandi corti da console (godmod_on, set_player_N, ...)
    try { onlineUsers().forEach(function (u) { const a = mp.getUserActor(u); if (a && !DG.prop[a]) { DG.prop[a] = { n: 1, l: [] }; try { mpSet(a, "rbDung", DG.prop[a]); } catch (e) { } } }); } catch (e) { }
    const lista = dentro().concat(vicinoPorta()).filter(function (p) { return !p.finto && p.a; });
    const Kc = Object.keys(ST.chiaviTerra || {}).map(function (k) { const id = Number(k); try { const q = mp.get(id, "pos"); return [id, Math.round(q[0]), Math.round(q[1]), Math.round(q[2])]; } catch (e) { return null; } }).filter(function (x) { return x; });
    const cid = cestaId();
    const CP = DG.P.cesta || {};
    const cesta = function (lvl, ok) { const e = [cid, lvl, ok]; if (ST.cesta) e.push(CP.x, CP.y, CP.z, CP.r || 0); return e; };   // cesta creata dal server: il gioco la accende e la tiene nel punto giusto
    lista.forEach(function (p) {
      const L = [];
      if (ST.conquistato) {
        const k = haChiave(p.a);
        DG.porte.forEach(function (d) { L.push([d, LVL_PORTA, k || permesso(p.a, d)]); });
        if (cid) L.push(cesta(LVL_GILDA, k || permesso(p.a, cid)));
      } else if (cid) L.push(cesta(LVL_CESTA, DG.cestaAperta));
      const chiusi = L.filter(function (e) { return !e[2]; }).map(function (e) { return e[0]; });
      const cambio = JSON.stringify(DG.chiusiPer[p.u] || []) !== JSON.stringify(chiusi); DG.chiusiPer[p.u] = chiusi;
      if (cambio) { try { gigInviaForzieri(); } catch (e) { } }
      const old = DG.prop[p.a] || { n: 0, l: [], m: null };
      const Hc = casaLista(), calmi = !DG.triggered && !DG.claim;
      if (JSON.stringify(old.l) === JSON.stringify(L) && JSON.stringify(old.h || []) === JSON.stringify(Hc) && !!old.c === calmi && JSON.stringify(old.k || []) === JSON.stringify(Kc)) return;
      const v = { n: (old.n || 0) + 1, l: L, m: old.m, q: old.q, h: Hc, c: calmi, k: Kc }; DG.prop[p.a] = v;
      try { mpSet(p.a, "rbDung", v); } catch (e) { }
    });
    // 27/11: chiavi a terra a TUTTI i giocatori online (anche fuori dal dungeon): il gioco le accende e le rimette al loro posto se non si vedono
    const dentroA = lista.map(function (p) { return p.a; });
    try { onlineUsers().forEach(function (u) { const a = mp.getUserActor(u); if (!a || dentroA.indexOf(a) >= 0) return; const old = DG.prop[a] || { n: 0, l: [] };
      if (JSON.stringify(old.k || []) === JSON.stringify(Kc) && !(old.l && old.l.length) && !(old.h && old.h.length)) return;
      const v = { n: (old.n || 0) + 1, l: [], m: old.m, q: old.q, h: [], c: old.c, k: Kc }; DG.prop[a] = v; try { mpSet(a, "rbDung", v); } catch (e) { } }); } catch (e) { }
  }

  // ---------- 7) IA: i banditi sono guidati dal gioco del giocatore (sistema rbFauna, come giganti e animali) ----------
  // 24/11: ogni bandito punta il giocatore piu' vicino e lo TIENE; se quel giocatore si allontana (oltre 1500) e un altro e' piu' vicino,
  // passa al piu' vicino e tiene lui. A pari distanza (entro 50) ne sceglie uno a caso. Se il bersaglio muore o esce dal dungeon, cambia.
  function scegliBersaglio(id, A, vivi) {
    if (!vivi.length) { A.tgt = null; return null; }
    let bp = null; try { bp = mp.get(id, "pos"); } catch (e) { }
    if (!bp) return A.tgt || null;
    const dist = vivi.map(function (p) { return { pid: p.pid, d: Math.hypot(p.pos[0] - bp[0], p.pos[1] - bp[1], p.pos[2] - bp[2]) }; }).sort(function (a, b) { return a.d - b.d; });
    const cur = A.tgt != null ? dist.find(function (x) { return String(x.pid) === String(A.tgt); }) : null;
    if (cur && !(cur.d > 1500 && dist[0].d < cur.d - 50)) return cur.pid;
    const pari = dist.filter(function (x) { return x.d - dist[0].d <= 50; });
    const scelto = pari[Math.floor(Math.random() * pari.length)].pid;
    if (String(scelto) !== String(A.tgt)) { A.tgt = scelto; if ((DG.tgtLog = (DG.tgtLog || 0) + 1) <= 40) dlog("bandito " + id.toString(16) + " punta il giocatore " + scelto + " (a " + Math.round(dist[0].d) + ")"); }
    return scelto;
  }
  function inviaIA(D) {
    if (!D.length) return;
    const ids = Object.keys(DG.attori).filter(function (k) { return vivo(Number(k)); });
    if (!ids.length) return;
    const tp = {}; D.forEach(function (p) { if (!p.finto) tp[p.pid] = p.a; });
    const vivi = D.filter(function (p) { return !p.finto && p.vivo && p.pos; });
    const list = ids.map(function (k) {
      const A = DG.attori[k]; const ostile = (A.tipo === "ondata" || DG.triggered) ? 2 : 0;
      const tgt = ostile ? scegliBersaglio(Number(k), A, vivi) : null;
      return [Number(k), A.home[0], A.home[1], A.home[2], 12000, ostile, 9000, tgt, 1];   // 1 = calmi finche' il server non dice di attaccare (prima della roccia)
    });
    D.forEach(function (p) { if (!p.finto) sendTo(p.u, { customPacketType: "rbFauna", list: list, tp: tp }); });
  }

  // ---------- 8) conquista ----------
  // 24/11 (scene decise da Davide): morte dell'ultimo bandito iniziale con 8+ giocatori vivi dentro ->
  //  +10 s  [Lore] incantesimo di richiamo (6 s) ; +5 s dopo  [Lore] spade sguainate (6 s) ; +10 s dopo  [OOC] MODALITA' CONQUISTA AVVIATA (6 s)
  //  +30 s dopo  UNA ondata di 24 banditi dall'entrata ; uccisi tutti -> COMPLETATA (6 s) e 5 s dopo [Lore] chiavi.
  //  Tutti a terra -> FALLITA ; tutti fuori dal dungeon -> ANNULLATA. In entrambi i casi il dungeon resta spento fino al prossimo spawn (ogni ora).
  const T_LORE1 = 10000, T_LORE2 = 21000, T_OOC = 37000, T_ONDATA = 73000;
  function iniziaClaim(test, veloce) {
    const D0 = dentro().filter(function (p) { return !p.finto && p.u >= 0; });
    DG.claim = { elapsed: 0, last: Date.now(), fase: 0, ondate: [false], spawnInCorso: 0, test: !!test, veloce: !!veloce, inizio: Date.now(), part: {}, vuotoDa: 0 };
    D0.forEach(function (p) { DG.claim.part[p.u] = 1; });
    dlog("CONQUISTA: inizia" + (test ? " (PROVA: basta 1 giocatore)" : "") + (veloce ? " (tempi /10)" : "") + " con " + D0.length + " giocatori dentro");
    if (!test && !veloce) alertAdmins("DUNGEON - " + NOME + ": modalita' conquista in partenza (" + D0.length + " giocatori dentro).");
  }
  function chiudiClaim(motivo, testo, D) {   // FALLITA o ANNULLATA: via l'ondata, dungeon spento fino al prossimo spawn
    const C = DG.claim; if (!C) return;
    Object.keys(DG.attori).forEach(function (k) { const A = DG.attori[k]; if (A.tipo !== "ondata") return; try { if (vivo(Number(k))) mpDestroy(Number(k)); } catch (e) { } delete DG.attori[k]; });
    DG.claim = null; DG.ripulitoGestito = true; salva();
    const destinatari = {}; Object.keys(C.part).forEach(function (u) { destinatari[u] = 1; }); (D || []).forEach(function (p) { if (!p.finto && p.u >= 0) destinatari[p.u] = 1; });
    Object.keys(destinatari).forEach(function (u) { try { sendTo(Number(u), { customPacketType: "rbBanner", text: testo }); } catch (e) { } });
    dlog("CONQUISTA " + motivo + " -> scritta a " + Object.keys(destinatari).length + " giocatori: " + testo + " (dungeon spento fino al prossimo spawn)");
  }
  function annullaClaim(D, motivo) { chiudiClaim("annullata: " + motivo, "[OOC] Modalità conquista ANNULLATA", D); }
  // 24/11 sera: i banditi della conquista nascono TUTTI nel punto esatto dell'entrata (dentro il dungeon), uno ogni 1,2 s, a gruppi di 8
  // con 8 s di pausa tra un gruppo e l'altro. Prima nascevano in cerchio fino a 210 unita' dall'entrata e molti finivano fuori mappa / fuori dalle mura.
  const GRUPPO_N = 8, GRUPPO_PAUSA_MS = 8000, NASCITA_MS = 1200;
  function ondata(i) {
    const C = DG.claim; C.ondate[i] = true; C.spawnInCorso++;
    const E = DG.P.entrata; let n = 0;
    const passo = function () {
      if (DG.claim !== C) return;
      try { const id = nasci({ x: E.x, y: E.y, z: E.z, r: 0 }, "bandito", "ondata", null); n++; try { inviaSerrature(); } catch (x) { }   // il gioco riceve subito "questo bandito va all'entrata"
        // 25/11: il primo bandito compariva davanti ai giacigli (vicino al giocatore) e solo dopo all'entrata: lo rimetto all'entrata 3 volte nei primi 2 s
        [300, 900, 2000].forEach(function (ms) { setTimeout(function () { try { if (!vivo(id)) return; const ld = mp.get(id, "locationalData"); const dx = ld.pos[0] - E.x, dy = ld.pos[1] - E.y;
          if (dx * dx + dy * dy > 300 * 300) { mpSet(id, "locationalData", { cellOrWorldDesc: DG.cella, pos: [E.x, E.y, E.z + 20], rot: ld.rot || [0, 0, 0] }); dlog("bandito dell'ondata " + id.toString(16) + " nato a " + ld.pos.map(Math.round).join(",") + ": rimesso all'entrata (" + ms + " ms)"); } } catch (x) { } }, ms); });
      } catch (e) { dlog("ondata nascita errore " + e); n++; }
      if (n >= ONDATA_N) { C.spawnInCorso--; salva(); dlog("ondata " + (i + 1) + ": entrati " + n + " banditi (tutti dall'entrata)"); return; }
      setTimeout(passo, n % GRUPPO_N === 0 ? GRUPPO_PAUSA_MS : NASCITA_MS);
    };
    passo();
    dlog("ondata " + (i + 1) + " partita (" + ONDATA_N + " banditi dall'entrata, gruppi da " + GRUPPO_N + ")");
  }
  function dentroLeMura(pos) {   // il bandito e' dentro il dungeon? (scatola attorno a tutti i punti veri del dungeon, con margine)
    const P = DG.P; const pts = [P.entrata, P.capo].concat(P.banditi || [], P.arcieri || []).filter(Boolean);
    if (!DG.scatola) { const xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; }), zs = pts.map(function (p) { return p.z; });
      DG.scatola = { x0: Math.min.apply(null, xs) - 1500, x1: Math.max.apply(null, xs) + 1500, y0: Math.min.apply(null, ys) - 1500, y1: Math.max.apply(null, ys) + 1500, z0: Math.min.apply(null, zs) - 700, z1: Math.max.apply(null, zs) + 1200 }; }
    const B = DG.scatola; return pos[0] >= B.x0 && pos[0] <= B.x1 && pos[1] >= B.y0 && pos[1] <= B.y1 && pos[2] >= B.z0 && pos[2] <= B.z1;
  }
  function controllaOndata() {   // ogni 2 s: un bandito dell'ondata finito fuori dalle mura (o sotto la mappa) torna all'entrata
    const E = DG.P.entrata;
    try { if (!DG.ondLogT || Date.now() - DG.ondLogT > 10000) { DG.ondLogT = Date.now(); const D = dentro().filter(function (p) { return !p.finto && p.vivo; }); const ds = [];
      Object.keys(DG.attori).forEach(function (k) { const A = DG.attori[k]; if (A.tipo !== "ondata" || !vivo(Number(k))) return; const q = mp.get(Number(k), "pos"); let m = 1e9; D.forEach(function (p) { const dx = q[0] - p.pos[0], dy = q[1] - p.pos[1]; m = Math.min(m, Math.sqrt(dx * dx + dy * dy)); }); ds.push(Math.round(m)); });
      if (ds.length) { ds.sort(function (a, b) { return a - b; }); dlog("ondata: " + ds.length + " vivi, distanza dal giocatore piu' vicino min " + ds[0] + " / mediana " + ds[Math.floor(ds.length / 2)] + " / max " + ds[ds.length - 1]); } } } catch (e) { }
    Object.keys(DG.attori).forEach(function (k) {
      const A = DG.attori[k]; if (A.tipo !== "ondata" || !vivo(Number(k))) return;
      try { const ld = mp.get(Number(k), "locationalData"); if (!ld || !ld.pos) return;
        // 27/11: bandito rimasto fermo all'entrata (non si e' mai mosso verso i giocatori): dopo 20 s lo sposto alla roccia
        // (dopo i massi dell'entrata, lontano e fuori vista dalla sala grande) cosi' il gioco gli rifa' il percorso; al massimo 3 volte
        const R = DG.P.roccia; const ex = ld.pos[0] - E.x, ey = ld.pos[1] - E.y;
        if (R && Date.now() - A.nato > 20000 && (A.spinte || 0) < 3 && ex * ex + ey * ey < 400 * 400 && (!A.spintaT || Date.now() - A.spintaT > 20000)) {
          A.spinte = (A.spinte || 0) + 1; A.spintaT = Date.now();
          mpSet(Number(k), "locationalData", { cellOrWorldDesc: DG.cella, pos: [R.x, R.y, R.z + 20], rot: ld.rot || [0, 0, 0] });
          dlog("bandito dell'ondata " + Number(k).toString(16) + " fermo all'entrata da " + Math.round((Date.now() - A.nato) / 1000) + " s: spostato alla roccia (" + A.spinte + ")"); return;
        }
        const fuoriCella = String(ld.cellOrWorldDesc).toLowerCase() !== DG.cellaMin;
        if (fuoriCella || !dentroLeMura(ld.pos)) { mpSet(Number(k), "locationalData", { cellOrWorldDesc: DG.cella, pos: [E.x, E.y, E.z + 20], rot: ld.rot || [0, 0, 0] }); A.rimessi = (A.rimessi || 0) + 1; dlog("bandito dell'ondata " + Number(k).toString(16) + " era fuori dalle mura (" + ld.pos.map(Math.round).join(",") + "): rimesso all'entrata"); }
      } catch (e) { }
    });
  }
  function ondataViva() { return Object.keys(DG.attori).some(function (k) { return DG.attori[k].tipo === "ondata" && vivo(Number(k)); }); }
  function conquista(D) {
    ST.conquistato = true; ST.quando = Date.now(); ST.gen = (ST.gen || 1);
    Object.keys(DG.attori).forEach(function (k) { try { if (vivo(Number(k))) mpDestroy(Number(k)); } catch (e) { } delete DG.attori[k]; });
    DG.claim = null; DG.base = null; DG.triggered = false;
    try { const cid = cestaId(); if (cid) mpSet(cid, "inventory", { entries: [] }); ST.gilda = []; dlog("cesta svuotata: ora e' il deposito della gilda"); } catch (e) { dlog("cesta svuotata errore " + e); }
    salva();
    const presenti = D.filter(function (p) { return !p.finto; });
    banner(presenti, "[OOC] Modalità conquista COMPLETATA");
    if (presenti.length) alertAdmins("DUNGEON - " + NOME + " CONQUISTATA da " + presenti.length + " giocatori. Spawn spenti per sempre (elmorotto_on per riattivarla).");
    dlog("CONQUISTATA da " + presenti.map(function (p) { return p.pid; }).join(", "));
    // la scritta resta 6 s; 5 s dopo che e' sparita: lore + chiavi a chi e' dentro in quel momento
    setTimeout(function () {
      const ora = dentro().filter(function (p) { return !p.finto && p.u >= 0; });
      banner(ora, "[Lore] Frugando fra i cadaveri e all'interno della grotta, trovate svariate chiavi");
      ora.forEach(function (p) { daiChiavi(p.a, CHIAVI_N); });
    }, 11000);
  }
  // 27/11: con meno di 8 giocatori la prima apertura dopo lo scasso mostrava il loot VECCHIO (quello di prima del reset) e solo la seconda il nostro:
  // il gioco teneva il contenuto vecchio della cesta. Quando qualcuno prova ad aprirla e quando la scassina, il server rimanda il contenuto giusto
  // (prima vuoto, poi pieno: cosi' il gioco e' costretto ad aggiornarlo). La cesta e' chiusa a chiave in quel momento, nessuno la vede vuota.
  function rinfrescaCesta(perche) {
    const cid = cestaId(); if (!cid) return;
    try { const inv = mp.get(cid, "inventory") || { entries: [] }; const copia = JSON.parse(JSON.stringify(inv));
      if (DG.rinfrescoT && Date.now() - DG.rinfrescoT < 400) return; DG.rinfrescoT = Date.now();
      mpSet(cid, "inventory", { entries: [] });
      setTimeout(function () { try { mpSet(cid, "inventory", copia); dlog("cesta: contenuto rimandato al gioco (" + perche + "): " + (copia.entries || []).map(function (e) { return e.baseId.toString(16) + "x" + e.count; }).join(", ")); } catch (e) { dlog("cesta rinfresco errore " + e); } }, 150);
    } catch (e) { dlog("cesta rinfresco errore " + e); }
  }
  function daiChiavi(actor, n) {
    const inv = mp.get(actor, "inventory") || { entries: [] }; const out = (inv.entries || []).slice();
    const e = out.find(function (x) { return x.baseId === CHIAVE; });
    if (e) e.count += n; else out.push({ baseId: CHIAVE, count: n });   // 27/11: SENZA nome nel server (il nome lo mette il client sul tipo di oggetto): col nome il server non riconosceva la chiave messa nella cesta o data ad altri
    mpSet(actor, "inventory", { entries: out });
    dlog(n + " chiavi a " + Number(actor).toString(16));
  }
  // 25/11: le chiavi si possono gettare. Il client (skymp5-client.js, RB-DUNGEON) quando lasci la chiave dall'inventario manda rbDungDrop:
  // il server te la toglie e la mette a terra davanti a te (oggetto vero del server: chiunque la puo' raccogliere con E).
  // 04/12: le chiavi del dungeon NON si possono lasciare a terra (si scambiano con scambio_ID o si mettono in una cesta).
  // Il gioco l'ha gia' tolta dall'inventario: il server la ridà subito e avvisa il giocatore.
  global.__rbDungDrop = function (userId, n) {
    const actor = mp.getUserActor(userId); if (!actor) return;
    const inv = mp.get(actor, "inventory") || { entries: [] }; const out = (inv.entries || []).slice();
    const e = out.find(function (x) { return x.baseId === CHIAVE; }); if (!e || e.count <= 0) { dlog("lascia chiave: " + userId + " non ne ha"); return; }
    n = Math.max(1, Math.min(n, e.count)); e.count -= n; mpSet(actor, "inventory", { entries: out.filter(function (x) { return x.count > 0; }) });
    setTimeout(function () { try { daiChiavi(actor, n); } catch (x) { dlog("ridai chiave errore " + x); } }, 400);   // tolta e ridata: il gioco si rimette in pari
    try { sendTo(userId, { customPacketType: "rbNotify", text: "Le chiavi non si possono lasciare a terra: per darle a un altro giocatore usa scambio_ID." }); } catch (x) { }
    dlog("chiave lasciata a terra da " + userId + ": ridata (" + n + ")");
  };
  function nomeChiavi() {   // 27/11: le chiavi nel server sono SENZA nome (stesso oggetto per gioco e server: si possono mettere in cesta e dare). Unisco quelle vecchie o con nome.
    try { onlineUsers().forEach(function (u) { const a = mp.getUserActor(u); if (!a) return; const inv = mp.get(a, "inventory"); if (!inv || !inv.entries) return;
      if (!inv.entries.some(function (x) { return (x.baseId === CHIAVE && x.name) || x.baseId === CHIAVE_VECCHIA; })) return;
      let tot = 0; const out = inv.entries.filter(function (x) { if (x.baseId === CHIAVE || x.baseId === CHIAVE_VECCHIA) { tot += x.count; return false; } return true; }); out.push({ baseId: CHIAVE, count: tot }); mpSet(a, "inventory", { entries: out }); }); } catch (e) { }
  }
  function togliChiavi() {   // elmorotto_on: le chiavi vecchie non servono piu' (tolte a tutti i personaggi, anche scollegati)
    let n = 0;
    for (let i = 0; i <= 0x2000; i++) {
      const id = 0xff000000 + i;
      try { if (mp.get(id, "profileId") === -1) continue; const inv = mp.get(id, "inventory"); if (!inv || !inv.entries || !inv.entries.some(function (e) { return (e.baseId === CHIAVE || e.baseId === CHIAVE_VECCHIA); })) continue; mpSet(id, "inventory", { entries: inv.entries.filter(function (e) { return e.baseId !== CHIAVE && e.baseId !== CHIAVE_VECCHIA; }) }); n++; } catch (e) { }
    }
    return n;
  }
  function riattiva(motivo) {
    ST.conquistato = false; ST.gen = (ST.gen || 1) + 1; ST.gilda = null;
    if (DG.claim) annullaClaim(dentro(), motivo);
    const n = togliChiavi(); DG.permessi = {};
    salva(); rinasciBase(motivo);
    dlog("RIATTIVATA (" + motivo + "): spawn accesi, porta senza serratura, chiavi tolte a " + n + " personaggi");
    return n;
  }

  // ---------- 9) ciclo ogni 2 secondi ----------
  function tick() {
    try {
      if (!carica()) return;
      const now = Date.now(); const D = dentro();
      if (!DG.avviato) { DG.avviato = true; vecchiAttori(); if (!ST.conquistato) rinasciBase("avvio"); }
      inviaSerrature();
      if (ST.conquistato) { salvaGilda(now); DG.visti = {}; return; }
      // 24/11: chi entra nel dungeon vede per 6 secondi la scritta di lore (una volta per ingresso)
      DG.visti = DG.visti || {}; const oraDentro = {};
      const banditiVivi = Object.keys(DG.attori).some(function (k) { return vivo(Number(k)); });   // solo se nel dungeon ci sono banditi (non nel periodo del reset)
      D.forEach(function (p) { if (p.finto || p.u < 0) return; oraDentro[p.u] = 1; if (!DG.visti[p.u]) { DG.visti[p.u] = 1; if (banditiVivi) banner([p], "[Lore] Udite rumori di passi e voci... Non siete soli!"); if (DG.setPlayer) { const ns = D.filter(function (q) { return q.sim; }).length; messaggioConsole(p.a, "[PROVA set_player_" + DG.setPlayer + "] dentro il dungeon con te ci sono altri " + ns + " giocatori simulati: in tutto " + (D.length) + " giocatori."); } } });
      Object.keys(DG.visti).forEach(function (u) { if (!oraDentro[u]) delete DG.visti[u]; });
      if (!D.length) {
        if (DG.eraDentro || now - (DG.casaT || 0) > 20000) { DG.casaT = now; const m = DG.eraDentro ? "tutti usciti" : "controllo"; DG.eraDentro = false; DG.triggered = false; if (!DG.claim) rimettiACasa(m); }
      } else {
        DG.eraDentro = true;
        const sogliaR = Math.hypot(DG.P.roccia.x - DG.P.entrata.x, DG.P.roccia.y - DG.P.entrata.y);
        if (!DG.triggered && D.some(function (p) { return p.vivo && Math.hypot(p.pos[0] - DG.P.entrata.x, p.pos[1] - DG.P.entrata.y) >= sogliaR; })) { DG.triggered = true; dlog("un giocatore ha superato la roccia: i banditi attaccano"); }
      }
      inviaIA(D);
      const C = DG.claim, vivi = D.filter(function (p) { return p.vivo && !p.finto; }).length + D.filter(function (p) { return p.vivo && p.finto; }).length;
      if (!C) {
        // la conquista parte SOLO nel momento in cui muore l'ultimo bandito iniziale, se in quel momento dentro ci sono almeno 8 giocatori vivi.
        // Se i banditi li uccide un gruppo piu' piccolo, il dungeon resta vuoto e spento fino al prossimo spawn (ogni ora).
        if (!DG.ripulitoGestito && baseRipulito()) {
          DG.ripulitoGestito = true;
          const conta = vivi;   // set_player_N: i giocatori simulati sono gia' dentro D (vedi dentro())
          if (conta >= minimo()) iniziaClaim(false, false);
          else dlog("banditi iniziali uccisi con " + conta + " giocatori vivi dentro (servono " + minimo() + "): niente conquista fino al prossimo spawn");
        }
        if (now >= DG.prossimoReset && DG.prossimoReset) { if (!D.length) rinasciBase("ogni ora"); }
        return;
      }
      const k = scala();
      if (C.fase >= 4) controllaOndata();
      D.forEach(function (p) { if (!p.finto && p.u >= 0) C.part[p.u] = 1; });
      // tutti a terra -> FALLITA ; nessuno dentro (per 5 s) -> ANNULLATA
      if (!vivi) {
        if (D.length) { chiudiClaim("fallita: tutti a terra", "[OOC] Modalità conquista FALLITA: tutti i guerrieri sono caduti", D); return; }
        if (!C.vuotoDa) C.vuotoDa = now; else if (now - C.vuotoDa > 5000) { chiudiClaim("annullata: tutti usciti dal dungeon", "[OOC] Modalità conquista ANNULLATA", D); return; }
      } else C.vuotoDa = 0;
      C.elapsed += (now - C.last) * k; C.last = now;
      if (C.fase < 1 && C.elapsed >= T_LORE1) { C.fase = 1; banner(D, "[Lore] Nell'esalare il suo ultimo respiro, uno dei banditi lancia un incantesimo.. Sembrerebbe un incantesimo di richiamo"); }
      if (C.fase < 2 && C.elapsed >= T_LORE2) { C.fase = 2; banner(D, "[Lore] Dall'entrata, udite il rumore di spade sguainate e urla di rabbia"); }
      if (C.fase < 3 && C.elapsed >= T_OOC) { C.fase = 3; banner(D, "[OOC] MODALITA' CONQUISTA AVVIATA: SCENA A RISCHIO PERMADEATH"); }
      if (C.fase < 4 && C.elapsed >= T_ONDATA) { C.fase = 4; ondata(0); }
      if (C.fase >= 4 && C.ondate[0] && !C.spawnInCorso && !ondataViva()) conquista(D);
    } catch (e) { dlog("tick errore " + e + " " + (e && e.stack ? e.stack.split("\n")[1] : "")); }
  }
  function vecchiAttori() {   // banditi rimasti nel mondo da prima del riavvio: via (si rifanno)
    let n = 0; (ST.attori || []).forEach(function (id) { if (DG.attori[id]) return; try { mpDestroy(Number(id)); n++; } catch (e) { } });
    ST.attori = []; if (n) dlog("tolti " + n + " banditi rimasti da prima del riavvio");
  }
  function salvaGilda(now) {   // il deposito di gilda resta anche dopo i riavvii del server
    if (now - (DG.gildaT || 0) < 30000) return; DG.gildaT = now;
    const id = cestaId(); if (!id) return;
    try {
      const inv = mp.get(id, "inventory"); const e = (inv && inv.entries) || [];
      if (!DG.gildaRipristinata) { DG.gildaRipristinata = true; if (!e.length && ST.gilda && ST.gilda.length) { mpSet(id, "inventory", { entries: ST.gilda }); dlog("deposito di gilda ripristinato (" + ST.gilda.length + " tipi di oggetto)"); return; } }
      const j = JSON.stringify(e); if (j !== JSON.stringify(ST.gilda || [])) { ST.gilda = e; salva(); }
    } catch (x) { }
  }
  if (global.__rbDungTimer) clearInterval(global.__rbDungTimer);
  global.__rbDungTimer = setInterval(tick, 2000);

  // ---------- 10) morte, attivazione (porta e cesta), scasso ----------
  (function () {
    const prev = global.__rbFortDeath;
    global.__rbFortDeath = function (a, k) {
      try {
        const A = DG.attori[a];
        if (A) {
          dlog((A.tipo === "ondata" ? "bandito dell'ondata" : TITOLI[A.kind]) + " " + Number(a).toString(16) + " ucciso");
          if (A.tipo === "base") [200, 900, 1500, 3000, 6000].forEach(function (ms) { setTimeout(function () { try { const inv = mp.get(a, "inventory"); if (inv && inv.entries && inv.entries.length) { mpSet(a, "inventory", { entries: [] }); if (ms >= 1500) dlog("cadavere " + Number(a).toString(16) + " svuotato (" + ms + " ms)"); } } catch (e) { } }, ms); });   // 22/11: i banditi del dungeon non lasciano niente, la ricompensa e' la cesta
          else setTimeout(function () { try { const inv = mp.get(a, "inventory"); if (inv && inv.entries) mpSet(a, "inventory", { entries: inv.entries.filter(function (e) { return [STEEL_SWORD, STEEL_SHIELD, LONGBOW].indexOf(e.baseId) < 0; }) }); } catch (e) { } }, 1500);   // ondate: bottino di Skyrim senza le armi date da noi
          if (A.tipo === "ondata") delete DG.attori[a];
        }
      } catch (e) { dlog("morte errore " + e); }
      if (prev) return prev(a, k);
    };
  })();
  (function () {
    const prev = mp.onActivate;
    mp.onActivate = function (target, caster) {
      try {   // 27/11: chiave gettata a terra (oggetto del server): la raccoglie chi la attiva (il server da solo non la metteva nell'inventario)
        if (ST.chiaviTerra && ST.chiaviTerra[target]) {
          delete ST.chiaviTerra[target]; salva();
          try { mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(target), [false]); } catch (x) { }
          try { mp.callPapyrusFunction("method", "ObjectReference", "Delete", forma(target), []); } catch (x) { }
          daiChiavi(caster, 1); dlog("chiave raccolta da terra (" + target.toString(16) + ") da " + Number(caster).toString(16));
          return false;
        }
      } catch (e) { dlog("raccolta chiave errore " + e); }
      try {
        if (DG.porte && (DG.porte.indexOf(target) >= 0 || target === cestaId())) {
          const u = onlineUsers().find(function (x) { return mp.getUserActor(x) === caster; });
          if (u !== undefined) {
            const cesta = target === cestaId();
            if (ST.conquistato) {
              if (!(haChiave(caster) || permesso(caster, target))) { sendTo(u, { customPacketType: "rbNotify", text: cesta ? "La cassa e' chiusa a chiave (serratura media)." : "La porta e' chiusa a chiave (serratura difficile)." }); dlog((cesta ? "cesta" : "porta") + " chiusa per " + profileOfUser(u)); return false; }
            } else if (cesta && !DG.cestaAperta) { dlog("cesta chiusa (Novizio) per " + profileOfUser(u)); rinfrescaCesta("tentativo di apertura"); return false; }
          }
        }
      } catch (e) { dlog("attivazione errore " + e); }
      return prev ? prev(target, caster) : true;
    };
  })();
  (function () {   // scasso col minigioco: arriva coi pacchetti dei giganti; se e' la nostra cesta/porta lo gestisce il dungeon
    const prev = global.__rbCustomPacket;
    global.__rbCustomPacket = function (userId, raw) {
      try {
        const c = JSON.parse(raw);
        if (c && (c.customPacketType === "rbGigScasso" || c.customPacketType === "rbGigAperto")) {
          const id = Number(c.id) >>> 0;
          if (id && (id === cestaId() || (DG.porte || []).indexOf(id) >= 0)) {
            const actor = mp.getUserActor(userId);
            if (c.customPacketType === "rbGigScasso") mp._rbDungeon(actor, "scasso", id, 0);
            else mp._rbDungeon(actor, "aperto", id, (c.aperto !== false ? 1 : 0) + 2 * (Number(c.usati) || 0));
            return;
          }
        }
      } catch (e) { }
      if (prev) return prev(userId, raw);
    };
  })();
  mp._rbDungeon = function (actorId, tipo, a, b) {
    try {
      const u = mp.getUserByActor(actorId);
      if (tipo === "cmd") { comando(actorId, u, String(a || "")); return; }
      const rid = Number(a) >>> 0;
      if (tipo === "scasso") { DG.scassi = DG.scassi || {}; DG.scassi[actorId + ":" + rid] = Date.now(); dlog("scasso iniziato su " + rid.toString(16) + " da " + profileOfUser(u)); return; }
      if (tipo === "aperto") {
        const ok = (Number(b) & 1) === 1, rotti = Math.floor(Number(b) / 2);
        if (rotti > 0) { try { const inv = mp.get(actorId, "inventory"); mpSet(actorId, "inventory", { entries: (inv.entries || []).map(function (e) { return e.baseId === GRIMALDELLO ? Object.assign({}, e, { count: Math.max(0, e.count - rotti) }) : e; }).filter(function (e) { return e.count > 0; }) }); } catch (e) { } }
        const t0 = (DG.scassi || {})[actorId + ":" + rid];
        if (!ok) { dlog("scasso fallito su " + rid.toString(16) + " (grimaldelli rotti " + rotti + ")"); return; }
        if (!(t0 && Date.now() - t0 < 600000)) { dlog("aperto SENZA scasso su " + rid.toString(16) + ": ignorato"); return; }
        if (!ST.conquistato && rid === cestaId()) { DG.cestaAperta = true; dlog("cesta scassinata da " + profileOfUser(u) + ": aperta per tutti fino al prossimo reset"); rinfrescaCesta("scassinata"); }
        else { DG.permessi[actorId + ":" + rid] = Date.now(); dlog((rid === cestaId() ? "cesta di gilda" : "porta") + " scassinata da " + profileOfUser(u) + ": passa per 5 minuti"); }
        inviaSerrature();
        return;
      }
    } catch (e) { dlog("evento errore " + e); }
  };

  // ---------- 11) comandi da console ----------
  function comando(actorId, u, cmd) {
    let c = cmd.replace(/^elmo_?rotto_/, "");
    // 24/11: comandi corti decisi da Davide (dungeon 1 = Valle dell'Elmo Rotto)
    const corto = /^(godmod_on|godmod_off|set_player_(\d+)|reset_dungeon_(\d+)|reset_all_(\d+))$/.exec(c);
    dlog("comando '" + cmd + "' da " + profileOfUser(u));
    const say = function (t) { messaggioConsole(actorId, t); };
    if (!isAdminUser(u)) { say("Comando riservato agli admin."); return; }
    if (!carica()) { say("Dungeon non pronto: Skyrim.esm non letto (vedi npc-log.txt)."); return; }
    if (corto) {
      const pr = profileOfUser(u);
      if (c === "godmod_on" || c === "godmod_off") {
        global.__rbGod = global.__rbGod || {}; global.__rbGod[pr] = c === "godmod_on";
        say("Godmod " + (global.__rbGod[pr] ? "ACCESA (999 di vita, ogni colpo uccide)" : "SPENTA")); log("[GOD] " + pr + " -> " + global.__rbGod[pr]); return;
      }
      const num = Number(corto[2] || corto[3] || corto[4]);
      if (corto[2] !== undefined) {   // set_player_N: per le prove, conta N giocatori vivi dentro quando muore l'ultimo bandito (0 = conta quelli veri)
        DG.setPlayer = num; say(num ? "Prova: dentro il dungeon conto TE + altri " + Math.max(0, num - 1) + " giocatori simulati = " + num + " giocatori (stanno con te, vivi finche' sei vivo, escono quando esci). " + (num >= minimo() ? "Uccidendo l'ultimo bandito PARTE la conquista." : "Uccidendo l'ultimo bandito: solo loot, niente conquista.") + " set_player_0 per spegnere." : "set_player spento: conto solo i giocatori veri.");
        dlog("set_player = " + num); return;
      }
      if (num !== 1) { say("Dungeon " + num + " non esiste (1 = Valle dell'Elmo Rotto)."); return; }
      if (corto[3] !== undefined) {   // reset_dungeon_1: rispawn subito (senza aspettare l'ora)
        if (ST.conquistato) { say("La Valle dell'Elmo Rotto e' conquistata: per riportarla com'era usa reset_all_1."); return; }
        if (DG.claim) chiudiClaim("annullata: reset_dungeon_1", "[OOC] Modalità conquista ANNULLATA", dentro());
        say("reset_dungeon_1: rinascono " + rinasciBase("reset_dungeon_1") + " banditi, cesta rifatta."); return;
      }
      // reset_all_1: annulla la conquista e riporta tutto come all'inizio
      if (DG.claim) chiudiClaim("annullata: reset_all_1", "[OOC] Modalità conquista ANNULLATA", dentro());
      if (ST.conquistato) { const n = riattiva("reset_all_1"); say("reset_all_1: conquista annullata, chiavi tolte a " + n + " personaggi, banditi e cesta come all'inizio."); }
      else say("reset_all_1: rinascono " + rinasciBase("reset_all_1") + " banditi, cesta rifatta (non era conquistata).");
      return;
    }
    if (c === "status" || c === "stato") {
      const v = ST.conquistato ? "off" : "on";
      const extra = ST.conquistato ? " (conquistato il " + new Date(ST.quando).toLocaleString("it-IT") + ")" : (DG.claim ? " (conquista in corso: " + Math.floor(DG.claim.elapsed / 1000) + " s, fase " + DG.claim.fase + "/4)" : " (banditi vivi " + Object.keys(DG.attori).filter(function (k) { return vivo(Number(k)); }).length + (DG.ripulitoGestito ? ", spento fino al prossimo spawn" : "") + ")");
      say("elmorotto: " + v + extra); return;
    }
    if ((c === "on" || c === "reset") && DG.claim && !ST.conquistato) annullaClaim(dentro(), "comando elmorotto_" + c);   // 24/11: on/reset fermano anche una conquista in corso
    if (c === "on") { if (!ST.conquistato) { say("elmorotto: on (era gia' attivo). Banditi e cesta rifatti."); rinasciBase("comando"); return; } const n = riattiva("comando elmorotto_on"); say("elmorotto: on. Dungeon riattivato, chiavi tolte a " + n + " personaggi."); return; }
    if (c === "reset") { if (ST.conquistato) { say("Il luogo e' conquistato: usa elmorotto_on."); return; } say("Reset: rinascono " + rinasciBase("comando") + " banditi, cesta rifatta."); return; }
    if (c === "vai_cesta") {   // prova: ti mette sopra la cesta (poi basta guardare in basso)
      const C = DG.P.cesta; if (!C) { say("Nessuna cesta."); return; }
      const ld = mp.get(actorId, "locationalData");
      mpSet(actorId, "locationalData", { cellOrWorldDesc: DG.cella, pos: [C.x, C.y + 40, C.z + 70], rot: ld.rot }); say("Sei sopra la cesta."); return;
    }
    if (c === "togli_chiavi") { const inv = mp.get(actorId, "inventory") || { entries: [] }; mpSet(actorId, "inventory", { entries: (inv.entries || []).filter(function (e) { return e.baseId !== CHIAVE && e.baseId !== CHIAVE_VECCHIA; }) }); say("Chiavi del dungeon tolte."); return; }
    if (c === "dai_chiavi") { daiChiavi(actorId, CHIAVI_N); say("3 chiavi del dungeon aggiunte."); return; }
    if (c === "grimaldelli") { const inv = mp.get(actorId, "inventory") || { entries: [] }; const out = (inv.entries || []).slice(); const e = out.find(function (x) { return x.baseId === GRIMALDELLO; }); if (e) e.count += 10; else out.push({ baseId: GRIMALDELLO, count: 10 }); mpSet(actorId, "inventory", { entries: out }); say("10 grimaldelli aggiunti."); return; }
    if (c === "vai") { const E = DG.P.entrata; mpSet(actorId, "locationalData", { cellOrWorldDesc: DG.cella, pos: [E.x, E.y, E.z + 30], rot: [0, 0, 0] }); say("Sei all'entrata della " + NOME + "."); return; }
    if (c === "test" || c === "test_veloce") { if (ST.conquistato) { say("Il luogo e' gia' conquistato."); return; } if (DG.claim) { say("Conquista gia' in corso."); return; } Object.keys(DG.attori).forEach(function (k) { if (vivo(Number(k))) mpSet(Number(k), "isDead", true); }); DG.baseNati = true; iniziaClaim(true, c === "test_veloce"); say("PROVA conquista avviata (basta 1 giocatore" + (c === "test_veloce" ? ", tempi divisi per 10: avviso a 30 s, ondate a 1 e 2 minuti" : "") + ")."); return; }
    if (c === "veloce") { if (!DG.claim) { say("Nessuna conquista in corso."); return; } DG.claim.veloce = !DG.claim.veloce; say("Conquista: tempi " + (DG.claim.veloce ? "divisi per 10 (prova)" : "normali")); dlog("conquista veloce = " + DG.claim.veloce); return; }
    if (c === "sonda") {   // prova: il gioco scrive in console vita, livello e armi di ogni bandito (righe [DGSONDA], finiscono anche in npc-log.txt)
      DG.sondaN = (DG.sondaN || 0) + 1; const b = Object.keys(DG.attori).filter(function (k) { return vivo(Number(k)); }).map(function (k) { return [Number(k), DG.attori[k].kind]; });
      const old = DG.prop[actorId] || { n: 0, l: [] }; const v = Object.assign({}, old, { n: (old.n || 0) + 1, q: { n: DG.sondaN, b: b } }); DG.prop[actorId] = v; try { mpSet(actorId, "rbDung", v); } catch (e) { }
      say("Sonda inviata su " + b.length + " banditi (guarda le righe [DGSONDA])."); return;
    }
    const mm = /^minimo_(\d+)$/.exec(c);
    if (mm) { const n = Math.max(1, Math.min(50, Number(mm[1]))); DG.P.minGiocatori = n; scrivi(PUNTI_FILE, DG.P); say("Conquista: ora servono almeno " + n + " giocatori vivi dentro (normale: 8)."); dlog("minimo giocatori per la conquista = " + n); return; }
    if (c === "conquista") { if (ST.conquistato) { say("Gia' conquistato."); return; } conquista(dentro()); say("Conquista forzata (prova)."); return; }
    if (c === "punti") { const P = DG.P; const f = function (p) { return Math.round(p.x) + "," + Math.round(p.y) + "," + Math.round(p.z); }; say("entrata " + f(P.entrata) + " | roccia " + f(P.roccia) + " | capo " + f(P.capo) + " | banditi " + P.banditi.map(f).join(" ; ") + " | arcieri " + P.arcieri.map(f).join(" ; ") + " | cesta " + (cestaId() ? cestaId().toString(16) : "nessuna")); return; }
    const mq = /^qui_(entrata|roccia|capo|bandito([123])|arciere([1234])|cesta)$/.exec(c);
    if (mq) {
      const ld = mp.get(actorId, "locationalData");
      if (String(ld.cellOrWorldDesc).toLowerCase() !== DG.cellaMin) { say("Devi essere dentro la " + NOME + "."); return; }
      const p = { x: Math.round(ld.pos[0]), y: Math.round(ld.pos[1]), z: Math.round(ld.pos[2]), r: Math.round((ld.rot && ld.rot[2]) || 0) };
      if (mq[1] === "cesta") { const id = creaCestaQui(actorId); say("Nuova cesta " + id.toString(16) + " messa qui (quella di Skyrim spenta)."); return; }
      if (mq[1] === "entrata") DG.P.entrata = p; else if (mq[1] === "roccia") DG.P.roccia = p; else if (mq[1] === "capo") DG.P.capo = p;
      else if (mq[2]) DG.P.banditi[Number(mq[2]) - 1] = p; else if (mq[3]) DG.P.arcieri[Number(mq[3]) - 1] = p;
      scrivi(PUNTI_FILE, DG.P); DG.base = null;
      Object.keys(DG.attori).forEach(function (k) { if (DG.attori[k].tipo === "base") { try { mpDestroy(Number(k)); } catch (e) { } delete DG.attori[k]; } });
      if (!ST.conquistato) rinasciBase("punto cambiato");
      say("Punto '" + mq[1] + "' salvato qui (" + p.x + "," + p.y + "," + p.z + "). Banditi rifatti."); return;
    }
    say("Comandi: elmorotto_on, elmorotto_status, elmorotto_minimo_<n>, elmorotto_veloce, elmorotto_vai, elmorotto_reset, elmorotto_test, elmorotto_test_veloce, elmorotto_conquista, elmorotto_punti, elmorotto_qui_<entrata|roccia|capo|bandito1-3|arciere1-4|cesta>");
  }

  // ---------- 12) autotest (file autotest-cmd.txt): dungeon stato | dungeon esm | dungeon finti <n> [dentro|fuori|morti] ----------
  global.__rbDungCmd = function (parts) {
    const op = parts[1];
    if (op === "id") {   // dungeon id 39d01 3b562 ... : tipo ed editorId dei record di Skyrim.esm
      parts.slice(2).forEach(function (h) { const x = parseInt(h, 16); try { const rr = mp.lookupEspmRecordById(x); const rc = rr && rr.record; atOut("ID " + h + " = " + (rc ? (rc.type + " " + rc.editorId) : "niente")); } catch (e) { atOut("ID " + h + " errore " + e); } });
      return;
    }
    if (op === "acbs") {   // dungeon acbs 39d01 ...: livello, scarto vita (ACBS) e vita iniziale della razza
      parts.slice(2).forEach(function (h) {
        try {
          const rc = mp.lookupEspmRecordById(parseInt(h, 16)).record; const fl = rc.fields || [];
          const by = function (t) { const x = fl.find(function (q) { return q.type === t; }); if (!x) return null; const b = Buffer.alloc(x.data.length); for (let i = 0; i < x.data.length; i++) b[i] = x.data[i]; return b; };
          const A = by("ACBS"), R = by("RNAM"); let txt = h + " " + rc.editorId + ": flags=" + A.readUInt32LE(0).toString(16) + " livello=" + A.readInt16LE(8) + " min=" + A.readInt16LE(10) + " max=" + A.readInt16LE(12) + " scartoVita=" + A.readInt16LE(20) + " scartoMagicka=" + A.readInt16LE(4) + " scartoStamina=" + A.readInt16LE(6);
          if (R) { const rid = R.readUInt32LE(0); const rr = mp.lookupEspmRecordById(rid).record; const fl2 = rr.fields || []; const x = fl2.find(function (q) { return q.type === "DATA"; }); const b = Buffer.alloc(x.data.length); for (let i = 0; i < x.data.length; i++) b[i] = x.data[i]; txt += " razza=" + rr.editorId + " vitaRazza=" + b.readFloatLE(36); }
          const T = by("TPLT"); if (T) txt += " modello=" + T.readUInt32LE(0).toString(16) + " tplFlags=" + A.readUInt16LE(18).toString(16);
          const C = by("CNAM"); if (C) txt += " classe=" + C.readUInt32LE(0).toString(16);
          atOut("ACBS " + txt);
        } catch (e) { atOut("ACBS " + h + " errore " + e); }
      });
      return;
    }
    if (op === "scambio") {   // dungeon scambio <azione> [baseId] [n]: prova dello scambio come se il primo giocatore online cliccasse
      const u = onlineUsers()[0]; if (u === undefined) { atOut("nessun giocatore"); return; }
      try { atOut("SCAMBIO " + global.__rbTradeTest(u, parts[2], parts[3], parts[4])); } catch (e) { atOut("scambio errore " + e); } return; }
    if (op === "chiudi_gioco") { try { require("child_process").exec('taskkill /F /IM SkyrimSE.exe', function (e1, o1) { atOut("chiudi_gioco: " + (e1 ? "errore " + e1.message : (o1 || "").trim())); }); } catch (e) { atOut("chiudi_gioco errore " + e); } return; }
    if (op === "riavvia_gioco") {   // dungeon riavvia_gioco: chiude Skyrim (anche se bloccato) e lo riapre (per i test)
      try { const cp = require("child_process"); cp.exec('taskkill /F /IM SkyrimSE.exe', function (e1, o1) { atOut("taskkill: " + (e1 ? "errore " + e1.message : (o1 || "").trim()));
        setTimeout(function () { try { cp.exec('start "" skse64_loader.exe', { cwd: "C:\\Users\\39320\\Desktop\\Skyrim Special Edition 1.7.104 BACKUP" }, function (e2) { atOut("avvio gioco: " + (e2 ? "errore " + e2.message : "ok")); }); } catch (x) { atOut("avvio errore " + x); } }, 4000); });
      } catch (e) { atOut("riavvia_gioco errore " + e); } return; }
    if (op === "chiavi") {   // dungeon chiavi: chiavi a terra (server) e posizione dei giocatori
      const out = Object.keys(ST.chiaviTerra || {}).map(function (k) { const id = Number(k); let pos = "?", cell = "?", dis = "?"; try { pos = mp.get(id, "pos").map(Math.round).join(","); } catch (e) { pos = "ERR " + e; } try { cell = mp.get(id, "worldOrCellDesc"); } catch (e) { } try { dis = mp.get(id, "isDisabled"); } catch (e) { } return id.toString(16) + " pos=" + pos + " cella=" + cell + " spenta=" + dis; });
      onlineUsers().forEach(function (u) { const a = mp.getUserActor(u); try { out.push("giocatore " + a.toString(16) + " pos=" + mp.get(a, "pos").map(Math.round).join(",") + " cella=" + mp.get(a, "worldOrCellDesc")); } catch (e) { } });
      atOut("CHIAVI " + out.join(" | ")); return; }
    if (op === "invg") {   // dungeon invg: inventario dei giocatori online (dal server)
      onlineUsers().forEach(function (u) { try { const a = mp.getUserActor(u); const inv = mp.get(a, "inventory") || { entries: [] }; atOut("INVG " + a.toString(16) + ": " + (inv.entries || []).map(function (x) { return x.baseId.toString(16) + "x" + x.count + (x.worn ? "w" : "") + (x.baseId === CHIAVE ? JSON.stringify(x) : ""); }).join(", ")); } catch (e) { atOut("INVG errore " + e); } });
      return;
    }
    if (op === "cancella") {   // dungeon cancella <id hex>: spegne e cancella un oggetto del server (prove)
      const id = parseInt(parts[2], 16); try { mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(id), [false]); mp.callPapyrusFunction("method", "ObjectReference", "Delete", forma(id), []); atOut("CANCELLA " + parts[2] + " ok"); } catch (e) { atOut("CANCELLA errore " + e); } return;
    }
    if (op === "dai") {   // dungeon dai <id hex> <quanti>: oggetto a tutti i giocatori online (prove)
      const b = parseInt(parts[2], 16), n = Math.max(1, Number(parts[3] || 1));
      onlineUsers().forEach(function (u) { try { const a = mp.getUserActor(u); if (!a) return; const inv = mp.get(a, "inventory") || { entries: [] }; const out = (inv.entries || []).slice(); const x = out.find(function (q) { return q.baseId === b && !q.worn; }); if (x) x.count += n; else out.push({ baseId: b, count: n }); mpSet(a, "inventory", { entries: out }); atOut("DAI " + b.toString(16) + " x" + n + " a " + a.toString(16)); } catch (e) { atOut("DAI errore " + e); } });
      return;
    }
    if (op === "cerca") {   // dungeon cerca <da> <a> <regex>: editorId che corrispondono nell'intervallo
      const a = parseInt(parts[2], 16), b = parseInt(parts[3], 16), re = new RegExp(parts[4] || ".", "i"); const out = [];
      for (let x = a; x <= b && out.length < 200; x++) { try { const rr = mp.lookupEspmRecordById(x); const rc = rr && rr.record; if (rc && re.test(String(rc.editorId || "")) && (!parts[5] || String(rc.type) === parts[5])) out.push(x.toString(16) + " " + rc.type + " " + rc.editorId); } catch (e) { } }
      atOut("CERCA " + out.length + ": " + out.join(" | ")); return;
    }
    if (op === "esm") { try { _fs.unlinkSync(ESM_FILE); } catch (e) { } DG.E = null; DG.P = null; const E = leggiEsm(); atOut("DUNGEON esm: " + (E ? ("cella " + E.cellaEd + " " + E.cella.toString(16) + ", porte " + JSON.stringify(E.porte) + ", riferimenti " + E.refs.length) : "NON trovata")); carica(); return; }
    if (op === "stato") { carica(); atOut("DUNGEON " + JSON.stringify({ conquistato: ST.conquistato, cella: DG.cella, porte: DG.porte, cesta: cestaId(), cestaAperta: DG.cestaAperta, attivati: DG.triggered, banditi: Object.keys(DG.attori).map(function (k) { return DG.attori[k].kind + ":" + DG.attori[k].tipo + ":" + Number(k).toString(16) + (vivo(Number(k)) ? "" : "(morto)"); }), claim: DG.claim, dentro: dentro().map(function (p) { return p.pid + (p.vivo ? "" : "(morto)"); }), prossimoResetMin: Math.round((DG.prossimoReset - Date.now()) / 60000) })); return; }
    if (op === "console") {   // dungeon console <comando>: come se il primo giocatore online lo scrivesse in console (prove)
      const u = onlineUsers()[0]; if (u === undefined) { atOut("CONSOLE: nessun giocatore online"); return; }
      parts.slice(2).forEach(function (x, i) { setTimeout(function () { DG.ultimoCmd = {}; global.__rbDungConsole(u, 'Script command "' + x + '" not found.'); atOut("CONSOLE: inviato " + x + " come utente " + u + " | stato: conquistato=" + ST.conquistato + " claim=" + !!DG.claim + " banditi vivi=" + Object.keys(DG.attori).filter(function (k) { return vivo(Number(k)); }).length + " god=" + JSON.stringify(global.__rbGod || {}) + " setPlayer=" + DG.setPlayer); }, i * 4000); });
      setTimeout(function () { atOut("CONSOLE: fine | conquistato=" + ST.conquistato + " claim=" + !!DG.claim + " banditi vivi=" + Object.keys(DG.attori).filter(function (k) { return vivo(Number(k)); }).length + " god=" + JSON.stringify(global.__rbGod || {}) + " setPlayer=" + DG.setPlayer); }, parts.length * 4000);
      return;
    }
    if (op === "scene") {   // 24/11: prova automatica delle scene decise da Davide (giocatori finti, tempi veri). Risultati PASS/FAIL in autotest-result.txt
      const ok = function (n, c, x) { atOut((c ? "PASS  " : "FAIL  ") + n + (x ? " - " + x : "")); };
      const cmd = function () { global.__rbDungCmd(["dungeon"].concat(Array.prototype.slice.call(arguments))); };
      const vivi = function () { return Object.keys(DG.attori).filter(function (k) { return vivo(Number(k)); }).length; };
      const passi = []; let t = 0; const at = function (dt, f) { t += dt; passi.push([t, f]); };
      if (ST.conquistato) riattiva("prova scene");
      DG.P.minGiocatori = 8;
      at(0, function () { if (DG.claim) chiudiClaim("prova", "[OOC] Modalità conquista ANNULLATA", []); cmd("finti", "0"); cmd("reset"); atOut("SCENE: inizio (minimo 8 giocatori)"); });
      at(6000, function () { ok("reset: 8 banditi vivi", vivi() === 8, "vivi " + vivi()); cmd("finti", "4"); });
      at(4000, function () { cmd("ripulisci"); });
      at(5000, function () { ok("4 giocatori uccidono i banditi: la conquista NON parte", !DG.claim && DG.ripulitoGestito === true); });
      at(1000, function () { cmd("finti", "8"); });
      at(6000, function () { ok("8 giocatori entrano nel dungeon vuoto: la conquista NON parte", !DG.claim); cmd("finti", "0"); cmd("reset"); });
      at(6000, function () { ok("nuovo spawn: banditi vivi", vivi() === 8, "vivi " + vivi()); cmd("finti", "8"); });
      at(3000, function () { cmd("ripulisci"); });
      at(4000, function () { ok("8 giocatori uccidono i banditi: conquista partita", !!DG.claim); });
      at(8000, function () { ok("+10 s: scritta lore incantesimo", DG.claim && DG.claim.fase >= 1, "fase " + (DG.claim && DG.claim.fase)); });
      at(12000, function () { ok("+21 s: scritta lore spade", DG.claim && DG.claim.fase >= 2, "fase " + (DG.claim && DG.claim.fase)); });
      at(16000, function () { ok("+37 s: scritta OOC conquista avviata", DG.claim && DG.claim.fase >= 3, "fase " + (DG.claim && DG.claim.fase)); });
      at(30000, function () { ok("prima dei 73 s nessuna ondata", DG.claim && DG.claim.fase === 3, "fase " + (DG.claim && DG.claim.fase)); });
      at(25000, function () { const n = Object.keys(DG.attori).filter(function (k) { return DG.attori[k].tipo === "ondata" && vivo(Number(k)); }).length; ok("+73 s: UNA ondata da 24", DG.claim && DG.claim.fase === 4 && n === 24, "banditi ondata vivi " + n); cmd("ripulisci"); });
      at(5000, function () { ok("uccisi tutti i 24: conquista COMPLETATA", ST.conquistato === true); let inv = null; try { inv = mp.get(cestaId(), "inventory"); } catch (e) { } ok("cesta vuota dopo la conquista", !!inv && (!inv.entries || inv.entries.length === 0)); });
      at(14000, function () { ok("dungeon spento dopo la conquista (niente banditi)", vivi() === 0); cmd("finti", "0"); riattiva("prova scene"); });
      at(6000, function () { cmd("finti", "8"); });
      at(3000, function () { cmd("ripulisci"); });
      at(4000, function () { ok("(fallita) conquista partita", !!DG.claim); });
      at(40000, function () { cmd("finti", "8", "morti"); });
      at(4000, function () { ok("tutti a terra: conquista FALLITA e dungeon spento", !DG.claim && !ST.conquistato && DG.ripulitoGestito === true); cmd("finti", "0"); cmd("reset"); });
      at(6000, function () { cmd("finti", "8"); });
      at(3000, function () { cmd("ripulisci"); });
      at(4000, function () { ok("(annullata) conquista partita", !!DG.claim); });
      at(40000, function () { cmd("finti", "0"); });
      at(9000, function () { ok("tutti usciti: conquista ANNULLATA e dungeon spento", !DG.claim && !ST.conquistato && DG.ripulitoGestito === true); });
      at(1000, function () { cmd("reset"); atOut("SCENE: fine (dungeon rimesso con 8 banditi)"); });
      passi.forEach(function (p) { setTimeout(function () { try { p[1](); } catch (e) { atOut("FAIL  errore " + e); } }, p[0]); });
      atOut("SCENE: avviata, durata circa " + Math.round(t / 1000) + " s"); return;
    }
    if (op === "finti") {   // giocatori FINTI dentro la grotta (per provare la conquista senza 8 persone): dungeon finti 8 | dungeon finti 8 morti | dungeon finti 0
      global.__rbFakePlayers = global.__rbFakePlayers || {}; Object.keys(global.__rbFakePlayers).forEach(function (k) { if (/^dg/.test(k)) delete global.__rbFakePlayers[k]; });
      const n = Number(parts[2]) || 0; const E = DG.P.entrata;
      for (let i = 0; i < n; i++) global.__rbFakePlayers["dg" + i] = { t: Date.now(), world: 0, cella: DG.cella, pos: [E.x + 900, E.y, E.z], vivo: parts[3] !== "morti" };
      atOut("DUNGEON: " + n + " giocatori finti dentro" + (parts[3] === "morti" ? " (morti)" : "")); return;
    }
    if (op === "prova") {   // dungeon prova: 8 giocatori finti dentro, banditi uccisi, conquista coi tempi /10 (nessun messaggio ai giocatori veri fuori)
      global.__rbDungCmd(["dungeon", "finti", "8"]); Object.keys(DG.attori).forEach(function (k) { if (vivo(Number(k))) mpSet(Number(k), "isDead", true); }); DG.baseNati = true;
      iniziaClaim(false, true); DG.claim.prova = true; atOut("DUNGEON: prova conquista avviata (8 finti, tempi /10)"); return;
    }
    if (op === "da_zero") {   // dungeon da_zero: tutto come all'inizio (conquista annullata, chiavi tolte, set_player spento, banditi e cesta rifatti, giocatore finto tolto)
      if (DG.claim) chiudiClaim("annullata: da_zero", "[OOC] Modalità conquista ANNULLATA", dentro());
      DG.setPlayer = 0;
      let n = 0; if (ST.conquistato) n = riattiva("da_zero"); else { n = togliChiavi(); rinasciBase("da_zero"); }
      try { if (global.__rbScambio && global.__rbScambio.finto) { mp.callPapyrusFunction("method", "ObjectReference", "Delete", forma(global.__rbScambio.finto.actor), []); global.__rbScambio.finto = null; } } catch (e) { }
      atOut("DUNGEON DA ZERO: conquistato=" + !!ST.conquistato + ", chiavi tolte a " + n + ", set_player spento, giocatore finto tolto"); return; }
    if (op === "on") { atOut("DUNGEON: riattivato, chiavi tolte a " + riattiva("autotest") + " personaggi"); return; }
    if (op === "reset") { atOut("DUNGEON: reset, rinascono " + rinasciBase("autotest")); return; }
    if (op === "scassina") {   // dungeon scassina: simula un minigioco riuscito del primo giocatore collegato sulla cesta (o "porta")
      const u = onlineUsers()[0]; const a = mp.getUserActor(u); const rid = parts[2] === "porta" ? DG.porte[0] : cestaId();
      mp._rbDungeon(a, "scasso", rid, 0); mp._rbDungeon(a, "aperto", rid, 1); atOut("DUNGEON: scasso riuscito simulato su " + rid.toString(16)); return;
    }
    if (op === "inv") {   // dungeon inv: cosa hanno addosso i banditi (anche morti) e cosa c'e' nella cesta
      const out = []; Object.keys(DG.attori).forEach(function (k) { try { const inv = mp.get(Number(k), "inventory"); out.push(DG.attori[k].kind + ":" + Number(k).toString(16) + (vivo(Number(k)) ? "" : "(morto)") + " = " + JSON.stringify((inv.entries || []).map(function (e) { return e.baseId.toString(16) + "x" + e.count + (e.worn ? "w" : ""); }))); } catch (e) { out.push(k + " errore " + e); } });
      try { const ci = mp.get(cestaId(), "inventory"); out.push("CESTA " + JSON.stringify((ci.entries || []).map(function (e) { return e.baseId.toString(16) + "x" + e.count; }))); } catch (e) { }
      atOut("DUNGEON inv:\n" + out.join("\n")); return;
    }
    if (op === "ripulisci") { Object.keys(DG.attori).forEach(function (k) { if (vivo(Number(k))) mpSet(Number(k), "isDead", true); }); atOut("DUNGEON: banditi uccisi"); return; }
    atOut("DUNGEON comandi: stato | esm | finti <n> [morti] | ripulisci | prova | on | reset");
  };
  // 27/11: a ogni riavvio le chiavi lasciate a terra spariscono (non restano sparse per il dungeon)
  setTimeout(function () { try { const ids = Object.keys(ST.chiaviTerra || {}); let n = 0;
    ids.forEach(function (k) { const id = Number(k); try { mp.callPapyrusFunction("method", "ObjectReference", "Disable", forma(id), [false]); } catch (e) { } try { mp.callPapyrusFunction("method", "ObjectReference", "Delete", forma(id), []); n++; } catch (e) { } });
    ST.chiaviTerra = {}; salva(); if (ids.length) dlog("riavvio: tolte " + n + "/" + ids.length + " chiavi rimaste a terra"); } catch (e) { dlog("pulizia chiavi errore " + e); } }, 5000);
  dlog("caricato: " + NOME + " " + (ST.conquistato ? "CONQUISTATA (spawn spenti)" : "attiva"));
})();


// ================== SCAMBIO FRA GIOCATORI [sc_v1] (04/12/2026) ==================
// Regole di Davide:
//  * in console: scambio_<ID> (l'ID e' quello in basso a sinistra). L'altro riceve la richiesta e accetta o rifiuta.
//  * finestra di scambio: il tuo inventario, la tua offerta, l'offerta dell'altro. Si puo' anche regalare (nessun controllo di valore).
//  * tutti e due cliccano OK (se uno cambia l'offerta gli OK si azzerano), poi a tutti e due "Vuoi effettuare questo scambio?" Si'/No.
//  * lo scambio avviene solo con due Si'. Il server sposta gli oggetti (niente doppioni, niente perdite).
//  * vicini (circa 5 metri); si annulla se uno si allontana, chiude la finestra, muore o esce. Gli oggetti indossati non si scambiano.
//  * prove (solo admin): scambio_finto = un "giocatore finto" (ID 9999) davanti a te che accetta, da' OK e dice Si' da solo.
(function () {
  const SC = global.__rbScambio = global.__rbScambio || { sess: {}, rich: {}, finto: null, n: 0 };
  const slog = function (t) { log("[SCAMBIO] " + t); };
  const FINTO_PID = 9999, FINTO_BASE = 0x00013480, FINTO_BASE2 = 0x000A2C8E;   // aspetto di Faendal (cittadino qualsiasi, non ferma il giocatore per parlare); riserva: Lydia
  const DIST_INIZIO = 420, DIST_FINE = 700;          // ~6 m per iniziare, ~10 m e si annulla
  const RICHIESTA_MS = 10000;   // dopo 10 s senza risposta: "Scambio annullato" a chi l'ha chiesto

  // --- chi e' chi: u = userId (giocatore vero) oppure "finto" ---
  function attore(u) { if (u === "finto") return SC.finto ? SC.finto.actor : 0; try { return mp.getUserActor(u) || 0; } catch (e) { return 0; } }
  function pidDi(u) { return u === "finto" ? FINTO_PID : profileOfUser(u); }
  function nomeDi(u) {   // nome del personaggio in gioco (se c'e'), altrimenti "Giocatore N"
    if (u === "finto") return "Giocatore finto";
    try { const ap = mp.get(mp.getUserActor(u), "appearance"); if (ap && ap.name && String(ap.name).trim()) return String(ap.name).trim(); } catch (e) { }
    return "Giocatore " + profileOfUser(u);
  }
  function userDaPid(pid) {
    if (pid === FINTO_PID && SC.finto) return "finto";
    const us = onlineUsers(); for (let i = 0; i < us.length; i++) if (profileOfUser(us[i]) === pid) return us[i];
    return null;
  }
  function manda(u, o) { if (u === "finto") return; o.customPacketType = "rbTrade"; sendTo(u, o); }
  function avvisa(u, t) { if (u === "finto") return; sendTo(u, { customPacketType: "rbNotify", text: t }); }
  function distanza(a, b) { try { const p = mp.get(a, "pos"), q = mp.get(b, "pos"); const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2]; return Math.sqrt(dx * dx + dy * dy + dz * dz); } catch (e) { return 1e9; } }
  function stessaCella(a, b) { try { return mp.get(a, "worldOrCellDesc") === mp.get(b, "worldOrCellDesc"); } catch (e) { return false; } }
  function morto(a) { try { return !!mp.get(a, "isDead"); } catch (e) { return false; } }

  // --- inventario: solo gli oggetti NON indossati; ogni tipo ha una chiave k (l'oggetto senza quantita') ---
  function chiaveDi(x) { const c = {}; Object.keys(x).sort().forEach(function (f) { if (f !== "count" && f !== "worn" && f !== "wornLeft") c[f] = x[f]; }); return JSON.stringify(c); }
  function liberi(a) {
    const out = {}; let inv = null; try { inv = mp.get(a, "inventory"); } catch (e) { }
    ((inv && inv.entries) || []).forEach(function (x) { if (!x || x.worn || x.wornLeft || !(x.count > 0)) return; const k = chiaveDi(x); if (!out[k]) out[k] = { k: k, e: x, c: 0 }; out[k].c += x.count; });
    return out;
  }
  SC.ed = SC.ed || {};
  function editorId(b) { if (SC.ed[b] !== undefined) return SC.ed[b]; let e = ""; try { const r = mp.lookupEspmRecordById(b); e = (r && r.record && r.record.editorId) || ""; } catch (x) { } SC.ed[b] = e; return e; }
  function vistaOggetto(o, c) { return { k: o.k, b: o.e.baseId, c: c, nm: o.e.name || "", ed: editorId(o.e.baseId) }; }   // ed: nome tecnico, se il gioco non da' il nome

  // --- sessioni ---
  function sessDi(u) { const ids = Object.keys(SC.sess); for (let i = 0; i < ids.length; i++) { const s = SC.sess[ids[i]]; if (s.a === u || s.b === u) return s; } return null; }
  function lato(s, u) { return s.a === u ? "a" : "b"; }
  function altro(s, u) { return s.a === u ? s.b : s.a; }

  function inviaStato(s) {
    [s.a, s.b].forEach(function (u) {
      if (u === "finto") return;
      const io = lato(s, u), lui = io === "a" ? "b" : "a";
      const mieLib = liberi(attore(u)), sueLib = liberi(attore(altro(s, u)));
      const inv = Object.keys(mieLib).map(function (k) { const giaOff = s.off[io][k] || 0; return vistaOggetto(mieLib[k], mieLib[k].c - giaOff); }).filter(function (x) { return x.c > 0; });
      const mia = Object.keys(s.off[io]).filter(function (k) { return mieLib[k]; }).map(function (k) { return vistaOggetto(mieLib[k], s.off[io][k]); });
      const sua = Object.keys(s.off[lui]).filter(function (k) { return sueLib[k]; }).map(function (k) { return vistaOggetto(sueLib[k], s.off[lui][k]); });
      manda(u, { t: "stato", sid: s.id, altro: pidDi(altro(s, u)), nome: nomeDi(altro(s, u)), inv: inv, mia: mia, sua: sua, okIo: !!s.ok[io], okLui: !!s.ok[lui], fase: s.fase, siIo: s.si[io] });
    });
  }
  function chiudi(s, motivo, perChi) {
    if (!SC.sess[s.id]) return; delete SC.sess[s.id];
    [s.a, s.b].forEach(function (u) { manda(u, { t: "chiudi", motivo: (perChi && perChi[u]) || motivo }); });
    slog("sessione " + s.id + " chiusa: " + motivo);
  }
  function apri(a, b) {
    SC.n++; const s = { id: SC.n, a: a, b: b, off: { a: {}, b: {} }, ok: { a: false, b: false }, si: { a: null, b: null }, fase: "offerta", t: Date.now() };
    SC.sess[s.id] = s; slog("sessione " + s.id + " aperta: " + pidDi(a) + " con " + pidDi(b));
    if (b === "finto" || a === "finto") { const f = s.a === "finto" ? "a" : "b"; const lib = liberi(attore("finto")); const oro = Object.keys(lib).filter(function (k) { return lib[k].e.baseId === 0xF; })[0]; if (oro) s.off[f][oro] = Math.min(10, lib[oro].c); }   // il finto regala 10 monete (prova dei due versi)
    inviaStato(s);
  }

  // --- esecuzione: controlla di nuovo tutto e sposta gli oggetti ---
  function esegui(s) {
    const A = attore(s.a), B = attore(s.b);
    const libA = liberi(A), libB = liberi(B);
    const manca = function (lib, off) { return Object.keys(off).some(function (k) { return !lib[k] || lib[k].c < off[k]; }); };
    if (manca(libA, s.off.a) || manca(libB, s.off.b)) { chiudi(s, "Scambio annullato: qualcuno non ha piu' gli oggetti offerti."); return; }
    const togli = function (actor, off) {
      const inv = mp.get(actor, "inventory") || { entries: [] }; const out = (inv.entries || []).map(function (x) { return Object.assign({}, x); });
      Object.keys(off).forEach(function (k) { let n = off[k]; out.forEach(function (x) { if (n <= 0 || x.worn || x.wornLeft || chiaveDi(x) !== k) return; const t = Math.min(n, x.count); x.count -= t; n -= t; }); });
      return out.filter(function (x) { return x.count > 0; });
    };
    const metti = function (entries, lib, off) {
      Object.keys(off).forEach(function (k) { const n = off[k]; if (!(n > 0)) return; const e = entries.find(function (x) { return !x.worn && !x.wornLeft && chiaveDi(x) === k; });
        if (e) e.count += n; else { const nuovo = Object.assign({}, lib[k].e); delete nuovo.worn; delete nuovo.wornLeft; nuovo.count = n; entries.push(nuovo); } });
      return entries;
    };
    let invA = togli(A, s.off.a), invB = togli(B, s.off.b);
    invA = metti(invA, libB, s.off.b); invB = metti(invB, libA, s.off.a);
    try { mpSet(A, "inventory", { entries: invA }); mpSet(B, "inventory", { entries: invB }); }
    catch (e) { slog("ERRORE scambio " + s.id + ": " + e); chiudi(s, "Errore: scambio annullato."); return; }
    const conta = function (off) { return Object.keys(off).reduce(function (t, k) { return t + off[k]; }, 0); };
    slog("FATTO " + s.id + ": " + pidDi(s.a) + " da' " + JSON.stringify(s.off.a) + " | " + pidDi(s.b) + " da' " + JSON.stringify(s.off.b));
    const msg = {}; msg[s.a] = "Scambio effettuato: hai ricevuto " + conta(s.off.b) + " oggetti."; msg[s.b] = "Scambio effettuato: hai ricevuto " + conta(s.off.a) + " oggetti.";
    chiudi(s, "Scambio effettuato.", msg);
  }

  // --- il giocatore finto risponde da solo ---
  function fintoAgisce(s) {
    if (!(s.a === "finto" || s.b === "finto")) return;
    const f = s.a === "finto" ? "a" : "b", h = f === "a" ? "b" : "a";
    setTimeout(function () {
      if (!SC.sess[s.id]) return;
      if (s.fase === "offerta" && s.ok[h] && !s.ok[f]) { s.ok[f] = true; dopoOk(s); }
      else if (s.fase === "conferma" && s.si[f] === null) { s.si[f] = true; dopoSi(s); }
    }, 1200);
  }
  function dopoOk(s) {
    if (s.ok.a && s.ok.b && s.fase === "offerta") { s.fase = "conferma"; s.si = { a: null, b: null }; }
    inviaStato(s); fintoAgisce(s);
  }
  function dopoSi(s) {
    if (s.si.a === false || s.si.b === false) { const chi = s.si.a === false ? s.a : s.b; chiudi(s, "Scambio rifiutato da " + nomeDi(chi) + "."); return; }
    if (s.si.a && s.si.b) { esegui(s); return; }
    inviaStato(s); fintoAgisce(s);
  }

  // --- comandi dalla console: scambio_<ID>, scambio_finto, scambio_finto_via ---
  global.__rbScambioConsole = function (userId, testo) {
    if (/Script command "avvia[_-]?scambio"/i.test(testo)) {   // prova (admin): dopo 5 s il giocatore finto ti manda una richiesta di scambio
      const k0 = userId + ":avvia"; SC.ult = SC.ult || {}; if (SC.ult[k0] && Date.now() - SC.ult[k0] < 1500) return; SC.ult[k0] = Date.now();
      if (!isAdminUser(userId)) { avvisa(userId, "Comando riservato agli admin."); return; }
      if (!SC.finto) { avvisa(userId, "Prima scrivi scambio_finto (il giocatore finto, ID " + FINTO_PID + ")."); return; }
      if (sessDi(userId) || sessDi("finto")) { avvisa(userId, "C'e' gia' uno scambio aperto."); return; }
      avvisa(userId, "Tra 5 secondi il giocatore finto (ID " + FINTO_PID + ") ti chiede uno scambio.");
      setTimeout(function () {
        try {
          if (sessDi(userId) || sessDi("finto")) return;
          const A = attore("finto"), B = attore(userId);
          if (!A || !B || !stessaCella(A, B) || distanza(A, B) > DIST_INIZIO) { avvisa(userId, "Il giocatore finto e' troppo lontano: scrivi di nuovo scambio_finto per averlo davanti."); return; }
          SC.rich[userId] = { da: "finto", t: Date.now() }; manda(userId, { t: "richiesta", da: FINTO_PID, nome: nomeDi("finto") });
          slog("avvia_scambio: il finto chiede a " + profileOfUser(userId));
        } catch (e) { slog("avvia_scambio errore " + e); }
      }, 5000);
      return;
    }
    const m = /Script command "scambio[_-]?([a-zA-Z0-9_-]+)"/i.exec(testo); if (!m) return;   // scambio_2 (anche scambio-2 / scambio2)
    const arg = m[1].toLowerCase().replace(/-/g, "_");
    const k = userId + ":" + arg; SC.ult = SC.ult || {}; if (SC.ult[k] && Date.now() - SC.ult[k] < 1500) return; SC.ult[k] = Date.now();
    if (arg === "finto" || arg === "finto_via") {
      if (!isAdminUser(userId)) { avvisa(userId, "Comando riservato agli admin."); return; }
      if (SC.finto) { try { mp.callPapyrusFunction("method", "ObjectReference", "Delete", { type: "form", desc: mp.getDescFromId(SC.finto.actor) }, []); } catch (e) { } SC.finto = null; }
      if (arg === "finto_via") { avvisa(userId, "Giocatore finto tolto."); return; }
      try {
        const me = mp.getUserActor(userId); const ld = mp.get(me, "locationalData"); const a = ((ld.rot && ld.rot[2]) || 0) * Math.PI / 180;
        let id = 0; try { id = mpPlace(FINTO_BASE); } catch (e0) { slog("base del finto non va: " + e0); id = mpPlace(FINTO_BASE2); }
        mpSet(id, "locationalData", { cellOrWorldDesc: ld.cellOrWorldDesc, pos: [ld.pos[0] + Math.sin(a) * 150, ld.pos[1] + Math.cos(a) * 150, ld.pos[2] + 10], rot: [0, 0, ((ld.rot && ld.rot[2]) || 0) + 180] });
        mpSet(id, "private.rbTitle", "Giocatore finto (ID " + FINTO_PID + ")");
        setTimeout(function () { try { const inv0 = mp.get(id, "inventory") || { entries: [] }; const ent = (inv0.entries || []).slice();   // tiene i suoi vestiti e aggiunge gli oggetti per le prove
          ent.push({ baseId: 0xF, count: 100 }, { baseId: 0x0001397E, count: 1 }, { baseId: 0xA, count: 5 }); mpSet(id, "inventory", { entries: ent }); } catch (e) { slog("finto inventario errore " + e); } }, 800);
        SC.finto = { actor: id };
        avvisa(userId, "Giocatore finto davanti a te: ID " + FINTO_PID + ". Scrivi scambio_" + FINTO_PID + ".");
        slog("giocatore finto creato " + id.toString(16));
      } catch (e) { avvisa(userId, "Giocatore finto: errore " + e); slog("finto errore " + e); }
      return;
    }
    const pid = Number(arg); if (!(pid >= 0)) { avvisa(userId, "Scrivi scambio_ seguito dall'ID del giocatore, per esempio scambio_2."); return; }
    if (pid === profileOfUser(userId)) { avvisa(userId, "Non puoi scambiare con te stesso."); return; }
    const altroU = userDaPid(pid); if (altroU === null) { avvisa(userId, "Il giocatore " + pid + " non e' online."); return; }
    if (sessDi(userId)) { avvisa(userId, "Stai gia' facendo uno scambio."); return; }
    if (Object.keys(SC.rich).some(function (x) { return SC.rich[x].da === userId; })) { avvisa(userId, "Stai gia' aspettando una risposta."); return; }
    if (sessDi(altroU)) { avvisa(userId, "Il giocatore " + pid + " sta gia' facendo uno scambio."); return; }
    const A = attore(userId), B = attore(altroU);
    if (!A || !B || !stessaCella(A, B) || distanza(A, B) > DIST_INIZIO) { avvisa(userId, "Devi essere vicino al giocatore " + pid + " (circa 5 metri)."); return; }
    if (morto(A) || morto(B)) { avvisa(userId, "Non si puo' scambiare adesso."); return; }
    if (altroU === "finto") { manda(userId, { t: "attesa" }); setTimeout(function () { if (!sessDi(userId)) apri(userId, "finto"); }, 1500); return; }
    if (SC.rich[altroU] && Date.now() - SC.rich[altroU].t < RICHIESTA_MS) { avvisa(userId, "Il giocatore " + pid + " ha gia' una richiesta di scambio: riprova tra poco."); return; }
    SC.rich[altroU] = { da: userId, t: Date.now() };
    manda(altroU, { t: "richiesta", da: profileOfUser(userId), nome: nomeDi(userId) });
    manda(userId, { t: "attesa" });   // a schermo: "In attesa di risposta..."
    slog(profileOfUser(userId) + " chiede scambio a " + pid);
  };

  // --- pacchetti dalla finestra di scambio ---
  global.__rbTrade = function (userId, c) {
    const a = String(c.a || "");
    if (a === "accetta" || a === "rifiuta") {
      const r = SC.rich[userId]; delete SC.rich[userId];
      if (!r || Date.now() - r.t > RICHIESTA_MS + 1500) { manda(userId, { t: "chiudi", motivo: "" }); return; }
      if (a === "rifiuta") { manda(r.da, { t: "chiudi", motivo: "Scambio annullato" }); return; }
      if (sessDi(r.da) || sessDi(userId)) { manda(userId, { t: "chiudi", motivo: "Uno dei due sta gia' facendo uno scambio." }); return; }
      const A = attore(r.da), B = attore(userId);
      if (!A || !B || !stessaCella(A, B) || distanza(A, B) > DIST_FINE) { manda(userId, { t: "chiudi", motivo: "Siete troppo lontani per scambiare." }); avvisa(r.da, "Scambio annullato: siete troppo lontani."); return; }
      apri(r.da, userId); return;
    }
    const s = sessDi(userId); if (!s) { manda(userId, { t: "chiudi", motivo: "" }); return; }
    const io = lato(s, userId), lui = io === "a" ? "b" : "a";
    if (a === "annulla") { const msg = {}; msg[altro(s, userId)] = nomeDi(userId) + " ha chiuso lo scambio."; msg[userId] = "Scambio annullato."; chiudi(s, "annullato", msg); return; }
    if (a === "agg" || a === "tog") {
      if (s.fase !== "offerta") return;
      const k = String(c.k || ""); const lib = liberi(attore(userId)); if (!lib[k]) return;
      const ora = s.off[io][k] || 0; let n = Math.floor(Number(c.n) || 0); if (n === -1) n = (a === "agg" ? lib[k].c - ora : ora);   // -1 = tutto
      if (!(n > 0)) return;   // niente numeri strani
      const nuovo = a === "agg" ? Math.min(lib[k].c, ora + n) : Math.max(0, ora - n);
      if (nuovo === ora) return;
      if (nuovo > 0) s.off[io][k] = nuovo; else delete s.off[io][k];
      s.ok = { a: false, b: false };   // l'offerta e' cambiata: OK di nuovo per tutti e due
      inviaStato(s); return;
    }
    if (a === "ok") { if (s.fase !== "offerta") return; s.ok[io] = !s.ok[io]; dopoOk(s); return; }
    if (a === "si" || a === "no") { if (s.fase !== "conferma" || s.si[io] !== null) return; s.si[io] = a === "si"; dopoSi(s); return; }
  };

  // --- prove dal server (autotest "dungeon scambio <azione> [baseId hex] [n]"): come se il giocatore cliccasse nella finestra ---
  global.__rbTradeTest = function (userId, a, baseHex, n) {
    if (a === "clicca") { manda(userId, { t: "clicca", testo: String(baseHex || "").replace(/~/g, " "), riga: String(n || "").replace(/~/g, " ") }); return "clic mandato: " + baseHex + (n ? " (riga " + n + ")" : ""); }
    if (a === "lontano" || a === "vicino") { if (!SC.finto) return "manca il finto"; const me = mp.getUserActor(userId); const ld = mp.get(me, "locationalData"); const d = a === "lontano" ? 1200 : 150;
      mpSet(SC.finto.actor, "locationalData", { cellOrWorldDesc: ld.cellOrWorldDesc, pos: [ld.pos[0] + d, ld.pos[1], ld.pos[2] + 10], rot: ld.rot }); return "finto spostato a " + d; }
    if (a === "attesa") { if (!SC.finto) return "manca il finto"; SC.rich["finto"] = { da: userId, t: Date.now() }; manda(userId, { t: "attesa" }); return "chiesto al finto, che non risponde"; }   // prova: il giocatore chiede e l'altro non avvia
    if (a === "richiesta") { if (!SC.finto) return "manca il giocatore finto"; SC.rich[userId] = { da: "finto", t: Date.now() }; manda(userId, { t: "richiesta", da: FINTO_PID, nome: nomeDi("finto") }); return "richiesta mandata"; }
    const c = { a: a, n: Number(n) || 1 };
    if (baseHex) { const lib = liberi(attore(userId)); const b = parseInt(baseHex, 16); const s0 = sessDi(userId); const off = s0 ? s0.off[lato(s0, userId)] : {};
      const k = Object.keys(lib).filter(function (x) { return lib[x].e.baseId === b; })[0] || Object.keys(off).filter(function (x) { try { return JSON.parse(x).baseId === b; } catch (e) { return false; } })[0]; c.k = k; }
    global.__rbTrade(userId, c);
    const s = sessDi(userId); return s ? JSON.stringify({ fase: s.fase, ok: s.ok, si: s.si, off: s.off }) : "nessuna sessione";
  };

  // --- controllo continuo: distanza, morte, uscita, richieste scadute ---
  if (SC.timer) { try { clearInterval(SC.timer); } catch (e) { } }
  SC.timer = setInterval(function () {
    try {
      const on = onlineUsers();
      Object.keys(SC.rich).forEach(function (u) { if (Date.now() - SC.rich[u].t > RICHIESTA_MS) { const r = SC.rich[u]; delete SC.rich[u]; manda(u === "finto" ? "finto" : Number(u), { t: "chiudi", motivo: "" }); manda(r.da, { t: "chiudi", motivo: "Scambio annullato" }); } });
      Object.keys(SC.sess).forEach(function (id) {
        const s = SC.sess[id]; const A = attore(s.a), B = attore(s.b);
        const fuori = function (u) { return u !== "finto" && on.indexOf(u) < 0; };
        if (fuori(s.a) || fuori(s.b) || !A || !B) { chiudi(s, "Scambio annullato: un giocatore e' uscito."); return; }
        if (morto(A) || morto(B)) { chiudi(s, "Scambio annullato."); return; }
        if (!stessaCella(A, B) || distanza(A, B) > DIST_FINE) { chiudi(s, "Scambio annullato: vi siete allontanati."); return; }
        if (Date.now() - s.t > 10 * 60 * 1000) { chiudi(s, "Scambio annullato: tempo scaduto."); return; }
      });
    } catch (e) { slog("controllo errore " + e); }
  }, 1000);
  slog("caricato");
})();
