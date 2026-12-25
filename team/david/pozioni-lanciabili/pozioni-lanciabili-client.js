// [RB-POZIONI] pozioni lanciabili, parte di gioco (autore: david, team/david/pozioni-lanciabili)
// Il launcher inserisce questo file nella sua copia di skymp5-client.js, come il mod-menu admin.
//   H = sceglie la pozione da lanciare (ogni volta passa alla successiva)
//   G = la lancia nella direzione in cui si guarda
// La bottiglia segue un arco calcolato qui. Se passa addosso a qualcuno che chi lancia puo' vedere (niente muri in mezzo),
// il gioco lo dice al server, che applica gli effetti. Gli altri giocatori vedono solo volare la bottiglia.
(function () {
    var TASTO_LANCIA = 34, TASTO_SCEGLI = 35;        // codici DirectX di G e H
    var PAUSA_MS = 1500, VELOCITA = 1300, GRAVITA = 900, ALZO = 8, DURATA_MAX = 2.5, CADUTA_MAX = 250;
    var sp = skyrimPlatform__WEBPACK_IMPORTED_MODULE_0__;
    var emitter = function () { return _services_spApiInteractor__WEBPACK_IMPORTED_MODULE_13__.SpApiInteractor.getControllerInstance().emitter; };
    var manda = function (o) { emitter().emit("sendMessage", { message: { t: 1, contentJsonDump: JSON.stringify(o) }, reliability: "reliable" }); };
    var nota = function (t) { sp.Debug.notification(t); };
    var tok = Math.random(); sp.storage.rbPozTok = tok;   // se il client si ricarica, la copia vecchia di questo codice si spegne
    var reg = false, giu = {}, scelta = 0, ultimo = 0, conta = 0, voli = [], effetti = [];

    function premuto(k) {   // vero solo nell'istante in cui il tasto va giu'
        var ora = sp.Input.isKeyPressed(k), prima = giu[k]; giu[k] = ora;
        return ora && !prima;
    }
    function occupato() {
        if (sp.browser.isFocused()) return true;   // chat, mod-menu, Creation Kit
        return ["Console", "Loading Menu", "RaceSex Menu", "MessageBoxMenu", "Journal Menu", "InventoryMenu", "ContainerMenu", "MapMenu", "Crafting Menu", "Book Menu", "MagicMenu", "FavoritesMenu", "TweenMenu", "Lockpicking Menu"].some(function (m) { return sp.Ui.isMenuOpen(m); });
    }
    function pozioni(pl) {
        var out = [];
        for (var i = 0, n = pl.getNumItems(); i < n; i++) {
            var f = pl.getNthForm(i);
            if (!f || f.getType() !== 46) continue;
            var p = sp.Potion.from(f);
            if (p && !p.isFood() && pl.getItemCount(f) > 0) out.push(f.getFormID());
        }
        return out.sort(function (a, b) { return a - b; });
    }
    function scegli(pl) {
        var l = pozioni(pl);
        if (!l.length) { scelta = 0; nota("Non hai pozioni da lanciare."); return; }
        scelta = l[(l.indexOf(scelta) + 1) % l.length];
        var f = sp.Game.getFormEx(scelta);
        nota("Da lanciare: " + f.getName() + " (" + pl.getItemCount(f) + ")");
    }

    function punto(v, t) { return [v.da[0] + v.vel[0] * t, v.da[1] + v.vel[1] * t, v.da[2] + v.vel[2] * t - GRAVITA * t * t / 2]; }
    function parti(base, da, ang, n) {   // ang = [su/giu', direzione] in gradi, come getAngleX e getAngleZ; n > 0 solo per i lanci di questo giocatore
        var R = Math.PI / 180, su = (ALZO - ang[0]) * R, dir = ang[1] * R;
        var v = { da: da, vel: [Math.sin(dir) * Math.cos(su) * VELOCITA, Math.cos(dir) * Math.cos(su) * VELOCITA, Math.sin(su) * VELOCITA], n: n, t0: Date.now(), t: 0, ref: 0, pronta: false, passo: 0 };
        voli.push(v);
        try {   // la bottiglia che vola: esiste solo in questo gioco, non si raccoglie
            var r = sp.Game.getPlayer().placeAtMe(sp.Game.getFormEx(base), 1, false, true);
            v.ref = r.getFormID();
            r.setPosition(da[0], da[1], da[2]); r.blockActivation(true); r.enable(false);
        } catch (e) { }
    }
    function lancia(pl) {
        if (Date.now() - ultimo < PAUSA_MS) return;
        var f = scelta ? sp.Game.getFormEx(scelta) : null;
        if (!f || pl.getItemCount(f) < 1) { scegli(pl); return; }   // niente di scelto (o finita): propone la prima, si lancia al tocco dopo
        ultimo = Date.now();
        var ang = [pl.getAngleX(), pl.getAngleZ()], d = ang[1] * Math.PI / 180;
        var da = [pl.getPositionX() + Math.sin(d) * 40, pl.getPositionY() + Math.cos(d) * 40, pl.getPositionZ() + 110];
        conta++;
        manda({ customPacketType: "rbPoz", op: "lancia", n: conta, base: scelta, da: da, ang: ang });
        parti(scelta, da, ang, conta);
    }

    function bersaglioIn(p) {   // chi c'e' nel punto p: distanza dal corpo, non dai piedi
        var a = sp.Game.findClosestActor(p[0], p[1], p[2], 260);
        if (!a || a.getFormID() === 0x14 || a.isDead()) return null;
        var s = a.getScale() || 1, largo = Math.max(45, Math.min(150, a.getWidth() * s / 2)), alto = Math.max(80, a.getHeight() * s);
        var dz = p[2] - a.getPositionZ();
        return Math.hypot(p[0] - a.getPositionX(), p[1] - a.getPositionY()) <= largo && dz >= -20 && dz <= alto + 15 ? a : null;
    }
    function muovi(v) {   // la bottiglia scivola verso il punto dove sara' fra un decimo di secondo
        if (!v.ref || Date.now() < v.passo) return;
        var r = sp.ObjectReference.from(sp.Game.getFormEx(v.ref));
        if (!r || !r.is3DLoaded()) return;
        if (!v.pronta) { v.pronta = true; r.setMotionType(4, false); }   // 4 = la muove il codice, non la fisica
        var q = punto(v, v.t + 0.1), l = Math.hypot(q[0] - r.getPositionX(), q[1] - r.getPositionY(), q[2] - r.getPositionZ());
        r.translateTo(q[0], q[1], q[2], 0, 0, 0, Math.max(1, l * 10), 0);
        v.passo = Date.now() + 100;
    }
    function fine(v) {
        if (!v.ref) return;
        var r = sp.ObjectReference.from(sp.Game.getFormEx(v.ref));
        if (r) { r.stopTranslation(); r.disable(false); r.delete(); }
    }
    function avanza(v, pl) {   // falso = volo finito
        var t1 = Math.min(DURATA_MAX, (Date.now() - v.t0) / 1000);
        for (; v.n && v.t < t1; v.t = Math.min(t1, v.t + 0.02)) {   // a passi piccoli, cosi' con pochi FPS non salta il bersaglio
            var a = bersaglioIn(punto(v, v.t));
            if (!a) continue;
            if (pl.hasLOS(a)) {
                var id = (0, _worldViewMisc__WEBPACK_IMPORTED_MODULE_12__.localIdToRemoteId)(a.getFormID());
                if (id) manda({ customPacketType: "rbPoz", op: "colpito", n: v.n, id: id });
            }
            return false;
        }
        v.t = t1;
        if (t1 >= DURATA_MAX || punto(v, t1)[2] < v.da[2] - 110 - CADUTA_MAX) return false;
        muovi(v);
        return true;
    }

    // rallentamento e paralisi: il server dice quanto e per quanto, qui si mette e poi si toglie
    function valore(pl, av, quanto) {
        pl.modActorValue(av, quanto);
        if (av === "SpeedMult") { pl.modActorValue("CarryWeight", 0.1); pl.modActorValue("CarryWeight", -0.1); }   // il gioco aggiorna la velocita' solo cosi'
    }
    function effetto(c) {
        var pl = sp.Game.getPlayer(), av = c.av === "Paralysis" ? "Paralysis" : "SpeedMult";
        effetti = effetti.filter(function (e) { if (e.av !== av) return true; valore(pl, av, -e.cambio); return false; });
        valore(pl, av, Number(c.cambio));
        effetti.push({ av: av, cambio: Number(c.cambio), fine: Date.now() + Number(c.ms) });
    }

    sp.on("update", function () {
        if (sp.storage.rbPozTok !== tok) return;
        try {
            if (!reg) {
                emitter().on("customPacketMessage", function (e) {
                    try {
                        var c = JSON.parse(e.message.contentJsonDump);
                        if (c.customPacketType !== "rbPozVolo" && c.customPacketType !== "rbPozEffetto") return;
                        sp.once("update", function () { try { if (sp.storage.rbPozTok !== tok) return; if (c.customPacketType === "rbPozVolo") parti(c.base, c.da, c.ang, 0); else effetto(c); } catch (x) { } });
                    } catch (x) { }
                });
                reg = true;
            }
            var pl = sp.Game.getPlayer();
            if (!pl) return;
            var g = premuto(TASTO_LANCIA), h = premuto(TASTO_SCEGLI);
            if ((g || h) && !occupato() && !pl.isDead()) { if (g) lancia(pl); else scegli(pl); }
            voli = voli.filter(function (v) {
                var avanti = false; try { avanti = avanza(v, pl); } catch (e) { }
                if (!avanti) { try { fine(v); } catch (e) { } }
                return avanti;
            });
            effetti = effetti.filter(function (e) { if (Date.now() < e.fine) return true; valore(pl, e.av, -e.cambio); return false; });
        } catch (e) { }
    });
})();
