// Resting picture: after a while without touching anything, soft light drifts slowly over the
// picture and the menus fade away. Any touch, click or key brings everything back.

var Z = window.Z || (window.Z = {});

(function () {
  var AFTER = 25000;              // ms without input
  var last = performance.now(), a = 0, t = 0;
  var lights = [];

  function pickColors() {
    // the colours that are painted (or a warm default)
    var used = [];
    for (var i = 0; i < Z.PALETTE.length; i++) if (Z.Field.sample(i, 1).length) used.push(Z.PALETTE[i].hex);
    if (!used.length) used = ["#F6D36B", "#EC9CA8", "#8DB4E4"];
    lights = [];
    for (var k = 0; k < 3; k++) {
      lights.push({ color: used[k % used.length], px: Math.random() * 6.28, py: Math.random() * 6.28,
        sx: 0.05 + Math.random() * 0.05, sy: 0.04 + Math.random() * 0.05, r: 0.35 + Math.random() * 0.2 });
    }
  }

  Z.Idle = {
    on: false,
    ping: function () {
      last = performance.now();
      if (this.on) { this.on = false; document.body.classList.remove("idle"); }
    },
    update: function (dt) {
      var quiet = performance.now() - last > AFTER;
      var blocked = !document.getElementById("intro").classList.contains("hidden") ||
        !document.getElementById("startPanel").classList.contains("hidden");
      if (quiet && !blocked && !this.on) { this.on = true; pickColors(); document.body.classList.add("idle"); }
      a += ((this.on ? 1 : 0) - a) * Math.min(1, dt * (this.on ? 0.4 : 3));
      t += dt;
    },
    draw: function (ctx, W, H) {
      if (a < 0.01 || !lights.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "soft-light";
      for (var i = 0; i < lights.length; i++) {
        var L = lights[i];
        var x = W * (0.5 + 0.38 * Math.sin(t * L.sx + L.px)), y = H * (0.5 + 0.34 * Math.cos(t * L.sy + L.py));
        var r = Math.max(W, H) * L.r;
        var g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, L.color); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 0.55 * a;
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.restore();
    }
  };

  ["pointerdown", "pointermove", "keydown", "wheel"].forEach(function (ev) {
    window.addEventListener(ev, function () { Z.Idle.ping(); }, { passive: true, capture: true });
  });
})();
