// Brushes: soft watercolour-like colour gradients (optionally wet, mixing with what's there)
// and calligraphic ink lines in any colour.

var Z = window.Z || (window.Z = {});

(function () {
  function hsla(h, s, l, a) {
    return "hsla(" + h.toFixed(1) + "," + s.toFixed(1) + "%," + l.toFixed(1) + "%," + a.toFixed(3) + ")";
  }

  // ---------- colour ----------
  var bleeds = []; // stamps that "bloom" a little later, like wet paint spreading
  var washes = []; // "let it run": a blurred copy fading in over the picture
  var smudge = document.createElement("canvas");

  function stamp(x, y, R, c, alpha) {
    Z.Layers.eachSym(Z.Layers.colorCtx, function (ctx) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, hsla(c.h, c.s, c.l, alpha));
      g.addColorStop(0.45, hsla(c.h, c.s, c.l, alpha * 0.65));
      g.addColorStop(1, hsla(c.h, c.s, c.l, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // wet paint: pick up the colour at (px,py) and smear it to (x,y)
  function smear(px, py, x, y, R, strength) {
    var L = Z.Layers, d = L.dpr;
    var S = Math.ceil(R * 2 * d);
    if (smudge.width !== S) { smudge.width = S; smudge.height = S; }
    var s = smudge.getContext("2d");
    s.globalCompositeOperation = "copy";
    // copy the source area (clipped to the canvas)
    var sx = Math.round((px - R) * d), sy = Math.round((py - R) * d);
    var cx0 = Math.max(0, sx), cy0 = Math.max(0, sy);
    var cx1 = Math.min(L.color.width, sx + S), cy1 = Math.min(L.color.height, sy + S);
    if (cx1 <= cx0 || cy1 <= cy0) return;
    s.clearRect(0, 0, S, S);
    s.globalCompositeOperation = "source-over";
    s.drawImage(L.color, cx0, cy0, cx1 - cx0, cy1 - cy0, cx0 - sx, cy0 - sy, cx1 - cx0, cy1 - cy0);
    // soft round mask
    s.globalCompositeOperation = "destination-in";
    var g = s.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(0.5, "rgba(0,0,0,0.6)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    s.fillStyle = g;
    s.fillRect(0, 0, S, S);
    var c = L.colorCtx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = strength;
    c.drawImage(smudge, Math.round((x - R) * d), Math.round((y - R) * d));
    c.restore();
  }

  // opacity ("Deckkraft"): k scales every dab. One stroke then covers about 1 % … 70 %,
  // so a little transparency always stays.
  var K_MIN = 0.006, K_MAX = 0.64;
  Z.ColorBrush = {
    sizes: [0.08, 0.14, 0.22],
    wet: false,
    level: 1,       // slider position 0..1 (1 = as strong as it gets = the old look)
    k: K_MAX,
    setLevel: function (v) { this.level = Math.max(0, Math.min(1, v)); this.k = K_MIN * Math.pow(K_MAX / K_MIN, this.level); },
    // how opaque one stroke is (0..1)
    opacity: function () { return 1 - Math.pow(1 - 0.12 * this.k, 15); },
    radius: function (sizeIdx) {
      return Math.min(Z.Layers.W, Z.Layers.H) * this.sizes[sizeIdx] + 30;
    },
    // paint a dab of colour index idx at (x, y); (px, py) = previous dab (for wet mixing)
    dab: function (x, y, R, idx, px, py) {
      var base = Z.PALETTE[idx].hsl;
      // tiny random shifts of hue and lightness make the gradient feel alive
      var c = { h: base.h + (Math.random() - 0.5) * 10, s: Math.min(100, base.s + 8), l: Math.max(4, Math.min(97, base.l + (Math.random() - 0.5) * 7)) };
      var jx = (Math.random() - 0.5) * R * 0.25, jy = (Math.random() - 0.5) * R * 0.25;
      if (this.wet && px !== undefined) {
        var a = Z.Sym.points(px, py), b = Z.Sym.points(x, y);
        for (var k = 0; k < a.length; k++) smear(a[k].x, a[k].y, b[k].x, b[k].y, R * 0.9, 0.5);
        stamp(x + jx, y + jy, R * (0.85 + Math.random() * 0.3), c, (idx === 0 ? 0.08 : 0.06) * this.k);
      } else {
        stamp(x + jx, y + jy, R * (0.85 + Math.random() * 0.3), c, (idx === 0 ? 0.15 : 0.12) * this.k);
        bleeds.push({ x: x + jx * 2, y: y + jy * 2, R: R * (1.3 + Math.random() * 0.4), c: c, t: 0.25 + Math.random() * 0.8, a: 0.035 * this.k });
      }
      var pts = Z.Sym.points(x, y);
      for (var i = 0; i < pts.length; i++) Z.Field.add(pts[i].x, pts[i].y, R, idx);
    },

    // let all colours run into each other a little (like water on a real canvas)
    runAll: function () {
      var L = Z.Layers;
      var small = document.createElement("canvas");
      small.width = Math.max(8, Math.round(L.color.width / 14));
      small.height = Math.max(8, Math.round(L.color.height / 14));
      var sc = small.getContext("2d");
      sc.imageSmoothingQuality = "high";
      sc.drawImage(L.color, 0, 0, small.width, small.height);
      var blur = document.createElement("canvas");
      blur.width = L.color.width; blur.height = L.color.height;
      var bc = blur.getContext("2d");
      bc.imageSmoothingQuality = "high";
      bc.drawImage(small, 0, 0, blur.width, blur.height);
      washes.push({ canvas: blur, steps: 10 });
    },

    update: function (dt) {
      for (var i = bleeds.length - 1; i >= 0; i--) {
        var b = bleeds[i];
        b.t -= dt;
        if (b.t <= 0) {
          stamp(b.x, b.y, b.R, b.c, b.a);
          bleeds.splice(i, 1);
        }
      }
      // fade the blurred copy in, a bit every frame
      for (var w = washes.length - 1; w >= 0; w--) {
        var c = Z.Layers.colorCtx;
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 0.09;
        c.drawImage(washes[w].canvas, 0, 0, Z.Layers.color.width, Z.Layers.color.height);
        c.restore();
        if (--washes[w].steps <= 0) washes.splice(w, 1);
      }
    },
    clearPending: function () { bleeds = []; washes = []; }
  };

  // ---------- ink ----------
  Z.INK = "#1d1a24";
  Z.InkSizes = [1.3, 2.1, 3.3];

  var pts = [], lastW = 0, size = 2;

  function seg(a, ctrl, b, w) {
    var col = Z.Ink.color;
    Z.Layers.eachSym(Z.Layers.inkCtx, function (ctx) {
      ctx.strokeStyle = col;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y);
      ctx.stroke();
    });
  }

  Z.Ink = {
    color: Z.INK,

    // ink colour: -1 = black ink, otherwise a palette colour
    colorFor: function (idx) {
      if (idx < 0) return Z.INK;
      var c = Z.PALETTE[idx].hsl;
      // a little deeper than the paint, so lines stay visible
      return hsla(c.h, Math.min(100, c.s + 10), idx === 0 ? 97 : Math.max(12, c.l - 8), 1);
    },

    // free-hand line
    begin: function (x, y, sizeIdx) {
      size = Z.InkSizes[sizeIdx];
      pts = [{ x: x, y: y, t: performance.now() }];
      lastW = size;
      seg({ x: x, y: y }, { x: x, y: y }, { x: x + 0.01, y: y }, size);
    },
    // returns true if the point was used
    move: function (x, y) {
      var last = pts[pts.length - 1];
      var d = Math.hypot(x - last.x, y - last.y);
      if (d < 2.5) return false;
      var now = performance.now();
      var speed = d / Math.max(1, now - last.t) * 1000; // px per second
      var w = size * Math.max(0.55, Math.min(1.5, 1.6 - speed / 1400));
      w = lastW * 0.75 + w * 0.25;
      pts.push({ x: x, y: y, t: now });
      var n = pts.length;
      if (n >= 3) {
        var p0 = pts[n - 3], p1 = pts[n - 2], p2 = pts[n - 1];
        seg({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }, p1, { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, w);
      } else {
        seg(last, last, { x: x, y: y }, w);
      }
      lastW = w;
      if (pts.length > 4) pts.shift();
      return true;
    },
    // finish a free-hand line: draw the last little piece up to the finger
    // (the smoothing only reaches the middle of the last two points)
    finish: function () {
      var n = pts.length;
      if (n < 3) return;
      var p1 = pts[n - 2], p2 = pts[n - 1];
      seg({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, { x: (p1.x * 0.25 + p2.x * 0.75), y: (p1.y * 0.25 + p2.y * 0.75) }, p2, lastW);
    },
    // straight piece of line from a to b
    line: function (ax, ay, bx, by, sizeIdx) {
      var w = Z.InkSizes[sizeIdx];
      seg({ x: ax, y: ay }, { x: (ax + bx) / 2, y: (ay + by) / 2 }, { x: bx, y: by }, w);
    },
    // draw any path (used by patterns); build(ctx) creates the path
    path: function (build, sizeIdx, fill) {
      var w = Z.InkSizes[sizeIdx];
      var col = Z.Ink.color;
      Z.Layers.eachSym(Z.Layers.inkCtx, function (ctx) {
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = w;
        ctx.beginPath();
        build(ctx);
        if (fill) ctx.fill(); else ctx.stroke();
      });
    }
  };
})();
