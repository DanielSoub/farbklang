// Sound engine: a soft pad that follows the colour harmony, several soothing instruments,
// soft percussion. Everything flows into a big reverb and a gentle echo.

var Z = window.Z || (window.Z = {});

(function () {
  var ac = null;
  var dry, revSend, dlySend, padFilter, padBus, lfo, lfoGain, master;
  var fx = {}, padOff = false, padBase = 0;  // master effects for the perform mode (EQ, filter, hall, echo)
  var pads = [];
  var current = -1;
  var live = [];        // sounding voices, oldest first
  var lastOut = null;   // output node of the voice being built
  var muted = false;
  var noiseBuf = null;
  // how many notes may sound at once – fewer on phones, so the sound never chokes
  var SMALL_DEVICE = (navigator.hardwareConcurrency || 4) <= 4 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  var MAX_VOICES = SMALL_DEVICE ? 30 : 44;
  var MAX_STARTS = SMALL_DEVICE ? 14 : 20;  // new notes per 100 ms; more are left out
  var building = null;                      // sound sources of the note being built
  var starts = [];                          // start times of recent notes (for the limit)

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
    if (building) building.push(o);
    return o;
  }

  function noiseSrc(to, t, stop) {
    var s = ac.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.connect(to);
    s.start(t, Math.random() * 0.8);
    s.stop(stop);
    if (building) building.push(s);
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
      p.pan.value = isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0;
      input.connect(p);
      node = p;
    }
    node.connect(dry);
    if (rev) node.connect(gain(rev, revSend));
    if (dly) node.connect(gain(dly, dlySend));
    lastOut = input;
    return input;
  }

  // keep track of sounding voices. When there are too many, the OLDEST one fades out quickly
  // AND its sound sources are really stopped (before, they kept running silently in the
  // background – with lots of drawing hundreds piled up and the sound choked).
  function voice(node) {
    var v = { out: lastOut, srcs: building || [node] };
    live.push(v);
    node.onended = function () { var i = live.indexOf(v); if (i >= 0) live.splice(i, 1); };
  }
  function silence(v) {
    var t = ac.currentTime;
    if (v.out) {
      v.out.gain.cancelScheduledValues(t);
      v.out.gain.setValueAtTime(v.out.gain.value, t);
      v.out.gain.setTargetAtTime(0, t, 0.03);
    }
    for (var i = 0; i < v.srcs.length; i++) { try { v.srcs[i].stop(t + 0.12); } catch (e) {} }
  }
  function makeRoom() {
    while (live.length >= MAX_VOICES) silence(live.shift());
  }
  // false = this note may be played. Too many new notes in a moment are left out.
  function busy() {
    if (!ac) return true;
    if (ac.state !== "running" && ac.state !== "closed") { try { ac.resume(); } catch (e) {} }
    var now = ac.currentTime;
    while (starts.length && starts[0] < now - 0.1) starts.shift();
    if (starts.length >= MAX_STARTS) return true;
    starts.push(now);
    makeRoom();
    return false;
  }
  // build one note: collect its sources so it can be stopped properly
  function build(fn) {
    building = [];
    try { fn(); } catch (e) { /* a broken note must never break the sound */ }
    building = null;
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

  var INST = {};

  // ---- helpers for more natural instruments ----
  var waves = {};
  // a waveform made of harmonics with the given strengths (cached)
  function pwave(key, amps) {
    if (waves[key]) return waves[key];
    var re = new Float32Array(amps.length + 1), im = new Float32Array(amps.length + 1);
    for (var i = 0; i < amps.length; i++) im[i + 1] = amps[i];
    waves[key] = ac.createPeriodicWave(re, im, { disableNormalization: false });
    return waves[key];
  }
  function wosc(key, amps, freq, to, t, stop) {
    var o = ac.createOscillator();
    o.setPeriodicWave(pwave(key, amps));
    o.frequency.value = freq;
    if (to) o.connect(to);
    o.start(t); o.stop(stop);
    if (building) building.push(o);
    return o;
  }
  // a short burst of filtered noise (hammer, breath, click, bow)
  function burst(to, t, len, type, freq, q, level) {
    var g = gain(0, filter(type, freq, q, to));
    noiseSrc(g, t, t + len + 0.05);
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    return g;
  }
  // vibrato that starts gently after a moment, like a real player
  function lateVibrato(target, t, end, rate, cents, delay) {
    var lfo = osc("sine", rate, null, t, end);
    var depth = gain(0);
    lfo.connect(depth);
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + delay);
    depth.gain.linearRampToValueAtTime(cents, t + delay + 0.6);
    for (var i = 0; i < target.length; i++) depth.connect(target[i].detune);
  }
  function clamp01(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---------------- instruments ----------------
  // every instrument: fn(midi, o) with o = { t, dur, vel, pan, rough }

  // Glass: a rubbed crystal glass – a pure tone that swells in, shimmering softly
  INST.glas = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough, v = o.vel;
    var attack = 0.03 + 0.22 * (1 - r), hold = o.dur || (0.3 + (1 - r) * 0.8);
    var end = t + attack + hold + 3;
    var env = gain(0, route(o.pan, 0.75, 0.25));
    var shimmer = gain(1, env);
    var trem = osc("sine", 5.2 + Math.random(), null, t, end), tg = gain(0.06);
    trem.connect(tg); tg.connect(shimmer.gain);
    var a = osc("sine", f, shimmer, t, end);
    osc("sine", f * 1.0018, gain(0.5, shimmer), t, end);   // a second glass, slightly apart: soft beating
    osc("sine", f * 2.005, gain(0.1, shimmer), t, end);
    osc("sine", f * 3.01, gain(0.035 + r * 0.05, shimmer), t, end);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v * 0.13, t + attack);
    env.gain.setTargetAtTime(v * 0.1, t + attack, 0.3);
    env.gain.setTargetAtTime(0, t + attack + hold, 0.5 + (1 - r) * 0.5);
    voice(a);
  };

  // Felt piano: three slightly detuned strings, bright at the hammer stroke and warmer as it rings,
  // a fast first decay and a long soft tail, a little wooden body and hammer noise
  INST.klavier = function (m, o) {
    var t = o.t, f = mtof(m), v = o.vel, r = o.rough;
    var low = clamp01((72 - m) / 30, 0, 1);              // low notes ring longer
    var tail = 1.2 + low * 2.6;
    var end = t + (o.dur ? Math.min(o.dur + 1.5, tail * 3) : tail * 3) + 0.3;
    var out = route(o.pan, 0.5, 0.08);
    var body = filter("peaking", 240, 1, out); body.gain.value = 4;
    var lp = filter("lowpass", 1000, 0.5, body);
    var bright = Math.min(9000, f * (5 + v * 9 + r * 6));
    lp.frequency.setValueAtTime(bright, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(380, f * 1.6), t + 0.6 + tail * 0.8);
    var amp = gain(0, lp);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(v * 0.2, t + 0.004);
    amp.gain.setTargetAtTime(v * 0.08, t + 0.006, 0.16);      // quick first fall
    amp.gain.setTargetAtTime(0, t + 0.35, tail / 2.6);        // long soft tail
    if (o.dur) amp.gain.setTargetAtTime(0, t + o.dur + 0.25, 0.22); // damper
    var harm = [1, 0.62, 0.38, 0.27, 0.18, 0.13, 0.09, 0.07, 0.05, 0.035, 0.025, 0.018];
    var first = null;
    [-1.6, 0.2, 1.9].forEach(function (c) {
      var s = wosc("piano", harm, f, gain(0.34, amp), t, end);
      s.detune.value = c;
      if (!first) first = s;
    });
    burst(out, t, 0.035, "bandpass", Math.min(4200, f * 5), 0.8, v * 0.05); // felt hammer
    burst(out, t, 0.08, "lowpass", 180, 0.7, v * 0.06);                    // soft thump of the key
    voice(first);
  };

  // Strings: a small section (several players, slightly apart), slow bow, the body of the
  // instrument (resonances), a little bow noise and a vibrato that comes in after a moment
  INST.streicher = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough, v = o.vel;
    var dur = o.dur || (0.6 + (1 - r) * 1.3);
    var attack = 0.06 + 0.45 * (1 - r);
    var rel = 0.35 + 0.8 * (1 - r);
    var end = t + attack + dur + rel * 4;
    var env = gain(0, route(o.pan, 0.85, 0.08));
    var lp = filter("lowpass", 2600 + r * 1500, 0.5, env);
    var f3 = filter("peaking", 2700, 1.4, lp); f3.gain.value = 3;
    var f2 = filter("peaking", 1050, 1.2, f3); f2.gain.value = 3;
    var f1 = filter("peaking", 290, 1.1, f2); f1.gain.value = 5;
    var hp = filter("highpass", 110, 0.6, f1);
    var players = [], first = null;
    [-11, -4, 3, 9].forEach(function (c) {
      var s = osc("sawtooth", f, gain(0.22, hp), t, end);
      s.detune.value = c + (Math.random() - 0.5) * 4;
      // each player drifts a tiny bit
      var dr = osc("sine", 0.2 + Math.random() * 0.3, null, t, end), dg = gain(3);
      dr.connect(dg); dg.connect(s.detune);
      players.push(s);
      if (!first) first = s;
    });
    lateVibrato(players, t, end, 5.4, 11, 0.3);
    var bow = gain(0, filter("bandpass", Math.min(5000, f * 3), 1.5, env));
    noiseSrc(bow, t, end);
    bow.gain.setValueAtTime(0, t);
    bow.gain.linearRampToValueAtTime(0.05 + r * 0.05, t + attack * 0.6);
    bow.gain.setTargetAtTime(0.015, t + attack, 0.3);
    bow.gain.setTargetAtTime(0, t + attack + dur, rel);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v * 0.13, t + attack);
    env.gain.setTargetAtTime(v * 0.11, t + attack, 0.5);
    env.gain.setTargetAtTime(0, t + attack + dur, rel);
    voice(first);
  };

  // Flute: a soft hollow tone, lots of breath, a little "chiff" when the note starts,
  // and a gentle vibrato that sets in late
  INST.floete = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough, v = o.vel;
    var dur = o.dur || (0.4 + (1 - r) * 0.9);
    var attack = 0.05 + 0.1 * (1 - r);
    var end = t + attack + dur + 1.6;
    var env = gain(0, route(o.pan, 0.75, 0.28));
    var tone = wosc("flute", [1, 0.28, 0.1, 0.045, 0.02], f, gain(1, env), t, end);
    lateVibrato([tone], t, end, 4.8, 9, 0.25);
    var trem = osc("sine", 4.8, null, t, end), tg = gain(0.04);
    trem.connect(tg); tg.connect(env.gain);
    var breath = gain(0, filter("bandpass", f, 3, env));
    noiseSrc(breath, t, end);
    breath.gain.setValueAtTime(0, t);
    breath.gain.linearRampToValueAtTime(0.32, t + attack);
    breath.gain.setTargetAtTime(0.18, t + attack, 0.2);
    var air = gain(0, filter("highpass", 3500, 0.5, env));
    noiseSrc(air, t, end);
    air.gain.setValueAtTime(0.05, t);
    air.gain.setTargetAtTime(0.02, t + attack, 0.2);
    burst(env, t, 0.03, "bandpass", Math.min(6000, f * 2.5), 2, 0.5);  // chiff
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v * 0.2, t + attack);
    env.gain.setTargetAtTime(v * 0.17, t + attack, 0.3);
    env.gain.setTargetAtTime(0, t + attack + dur, 0.18);
    voice(tone);
  };

  // Kalimba: a plucked metal tine on a little wooden box – a clean tone with short,
  // high overtones that vanish fast, a soft click and the hollow box
  INST.kalimba = function (m, o) {
    var t = o.t, f = mtof(m), v = o.vel, r = o.rough;
    var out = route(o.pan, 0.55, 0.28);
    var box = filter("peaking", 520, 1.3, out); box.gain.value = 5;
    var env = gain(0, box);
    var a = osc("sine", f, env, t, t + 3);
    a.frequency.setValueAtTime(f * 1.006, t);
    a.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v * 0.24, t + 0.002);
    env.gain.setTargetAtTime(0, t + 0.002, 0.45 * (1 - r * 0.5));
    [[5.95, 0.22, 0.05], [16.4, 0.08, 0.018], [2.0, 0.06, 0.3]].forEach(function (p) {
      if (f * p[0] > 15000) return;
      var g = gain(0, out);
      osc("sine", f * p[0], g, t, t + 1);
      g.gain.setValueAtTime(v * p[1] * 0.24, t);
      g.gain.setTargetAtTime(0, t + 0.001, p[2]);
    });
    burst(out, t, 0.012, "highpass", 2500, 0.7, v * 0.05);  // fingernail click
    voice(a);
  };

  // Bells (glockenspiel / celesta): a struck metal bar – its overtones are not whole multiples
  // (2.76×, 5.4×, 8.9×), the high ones fade quickly, a bright strike at the start
  INST.glocken = function (m, o) {
    var t = o.t, f = mtof(m), v = o.vel, r = o.rough;
    var out = route(o.pan, 0.85, 0.32);
    var parts = [[1, 1, 1.5], [2.76, 0.4, 0.5], [5.4, 0.2, 0.22], [8.93, 0.09, 0.1]];
    var first = null;
    for (var k = 0; k < parts.length; k++) {
      if (f * parts[k][0] > 16000) continue;
      var g = gain(0, out);
      var s = osc("sine", f * parts[k][0], g, t, t + 5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * 0.12 * parts[k][1], t + 0.002);
      g.gain.setTargetAtTime(0, t + 0.002, parts[k][2] * (1 - r * 0.5));
      if (!first) first = s;
    }
    burst(out, t, 0.01, "bandpass", Math.min(9000, f * 6), 1, v * 0.04);  // mallet strike
    voice(first);
  };

  // Gong / singing bowl: inharmonic partials that bloom and slowly fade, with a soft metallic wash
  INST.gong = function (m, o) {
    var t = o.t;
    while (m > 62) m -= 12;
    var f = mtof(m);
    var out = route(o.pan, 1.0, 0.15);
    var lp = filter("lowpass", 500, 0.6, out);
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.linearRampToValueAtTime(950, t + 0.9);    // soft and dark, blooms slowly
    lp.frequency.setTargetAtTime(520, t + 1.0, 2.5);
    var sum = gain(o.vel * 0.05, lp);
    var ratios = [1, 1.51, 2.02, 2.74, 3.38, 4.17, 5.03];
    var amps = [1, 0.7, 0.5, 0.38, 0.28, 0.2, 0.14];
    var first = null;
    for (var k = 0; k < ratios.length; k++) {
      var g = gain(0, sum);
      var len = (11 - k * 1.1) * (1 - o.rough * 0.4);       // rings out much longer
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amps[k], t + 0.3 + k * 0.05);  // a gentle swell instead of a hit
      g.gain.setTargetAtTime(0, t + 0.15, len / 3);
      var x = osc("sine", f * ratios[k], g, t, t + len + 1);
      x.frequency.setValueAtTime(f * ratios[k] * 1.006, t);
      x.frequency.exponentialRampToValueAtTime(f * ratios[k], t + 1.5);
      osc("sine", f * ratios[k] * 1.0025, gain(0.35, g), t, t + len + 1); // slow beating
      if (!first) first = x;
    }
    var wash = gain(0, filter("bandpass", 3200, 0.8, out));
    noiseSrc(wash, t, t + 4);
    wash.gain.setValueAtTime(0, t);
    wash.gain.linearRampToValueAtTime(o.vel * 0.0025, t + 0.6);
    wash.gain.setTargetAtTime(0, t + 0.6, 1.4);
    voice(first);
  };

  // Handpan: a round steel note – fundamental, octave and a fifth above tuned in, struck softly
  // with the hand; a gentle "breathing" from two close partials, the hollow body underneath
  INST.handpan = function (m, o) {
    var t = o.t, f = mtof(m), r = o.rough, v = o.vel;
    var out = route(o.pan, 0.7, 0.2);
    var bodyf = filter("peaking", Math.max(120, f * 0.5), 1.5, out); bodyf.gain.value = 4;
    var lp = filter("lowpass", 1, 0.6, bodyf);
    lp.frequency.setValueAtTime(2600 + r * 2000, t);
    lp.frequency.setTargetAtTime(1200, t + 0.05, 0.6);
    var sum = gain(v * 0.2, lp);
    var parts = [[1, 1, 2.0], [1.0021, 0.35, 2.0], [2, 0.42, 1.1], [3, 0.16, 0.6], [4.03, 0.05, 0.3]];
    var first = null;
    for (var k = 0; k < parts.length; k++) {
      var g = gain(0, sum);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(parts[k][1], t + 0.012);
      g.gain.setTargetAtTime(0, t + 0.012, parts[k][2] * (1 - r * 0.5) / 2.2);
      var x = osc("sine", f * parts[k][0], g, t, t + 4);
      if (!first) first = x;
    }
    burst(sum, t, 0.06, "lowpass", 300, 0.7, 0.35); // soft hand
    voice(first);
  };

  // ---------------- sampled instruments ----------------
  // Real recorded notes (FluidR3_GM SoundFont by Frank Wen, CC BY 3.0) in assets/instruments/,
  // made smoother: soft fade-in, gently filtered highs, more room, doubled voices for strings and
  // e-piano, natural fade-out. Until the files are loaded (or offline), the synth versions play.
  var SAMPLE_NOTES = ["C3", "Eb3", "Gb3", "A3", "C4", "Eb4", "Gb4", "A4", "C5", "Eb5", "Gb5", "A5", "C6"];
  var SAMPLED = {
    glas:      { dir: "vibraphone", lp: 5200, attack: 0.008, rel: 1.4, gain: 0.95, rev: 0.75, dly: 0.3 },
    klavier:   { dir: "klavier",    lp: 3600, attack: 0.005, rel: 0.6, damper: true, gain: 1.0, rev: 0.6, dly: 0.12 },
    epiano:    { dir: "epiano",     lp: 3000, attack: 0.006, rel: 0.9, damper: true, gain: 1.05, rev: 0.65, dly: 0.25, chorus: 6 },
    harfe:     { dir: "harfe",      lp: 4600, attack: 0.004, rel: 1.6, gain: 1.05, rev: 0.8, dly: 0.2 },
    streicher: { dir: "streicher",  lp: 2600, attack: 0.32, rel: 1.5, sustain: true, gain: 1.05, rev: 0.95, dly: 0.06, chorus: 6, three: true, vib: 5 },
    floete:    { dir: "floete",     lp: 4200, attack: 0.07, rel: 0.45, sustain: true, gain: 0.85, rev: 0.8, dly: 0.3 },
    kalimba:   { dir: "kalimba",    lp: 5200, attack: 0.003, rel: 1.0, gain: 1.15, rev: 0.6, dly: 0.3 },
    glocken:   { dir: "celesta",    lp: 6000, attack: 0.004, rel: 1.6, gain: 0.95, rev: 0.9, dly: 0.35 },
    handpan:   { dir: "handpan",    lp: 1700, attack: 0.014, rel: 1.8, gain: 1.15, rev: 0.8, dly: 0.2 }
  };
  var buffers = {}; // id -> { midi: AudioBuffer }

  function noteMidi(n) {
    var map = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
    var mm = n.match(/^([A-G]b?)(\d)$/);
    return 12 * (+mm[2] + 1) + map[mm[1]]; // C4 = 60
  }

  function loadInstrument(id) {
    var cfg = SAMPLED[id];
    if (!cfg || buffers[id] || !window.fetch) return Promise.resolve();
    var bufs = buffers[id] = {};
    return Promise.all(SAMPLE_NOTES.map(function (n) {
      return fetch("assets/instruments/" + cfg.dir + "/" + n + ".mp3")
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (data) {
          return new Promise(function (ok, bad) { ac.decodeAudioData(data, ok, bad); });
        })
        .then(function (buf) { bufs[noteMidi(n)] = buf; })
        .then(null, function () {});
    }));
  }
  // the chosen instrument first, then all the others
  function loadAll(first) {
    var ids = Object.keys(SAMPLED);
    ids.sort(function (a, b) { return (a === first ? -1 : 0) - (b === first ? -1 : 0); });
    var chain = Promise.resolve();
    ids.forEach(function (id) { chain = chain.then(function () { return loadInstrument(id); }); });
  }
  function sampleReady(id) {
    var b = buffers[id];
    return b && Object.keys(b).length >= 6;
  }

  function playSample(id, m, o) {
    var cfg = SAMPLED[id], bufs = buffers[id];
    var best = null, bd = 1e9;
    for (var k in bufs) { var d = Math.abs(m - k); if (d < bd) { bd = d; best = +k; } }
    var buf = bufs[best], rate = Math.pow(2, (m - best) / 12);
    var t = o.t, v = o.vel, r = o.rough;
    var out = route(o.pan, cfg.rev, cfg.dly);
    var lp = filter("lowpass", Math.min(12000, cfg.lp * (0.75 + v * 0.45 + r * 0.6)), 0.5, out);
    var env = gain(0, lp);
    var lvl = Math.pow(v, 1.15) * 0.62 * cfg.gain;
    var len = buf.duration / rate, stop = t + len;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(lvl, t + cfg.attack);
    if (cfg.sustain) {
      var hold = Math.min(o.dur || (0.5 + (1 - r) * 1.0), Math.max(0.3, len - cfg.attack - 0.7));
      env.gain.setTargetAtTime(0, t + cfg.attack + hold, cfg.rel / 3);
      stop = Math.min(stop, t + cfg.attack + hold + cfg.rel * 2);
    } else if (cfg.damper && o.dur) {
      env.gain.setTargetAtTime(0, t + o.dur + 0.35, cfg.rel / 3);
      stop = Math.min(stop, t + o.dur + 0.35 + cfg.rel * 2);
    } else {
      env.gain.setTargetAtTime(0, t + Math.min(len * 0.7, 0.4 + (1 - r) * 2.5), cfg.rel / 2);
    }
    if (r > 0.5) env.gain.setTargetAtTime(0, t + 0.12 + (1 - r) * 0.4, 0.12); // jagged = short and plucky
    var dets = cfg.chorus ? (cfg.three ? [-cfg.chorus, 0, cfg.chorus] : [-cfg.chorus, cfg.chorus]) : [0], first = null;
    // a gentle, slow vibrato (makes held notes breathe instead of sounding mechanical)
    var vibG = null;
    if (cfg.vib) {
      var lfo = osc("sine", 4.6 + Math.random() * 0.8, null, t, stop + 0.1);
      vibG = gain(0);
      lfo.connect(vibG);
      vibG.gain.setValueAtTime(0, t);
      vibG.gain.linearRampToValueAtTime(cfg.vib, t + 0.7);
    }
    for (var i = 0; i < dets.length; i++) {
      var src = ac.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      if (src.detune) {
        src.detune.value = dets[i] + (Math.random() - 0.5) * 3;
        if (vibG) vibG.connect(src.detune);
      }
      src.connect(gain(dets.length > 2 ? 0.48 : dets.length > 1 ? 0.62 : 1, env));
      src.start(t);
      src.stop(stop + 0.05);
      if (building) building.push(src);
      if (!first) first = src;
    }
    voice(first);
  }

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
    { id: "glas", label: "Vibraphon", desc: "weich schimmernd" },
    { id: "klavier", label: "Klavier", desc: "warm und klar" },
    { id: "epiano", label: "E-Piano", desc: "samtig, wie ein Rhodes" },
    { id: "harfe", label: "Harfe", desc: "zart gezupft" },
    { id: "streicher", label: "Streicher", desc: "warm und getragen" },
    { id: "floete", label: "Flöte", desc: "luftig und sanft" },
    { id: "kalimba", label: "Kalimba", desc: "gezupft, verspielt" },
    { id: "glocken", label: "Celesta", desc: "zarte Glöckchen" },
    { id: "handpan", label: "Handpan", desc: "rund, wie Stahl" },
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

      // master effects: everything runs through EQ (bass / mid / treble) and a sweep filter
      var bus = gain(1);
      fx.low = filter("lowshelf", 180, 0.7);
      fx.mid = filter("peaking", 1000, 0.8);
      fx.high = filter("highshelf", 4500, 0.7);
      fx.lp = filter("lowpass", 20000, 1.2);
      fx.hp = filter("highpass", 20, 0.7);
      bus.connect(fx.low); fx.low.connect(fx.mid); fx.mid.connect(fx.high); fx.high.connect(fx.lp); fx.lp.connect(fx.hp); fx.hp.connect(comp);

      dry = gain(0.8, bus);

      var rev = ac.createConvolver();
      rev.buffer = impulse(5, 2.8);
      revSend = gain(1, rev);
      fx.revRet = gain(0.6, bus);
      rev.connect(fx.revRet);

      var delay = ac.createDelay(2);
      delay.delayTime.value = 0.42;
      var dlyFilter = filter("lowpass", 2200);
      var fb = gain(0.38);
      fx.delay = delay; fx.fb = fb;
      dlySend = gain(1, delay);
      delay.connect(dlyFilter); dlyFilter.connect(fb); fb.connect(delay);
      fx.dlyRet = gain(0.45, bus);
      dlyFilter.connect(fx.dlyRet);
      dlyFilter.connect(gain(0.3, revSend));

      padFilter = filter("lowpass", 650, 0.7);
      padBus = gain(0);
      padFilter.connect(padBus);
      padBus.connect(dry);
      padBus.connect(gain(0.9, revSend));
      lfo = ac.createOscillator();
      lfo.frequency.value = 0.06;
      lfoGain = gain(250);
      lfo.connect(lfoGain); lfoGain.connect(padFilter.frequency);
      lfo.start();

      // (no constant background sound: the pad only sounds while painting or while a piece plays)

      current = -1;
      this.setHarmony(this.harmony, true);
      loadAll(Z.UI ? Z.UI.instrument : "glas");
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
      pads = []; // no held background chord any more: the colour only sets the key
    },

    // 0 = quiet and dark, 1 = full and bright (while painting)
    setActivity: function (a) {
      if (!ac) return;
      var t = ac.currentTime;
      padFilter.frequency.setTargetAtTime(500 + a * 2200, t, 0.5);
      // painting brings the soft chord in; at rest it is silent (unless a piece is playing)
      // (the held background chord is gone)
    },

    // 0 = calm, 1 = restless (jagged lines make the pad wobble)
    setTension: function (r) {
      if (!ac) return;
      var t = ac.currentTime;
      padFilter.Q.setTargetAtTime(0.7 + r * 9, t, 0.3);
      lfo.frequency.setTargetAtTime(0.06 + r * 4.5, t, 0.3);
      lfoGain.gain.setTargetAtTime(Math.min(250 + r * 500, 420), t, 0.3); // keeps the pad filter safely above 0 Hz
    },

    // play a note on an instrument. o: { when (sec from now), dur, vel, pan, rough }
    play: function (inst, m, o) {
      o = o || {};
      if (!isFinite(m)) return;            // never feed broken numbers into the sound
      if (busy()) return;
      var num = function (x, d) { return isFinite(x) ? x : d; };
      var opts = {
        t: ac.currentTime + Math.max(0, num(o.when, 0)),
        dur: Math.max(0, num(o.dur, 0)),
        vel: Math.max(0, Math.min(1.2, num(o.vel, 0.6))),
        pan: num(o.pan, 0),
        rough: Math.max(0, Math.min(1, num(o.rough, 0)))
      };
      m = Math.max(24, Math.min(108, m));
      var fn = INST[inst] || INST.glas;
      build(function () {
        if (sampleReady(inst)) playSample(inst, m, opts);
        else fn(m, opts);
      });
    },

    // a soft chord when a colour is chosen: it swells in gently and fades away within a few seconds
    colorChime: function (h) {
      if (!ac || busy()) return;
      var t = ac.currentTime, chord = Z.PALETTE[h].chord;
      building = [];
      var out = route(0, 0.9, 0.15);
      var lp = filter("lowpass", 1800, 0.5, out);
      var env = gain(0, lp);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.11, t + 0.35);
      env.gain.setTargetAtTime(0, t + 0.5, 0.75);   // gone after about 3 seconds
      var first = null;
      for (var k = 0; k < 4; k++) {
        var f = mtof(Z.ROOT + 12 + chord[k % chord.length]);
        var o1 = osc("sine", f, gain(0.5, env), t + k * 0.06, t + 4.2);
        var o2 = osc("triangle", f * 1.003, gain(0.18, env), t + k * 0.06, t + 4.2);
        o2.detune.value = 4;
        if (!first) first = o1;
      }
      voice(first);
      building = null;
    },

    // shortcuts used by the free-drawing mode
    note: function (m, o) { this.play("glas", m, o); },
    bell: function (m, o) { this.play("glocken", m, o); },
    pluck: function (m, o) { this.play("kalimba", m, o); },

    perc: function (kind, o) {
      if (!PERC[kind] || busy()) return;
      o = o || {};
      var t = ac.currentTime + Math.max(0, isFinite(o.when) ? o.when : 0);
      var v = isFinite(o.vel) ? o.vel : 0.6;
      build(function () { voice(PERC[kind](t, v, route(o.pan, 0.35, 0.05))); });
    },

    // soft whoosh, e.g. when colours run into each other
    swell: function (vel) {
      if (busy()) return;
      building = [];
      var t = ac.currentTime;
      var g = gain(0, route(0, 0.9, 0));
      var f = filter("bandpass", 300, 0.8, g);
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(1800, t + 0.8);
      f.frequency.exponentialRampToValueAtTime(400, t + 2);
      voice(noiseSrc(f, t, t + 2.5));
      building = null;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime((vel || 0.5) * 0.12, t + 0.6);
      g.gain.linearRampToValueAtTime(0, t + 2.2);
    },

    // everything you hear, as a stream (for recording)
    recordStream: function () {
      if (!ac || !ac.createMediaStreamDestination) return null;
      if (!fx.rec) { fx.rec = ac.createMediaStreamDestination(); master.connect(fx.rec); }
      return fx.rec.stream;
    },

    // for checking: how many notes are sounding, state of the sound engine
    stats: function () { return { live: live.length, max: MAX_VOICES, state: ac ? ac.state : "none" }; },

    // which instruments are loaded as real recordings (id -> number of notes)
    samplesLoaded: function () { var o = {}; for (var k in buffers) o[k] = Object.keys(buffers[k]).length; return o; },

    // ---------- perform mode effects ----------
    // EQ in dB (-12 … +12)
    setEQ: function (low, mid, high) {
      if (!ac) return;
      var t = ac.currentTime;
      fx.low.gain.setTargetAtTime(low, t, 0.05);
      fx.mid.gain.setTargetAtTime(mid, t, 0.05);
      fx.high.gain.setTargetAtTime(high, t, 0.05);
    },
    // sweep filter: x 0..1 (0.5 = open). Left = dark (low-pass), right = thin (high-pass)
    setSweep: function (x, glide) {
      if (!ac) return;
      var t = ac.currentTime, g = glide || 0.04;
      var lp = x < 0.5 ? 220 * Math.pow(20000 / 220, x / 0.5) : 20000;
      var hp = x > 0.5 ? 20 * Math.pow(2500 / 20, (x - 0.5) / 0.5) : 20;
      fx.lp.frequency.setTargetAtTime(lp, t, g);
      fx.hp.frequency.setTargetAtTime(hp, t, g);
    },
    // hall: 0..1 (0.45 = as before)
    setHall: function (v) { if (ac) fx.revRet.gain.setTargetAtTime(v * 1.35, ac.currentTime, 0.1); },
    // echo: amount 0..1 (0.45 = as before), feedback 0..0.85
    setEcho: function (amount, feedback, glide) {
      if (!ac) return;
      var t = ac.currentTime, g = glide || 0.08;
      fx.dlyRet.gain.setTargetAtTime(amount, t, g);
      if (feedback !== undefined) fx.fb.gain.setTargetAtTime(Math.min(0.85, feedback), t, g);
    },
    setEchoTime: function (sec) { if (ac) fx.delay.delayTime.setTargetAtTime(Math.min(1.9, sec), ac.currentTime, 0.05); },
    // the soft chord pad ("sound carpet") on / off
    setPadOn: function (on) { padOff = !on; if (ac) padBus.gain.setTargetAtTime(on ? padBase : 0, ac.currentTime, 0.3); },
    // how loud the soft chord is at rest (0 = silent; a playing piece sets it a little higher)
    setPadBase: function () {},

    setMuted: function (m) {
      muted = m;
      if (!ac) return;
      master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.3);
    },
    isMuted: function () { return muted; }
  };
})();
