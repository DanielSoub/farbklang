// "Trommeln" tool: tap dots onto the canvas like Zentangle stippling – every dot is a drum hit.
// You choose the kind of dot in the bar below; each kind of dot is its own drum.
// The handpan is tuned to the harmony: high up = high note, down low = low note.
// In composition mode the taps are recorded into the loop, in time with the beat.

var Z = window.Z || (window.Z = {});

(function () {
  // icon: a small SVG of the dot, so you see what you will draw
  var KINDS = [
    { id: "kick", label: "Tiefe Trommel", vel: 0.85, r: 8,
      icon: '<circle cx="12" cy="12" r="7" fill="currentColor"/>' },
    { id: "tom", label: "Tom", vel: 0.7, r: 6,
      icon: '<circle cx="12" cy="12" r="5" fill="currentColor"/>' },
    { id: "frame", label: "Rahmen00ADtrommel", vel: 0.7, r: 4.5,
      icon: '<circle cx="12" cy="12" r="3.6" fill="currentColor"/><circle cx="12" cy="12" r="7"/>' },
    { id: "handpan", label: "Handpan", vel: 0.65, r: 7,
      icon: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>' },
    { id: "rim", label: "Holz", vel: 0.6, r: 2.6,
      icon: '<circle cx="12" cy="12" r="2.4" fill="currentColor"/>' },
    { id: "brush", label: "Besen", vel: 0.8, r: 7,
      icon: '<path d="M5 15c4-5 9-6 14-6"/><path d="M6 17.5c4-4 8-5 12-5" opacity=".5"/>' },
    { id: "shaker", label: "Shaker", vel: 0.6, r: 1.6,
      icon: '<circle cx="8" cy="10" r="1.7" fill="currentColor"/><circle cx="15" cy="8.5" r="1.7" fill="currentColor"/><circle cx="12.5" cy="15" r="1.7" fill="currentColor"/>' },
    { id: "zimbel", label: "Zimbel", vel: 0.7, r: 3,
      icon: '<circle cx="12" cy="12" r="3.5"/><path d="M12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20"/>' }
  ];

  function sizeF() { return [0.7, 1, 1.45][Z.UI.lineSize]; }

  Z.Drums = {
    KINDS: KINDS,

    get: function (id) {
      for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i];
      return KINDS[0];
    },
    // handpan: which chord tone (0..4) – high up = high note
    toneAt: function (y) { return Math.max(0, Math.min(4, 4 - Math.floor(y / Z.Layers.H * 5))); },

    play: function (id, o) {
      if (id === "handpan") {
        Z.Audio.play("handpan", Z.Music.chordTone(o.h, o.n, 1), { when: o.when, vel: o.vel, pan: o.pan });
      } else {
        Z.Audio.perc(id, { when: o.when, vel: o.vel, pan: o.pan });
      }
    },

    // the dot left on the canvas, looks like the icon
    dot: function (x, y, kind) {
      var r = kind.r * sizeF(), id = kind.id;
      var I = Z.Ink;
      function disc(cx, cy, rr) { I.path(function (c) { c.arc(cx, cy, rr, 0, Math.PI * 2); }, 0, true); }
      function ring(cx, cy, rr, w) { I.path(function (c) { c.arc(cx, cy, rr, 0, Math.PI * 2); }, w || 0); }
      if (id === "shaker") {
        var a0 = Math.random() * 6.28;
        for (var k = 0; k < 3; k++) disc(x + Math.cos(a0 + k * 2.1) * r * 2.6, y + Math.sin(a0 + k * 2.1) * r * 2.6, r);
      } else if (id === "frame") {
        disc(x, y, r); ring(x, y, r * 1.9);
      } else if (id === "handpan") {
        ring(x, y, r, 1); disc(x, y, r * 0.35);
      } else if (id === "zimbel") {
        ring(x, y, r);
        I.path(function (c) {
          for (var q = 0; q < 4; q++) {
            var a = q * Math.PI / 2;
            c.moveTo(x + Math.cos(a) * r * 1.8, y + Math.sin(a) * r * 1.8);
            c.lineTo(x + Math.cos(a) * r * 2.6, y + Math.sin(a) * r * 2.6);
          }
        }, 0);
      } else if (id === "brush") {
        I.path(function (c) { c.moveTo(x - r, y + r * 0.4); c.quadraticCurveTo(x, y - r * 0.5, x + r, y - r * 0.3); }, 1);
        I.path(function (c) { c.moveTo(x - r * 0.8, y + r * 0.8); c.quadraticCurveTo(x, y + r * 0.1, x + r * 0.8, y + r * 0.2); }, 0);
      } else {
        disc(x, y, r);
      }
    }
  };
})();
