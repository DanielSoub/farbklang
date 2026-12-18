// Sound engine: a soft pad that follows the colour harmony, several soothing instruments,
// soft percussion. Everything flows into a big reverb and a gentle echo.

var Z = window.Z || (window.Z = {});

(function () {
  var ac = null;
  var dry, revSend, dlySend, padFilter, padBus, lfo, lfoGain, master;
  var pads = [];
  var current = -1;
  var live = [];        // sounding voices, oldest first
  var lastOut = null;   // output node of the voice being built
  var muted = false;
  var noiseBuf = null;
  var MAX_VOICES = 56;

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function impulse(sec, decay) {
    var len = Math.floor(ac.sampleRate * sec);
    var buf = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function gain(v, to) {
    var g = ac.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  function osc(type, freq, to, t, stop) {
    var o = ac.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    if (to) o.connect(to);
    o.start(t);
    o.stop(stop);
    return o;
  }

  function noiseSrc(to, t, stop) {
    var s = ac.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.connect(to);
    s.start(t, Math.random() * 0.8);
    s.stop(stop);
    return s;
  }

  function filter(type, freq, q, to) {
    var f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q || 0.7;
    if (to) f.connect(to);
    return f;
  }

  // a sound's output: panned, then sent to dry + reverb + echo
  function route(pan, rev, dly) {
    var input = ac.createGain();
    var node = input;
    if (ac.createStereoPanner) {
      var p = ac.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan || 0));
      input.connect(p);
      node = p;
    }
    node.connect(dry);
    if (rev) node.connect(gain(rev, revSend));
    if (dly) node.connect(gain(dly, dlySend));
    lastOut = input;
    return input;
  }

  // keep track of sounding voices. When there are too many, the OLDEST one fades out
  // quickly, so a new note is never swallowed (it used to be dropped).
  function voice(node) {
    var v = { out: lastOut };
    live.push(v);
    node.onended = function () { var i = live.indexOf(v); if (i >= 0) live.splice(i, 1); };
  }
  function makeRoom() {
    while (live.length >= MAX_VOICES) {
      var v = live.shift();
      if (!v.out) continue;
      var t = ac.currentTime;
      v.out.gain.cancelScheduledValues(t);
      v.out.gain.setValueAtTime(v.out.gain.value, t);
      v.out.gain.setTargetAtTime(0, t, 0.05);
    }
  }
  function busy() {
    if (!ac) return true;
    makeRoom();
    return false;
  }

  function makePad(h) {
    var t = ac.currentTime;
    var g = gain(0, padFilter);
    var oscs = [];
    var chord = Z.PALETTE[h].chord;
    for (var k = 0; k < chord.length; k++) {
      var f = mtof(Z.ROOT + chord[k]);
      var types = ["sawtooth", "triangle"];
      for (var j = 0; j < 2; j++) {
        var o = ac.createOscillator();
        o.type = types[j];
        o.frequency.value = f;
        o.detune.value = (j === 0 ? -7 : 6) + (Math.random() - 0.5) * 6;
        o.connect(gain(j === 0 ? 0.028 : 0.05, g));
        o.start(t);
        oscs.push(o);
      }
    }
    var sub = ac.createOscillator();
    sub.type = "sine";
    sub.frequency.value = mtof(Z.ROOT - 12);
    sub.connect(gain(0.09, g));
    sub.start(t);
    oscs.push(sub);
    g.gain.setTargetAtTime(1, t, 1.2);
    return { g: g, oscs: oscs };
  }

  // ---------------- instruments ----------------
  // every instrument: fn(midi, o) with o = { when, dur, vel, pan, rough }

  var INST = {};

  // the original glassy synth voice: rough = brighter, shorter, buzzier
  INST.glas = function (m, o) {
    var r = o.rough, t = o.t, f = mtof(m), v = o.vel * 0.2;
    var attack = 0.004 + 0.07 * (1 - r);
    var rel = 0.35 + 2.4 * (1 - r);
    var env = gain(0, route(o.pan, 0.45 + (1 - r) * 0.35, 0.22 + r * 0.15));
    var cut = 1100 + r * 3800;
    var filt = filter("lowpass", cut, 0.8 + r * 7, env);
    filt.frequency.setValueAtTime(cut * 1.8, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.5), t + attack + rel * 0.6);
    var end = t + attack + rel + 0.3;
    var o1 = osc("sine", f, gain(1 - r * 0.6, filt), t, end);
    var o2 = osc("sawtooth", f, gain(0.05 + r * 0.45, filt), t, end);
    o2.detune.value = (Math.random() - 0.5) * 14 * r;
    osc("sine", f * 2, gain(0.18 * (1 - r), filt), t, end);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v, t + attack);
    env.gain.setTargetAtTime(0, t + attack, rel / 4);
    voice(o1);
  };

  // soft felt piano: a few harmonics that fade at different speeds
  INST.klavier = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough;
    var bright = Math.max(0.4, 1 - (m - 60) / 50);
    var out = route(o.pan, 0.55, 0.12);
    var lp = filter("lowpass", 2200 + r * 2500, 0.5, out);
    var sum = gain(o.vel * 0.13, lp);
    var amps = [1, 0.45, 0.22, 0.1, 0.05];
    var end = t + 4.5;
    var first = null;
    for (var k = 0; k < amps.length; k++) {
      var g = gain(0, sum);
      var tau = (1.3 - k * 0.2) * bright * (1 - r * 0.6);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amps[k], t + 0.005);
      g.gain.setTargetAtTime(0, t + 0.005, Math.max(0.05, tau));
      if (o.dur) g.gain.setTargetAtTime(0, t + o.dur + 0.2, 0.25); // damper
      var ok = osc("sine", f * (k + 1) * (1 + k * 0.0008), g, t, end);
      if (k === 0) { first = ok; osc("sine", f * 1.0015, g, t, end); } // second string, slightly detuned
    }
    // a whisper of felt hammer
    var hn = gain(0, filter("bandpass", f * 3, 1, sum));
    noiseSrc(hn, t, t + 0.06);
    hn.gain.setValueAtTime(0.25, t);
    hn.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    voice(first);
  };

  // warm string section: detuned saws, slow bow attack, gentle vibrato
  INST.streicher = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough;
    var dur = o.dur || (0.6 + (1 - r) * 1.2);
    var attack = 0.05 + 0.4 * (1 - r);
    var rel = 0.4 + 0.9 * (1 - r);
    var end = t + attack + dur + rel * 3;
    var env = gain(0, route(o.pan, 0.85, 0.1));
    var lp = filter("lowpass", 1300 + r * 1800, 0.4, env);
    var vib = osc("sine", 5.2, null, t, end);
    var vibG = gain(7);
    vib.connect(vibG);
    var first = null;
    [-9, 0, 8].forEach(function (det) {
      var s = osc("sawtooth", f, gain(0.33, lp), t, end);
      s.detune.value = det;
      vibG.connect(s.detune);
      if (!first) first = s;
    });
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(o.vel * 0.19, t + attack);
    env.gain.setTargetAtTime(0, t + attack + dur, rel);
    voice(first);
  };

  // breathy flute: sine plus filtered air
  INST.floete = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough;
    var dur = o.dur || (0.4 + (1 - r) * 0.9);
    var attack = 0.03 + 0.12 * (1 - r);
    var end = t + attack + dur + 2;
    var env = gain(0, route(o.pan, 0.75, 0.3));
    var vib = osc("sine", 4.6, null, t, end);
    var vibG = gain(9);
    vib.connect(vibG);
    var a = osc("sine", f, gain(1, env), t, end);
    vibG.connect(a.detune);
    osc("sine", f * 2, gain(0.08, env), t, end);
    noiseSrc(gain(0.05, filter("bandpass", f * 2, 1.2, env)), t, end);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(o.vel * 0.19, t + attack);
    env.gain.setTargetAtTime(0, t + attack + dur, 0.25);
    voice(a);
  };

  // kalimba-like pluck
  INST.kalimba = function (m, o) {
    var t = o.t, f = mtof(m);
    var env = gain(0, route(o.pan, 0.6, 0.3));
    var a = osc("sine", f, env, t, t + 2.5);
    var bg = gain(0.25, env);
    osc("triangle", f * 2.01, bg, t, t + 2.5);
    bg.gain.setValueAtTime(0.25, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(o.vel * 0.21, t + 0.003);
    env.gain.setTargetAtTime(0, t + 0.003, 0.35 * (1 - o.rough * 0.6));
    voice(a);
  };

  // glassy FM bell
  INST.glocken = function (m, o) {
    var t = o.t, f = mtof(m);
    var env = gain(0, route(o.pan, 0.9, 0.35));
    var car = osc("sine", f, env, t, t + 5);
    var mod = osc("sine", f * 3.5, null, t, t + 5);
    var modG = gain(f * 1.8);
    modG.gain.setValueAtTime(f * 1.8, t);
    modG.gain.exponentialRampToValueAtTime(1, t + 2);
    mod.connect(modG); modG.connect(car.frequency);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(o.vel * 0.13, t + 0.006);
    env.gain.setTargetAtTime(0, t + 0.006, 1.1 * (1 - o.rough * 0.5));
    voice(car);
  };

  // gong / singing bowl: inharmonic partials that bloom and slowly fade
  INST.gong = function (m, o) {
    var t = o.t;
    while (m > 62) m -= 12;
    var f = mtof(m);
    var out = route(o.pan, 1.0, 0.15);
    var lp = filter("lowpass", 500, 0.6, out);
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(2600, t + 0.35);
    lp.frequency.setTargetAtTime(900, t + 0.4, 1.5);
    var sum = gain(o.vel * 0.11, lp);
    var ratios = [1, 1.51, 2.02, 2.74, 3.38, 4.17, 5.03];
    var amps = [1, 0.7, 0.5, 0.38, 0.28, 0.2, 0.14];
    var first = null;
    for (var k = 0; k < ratios.length; k++) {
      var g = gain(0, sum);
      var len = (7 - k * 0.7) * (1 - o.rough * 0.5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amps[k], t + 0.02 + k * 0.01);
      g.gain.setTargetAtTime(0, t + 0.03, len / 3);
      var x = osc("sine", f * ratios[k], g, t, t + len + 1);
      x.frequency.setValueAtTime(f * ratios[k] * 1.006, t);
      x.frequency.exponentialRampToValueAtTime(f * ratios[k], t + 1.5);
      // slow beating
      osc("sine", f * ratios[k] * 1.0025, gain(0.35, g), t, t + len + 1);
      if (!first) first = x;
    }
    voice(first);
  };

  // handpan: round steel tone (fundamental, octave and a soft fifth above), a gentle hand thump
  INST.handpan = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough;
    var out = route(o.pan, 0.7, 0.2);
    var lp = filter("lowpass", 1900 + r * 2000, 0.6, out);
    var sum = gain(o.vel * 0.2, lp);
    var parts = [[1, 1, 1.7], [2, 0.45, 1.0], [3, 0.18, 0.55], [4.03, 0.06, 0.3]]; // ratio, level, decay
    var first = null;
    for (var k = 0; k < parts.length; k++) {
      var g = gain(0, sum);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(parts[k][1], t + 0.008);
      g.gain.setTargetAtTime(0, t + 0.008, parts[k][2] * (1 - r * 0.5) / 2.2);
      var x = osc("sine", f * parts[k][0], g, t, t + 3.5);
      if (!first) first = x;
    }
    var th = gain(0, sum);
    osc("sine", f * 0.5, th, t, t + 0.2);
    th.gain.setValueAtTime(0.45, t);
    th.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    voice(first);
  };

  // ---------------- percussion (soft) ----------------
  var PERC = {
    // tiny finger cymbal: high, shimmering, very quiet
    zimbel: function (t, v, out) {
      var g = gain(0, out);
      var a = osc("sine", 2637, g, t, t + 3);
      osc("sine", 3951 * 1.004, gain(0.6, g), t, t + 3);
      osc("sine", 5274 * 1.011, gain(0.25, g), t, t + 3);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * 0.045, t + 0.002);
      g.gain.setTargetAtTime(0, t + 0.002, 0.6);
      return a;
    },
    kick: function (t, v, out) {
      var g = gain(0, out);
      var o = osc("sine", 110, g, t, t + 0.6);
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * 0.55, t + 0.004);
      g.gain.setTargetAtTime(0, t + 0.004, 0.11);
      return o;
    },
    tom: function (t, v, out) {
      var g = gain(0, out);
      var o = osc("sine", 170, g, t, t + 0.8);
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(105, t + 0.3);
      osc("triangle", 255, gain(0.15, g), t, t + 0.8);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * 0.38, t + 0.004);
      g.gain.setTargetAtTime(0, t + 0.004, 0.16);
      return o;
    },
    frame: function (t, v, out) {
      var g = gain(0, out);
      var o = osc("sine", 240, g, t, t + 0.5);
      o.frequency.setValueAtTime(240, t);
      o.frequency.exponentialRampToValueAtTime(170, t + 0.12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * 0.3, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.003, 0.08);
      var ng = gain(0, filter("bandpass", 1500, 0.9, out));
      noiseSrc(ng, t, t + 0.2);
      ng.gain.setValueAtTime(v * 0.2, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      return o;
    },
    shaker: function (t, v, out) {
      var ng = gain(0, filter("bandpass", 6500, 1.1, out));
      var s = noiseSrc(ng, t, t + 0.15);
      ng.gain.setValueAtTime(0, t);
      ng.gain.linearRampToValueAtTime(v * 0.16, t + 0.012);
      ng.gain.setTargetAtTime(0, t + 0.012, 0.03);
      return s;
    },
    rim: function (t, v, out) {
      var g = gain(0, out);
      var o = osc("sine", 980, g, t, t + 0.2);
      osc("triangle", 1630, gain(0.3, g), t, t + 0.2);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * 0.13, t + 0.002);
      g.gain.setTargetAtTime(0, t + 0.002, 0.03);
      return o;
    },
    brush: function (t, v, out) {
      var ng = gain(0, filter("lowpass", 3800, 0.5, out));
      var s = noiseSrc(ng, t, t + 0.4);
      ng.gain.setValueAtTime(0, t);
      ng.gain.linearRampToValueAtTime(v * 0.1, t + 0.03);
      ng.gain.setTargetAtTime(0, t + 0.03, 0.09);
      return s;
    }
  };

  Z.INSTRUMENTS = [
    { id: "glas", label: "Glas", desc: "klar und schwebend" },
    { id: "klavier", label: "Klavier", desc: "weich, wie mit Filz" },
    { id: "streicher", label: "Streicher", desc: "warm und getragen" },
    { id: "floete", label: "Flöte", desc: "luftig und sanft" },
    { id: "kalimba", label: "Kalimba", desc: "gezupft, verspielt" },
    { id: "glocken", label: "Glocken", desc: "gläserne Klänge" },
    { id: "handpan", label: "Handpan", desc: "rund und warm, wie Stahl" },
    { id: "gong", label: "Gong", desc: "tief und meditativ" }
  ];

  Z.Audio = {
    harmony: 0,
    onHarmony: null,

    init: function () {
      if (ac) { if (ac.state === "suspended") ac.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();

      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      var nd = noiseBuf.getChannelData(0);
      for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

      master = gain(0, ac.destination);
      master.gain.setTargetAtTime(muted ? 0 : 0.9, ac.currentTime, 1.5);
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 3;
      comp.attack.value = 0.01; comp.release.value = 0.4;
      comp.connect(master);

      dry = gain(0.8, comp);

      var rev = ac.createConvolver();
      rev.buffer = impulse(5, 2.8);
      revSend = gain(1, rev);
      rev.connect(gain(0.6, comp));

      var delay = ac.createDelay(2);
      delay.delayTime.value = 0.42;
      var dlyFilter = filter("lowpass", 2200);
      var fb = gain(0.38);
      dlySend = gain(1, delay);
      delay.connect(dlyFilter); dlyFilter.connect(fb); fb.connect(delay);
      dlyFilter.connect(gain(0.45, comp));
      dlyFilter.connect(gain(0.3, revSend));

      padFilter = filter("lowpass", 650, 0.7);
      padBus = gain(0.35);
      padFilter.connect(padBus);
      padBus.connect(dry);
      padBus.connect(gain(0.9, revSend));
      lfo = ac.createOscillator();
      lfo.frequency.value = 0.06;
      lfoGain = gain(250);
      lfo.connect(lfoGain); lfoGain.connect(padFilter.frequency);
      lfo.start();

      // soft ambient "ocean" noise breathing in and out
      var brown = ac.createBuffer(1, ac.sampleRate * 6, ac.sampleRate);
      var bd = brown.getChannelData(0), last = 0;
      for (var k = 0; k < bd.length; k++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[k] = last * 3.5; }
      var noise = ac.createBufferSource();
      noise.buffer = brown; noise.loop = true;
      var nf = filter("lowpass", 420);
      var ambGain = gain(0.035);
      var breath = ac.createOscillator(); breath.frequency.value = 0.07;
      var breathDepth = gain(0.025);
      breath.connect(breathDepth); breathDepth.connect(ambGain.gain);
      noise.connect(nf); nf.connect(ambGain); ambGain.connect(dry); ambGain.connect(gain(0.5, revSend));
      noise.start(); breath.start();

      current = -1;
      this.setHarmony(this.harmony, true);
    },

    now: function () { return ac ? ac.currentTime : 0; },
    ready: function () { return !!ac; },

    setHarmony: function (h, force) {
      if (h === current && !force) return;
      this.harmony = h;
      if (this.onHarmony) this.onHarmony(h);
      if (!ac) return;
      current = h;
      var t = ac.currentTime;
      for (var i = 0; i < pads.length; i++) {
        var p = pads[i];
        p.g.gain.cancelScheduledValues(t);
        p.g.gain.setTargetAtTime(0, t, 0.9);
        for (var k = 0; k < p.oscs.length; k++) p.oscs[k].stop(t + 6);
      }
      pads = [makePad(h)];
    },

    // 0 = quiet and dark, 1 = full and bright (while painting)
    setActivity: function (a) {
      if (!ac) return;
      var t = ac.currentTime;
      padFilter.frequency.setTargetAtTime(500 + a * 2200, t, 0.5);
      padBus.gain.setTargetAtTime(0.3 + a * 0.35, t, 0.7);
    },

    // 0 = calm, 1 = restless (jagged lines make the pad wobble)
    setTension: function (r) {
      if (!ac) return;
      var t = ac.currentTime;
      padFilter.Q.setTargetAtTime(0.7 + r * 9, t, 0.3);
      lfo.frequency.setTargetAtTime(0.06 + r * 4.5, t, 0.3);
      lfoGain.gain.setTargetAtTime(250 + r * 500, t, 0.3);
    },

    // play a note on an instrument. o: { when (sec from now), dur, vel, pan, rough }
    play: function (inst, m, o) {
      if (busy()) return;
      o = o || {};
      var fn = INST[inst] || INST.glas;
      fn(m, {
        t: ac.currentTime + Math.max(0, o.when || 0),
        dur: o.dur || 0,
        vel: o.vel === undefined ? 0.6 : o.vel,
        pan: o.pan || 0,
        rough: Math.max(0, Math.min(1, o.rough || 0))
      });
    },

    // shortcuts used by the free-drawing mode
    note: function (m, o) { this.play("glas", m, o); },
    bell: function (m, o) { this.play("glocken", m, o); },
    pluck: function (m, o) { this.play("kalimba", m, o); },

    perc: function (kind, o) {
      if (busy() || !PERC[kind]) return;
      o = o || {};
      var t = ac.currentTime + Math.max(0, o.when || 0);
      voice(PERC[kind](t, o.vel === undefined ? 0.6 : o.vel, route(o.pan, 0.35, 0.05)));
    },

    // soft whoosh, e.g. when colours run into each other
    swell: function (vel) {
      if (busy()) return;
      var t = ac.currentTime;
      var g = gain(0, route(0, 0.9, 0));
      var f = filter("bandpass", 300, 0.8, g);
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(1800, t + 0.8);
      f.frequency.exponentialRampToValueAtTime(400, t + 2);
      voice(noiseSrc(f, t, t + 2.5));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime((vel || 0.5) * 0.12, t + 0.6);
      g.gain.linearRampToValueAtTime(0, t + 2.2);
    },

    setMuted: function (m) {
      muted = m;
      if (!ac) return;
      master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.3);
    },
    isMuted: function () { return muted; }
  };
})();
