// Light effects on top of the picture: ripples where notes sound, and slowly floating dust motes.

var Z = window.Z || (window.Z = {});

(function () {
  var ripples = [];
  var sparks = [];  // little rewards: sparkles, shimmer
  var bloomA = 0, bloomColor = "#ffe6b0";
  var glows = [];   // soft light where a note sounds, and a trail along the melody
  var areas = [];   // the colour areas of the bars that are playing, breathing softly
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

    // a burst of little sparkles (an area filled, a pattern finished)
    sparkle: function (x, y, color, n) {
      n = n || 16;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 90;
        sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: 1, r: 1.5 + Math.random() * 2.5, color: color || "#ffe6b0", speed: 0.7 + Math.random() * 0.5 });
      }
      if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
    },
    // a ring of light that shimmers around a finished pattern
    shimmer: function (x, y, r, color) {
      for (var i = 0; i < 24; i++) {
        var a = i / 24 * Math.PI * 2;
        sparks.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * 18, vy: Math.sin(a) * 18, life: 1, r: 2.2, color: color || "#ffe6b0", speed: 0.55, delay: i * 0.02 });
      }
    },
    // the whole picture glows warmly for a moment (the piece played through once)
    bloom: function (color) { bloomA = 1; bloomColor = color || "#ffe6b0"; },

    // a soft coloured light where a note of the piece is sounding
    glow: function (x, y, color, s) {
      if (glows.length > 160) glows.shift();
      glows.push({ x: x, y: y, color: color || this.color, s: s || 1, life: 1, speed: 1.4 });
    },
    // a soft stroke of light from the previous note to this one (traces the melody)
    trail: function (x0, y0, x1, y1, color) {
      if (glows.length > 160) glows.shift();
      glows.push({ x: x1, y: y1, x0: x0, y0: y0, color: color || this.color, life: 1, speed: 1.1, line: true });
    },
    // the area of a colour lights up very gently
    area: function (x, y, r, color) {
      if (areas.length > 60) areas.shift();
      areas.push({ x: x, y: y, r: r, color: color, life: 1 });
    },

    update: function (dt) {
      for (var sk = sparks.length - 1; sk >= 0; sk--) {
        var p = sparks[sk];
        if (p.delay > 0) { p.delay -= dt; continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy = p.vy * 0.96 + 12 * dt;
        p.life -= dt * p.speed;
        if (p.life <= 0) sparks.splice(sk, 1);
      }
      bloomA = Math.max(0, bloomA - dt * 0.45);
      for (var g = glows.length - 1; g >= 0; g--) { glows[g].life -= dt * glows[g].speed; if (glows[g].life <= 0) glows.splice(g, 1); }
      for (var a = areas.length - 1; a >= 0; a--) { areas[a].life -= dt * 0.7; if (areas[a].life <= 0) areas.splice(a, 1); }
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
      // colour areas breathing (very subtle)
      for (var a = 0; a < areas.length; a++) {
        var ar = areas[a], e = Math.sin(ar.life * Math.PI); // fade in and out
        var gr = ctx.createRadialGradient(ar.x, ar.y, 0, ar.x, ar.y, ar.r);
        gr.addColorStop(0, ar.color); gr.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 0.13 * e;
        ctx.fillStyle = gr;
        ctx.fillRect(ar.x - ar.r, ar.y - ar.r, ar.r * 2, ar.r * 2);
      }
      // the melody lighting up along the drawing
      ctx.lineCap = "round";
      for (var gi = 0; gi < glows.length; gi++) {
        var gl = glows[gi];
        if (gl.line) {
          ctx.globalAlpha = 0.28 * gl.life;
          ctx.strokeStyle = gl.color;
          ctx.lineWidth = 7;
          ctx.beginPath(); ctx.moveTo(gl.x0, gl.y0); ctx.lineTo(gl.x, gl.y); ctx.stroke();
        } else {
          var rr = 26 * gl.s;
          var gg = ctx.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, rr);
          gg.addColorStop(0, gl.color); gg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.globalAlpha = 0.32 * gl.life;
          ctx.fillStyle = gg;
          ctx.fillRect(gl.x - rr, gl.y - rr, rr * 2, rr * 2);
        }
      }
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
      // sparkles
      for (var sp = 0; sp < sparks.length; sp++) {
        var q = sparks[sp];
        if (q.delay > 0) continue;
        ctx.globalAlpha = Math.max(0, q.life) * 0.9;
        ctx.fillStyle = q.color;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (0.6 + q.life * 0.6), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = Math.max(0, q.life) * 0.35;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 3, 0, Math.PI * 2); ctx.fill();
      }
      if (bloomA > 0.01) {
        var Wd = Z.Layers.W, Hd = Z.Layers.H, R = Math.max(Wd, Hd) * 0.8;
        var bg = ctx.createRadialGradient(Wd / 2, Hd / 2, 0, Wd / 2, Hd / 2, R);
        bg.addColorStop(0, bloomColor); bg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 0.22 * Math.sin(bloomA * Math.PI);
        ctx.fillStyle = bg; ctx.fillRect(0, 0, Wd, Hd);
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

    reset: function () { ripples = []; glows = []; areas = []; sparks = []; initMotes(); }
  };
})();

// Gentle vibration on phones (notes, snapping, filling, drumming). Only for touch input.
Z.Haptic = {
  touch: false,
  last: 0,
  buzz: function (pattern) {
    if (!this.touch || !navigator.vibrate) return;
    var now = performance.now();
    if (now - this.last < 45) return;
    this.last = now;
    try { navigator.vibrate(pattern); } catch (e) {}
  }
};
