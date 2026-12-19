// Interface: tool dock, colour + ink swatches, pattern choices, instrument panel,
// free / compose mode switch, composition timeline, harmony label, toasts.

var Z = window.Z || (window.Z = {});

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var toastTimer = null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  var UI = {
    tool: "color",
    color: 1,        // paint colour (also used for filling)
    inkColor: -1,    // -1 = black ink, else palette index
    colorSize: 1,
    lineSize: 1,
    pattern: "bluete",
    drum: "frame",
    instrument: "glas",
    mode: "free",

    init: function () {
      var self = this;
      var tools = document.querySelectorAll("#tools button");
      for (var i = 0; i < tools.length; i++) {
        tools[i].addEventListener("click", function () { self.setTool(this.getAttribute("data-tool")); });
      }
      $("bSym").addEventListener("click", function () { self.cycleSym(); });
      $("bUndo").addEventListener("click", function () { self.undo(); });
      $("bNew").addEventListener("click", function () { self.newCanvas(); });
      $("bSave").addEventListener("click", function () { self.save(); });
      $("bSound").addEventListener("click", function () {
        Z.Audio.setMuted(!Z.Audio.isMuted());
        this.classList.toggle("off", Z.Audio.isMuted());
        self.toast(Z.Audio.isMuted() ? "Klang aus" : "Klang an");
      });
      $("bInst").addEventListener("click", function (e) {
        e.stopPropagation();
        $("instPanel").classList.toggle("open");
      });
      $("bMin").addEventListener("click", function () {
        var min = document.body.classList.toggle("minimized");
        this.title = min ? "Menü ausklappen" : "Menü einklappen";
        self.closePanels();
      });
      $("bHelp").addEventListener("click", function () { $("intro").classList.remove("hidden"); });
      $("start").addEventListener("click", function () {
        Z.Audio.init();
        $("intro").classList.add("hidden");
        if (!self.started) { self.started = true; self.showStart(); }
      });
      var tpls = document.querySelectorAll("#startPanel .tpl");
      for (var tp = 0; tp < tpls.length; tp++) {
        tpls[tp].addEventListener("click", function () {
          var id = this.getAttribute("data-tpl");
          $("startPanel").classList.add("hidden");
          if (!id) return;
          Z.Audio.init();
          Z.Layers.snapshot();
          Z.Templates.apply(id);
          var name = this.textContent;
          self.toast("Vorlage „" + name + "“ · die Beispiel-Melodie läuft. Male Farben darüber oder fülle Flächen aus.", 4200);
        });
      }

      // free / compose
      var modes = document.querySelectorAll("#modeSwitch button");
      for (var m = 0; m < modes.length; m++) {
        modes[m].addEventListener("click", function () { self.setMode(this.getAttribute("data-mode")); });
      }
      $("cPlay").addEventListener("click", function () { self.togglePlay(); });
      $("cTempo").addEventListener("click", function () {
        var C = Z.Compose;
        C.tempo = (C.tempo + 1) % C.TEMPOS.length;
        self.renderCompose();
      });
      $("cStyle").addEventListener("click", function () {
        var C = Z.Compose, next = C.style === "praezise" ? "interpretativ" : "praezise";
        C.setStyle(next);
        self.toast(next === "praezise"
          ? "Präzise: jede Linie + Farbe darunter wird eine Gruppe – das Stück wächst in der Reihenfolge, in der du malst"
          : "Interpretativ: jede Farbe ist ein Takt, Linien kommen in den Takt ihrer Farbe", 4200);
      });
      Z.Compose.onChange = function () { self.renderCompose(); };

      this.buildInstruments();

      window.addEventListener("keydown", function (e) {
        if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); self.undo(); return; }
        if (e.code === "Digit1") self.setTool("color");
        if (e.code === "Digit2") self.setTool("fill");
        if (e.code === "Digit3") self.setTool("line");
        if (e.code === "Digit4") self.setTool("straight");
        if (e.code === "Digit5") self.setTool("pattern");
        if (e.code === "Digit6") self.setTool("drum");
        if (e.code === "Digit7") self.setTool("circle");
        if (e.code === "KeyM") self.cycleSym();
        if (e.code === "Space" && self.mode !== "free") { e.preventDefault(); self.togglePlay(); }
      });

      this.setTool("color");
      this.renderCompose();
    },

    showStart: function () { $("startPanel").classList.remove("hidden"); },

    closePanels: function () { $("instPanel").classList.remove("open"); },

    setTool: function (t) {
      this.tool = t;
      var tools = document.querySelectorAll("#tools button");
      for (var i = 0; i < tools.length; i++) tools[i].classList.toggle("active", tools[i].getAttribute("data-tool") === t);
      this.buildSub();
    },

    buildSub: function () {
      var self = this, sub = $("sub");
      sub.innerHTML = "";
      var t = this.tool;

      if (t === "color" || t === "fill") {
        this.paintSwatches(sub);
        if (t === "color") this.sizeDots(sub, "colorSize", [10, 15, 21]);
        this.opacitySlider(sub);
        sub.appendChild(el("div", "break"));
        if (t === "fill") sub.appendChild(el("span", "hint", "Tippe in eine Fläche, die von Linien umschlossen ist"));
        if (t === "color") {
          var wet = el("button", "chip" + (Z.ColorBrush.wet ? " active" : ""), "Nass mischen");
          wet.title = "Die Farbe nimmt die Farben darunter mit, wie auf einer echten Leinwand";
          wet.addEventListener("click", function () {
            Z.ColorBrush.wet = !Z.ColorBrush.wet;
            self.toast(Z.ColorBrush.wet ? "Nass: Farben vermischen sich beim Malen" : "Trocken: Farben legen sich übereinander");
            self.buildSub();
          });
          sub.appendChild(wet);
        }
        var run = el("button", "chip", "Verlaufen lassen");
        run.title = "Alle Farben fließen ein wenig ineinander";
        run.addEventListener("click", function () {
          Z.Audio.init();
          Z.Layers.snapshot();
          Z.ColorBrush.runAll();
          Z.Audio.swell(0.7);
          self.toast("Die Farben fließen ineinander …");
        });
        sub.appendChild(run);
      } else if (t === "drum") {
        // choose the kind of dot = the drum
        Z.Drums.KINDS.forEach(function (k) {
          var b = el("button", "dotKind" + (k.id === self.drum ? " active" : ""));
          b.title = k.label;
          b.innerHTML = '<svg viewBox="0 0 24 24">' + k.icon + "</svg><small>" + k.label + "</small>";
          b.addEventListener("click", function () {
            self.drum = k.id;
            Z.Audio.init();
            Z.Drums.play(k.id, { vel: k.vel, pan: 0, n: 2, h: Z.Audio.harmony });
            self.buildSub();
          });
          sub.appendChild(b);
        });
        sub.appendChild(el("div", "break"));
        this.inkSwatches(sub);
        this.sizeDots(sub, "lineSize", [4, 7, 11]);
      } else {
        if (t === "pattern") {
          var row = el("div", "patRow"), act = null;
          Z.Patterns.kinds.forEach(function (k) {
            var b = el("button", "chip" + (k.id === self.pattern ? " active" : ""), k.label);
            b.addEventListener("click", function () { var sl = row.scrollLeft; self.pattern = k.id; self.buildSub(); var r2 = document.querySelector(".patRow"); if (r2) r2.scrollLeft = sl; });
            row.appendChild(b);
            if (k.id === self.pattern) act = b;
          });
          sub.appendChild(row);
          sub.appendChild(el("div", "break"));
        }
        this.inkSwatches(sub);
        this.sizeDots(sub, "lineSize", [4, 7, 11]);
        if (t === "line" || t === "straight" || t === "circle") {
          sub.appendChild(el("span", "sep"));
          var mag = el("button", "chip" + (Z.Snap.on ? " active" : ""), "Magnet");
          mag.title = "Linien rasten an Linien-Enden und nahen Linien ein, damit keine Lücken entstehen";
          mag.addEventListener("click", function () {
            Z.Snap.on = !Z.Snap.on;
            self.toast(Z.Snap.on ? "Magnet an: Linien treffen sich ohne Lücke" : "Magnet aus: freies Zeichnen");
            self.buildSub();
          });
          sub.appendChild(mag);
        }
      }
      this.symChip(sub);
    },

    // mirror / mandala, right where you draw (also easy to find on phones)
    symChip: function (sub) {
      var self = this, on = Z.Sym.mode > 0;
      var b = el("button", "chip symChip" + (on ? " active" : ""));
      b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><circle cx="12" cy="12" r="2.2"/></svg>' +
        (on ? Z.SYM_MODES[Z.Sym.mode].label : "Mandala");
      b.title = "Spiegel / Mandala umschalten";
      b.addEventListener("click", function () { self.cycleSym(); });
      sub.appendChild(b);
    },

    // "Deckkraft": how strongly the paint covers (a bit of transparency always stays)
    opacitySlider: function (sub) {
      var wrap = el("label", "opac");
      wrap.title = "Deckkraft der Farbe";
      var txt = el("span", null, "");
      var r = document.createElement("input");
      r.type = "range"; r.min = 0; r.max = 100; r.value = Math.round(Z.ColorBrush.level * 100);
      function show() { txt.textContent = "Deckkraft"; }
      r.addEventListener("input", function () { Z.ColorBrush.setLevel(r.value / 100); });
      show();
      wrap.appendChild(txt); wrap.appendChild(r);
      sub.appendChild(el("span", "sep"));
      sub.appendChild(wrap);
    },

    swatch: function (bg, active, title, onClick) {
      var b = el("button", "swatch" + (active ? " active" : ""));
      b.style.background = bg;
      b.title = title;
      b.addEventListener("click", onClick);
      return b;
    },

    paintSwatches: function (sub) {
      var self = this;
      Z.PALETTE.forEach(function (p, i) {
        sub.appendChild(self.swatch("radial-gradient(circle at 35% 30%, rgba(255,255,255,0.55), " + p.hex + " 60%)",
          i === self.color, p.name + " · " + p.mode, function () {
            self.color = i;
            self.toast(p.name + " · " + p.mode, 1800);
            Z.Audio.init();
            if (self.mode === "free") Z.Audio.setHarmony(i);
            // tiny preview of the harmony
            Z.Audio.colorChime(i); // a soft chord that fades away in a few seconds
            self.buildSub();
          }));
      });
    },

    inkSwatches: function (sub) {
      var self = this;
      sub.appendChild(this.swatch("radial-gradient(circle at 35% 30%, #5a5560, " + Z.INK + " 60%)", this.inkColor < 0,
        "Tusche (schwarz) · Harmonie kommt von der Farbe darunter", function () { self.inkColor = -1; self.toast("Schwarze Tusche · Tonart der Farbe darunter", 1800); self.buildSub(); }));
      Z.PALETTE.forEach(function (p, i) {
        var b = self.swatch("radial-gradient(circle at 35% 30%, rgba(255,255,255,0.4), " + Z.Ink.colorFor(i) + " 60%)",
          i === self.inkColor, p.name + " · " + p.mode, function () {
            self.inkColor = i;
            self.toast(p.name + " · " + p.mode, 1800);
            Z.Audio.init();
            Z.Audio.colorChime(i);
            self.buildSub();
          });
        b.classList.add("ink");
        sub.appendChild(b);
      });
    },

    sizeDots: function (sub, key, sizes) {
      var self = this;
      sub.appendChild(el("span", "sep"));
      sizes.forEach(function (s, i) {
        var b = el("button", "size" + (self[key] === i ? " active" : ""));
        b.title = ["fein", "mittel", "groß"][i];
        var dot = el("span");
        dot.style.width = dot.style.height = s + "px";
        b.appendChild(dot);
        b.addEventListener("click", function () { self[key] = i; self.buildSub(); });
        sub.appendChild(b);
      });
    },

    buildInstruments: function () {
      var self = this, panel = $("instPanel");
      panel.innerHTML = "";
      Z.INSTRUMENTS.forEach(function (ins) { if (ins.id === self.instrument) $("instName").textContent = ins.label; });
      panel.appendChild(el("div", "panelTitle", "Instrument für Linien & Muster"));
      Z.INSTRUMENTS.forEach(function (ins) {
        var b = el("button", "inst" + (ins.id === self.instrument ? " active" : ""));
        b.appendChild(el("b", null, ins.label));
        b.appendChild(el("span", null, ins.desc));
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          self.instrument = ins.id;
          Z.Audio.init();
          var h = Z.Audio.harmony;
          for (var k = 0; k < 4; k++) Z.Audio.play(ins.id, Z.Music.chordTone(h, k, ins.id === "gong" ? 0 : 1), { when: k * 0.18, vel: 0.5, dur: 0.5 });
          self.buildInstruments();
          $("instPanel").classList.remove("open");
          self.toast("Instrument: " + ins.label + " – alles, was du jetzt malst, klingt so");
        });
        panel.appendChild(b);
      });
    },

    // ---------- free / compose ----------
    setMode: function (m) {
      Z.Audio.init();
      var from = this.mode;
      this.mode = m;
      var modes = document.querySelectorAll("#modeSwitch button");
      for (var i = 0; i < modes.length; i++) modes[i].classList.toggle("active", modes[i].getAttribute("data-mode") === m);
      var piece = m !== "free";
      document.body.classList.toggle("composing", piece);
      document.body.classList.toggle("performing", m === "perform");
      this.closePanels();
      if (Z.Compose.on !== piece) Z.Compose.setOn(piece);   // no restart when going compose <-> perform
      if (m === "perform") { Z.Perform.enter(); if (!Z.Compose.playing) Z.Compose.setPlaying(true); }
      else Z.Perform.leave();
      // what was drawn freely becomes the piece right away
      var flushed = piece && from === "free" && Z.FreeLog && Z.FreeLog.flush();
      if (m === "perform") {
        if (!Z.Compose.tracks().length && !Z.Compose.counts().rhythms) this.toast("Male erst etwas – dann kannst du es hier aufführen", 3600);
        else if (!flushed) this.toast("Bühne frei: wische übers Bild für Filter und Echo", 3600);
        return;
      }
      if (flushed) return;
      if (m === "compose") this.toast("Neue Farbe = 2 Takte · Linien & Muster = Melodien · Ausmalen = Rhythmus", 4200);
      else this.toast("Freies Spiel");
    },

    togglePlay: function () {
      Z.Compose.setPlaying(!Z.Compose.playing);
    },

    renderCompose: function () {
      var C = Z.Compose, tl = $("timeline");
      $("cPlay").classList.toggle("paused", !C.playing);
      $("cTempo").textContent = C.TEMPOS[C.tempo].label;
      $("cStyle").textContent = C.style === "praezise" ? "Präzise" : "Interpretativ";
      $("cStyle").classList.toggle("active", C.style === "praezise");
      if (Z.Perform) Z.Perform.syncEcho();
      var secs = C.sections();
      var bar = $("tlSegs");
      bar.innerHTML = "";
      if (!secs.length) {
        var e = el("div", "seg empty", "Male eine Farbe …");
        bar.appendChild(e);
      }
      secs.forEach(function (s) {
        var d = el("div", "seg");
        d.style.background = Z.PALETTE[s.h].hex;
        d.title = Z.PALETTE[s.h].name + " · 2 Takte";
        bar.appendChild(d);
      });
      // melodies as little bars under the colours, one after the other
      var mel = $("tlMel"), total = C.total();
      mel.innerHTML = "";
      C.tracks().forEach(function (tr) {
        var parts = [[tr.start, Math.min(tr.len, total - tr.start)]];
        if (tr.start + tr.len > total) parts.push([0, tr.start + tr.len - total]);
        parts.forEach(function (p) {
          var b = el("div", "mel" + (tr.id === C.lastId ? " new" : ""));
          b.style.left = (p[0] / total * 100) + "%";
          b.style.width = "calc(" + (p[1] / total * 100) + "% - 2px)";
          b.style.top = (tr.layer * 4) + "px";
          b.style.background = tr.color || "#2b2632";
          mel.appendChild(b);
        });
      });
      var c = C.counts();
      $("cInfo").textContent = (total / 16) + " Takte · " + c.melodies + " ♪ · " + c.rhythms + " ◦";
      $("cInfo").title = c.melodies + " Melodien, " + c.rhythms + " Rhythmen, " + c.taps + " getupfte Schläge";
      tl.classList.toggle("has", secs.length > 0);
    },

    // while drawing: show in the timeline which bar the stroke goes into
    showTarget: function (t) {
      var segs = $("tlSegs").children;
      for (var i = 0; i < segs.length; i++) segs[i].classList.toggle("target", !!t && !t.isNew && i === t.i);
      var g = $("tlSegs").querySelector(".ghost");
      if (t && t.isNew && !g) { g = el("div", "seg ghost", "+"); $("tlSegs").appendChild(g); }
      if ((!t || !t.isNew) && g) g.parentNode.removeChild(g);
    },

    updatePlayhead: function (f) {
      $("playhead").style.left = (f * 100).toFixed(2) + "%";
    },

    // ---------- other buttons ----------
    cycleSym: function () {
      Z.Sym.mode = (Z.Sym.mode + 1) % Z.SYM_MODES.length;
      $("bSym").classList.toggle("on", Z.Sym.mode > 0);
      this.buildSub();
      this.toast(Z.SYM_MODES[Z.Sym.mode].label);
    },

    undo: function () {
      if (Z.Layers.undo()) this.toast("Rückgängig");
    },

    newCanvas: function () {
      Z.Layers.clear();
      Z.Snap.clear();
      Z.ColorBrush.clearPending();
      Z.FX.reset();
      if (this.mode === "free") Z.Audio.setHarmony(0);
      this.toast("Neue Leinwand · Rückgängig holt das Bild zurück");
      this.showStart();
    },

    save: function () {
      var a = document.createElement("a");
      a.href = Z.Layers.exportPNG();
      a.download = "farbklang.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      this.toast("Bild gespeichert");
    },

    showHarmony: function (h) {
      var p = Z.PALETTE[h];
      $("labelDot").style.background = p.hex;
      $("labelTxt").textContent = p.name + " · " + p.mode;
      var e = $("label");
      e.classList.remove("pulse");
      void e.offsetWidth; // restart the CSS animation
      e.classList.add("pulse");
    },

    toast: function (msg, ms) {
      var t = $("toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.classList.remove("show"); }, ms || 1600);
    }
  };

  // clicking anywhere else closes the instrument panel
  document.addEventListener("click", function (e) {
    var p = document.getElementById("instPanel");
    if (p && !p.contains(e.target)) p.classList.remove("open");
  });

  Z.UI = UI;
})();
