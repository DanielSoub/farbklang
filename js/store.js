// Autosave: picture + piece are kept in the browser (IndexedDB), a moment after every change.
// On the next visit the start screen offers "Weitermachen".

var Z = window.Z || (window.Z = {});

(function () {
  var db = null, timer = null, ok = !!window.indexedDB;

  function open(cb) {
    if (db || !ok) return cb(db);
    try {
      var req = indexedDB.open("farbklang", 1);
      req.onupgradeneeded = function () { req.result.createObjectStore("s"); };
      req.onsuccess = function () { db = req.result; cb(db); };
      req.onerror = function () { ok = false; cb(null); };
    } catch (e) { ok = false; cb(null); }
  }

  Z.Store = {
    strokes: 0, // how much was drawn since the canvas was new (0 = nothing worth keeping)

    put: function (key, val) {
      open(function (d) {
        if (!d) return;
        try { d.transaction("s", "readwrite").objectStore("s").put(val, key); } catch (e) {}
      });
    },
    get: function (key, cb) {
      open(function (d) {
        if (!d) return cb(null);
        try {
          var r = d.transaction("s").objectStore("s").get(key);
          r.onsuccess = function () { cb(r.result || null); };
          r.onerror = function () { cb(null); };
        } catch (e) { cb(null); }
      });
    },

    // something changed: save a moment later (not while drawing every pixel)
    touch: function () {
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { self.saveNow(); }, 1500);
    },

    saveNow: function () {
      if (!ok || !Z.Layers.color) return;
      var L = Z.Layers, U = Z.UI;
      Z.Fill.flush();
      var state = {
        v: 1, t: Date.now(), W: L.W, H: L.H, strokes: this.strokes,
        field: Z.Field.dump(), comp: Z.Compose.exportState(), log: Z.FreeLog ? Z.FreeLog.save() : [],
        ui: { instrument: U.instrument, inkColor: U.inkColor, color: U.color, lineSize: U.lineSize, colorSize: U.colorSize,
          pattern: U.pattern, drum: U.drum, mode: U.mode === "perform" ? "compose" : U.mode, sym: Z.Sym.mode }
      };
      var self = this, pending = 2;
      function done(key, blob) { state[key] = blob; if (--pending === 0) self.put("last", state); }
      try {
        L.color.toBlob(function (b) { done("color", b); });
        L.ink.toBlob(function (b) { done("ink", b); });
      } catch (e) {}
    },

    // the last session, if there is something in it
    last: function (cb) { this.get("last", function (s) { cb(s && s.strokes > 0 ? s : null); }); },

    restore: function (s, done) {
      var L = Z.Layers, sx = L.W / (s.W || L.W), sy = L.H / (s.H || L.H), left = 2;
      function img(blob, ctx, canvas) {
        if (!blob) { if (--left === 0) finish(); return; }
        var im = new Image(), url = URL.createObjectURL(blob);
        im.onload = function () {
          ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
          ctx.restore();
          URL.revokeObjectURL(url);
          if (--left === 0) finish();
        };
        im.onerror = function () { if (--left === 0) finish(); };
        im.src = url;
      }
      var self = this;
      function finish() {
        Z.Field.load(s.field || [], sx, sy);
        var u = s.ui || {};
        ["instrument", "inkColor", "color", "lineSize", "colorSize", "pattern", "drum"].forEach(function (k) { if (u[k] !== undefined) Z.UI[k] = u[k]; });
        Z.Sym.mode = u.sym || 0;
        if (Z.FreeLog) Z.FreeLog.restore(s.log || []);
        Z.Compose.importState(s.comp, sx, sy);
        self.strokes = s.strokes || 1;
        if (done) done(u.mode || "free");
      }
      img(s.color, L.colorCtx, L.color);
      img(s.ink, L.inkCtx, L.ink);
    }
  };

  // keep the latest state when the page is closed or put in the background
  document.addEventListener("visibilitychange", function () { if (document.hidden && Z.Store.strokes) Z.Store.saveNow(); });
})();
