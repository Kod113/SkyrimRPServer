// Atronach RP - Creation Kit: nomi italiani degli oggetti del catalogo (autore: alessio)
//
// Gli oggetti di Skyrim senza nome nel gioco (muri, case, rocce...) hanno solo un "editor ID" inglese, per esempio
// WRHouseWallCorner01 o NorCaveRubblePile02. Qui lo si spezza in parole e lo si traduce:
//   WRHouseWallCorner01  ->  "Angolo muro casa (Whiterun) 01"
// In inglese la parola principale e' l'ultima ("wall corner" = angolo del muro), in italiano la prima: per questo
// l'ordine delle parole si gira. Luoghi e stili (Whiterun, nordico, nanico...) vanno tra parentesi in fondo.
// Le parole sono state scelte guardando le 17655 voci del catalogo vero (le piu' frequenti).

"use strict";

// Luoghi, stili e DLC: tra parentesi
const LUOGHI = {
  wr: "Whiterun", whiterun: "Whiterun", wh: "Windhelm", windhelm: "Windhelm", rif: "Riften", riften: "Riften", sol: "Solitude", solitude: "Solitude",
  mrk: "Markarth", markarth: "Markarth", winterhold: "Winterhold", dawnstar: "Dawnstar", falkreath: "Falkreath", morthal: "Morthal", riverwood: "Riverwood",
  helgen: "Helgen", nor: "nordico", nordic: "nordico", nord: "nordico", dwe: "nanico", dwemer: "nanico", dwarven: "nanico", imp: "imperiale", imperial: "imperiale",
  falmer: "Falmer", farm: "fattoria", farmhouse: "fattoria", cas: "castello", castle: "castello", apo: "Apocrypha", apoc: "Apocrypha", apocrypha: "Apocrypha",
  rr: "Raven Rock", skaal: "Skaal", telvanni: "Telvanni", redoran: "Redoran", hh: "Alto Hrothgar", hrothgar: "Alto Hrothgar", greybeard: "Barbegrigie",
  sov: "Sovngarde", sovngarde: "Sovngarde", blackreach: "Blackreach", orc: "orchesco", orcish: "orchesco", stockade: "palizzata", reach: "Reach",
  tundra: "tundra", marsh: "palude", forest: "foresta", coast: "costa", volcanic: "vulcanico", byoh: "Hearthfire", byohw: "Hearthfire", skyrim: "", college: "Collegio",
  ar: "rovine ayleid", ayleid: "rovine ayleid", se: "elfi delle nevi", soul: "anima", cairn: "Tumulo", draugr: "draugr", vampire: "vampiri", dragon: "drago",
  hagraven: "corvo-strega", giant: "giganti", riekling: "riekling", katariah: "Katariah", hvalunstrad: "", haven: "Haven", noble: "nobile", common: "comune",
  merchant: "mercante", temple: "tempio", jail: "prigione", inn: "locanda", blacksmith: "fabbro", alchemy: "alchimia", mage: "maghi", civil: "", civ: "",
  mine: "miniera", cave: "caverna", ruins: "rovine", azura: "Azura", nocturnal: "Nocturnal", talos: "Talos", mara: "Mara", dibella: "Dibella", stahlrim: "stalhrim",
  ebony: "ebano", glass: "vetro", silver: "argento", gold: "oro", iron: "ferro", steel: "acciaio", elven: "elfico", daedric: "daedrico",
};
// Parole tradotte (nomi e aggettivi)
const PAROLE = {
  wall: "muro", walls: "muri", wal: "muro", stonewall: "muro di pietra", freewall: "muro", door: "porta", doorway: "porta", hall: "sala", room: "stanza", rm: "stanza",
  ice: "ghiaccio", rock: "roccia", rocks: "rocce", house: "casa", corner: "angolo", light: "luce", dirt: "terra", pile: "mucchio", ore: "minerale", part: "parte",
  floor: "pavimento", tower: "torre", rtower: "torre", rubble: "macerie", rubbles: "macerie", mid: "centrale", cor: "corridoio", chest: "forziere", tree: "albero", end: "fine",
  interior: "interno", int: "interno", ext: "esterno", exterior: "esterno", ex: "esterno", balcony: "balcone", bridge: "ponte", facade: "facciata", plat: "piattaforma",
  platform: "piattaforma", grass: "erba", shaft: "pozzo", roof: "tetto", small: "piccolo", sm: "piccolo", cliff: "scogliera", cliffs: "scogliere", road: "strada",
  straight: "dritto", str: "dritto", fall: "cascata", falls: "cascata", waterfall: "cascata", pine: "pino", ash: "cenere", cap: "copertura", large: "grande", lg: "grande",
  big: "grande", md: "medio", medium: "medio", wood: "legno", wooden: "di legno", mountain: "montagna", stairs: "scale", stair: "scala", steps: "gradini", step: "gradino",
  pillar: "pilastro", beam: "trave", beams: "travi", woodbeam: "trave di legno", cloud: "nuvola", ramp: "rampa", arch: "arco", banner: "stendardo", top: "parte alta",
  table: "tavolo", high: "alto", stone: "pietra", frozen: "ghiacciato", curve: "curva", heavy: "pesante", bldg: "edificio", building: "edificio", water: "acqua",
  bone: "osso", bones: "ossa", single: "singolo", chunk: "pezzo", shelf: "mensola", dead: "morto", dark: "scuro", chair: "sedia", book: "libro", entrance: "ingresso",
  double: "doppio", dbl: "doppio", scaffold: "impalcatura", scaf: "impalcatura", blue: "blu", ship: "nave", front: "facciata", trap: "trappola", shack: "baracca",
  rshack: "baracca", trim: "bordo", hole: "buco", boulder: "masso", word: "parola", magic: "magia", fire: "fuoco", mound: "tumulo", short: "corto", moss: "muschio",
  mossy: "muschioso", candle: "candela", broken: "rotto", broke: "rotto", out: "fuori", win: "finestra", window: "finestra", flora: "pianta", piece: "pezzo",
  puzzle: "enigma", shape: "forma", bedroll: "giaciglio", half: "mezzo", hay: "fieno", sign: "insegna", gate: "cancello", mist: "nebbia", fog: "nebbia", bed: "letto",
  pit: "fossa", second: "secondo", corundum: "corindone", moonstone: "pietra di luna", orichalcum: "oricalco", quicksilver: "argento vivo", city: "città", war: "guerra",
  furniture: "mobile", gem: "gemma", distant: "lontano", ceiling: "soffitto", ceil: "soffitto", cei: "soffitto", map: "mappa", crystal: "cristallo", side: "lato",
  wet: "bagnato", sky: "cielo", dock: "molo", dockside: "banchina", field: "campo", glacier: "ghiacciaio", beach: "spiaggia", fence: "recinto", rug: "tappeto",
  column: "colonna", col: "colonna", mushroom: "fungo", mush: "fungo", walkway: "passerella", statue: "statua", low: "basso", trophy: "trofeo", torch: "torcia",
  keep: "mastio", land: "terra", skull: "teschio", flag: "bandiera", barrel: "barile", ring: "anello", vine: "rampicante", shadow: "ombra", spider: "ragno",
  sword: "spada", human: "umano", elf: "elfo", bench: "panca", shrine: "altare", partition: "divisorio", river: "fiume", sconce: "applique", sulfur: "zolfo",
  workbench: "banco da lavoro", main: "principale", block: "blocco", blocks: "blocchi", upper: "superiore", slope: "pendio", dust: "polvere", shell: "conchiglia",
  icicle: "ghiacciolo", flat: "piatto", burnt: "bruciato", mounted: "appeso", sunlight: "luce del sole", crate: "cassa", dwelling: "abitazione", red: "rosso",
  terrace: "terrazza", thin: "sottile", round: "rotondo", axe: "ascia", smoke: "fumo", container: "contenitore", raised: "rialzato", empty: "vuoto", open: "aperto",
  frame: "telaio", framing: "intelaiatura", rack: "rastrelliera", root: "radice", tall: "alto", log: "tronco", weapon: "arma", rope: "corda", coffin: "bara",
  campfire: "falò", drift: "cumulo", stream: "ruscello", bottom: "fondo", pot: "vaso", head: "testa", woodplanks: "assi di legno", bay: "baia", shrub: "arbusto",
  lichen: "lichene", post: "palo", posts: "pali", pole: "palo", secret: "segreto", pipe: "tubo", display: "espositore", edge: "bordo", cluster: "gruppo", portal: "portale",
  wheel: "ruota", key: "chiave", shout: "urlo", glow: "bagliore", skeever: "skeever", black: "nero", wind: "vento", mausoleum: "mausoleo", new: "nuovo",
  iceberg: "iceberg", plate: "piatto", pedestal: "piedistallo", port: "porto", sarcophagus: "sarcofago", urn: "urna", stand: "supporto", gray: "grigio", grey: "grigio",
  burning: "in fiamme", rib: "costola", debris: "detriti", blood: "sangue", metal: "metallo", riverbed: "letto del fiume", hanging: "appeso", path: "sentiero",
  rail: "ringhiera", lever: "leva", left: "sinistro", right: "destro", full: "pieno", slab: "lastra", destroyed: "distrutto", bowl: "ciotola", corpse: "cadavere",
  satchel: "borsa", plaza: "piazza", throne: "trono", mud: "fango", mill: "mulino", frost: "gelo", mammoth: "mammut", cupboard: "credenza", stable: "stalla",
  stables: "stalle", cage: "gabbia", glazed: "smaltato", stump: "ceppo", hut: "capanna", nest: "nido", pool: "pozza", fort: "forte", altar: "altare", bend: "curva",
  shield: "scudo", canal: "canale", canals: "canali", island: "isola", cart: "carro", forge: "forgia", steam: "vapore", lamp: "lampada", tent: "tenda", vendor: "bancarella",
  patio: "patio", narrow: "stretto", weathered: "consumato", floe: "lastra di ghiaccio", alcove: "nicchia", spell: "incantesimo", pond: "stagno", egg: "uovo",
  spit: "spiedo", back: "retro", pelt: "pelle", bow: "arco", fern: "felce", foundation: "fondamenta", web: "ragnatela", white: "bianco", market: "mercato",
  basket: "cesto", deck: "ponte", barrier: "barriera", creek: "torrente", fish: "pesce", leg: "gamba", bar: "sbarra", mead: "idromele", planter: "fioriera",
  loft: "soppalco", dam: "diga", invisible: "invisibile", glade: "radura", stacks: "pile", priest: "sacerdote", crafting: "lavorazione", bandit: "banditi",
  claw: "artiglio", lantern: "lanterna", chimney: "camino", inner: "interno", court: "cortile", chandelier: "lampadario", aspen: "pioppo", basalt: "basalto",
  oil: "olio", totem: "totem", doomstone: "pietra del destino", meadery: "idromeleria", sack: "sacco", midden: "immondezzaio", ground: "terreno", critter: "animaletto",
  fragment: "frammento", burial: "sepoltura", grate: "grata", well: "pozzo", square: "quadrato", den: "tana", ledge: "sporgenza", tile: "piastrella", gravestone: "lapide",
  tombstone: "lapide", gear: "ingranaggio", exit: "uscita", mask: "maschera", bear: "orso", lift: "ascensore", divider: "divisorio", ocean: "oceano", crag: "rupe",
  obelisk: "obelisco", plateau: "altopiano", splash: "spruzzo", gourd: "zucca", lake: "lago", bulwark: "bastione", dummy: "manichino", armor: "armatura", chain: "catena",
  horn: "corno", staff: "bastone", anchor: "ancora", fireplace: "camino", deer: "cervo", maze: "labirinto", salmon: "salmone", body: "corpo", dagger: "pugnale",
  poison: "veleno", target: "bersaglio", horse: "cavallo", mace: "mazza", wardrobe: "armadio", closed: "chiuso", trapdoor: "botola", wolf: "lupo", green: "verde",
  purple: "viola", orange: "arancione", yellow: "giallo", brazier: "braciere", counter: "bancone", cover: "copertura", ridge: "cresta", bookshelf: "libreria",
  dome: "cupola", safe: "cassaforte", ladder: "scala a pioli", box: "scatola", guard: "guardia", warhammer: "martello da guerra", firewood: "legna", leaves: "foglie",
  boat: "barca", elk: "alce", embers: "braci", eye: "occhio", core: "nucleo", great: "grande", lock: "serratura", lower: "inferiore", rain: "pioggia", chamber: "camera",
  stall: "bancarella", werewolf: "lupo mannaro", troll: "troll", ingot: "lingotto", greatsword: "spadone", goat: "capra", helmet: "elmo", cooking: "cucina",
  longhouse: "casa lunga", observatory: "osservatorio", flame: "fiamma", circle: "cerchio", case: "teca", flower: "fiore", clump: "ciuffo", wing: "ala", solid: "pieno",
  wayshrine: "santuario", crypt: "cripta", goblet: "calice", moth: "falena", heart: "cuore", jug: "brocca", horker: "horker", shipwreck: "relitto", puddle: "pozzanghera",
  plaque: "targa", bee: "ape", jar: "barattolo", portcullis: "saracinesca", torture: "tortura", strongbox: "cassaforte", bottle: "bottiglia", sphere: "sfera",
  chaurus: "chaurus", porch: "veranda", peak: "picco", awning: "tettoia", mural: "murale", fountain: "fontana", bust: "busto", crown: "corona", storm: "tempesta",
  remains: "resti", hawk: "falco", cavern: "caverna", wine: "vino", handle: "maniglia", pier: "pontile", cobweb: "ragnatela", xcobweb: "ragnatela", hitch: "palo",
  enclosure: "recinto", rapids: "rapide", xrapids: "rapide", death: "morte", segment: "segmento", tail: "coda", bolt: "dardo", ritual: "rituale", emerald: "smeraldo",
  sapphire: "zaffiro", ruby: "rubino", cave: "caverna", mine: "miniera", ruins: "rovine", castle: "castello", temple: "tempio", hallway: "corridoio", corridor: "corridoio",
  stockade: "palizzata", tundra: "tundra", farmhouse: "fattoria", farm: "fattoria", noble: "nobile", common: "comune", merchant: "mercante", jail: "prigione",
  rug: "tappeto", snow: "neve", sn: "neve", snowy: "innevato", way: "passaggio", tree: "albero", trees: "alberi", plant: "pianta", plants: "piante", bush: "cespuglio",
  boulders: "massi", stones: "pietre", landscape: "paesaggio", load: "", screen: "", static: "", activator: "", default: "", test: "", temp: "", tmp: "",
  marker: "segnaposto", fx: "effetto", amb: "ambiente", ambient: "ambiente", effects: "effetti", dungeon: "dungeon", dungeons: "dungeon", clutter: "oggetti vari",
  misc: "vari", architecture: "architettura", hearth: "focolare", chandeliers: "lampadari", dragonclaw: "artiglio di drago", sabre: "sciabola", cat: "felino",
  child: "bambino", male: "uomo", female: "donna", skeleton: "scheletro", treas: "tesoro", treasure: "tesoro", loot: "bottino", reward: "ricompensa",
  ingrd: "ingredienti", ingredient: "ingrediente", alchemist: "alchimista", alch: "alchimia", throne: "trono", war: "guerra", hanging: "appeso",
  tower: "torre", watchtower: "torre di guardia", barracks: "caserma", stairway: "scalinata", balustrade: "balaustra", railing: "ringhiera", support: "sostegno",
  supports: "sostegni", cave: "caverna", tunnel: "tunnel", gate: "cancello", palisade: "palizzata", cobblestone: "acciottolato", cobble: "acciottolato",
  ruin: "rovina", grave: "tomba", tomb: "tomba", hut: "capanna", cabin: "capanna", tavern: "taverna", shop: "negozio", store: "negozio", sack: "sacco",
  wagon: "carro", carriage: "carrozza", anvil: "incudine", grindstone: "mola", smelter: "fonderia", tanning: "conciatura", tanningrack: "rastrelliera per conciare",
  loom: "telaio", cauldron: "calderone", oven: "forno", stove: "stufa", kitchen: "cucina", dresser: "cassettone", endtable: "comodino", nightstand: "comodino",
  stool: "sgabello", throne: "trono", cradle: "culla", crib: "culla", mannequin: "manichino", weaponrack: "rastrelliera per armi", bucket: "secchio", broom: "scopa",
  shovel: "pala", pickaxe: "piccone", hammer: "martello", tongs: "tenaglie", candelabra: "candelabro", candlestick: "candeliere", basin: "bacinella", tub: "tinozza",
  cup: "tazza", mug: "boccale", tankard: "boccale", pitcher: "brocca", platter: "vassoio", tray: "vassoio", spoon: "cucchiaio", knife: "coltello", fork: "forchetta",
  bread: "pane", cheese: "formaggio", apple: "mela", cabbage: "cavolo", potato: "patata", leek: "porro", carrot: "carota", meat: "carne", ham: "prosciutto",
  pie: "torta", cake: "dolce", ale: "birra", beer: "birra", scroll: "pergamena", note: "biglietto", letter: "lettera", paper: "carta", ink: "inchiostro",
  quill: "penna", inkwell: "calamaio", globe: "globo", clock: "orologio", lute: "liuto", drum: "tamburo", flute: "flauto", painting: "dipinto", tapestry: "arazzo",
  curtain: "tenda", pillow: "cuscino", blanket: "coperta", fur: "pelliccia", hide: "pelle", skin: "pelle", antler: "palco", antlers: "palchi", tusk: "zanna",
  wreath: "ghirlanda", flowers: "fiori", garden: "giardino", crop: "coltivazione", crops: "coltivazioni", wheat: "grano", corn: "mais", haybale: "balla di fieno",
  bale: "balla", trough: "abbeveratoio", fencepost: "palo del recinto", windmill: "mulino a vento", watermill: "mulino ad acqua", sawmill: "segheria",
  hold: "", hd: "", hi: "", lo: "", rporch: "veranda", rlonghs: "casa lunga", rhub: "centro", lbase: "base", base: "base", outer: "esterno", tablet: "tavoletta",
  anim: "animato", lighting: "illuminazione", respite: "riposo", vil: "villaggio", rmporch: "veranda", hos: "",
};
const VIA = { l: 1, s: 1, g: 1, i: 1, c: 1, r: 1, b: 1, a: 1, m: 1, f: 1, w: 1, e: 1, x: 1, d: 1, o: 1, k: 1, t: 1, u: 1, no: 1, in: 1, bg: 1, gl: 1, il: 1, rt: 1, st: 1, sc: 1, ns: 1, rw: 1, ge: 1, da: 1, ce: 1, inv: 1, tg: 1, cw: 1, cl: 1, if: 1, con: 1, up: 1, o2: 1, lb: 1, ch: 1, db: 1, so: 1, to: 1, act: 1, tra: 1, fl: 1, dlc: 1, ms: 1, sec: 1, sh: 1, mq: 1, mg: 1, qa: 1, vq: 1, pge: 1, gq: 1, lr: 1, nd: 1, xb: 1, sv: 1, bfx: 1, uf: 1, par: 1, lt: 1, smda: 1, sta: 1, gei: 1, lint: 1, arw: 1, slgc: 1, ff: 1, ptn: 1, rb: 1, gle: 1, cam: 1, cice: 1, ld: 1, tel: 1, smde: 1, cle: 1, sebf: 1, pp: 1, tgtq: 1, hos: 1, arn: 1, fxdlc: 1, rof: 1, hhlg: 1, fxda: 1, fpg: 1, of: 1, and: 1, with: 1, the: 1, on: 1, off: 1, is: 1, ei: 1, ds: 1, lh: 1, fr: 1, ent: 1, dun: 1, exp: 1, bld: 1, vol: 1, bal: 1, coa: 1, mgr: 1, ir: 1, dim: 1, vint: 1, sov2: 1, rwtg: 1, rhub: 1, rporch: 1, rlonghs: 1, kit: 1, layout: 1, omni: 1, sided: 1, poly: 1, custom: 1, desat: 1, bounce: 1, detwist: 1, trans: 1, gen: 1, basic: 1, generic: 1, vis: 1, scatter: 1, blend: 1, example: 1, layer: 1, disable: 1, still: 1, unique: 1, special: 1, duplicate: 1, demo: 1, object: 1, item: 1, super: 1, material: 1, saturate: 1, epic: 1, adjust: 1, proto: 1, cell: 1, fill: 1, trigger: 1, toggle: 1, effect: 1 };

