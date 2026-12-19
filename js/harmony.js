// Colours and their harmonies. Every colour = a mood: a scale for melodies and a chord for the pad.
// Light, warm colours sound bright (major, lydian); dark colours sound jazzy and complex.

var Z = window.Z || (window.Z = {});

(function () {
  Z.ROOT = 50;       // D3: bottom of the pad chords
  Z.MEL_LOW = 62;    // D4: lowest melody note
  Z.MEL_HIGH = 88;   // E6: highest melody note

  Z.PALETTE = [
    { name: "Nebel",       hex: "#F1ECE4", mode: "Offen · Pentatonik", scale: [0, 2, 5, 7, 9],             chord: [0, 7, 14, 19, 26] },
    { name: "Sonnengelb",  hex: "#F6D36B", mode: "Lydisch",          scale: [0, 2, 4, 6, 7, 9, 11],   chord: [0, 7, 16, 18, 23] },
    { name: "Aprikose",    hex: "#F2A46E", mode: "Dur",              scale: [0, 2, 4, 5, 7, 9, 11],   chord: [0, 7, 14, 16, 19] },
    { name: "Rosé",        hex: "#EC9CA8", mode: "Mixolydisch",      scale: [0, 2, 4, 5, 7, 9, 10],   chord: [0, 7, 10, 14, 16] },
    { name: "Glut",        hex: "#D65A4E", mode: "Mixolydisch ♭6 · warm", scale: [0, 2, 4, 5, 7, 8, 10], chord: [0, 7, 14, 16, 22] },
    { name: "Salbei",      hex: "#9CC3A0", mode: "Pentatonik",       scale: [0, 2, 4, 7, 9],          chord: [0, 7, 14, 16, 21] },
    { name: "Türkis",      hex: "#4EADB0", mode: "Dorisch",          scale: [0, 2, 3, 5, 7, 9, 10],   chord: [0, 7, 10, 14, 17] },
    { name: "Himmel",      hex: "#8DB4E4", mode: "Quarten · schwebend", scale: [0, 2, 4, 5, 7, 9],    chord: [0, 5, 10, 14, 19] },
    { name: "Indigo",      hex: "#3E4C90", mode: "Dorisch · m6/9",   scale: [0, 2, 3, 5, 7, 9, 10],   chord: [0, 7, 15, 21, 26] },
    { name: "Pflaume",     hex: "#5E3A70", mode: "Moll-Pentatonik · m9", scale: [0, 2, 3, 5, 7, 10],  chord: [0, 7, 10, 15, 26] },
    { name: "Mitternacht", hex: "#201C2B", mode: "Lydisch-Dominant · Jazz", scale: [0, 2, 4, 6, 7, 9, 10], chord: [0, 10, 16, 18, 21] }
  ];

  // hex -> {h, s, l}
  function hexToHsl(hex) {
    var r = parseInt(hex.substr(1, 2), 16) / 255, g = parseInt(hex.substr(3, 2), 16) / 255, b = parseInt(hex.substr(5, 2), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }
  for (var i = 0; i < Z.PALETTE.length; i++) Z.PALETTE[i].hsl = hexToHsl(Z.PALETTE[i].hex);

  // all notes of a scale between lo and hi (midi numbers)
  function scaleNotes(scale, lo, hi) {
    var out = [];
    for (var oct = -2; oct < 6; oct++) {
      for (var k = 0; k < scale.length; k++) {
        var m = Z.ROOT + oct * 12 + scale[k];
        if (m >= lo && m <= hi) out.push(m);
      }
    }
    return out;
  }

  Z.Music = {
    scaleNotes: scaleNotes,
    // screen height -> note: top of the screen = high, bottom = low
    noteForY: function (y, h, harmonyIndex, lo, hi) {
      return Z.Music.noteForT(1 - y / h, harmonyIndex, lo, hi);
    },
    // t = height between 0 (bottom) and 1 (top) -> note of the harmony's scale.
    // lv (how fast you drew): 0 = slow = every scale note (small steps),
    // 1 = medium = no half-tone steps, 2 = fast = only chord tones (bigger jumps)
    noteForT: function (t, harmonyIndex, lo, hi, lv) {
      var p = Z.PALETTE[harmonyIndex];
      lo = lo || Z.MEL_LOW; hi = hi || Z.MEL_HIGH;
      var notes = scaleNotes(p.scale, lo, hi);
      if (lv === 1) {
        var gapped = [];
        for (var i = 0; i < notes.length; i++) {
          if (gapped.length && notes[i] - gapped[gapped.length - 1] < 2) continue; // skip half-tone neighbours
          gapped.push(notes[i]);
        }
        if (gapped.length >= 4) notes = gapped;
      } else if (lv === 2) {
        var pcs = p.chord.map(function (c) { return ((c % 12) + 12) % 12; });
        var chordNotes = [];
        for (var m = lo; m <= hi; m++) {
          if (pcs.indexOf(((m - Z.ROOT) % 12 + 12) % 12) < 0) continue;
          if (chordNotes.length && m - chordNotes[chordNotes.length - 1] < 3) continue; // at least a minor third apart
          chordNotes.push(m);
        }
        if (chordNotes.length >= 4) notes = chordNotes;
      }
      t = Math.max(0, Math.min(1, t));
      return notes[Math.round(t * (notes.length - 1))];
    },
    // drawing speed (pixels per second) -> lv for noteForT
    speedLevel: function (pxPerSec) { return pxPerSec < 350 ? 0 : pxPerSec < 1000 ? 1 : 2; },
    // n-th note of the scale counted upwards from a start note
    step: function (harmonyIndex, start, n) {
      var notes = scaleNotes(Z.PALETTE[harmonyIndex].scale, 30, 110);
      var idx = 0;
      for (var i = 0; i < notes.length; i++) if (notes[i] <= start) idx = i;
      idx = Math.max(0, Math.min(notes.length - 1, idx + n));
      return notes[idx];
    },
    chordTone: function (harmonyIndex, n, octaveUp) {
      var c = Z.PALETTE[harmonyIndex].chord;
      var k = ((n % c.length) + c.length) % c.length;
      return Z.ROOT + 12 * (octaveUp === undefined ? 1 : octaveUp) + c[k] + 12 * Math.floor(n / c.length);
    }
  };

  // Where on the canvas which colour was painted: decides the harmony under the pen.
  var blobs = [];
  Z.Field = {
    add: function (x, y, r, idx) {
      var last = blobs[blobs.length - 1];
      if (last && last.i === idx && Math.hypot(last.x - x, last.y - y) < r * 0.35) return;
      blobs.push({ x: x, y: y, r: r, i: idx });
      if (blobs.length > 900) blobs.shift();
    },
    at: function (x, y) {
      var w = {}, best = -1, bestW = 0.15;
      for (var k = 0; k < blobs.length; k++) {
        var b = blobs[k];
        var d = Math.hypot(b.x - x, b.y - y);
        if (d >= b.r) continue;
        var v = (1 - d / b.r) * (0.5 + k / blobs.length); // newer paint counts more
        w[b.i] = (w[b.i] || 0) + v;
        if (w[b.i] > bestW) { bestW = w[b.i]; best = b.i; }
      }
      return best;
    },
    count: function () { return blobs.length; },
    dump: function () { return blobs.map(function (b) { return { x: b.x, y: b.y, r: b.r, i: b.i }; }); },
    load: function (arr, sx, sy) {
      sx = sx || 1; sy = sy || 1;
      blobs = (arr || []).map(function (b) { return { x: b.x * sx, y: b.y * sy, r: b.r * Math.min(sx, sy), i: b.i }; });
    },
    // up to n spots where colour idx was painted (spread over the whole area)
    sample: function (idx, n) {
      var mine = blobs.filter(function (b) { return b.i === idx; }), out = [];
      var stepN = Math.max(1, Math.floor(mine.length / n));
      for (var i = 0; i < mine.length && out.length < n; i += stepN) out.push(mine[i]);
      return out;
    },
    truncate: function (n) { blobs.length = Math.min(blobs.length, n); },
    clear: function () { blobs = []; }
  };
})();
