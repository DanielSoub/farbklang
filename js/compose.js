// Composition mode: what you draw becomes a looping piece of music.
// - every NEW colour adds 2 bars with that colour's harmony (the chord progression)
// - every line / straight line / pattern adds a melody. Drawing time becomes music time,
//   at half the length: 1 second of drawing = 0.5 seconds of melody, snapped to the beat.
// - drawn over a colour, a melody plays in the bars of that colour (a new section of that colour
//   if its bars are taken); on empty paper melodies are placed one after the other (the piece grows).
// - there is always music: bars without their own melody loop what was drawn so far.
// - when the piece is full (16 bars): drawing in a colour adds a harmonic second voice to the
//   melody there, and after that (or on empty paper) it varies the existing melody.
// - filled areas add a soft percussion pattern; the drum tool records taps into the loop.
// One section = 2 bars of 4/4 = 32 sixteenth steps.

var Z = window.Z || (window.Z = {});

(function () {
  var STEPS = 16, MAX_LEN = 64, COMPRESS = 2, MAX_REST = 8; // one section = one bar
  function maxBars() { return C.style === "praezise" ? 16 : 8; }
  var sections = [], tracks = [], perc = [], taps = [];
  var cursor = 0, layer = 0, nextId = 1, varyNext = 0;
  var chosen = [];  // paint colours in the order they were first chosen
  var spans = [];   // per section: the part of the 2 bars that has its own melody {A, E} or null
  var step = 0, nextTime = 0, timer = null, queue = [], shown = 0, lastSched = null;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function H() { return Z.Layers.H; }
  function W() { return Z.Layers.W; }
  function tOf(y) { return 1 - y / H(); }
  function panOf(x) { return (x / W()) * 1.4 - 0.7; }

  // drawing milliseconds -> sixteenth steps (drawing time is halved)
  function msToSteps(ms) { return ms / 1000 / COMPRESS / C.stepDur(); }

  // timed drawing points -> events on a grid (1 = sixteenths, 2 = eighths, 4 = quarters).
  // mk(point, n) returns the event; only one event per grid slot.
  function timed(items, grid, mk) {
    if (!items.length) return [];
    // pauses while drawing become rests, but never longer than 2 beats (8 steps)
    var pos = [], shift = 0, prev = null;
    for (var j = 0; j < items.length; j++) {
      var p = msToSteps(items[j].ms || 0) - shift;
      if (prev !== null && p - prev > MAX_REST) { shift += p - prev - MAX_REST; p = prev + MAX_REST; }
      pos.push(p);
      prev = p;
    }
    var raw = pos[pos.length - 1] + grid;
    var scale = raw > MAX_LEN ? MAX_LEN / raw : 1;  // very long drawings get squeezed into 4 bars
    var used = {}, ev = [], n = 0;
    for (var i = 0; i < items.length; i++) {
      var s = Math.round(pos[i] * scale / grid) * grid;
      s = Math.min(s, MAX_LEN - grid);
      if (used[s]) continue;
      used[s] = true;
      var e = mk(items[i], n++);
      if (!e) continue;
      e.s = s;
      ev.push(e);
    }
    return ev;
  }

  function trackLen(tr) {
    var len = 4;
    for (var i = 0; i < tr.events.length; i++) len = Math.max(len, tr.events[i].s + Math.max(1, Math.ceil(tr.events[i].d)));
    return Math.min(MAX_LEN, Math.ceil(len / 4) * 4);
  }

  // which colour is under each note? -> parts of the melody per colour (null = all on empty paper)
  function splitByColor(events) {
    var cols = events.map(function (e) { return Z.Field.at(e.x, e.y); });
    if (cols.every(function (c) { return c < 0; })) return null;
    // notes on empty paper belong to the colour before (or after) them
    var last = -1;
    for (var i = 0; i < cols.length; i++) { if (cols[i] < 0) cols[i] = last; else last = cols[i]; }
    for (var j = cols.length - 1; j >= 0; j--) { if (cols[j] < 0) cols[j] = last; else last = cols[j]; }
    var segs = [];
    for (var k = 0; k < events.length; k++) {
      var cur = segs[segs.length - 1];
      if (cur && cur.c === cols[k]) cur.events.push(events[k]);
      else segs.push({ c: cols[k], events: [events[k]] });
    }
    // tiny parts (a single note at a colour border) join their neighbour
    for (var m = segs.length - 1; m >= 0 && segs.length > 1 && events.length >= 6; m--) {
      if (segs[m].events.length >= 2) continue;
      var into = m > 0 ? segs[m - 1] : segs[m + 1];
      if (m > 0) into.events = into.events.concat(segs[m].events);
      else into.events = segs[m].events.concat(into.events);
      segs.splice(m, 1);
    }
    // neighbours with the same colour become one again
    for (var n = segs.length - 1; n > 0; n--) {
      if (segs[n].c === segs[n - 1].c) { segs[n - 1].events = segs[n - 1].events.concat(segs[n].events); segs.splice(n, 1); }
    }
    return segs;
  }

  // a part of a melody starts at its first full beat and fits into its 2 bars
  // a part of a melody starts on its first full beat and never gets longer than the whole loop
  function rebase(evs) {
    evs = evs.map(function (e) { var c = {}; for (var k in e) c[k] = e[k]; return c; });
    var min = Infinity, max = 0, limit = (C.style === "praezise" ? MAX_LEN : Math.min(MAX_LEN, C.total())) - 1;
    evs.forEach(function (e) { min = Math.min(min, e.s); });
    var off = Math.floor(min / 4) * 4;
    evs.forEach(function (e) { e.s -= off; max = Math.max(max, e.s + e.d); });
    if (max > limit) {
      var f = limit / max;
      evs.forEach(function (e) { e.s = Math.round(e.s * f); e.d = Math.max(0.45, e.d * f); });
    }
    return evs;
  }

  // tracks that play somewhere in section i
  function tracksIn(i) {
    var total = C.total(), s0 = i * STEPS, s1 = s0 + STEPS;
    return tracks.filter(function (tr) {
      var a = tr.start, b = tr.start + tr.len;
      return (Math.min(b, s1) > Math.max(a, s0)) || (b > total && Math.min(b - total, s1) > Math.max(a - total, s0));
    });
  }

  // which part of section i has its own melody (rounded to beats), or null
  function spanOf(i) {
    var total = C.total(), s0 = i * STEPS, s1 = s0 + STEPS, A = STEPS, E = 0;
    function ov(a, b) { var lo = Math.max(a, s0), hi = Math.min(b, s1); if (hi > lo) { A = Math.min(A, lo - s0); E = Math.max(E, hi - s0); } }
    for (var t = 0; t < tracks.length; t++) {
      var tr = tracks[t];
      ov(tr.start, tr.start + tr.len);
      if (tr.start + tr.len > total) ov(tr.start - total, tr.start + tr.len - total);
    }
    if (E <= A) return null;
    A = Math.floor(A / 4) * 4;
    E = Math.min(STEPS, A + Math.max(4, Math.ceil((E - A) / 4) * 4));
    return { A: A, E: E };
  }
  function updateSpans() {
    spans = [];
    for (var i = 0; i < sections.length; i++) spans.push(spanOf(i));
  }
  // where the music for section sec comes from: its own melody, or else the nearest one before it
  function sourceFor(sec) {
    var n = Math.max(1, sections.length);
    for (var k = 0; k < n; k++) {
      var j = ((sec - k) % n + n) % n;
      if (spans[j]) return { sec: j, span: spans[j] };
    }
    return null;
  }

  // every colour has exactly ONE bar. Drawing over a colour that has no bar yet gives it one.
  function sectionFor(c) {
    for (var i = 0; i < sections.length; i++) if (sections[i].h === c && !sections[i].auto) return i;
    var r = C.addSection(c);
    if (r === true) { for (var k = 0; k < sections.length; k++) if (sections[k].h === c && !sections[k].auto) return k; }
    if (r && r.i !== undefined) return r.i;
    return -1;
  }
  // melodies that begin in bar i (second voices not counted)
  function ownIn(i) { return tracks.filter(function (t) { return !t.voice2 && Math.floor(t.start / STEPS) === i; }).length; }

  // ---------- harmony guide ----------
  // The game gently shapes every melody while it plays, so even a wild picture sounds calm
  // (ideas from relaxing / meditation / downtempo music: consonance, simple predictable
  // melodies, small steps, phrases that come home, a thin texture in the middle register):
  // - on the main beats, notes land on tones of the chord (in between, the drawing decides)
  // - no jumps bigger than a major sixth (octave leaps are kept)
  // - the last note of a melody comes home to the root or the fifth
  // - two notes at the same time never rub by a half tone
  // - at most 5 melody notes at the same moment
  var MAX_VOICES_AT_ONCE = 5;
  function chordTonesOf(h) {
    var pcs = Z.PALETTE[h].chord.map(function (c) { return ((c % 12) + 12) % 12; }), out = [];
    for (var m = 48; m <= 96; m++) if (pcs.indexOf(((m - Z.ROOT) % 12 + 12) % 12) >= 0) out.push(m);
    return out;
  }
  function homeTonesOf(h) {
    var ch = Z.PALETTE[h].chord, fifth = ch.indexOf(7) >= 0 || ch.indexOf(19) >= 0;
    var out = [];
    for (var m = 48; m <= 96; m++) { var pc = ((m - Z.ROOT) % 12 + 12) % 12; if (pc === 0 || (fifth && pc === 7)) out.push(m); }
    return out;
  }
  function nearest(list, m, avoid) {
    var best = null, bd = 1e9;
    for (var i = 0; i < list.length; i++) {
      if (avoid && avoid(list[i])) continue;
      var d = Math.abs(list[i] - m);
      if (d < bd) { bd = d; best = list[i]; }
    }
    return best;
  }
  function clashes(m, used) {
    for (var i = 0; i < used.length; i++) { var iv = Math.abs(m - used[i]) % 12; if (iv === 1 || iv === 11) return true; } // only half-tone rubbing
    return false;
  }
  // returns the note to play, or null (left out so it doesn't get crowded or rub)
  function guide(tr, e, rel, h, used) {
    if (used.length >= MAX_VOICES_AT_ONCE) return null;
    var m = pitch(e, h);
    if (rel === 0 || tr._h !== h) tr._last = null;
    tr._h = h;
    var ct = chordTonesOf(h);
    if (e.end) m = nearest(homeTonesOf(h), m);                       // phrase comes home
    else if (rel % 16 === 0 && e.k !== "semi" && !e.deg) m = nearest(ct, m); // first beat of a bar: a chord tone (otherwise your line decides)
    if (tr._last !== null && !e.deg && Math.abs(m - tr._last) !== 12) { // no wild jumps (octaves are fine)
      while (m - tr._last > 12 && m - 12 >= 50) m -= 12;
      while (tr._last - m > 12 && m + 12 <= 90) m += 12;
    }
    if (tr.second && used.length) {                                     // a second voice sounds well with the first:
      var ref = used[0], scale = Z.Music.scaleNotes(Z.PALETTE[h].scale, 48, 96), bestC = null, bestD = 99;
      for (var sc = 0; sc < scale.length; sc++) {                       // nearest scale note a third, fifth,
        var cand = scale[sc], iv0 = Math.abs(cand - ref) % 12;           // sixth or octave away from it
        if (cand === ref || [0, 3, 4, 7, 8, 9].indexOf(iv0) < 0) continue;
        var dd = Math.abs(cand - m);
        if (dd < bestD) { bestD = dd; bestC = cand; }
      }
      if (bestC !== null && bestD <= 6) m = bestC;
    }
    if (clashes(m, used)) {                                             // never rub against another voice
      var alt = nearest(ct, m, function (c) { return clashes(c, used) || Math.abs(c - m) > 5; }); // nearest chord tone that fits
      if (alt === null) return null;
      m = alt;
    }
    tr._last = m;
    return m;
  }

  // ---------- groove ----------
  // Melodies get a rhythm feel depending on how they were drawn. Straight lines stay even.
  //  swing   – the "and" between beats comes a little late (soft shuffle)
  //  dotted  – long-short pairs (dotted eighth + sixteenth)
  //  sync    – some notes come a sixteenth early (syncopation), they push forward
  //  accent  – only stresses, the rhythm itself stays
  // plus stresses on bar / beat / off-beat and a tiny human looseness.
  var GROOVE = { perlen: "swing", boegen: "dotted", spirale: "accent", bluete: "swing", ringe: "accent",
    halbmond: "dotted", blasen: "sync", blitz: "sync", geflecht: "accent", schnecken: "swing", schach: "accent", kreis: "swing" };
  function grooveStyle(tr) {
    if (GROOVE[tr.kind]) return GROOVE[tr.kind];
    if (tr.rough > 0.42) return "sync";              // jagged line: pushing, syncopated
    var lvs = {};
    tr.events.forEach(function (e) { lvs[e.lv || 0] = 1; });
    return Object.keys(lvs).length > 1 ? "dotted" : "swing"; // drawn with changing speed: long-short
  }
  function groove(tr) {
    if (tr.grooved || tr.voice2 || tr.kind === "gerade") return;
    tr.grooved = true;
    var style = tr.second ? "accent" : grooveStyle(tr), evs = tr.events, used = {};
    var strong = C.style === "praezise"; // precise: the groove of the drawing is more pronounced
    evs.forEach(function (e) { used[e.s] = (used[e.s] || 0) + 1; });
    function move(e, to) { used[e.s]--; e.s = to; used[to] = (used[to] || 0) + 1; }
    evs.forEach(function (e, i) {
      if (style === "dotted" && e.s % 4 === 2 && !used[e.s + 1]) { move(e, e.s + 1); e.d = Math.max(0.5, e.d - 1); }
      else if (style === "sync" && e.s % 8 === 0 && e.s > 0 && (strong || i % 2 === 1) && !used[e.s - 1]) { move(e, e.s - 1); e.d += 1; e.push = true; }
      else if (style === "swing" && e.s % 4 === 2) e.sw = strong ? 0.38 : 0.3;
    });
    evs.forEach(function (e) {
      var acc = e.s % 16 === 0 ? 1.15 : e.s % 8 === 0 ? 1.0 : e.s % 4 === 0 ? 0.9 : e.s % 2 === 0 ? 0.74 : 0.64;
      if (e.push) acc = 1.05;
      e.v = Math.min(0.9, e.v * acc);
      e.sw = (e.sw || 0) + (Math.random() - 0.5) * 0.05; // tiny human looseness
    });
    evs.sort(function (a, b) { return a.s - b.s; });
  }

  // ---------- the game's own ideas ----------
  var ARP = [0, 2, 1, 3, 2, 4, 3, 1]; // a gently flowing broken chord
  // soft downtempo beat for one bar (16 steps): [sound, loudness, pan]
  var BEAT = {
    0: [["kick", 0.42]], 2: [["shaker", 0.09, 0.3]], 4: [["rim", 0.16, -0.2], ["shaker", 0.12, 0.3]], 6: [["shaker", 0.09, 0.3]],
    8: [["shaker", 0.12, 0.3]], 10: [["kick", 0.3], ["shaker", 0.09, 0.3]], 12: [["rim", 0.16, -0.2], ["brush", 0.25], ["shaker", 0.12, 0.3]], 14: [["shaker", 0.09, 0.3]]
  };
  var duckUntil = 0; // while a new melody is presented, the rest plays a little softer
  // develop a note: 1 = a third higher, 2 = mirrored around the melody's middle, 3 = held longer
  function vary(e, how, tr) {
    var c = copyEv(e);
    if (how === 1) c.deg = (e.deg || 0) + 2;
    else if (how === 2) {
      if (e.k === "chord") c.n = Math.max(0, 4 - e.n);
      else if (e.t !== undefined) c.t = Math.max(0, Math.min(1, 2 * (tr.meanT || 0.5) - e.t));
    } else if (how === 3) { c.d = Math.max(e.d, 3); c.v = e.v * 0.9; }
    return c;
  }
  // a small motif the game plays when only colours are painted (it changes with the first colour)
  var SEEDS = [
    [[0, 0, 3], [4, 2, 1.5], [6, 1, 2], [8, 3, 4], [14, 2, 2], [16, 1, 4], [22, 0, 2], [24, 2, 6]],
    [[0, 2, 2], [2, 1, 2], [4, 0, 4], [10, 1, 2], [12, 2, 4], [18, 3, 2], [20, 2, 2], [24, 0, 6]],
    [[0, 4, 4], [6, 3, 2], [8, 2, 4], [14, 1, 2], [16, 2, 6], [24, 1, 2], [26, 0, 6]]
  ];
  var seedCache = {};
  function seedMotif() {
    var idx = sections.length ? sections[0].h % SEEDS.length : 0;
    if (seedCache[idx]) return seedCache[idx];
    var tr = { kind: "seed", len: 32, byStep: [], events: [] };
    for (var i = 0; i < 32; i++) tr.byStep.push([]);
    SEEDS[idx].forEach(function (p, k) {
      var e = { s: p[0], k: "chord", n: p[1], o: 1, d: p[2], v: k === 0 ? 0.55 : 0.45, end: k === SEEDS[idx].length - 1 };
      tr.events.push(e); tr.byStep[p[0]].push(e);
    });
    return (seedCache[idx] = tr);
  }

  function avgY(evs) { var s = 0; evs.forEach(function (e) { s += e.y; }); return evs.length ? s / evs.length : 0; }
  function copyEv(e) { var c = {}; for (var k in e) c[k] = e[k]; return c; }

  // k points spread evenly along a drawn path, and the path's length
  function evenPts(pts, k) {
    var acc = [0];
    for (var i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    var total = acc[acc.length - 1] || 1, out = [], j = 0;
    for (var n = 0; n < k; n++) {
      var target = total * n / Math.max(1, k - 1);
      while (j < acc.length - 1 && acc[j] < target) j++;
      out.push(pts[j]);
    }
    return out;
  }
  function pathLen(pts) {
    var L = 0;
    for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return L;
  }
  // every line gets about as many notes as its shape needs (one per ~45 px), so you always hear
  // what you drew. If time alone gave too few (a quick stroke), the notes come as sixteenths.
  function enoughNotes(pts, ev, staccato) {
    var want = clamp(Math.round(pathLen(pts) / 45), 4, 24);
    if (ev.length >= want * 0.6) return ev;
    var fast = ev.length <= want * 0.35, g = fast ? 1 : 2;
    return evenPts(pts, want).map(function (p, i) {
      return { s: i * g, k: "t", t: p.t !== undefined ? p.t : tOf(p.y), d: staccato ? 0.45 : g * 1.5,
        v: i % 4 === 0 ? 0.6 : 0.5, x: p.x, y: p.y, lv: p.lv || (fast ? 1 : 0) };
    });
  }

  function pitch(e, h) {
    var m;
    if (e.k === "semi") m = Z.Music.noteForT(e.t, h, 57, 81) + e.semi;
    else if (e.k === "chord") m = Z.Music.chordTone(h, e.n, e.o);
    else m = Z.Music.noteForT(e.t, h, 57, 86, e.lv); // mostly middle register, with some room
    if (e.deg) m = Z.Music.step(h, m, e.deg); // second voice: a third above / below, in the scale
    return m;
  }

  // percussion patterns for filled areas (32 steps = 2 bars)
  var BEATS = {
    herzschlag: [[0, "kick", 0.8], [6, "kick", 0.35], [16, "kick", 0.8], [22, "kick", 0.35]],
    tiefe: [[0, "tom", 0.7], [10, "tom", 0.45], [16, "tom", 0.65], [26, "tom", 0.4], [29, "tom", 0.25]],
    handtrommel: [[0, "frame", 0.7], [3, "frame", 0.35], [6, "tom", 0.45], [10, "frame", 0.5], [12, "frame", 0.35],
      [16, "frame", 0.7], [19, "frame", 0.35], [22, "tom", 0.45], [26, "frame", 0.5], [28, "frame", 0.3]],
    besen: [[4, "brush", 0.7], [12, "brush", 0.7], [20, "brush", 0.7], [28, "brush", 0.7], [2, "shaker", 0.25], [10, "shaker", 0.25], [18, "shaker", 0.25], [26, "shaker", 0.25]],
    shaker: [],
    clave: [[0, "rim", 0.6], [6, "rim", 0.5], [12, "rim", 0.55], [20, "rim", 0.55], [24, "rim", 0.6]]
  };
  for (var sh = 0; sh < 32; sh += 2) BEATS.shaker.push([sh, "shaker", sh % 4 === 2 ? 0.5 : 0.25]);

  var C = {
    on: false,
    playing: true,
    TEMPOS: [{ bpm: 60, label: "Ruhig" }, { bpm: 76, label: "Fließend" }, { bpm: 92, label: "Lebendig" }],
    tempo: 1,
    onChange: null,
    mute: { mel: false, perc: false, auto: false },
    // "interpretativ": every colour is one bar (in painting order), lines go into their colour's bar.
    // "praezise": a line / pattern and the colour under it are one group; the piece is built in the
    //   order you draw – every new line gets its own new bars at the end, in the key of its colour.
    style: "praezise",      // default: precise
    STEPS: STEPS,

    stepDur: function () { return 60 / this.TEMPOS[this.tempo].bpm / 4; },
    total: function () { return Math.max(1, sections.length) * STEPS; },
    sections: function () { return sections; },
    tracks: function () { return tracks; },
    counts: function () { return { melodies: tracks.length, rhythms: perc.length + (taps.length ? 1 : 0), taps: taps.length, sections: sections.length }; },
    harmonyAt: function (sec) { return sections.length ? sections[sec % sections.length].h : Z.Audio.harmony; },

    changed: function () { updateSpans(); if (this.onChange) this.onChange(); },

    setOn: function (on) {
      this.on = on;
      if (!on && Z.Audio.ready()) Z.Audio.setPadBase(0);
      clearInterval(timer);
      queue = []; lastSched = null;
      if (on) {
        step = 0; shown = 0;
        nextTime = Z.Audio.now() + 0.15;
        timer = setInterval(function () { C.tick(); }, 25);
      }
      this.changed();
    },
    setPlaying: function (p) {
      this.playing = p;
      if (!p && Z.Audio.ready()) Z.Audio.setPadBase(0);
      queue = []; lastSched = null;
      nextTime = Z.Audio.now() + 0.1;
      this.changed();
    },

    // ---------- building the piece ----------
    // returns false (nothing new), true (2 bars added) or { i } (piece full: section i now has this colour)
    addSection: function (h) {
      if (chosen.indexOf(h) < 0) chosen.push(h);
      if (this.style === "praezise") return false;     // here only a drawn line makes bars
      // every colour gets exactly one bar – painting the same colour again adds nothing
      if (sections.some(function (sec) { return sec.h === h && !sec.auto; })) return false;
      // a bar without a colour yet (template / drawn before any colour) takes the first new colour
      for (var a0 = 0; a0 < sections.length; a0++) {
        if (sections[a0].auto) { sections[a0] = { h: h }; this.changed(); return true; }
      }
      if (sections.length >= maxBars()) {
        // the piece is full: a NEW colour still gets its bars. It takes them from the colour with the
        // most bars; if several have the same number, from the one chosen first.
        if (sections.some(function (sec) { return sec.h === h; })) return false;
        var cnt = {}, max = 0;
        sections.forEach(function (sec) { cnt[sec.h] = (cnt[sec.h] || 0) + 1; max = Math.max(max, cnt[sec.h]); });
        var pick = -1, bestOrd = 1e9;
        for (var key in cnt) {
          if (cnt[key] !== max) continue;
          var ord = chosen.indexOf(+key);
          if (ord < bestOrd) { bestOrd = ord; pick = +key; }
        }
        var idx = -1;
        for (var i = sections.length - 1; i >= 0; i--) if (sections[i].h === pick) { idx = i; break; }
        if (idx < 0) return false;
        sections[idx] = { h: h }; // new object, so undo keeps the old one
        var total = this.total();
        if (this.playing && Math.floor((shown % total) / STEPS) === idx) Z.Audio.setHarmony(h);
        this.changed();
        return { i: idx, from: pick };
      }
      sections.push({ h: h });
      this.changed();
      return true;
    },

    // painting over lines / patterns: those melodies move into the bar of this colour (so they play in
    // its key). A colour without a bar gets one. path = brush points, r = brush radius.
    // Returns { from, to } (bar numbers) or null if no melody was under the brush.
    recolorUnder: function (path, r, h) {
      if (!tracks.length || !path || !path.length) return null;
      var r2 = r * r, hit = [];
      for (var i = 0; i < tracks.length; i++) {
        var tr = tracks[i];
        if (tr.voice2) continue;
        // only when a good part of the melody is really under the brush (not just one note at its edge)
        var under = 0, counted = 0;
        for (var k = 0; k < tr.events.length; k++) {
          var e = tr.events[k];
          if (e.x === undefined) continue;
          counted++;
          for (var p = 0; p < path.length; p++) {
            var dx = path[p].x - e.x, dy = path[p].y - e.y;
            if (dx * dx + dy * dy <= r2) { under++; break; }
          }
        }
        if (counted && under / counted >= 0.5) hit.push(tr);
      }
      if (!hit.length) return null;
      if (this.style === "praezise") {               // the group (line + colour) changes its key
        var total0 = this.total(), from = 999, to = 0;
        hit.forEach(function (tr) {
          for (var q = 0; q < tr.len; q += 4) {
            var n = Math.floor(((tr.start + q) % total0) / STEPS);
            if (sections[n]) { sections[n] = { h: h }; from = Math.min(from, n + 1); to = Math.max(to, n + 1); }
          }
        });
        if (this.playing && sections[Math.floor((shown % total0) / STEPS)] && sections[Math.floor((shown % total0) / STEPS)].h === h) Z.Audio.setHarmony(h);
        this.changed();
        return { from: from, to: to };
      }
      var sec = sectionFor(h);
      if (sec < 0) return null;
      var start = sec * STEPS;
      hit.forEach(function (tr) {
        if (tr.start === start) return;
        tracks.forEach(function (t, j) {           // the melody and its second voice move together
          if (t !== tr && !(t.voice2 && t.mainId === tr.id)) return;
          var moved = {};
          for (var key in t) moved[key] = t[key]; // a new object, so undo keeps the old one
          moved.start = start;
          tracks[j] = moved;
        });
      });
      var total = this.total();
      if (this.playing && Math.floor((shown % total) / STEPS) === sec) Z.Audio.setHarmony(h);
      this.changed();
      return { from: sec + 1, to: sec + 1 };
    },

    // put a finished melody into the piece.
    // Drawn over a colour: it plays in the bars of that colour.
    // Drawn across several colours: the melody wanders along – each part plays in the bars of
    // its colour, and the last note of one part rings on as a soft echo into the next colour.
    // Drawn on empty paper: it goes right after the previous melody.
    // Piece full: a harmonic second voice, or a variation of the melody that is there.
    place: function (tr) {
      if (!tr.events.length) return null;
      var segs = splitByColor(tr.events);
      if (this.style === "praezise") return this.placeChrono(tr, segs);
      // interpretive: a line stays whole and belongs to the colour it mostly lies on
      // (where it started counts double) – it doesn't jump just because it touched another colour
      if (segs && segs.length > 1) {
        var score = {}, firstC = Z.Field.at(tr.events[0].x, tr.events[0].y), best = segs[0].c, bestV = -1;
        segs.forEach(function (sg) { score[sg.c] = (score[sg.c] || 0) + sg.events.length; });
        if (firstC >= 0) score[firstC] = (score[firstC] || 0) * 2;
        for (var key in score) if (score[key] > bestV) { bestV = score[key]; best = +key; }
        segs = [{ c: best, events: tr.events }];
      }
      if (!segs) return this.placeSeq(tr);
      var where = [], first = null;
      for (var i = 0; i < segs.length; i++) {
        var sg = segs[i], si = sectionFor(sg.c);
        var part = { kind: tr.kind, inst: tr.inst, rough: tr.rough, color: tr.color, events: rebase(sg.events) };
        if (si < 0) { var r0 = this.placeSeq(part); if (!first) first = r0; continue; }
        var sf = { i: si };
        var label = Z.PALETTE[sg.c].name + " (Takt " + (si + 1) + ")";
        if (ownIn(si) >= 1) { // the bar already has a melody: share the bar, or join as a second voice
          var mode = this.addUnit(part, si);
          where.push((mode === "zweite" ? "2. Stimme in " : "") + label);
          if (!first) first = { bar: si + 1, sec: STEPS * this.stepDur() };
          continue;
        }
        if (i > 0) { // echo of the previous part's last note
          var prevEv = segs[i - 1].events, echo = copyEv(prevEv[prevEv.length - 1]);
          echo.s = 0; echo.d = 2; echo.v = 0.26;
          part.events.forEach(function (e) { e.s += 2; });
          part.events.unshift(echo);
        }
        this.put(part, sf.i * STEPS, 0);
        if (!first) first = { bar: sf.i + 1, bars: part.len / 16, sec: part.len * this.stepDur() };
        where.push(label);
      }
      this.changed();
      if (first) first.where = where;
      return first;
    },

    // precise mode: the line (or each part of it over different colours) gets new bars at the end
    // of the piece, in the key of the colour under it – the piece grows in the order you draw.
    placeChrono: function (tr, segs) {
      var lastH = sections.length ? sections[sections.length - 1].h : Z.Audio.harmony;
      if (!segs) segs = [{ c: lastH, events: tr.events }];
      var where = [], first = null;
      for (var i = 0; i < segs.length; i++) {
        var sg = segs[i], h = sg.c >= 0 ? sg.c : lastH;
        var part = { kind: tr.kind, inst: tr.inst, rough: tr.rough, color: tr.color, events: rebase(sg.events) };
        if (i > 0) { // the last note of the previous part rings on into this one
          var prevEv = segs[i - 1].events, echo = copyEv(prevEv[prevEv.length - 1]);
          echo.s = 0; echo.d = 2; echo.v = 0.26;
          part.events.forEach(function (e) { e.s += 2; });
          part.events.unshift(echo);
        }
        var bars = Math.max(1, Math.ceil(trackLen(part) / STEPS));
        if (sections.length + bars > maxBars()) {
          // the piece is full: the latest group in this colour gets richer, otherwise round and round
          var target = -1;
          for (var k = sections.length - 1; k >= 0; k--) if (sections[k].h === h) { target = k; break; }
          if (target < 0) { target = varyNext % Math.max(1, sections.length); varyNext++; }
          var mode = this.addUnit(part, target);
          where.push((mode === "zweite" ? "2. Stimme in Takt " : "Takt ") + (target + 1));
          if (!first) first = { bar: target + 1, sec: STEPS * this.stepDur() };
          lastH = h;
          continue;
        }
        var startBar = sections.length;
        for (var b = 0; b < bars; b++) sections.push({ h: h });
        this.put(part, startBar * STEPS, 0);
        if (!first) first = { bar: startBar + 1, bars: bars, sec: part.len * this.stepDur() };
        where.push((sg.c >= 0 ? Z.PALETTE[h].name : "Papier") + " (Takt " + (startBar + 1) + (bars > 1 ? "–" + (startBar + bars) : "") + ")");
        lastH = h;
      }
      this.changed();
      if (first) first.where = where;
      return first;
    },

    // on empty paper: into the next bar that still has room (the piece doesn't grow by itself –
    // only colours add bars). All bars full: the melody there gets a variation.
    placeSeq: function (tr) {
      if (!sections.length) sections.push({ h: Z.Audio.harmony, auto: true });
      var n = sections.length, startSec = Math.floor(cursor / STEPS) % n, pick = -1;
      for (var want = 0; want < 2 && pick < 0; want++) {
        for (var k = 0; k < n; k++) { var si = (startSec + k) % n; if (ownIn(si) <= want) { pick = si; break; } }
      }
      var part = { kind: tr.kind, inst: tr.inst, rough: tr.rough, color: tr.color, events: rebase(tr.events) };
      if (pick < 0) {
        var sec = varyNext % n;
        varyNext++;
        this.addUnit(part, sec);
        this.changed();
        return { bar: sec + 1, sec: STEPS * this.stepDur(), where: ["Takt " + (sec + 1)] };
      }
      cursor = (pick + 1) * STEPS;
      if (ownIn(pick)) { this.addUnit(part, pick); this.changed(); return { bar: pick + 1, sec: STEPS * this.stepDur() }; }
      this.put(part, pick * STEPS, 0);
      this.changed();
      return { bar: pick + 1, bars: part.len / 16, sec: part.len * this.stepDur() };
    },

    // which bar a stroke at (x, y) would go into: { i, isNew } (for the highlight in the timeline)
    targetFor: function (x, y) {
      var c = Z.Field.at(x, y), n = sections.length;
      if (this.style === "praezise") return n < maxBars() ? { i: n, isNew: true } : { i: Math.max(0, n - 1), isNew: false };
      if (c >= 0) {
        for (var i = 0; i < n; i++) if (sections[i].h === c && !sections[i].auto) return { i: i, isNew: false };
        for (var a = 0; a < n; a++) if (sections[a].auto) return { i: a, isNew: false };
        return n < maxBars() ? { i: n, isNew: true } : { i: 0, isNew: false };
      }
      if (!n) return { i: 0, isNew: true };
      var startSec = Math.floor(cursor / STEPS) % n;
      for (var want = 0; want < 2; want++)
        for (var k = 0; k < n; k++) { var si = (startSec + k) % n; if (ownIn(si) <= want) return { i: si, isNew: false }; }
      return { i: varyNext % n, isNew: false };
    },

    setStyle: function (st) { this.style = st; this.changed(); },

    // a bar without a colour (for templates); the first colours painted take these bars over
    addAutoSection: function () {
      if (sections.length >= maxBars()) return;
      sections.push({ h: Z.Audio.harmony, auto: true });
      this.changed();
    },

    // a drawn shape + its instrument is a unit that is never mixed into other melodies.
    // Bar already has a melody: if that only fills the first half and the new one fits in the rest,
    // they share the bar one after the other; otherwise the new unit plays along as a second voice,
    // fitted to the first voice's rhythm (and, while playing, to its harmony). At most 4 per bar.
    addUnit: function (part, sec) {
      var start = sec * STEPS;
      var here = tracks.filter(function (t) { return !t.voice2 && Math.floor(t.start / STEPS) === sec; });
      var main = here.filter(function (t) { return !t.second; })[0];
      if (!main) { this.put(part, start, 0); return "neu"; }
      // same instrument already in this bar: the new shape VARIES that melody (its notes replace the
      // old ones where they overlap). Other instruments stay untouched.
      var same = here.filter(function (t) { return t.inst === part.inst; })[0];
      if (same) { this.varyUnit(same, part, start); return "variation"; }
      var mainEnd = 0;
      main.events.forEach(function (e) { mainEnd = Math.max(mainEnd, e.s + e.d); });
      var partLen = trackLen(part), free = STEPS - Math.ceil(mainEnd / 4) * 4;
      if (main.start === start && mainEnd <= STEPS / 2 && partLen <= free && here.length === 1) {
        this.put(part, start + STEPS - free, 0);       // shares the bar: second half
        return "teil";
      }
      // second voice: its notes snap to the first voice's rhythm (if one is near)
      var onsets = main.events.map(function (e) { return e.s + main.start - start; }).filter(function (o) { return o >= 0; });
      var taken = {};
      part.events = part.events.map(function (e) {
        var c = copyEv(e), best = null, bd = 3;
        onsets.forEach(function (o) { var d = Math.abs(o - c.s); if (d < bd) { bd = d; best = o; } });
        if (best !== null) c.s = best;
        return c;
      }).filter(function (e) { if (taken[e.s]) return false; taken[e.s] = true; return true; });
      part.second = true;
      part.follows = main.id;
      part.events.forEach(function (e) { e.v = e.v * 0.85; });
      // at most 4 units in a bar: the oldest second voice makes room (the first melody always stays)
      if (here.length >= 4) {
        var old = here.filter(function (t) { return t.second; })[0];
        if (old) tracks.splice(tracks.indexOf(old), 1);
      }
      this.put(part, start, 1);
      return "zweite";
    },

    // vary one melody with the notes of a new shape (same instrument)
    varyUnit: function (tr, part, barStart) {
      var total = this.total();
      var rel0 = barStart - tr.start;
      if (rel0 < 0) rel0 += total;
      var lo = 1e9, hi = -1;
      var add = part.events.map(function (e) {
        var c = copyEv(e); c.s = e.s + rel0; lo = Math.min(lo, c.s); hi = Math.max(hi, c.s); return c;
      }).filter(function (e) { return e.s < MAX_LEN; });
      if (!add.length) return;
      var keep = tr.events.filter(function (e) { return e.s < lo || e.s > hi; });
      var varied = { kind: tr.kind, inst: tr.inst, rough: tr.rough, color: tr.color, id: tr.id,
        second: tr.second, follows: tr.follows, grooved: true,
        events: keep.concat(add).sort(function (a, b) { return a.s - b.s; }) };
      this.replace(tr, varied);
      var need = Math.min(MAX_LEN, Math.min(total, trackLen(varied)));
      if (need > varied.len) { varied.len = need; this.index(varied); }
    },

    // (old) the piece is full: add a harmonic second voice (same colour, once per section),
    // otherwise vary the melody that plays there with the new notes. Returns "zweite" / "variation" / "neu".
    enrich: function (part, sec, sameColour) {
      var here = tracksIn(sec);
      var mains = here.filter(function (t) { return !t.voice2; });
      if (!mains.length) { this.put(part, sec * STEPS, 0); return "neu"; }
      var main = mains[0];
      mains.forEach(function (t) { if (t.len > main.len) main = t; });
      var hasV2 = here.some(function (t) { return t.voice2; });
      if (sameColour && !hasV2) {
        // a third above if you drew higher than the melody, a third below if lower
        var deg = avgY(part.events) < avgY(main.events) ? 2 : -2;
        var v2 = { kind: "zweite", inst: part.inst, rough: main.rough, color: part.color, voice2: true, deg: deg, mainId: main.id,
          events: main.events.map(function (e) { var c = copyEv(e); c.deg = deg; c.v = e.v * 0.7; return c; }) };
        this.put(v2, main.start, 1);
        return "zweite";
      }
      // variation: the new notes replace the old ones in their time window
      var rel0 = sec * STEPS - main.start;
      if (rel0 < 0) rel0 += this.total();
      var lo = 1e9, hi = -1;
      var add = part.events.map(function (e) { var c = copyEv(e); c.s = e.s + rel0; lo = Math.min(lo, c.s); hi = Math.max(hi, c.s); return c; })
        .filter(function (e) { return e.s < main.len; });
      if (!add.length) { this.put(part, sec * STEPS, 0); return "neu"; }
      var keep = main.events.filter(function (e) { return e.s < lo || e.s > hi; });
      var varied = { kind: main.kind, inst: main.inst, rough: main.rough, color: main.color, id: main.id,
        events: keep.concat(add).sort(function (a, b) { return a.s - b.s; }) };
      this.replace(main, varied);
      // its second voice follows the new melody
      var self = this;
      tracks.slice().forEach(function (t) {
        if (!t.voice2 || t.mainId !== main.id) return;
        self.replace(t, { kind: t.kind, inst: t.inst, rough: t.rough, color: t.color, voice2: true, deg: t.deg, mainId: main.id,
          events: varied.events.map(function (e) { var c = copyEv(e); c.deg = t.deg; c.v = e.v * 0.7; return c; }) });
      });
      return "variation";
    },

    // swap a track for a new one (new object, so undo keeps the old one)
    replace: function (old, tr) {
      var i = tracks.indexOf(old);
      if (i < 0) return;
      tr.len = old.len; tr.start = old.start; tr.layer = old.layer;
      tr.fresh = true; C.lastId = tr.id;
      this.index(tr);
      tracks[i] = tr;
    },

    index: function (tr) {
      tr.byStep = [];
      for (var s = 0; s < tr.len; s++) tr.byStep.push([]);
      for (var k = 0; k < tr.events.length; k++) {
        var e = tr.events[k];
        if (e.s >= 0 && e.s < tr.len) tr.byStep[e.s].push(e);
      }
      var tsum = 0, tn = 0;
      tr.events.forEach(function (e) { if (e.t !== undefined) { tsum += e.t; tn++; } });
      tr.meanT = tn ? tsum / tn : 0.5;
      var lastS = -1;
      tr.events.forEach(function (e) { if (e.s > lastS && e.s < tr.len) lastS = e.s; });
      tr.events.forEach(function (e) { e.end = e.s === lastS && tr.kind !== "spirale" && tr.kind !== "schach"; });
    },

    put: function (tr, start, lay) {
      groove(tr);
      tr.len = trackLen(tr);
      tr.start = start % this.total();
      tr.layer = lay;
      if (!tr.id) tr.id = nextId++;
      tr.fresh = true;
      C.lastId = tr.id;
      this.index(tr);
      tracks.push(tr);
      if (tracks.length > 16) tracks.shift();
    },

    quiet: false, // true while many things are added at once (template, free drawing -> piece)
    heard: function (res) { if (!this.quiet) this.audition(); else tracks.forEach(function (t) { t.fresh = false; }); return res; },

    // right after drawing: play what was just added once, so you hear it got into the piece
    // (the rest of the piece goes a little softer meanwhile)
    audition: function () {
      var fresh = tracks.filter(function (t) { return t.fresh; });
      tracks.forEach(function (t) { t.fresh = false; });
      if (!fresh.length || fresh.length > 3 || !this.on || !Z.Audio.ready()) return;
      var sd = this.stepDur(), now = Z.Audio.now(), start = 0.12, longest = 0, offset = 0, self = this;
      fresh.forEach(function (tr) {
        var h = self.harmonyAt(Math.floor(tr.start / STEPS)), tmp = { _last: null, _h: h }, used = [];
        var evs = tr.events.slice().sort(function (a, b) { return a.s - b.s; });
        evs.forEach(function (e) {
          if (e.s >= 32) return;            // the first two bars are enough to recognise it
          var m = guide(tmp, e, e.s, h, used);
          if (m === null) return;
          var w = start + (offset + e.s + Math.max(0, e.sw || 0)) * sd;
          Z.Audio.play(tr.inst, m, { when: w, dur: e.d * sd, vel: Math.min(0.9, e.v * 1.05), pan: panOf(e.x), rough: tr.rough });
          self.flash(e.x, e.y, w, tr.color, 0.9, tr);
          longest = Math.max(longest, offset + e.s + e.d);
        });
        offset = Math.ceil(longest / 4) * 4; // parts of a melody across colours: one after the other
      });
      duckUntil = now + start + Math.min(64, longest) * sd;
    },

    addPerc: function (p) {
      for (var i = perc.length - 1; i >= 0; i--) if (perc[i].id === p.id) perc.splice(i, 1);
      perc.push(p);
      if (perc.length > 5) perc.shift();
      this.changed();
    },

    save: function () { return { s: sections.slice(), t: tracks.slice(), p: perc.slice(), d: taps.slice(), c: cursor, l: layer, o: chosen.slice() }; },
    restore: function (st) {
      if (!st) return;
      sections = st.s.slice(); tracks = st.t.slice(); perc = st.p.slice(); taps = st.d.slice();
      cursor = st.c; layer = st.l; chosen = (st.o || []).slice();
      step = step % this.total();
      this.changed();
    },
    clear: function () {
      sections = []; tracks = []; perc = []; taps = []; chosen = []; cursor = 0; layer = 0; step = 0;
      this.solo = -1; this.mutedBars = {}; this.loopedOnce = false;
      this.changed();
    },

    // ---------- timeline: listen to one bar, or mute one ----------
    solo: -1,
    mutedBars: {},
    loopedOnce: false,
    toggleSolo: function (i) { this.solo = this.solo === i ? -1 : i; this.changed(); return this.solo === i; },
    toggleMute: function (i) { this.mutedBars[i] = !this.mutedBars[i]; this.changed(); return this.mutedBars[i]; },

    // ---------- eraser: melodies that were mostly wiped away leave the piece ----------
    eraseUnder: function (path, r) {
      if (!tracks.length || !path.length) return 0;
      var r2 = r * r, changed = 0, self = this;
      function wiped(e) {
        if (e.x === undefined) return false;
        for (var p = 0; p < path.length; p++) {
          var dx = path[p].x - e.x, dy = path[p].y - e.y;
          if (dx * dx + dy * dy <= r2) return true;
        }
        return false;
      }
      // only the notes under the eraser go; a melody with (almost) nothing left leaves the piece
      tracks.slice().forEach(function (tr) {
        if (tr.voice2) return;
        var keep = tr.events.filter(function (e) { return !wiped(e); });
        if (keep.length === tr.events.length) return;
        changed++;
        var i = tracks.indexOf(tr);
        if (keep.length < 2) {
          tracks.splice(i, 1);
          tracks = tracks.filter(function (t) { return !(t.voice2 && t.mainId === tr.id); });
          return;
        }
        var copy = {};
        for (var k in tr) copy[k] = tr[k];           // a new object, so undo keeps the old one
        copy.events = keep;
        self.index(copy);
        tracks[i] = copy;
      });
      if (changed) this.changed();
      return changed;
    },

    // ---------- autosave ----------
    exportState: function () {
      return {
        sections: sections.slice(), perc: perc.slice(), taps: taps.slice(), chosen: chosen.slice(),
        cursor: cursor, layer: layer, nextId: nextId, varyNext: varyNext, style: this.style, tempo: this.tempo,
        tracks: tracks.map(function (t) {
          var c = {};
          for (var k in t) if (k !== "byStep" && k.charAt(0) !== "_" && k !== "fresh") c[k] = t[k];
          return c;
        })
      };
    },
    importState: function (st, sx, sy) {
      if (!st) return;
      sx = sx || 1; sy = sy || 1;
      sections = (st.sections || []).slice(); perc = (st.perc || []).slice(); taps = (st.taps || []).slice();
      chosen = (st.chosen || []).slice(); cursor = st.cursor || 0; layer = st.layer || 0;
      varyNext = st.varyNext || 0; this.style = st.style || "praezise";
      if (st.tempo !== undefined) this.tempo = st.tempo;
      var self = this, maxId = 0;
      tracks = (st.tracks || []).map(function (t) {
        t.events.forEach(function (e) { if (e.x !== undefined) { e.x *= sx; e.y *= sy; } });
        maxId = Math.max(maxId, t.id || 0);
        self.index(t);
        return t;
      });
      perc.forEach(function (p) { p.x *= sx; p.y *= sy; });
      taps.forEach(function (p) { p.x *= sx; p.y *= sy; });
      nextId = Math.max(st.nextId || 1, maxId + 1);
      this.solo = -1; this.mutedBars = {}; this.loopedOnce = false;
      this.changed();
    },

    // a freehand line: pts = [{x, y, ms, c (corner)}]
    // smooth = flowing legato on eighths (a flat stroke = a held note), jagged = short staccato notes on the corners
    fromLine: function (pts, rough, inst, color) {
      if (!pts.length) return null;
      var ev, h0 = Z.Audio.harmony;
      if (rough > 0.42) {
        var cs = pts.filter(function (p) { return p.c; });
        cs.unshift(pts[0]);
        var grid = 1;
        if (cs.length < 4) { cs = pts; grid = 2; }
        ev = enoughNotes(pts, timed(cs, grid, function (p, n) {
          return { k: "t", t: p.t !== undefined ? p.t : tOf(p.y), d: 0.45, v: n % 2 ? 0.5 : 0.72, x: p.x, y: p.y, lv: p.lv };
        }), true);
      } else {
        var raw = timed(pts, 1, function (p) {
          return { k: "t", t: p.t !== undefined ? p.t : tOf(p.y), d: 2, v: p.lv ? 0.56 : 0.52, x: p.x, y: p.y, lv: p.lv };
        }).filter(function (e) { return e.lv || e.s % 2 === 0; }); // slow = eighths, fast = sixteenths
        raw = enoughNotes(pts, raw, false);
        ev = [];
        for (var i = 0; i < raw.length; i++) {
          var e = raw[i], nx = raw[i + 1];
          e.d = nx ? Math.min(nx.s - e.s, 6) : 4;  // hold until the next note; pauses stay pauses
          var prev = ev[ev.length - 1];
          if (prev && prev.s + prev.d === e.s && prev.d < 4 &&
              Z.Music.noteForT(prev.t, h0, 57, 88, prev.lv) === Z.Music.noteForT(e.t, h0, 57, 88, e.lv)) {
            prev.d += e.d; // same note again: tie it into one longer note
            continue;
          }
          ev.push(e);
        }
      }
      return this.heard(this.place({ kind: "linie", inst: inst, rough: rough, color: color, events: ev }));
    },

    // a straight line: a quick arpeggio along the line, ending on a held note
    fromStraight: function (ax, ay, bx, by, inst, color) {
      // a classic, calm arpeggio figure on eighth notes: up through the chord (or down, if the
      // line goes down), a little turn at the top, and a long note at the end.
      // Longer lines = longer figures; the height chooses the octave.
      var n = clamp(Math.round(Math.hypot(bx - ax, by - ay) / 50), 4, 10), ev = [];
      var up = by <= ay, o = tOf((ay + by) / 2) > 0.55 ? 1 : 0;
      var figure = [];
      for (var i = 0; i < n - 2; i++) figure.push(i);
      figure.push(n - 4 >= 0 ? n - 4 : 0, n - 3 >= 0 ? n - 3 : 0); // the turn: step back, then home
      if (!up) figure = figure.map(function (k) { return n - 3 - k; });
      for (var j = 0; j < figure.length; j++) {
        var f = j / (figure.length - 1), x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        ev.push({ s: j * 2, k: "chord", n: Math.max(0, figure[j]), o: o, d: j === figure.length - 1 ? 6 : 2, v: j === 0 ? 0.58 : 0.46, x: x, y: y });
      }
      return this.heard(this.place({ kind: "gerade", inst: inst, rough: 0.25, color: color, events: ev }));
    },

    // a circle: a round melody – up through the chord and back down, swinging gently.
    // Small circles sound high, big ones low; drawn high on the sheet = a bit higher.
    fromCircle: function (cx, cy, r, inst, color) {
      var n = clamp(Math.round(r / 14), 5, 12), ev = [], half = Math.floor(n / 2);
      var o = r < 60 ? 2 : r < 150 ? 1 : 0;
      if (tOf(cy) > 0.62 && o < 2) o++;
      for (var i = 0; i <= n; i++) {
        var k = i <= half ? i : n - i, ang = -Math.PI / 2 + i / n * Math.PI * 2;
        ev.push({ s: i * 2, k: "chord", n: k, o: o, d: i === n ? 4 : 2, v: i === 0 || i === half ? 0.56 : 0.44,
          x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });
      }
      return this.heard(this.place({ kind: "kreis", inst: inst, rough: 0.12, color: color, events: ev }));
    },

    // patterns (items = [{x, y, ms}]): each has its own musical character
    fromPattern: function (p, inst, color) {
      if (!p || !p.items.length) return null;
      var ev = [], t0 = tOf(p.cy), rough = 0.2;
      if (p.kind === "perlen") {          // like a music box: light eighth notes
        var box = [0, 2, 1, 2, 0, 3, 1, 2], ob = 1;
        ev = timed(p.items, 2, function (a, n) { return { k: "chord", n: box[n % 8], o: ob, d: 1.5, v: n % 2 ? 0.36 : 0.55, x: a.x, y: a.y }; });
      } else if (p.kind === "boegen") {   // waves: every arch goes up and comes back
        ev = timed(p.items, 2, function (a) { return { k: "t", t: tOf(a.y), d: 1, v: 0.5, x: a.x, y: a.y }; });
        var up = ev.map(function (e) { return { s: e.s + 1, k: "t", t: e.t + 0.07, d: 1, v: 0.36, x: e.x, y: e.y }; });
        ev = ev.concat(up);
        rough = 0.1;
      } else if (p.kind === "spirale") {  // chromatic: up in semitones, and down again
        ev = timed(p.items, 1, function (a, n) {
          var z = n % 24;
          return { k: "semi", t: t0, semi: z < 12 ? z : 24 - z, d: 0.9, v: 0.45, x: a.x, y: a.y };
        });
        rough = 0.3;
      } else if (p.kind === "bluete") {   // arpeggio through the chord, petal by petal
        var o = t0 > 0.55 ? 1 : 0;
        ev = timed(p.items, 1, function (a, n) { return { k: "chord", n: n % 5 + Math.floor(n / 5) % 3, o: o, d: 2, v: 0.45, x: a.x, y: a.y }; });
        rough = 0.15;
      } else if (p.kind === "ringe") {    // slow, deep pulses on the beat
        var seq = [0, 2, 1, 3];
        ev = timed(p.items, 4, function (a, n) { return { k: "chord", n: seq[n % 4], o: 0, d: 4, v: 0.6, x: p.cx, y: p.cy }; });
        rough = 0.05;
      } else if (p.kind === "halbmond") { // crescent moons: a calm chord melody on eighths
        var oh = t0 > 0.5 ? 2 : 1;
        ev = timed(p.items, 2, function (a, n) { return { k: "chord", n: n % 5, o: oh, d: 2, v: 0.5, x: a.x, y: a.y }; });
        rough = 0.1;
      } else if (p.kind === "blasen") {   // bubbles: light, bubbly sixteenths – small bubbles high
        ev = timed(p.items, 1, function (a) { return { k: "t", t: Math.min(1, tOf(a.y) * 0.6 + (1 - (a.k || 0.5)) * 0.4), d: 0.6, v: 0.32 + (a.k || 0.5) * 0.3, lv: 1, x: a.x, y: a.y }; });
        rough = 0.15;
      } else if (p.kind === "blitz") {    // lightning: crisp staccato, up and down
        ev = timed(p.items, 1, function (a) { return { k: "t", t: Math.max(0, Math.min(1, tOf(a.y) + (a.up ? 0.06 : -0.06))), d: 0.4, v: a.up ? 0.6 : 0.42, lv: 1, x: a.x, y: a.y }; });
        rough = 0.6;
      } else if (p.kind === "geflecht") { // woven bands: long, overlapping notes on the beat
        ev = timed(p.items, 4, function (a) { return { k: "t", t: tOf(a.y) * 0.6 + 0.1, d: 6, v: 0.45, lv: 2, x: a.x, y: a.y }; });
        rough = 0.05;
      } else if (p.kind === "schnecken") { // snails: little two-note turns
        ev = [];
        timed(p.items, 2, function (a) { return { k: "t", t: tOf(a.y), d: 1, v: 0.48, x: a.x, y: a.y }; }).forEach(function (e) {
          ev.push(e);
          var up = copyEv(e); up.s = e.s + 1; up.deg = 2; up.v = 0.36; ev.push(up);
        });
        rough = 0.1;
      } else if (p.kind === "schach") {   // checkerboard: a steady pulse, black squares accented
        ev = timed(p.items, 1, function (a, n) {
          return a.f ? { k: "chord", n: n % 4 < 2 ? 0 : 2, o: 1, d: 0.8, v: 0.55, x: a.x, y: a.y } : (n % 2 ? null : { k: "chord", n: 4, o: 1, d: 0.5, v: 0.28, x: a.x, y: a.y });
        });
        rough = 0.2;
      }
      return this.heard(this.place({ kind: p.kind, inst: inst, rough: rough, color: color, events: ev }));
    },

    // a filled area: big areas = deep, slow drums; small areas = light shakers and clicks
    fromFill: function (frac, idx, x, y) {
      var l = Z.PALETTE[idx].hsl.l, id;
      if (frac > 0.12) id = l < 40 ? "tiefe" : "herzschlag";
      else if (frac > 0.03) id = l < 45 ? "handtrommel" : "besen";
      else id = l > 60 ? "shaker" : "clave";
      var hits = BEATS[id].map(function (b) { return { s: b[0], k: b[1], v: b[2] }; });
      this.addPerc({ id: id, hits: hits, x: x, y: y, pan: panOf(x) * 0.6, color: Z.PALETTE[idx].hex });
      return id;
    },

    // a drum tap: recorded at the sixteenth closest to what you hear right now.
    // returns false if nothing is playing (then it is only heard, not recorded)
    tap: function (id, n, x, y, vel, color) {
      if (!this.on || !this.playing || !lastSched) return false;
      var now = Z.Audio.now();
      var pos = lastSched.s - (lastSched.t - now) / this.stepDur();
      var q = Math.round(pos);
      var local = ((q % STEPS) + STEPS) % STEPS;
      for (var i = 0; i < taps.length; i++) if (taps[i].s === local && taps[i].k === id) return true;
      // already heard live – if the scheduler hasn't reached that step yet, skip it once
      taps.push({ s: local, k: id, n: n, v: vel, x: x, y: y, pan: panOf(x) * 0.7, color: color, skip: q > lastSched.s });
      if (taps.length > 64) taps.shift();
      this.changed();
      return true;
    },

    // ---------- the clock ----------
    tick: function () {
      if (Z.Audio.ready()) Z.Audio.setPadBase(this.on && this.playing && sections.length ? 0.16 : 0);
      if (!this.on || !this.playing || !Z.Audio.ready()) return;
      var now = Z.Audio.now();
      if (nextTime < now - 0.2) nextTime = now + 0.05; // tab was asleep: catch up gently
      while (nextTime < now + 0.15) {
        step = step % this.total();
        // one bar chosen in the timeline: only that bar loops
        if (this.solo >= 0 && this.solo < sections.length && Math.floor(step / STEPS) !== this.solo) step = this.solo * STEPS;
        // the piece played through once (with melodies): a little moment of joy
        if (step === 0 && tracks.length && !this.loopedOnce && this.solo < 0) {
          this.loopedOnce = true;
          var lw = Math.max(0, (nextTime - now) * 1000), fh = sections.length ? sections[0].h : 0;
          setTimeout(function () { if (C.on) { Z.FX.bloom(Z.PALETTE[fh].hex); Z.Audio.colorChime(fh); } }, lw);
        }
        this.playStep(step, nextTime, now);
        queue.push({ s: step, t: nextTime });
        lastSched = { s: step, t: nextTime };
        nextTime += this.stepDur();
        step++;
        if (this.solo >= 0 && step >= (this.solo + 1) * STEPS) step = this.solo * STEPS;
      }
    },

    playStep: function (s, T, now) {
      var total = this.total();
      var sec = Math.floor(s / STEPS), local = s % STEPS, h = this.harmonyAt(sec);
      var when = T - now, sd = this.stepDur();
      if (local === 0 && sections.length) {
        setTimeout(function () { if (C.on) Z.Audio.setHarmony(h); }, Math.max(0, when * 1000 - 300));
      }
      // every bar, the colour areas of these bars breathe softly
      if (local % 16 === 0 && sections.length) {
        setTimeout(function () {
          if (!C.on) return;
          var col = Z.PALETTE[h].hex;
          Z.Field.sample(h, 24).forEach(function (b) { Z.FX.area(b.x, b.y, b.r * 0.9, col); });
        }, Math.max(0, when * 1000));
      }
      // melodies: this section's own – or, where nothing is drawn yet, what was drawn so far, looped
      var barMuted = !!this.mutedBars[sec];
      var src = this.mute.mel || barMuted ? null : sourceFor(sec), used = [];
      if (src) {
        var A = src.span.A, L = src.span.E - A, lp = local;
        if (lp < A || lp >= src.span.E) lp = A + (((lp - A) % L) + L) % L;
        var duck = T < duckUntil ? 0.5 : 1;
        var sAbs = src.sec * STEPS + lp, loud = (src.sec === sec ? 0.95 : 0.7) * duck;
        // bars without their own melody develop the borrowed one: 1 = a third higher (sequence),
        // 2 = mirrored (inversion), 3 = calmer (only the notes on the beat, held longer)
        var vari = src.sec === sec ? 0 : ((sec - src.sec - 1) % 3 + 3) % 3 + 1;
        // main melodies first, second voices after them
        var order = tracks.filter(function (t) { return !t.voice2 && !t.second; })
          .concat(tracks.filter(function (t) { return t.second; }), tracks.filter(function (t) { return t.voice2; }));
        for (var i = 0; i < order.length; i++) {
          var tr = order[i];
          var rel = sAbs - tr.start;
          if (rel < 0) rel += total;
          if (rel >= tr.len) continue;
          var evs = tr.byStep[rel];
          for (var k = 0; k < evs.length; k++) {
            var e = evs[k];
            if (vari) {
              if (vari === 3 && rel % 4 !== 0) continue;
              e = vary(e, vari, tr);
            }
            var m = guide(tr, e, rel, h, used);
            if (m === null) continue;
            used.push(m);
            var w2 = when + Math.max(0, (e.sw || 0) * sd);
            Z.Audio.play(tr.inst, m, { when: w2, dur: e.d * sd, vel: e.v * loud, pan: panOf(e.x), rough: tr.rough });
            this.flash(e.x, e.y, w2, tr.color, 0.7, tr);
          }
        }
      } else if (!this.mute.mel && sections.length && !tracks.length) {
        // only colours so far: the game plays a little motif of its own, in the colours' harmonies
        var sm = seedMotif(), sev = sm.byStep[(sec % 2) * STEPS + local];
        for (var q = 0; q < sev.length; q++) {
          var se = sec % 4 >= 2 ? vary(sev[q], 1, sm) : sev[q];
          var sp = guide(sm, se, local, h, used);
          if (sp === null) continue;
          used.push(sp);
          Z.Audio.play(Z.UI.instrument, sp, { when: when, dur: se.d * sd, vel: se.v * 0.7, pan: 0, rough: 0.1 });
        }
      }
      // accompaniment by the game: a soft bass in every bar; a flowing harp where you haven't drawn
      // a melody yet. The more you draw, the more the piece is yours and the game holds back.
      if (!this.mute.auto && sections.length && !barMuted) {
        var ownBars = spans.filter(function (x) { return !!x; }).length;
        var gameShare = 1 - ownBars / sections.length;
        var dk = T < duckUntil ? 0.6 : 1, simple = this.style === "praezise";
        if (simple) {
          // precise mode: the game keeps it simple – one soft bass note per bar and a calm pulse
          if (local === 0) Z.Audio.play("epiano", Z.Music.chordTone(h, 0, 0), { when: when, dur: 12 * sd, vel: 0.17 * dk, pan: -0.1 });
          // the pulse follows YOUR melody: a soft bass drum on the bar's first beat and where your
          // melody lands on a beat, a whisper of shaker on its in-between notes
          if (!perc.length && !taps.length && (tracks.length || ownBars)) {
            if (local === 0) Z.Audio.perc("kick", { when: when, vel: 0.26 * dk });
            else if (used.length && local % 4 === 0) Z.Audio.perc("kick", { when: when, vel: 0.14 * dk });
            else if (used.length) Z.Audio.perc("shaker", { when: when, vel: 0.05 * dk, pan: 0.3 });
          }
        } else if (local === 0 || local === 8 || local === 14) {
          var bn = local === 0 ? 0 : local === 8 ? 1 : 2;
          Z.Audio.play("epiano", Z.Music.chordTone(h, bn, 0), { when: when, dur: (local === 14 ? 2 : 7) * sd, vel: (local === 0 ? 0.22 : local === 8 ? 0.16 : 0.11) * dk, pan: -0.15 });
        }
        if (!simple && !spans[sec] && local % 2 === 0) {
          var am = Z.Music.chordTone(h, ARP[(local / 2) % ARP.length], 1);
          if (!clashes(am, used) && used.length < MAX_VOICES_AT_ONCE) {
            Z.Audio.play("harfe", am, { when: when + (local % 4 === 2 ? 0.25 * sd : 0), dur: 3 * sd, vel: ((local % 8 === 0 ? 0.13 : 0.09) + 0.05 * gameShare) * dk, pan: 0.25 });
          }
        }
        // a calm, soft downtempo beat – only as long as you haven't made rhythms yourself
        if (!simple && !perc.length && !taps.length && (tracks.length || ownBars)) {
          var b16 = local % 16, hit = BEAT[b16];
          if (hit) for (var bi = 0; bi < hit.length; bi++) Z.Audio.perc(hit[bi][0], { when: when + (b16 % 4 === 2 ? 0.2 * sd : 0), vel: hit[bi][1] * dk, pan: hit[bi][2] || 0 });
        }
      }
      for (var p = 0; p < perc.length && !this.mute.perc; p++) {
        var pc = perc[p];
        for (var j = 0; j < pc.hits.length; j++) {
          var hit = pc.hits[j];
          if (hit.s - (sec % 2) * STEPS !== local) continue; // 2-bar patterns run over two bars
          Z.Audio.perc(hit.k, { when: when, vel: hit.v * 0.9, pan: pc.pan });
          if (hit.v >= 0.5) this.flash(pc.x, pc.y, when, pc.color, 0.9);
        }
      }
      for (var d = 0; d < taps.length && !this.mute.perc; d++) {
        var tp = taps[d];
        if (tp.s !== local) continue;
        if (tp.skip) { tp.skip = false; continue; }
        Z.Drums.play(tp.k, { when: when, vel: tp.v, pan: tp.pan, n: tp.n, h: h });
        this.flash(tp.x, tp.y, when, tp.color, 0.6);
      }
    },

    // light up the spot that is sounding
    // light up the spot that is sounding; with tr, a soft trail follows the melody along the drawing
    flash: function (x, y, when, color, s, tr) {
      setTimeout(function () {
        Z.FX.ripple(x, y, s, color);
        if (!tr) return;
        var col = color || Z.FX.color, now = performance.now();
        Z.FX.glow(x, y, col, 1);
        if (tr._fx && now - tr._fxT < 1600 && Math.hypot(x - tr._fx.x, y - tr._fx.y) < 320) Z.FX.trail(tr._fx.x, tr._fx.y, x, y, col);
        tr._fx = { x: x, y: y }; tr._fxT = now;
      }, Math.max(0, when * 1000));
    },

    // where the playhead is right now (0..1)
    position: function () {
      var now = Z.Audio.now();
      while (queue.length && queue[0].t <= now) shown = queue.shift().s;
      return (shown + 1) / this.total();
    }
  };

  Z.Compose = C;
})();
