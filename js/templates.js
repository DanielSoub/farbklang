// Start templates: simple Zentangle sheets in black ink (no paint), drawn right away on a fresh canvas.
// Their guiding lines ("strings") become an example melody in composition mode.
// The areas between the lines are closed, so they can be filled with colour afterwards.

var Z = window.Z || (window.Z = {});

(function () {
  // ---------- helpers ----------
  function silently(fn) {
    var p = Z.Audio.play, q = Z.Audio.perc;
    Z.Audio.play = function () {}; Z.Audio.perc = function () {};
    try { fn(); } finally { Z.Audio.play = p; Z.Audio.perc = q; }
  }
  function polyline(pts, size) {
    for (var i = 1; i < pts.length; i++) Z.Ink.line(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, size);
  }
  function wave(W, y0, amp, phase, freq, n) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var x = -4 + (W + 8) * i / n;
      out.push({ x: x, y: y0 + Math.sin(x / W * Math.PI * 2 * freq + phase) * amp });
    }
    return out;
  }
  function circlePts(cx, cy, r, n, a0) {
    var out = [];
    for (var i = 0; i <= n; i++) { var a = (a0 || 0) + i / n * Math.PI * 2; out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }); }
    return out;
  }
  function bezier(p0, p1, p2, p3, n) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      out.push({ x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
                 y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y });
    }
    return out;
  }
  function offset(pts, dy) { return pts.map(function (p) { return { x: p.x, y: p.y + dy }; }); }
  // drag pattern along a path
  function dragPattern(kind, pts) {
    Z.Patterns.down(pts[0].x, pts[0].y, kind);
    for (var i = 1; i < pts.length; i++) Z.Patterns.move(pts[i].x, pts[i].y);
    Z.Patterns.up();
  }
  // hold pattern: let it grow for a while
  function holdPattern(kind, x, y, steps) {
    Z.Patterns.down(x, y, kind);
    for (var i = 0; i < steps; i++) Z.Patterns.update(0.05);
    Z.Patterns.up();
  }
  // a string as a melody: drawn evenly over `sec` seconds (→ half as long in music)
  function melody(pts, sec, lv) {
    // pitch follows the line's own ups and downs, stretched over a singable range
    var lo = Infinity, hi = -Infinity;
    pts.forEach(function (p) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); });
    var span = Math.max(1, hi - lo);
    var n = pts.length, rec = pts.map(function (p, i) {
      return { x: p.x, y: p.y, t: 0.25 + 0.55 * (hi - p.y) / span, c: false, ms: i / (n - 1) * sec * 1000, lv: lv || 0 };
    });
    Z.Compose.fromLine(rec, 0.12, Z.UI.instrument);
  }

  // ---------- the templates ----------
  var T = {
    // three wavy strings across the sheet, each band with its own pattern
    wellen: function (W, H) {
      var s1 = wave(W, H * 0.26, H * 0.05, 0.4, 1.2, 80);
      var s2 = wave(W, H * 0.5, H * 0.06, 2.2, 1.0, 80);
      var s3 = wave(W, H * 0.74, H * 0.05, 4.1, 1.3, 80);
      [s1, s2, s3].forEach(function (s) { polyline(s, 1); });
      dragPattern("blasen", wave(W, H * 0.13, H * 0.03, 1.0, 1.5, 80));
      dragPattern("halbmond", s1);
      dragPattern("perlen", wave(W, H * 0.38, H * 0.05, 1.3, 1.1, 80));
      dragPattern("blitz", wave(W, H * 0.62, H * 0.03, 3.2, 1.1, 80));
      dragPattern("boegen", offset(s3, 3));
      return [[s1, 10, 0], [s2, 10, 1], [s3, 10, 0]];
    },

    // rings and spokes around a blossom
    mandala: function (W, H) {
      var cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.44;
      var r1 = circlePts(cx, cy, R * 0.32, 90), r2 = circlePts(cx, cy, R * 0.64, 120), r3 = circlePts(cx, cy, R * 0.96, 160);
      [r1, r2, r3].forEach(function (s) { polyline(s, 1); });
      for (var k = 0; k < 8; k++) {
        var a = k / 8 * Math.PI * 2;
        Z.Ink.line(cx + Math.cos(a) * R * 0.64, cy + Math.sin(a) * R * 0.64, cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96, 1);
      }
      holdPattern("bluete", cx, cy, 40);
      dragPattern("perlen", circlePts(cx, cy, R * 0.48, 100));
      dragPattern("halbmond", circlePts(cx, cy, R * 0.64, 120, 0.2));
      dragPattern("boegen", circlePts(cx, cy, R * 0.8, 140, 0.1));
      return [[circlePts(cx, cy, R * 0.64, 40, -Math.PI / 2), 11, 0], [circlePts(cx, cy, R * 0.96, 40, Math.PI / 2), 11, 1]];
    },

    // the classic tile: a frame, two crossing strings, a pattern in each area
    kachel: function (W, H) {
      var m = Math.min(W, H) * 0.07, r = m * 0.8;
      Z.Ink.path(function (c) {
        c.moveTo(m + r, m); c.lineTo(W - m - r, m); c.arcTo(W - m, m, W - m, m + r, r);
        c.lineTo(W - m, H - m - r); c.arcTo(W - m, H - m, W - m - r, H - m, r);
        c.lineTo(m + r, H - m); c.arcTo(m, H - m, m, H - m - r, r);
        c.lineTo(m, m + r); c.arcTo(m, m, m + r, m, r);
      }, 2);
      var s1 = bezier({ x: m, y: H * 0.38 }, { x: W * 0.35, y: H * 0.1 }, { x: W * 0.6, y: H * 0.9 }, { x: W - m, y: H * 0.6 }, 90);
      var s2 = bezier({ x: W * 0.38, y: m }, { x: W * 0.15, y: H * 0.45 }, { x: W * 0.85, y: H * 0.5 }, { x: W * 0.6, y: H - m }, 90);
      polyline(s1, 1); polyline(s2, 1);
      dragPattern("blasen", offset(s1, -16));
      dragPattern("halbmond", s2);
      var sz = Math.min(W, H);
      holdPattern("schach", W * 0.8, H * 0.24, 60);
      holdPattern("schnecken", W * 0.17, H * 0.2, 80);
      holdPattern("geflecht", W * 0.24, H * 0.76, 70);
      holdPattern("ringe", W * 0.78, H * 0.78, sz < 500 ? 25 : 40);
      return [[s1, 11, 0], [s2, 11, 1]];
    }
  };

  Z.Templates = {
    list: [
      { id: "wellen", label: "Wellen" },
      { id: "mandala", label: "Mandala" },
      { id: "kachel", label: "Kachel" }
    ],

    apply: function (id) {
      var L = Z.Layers, W = L.W, H = L.H;
      var keep = { sym: Z.Sym.mode, size: Z.UI.lineSize, color: Z.Ink.color };
      Z.Sym.mode = 0;
      Z.UI.lineSize = Math.min(W, H) < 520 ? 0 : 1;
      Z.Ink.color = Z.INK; // always black lines, no paint
      var strings = [];
      silently(function () { strings = T[id](W, H); });
      Z.Sym.mode = keep.sym; Z.UI.lineSize = keep.size; Z.Ink.color = keep.color;
      // the strings become the example melody, one after the other
      if (!Z.Compose.on) Z.UI.setMode("compose");
      Z.Audio.setHarmony(0); // no paint yet: the neutral, open sound of the paper
      Z.Compose.quiet = true;
      // one bar per guide line (they take the colours you paint later, in that order)
      if (Z.Compose.style !== "praezise") strings.forEach(function () { Z.Compose.addAutoSection(); });
      strings.forEach(function (s) { melody(s[0], 6, s[2]); });
      Z.Compose.quiet = false;
      Z.Compose.setPlaying(true);
    }
  };
})();
