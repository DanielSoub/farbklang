// Light effects on top of the picture: ripples where notes sound, and slowly floating dust motes.

var Z = window.Z || (window.Z = {});

(function () {
  var ripples = [];
  var motes = [];

  function initMotes() {
    motes = [];
    for (var i = 0; i < 28; i++) {
      motes.push({ x: Math.random() * Z.Layers.W, y: Math.random() * Z.Layers.H, r: 1 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 8, vy: -3 - Math.random() * 8, p: Math.random() * 6.28 });
    }
  }

  Z.FX = {
    color: "#f6d36b",

    ripple: function (x, y, strength, color) {
      if (ripples.length > 220) ripples.shift();
      ripples.push({ x: x, y: y, life: 1, s: strength || 1, color: color || this.color });
    },

    update: function (dt) {
      if (!motes.length) initMotes();
      for (var i = ripples.length - 1; i >= 0; i--) {
        ripples[i].life -= dt * 0.9;
        if (ripples[i].life <= 0) ripples.splice(i, 1);
      }
      var W = Z.Layers.W, H = Z.Layers.H;
      for (var k = 0; k < motes.length; k++) {
        var m = motes[k];
        m.p += dt;
        m.x += (m.vx + Math.sin(m.p * 0.7) * 6) * dt;
        m.y += m.vy * dt;
        if (m.y < -10) { m.y = H + 10; m.x = Math.random() * W; }
        if (m.x < -10) m.x = W + 10;
        if (m.x > W + 10) m.x = -10;
      }
    },

    draw: function (ctx) {
      ctx.save();
      for (var i = 0; i < ripples.length; i++) {
        var r = ripples[i];
        var t = 1 - r.life;
        var rad = 6 + t * 46 * r.s;
        ctx.globalAlpha = r.life * 0.55 * r.s;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2 * r.life + 0.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = r.life * 0.25 * r.s;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter";
      for (var k = 0; k < motes.length; k++) {
        var m = motes[k];
        ctx.globalAlpha = 0.18 + Math.sin(m.p * 1.3) * 0.1;
        ctx.fillStyle = "#ffe6b0";
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    reset: function () { ripples = []; initMotes(); }
  };
})();
