// Prova del menu (finestra nel browser del gioco) con Chromium: clic e schermate. Uso: node prove/prova-menu.js [cartella-schermate]
"use strict";
const path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { browserLib } = require(path.resolve(__dirname, "..", "creation-kit-client-src.js"));
const out = process.argv[2] || require("os").tmpdir();
(async function () {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await p.setContent("<html><body style='margin:0;background:#556b4a url() center/cover'></body></html>");
  await p.evaluate(function (lib) {
    window.inviati = [];
    window.skyrimPlatform = { sendMessage: function (a, b) { window.inviati.push(JSON.parse(b)); } };
    eval("(" + lib + ")")({ tasto: "F8", js: 119, raggio: 1500, scalaMin: 0.1, scalaMax: 10 });
    window.__rbCk.show();
    window.__rbCk.dati({ tipo: "vista", admin: true, totCatalogo: 18432, annullabili: 2, cat: [{ id: "edifici", nome: "Edifici e architettura", n: 3200, gruppi: [["Whiterun", 120], ["Windhelm", 300]] }, { id: "arredo", nome: "Arredamento", n: 900, gruppi: [["Common", 200]] }], recenti: [[0x1001, "STAT", "WRHouse01", "x", "Casa di Whiterun"]] });
    window.__rbCk.dati({ tipo: "locale", sel: { id: 0x5000, base: 0x1001, nome: "Tavolo di legno", dist: 140, pos: [1200.5, -300, 55], rot: [0, 0, 90], scala: 1 } });
    window.__rbCk.dati({ tipo: "selezione", ogg: { id: 0x5000, base: 0x1001, ed: "CommonTable01", tipo: "FURN", nuovo: false, modificato: true, nascosto: false, nome: "Tavolo di legno" } });
    window.__rbCk.dati({ tipo: "vicini", lista: [[0x5000, 0x1001, 140, "Tavolo di legno", "CommonTable01", "FURN", "modificato"], [0xff000a00, 0x2001, 320, "", "WRHouse01", "STAT", "nuovo"], [0x6000, 0x3001, 600, "Barile", "Barrel01", "CONT", ""]] });
  }, browserLib.toString());
  await p.screenshot({ path: path.join(out, "ck-modifica.png") });
  // + sulla rotazione Z con passo 15: invia applica con 105
  await p.click("button[data-piu='rbCkRz']");
  let inv = await p.evaluate(() => window.inviati.slice(-1)[0]);
  assert.strictEqual(inv.op, "applica"); assert.deepStrictEqual(inv.rot, [0, 0, 105]);
  await p.click("button[data-op='sposta']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "sposta");
  await p.click("button[data-op='ripristina']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.notStrictEqual(inv.op, "ripristina", "chiede conferma");
  await p.click("button[data-op='ripristina']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "ripristina");
  await p.fill("#rbCkFiltro", "bar"); const righe = await p.$$eval("#rbCkVicini .ogg", (e) => e.length); assert.strictEqual(righe, 1);
  await p.click("#rbCkVicini .ogg"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "scegli"); assert.strictEqual(inv.id, 0x6000);
  // scheda Aggiungi
  await p.click("button[data-tab='aggiungi']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "cerca");
  await p.evaluate(() => window.__rbCk.dati({ tipo: "risultati", da: 0, tot: 412, lista: [[0x1001, "STAT", "WRHouse01", "Architecture\\Whiterun\\WRHouse01", ""], [0x2001, "FURN", "CommonChair01", "Furniture\\Common\\Chair01", "Sedia"], [0x3001, "LIGH", "Candle01", "Clutter\\Candles\\Candle01", "Candela"]] }));
  await p.selectOption("#rbCkCat", "edifici"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.cat, "edifici");
  await p.evaluate(() => window.__rbCk.dati({ tipo: "risultati", da: 0, tot: 412, lista: [[0x1001, "STAT", "WRHouse01", "Architecture\\Whiterun\\WRHouse01", ""], [0x2001, "FURN", "CommonChair01", "Furniture\\Common\\Chair01", "Sedia"], [0x3001, "LIGH", "Candle01", "Clutter\\Candles\\Candle01", "Candela"]] }));
  await p.screenshot({ path: path.join(out, "ck-aggiungi.png") });
  await p.click("#rbCkRis .ogg[data-piazza='4097']"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "piazza"); assert.strictEqual(inv.base, 0x1001);
  await p.fill("#rbCkQ", "chair"); await p.press("#rbCkQ", "Enter"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.q, "chair");
  // Modifiche fatte
  await p.click("button[data-tab='modifiche']");
  await p.evaluate(() => window.__rbCk.dati({ tipo: "modifiche", tot: 3, tutte: false, lista: [{ id: 0xff000a00, ed: "WRHouse01", tipo: "STAT", nuovo: true, d: 320, autore: "Alessio (1)" }, { id: 0x5000, ed: "CommonTable01", tipo: "FURN", nuovo: false, nascosto: true, d: 140, autore: "Alessio (1)" }] }));
  await p.screenshot({ path: path.join(out, "ck-modifiche.png") });
  await p.click("button[data-vai]"); inv = await p.evaluate(() => window.inviati.slice(-1)[0]); assert.strictEqual(inv.op, "vai");
  await p.click("button[data-tab='aiuto']"); await p.screenshot({ path: path.join(out, "ck-aiuto.png") });
  // HUD dello spostamento
  await p.evaluate(() => { window.__rbCk.hide(); window.__rbCk.hud({ nome: "Casa di Whiterun", passo: "normale", pos: [1250, 0, 0], rot: [0, 0, 270], scala: 1 }); });
  await p.screenshot({ path: path.join(out, "ck-hud.png") });
  await b.close();
  console.log("Menu: tutte le prove passate. Schermate in " + out);
})().catch(function (e) { console.error(e); process.exit(1); });
