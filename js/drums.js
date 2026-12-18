// "Trommeln" tool: tap dots onto the canvas like Zentangle stippling – every dot is a drum hit.
// The height decides the instrument: high up = finger cymbal and shaker, down low = deep drums.
// The handpan in the middle is tuned to the harmony (left = low chord tone, right = high).
// In composition mode the taps are recorded into the loop, in time with the beat.

var Z = window.Z || (window.Z = {});

(function () {
  // from top to bottom
  var ZONES = [
    { id: "zimbel", label: "Zimbel", vel: 0.7, r: 3 },
    { id: "shaker", label: "Shaker", vel: 0.6, r: 2 },
    { id: "rim", label: "Holz", vel: 0.6, r: 3.5 },
    { id: "handpan", label: "Handpan", vel: 0.65, r: 6 },
    { id: "frame", label: "Rahmentrommel", vel: 0.7, r: 5 },
    { id: "tom", label: "Tom", vel: 0.7, r: 6.5 },
    { id: "kick", label: "Tiefe Trommel", vel: 0.85, r: 8 }
  ];

  function sizeF() { return [0.7, 1, 1.45][Z.UI.lineSize]; }

  Z.Drums = {
    ZONES: ZONES,

    zoneAt: function (y) {
      var i = Math.floor(y / Z.Layers.H * ZONES.length);
      return ZONES[Math.max(0, Math.min(ZONES.length - 1, i))];
    },
    // handpan: which chord tone (0..4), from left to right
    toneAt: function (x) { return Math.max(0, Math.min(4, Math.floor(x / Z.Layers.W * 5))); },

    play: function (id, o) {
      if (id === "handpan") {
        Z.Audio.play("handpan", Z.Music.chordTone(o.h, o.n, 1), { when: o.when, vel: o.vel, pan: o.pan });
      } else {
        Z.Audio.perc(id, { when: o.when, vel: o.vel, pan: o.pan });
      }
    },

    // the dot left on the canvas, a little different for each drum
    dot: function (x, y, zone) {
      var r = zone.r * sizeF();
      var I = Z.Ink;
      if (zone.id === "shaker") {
        for (var k = 0; k < 3; k++) {
          (function (a) {
            I.path(function (c) { c.arc(x + Math.cos(a) * r * 1.8, y + Math.sin(a) * r * 1.8, r * 0.6, 0, Math.PI * 2); }, 0, true);
          })(k / 3 * Math.PI * 2 + 0.5);
        }
      } else if (zone.id === "zimbel" || zone.id === "handpan") {
        I.path(function (c) { c.arc(x, y, r, 0, Math.PI * 2); }, 0);
        I.path(function (c) { c.arc(x, y, r * 0.35, 0, Math.PI * 2); }, 0, true);
      } else if (zone.id === "frame") {
        I.path(function (c) { c.arc(x, y, r, 0, Math.PI * 2); }, 0, true);
        I.path(function (c) { c.arc(x, y, r + 3, 0, Math.PI * 2); }, 0);
      } else {
        I.path(function (c) { c.arc(x, y, r, 0, Math.PI * 2); }, 0, true);
      }
    },

    // faint bands with names, only while the drum tool is chosen
    drawGuide: function (ctx, W, H) {
      ctx.save();
      ctx.font = "italic 12px 'Iowan Old Style', 'Palatino Linotype', Georgia, serif";
      ctx.textAlign = "right";
      for (var i = 0; i < ZONES.length; i++) {
        var y0 = i / ZONES.length * H, y1 = (i + 1) / ZONES.length * H;
        if (i > 0) {
          ctx.strokeStyle = "rgba(29,26,36,0.07)";
          ctx.setLineDash([2, 8]);
          ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y0); ctx.stroke();
        }
        ctx.fillStyle = "rgba(29,26,36,0.32)";
        ctx.fillText(ZONES[i].label, W - 14, (y0 + y1) / 2 + 4);
      }
      ctx.restore();
    }
  };
})();
