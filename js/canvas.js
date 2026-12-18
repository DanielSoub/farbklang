// The canvas: paper, a colour layer (soft gradients) and an ink layer (black lines).
// Also symmetry (mirror / mandala) and undo.

var Z = window.Z || (window.Z = {});

(function () {
  var L = {
    W: 0, H: 0, dpr: 1,
    main: null, ctx: null,
    color: null, colorCtx: null,
    ink: null, inkCtx: null,
    grain: null
  };

  // symmetry modes
  Z.SYM_MODES = [
    { n: 1, m: false, label: "Spiegel aus" },
    { n: 1, m: true, label: "Spiegel" },
    { n: 6, m: true, label: "Mandala 6" },
    { n: 8, m: true, label: "Mandala 8" }
  ];
  Z.Sym = { mode: 0 };

  function symList() { return Z.SYM_MODES[Z.Sym.mode]; }

  // all mirrored copies of a point (first one = the original)
  Z.Sym.points = function (x, y) {
    var s = symList(), cx = L.W / 2, cy = L.H / 2, out = [];
    for (var k = 0; k < s.n; k++) {
      var a = (k / s.n) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      var dx = x - cx, dy = y - cy;
      out.push({ x: cx + dx * c - dy * sn, y: cy + dx * sn + dy * c });
      if (s.m) out.push({ x: cx + (-dx) * c - dy * sn, y: cy + (-dx) * sn + dy * c });
    }
    return out;
  };

  // run fn(ctx) once per mirrored copy, with the matching transform
  L.eachSym = function (ctx, fn) {
    var s = symList(), cx = L.W / 2, cy = L.H / 2;
    for (var k = 0; k < s.n; k++) {
      for (var mi = 0; mi < (s.m ? 2 : 1); mi++) {
        ctx.save();
        ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
        ctx.translate(cx, cy);
        ctx.rotate((k / s.n) * Math.PI * 2);
        if (mi === 1) ctx.scale(-1, 1);
        ctx.translate(-cx, -cy);
        fn(ctx);
        ctx.restore();
      }
    }
  };

  function makeLayer(w, h, old) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    if (old) c.getContext("2d").drawImage(old, 0, 0, w, h);
    return c;
  }

  function makeGrain() {
    var c = document.createElement("canvas");
    c.width = c.height = 256;
    var g = c.getContext("2d");
    for (var i = 0; i < 2600; i++) {
      var dark = Math.random() < 0.6;
      g.fillStyle = dark ? "rgba(60,45,30," + (Math.random() * 0.06) + ")" : "rgba(255,255,255," + (Math.random() * 0.12) + ")";
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
    }
    // a few paper fibres
    g.lineWidth = 0.6;
    for (var f = 0; f < 40; f++) {
      g.strokeStyle = "rgba(90,70,50," + (0.02 + Math.random() * 0.04) + ")";
      var x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 6.28, len = 4 + Math.random() * 14;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + 0.6) * len / 2, y + Math.sin(a + 0.6) * len / 2, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    return c;
  }

  L.init = function (canvas) {
    L.main = canvas;
    L.ctx = canvas.getContext("2d");
    L.grain = makeGrain();
    L.resize();
    window.addEventListener("resize", L.resize);
  };

  L.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth, H = window.innerHeight;
    L.dpr = dpr; L.W = W; L.H = H;
    L.main.width = Math.round(W * dpr); L.main.height = Math.round(H * dpr);
    L.main.style.width = W + "px"; L.main.style.height = H + "px";
    L.color = makeLayer(L.main.width, L.main.height, L.color);
    L.ink = makeLayer(L.main.width, L.main.height, L.ink);
    L.colorCtx = L.color.getContext("2d");
    L.inkCtx = L.ink.getContext("2d");
    L.grainPattern = L.ctx.createPattern(L.grain, "repeat");
  };

  // ---------- undo ----------
  var history = [];
  L.snapshot = function () {
    Z.Fill.flush();
    history.push({ color: makeLayer(L.color.width, L.color.height, L.color), ink: makeLayer(L.ink.width, L.ink.height, L.ink),
      field: Z.Field.count(), comp: Z.Compose.save(), log: Z.FreeLog ? Z.FreeLog.save() : [] });
    if (history.length > 15) history.shift();
  };
  L.undo = function () {
    var h = history.pop();
    if (!h) return false;
    Z.Fill.clear();
    Z.Compose.restore(h.comp);
    if (Z.FreeLog) Z.FreeLog.restore(h.log);
    L.colorCtx.setTransform(1, 0, 0, 1, 0, 0);
    L.inkCtx.setTransform(1, 0, 0, 1, 0, 0);
    L.colorCtx.clearRect(0, 0, L.color.width, L.color.height);
    L.inkCtx.clearRect(0, 0, L.ink.width, L.ink.height);
    L.colorCtx.drawImage(h.color, 0, 0, L.color.width, L.color.height);
    L.inkCtx.drawImage(h.ink, 0, 0, L.ink.width, L.ink.height);
    Z.Field.truncate(h.field);
    return true;
  };
  L.clear = function () {
    L.snapshot();
    L.colorCtx.setTransform(1, 0, 0, 1, 0, 0);
    L.inkCtx.setTransform(1, 0, 0, 1, 0, 0);
    L.colorCtx.clearRect(0, 0, L.color.width, L.color.height);
    L.inkCtx.clearRect(0, 0, L.ink.width, L.ink.height);
    Z.Field.clear();
    if (Z.FreeLog) Z.FreeLog.clear();
    Z.Fill.clear();
    Z.Compose.clear();
  };

  // ---------- drawing the whole picture ----------
  L.composeTo = function (ctx, w, h, tint) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#f5f0e7";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(L.color, 0, 0, w, h);
    Z.Fill.drawPending(ctx, w, h);
    ctx.fillStyle = ctx === L.ctx ? L.grainPattern : ctx.createPattern(L.grain, "repeat");
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(L.ink, 0, 0, w, h);
    // soft vignette, tinted with the current harmony colour
    var g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, tint || "rgba(60,40,30,0.18)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };

  L.exportPNG = function () {
    var c = document.createElement("canvas");
    c.width = L.main.width; c.height = L.main.height;
    L.composeTo(c.getContext("2d"), c.width, c.height);
    return c.toDataURL("image/png");
  };

  Z.Layers = L;
})();
