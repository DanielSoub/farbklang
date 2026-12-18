// Perform mode ("Aufführen"): the finished piece keeps playing and you play the effects live.
// - the picture becomes an effects pad: left/right = filter sweep (left dark, right thin),
//   up = more echo, flying away. Let go and everything glides back.
// - EQ (bass / mid / treble), hall, echo amount and echo rhythm
// - melodies, rhythm and the sound carpet can be switched off and on (for breaks and drops)

var Z = window.Z || (window.Z = {});

(function () {
  var NEUTRAL = { low: 0, mid: 0, high: 0, hall: 0.45, echo: 0.45, fb: 0.38 };
  var st = { low: 0, mid: 0, high: 0, hall: 0.45, echo: 0.45, rhythm: 3, mel: true, perc: true, pad: true, auto: true };
  var touch = null; // {x, y} while the finger is on the pad
  var RHYTHMS = [{ steps: 2, label: "1/8" }, { steps: 4, label: "1/4" }, { steps: 3, label: "punktiert" }];
  var rIdx = 2;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  Z.Perform = {
    on: false,

    // apply all settings to the sound
    apply: function () {
      var A = Z.Audio;
      A.setEQ(st.low, st.mid, st.high);
      A.setHall(st.hall);
      A.setEcho(st.echo, NEUTRAL.fb);
      this.syncEcho();
      Z.Compose.mute.mel = !st.mel;
      Z.Compose.mute.perc = !st.perc;
      Z.Compose.mute.auto = !st.auto;
      A.setPadOn(st.pad);
    },
    // the echo follows the tempo of the piece
    syncEcho: function () {
      if (!this.on) return;
      Z.Audio.setEchoTime(Z.Compose.stepDur() * RHYTHMS[rIdx].steps);
    },

    enter: function () {
      this.on = true;
      Z.Audio.init();
      this.build();
      this.apply();
    },
    // back to drawing: the sound is as it was before
    leave: function () {
      if (!this.on) return;
      this.on = false;
      touch = null;
      var A = Z.Audio;
      A.setEQ(0, 0, 0); A.setSweep(0.5, 0.2); A.setHall(NEUTRAL.hall); A.setEcho(NEUTRAL.echo, NEUTRAL.fb);
      A.setEchoTime(0.42); A.setPadOn(true);
      Z.Compose.mute.mel = false; Z.Compose.mute.perc = false; Z.Compose.mute.auto = false;
    },

    // ---------- the effects pad (the whole picture) ----------
    down: function (x, y) { touch = { x: x, y: y }; this.move(x, y); },
    move: function (x, y) {
      if (!touch) return;
      touch.x = x; touch.y = y;
      var W = Z.Layers.W, H = Z.Layers.H, up = Math.max(0, Math.min(1, 1 - y / H));
      Z.Audio.setSweep(Math.max(0, Math.min(1, x / W)));
      Z.Audio.setEcho(st.echo + up * 0.8, NEUTRAL.fb + up * 0.42); // higher = more echo, longer tail
    },
    up: function () {
      touch = null;
      Z.Audio.setSweep(0.5, 0.45);                 // glide back
      Z.Audio.setEcho(st.echo, NEUTRAL.fb, 0.7);
    },

    draw: function (ctx) {
      if (!this.on) return;
      var W = Z.Layers.W, H = Z.Layers.H;
      ctx.save();
      // faint hints at the edges
      ctx.font = "italic 13px 'Iowan Old Style', 'Palatino Linotype', Georgia, serif";
      ctx.fillStyle = "rgba(29,26,36,0.28)";
      ctx.textAlign = "left"; ctx.fillText("← dunkel", 16, H * 0.5);
      ctx.textAlign = "right"; ctx.fillText("hell →", W - 16, H * 0.5);
      ctx.textAlign = "center"; ctx.fillText("↑ Echo", W * 0.5, Math.max(120, H * 0.18));
      if (touch) {
        var c = Z.FX.color, t = performance.now() / 1000;
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = c; ctx.lineWidth = 1;
        ctx.setLineDash([3, 7]);
        ctx.beginPath(); ctx.moveTo(touch.x, 0); ctx.lineTo(touch.x, H); ctx.moveTo(0, touch.y); ctx.lineTo(W, touch.y); ctx.stroke();
        ctx.setLineDash([]);
        var r = 26 + Math.sin(t * 6) * 4;
        var g = ctx.createRadialGradient(touch.x, touch.y, 0, touch.x, touch.y, r * 2.2);
        g.addColorStop(0, c); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(touch.x, touch.y, r * 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.8; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(touch.x, touch.y, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    },

    // ---------- the controls in the bottom bar ----------
    build: function () {
      var self = this, bar = document.getElementById("performBar");
      bar.innerHTML = "";
      function slider(label, key, min, max, step, onInput) {
        var w = el("label", "pslider");
        w.appendChild(el("span", null, label));
        var r = document.createElement("input");
        r.type = "range"; r.min = min; r.max = max; r.step = step; r.value = st[key];
        r.addEventListener("input", function () { st[key] = +r.value; onInput(); });
        w.appendChild(r);
        return w;
      }
      var row1 = el("div", "prow");
      row1.appendChild(slider("Bass", "low", -12, 12, 0.5, function () { Z.Audio.setEQ(st.low, st.mid, st.high); }));
      row1.appendChild(slider("Mitte", "mid", -12, 12, 0.5, function () { Z.Audio.setEQ(st.low, st.mid, st.high); }));
      row1.appendChild(slider("Höhen", "high", -12, 12, 0.5, function () { Z.Audio.setEQ(st.low, st.mid, st.high); }));
      row1.appendChild(slider("Hall", "hall", 0, 1, 0.01, function () { Z.Audio.setHall(st.hall); }));
      row1.appendChild(slider("Echo", "echo", 0, 1, 0.01, function () { Z.Audio.setEcho(st.echo, NEUTRAL.fb); }));
      bar.appendChild(row1);

      var row2 = el("div", "prow");
      RHYTHMS.forEach(function (rh, i) {
        var b = el("button", "chip" + (i === rIdx ? " active" : ""), rh.label);
        b.title = "Echo-Rhythmus";
        b.addEventListener("click", function () { rIdx = i; self.syncEcho(); self.build(); });
        row2.appendChild(b);
      });
      row2.appendChild(el("span", "sep"));
      [["mel", "Melodien"], ["auto", "Begleitung"], ["perc", "Rhythmus"], ["pad", "Klangteppich"]].forEach(function (p) {
        var b = el("button", "chip" + (st[p[0]] ? " active" : ""), p[1]);
        b.title = "an / aus";
        b.addEventListener("click", function () { st[p[0]] = !st[p[0]]; self.apply(); self.build(); });
        row2.appendChild(b);
      });
      row2.appendChild(el("span", "sep"));
      var reset = el("button", "chip", "Neutral");
      reset.title = "Alle Effekte zurück auf Anfang";
      reset.addEventListener("click", function () {
        st.low = st.mid = st.high = 0; st.hall = NEUTRAL.hall; st.echo = NEUTRAL.echo; st.mel = st.perc = st.pad = st.auto = true; rIdx = 2;
        self.apply(); self.build();
      });
      row2.appendChild(reset);
      bar.appendChild(row2);
      bar.appendChild(el("div", "hint", "Wische übers Bild: links dunkel · rechts hell · nach oben mehr Echo"));
    }
  };
})();