function parole(ed) {
  let e = String(ed || "");
  e = e.replace(/^(DLC0?[12]|DLC|BYOH(BYOH)?|cc[A-Z]{3}[0-9]*_?|CC)/, "");
  return e.match(/[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|[0-9]+/g) || [];
}
function maiuscola(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

// "WRHouseWallCorner01" -> "Angolo muro casa (Whiterun) 01"
function nomeItaliano(ed, mod, tipo) {
  const p = parole(ed);
  const corpo = [], luoghi = [], numeri = [];
  p.forEach(function (w) {
    const k = w.toLowerCase();
    if (/^[0-9]+$/.test(w)) { numeri.push(w.replace(/^0+(?=\d\d)/, "")); return; }
    if (k in PAROLE && PAROLE[k]) { corpo.push(PAROLE[k]); return; }
    if (k in LUOGHI) { if (LUOGHI[k] && luoghi.indexOf(LUOGHI[k]) < 0) luoghi.push(LUOGHI[k]); return; }
    if (k in PAROLE) return;
    if (VIA[k] || k.length <= 2) return;
    corpo.push(maiuscola(w));   // nome proprio o parola che non conosco: resta com'e'
  });
  const giro = corpo.reverse().filter(function (w, i, a) { return a.indexOf(w) === i; });
  let nome = maiuscola(giro.join(" "));
  if (!nome) nome = luoghi.length ? maiuscola(luoghi.shift()) : String(ed || "");
  if (luoghi.length) nome += " (" + luoghi.join(", ") + ")";
  if (numeri.length) nome += " " + numeri[numeri.length - 1];
  return nome;
}

// Nomi delle cartelle dei modelli (gruppi del catalogo)
const CARTELLE = {
  caves: "Caverne", nordic: "Nordico", whiterun: "Whiterun", rocks: "Rocce", mines: "Miniere", imperial: "Imperiale", solitude: "Solitude", dwemer: "Nanico",
  windhelm: "Windhelm", containers: "Contenitori", riften: "Riften", effects: "Effetti", farmhouse: "Fattoria", plants: "Piante", markarth: "Markarth", ambient: "Ambiente",
  mountains: "Montagne", roads: "Strade", ruins: "Rovine", common: "Comune", stockade: "Palizzata", trees: "Alberi", highhrothgar: "Alto Hrothgar", furniture: "Mobili",
  clutter: "Oggetti vari", landscape: "Paesaggio", architecture: "Architettura", dungeons: "Dungeon", water: "Acqua", traps: "Trappole", critters: "Animaletti",
  falmerhuts: "Capanne Falmer", skaalvillage: "Villaggio Skaal", ravenrock: "Raven Rock", byohhouse: "Casa Hearthfire", castle: "Castello", apocrypha: "Apocrypha",
  glaciers: "Ghiacciai", snowelfruins: "Rovine degli elfi delle nevi", ayleidruins: "Rovine ayleid", winterhold: "Winterhold", dawnstar: "Dawnstar", falkreath: "Falkreath",
  morthal: "Morthal", riverwood: "Riverwood", helgen: "Helgen", orcstronghold: "Fortezza orchesca", orc: "Orchi", farm: "Fattoria", military: "Militare", camp: "Accampamento",
  forts: "Forti", fort: "Forte", towers: "Torri", tower: "Torre", docks: "Moli", boats: "Barche", ships: "Navi", lights: "Luci", candles: "Candele", food: "Cibo",
  books: "Libri", misc: "Vari", dishes: "Stoviglie", tools: "Attrezzi", wealth: "Ricchezze", alchemy: "Alchimia", smithing: "Fabbro", tanning: "Conciatura",
  hearthfires: "Hearthfire", soulcairn: "Tumulo delle anime", blackreach: "Blackreach", sovngarde: "Sovngarde", solstheim: "Solstheim", telvanni: "Telvanni",
  redoran: "Redoran", draugr: "Draugr", vampire: "Vampiri", dragon: "Drago", giant: "Giganti", hagraven: "Corvo-strega", falmer: "Falmer", sky: "Cielo",
  _shared: "Condivisi", shared: "Condivisi", interior: "Interni", exterior: "Esterni", banners: "Stendardi", statues: "Statue", shrines: "Altari", signs: "Insegne",
  fx: "Effetti", fire: "Fuoco", smoke: "Fumo", fog: "Nebbia", mist: "Nebbia", waterfalls: "Cascate", grass: "Erba", flora: "Piante", lod: "Lontananza",
};
function nomeCartella(c) {
  const k = String(c || "").toLowerCase().replace(/[\s_]/g, "");
  if (CARTELLE[k]) return CARTELLE[k];
  if (CARTELLE["_" + k]) return CARTELLE["_" + k];
  return c;
}

module.exports = { nomeItaliano: nomeItaliano, nomeCartella: nomeCartella, parole: parole };
