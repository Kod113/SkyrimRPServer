// Prova del menu (pannello nel browser del gioco) con Chromium: levette, tastiera, clic e schermate. Uso: node prove/prova-menu.js [cartella-schermate]
"use strict";
const path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { browserLib } = require(path.resolve(__dirname, "..", "creation-kit-client-src.js"));
const out = process.argv[2] || require("os").tmpdir();
(async function () {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await p.setContent("<html><body style='margin:0;background:linear-gradient(#7d8f9c,#4b5a3c)'></body></html>");
  await p.evaluate(function (lib) {
    window.inviati = [];
    window.skyrimPlatform = { sendMessage: function (a, b) { window.inviati.push(JSON.parse(b)); } };
    eval("(" + lib + ")")({ tasto: "F8", js: 119, raggio: 1500, scalaMin: 0.1, scalaMax: 10 });
    window.__rbCk.show();
    window.__rbCk.dati({ tipo: "vista", admin: true, totCatalogo: 15210, annullabili: 2, cat: [{ id: "edifici", nome: "Edifici e architettura", n: 3200, gruppi: [["Whiterun", 120], ["Windhelm", 300]] }, { id: "arredo", nome: "Arredamento", n: 900, gruppi: [["Comune", 200]] }], recenti: [[0x1001, "STAT", "WRHouse01", "x", "", "Casa (Whiterun) 01"]] });
    window.__rbCk.dati({ tipo: "locale", sel: { id: 0x5000, base: 0x1001, nome: "Tavolo di legno", dist: 140, pos: [1200.5, -300, 55], rot: [0, 0, 90], scala: 1 } });
    window.__rbCk.dati({ tipo: "selezione", ogg: { id: 0x5000, base: 0x1001, ed: "CommonTable01", it: "Tavolo comune 01", tipo: "FURN", nuovo: false, modificato: true, nascosto: false, nome: "Tavolo di legno" } });
    window.__rbCk.dati({ tipo: "gioco", h: 90 });   // guardi verso est
  }, browserLib.toString());
  await p.screenshot({ path: path.join(out, "ck-modifica.png") });
  const ultimi = (op) => p.evaluate((op) => window.inviati.filter((x) => x.op === op), op);
  const svuota = () => p.evaluate(() => { window.inviati.length = 0; });

  // levetta: trascino verso l'alto = avanti; guardi a est, quindi X cresce
  await svuota();
  const lv = await p.$("#rbLevMuovi"); const bb = await lv.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + 5, { steps: 4 }); await p.waitForTimeout(600);
  let an = await ultimi("anteprima");
  assert.ok(an.length >= 3, "anteprime dal vivo mentre trascini: " + an.length);
  const ua = an[an.length - 1]; assert.ok(ua.pos[0] > 1250, "avanti verso est: " + ua.pos); assert.ok(Math.abs(ua.pos[1] + 300) < 1);
  assert.strictEqual((await ultimi("salva")).length, 0, "non salva mentre tieni la levetta");
  await p.mouse.up(); await p.waitForTimeout(1000);
  let sv = await ultimi("salva"); assert.strictEqual(sv.length, 1, "si salva da solo quando lasci"); assert.ok(sv[0].pos[0] > 1250);
  const valX = await p.$eval("#rbCkP0", (e) => Number(e.value)); assert.ok(valX > 1250, "i valori esatti seguono: " + valX);
  // un aggiornamento dal gioco mentre modifichi non deve rimettere i valori vecchi
  // tastiera: E gira a destra, PagSu sale
  await svuota();
  await p.click("#rbCk .nome"); await p.keyboard.down("e"); await p.keyboard.down("PageUp"); await p.waitForTimeout(500); await p.keyboard.up("e"); await p.keyboard.up("PageUp");
  await p.waitForTimeout(1000);
  sv = await ultimi("salva"); assert.strictEqual(sv.length, 1); assert.ok(sv[0].rot[2] > 100, "girato: " + sv[0].rot); assert.ok(sv[0].pos[2] > 60, "salito: " + sv[0].pos);
  // barra Gira: trascino a sinistra
  await svuota();
  const bg = await (await p.$("#rbLevGira")).boundingBox();
  await p.mouse.move(bg.x + bg.width / 2, bg.y + bg.height / 2); await p.mouse.down(); await p.mouse.move(bg.x + 10, bg.y + bg.height / 2, { steps: 3 }); await p.waitForTimeout(400); await p.mouse.up();
  await p.waitForTimeout(1000);
  sv = await ultimi("salva"); assert.ok(sv.length === 1 && sv[0].rot[2] < 100, "girato a sinistra");
  // scala
  await svuota(); await p.click("button[data-op='scala1']"); await p.$eval("#rbCkScala", (e) => { e.value = 800; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.waitForTimeout(1000); sv = await ultimi("salva"); assert.ok(sv[0].scala > 3 && sv[0].scala < 5, "scala: " + sv[0].scala);
  // valori esatti
  await p.click("#rbCk summary"); await svuota(); await p.fill("#rbCkP2", "500"); await p.press("#rbCkP2", "Tab"); await p.waitForTimeout(1000);
  sv = await ultimi("salva"); assert.strictEqual(sv[0].pos[2], 500);
  await p.screenshot({ path: path.join(out, "ck-modifica-valori.png") });
  // G: appoggia al suolo; pulsante uguale
  await p.click("#rbCk .nome"); await p.keyboard.press("g"); let ag = await ultimi("appoggia"); assert.strictEqual(ag.length, 1);
  await p.evaluate(() => window.__rbCk.dati({ tipo: "locale", forza: true, sel: { id: 0x5000, base: 0x1001, nome: "Tavolo di legno", pos: [1386, -300, 12], rot: [0, 0, 90], scala: 1 } }));
  assert.strictEqual(await p.$eval("#rbCkP2", (e) => Number(e.value)), 12, "la nuova altezza arriva nel menu anche subito dopo una modifica");
  // pulsanti
  await p.click("button[data-op='ripristina']"); let inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.notStrictEqual(inv.op, "ripristina", "chiede conferma");
  await p.click("button[data-op='ripristina']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "ripristina");
  await p.click("button[data-op='volo']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "volo");
  await p.evaluate(() => window.__rbCk.dati({ tipo: "volo", on: true }));
  assert.ok(await p.$eval("button[data-op='volo']", (e) => e.className.indexOf("on") >= 0));
  // Vicini
  await p.click("button[data-tab='vicini']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "vicini");
  await p.evaluate(() => window.__rbCk.dati({ tipo: "vicini", lista: [[0x5000, 0x1001, 140, "Tavolo di legno", "CommonTable01", "FURN", "modificato", "Tavolo comune 01"], [0xff000a00, 0x2001, 320, "", "WRHouseWallCorner01", "STAT", "nuovo", "Angolo muro casa (Whiterun) 01"], [0x6000, 0x3001, 600, "Barile", "Barrel01", "CONT", "", "Barile 01"]] }));
  await p.screenshot({ path: path.join(out, "ck-vicini.png") });
  await p.fill("#rbCkFiltro", "muro"); assert.strictEqual(await p.$$eval("#rbCkVicini .ogg", (e) => e.length), 1, "cerca anche nel nome italiano");
  await p.click("#rbCkVicini .ogg"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "scegli"); assert.strictEqual(inv.id, 0xff000a00);
  // Aggiungi
  await p.click("button[data-tab='aggiungi']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "cerca");
  const ris = { tipo: "risultati", da: 0, tot: 412, lista: [[0x1001, "STAT", "WRHouse01", "x", "", "Casa (Whiterun) 01"], [0x2001, "FURN", "CommonChair01", "x", "Sedia", "Sedia comune 01"], [0x3001, "LIGH", "Candle01", "x", "Candela", "Candela 01"]] };
  await p.evaluate((r) => window.__rbCk.dati(r), ris);
  await p.selectOption("#rbCkCat", "edifici"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.cat, "edifici");
  await p.evaluate((r) => window.__rbCk.dati(r), ris);
  await p.screenshot({ path: path.join(out, "ck-aggiungi.png") });
  await p.click("#rbCkRis .ogg[data-piazza='4097']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "piazza"); assert.strictEqual(inv.base, 0x1001);
  await p.fill("#rbCkQ", "sedia"); await p.press("#rbCkQ", "Enter"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.q, "sedia");
  // oggetto aggiunto: torna su Modifica
  await p.evaluate(() => { window.__rbCk.dati({ tipo: "piazzato", ogg: { id: 0xff000b00, base: 0x1001, ed: "WRHouse01", it: "Casa (Whiterun) 01", tipo: "STAT", nuovo: true }, msg: "Aggiunto: WRHouse01." }); window.__rbCk.dati({ tipo: "locale", sel: { id: 0xff000b00, base: 0x1001, nome: "", dist: 250, pos: [250, 0, 0], rot: [0, 0, 270], scala: 1 } }); });
  assert.ok(await p.$("#rbLevMuovi"), "editor pronto sull'oggetto aggiunto");
  assert.ok((await p.$eval("#rbCk .nome", (e) => e.textContent)).indexOf("Casa (Whiterun)") >= 0);
  // Modifiche
  await p.click("button[data-tab='modifiche']");
  await p.evaluate(() => window.__rbCk.dati({ tipo: "modifiche", tot: 3, tutte: false, lista: [{ id: 0xff000a00, ed: "WRHouse01", it: "Casa (Whiterun) 01", tipo: "STAT", nuovo: true, d: 320, autore: "Alessio (1)" }, { id: 0x5000, ed: "CommonTable01", it: "Tavolo comune 01", tipo: "FURN", nuovo: false, nascosto: true, d: 140, autore: "Alessio (1)" }] }));
  await p.screenshot({ path: path.join(out, "ck-modifiche.png") });
  await p.click("button[data-vai]"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "vai");
  await p.click("button[data-tab='aiuto']"); await p.screenshot({ path: path.join(out, "ck-aiuto.png") });
  // un aggiornamento che arriva mentre tieni premuto il mouse non cancella il pulsante sotto il cursore
  await p.click("button[data-tab='modifica']");
  await p.$eval("button[data-op='duplica']", (e) => e.scrollIntoView()); const bt = await (await p.$("button[data-op='duplica']")).boundingBox();
  await svuota(); await p.mouse.move(bt.x + 10, bt.y + 10); await p.mouse.down();
  await p.evaluate(() => window.__rbCk.dati({ tipo: "msg", msg: "aggiornato" }));
  assert.ok(await p.evaluate(() => window.inviati.some((x) => x.op === "duplica")), "il pulsante scatta alla pressione");
  await p.mouse.up();
  assert.ok(await p.$eval("#rbCkPunt", (e) => e.style.display === "block"), "il puntatore del menu segue il mouse");
  await p.screenshot({ path: path.join(out, "ck-puntatore.png") });
  // Nascondi chiede conferma; un doppio clic non conferma; il pulsante che diventa "Mostra di nuovo" non scatta subito dopo
  const ogg = { id: 0x5000, base: 0x1001, ed: "CommonTable01", it: "Tavolo comune 01", tipo: "FURN", nuovo: false, modificato: true, nome: "Tavolo di legno" };
  await p.waitForTimeout(1100); await svuota();
  await p.dblclick("button[data-op='nascondi']");
  assert.strictEqual((await ultimi("nascondi")).length, 0, "doppio clic su Nascondi: chiede solo conferma");
  assert.ok((await p.$eval("button[data-op='nascondi']", (e) => e.textContent)).indexOf("Sicuro") >= 0);
  await p.waitForTimeout(600); await p.click("button[data-op='nascondi']");
  assert.strictEqual((await ultimi("nascondi")).length, 1, "secondo clic: nascosto");
  await p.evaluate((o) => window.__rbCk.dati({ tipo: "selezione", ogg: Object.assign({}, o, { nascosto: true }) }), ogg);
  await p.click("button[data-op='mostra']");
  assert.strictEqual((await ultimi("mostra")).length, 0, "Mostra subito dopo Nascondi (stesso punto): ignorato");
  await p.waitForTimeout(1100); await p.click("button[data-op='mostra']");
  assert.strictEqual((await ultimi("mostra")).length, 1, "dopo un secondo Mostra funziona, senza conferma");
  await p.evaluate((o) => window.__rbCk.dati({ tipo: "selezione", ogg: Object.assign({}, o, { nascosto: false }) }), ogg);
  await p.click("button[data-op='nascondi']");
  assert.strictEqual((await ultimi("nascondi")).length, 1, "e Nascondi non riparte da solo");
  // appena riaperto il menu (cursore ancora sopra un pulsante), i clic del primo secondo non contano
  await p.waitForTimeout(1100); await svuota();
  await p.evaluate(() => { window.__rbCk.hide(); window.__rbCk.show(); });
  await p.click("button[data-op='duplica']");
  assert.strictEqual((await ultimi("duplica")).length, 0, "clic appena aperto il menu: ignorato");
  await p.waitForTimeout(1100); await p.click("button[data-op='duplica']");
  assert.strictEqual((await ultimi("duplica")).length, 1, "dopo un secondo i pulsanti funzionano");
  // il menu dice alla parte di gioco che e' sullo schermo; il tasto F8 ancora premuto dall'apertura non lo richiude
  await svuota();
  await p.evaluate(() => { window.__rbCk.hide(); window.__rbCk.show(); });
  assert.strictEqual((await ultimi("mostrato")).length, 1, "mostrato");
  await p.keyboard.press("F8");
  assert.strictEqual((await ultimi("chiudi")).length, 0, "F8 appena aperto: ignorato");
  await p.waitForTimeout(600); await p.keyboard.press("F8");
  assert.strictEqual((await ultimi("chiudi")).length, 1, "F8 dopo mezzo secondo chiude");
  await p.evaluate(() => { window.__rbCk.show(); }); await p.waitForTimeout(600);
  // serratura: porta della mappa senza serratura -> si sceglie il proprietario e si mette
  await p.waitForTimeout(1100); await svuota();
  await p.evaluate(() => { window.__rbCk.dati({ tipo: "selezione", ogg: { id: 0x6000, base: 0x4002, ed: "WRHouseDoor01", it: "Porta di casa", tipo: "DOOR", nuovo: false, serr: null, giocatori: [[1, "Alessio"], [77, "Mario"]] } }); });
  assert.ok(await p.$("#rbCkSerr"), "pannello Serratura per le porte");
  await p.click("button[data-op='serrSalva']");
  assert.strictEqual((await ultimi("serratura")).length, 0, "senza proprietario non parte");
  await p.selectOption("#rbSerProp", "77"); await p.fill("#rbSerNome", "Casa di Mario"); await p.selectOption("#rbSerLiv", "75");
  await p.click("#rbSerScass"); await p.click("#rbSerScass");   // tolta e rimessa
  await p.waitForTimeout(1100); await p.click("button[data-op='serrSalva']");
  let sr = await ultimi("serratura"); assert.strictEqual(sr.length, 1);
  assert.deepStrictEqual([sr[0].id, sr[0].prop, sr[0].etichetta, sr[0].chiusa, sr[0].scass, sr[0].livello], [0x6000, 77, "Casa di Mario", true, true, 75]);
  // con la serratura: stato, copia della chiave, togli (con conferma)
  await p.evaluate(() => { window.__rbCk.dati({ tipo: "selezione", ogg: { id: 0x6000, base: 0x4002, ed: "WRHouseDoor01", it: "Porta di casa", tipo: "DOOR", nuovo: false, serr: { prop: { pid: 77, nome: "Mario" }, etichetta: "Casa di Mario", chiave: "Chiave: Casa di Mario [K7Q2]", chiusa: true, scass: true, livello: 75, livNome: "Esperto" }, giocatori: [[1, "Alessio"], [77, "Mario"]] } }); });
  await p.screenshot({ path: path.join(out, "ck-serratura.png") });
  assert.ok(/Chiave: Casa di Mario \[K7Q2\]/.test(await p.$eval("#rbCkSerr", (e) => e.textContent)));
  await p.waitForTimeout(1100); await svuota();
  await p.selectOption("#rbSerCopia", "1"); await p.click("button[data-op='serrChiave']");
  let cp = await ultimi("serratura_chiave"); assert.strictEqual(cp.length, 1); assert.strictEqual(cp[0].a, 1);
  await p.waitForTimeout(1100); await p.click("button[data-op='serrTogli']");
  assert.strictEqual((await ultimi("serratura_togli")).length, 0, "chiede conferma");
  await p.waitForTimeout(300); await p.click("button[data-op='serrTogli']");
  assert.strictEqual((await ultimi("serratura_togli")).length, 1);
  // statici: niente pannello
  await p.evaluate(() => { window.__rbCk.dati({ tipo: "selezione", ogg: { id: 0x6001, base: 0x1001, ed: "WRHouse01", tipo: "STAT", nuovo: false } }); });
  assert.ok(!(await p.$("#rbCkSerr")), "niente serratura sugli statici");
  await p.waitForTimeout(600);
  // F8 riaperto su un altro oggetto: Nascondi subito dopo non parte, poi parte con l'id dell'oggetto mostrato
  await p.evaluate(() => { window.__rbCk.dati({ tipo: "locale", sel: { id: 0x6000, base: 0x1001, nome: "Barile", dist: 100, pos: [0, 0, 0], rot: [0, 0, 0], scala: 1 } }); window.__rbCk.dati({ tipo: "selezione", ogg: { id: 0x6000, base: 0x1001, ed: "Barrel01", nuovo: false } }); });
  await svuota(); await p.click("button[data-op='nascondi']");
  assert.ok(!(await ultimi("nascondi")).length, "appena cambiato oggetto: niente");
  await p.waitForTimeout(900); await p.click("button[data-op='nascondi']"); await p.waitForTimeout(300); await p.click("button[data-op='nascondi']");
  const nsc = await ultimi("nascondi"); assert.strictEqual(nsc.length, 1); assert.strictEqual(nsc[0].id, 0x6000);
  // Esc chiude
  await p.keyboard.press("Escape"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "chiudi");
  await b.close();
  console.log("Menu: tutte le prove passate. Schermate in " + out);
})().catch(function (e) { console.error(e); process.exit(1); });
