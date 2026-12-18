// Composition mode: what you draw becomes a looping piece of music.
// - every NEW colour adds 2 bars with that colour's harmony (the chord progression)
// - every line / straight line / pattern adds a melody track, shaped by its form
// - every filled area adds a soft percussion pattern
// One section = 2 bars of 4/4 = 32 sixteenth steps. Tracks are 32-step patterns
// that are re-harmonised for each section, so everything always fits together.

var Z = window.Z || (window.Z = {});

(function () {
  var STEPS = 32;
  var sections = [], tracks = [], perc = [];
  var step = 0, nextTime = 0, timer = null, queue = [], shown = 0;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function H() { return Z.Layers.H; }
  function W() { return Z.Layers.W; }
  function tOf(y) { return 1 - y / H(); }
  function panOf(x) { return (x / W()) * 1.4 - 0.7; }

  // pick k points at equal distances along a path
  function sampleEven(pts, k) {
    if (pts.length <= k) return pts.slice();
    var acc = [0];
    for (var i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    var total = acc[acc.length - 1] || 1, out = [], j = 0;
    for (var n = 0; n < k; n++) {
      var target = total * n / (k - 1);
      while (j < acc.length - 1 && acc[j] < target) j++;
      out.push(pts[j]);
    }
    return out;
  }
  function pathLength(pts) {
    var s = 0;
    for (var i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return s;
  }

  function finishTrack(tr) {
    tr.byStep = [];
    for (var s = 0; s < STEPS; s++) tr.byStep.push([]);
    for (var i = 0; i < tr.events.length; i++) {
      var e = tr.events[i];
      e.s = ((e.s % STEPS) + STEPS) % STEPS;
      tr.byStep[e.s].push(e);
    }
    return tr;
  }

  function pitch(e, h) {
    if (e.k === "semi") return Z.Music.noteForT(e.t, h, 57, 81) + e.semi;
    if (e.k === "chord") return Z.Music.chordTone(h, e.n, e.o);
    return Z.Music.noteForT(e.t, h, 57, 88);
  }

  // percussion patterns (32 steps = 2 bars)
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

    stepDur: function () { return 60 / this.TEMPOS[this.tempo].bpm / 4; },
    total: function () { return Math.max(1, sections.length) * STEPS; },
    sections: function () { return sections; },
    counts: function () { return { melodies: tracks.length, rhythms: perc.length, sections: sections.length }; },
    harmonyAt: function (sec) { return sections.length ? sections[sec % sections.length].h : Z.Audio.harmony; },

    changed: function () { if (this.onChange) this.onChange(); },

    setOn: function (on) {
      this.on = on;
      clearInterval(timer);
      queue = [];
      if (on) {
        step = 0; shown = 0;
        nextTime = Z.Audio.now() + 0.15;
        timer = setInterval(function () { C.tick(); }, 25);
      }
      this.changed();
    },
    setPlaying: function (p) {
      this.playing = p;
      queue = [];
      nextTime = Z.Audio.now() + 0.1;
      this.changed();
    },

    // ---------- building the piece ----------
    addSection: function (h) {
      var last = sections[sections.length - 1];
      if (last && last.h === h) return false;
      sections.push({ h: h });
      if (sections.length > 8) sections.shift();
      this.changed();
      return true;
    },
    addTrack: function (tr) {
      tracks.push(finishTrack(tr));
      if (tracks.length > 10) tracks.shift();
      this.changed();
    },
    addPerc: function (p) {
      for (var i = perc.length - 1; i >= 0; i--) if (perc[i].id === p.id) perc.splice(i, 1);
      perc.push(p);
      if (perc.length > 5) perc.shift();
      this.changed();
    },

    save: function () { return { s: sections.slice(), t: tracks.slice(), p: perc.slice() }; },
    restore: function (st) {
      if (!st) return;
      sections = st.s.slice(); tracks = st.t.slice(); perc = st.p.slice();
      step = step % this.total();
      this.changed();
    },
    clear: function () { sections = []; tracks = []; perc = []; step = 0; this.changed(); },

    // a freehand line: smooth = legato melody, jagged = staccato notes on the corners
    fromLine: function (pts, rough, inst, color) {
      if (!pts.length) return;
      var ev = [], off = (Math.floor(pts[0].x / W() * 4) * 4) % STEPS;
      if (rough > 0.42) {
        var cs = pts.filter(function (p) { return p.c; });
        if (cs.length < 3) cs = sampleEven(pts, clamp(Math.round(pts.length / 5), 4, 12));
        cs = sampleEven(cs, Math.min(cs.length, 16));
        var K = cs.length;
        for (var i = 0; i < K; i++) {
          var s = off + Math.round(i * STEPS / K);
          ev.push({ s: s, k: "t", t: tOf(cs[i].y), d: 0.5, v: i % 2 ? 0.45 : 0.65, x: cs[i].x, y: cs[i].y });
          if (K <= 8) ev.push({ s: s + 1, k: "t", t: tOf(cs[i].y), d: 0.4, v: 0.3, x: cs[i].x, y: cs[i].y }); // staccato echo
        }
      } else {
        var n = clamp(Math.round(pathLength(pts) / 70), 3, 10);
        var smp = sampleEven(pts, n);
        var steps = [];
        for (var j = 0; j < smp.length; j++) steps.push(Math.round(j * STEPS / smp.length / 2) * 2);
        for (var q = 0; q < smp.length; q++) {
          var d = (q < smp.length - 1 ? steps[q + 1] : STEPS) - steps[q];
          ev.push({ s: off + steps[q], k: "t", t: tOf(smp[q].y), d: Math.max(2, d), v: 0.5, x: smp[q].x, y: smp[q].y });
        }
      }
      this.addTrack({ kind: "linie", inst: inst, rough: rough, color: color, events: ev });
    },

    // a straight line: a sweeping arpeggio, twice per section
    fromStraight: function (ax, ay, bx, by, inst, color) {
      var n = clamp(Math.round(Math.hypot(bx - ax, by - ay) / 45), 3, 12), ev = [];
      for (var i = 0; i < n; i++) {
        var f = i / (n - 1), x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        ev.push({ s: i, k: "t", t: tOf(y), d: 1.2, v: 0.5, x: x, y: y });
        ev.push({ s: 16 + i, k: "t", t: tOf(y), d: 1.2, v: 0.4, x: x, y: y });
      }
      this.addTrack({ kind: "gerade", inst: inst, rough: 0.25, color: color, events: ev });
    },

    // patterns: each has its own musical character
    fromPattern: function (p, inst, color) {
      if (!p || !p.items.length) return;
      var ev = [], items = p.items, t0 = tOf(p.cy), i;
      if (p.kind === "perlen") {          // ostinato, like a little music box
        var pe = sampleEven(items, Math.min(items.length, 8));
        for (i = 0; i < 8; i++) {
          var a = pe[i % pe.length];
          ev.push({ s: i * 4, k: "t", t: tOf(a.y), d: 1, v: 0.55, x: a.x, y: a.y });
          if (items.length > 8) { var b2 = pe[(i + 3) % pe.length]; ev.push({ s: i * 4 + 2, k: "t", t: tOf(b2.y), d: 1, v: 0.3, x: b2.x, y: b2.y }); }
        }
        this.addTrack({ kind: p.kind, inst: inst, rough: 0.2, color: color, events: ev });
      } else if (p.kind === "boegen") {   // waves: every arch goes up and comes back
        var ar = sampleEven(items, Math.min(items.length, 8));
        for (i = 0; i < ar.length; i++) {
          var s = Math.round(i * STEPS / ar.length);
          ev.push({ s: s, k: "t", t: tOf(ar[i].y), d: 2, v: 0.5, x: ar[i].x, y: ar[i].y });
          ev.push({ s: s + 2, k: "t", t: tOf(ar[i].y) + 0.08, d: 2, v: 0.4, x: ar[i].x, y: ar[i].y });
        }
        this.addTrack({ kind: p.kind, inst: inst, rough: 0.1, color: color, events: ev });
      } else if (p.kind === "spirale") {  // chromatic runs: up, and later down again
        var n = clamp(Math.round((p.turns || 1) * 3), 4, 12);
        for (i = 0; i < n; i++) {
          var it = items[Math.floor(i / n * (items.length - 1))];
          ev.push({ s: i, k: "semi", t: t0, semi: i, d: 0.9, v: 0.45, x: it.x, y: it.y });
          ev.push({ s: 16 + i, k: "semi", t: t0, semi: n - 1 - i, d: 0.9, v: 0.4, x: it.x, y: it.y });
        }
        this.addTrack({ kind: p.kind, inst: inst, rough: 0.3, color: color, events: ev });
      } else if (p.kind === "bluete") {   // arpeggio through the chord, like petals around a centre
        var arp = [0, 1, 2, 3, 4, 3, 2, 1], o = t0 > 0.55 ? 1 : 0, layers = p.layers || 1;
        for (i = 0; i < 16; i++) {
          var pt = items[i % items.length];
          ev.push({ s: i * 2, k: "chord", n: arp[i % 8] + (layers > 2 && i >= 8 ? 2 : 0), o: o, d: 2, v: 0.45, x: pt.x, y: pt.y });
        }
        this.addTrack({ kind: p.kind, inst: inst, rough: 0.15, color: color, events: ev });
      } else if (p.kind === "ringe") {    // slow, deep pulses
        ev.push({ s: 0, k: "chord", n: 0, o: 0, d: 14, v: 0.7, x: p.cx, y: p.cy });
        ev.push({ s: 16, k: "chord", n: 1, o: 0, d: 14, v: 0.55, x: p.cx, y: p.cy });
        if (items.length > 8) {
          ev.push({ s: 8, k: "chord", n: 2, o: 1, d: 6, v: 0.4, x: p.cx, y: p.cy });
          ev.push({ s: 24, k: "chord", n: 3, o: 1, d: 6, v: 0.4, x: p.cx, y: p.cy });
        }
        this.addTrack({ kind: p.kind, inst: inst, rough: 0.05, color: color, events: ev });
      }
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

    // ---------- the clock ----------
    tick: function () {
      if (!this.on || !this.playing || !Z.Audio.ready()) return;
      var now = Z.Audio.now();
      if (nextTime < now - 0.2) nextTime = now + 0.05; // tab was asleep: catch up gently
      while (nextTime < now + 0.15) {
        step = step % this.total();
        this.playStep(step, nextTime, now);
        queue.push({ s: step, t: nextTime });
        nextTime += this.stepDur();
        step++;
      }
    },

    playStep: function (s, T, now) {
      var sec = Math.floor(s / STEPS), local = s % STEPS, h = this.harmonyAt(sec);
      var when = T - now, sd = this.stepDur();
      if (local === 0 && sections.length) {
        setTimeout(function () { if (C.on) Z.Audio.setHarmony(h); }, Math.max(0, when * 1000 - 300));
      }
      for (var i = 0; i < tracks.length; i++) {
        var tr = tracks[i], evs = tr.byStep[local];
        for (var k = 0; k < evs.length; k++) {
          var e = evs[k];
          Z.Audio.play(tr.inst, pitch(e, h), { when: when, dur: e.d * sd, vel: e.v * 0.8, pan: panOf(e.x), rough: tr.rough });
          this.flash(e.x, e.y, when, tr.color, 0.7);
        }
      }
      for (var p = 0; p < perc.length; p++) {
        var pc = perc[p];
        for (var j = 0; j < pc.hits.length; j++) {
          var hit = pc.hits[j];
          if (hit.s !== local) continue;
          Z.Audio.perc(hit.k, { when: when, vel: hit.v * 0.9, pan: pc.pan });
          if (hit.v >= 0.5) this.flash(pc.x, pc.y, when, pc.color, 0.9);
        }
      }
    },

    // light up the spot that is sounding
    flash: function (x, y, when, color, s) {
      setTimeout(function () { Z.FX.ripple(x, y, s, color); }, Math.max(0, when * 1000));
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
