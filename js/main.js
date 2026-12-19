// Wiring: pointer input (finger, mouse, pen) -> tools -> canvas + sound (+ composition). Plus the animation loop.

var Z = window.Z || (window.Z = {});

(function () {
  var canvas = document.getElementById("c");
  Z.Layers.init(canvas);
  Z.UI.init();

  // ripples take a readable version of the harmony colour
  Z.Audio.onHarmony = function (h) {
    var c = Z.PALETTE[h].hsl;
    Z.FX.color = "hsl(" + c.h.toFixed(0) + "," + Math.max(35, c.s).toFixed(0) + "%," + Math.max(30, Math.min(55, c.l)).toFixed(0) + "%)";
    Z.UI.showHarmony(h);
  };
  Z.Audio.onHarmony(0);

  var active = null;       // the stroke in progress
  var hover = null;        // mouse position (for the brush preview)
  var anims = [];          // straight lines that draw themselves
  var lastHarmonyChange = 0;

  function composing() { return Z.Compose.on; }
  function inst() { return Z.UI.instrument; }
  function pan(x) { return (x / Z.Layers.W) * 1.6 - 0.8; }
  function rippleAll(x, y, s) {
    var pts = Z.Sym.points(x, y);
    for (var i = 0; i < pts.length; i++) Z.FX.ripple(pts[i].x, pts[i].y, i === 0 ? (s || 1) : (s || 1) * 0.5);
  }
  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }
  // colour for the ripples of a composed track
  function trackColor() { return Z.UI.inkColor >= 0 ? Z.PALETTE[Z.UI.inkColor].hex : undefined; }

  // which harmony a line uses: coloured ink = its own colour; black ink = the colour under the pen.
  // (in composition mode the piece decides the harmony)
  function followHarmony(x, y) {
    if (composing()) return;
    var h = Z.UI.inkColor >= 0 ? Z.UI.inkColor : Z.Field.at(x, y);
    var now = performance.now();
    if (h >= 0 && h !== Z.Audio.harmony && now - lastHarmonyChange > 1400) {
      lastHarmonyChange = now;
      Z.Audio.setHarmony(h);
    }
  }

  // a new colour adds 2 bars to the piece
  function addSection(idx) {
    if (!composing()) return;
    var r = Z.Compose.addSection(idx);
    if (r && r.i !== undefined) {
      quietInfo("Takt " + (r.i * 2 + 1) + "–" + (r.i * 2 + 2) + ": " + Z.PALETTE[r.from].name + " → " + Z.PALETTE[idx].name, 2600);
    } else if (r) quietInfo("+ 2 Takte " + Z.PALETTE[idx].name);
  }

  // ---------------- tools ----------------
  var Tools = {
    color: {
      down: function (s, x, y) {
        s.idx = Z.UI.color;
        s.R = Z.ColorBrush.radius(Z.UI.colorSize);
        s.lx = x; s.ly = y;
        if (!composing()) Z.Audio.setHarmony(s.idx);
        s.path = Z.Sym.points(x, y); // where the brush went (incl. mirror copies), to find melodies under it
        s.pathD = 0;
        Z.Audio.setActivity(0.85);
        Z.ColorBrush.dab(x, y, s.R, s.idx); // painting is silent: the colour only sets the key
        rippleAll(x, y, 1.4);
        s.nextChime = performance.now() + 500;
      },
      move: function (s, x, y) {
        var spacing = s.R * 0.13;
        var dx = x - s.lx, dy = y - s.ly, d = Math.hypot(dx, dy);
        while (d >= spacing) {
          var px = s.lx, py = s.ly;
          s.lx += dx / d * spacing; s.ly += dy / d * spacing;
          Z.ColorBrush.dab(s.lx, s.ly, s.R, s.idx, px, py);
          s.pathD += spacing;
          if (s.pathD > s.R * 0.25 && s.path.length < 4000) { s.pathD = 0; s.path = s.path.concat(Z.Sym.points(s.lx, s.ly)); }
          dx = x - s.lx; dy = y - s.ly; d = Math.hypot(dx, dy);
        }
        var now = performance.now();
        if (now > s.nextChime) {
          s.nextChime = now + 380 + Math.random() * 600;
          rippleAll(x, y, 1.2);
        }
      },
      up: function (s) {
        Z.Audio.setActivity(0.12);
        if (!composing()) { logFree({ type: "color", idx: s.idx }); return; }
        // painted over lines / patterns? Then their bars change to this colour's key.
        var res = Z.Compose.recolorUnder(s.path, s.R * 0.45, s.idx);
        if (res) {
          var p = Z.PALETTE[s.idx];
          var bars = res.from === res.to ? "Takt " + res.from : "Takte " + res.from + "–" + res.to;
          quietInfo(bars + " → " + p.name + " · " + p.mode, 2600);
        } else {
          addSection(s.idx);
        }
      }
    },

    fill: {
      down: function (s, x, y) {
        var idx = Z.UI.color;
        var res = Z.Fill.at(x, y, idx);
        if (!res) { Z.UI.toast("Tippe in eine Fläche, nicht auf eine Linie"); return; }
        rippleAll(x, y, 1.6);
        Z.Audio.swell(0.6);
        if (composing()) {
          if (res.took) {                       // like painting: the area's melodies take this key
            var moved = Z.Compose.recolorUnder(res.pts, 30, idx);
            if (!moved) addSection(idx);
          }
          var beat = Z.Compose.fromFill(res.frac, idx, x, y);
          quietInfo("+ Rhythmus: " + beat.charAt(0).toUpperCase() + beat.slice(1));
        } else {
          var key = res.took ? idx : Z.Field.at(x, y);
          if (key < 0) key = idx;
          Z.Audio.setHarmony(key);
          // the area "rings": a soft chord, bigger areas sound deeper
          for (var k = 0; k < 3; k++) {
            Z.Audio.play(inst(), Z.Music.chordTone(key, k * 2, res.frac > 0.1 ? 0 : 1), { when: k * 0.11, vel: 0.45, pan: pan(x), dur: 1.2 });
          }
          Z.Audio.perc(res.frac > 0.1 ? "kick" : "frame", { vel: 0.5 });
          logFree({ type: "fill", frac: res.frac, idx: idx, x: x, y: y, took: res.took });
        }
      },
      move: function () {},
      up: function () {}
    },

    line: {
      down: function (s, x, y) {
        // magnet: start exactly on a nearby line end / line
        var sn = Z.Snap.find(x, y);
        if (sn) { x = sn.x; y = sn.y; }
        s.sx = x; s.sy = y; s.fx = x; s.fy = y;
        Z.Ink.begin(x, y, Z.UI.lineSize);
        s.rx = x; s.ry = y; s.angle = null; s.rough = 0.15; s.dist = 0; s.lastNote = 0;
        s.t0 = performance.now();
        s.speed = 0; s.lv = 0; s.lastT = s.t0;
        s.rec = [{ x: x, y: y, c: false, ms: 0, lv: 0 }]; s.daSum = 0; s.daN = 0; s.corners = 0; s.len = 0;
        followHarmony(x, y);
        Z.Audio.setActivity(0.35);
        this.play(s, x, y);
      },
      move: function (s, x, y) {
        Z.Ink.move(x, y);
        s.fx = x; s.fy = y;
        // offer a snap target for the end (shown as a little ring), once the line has left its start
        var hadHint = !!Z.Snap.hint;
        Z.Snap.hint = Math.hypot(x - s.sx, y - s.sy) > 40 ? Z.Snap.find(x, y) : null;
        if (Z.Snap.hint && !hadHint) Z.Haptic.buzz(14); // feel the magnet
        // look at the line in small even steps to judge how jagged it is
        var d = Math.hypot(x - s.rx, y - s.ry);
        if (d < 7) return;
        var a = Math.atan2(y - s.ry, x - s.rx);
        var corner = false;
        if (s.angle !== null) {
          var da = angleDiff(a, s.angle);
          s.rough = s.rough * 0.8 + Math.min(1, da / 1.0) * 0.2;
          corner = da > 0.85;
          s.daSum += Math.min(1, da); s.daN++;
          if (corner) s.corners++;
        }
        s.angle = a;
        s.dist += d; s.len += d;
        s.rx = x; s.ry = y;
        // how fast? fast drawing = bigger melodic jumps, fewer notes
        var tNow = performance.now();
        s.speed = s.speed * 0.6 + (d / Math.max(4, tNow - s.lastT) * 1000) * 0.4;
        s.lastT = tNow;
        s.lv = Z.Music.speedLevel(s.speed);
        s.rec.push({ x: x, y: y, c: corner, ms: tNow - s.t0, lv: s.lv });
        followHarmony(x, y);
        Z.Audio.setTension(Math.max(0, (s.rough - 0.15) * 1.4));
        var now = performance.now();
        var step = (48 - s.rough * 28) * [1, 1.5, 2.4][s.lv];
        if ((corner && now - s.lastNote > 60) || (s.dist > step && now - s.lastNote > 85)) this.play(s, x, y);
      },
      play: function (s, x, y) {
        s.dist = 0;
        s.lastNote = performance.now();
        var m = Z.Music.noteForT(1 - y / Z.Layers.H, Z.Audio.harmony, undefined, undefined, s.lv);
        var o = { rough: s.rough, pan: pan(x), vel: 0.55 + s.rough * 0.2, dur: 0.2 + (1 - s.rough) * 0.6 };
        Z.Audio.play(inst(), m, o);
        Z.Haptic.buzz(6);
        // very jagged lines may add a crunchy neighbour note
        if (s.lv === 0 && s.rough > 0.6 && Math.random() < 0.3) Z.Audio.play(inst(), m + (Math.random() < 0.5 ? 1 : -1), { rough: s.rough, pan: o.pan, vel: 0.3, dur: 0.2 });
        rippleAll(x, y, 0.6 + (1 - s.rough) * 0.6);
      },
      up: function (s) {
        Z.Audio.setActivity(0.12);
        Z.Audio.setTension(0);
        Z.Ink.finish();
        var h = Z.Snap.hint;
        Z.Snap.hint = null;
        if (h) { // close the little gap to the line it was heading for
          Z.Ink.line(s.fx, s.fy, h.x, h.y, Z.UI.lineSize);
          s.fx = h.x; s.fy = h.y;
          s.rec.push({ x: h.x, y: h.y, c: false, ms: performance.now() - s.t0, lv: s.lv });
        }
        addEnds(s.sx, s.sy); addEnds(s.fx, s.fy);
        // how jagged was the whole line? (average bend + corners per 100px)
        var avg = s.daN ? s.daSum / s.daN : 0;
        var per100 = s.corners / Math.max(1, s.len / 100);
        var rough = Math.max(0, Math.min(1, Math.max(avg * 1.5, per100 / 2.5)));
        if (!composing()) { logFree({ type: "line", rec: s.rec, rough: rough, inst: inst(), color: trackColor() }); return; }
        announce(rough > 0.42 ? "Stakkato-Melodie" : "Melodie", Z.Compose.fromLine(s.rec, rough, inst(), trackColor()));
      }
    },

    straight: {
      down: function (s, x, y) {
        var sn = Z.Snap.find(x, y); // magnet: start on the end of the last line
        if (sn) { x = sn.x; y = sn.y; }
        s.ax = x; s.ay = y; s.bx = x; s.by = y;
      },
      move: function (s, x, y) {
        var sn = Math.hypot(x - s.ax, y - s.ay) > 20 ? Z.Snap.find(x, y) : null;
        Z.Snap.hint = sn;
        s.bx = sn ? sn.x : x; s.by = sn ? sn.y : y;
      },
      up: function (s) {
        Z.Snap.hint = null;
        var len = Math.hypot(s.bx - s.ax, s.by - s.ay);
        if (len < 6) return;
        var n = Math.max(2, Math.min(16, Math.round(len / 40)));
        addEnds(s.ax, s.ay); addEnds(s.bx, s.by);
        anims.push({ ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, p: 0, drawn: 0, n: n, played: 0, dur: n * 0.085,
          size: Z.UI.lineSize, color: Z.Ink.color, inst: inst() });
        if (composing()) {
          announce("Arpeggio", Z.Compose.fromStraight(s.ax, s.ay, s.bx, s.by, inst(), trackColor()));
        } else {
          logFree({ type: "straight", ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, inst: inst(), color: trackColor() });
        }
      },
      preview: function (s, ctx) {
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = "rgba(29,26,36,0.45)";
        ctx.lineWidth = 1.2;
        var pa = Z.Sym.points(s.ax, s.ay), pb = Z.Sym.points(s.bx, s.by);
        for (var i = 0; i < pa.length; i++) {
          ctx.globalAlpha = i === 0 ? 1 : 0.4;
          ctx.beginPath(); ctx.moveTo(pa[i].x, pa[i].y); ctx.lineTo(pb[i].x, pb[i].y); ctx.stroke();
        }
        ctx.restore();
      }
    },

    // circle: finger on the centre, drag outwards for the size
    circle: {
      down: function (s, x, y) {
        var sn = Z.Snap.find(x, y);
        if (sn) { x = sn.x; y = sn.y; }
        s.cx = x; s.cy = y; s.r = 0;
      },
      move: function (s, x, y) {
        var r = Math.hypot(x - s.cx, y - s.cy);
        var sn = r > 20 ? Z.Snap.find(x, y) : null; // magnet: the edge just touches a nearby line
        Z.Snap.hint = sn;
        s.r = sn ? Math.hypot(sn.x - s.cx, sn.y - s.cy) : r;
      },
      up: function (s) {
        Z.Snap.hint = null;
        if (s.r < 6) return;
        var n = Math.max(5, Math.min(14, Math.round(s.r / 14)));
        anims.push({ circle: true, cx: s.cx, cy: s.cy, r: s.r, p: 0, drawn: 0, n: n, played: 0, dur: n * 0.08,
          size: Z.UI.lineSize, color: Z.Ink.color, inst: inst() });
        if (composing()) announce("Kreis-Melodie", Z.Compose.fromCircle(s.cx, s.cy, s.r, inst(), trackColor()));
        else logFree({ type: "circle", cx: s.cx, cy: s.cy, r: s.r, inst: inst(), color: trackColor() });
      },
      preview: function (s, ctx) {
        if (s.r < 2) return;
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = "rgba(29,26,36,0.45)";
        ctx.lineWidth = 1.2;
        var pc = Z.Sym.points(s.cx, s.cy);
        for (var i = 0; i < pc.length; i++) {
          ctx.globalAlpha = i === 0 ? 1 : 0.4;
          ctx.beginPath(); ctx.arc(pc[i].x, pc[i].y, s.r, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
    },

    pattern: {
      down: function (s, x, y) {
        followHarmony(x, y);
        Z.Audio.setActivity(0.3);
        Z.Patterns.down(x, y, Z.UI.pattern);
      },
      move: function (s, x, y) { followHarmony(x, y); Z.Patterns.move(x, y); },
      up: function () {
        var sum = Z.Patterns.up();
        Z.Audio.setActivity(0.12);
        if (!composing() && sum && sum.items.length) logFree({ type: "pattern", sum: sum, inst: inst(), color: trackColor() });
        if (composing() && sum && sum.items.length) {
          var names = { perlen: "Spieluhr", boegen: "Wellen-Melodie", spirale: "Chromatischer Lauf", bluete: "Akkord-Arpeggio", ringe: "Tiefe Pulse",
            halbmond: "Mond-Melodie", blasen: "Blubber-Melodie", blitz: "Blitz-Stakkato", geflecht: "Klangteppich", schnecken: "Schnecken-Triller", schach: "Schach-Puls" };
          announce(names[sum.kind], Z.Compose.fromPattern(sum, inst(), trackColor()));
        }
      }
    },

    // eraser: wipes lines and patterns away (and the melodies that were mostly wiped)
    erase: {
      R: function () { return [9, 18, 32][Z.UI.eraseSize]; },
      down: function (s, x, y) { s.path = [{ x: x, y: y }]; s.lx = x; s.ly = y; this.wipe(x, y, x, y); },
      move: function (s, x, y) {
        this.wipe(s.lx, s.ly, x, y);
        if (Math.hypot(x - s.lx, y - s.ly) > 4) s.path.push({ x: x, y: y });
        if (Math.hypot(x - s.lx, y - s.ly) > 30) Z.Haptic.buzz(4);
        s.lx = x; s.ly = y;
      },
      wipe: function (ax, ay, bx, by) {
        var r = this.R();
        Z.Layers.eachSym(Z.Layers.inkCtx, function (c) {
          c.globalCompositeOperation = "destination-out";
          c.lineCap = "round"; c.lineWidth = r * 2;
          c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx + 0.01, by); c.stroke();
        });
      },
      up: function (s) {
        // all mirrored copies of the wiped path count
        var all = [];
        s.path.forEach(function (p) { all = all.concat(Z.Sym.points(p.x, p.y)); });
        var r = this.R() + 6;
        if (composing()) Z.Compose.eraseUnder(all, r);
        else Z.FreeLog.eraseUnder(all, r);
      },
      preview: function (s, ctx) {}
    },

    // tap dots = drum hits. The chosen kind of dot is the drum; in composition mode they are recorded in time.
    drum: {
      down: function (s, x, y) { s.lx = x; s.ly = y; this.hit(x, y, 1); },
      move: function (s, x, y) {
        if (Math.hypot(x - s.lx, y - s.ly) < 34) return;
        s.lx = x; s.ly = y;
        this.hit(x, y, 0.7);
      },
      hit: function (x, y, v) {
        var z = Z.Drums.get(Z.UI.drum), n = Z.Drums.toneAt(y);
        followHarmony(x, y);
        Z.Drums.dot(x, y, z);
        Z.Drums.play(z.id, { vel: v * z.vel, pan: pan(x), n: n, h: Z.Audio.harmony });
        Z.Haptic.buzz(z.r > 5 ? 16 : 8);
        rippleAll(x, y, 0.9);
        if (!composing()) return;
        var now = performance.now();
        if (Z.Compose.tap(z.id, n, x, y, v * z.vel, Z.Ink.color)) {
          if (now - lastTapToast > 5000) quietInfo("♩ " + z.label + " – spielt jetzt im Takt mit");
          else return;
        } else if (now - lastTapToast > 5000) {
          Z.UI.toast("Drück ▶ (Play), dann werden deine Schläge im Takt aufgenommen", 2600);
        } else return;
        lastTapToast = now;
      },
      up: function () {}
    }
  };

  var lastTapToast = 0;
  // no messages pop up after drawing (they disturbed while painting)
  function quietInfo() {}

  // ---------------- free drawing -> composition ----------------
  // What you draw in free mode is remembered. Switching to "Komponieren" turns it into the piece:
  // colours become bars, lines and patterns melodies, filled areas rhythms.
  var freeLog = [];
  function logFree(e) { freeLog.push(e); }
  Z.FreeLog = {
    size: function () { return freeLog.length; },
    save: function () { return freeLog.slice(); },
    // the eraser took away most of a drawing: forget it (so it doesn't become music later)
    eraseUnder: function (path, r) {
      var r2 = r * r;
      function under(pts) {
        if (!pts.length) return false;
        var n = 0;
        pts.forEach(function (q) { for (var i = 0; i < path.length; i++) { var dx = path[i].x - q.x, dy = path[i].y - q.y; if (dx * dx + dy * dy <= r2) { n++; break; } } });
        return n / pts.length >= 0.5;
      }
      freeLog = freeLog.filter(function (e) {
        if (e.type === "line") return !under(e.rec);
        if (e.type === "pattern") return !under(e.sum.items);
        if (e.type === "straight") return !under([{ x: e.ax, y: e.ay }, { x: (e.ax + e.bx) / 2, y: (e.ay + e.by) / 2 }, { x: e.bx, y: e.by }]);
        if (e.type === "circle") { var ring = []; for (var k = 0; k < 8; k++) ring.push({ x: e.cx + Math.cos(k * 0.785) * e.r, y: e.cy + Math.sin(k * 0.785) * e.r }); return !under(ring); }
        return true;
      });
    },
    restore: function (arr) { freeLog = (arr || []).slice(); },
    clear: function () { freeLog = []; },
    flush: function () {
      if (!freeLog.length) return false;
      var C = Z.Compose, cols = [], mel = 0, rhy = 0;
      C.quiet = true;
      freeLog.forEach(function (e) { if ((e.type === "color" || (e.type === "fill" && e.took !== false)) && cols.indexOf(e.idx) < 0) cols.push(e.idx); });
      cols.forEach(function (c) { C.addSection(c); });
      freeLog.forEach(function (e) {
        if (e.type === "line") { if (C.fromLine(e.rec, e.rough, e.inst, e.color)) mel++; }
        else if (e.type === "straight") { if (C.fromStraight(e.ax, e.ay, e.bx, e.by, e.inst, e.color)) mel++; }
        else if (e.type === "circle") { if (C.fromCircle(e.cx, e.cy, e.r, e.inst, e.color)) mel++; }
        else if (e.type === "pattern") { if (C.fromPattern(e.sum, e.inst, e.color)) mel++; }
        else if (e.type === "fill") { C.fromFill(e.frac, e.idx, e.x, e.y); rhy++; }
      });
      freeLog = [];
      C.quiet = false;
      var parts = [];
      if (cols.length) parts.push(cols.length + (cols.length === 1 ? " Farbe" : " Farben"));
      if (mel) parts.push(mel + (mel === 1 ? " Melodie" : " Melodien"));
      if (rhy) parts.push(rhy + (rhy === 1 ? " Rhythmus" : " Rhythmen"));
      Z.UI.toast("Dein Bild wird zum Stück: " + parts.join(" · "), 4200);
      return true;
    }
  };

  // remember line ends (with their mirror copies) as magnets for the next line
  function addEnds(x, y) {
    var pts = Z.Sym.points(x, y);
    for (var i = 0; i < pts.length; i++) Z.Snap.addEnd(pts[i].x, pts[i].y);
  }

  // tell what was added to the piece, with which instrument and where
  function announce(what, res) {
    if (!res) return;
    var label = inst();
    Z.INSTRUMENTS.forEach(function (i) { if (i.id === inst()) label = i.label; });
    if (res.where && res.where.length) {
      quietInfo("+ " + what + " · " + label + " · " + res.where.join(" → "), 3000);
      return;
    }
    var sec = res.sec.toFixed(1).replace(".", ",");
    quietInfo("+ " + what + " · " + label + " · ab Takt " + res.bar + " · " + sec + " Sek.", 2400);
  }

  // a circle draws itself from the top, clockwise; its notes climb through the chord and come back
  function updateCircle(a) {
    var a0 = -Math.PI / 2 + a.drawn * Math.PI * 2, a1 = -Math.PI / 2 + a.p * Math.PI * 2;
    var keep = Z.Ink.color;
    Z.Ink.color = a.color;
    Z.Ink.path(function (c) { c.arc(a.cx, a.cy, a.r, a0, a1 + 0.01); }, a.size);
    Z.Ink.color = keep;
    a.drawn = a.p;
    var o = a.r < 60 ? 2 : a.r < 150 ? 1 : 0;
    while (a.played < a.n && a.p >= a.played / a.n) {
      var k = a.played, half = Math.floor(a.n / 2), step = k <= half ? k : a.n - k;
      var ang = -Math.PI / 2 + k / a.n * Math.PI * 2, nx = a.cx + Math.cos(ang) * a.r, ny = a.cy + Math.sin(ang) * a.r;
      Z.Audio.play(a.inst, Z.Music.chordTone(Z.Audio.harmony, step, o), { pan: pan(nx), vel: 0.45, rough: 0.1, dur: 0.4 });
      Z.Haptic.buzz(5);
      rippleAll(nx, ny, 0.7);
      a.played++;
    }
  }

  function updateAnims(dt) {
    for (var i = anims.length - 1; i >= 0; i--) {
      var a = anims[i];
      a.p = Math.min(1, a.p + dt / a.dur);
      if (a.circle) { updateCircle(a); if (a.p >= 1) anims.splice(i, 1); continue; }
      var x0 = a.ax + (a.bx - a.ax) * a.drawn, y0 = a.ay + (a.by - a.ay) * a.drawn;
      var x1 = a.ax + (a.bx - a.ax) * a.p, y1 = a.ay + (a.by - a.ay) * a.p;
      var keep = Z.Ink.color;
      Z.Ink.color = a.color;
      Z.Ink.line(x0, y0, x1, y1, a.size);
      Z.Ink.color = keep;
      a.drawn = a.p;
      // play the notes as the line passes them: an arpeggio along the line
      while (a.played < a.n && a.p >= a.played / (a.n - 1) - 0.001) {
        var t = a.played / (a.n - 1);
        var nx = a.ax + (a.bx - a.ax) * t, ny = a.ay + (a.by - a.ay) * t;
        Z.Audio.play(a.inst, Z.Music.noteForY(ny, Z.Layers.H, Z.Audio.harmony), { rough: 0.3, pan: pan(nx), vel: 0.5, dur: 0.3 });
        Z.Haptic.buzz(5);
        rippleAll(nx, ny, 0.8);
        a.played++;
      }
      if (a.p >= 1) anims.splice(i, 1);
    }
  }

  // ---------------- pointer input ----------------
  canvas.addEventListener("pointerdown", function (e) {
    if (active) return;
    e.preventDefault();
    Z.Audio.init();
    Z.UI.closePanels();
    if (Z.UI.mode === "perform") { // the picture is an effects pad now
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      active = { id: e.pointerId, perform: true };
      Z.Perform.down(e.clientX, e.clientY);
      return;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    Z.Layers.snapshot();
    Z.Ink.color = Z.Ink.colorFor(Z.UI.inkColor);
    Z.Snap.coarse = e.pointerType !== "mouse";
    Z.Haptic.touch = e.pointerType !== "mouse";
    Z.Snap.hint = null;
    if (Z.UI.tool === "line" || Z.UI.tool === "straight" || Z.UI.tool === "circle") Z.Snap.freeze();
    active = { id: e.pointerId, tool: Z.UI.tool };
    Tools[active.tool].down(active, e.clientX, e.clientY);
    document.body.classList.add("drawing");
  });

  canvas.addEventListener("pointermove", function (e) {
    if (e.pointerType === "mouse") hover = { x: e.clientX, y: e.clientY };
    if (!active || e.pointerId !== active.id) return;
    if (active.perform) { Z.Perform.move(e.clientX, e.clientY); return; }
    var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (!list.length) list = [e];
    for (var i = 0; i < list.length; i++) Tools[active.tool].move(active, list[i].clientX, list[i].clientY);
    // composing: light up the bar in the timeline that this stroke goes into
    if (composing() && /line|straight|circle|pattern/.test(active.tool)) {
      var now = performance.now();
      if (!active.tgtT || now - active.tgtT > 120) {
        active.tgtT = now;
        var px = active.tool === "circle" ? active.cx : e.clientX, py = active.tool === "circle" ? active.cy : e.clientY;
        Z.UI.showTarget(Z.Compose.targetFor(px, py));
      }
    }
  });

  function end(e) {
    if (!active || e.pointerId !== active.id) return;
    if (active.perform) { Z.Perform.up(); active = null; return; }
    Z.UI.showTarget(null);
    var tool = active.tool;
    Tools[tool].up(active);
    active = null;
    Z.Store.strokes++;
    Z.Store.touch();
    Z.Coach.event(tool === "straight" || tool === "circle" ? "line" : tool);
    document.body.classList.remove("drawing");
  }
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") hover = null; });
  // no scrolling / zooming / context menu on the canvas
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });

  // ---------------- loop ----------------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    Z.ColorBrush.update(dt);
    Z.Fill.update(dt);
    Z.Patterns.update(dt);
    updateAnims(dt);
    Z.FX.update(dt);
    Z.Idle.update(dt);
    if (Z.Compose.on) Z.UI.updatePlayhead(Z.Compose.position());

    var L = Z.Layers, ctx = L.ctx;
    var hc = Z.PALETTE[Z.Audio.harmony].hsl;
    var tint = "hsla(" + hc.h.toFixed(0) + "," + Math.min(60, hc.s).toFixed(0) + "%," + Math.min(40, hc.l).toFixed(0) + "%,0.22)";
    L.composeTo(ctx, L.main.width, L.main.height, tint);

    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    // faint guide for mirror / mandala mode
    if (Z.Sym.mode > 0) {
      var s = Z.SYM_MODES[Z.Sym.mode], cx = L.W / 2, cy = L.H / 2, R = Math.hypot(L.W, L.H);
      ctx.save();
      ctx.strokeStyle = "rgba(29,26,36,0.07)";
      ctx.lineWidth = 1;
      var lines = s.n === 1 ? 1 : s.n * 2;
      for (var i = 0; i < lines; i++) {
        var a = s.n === 1 ? Math.PI / 2 : (i / lines) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        if (s.n === 1) ctx.lineTo(cx - Math.cos(a) * R, cy - Math.sin(a) * R);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (active && active.tool === "straight") Tools.straight.preview(active, ctx);
    if (active && active.tool === "circle") Tools.circle.preview(active, ctx);
    if (active) Z.Snap.draw(ctx);
    Z.Idle.draw(ctx, L.W, L.H);
    Z.FX.draw(ctx);
    Z.Perform.draw(ctx);
    // brush preview for the mouse
    if (hover && Z.UI.tool === "erase") {
      ctx.save(); ctx.strokeStyle = "rgba(29,26,36,0.35)"; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.arc(hover.x, hover.y, Tools.erase.R(), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (hover && Z.UI.tool === "color" && !active) {
      ctx.save();
      ctx.strokeStyle = "rgba(29,26,36,0.18)";
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(hover.x, hover.y, Z.ColorBrush.radius(Z.UI.colorSize) * 0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
