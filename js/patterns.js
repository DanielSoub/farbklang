// Zentangle patterns. Drag patterns (pearls, arches) follow your finger;
// tap patterns (spiral, blossom, rings) grow from where you touch, as long as you hold.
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
  }

  Z.Patterns = {
    kinds: [
      { id: "perlen", label: "Perlen" },
      { id: "boegen", label: "Bögen" },
      { id: "spirale", label: "Spirale" },
      { id: "bluete", label: "Blüte" },
      { id: "ringe", label: "Ringe" }
    ],

    down: function (x, y, kind) {
      st = { kind: kind, cx: x, cy: y, lx: x, ly: y, acc: 0, n: 0, t: 0, theta: 0, layer: 0, petal: 0, lastNote: 0, items: [], t0: performance.now() };
      if (kind === "perlen") this.pearl(x, y);
      if (kind === "spirale") { st.px = x; st.py = y; }
    },

    move: function (x, y) {
      if (!st) return;
      if (st.kind !== "perlen" && st.kind !== "boegen") return;
      var sf = sizeF();
      var spacing = (st.kind === "perlen" ? 15 : 22) * sf;
      var dx = x - st.lx, dy = y - st.ly, d = Math.hypot(dx, dy);
      while (d >= spacing) {
        var nx = st.lx + dx / d * spacing, ny = st.ly + dy / d * spacing;
        if (st.kind === "perlen") this.pearl(nx, ny);
        else this.arch(st.lx, st.ly, nx, ny);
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

    update: function (dt) {
      if (!st) return;
      st.t += dt;
      var sf = sizeF(), x = st.cx, y = st.cy;

      if (st.kind === "spirale") {
        var maxR = 170 * sf;
        var r0 = 2 + st.theta * 2.6 * sf;
        if (r0 > maxR) return;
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
        if (st.n >= 20) return;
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

      if (st.kind === "bluete") {
        if (st.layer >= 6) return;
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
