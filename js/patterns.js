// Zentangle patterns. Drag patterns (pearls, arches, crescent moons, bubbles, lightning) follow your finger;
// tap patterns (spiral, blossom, rings, weave, snails, checkerboard) grow from where you touch, as long as you hold.
// Inspired by classic tangles: Crescent Moon, Tipple, Static, Hollibaugh, Printemps, Knightsbridge.
// Each pattern remembers its elements, so the composition mode can turn it into music.

var Z = window.Z || (window.Z = {});

(function () {
  var st = null;

  function H() { return Z.Audio.harmony; }
  function inst() { return Z.UI.instrument; }
  function pan(x) { return (x / Z.Layers.W) * 1.6 - 0.8; }
  function sizeF() { return [0.7, 1, 1.45][Z.UI.lineSize]; }
  function inkIdx() { return Math.max(0, Z.UI.lineSize - 1); } // patterns look nicer a bit finer
  function play(m, o) { o.dur = o.dur || 0.45; Z.Audio.play(inst(), m, o); }

  function ripple(x, y) {
    var pts = Z.Sym.points(x, y);
    for (var i = 0; i < pts.length; i++) Z.FX.ripple(pts[i].x, pts[i].y, i === 0 ? 1 : 0.5);
    Z.Haptic.buzz(5);
  }

  Z.Patterns = {
    kinds: [
      { id: "perlen", label: "Perlen" },
      { id: "boegen", label: "Bögen" },
      { id: "spirale", label: "Spirale" },
      { id: "bluete", label: "Blüte" },
      { id: "ringe", label: "Ringe" },
      { id: "halbmond", label: "Halbmond" },
      { id: "blasen", label: "Blasen" },
      { id: "blitz", label: "Blitz" },
      { id: "geflecht", label: "Geflecht" },
      { id: "schnecken", label: "Schnecken" },
      { id: "schach", label: "Schach" }
    ],
    // drag patterns and their spacing (px at medium size)
    DRAG: { perlen: 15, boegen: 22, halbmond: 30, blasen: 15, blitz: 13 },

    down: function (x, y, kind) {
      st = { kind: kind, cx: x, cy: y, lx: x, ly: y, acc: 0, n: 0, t: 0, theta: 0, layer: 0, petal: 0, lastNote: 0, items: [], t0: performance.now() };
      if (kind === "perlen") this.pearl(x, y);
      if (kind === "spirale") { st.px = x; st.py = y; }
      if (kind === "blitz") { st.px = x; st.py = y; st.zig = 1; }
      if (kind === "blasen") this.bubble(x, y, 0, 1);
      if (kind === "geflecht") Z.Ink.path(function (c) { c.arc(x, y, 110 * sizeF(), 0, Math.PI * 2); }, inkIdx());
    },

    move: function (x, y) {
      if (!st) return;
      if (!this.DRAG[st.kind]) return;
      var sf = sizeF();
      var spacing = this.DRAG[st.kind] * sf;
      var dx = x - st.lx, dy = y - st.ly, d = Math.hypot(dx, dy);
      while (d >= spacing) {
        var nx = st.lx + dx / d * spacing, ny = st.ly + dy / d * spacing;
        var ux = dx / d, uy = dy / d;
        if (st.kind === "perlen") this.pearl(nx, ny);
        else if (st.kind === "boegen") this.arch(st.lx, st.ly, nx, ny);
        else if (st.kind === "halbmond") this.moon(nx, ny, ux, uy);
        else if (st.kind === "blasen") this.bubble(nx, ny, -uy, ux);
        else if (st.kind === "blitz") this.zigzag(nx, ny, -uy, ux);
        st.lx = nx; st.ly = ny;
        dx = x - st.lx; dy = y - st.ly; d = Math.hypot(dx, dy);
      }
    },

    pearl: function (x, y) {
      var sf = sizeF();
      var small = st.n % 3 === 2;
      var r = (small ? 3.5 : 6) * sf;
      Z.Ink.path(function (c) { c.arc(x, y, r, 0, Math.PI * 2); }, inkIdx());
      if (st.n % 2 === 0) Z.Ink.path(function (c) { c.arc(x, y, r * 0.3, 0, Math.PI * 2); }, inkIdx(), true);
      st.n++;
      st.items.push({ x: x, y: y, ms: performance.now() - st.t0 });
      var now = performance.now();
      if (now - st.lastNote > 75) {
        st.lastNote = now;
        play(Z.Music.noteForY(y, Z.Layers.H, H(), 66, 93), { pan: pan(x), vel: small ? 0.4 : 0.6, rough: 0.2, dur: 0.25 });
        ripple(x, y);
      }
    },

    arch: function (ax, ay, bx, by) {
      var mx = (ax + bx) / 2, my = (ay + by) / 2;
      var r = Math.hypot(bx - ax, by - ay) / 2;
      var ang = Math.atan2(by - ay, bx - ax);
      Z.Ink.path(function (c) { c.arc(mx, my, r, ang + Math.PI, ang, false); }, inkIdx());
      Z.Ink.path(function (c) { c.arc(mx, my, r * 0.5, ang + Math.PI, ang, false); }, 0);
      st.n++;
      st.items.push({ x: mx, y: my, ms: performance.now() - st.t0 });
      play(Z.Music.noteForY(my, Z.Layers.H, H()), { rough: 0.1, pan: pan(mx), vel: 0.45 });
      ripple(mx, my);
    },

    // Crescent Moon: filled half-moons along the path, with two "auras" around them
    moon: function (x, y, ux, uy) {
      var sf = sizeF(), r = 8 * sf, a = Math.atan2(uy, ux);
      Z.Ink.path(function (c) { c.arc(x, y, r, a, a + Math.PI); c.closePath(); }, 0, true);
      Z.Ink.path(function (c) { c.arc(x, y, r + 4.5 * sf, a, a + Math.PI); }, inkIdx());
      Z.Ink.path(function (c) { c.arc(x, y, r + 9 * sf, a, a + Math.PI); }, 0);
      var o = 1 - y / Z.Layers.H > 0.5 ? 2 : 1;
      play(Z.Music.chordTone(H(), st.n % 5, o), { pan: pan(x), vel: 0.5, rough: 0.1, dur: 0.6 });
      st.items.push({ x: x, y: y, ms: performance.now() - st.t0 });
      ripple(x, y);
      st.n++;
    },

    // Tipple: little circles of different sizes, like bubbles; small ones sound higher
    bubble: function (x, y, nx, ny) {
      var sf = sizeF(), k = Math.random();
      var r = (2.5 + k * 7) * sf, off = (Math.random() - 0.5) * 18 * sf;
      var bx = x + nx * off, by = y + ny * off;
      Z.Ink.path(function (c) { c.arc(bx, by, r, 0, Math.PI * 2); }, inkIdx());
      if (r > 6 * sf) Z.Ink.path(function (c) { c.arc(bx - r * 0.35, by - r * 0.35, r * 0.18, 0, Math.PI * 2); }, 0, true);
      var t = Math.max(0, Math.min(1, (1 - by / Z.Layers.H) * 0.6 + (1 - k) * 0.4));
      var now = performance.now();
      if (now - st.lastNote > 70) {
        st.lastNote = now;
        play(Z.Music.noteForT(t, H(), 64, 93, 1), { pan: pan(bx), vel: 0.3 + k * 0.3, rough: 0.15, dur: 0.25 });
        ripple(bx, by);
      }
      st.items.push({ x: bx, y: by, ms: now - st.t0, k: k });
    },

    // Static: a double zigzag, like lightning – short, crisp notes
    zigzag: function (x, y, nx, ny) {
      var sf = sizeF(), amp = 8 * sf * st.zig;
      var zx = x + nx * amp, zy = y + ny * amp, px = st.px, py = st.py, g = 5 * sf;
      Z.Ink.path(function (c) { c.moveTo(px, py); c.lineTo(zx, zy); }, inkIdx());
      Z.Ink.path(function (c) { c.moveTo(px + nx * g, py + ny * g); c.lineTo(zx + nx * g, zy + ny * g); }, 0);
      st.px = zx; st.py = zy;
      var t = Math.max(0, Math.min(1, 1 - y / Z.Layers.H + (st.zig > 0 ? 0.06 : -0.06)));
      play(Z.Music.noteForT(t, H(), 60, 90, 1), { pan: pan(zx), vel: 0.45, rough: 0.6, dur: 0.12 });
      st.items.push({ x: zx, y: zy, ms: performance.now() - st.t0, up: st.zig > 0 });
      st.zig = -st.zig;
      st.n++;
    },

    // Hollibaugh: bands that lie over each other like woven ribbons (inside a circle)
    weaveBand: function () {
      var sf = sizeF(), cx = st.cx, cy = st.cy, R = 110 * sf, w = (12 + Math.random() * 8) * sf;
      var a = Math.random() * Math.PI, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
      var off = (Math.random() - 0.5) * R * 1.3;
      var px = cx + nx * off, py = cy + ny * off, L = R * 1.2;
      var col = Z.Ink.color, lw = Z.InkSizes[inkIdx()];
      Z.Layers.eachSym(Z.Layers.inkCtx, function (c) {
        c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
        c.beginPath();
        c.moveTo(px - dx * L + nx * w / 2, py - dy * L + ny * w / 2);
        c.lineTo(px + dx * L + nx * w / 2, py + dy * L + ny * w / 2);
        c.lineTo(px + dx * L - nx * w / 2, py + dy * L - ny * w / 2);
        c.lineTo(px - dx * L - nx * w / 2, py - dy * L - ny * w / 2);
        c.closePath();
        c.globalCompositeOperation = "destination-out"; // the new band lies on top of the older ones
        c.fill();
        c.globalCompositeOperation = "source-over";
        c.strokeStyle = col; c.lineWidth = lw; c.lineCap = "round";
        c.beginPath();
        c.moveTo(px - dx * L + nx * w / 2, py - dy * L + ny * w / 2); c.lineTo(px + dx * L + nx * w / 2, py + dy * L + ny * w / 2);
        c.moveTo(px - dx * L - nx * w / 2, py - dy * L - ny * w / 2); c.lineTo(px + dx * L - nx * w / 2, py + dy * L - ny * w / 2);
        c.stroke();
      });
      var t = Math.max(0, Math.min(1, 1 - (py - (cy - R)) / (2 * R)));
      play(Z.Music.noteForT(t * 0.6 + 0.1, H(), 50, 80, 2), { pan: pan(px), vel: 0.5, rough: 0.05, dur: 1.1 });
      Z.Ink.path(function (c) { c.arc(cx, cy, R, 0, Math.PI * 2); }, inkIdx()); // keep the round border
      st.items.push({ x: px, y: py, ms: performance.now() - st.t0 });
      ripple(px, py);
    },

    // Printemps: little rolled-up spirals with a ring around, spreading out like a sunflower
    snail: function () {
      var sf = sizeF(), k = st.n;
      var ga = k * 2.39996, rad = 15 * sf * Math.sqrt(k);
      var x = st.cx + Math.cos(ga) * rad, y = st.cy + Math.sin(ga) * rad, r = 7 * sf, a0 = Math.random() * 6.28;
      Z.Ink.path(function (c) {
        for (var i = 0; i <= 40; i++) {
          var th = i / 40 * Math.PI * 4.2, rr = r * i / 40;
          var qx = x + Math.cos(a0 + th) * rr, qy = y + Math.sin(a0 + th) * rr;
          if (i === 0) c.moveTo(qx, qy); else c.lineTo(qx, qy);
        }
      }, 0);
      Z.Ink.path(function (c) { c.arc(x, y, r + 1.5 * sf, 0, Math.PI * 2); }, inkIdx());
      var base = Z.Music.noteForY(y, Z.Layers.H, H(), 64, 86);
      play(base, { pan: pan(x), vel: 0.45, rough: 0.1, dur: 0.3 });
      play(Z.Music.step(H(), base, 2), { when: 0.09, pan: pan(x), vel: 0.35, rough: 0.1, dur: 0.3 });
      st.items.push({ x: x, y: y, ms: performance.now() - st.t0 });
      ripple(x, y);
      st.n++;
    },

    // Knightsbridge: a checkerboard growing ring by ring
    square: function () {
      var sf = sizeF(), cs = 14 * sf;
      if (!st.cells) {
        st.cells = [];
        for (var ring = 0; ring <= 3; ring++)
          for (var i = -ring; i <= ring; i++)
            for (var j = -ring; j <= ring; j++)
              if (Math.max(Math.abs(i), Math.abs(j)) === ring) st.cells.push([i, j]);
      }
      if (st.n >= st.cells.length) { this.complete(4 * cs); return; }
      var ij = st.cells[st.n], x = st.cx + ij[0] * cs, y = st.cy + ij[1] * cs;
      var filled = ((ij[0] + ij[1]) % 2 + 2) % 2 === 0;
      Z.Ink.path(function (c) { c.rect(x - cs / 2, y - cs / 2, cs, cs); }, 0, filled);
      if (!filled) Z.Ink.path(function (c) { c.rect(x - cs / 2, y - cs / 2, cs, cs); }, inkIdx());
      if (filled) play(Z.Music.chordTone(H(), st.n % 2 ? 2 : 0, 1), { pan: pan(x), vel: 0.45, rough: 0.2, dur: 0.2 });
      else if (st.n % 2 === 0) play(Z.Music.chordTone(H(), 4, 1), { pan: pan(x), vel: 0.25, rough: 0.2, dur: 0.15 });
      st.items.push({ x: x, y: y, ms: performance.now() - st.t0, f: filled });
      if (filled) ripple(x, y);
      st.n++;
    },

    // a growing pattern is complete: a shimmer of light and a soft bell
    complete: function (r) {
      if (!st || st.completed) return;
      st.completed = true;
      var col = Z.Ink.color === Z.INK ? Z.FX.color : Z.Ink.color;
      Z.FX.shimmer(st.cx, st.cy, r, col);
      Z.Audio.play(inst(), Z.Music.chordTone(H(), 4, 2), { vel: 0.22, dur: 1.2 });
      Z.Haptic.buzz([10, 30, 10]);
    },

    update: function (dt) {
      if (!st) return;
      st.t += dt;
      var sf = sizeF(), x = st.cx, y = st.cy;

      if (st.kind === "spirale") {
        var maxR = 170 * sf;
        var r0 = 2 + st.theta * 2.6 * sf;
        if (r0 > maxR) { this.complete(maxR); return; }
        var before = Math.floor(st.theta / (Math.PI / 3));
        st.theta += dt * (5.5 - Math.min(3.5, st.theta * 0.05)); // slows down a little as it grows
        var r = 2 + st.theta * 2.6 * sf;
        var nx = x + Math.cos(st.theta) * r, ny = y + Math.sin(st.theta) * r;
        var px = st.px, py = st.py;
        Z.Ink.path(function (c) { c.moveTo(px, py); c.lineTo(nx, ny); }, inkIdx());
        st.px = nx; st.py = ny;
        var after = Math.floor(st.theta / (Math.PI / 3));
        if (after !== before) {
          // a spiral climbs in small (chromatic) steps
          var base = Z.Music.noteForY(y, Z.Layers.H, H(), 57, 76);
          play(base + (after % 13), { pan: pan(nx), vel: 0.5, rough: 0.3, dur: 0.3 });
          st.items.push({ x: nx, y: ny, ms: performance.now() - st.t0 });
          ripple(nx, ny);
        }
      }

      if (st.kind === "ringe") {
        if (st.n >= 20) { this.complete(8 * sf + 20 * 7 * sf); return; }
        if (st.t < st.n * 0.24) return;
        var k = st.n;
        var rr = 8 * sf + k * 7 * sf;
        var style = k % 3;
        if (style === 0) {
          Z.Ink.path(function (c) { c.arc(x, y, rr, 0, Math.PI * 2); }, inkIdx());
        } else if (style === 1) {
          var dots = Math.max(8, Math.round(rr * 0.55));
          for (var i = 0; i < dots; i++) {
            var a = i / dots * Math.PI * 2;
            (function (dx, dy) {
              Z.Ink.path(function (c) { c.arc(dx, dy, 1.2 * sf, 0, Math.PI * 2); }, 0, true);
            })(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          }
        } else {
          Z.Ink.path(function (c) { c.arc(x, y, rr - 1.5, 0, Math.PI * 2); }, 0);
          Z.Ink.path(function (c) { c.arc(x, y, rr + 1.5, 0, Math.PI * 2); }, 0);
        }
        // falling chord tones, deep and slow
        Z.Audio.play(inst(), Z.Music.chordTone(H(), 9 - k, 1), { pan: pan(x), vel: 0.5, dur: 0.8 });
        st.items.push({ x: x + rr, y: y, ms: performance.now() - st.t0 });
        ripple(x + rr, y);
        st.n++;
      }

      if (st.kind === "geflecht") {
        if (st.n >= 9) { this.complete(110 * sf); return; }
        if (st.t < st.n * 0.38) return;
        this.weaveBand();
        st.n++;
      }
      if (st.kind === "schnecken") {
        if (st.n >= 34) { this.complete(15 * sf * Math.sqrt(34) + 8); return; }
        if (st.t < st.n * 0.2) return;
        this.snail();
      }
      if (st.kind === "schach") {
        if (st.t < st.n * 0.07) return;
        this.square();
      }

      if (st.kind === "bluete") {
        if (st.layer >= 6) { this.complete((4 + 6 * 15 + 36) * sf); return; }
        var count = 6 + st.layer * 2;
        if (st.t < 0.065) return;
        st.t = 0;
        var inner = 4 * sf + st.layer * 15 * sf;
        var outer = inner + (18 + st.layer * 3) * sf;
        var half = (Math.PI / count) * 0.85;
        var a0 = (st.petal / count) * Math.PI * 2 + (st.layer % 2 ? Math.PI / count : 0);
        var ix = x + Math.cos(a0) * inner, iy = y + Math.sin(a0) * inner;
        var ox = x + Math.cos(a0) * outer, oy = y + Math.sin(a0) * outer;
        var mid = (inner + outer) / 2 + 4 * sf;
        var l1x = x + Math.cos(a0 - half) * mid, l1y = y + Math.sin(a0 - half) * mid;
        var l2x = x + Math.cos(a0 + half) * mid, l2y = y + Math.sin(a0 + half) * mid;
        Z.Ink.path(function (c) {
          c.moveTo(ix, iy);
          c.quadraticCurveTo(l1x, l1y, ox, oy);
          c.quadraticCurveTo(l2x, l2y, ix, iy);
        }, inkIdx());
        if (st.layer % 2 === 1) {
          var dx2 = x + Math.cos(a0) * (inner + outer) / 2, dy2 = y + Math.sin(a0) * (inner + outer) / 2;
          Z.Ink.path(function (c) { c.arc(dx2, dy2, 1.3 * sf, 0, Math.PI * 2); }, 0, true);
        }
        play(Z.Music.chordTone(H(), st.petal + st.layer, 1), { pan: pan(ox), vel: 0.45, rough: 0.15, dur: 0.3 });
        if (st.petal === 0) play(Z.Music.chordTone(H(), st.layer, 2), { pan: pan(x), vel: 0.35 });
        st.items.push({ x: ox, y: oy, ms: performance.now() - st.t0 });
        ripple(ox, oy);
        st.petal++;
        if (st.petal >= count) { st.petal = 0; st.layer++; st.t = -0.25; }
      }
    },

    // returns a summary of what was drawn (for the composition mode)
    up: function () {
      if (!st) return null;
      var s = { kind: st.kind, cx: st.cx, cy: st.cy, items: st.items,
        turns: st.theta / (Math.PI * 2), layers: st.layer + (st.petal > 0 ? 1 : 0) };
      st = null;
      return s;
    },
    active: function () { return !!st; }
  };
})();
