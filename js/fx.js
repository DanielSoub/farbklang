// Light effects on top of the picture: ripples where notes sound, and slowly floating dust motes.

var Z = window.Z || (window.Z = {});

(function () {
  var ripples = [];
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

    reset: function () { ripples = []; glows = []; areas = []; initMotes(); }
  };
})();
