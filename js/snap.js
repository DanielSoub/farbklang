// Drawing help ("Magnet"): lines snap to the end of other lines, or to the nearest
// line nearby, so they meet without a gap. Fingers are not precise enough for that alone.
// At the start of a stroke the ink is "frozen", so a line never snaps to itself.

var Z = window.Z || (window.Z = {});

(function () {
  var ends = [];          // end points of lines and straight lines
  var data = null, dw = 0, dh = 0;  // frozen ink alpha at CSS resolution
  var tmp = null;

  function radius() { return Z.Snap.coarse ? 11 : 7; } // small, so fine patterns stay possible

  Z.Snap = {
    on: true,
    coarse: false,   // touch = bigger magnet
    hint: null,      // {x, y} – where the line would snap to (drawn as a little ring)

    // remember the ink as it is right now (before the new stroke)
    freeze: function () {
      var L = Z.Layers;
      dw = Math.max(1, Math.round(L.W)); dh = Math.max(1, Math.round(L.H));
      if (!tmp) tmp = document.createElement("canvas");
      if (tmp.width !== dw || tmp.height !== dh) { tmp.width = dw; tmp.height = dh; }
      var g = tmp.getContext("2d");
      g.clearRect(0, 0, dw, dh);
      g.drawImage(L.ink, 0, 0, dw, dh);
      try { data = g.getImageData(0, 0, dw, dh).data; } catch (e) { data = null; }
      // forget end points whose line was undone or wiped
      var self = this;
      ends = ends.filter(function (p) { return self.inkAt(p.x, p.y, 3); });
    },

    inkAt: function (x, y, r) {
      if (!data) return false;
      for (var yy = Math.round(y - r); yy <= y + r; yy++) {
        if (yy < 0 || yy >= dh) continue;
        for (var xx = Math.round(x - r); xx <= x + r; xx++) {
          if (xx < 0 || xx >= dw) continue;
          if (data[(yy * dw + xx) * 4 + 3] > 60) return true;
        }
      }
      return false;
    },

    addEnd: function (x, y) {
      ends.push({ x: x, y: y });
      if (ends.length > 400) ends.shift();
    },
    clear: function () { ends = []; data = null; this.hint = null; },

    // where should a point at (x, y) go? Returns {x, y} or null.
    find: function (x, y) {
      if (!this.on) return null;
      var R = radius(), best = null, bd = R * 1.25;
      // 1. end points of lines are the strongest magnets
      for (var i = 0; i < ends.length; i++) {
        var d = Math.hypot(ends[i].x - x, ends[i].y - y);
        if (d < bd) { bd = d; best = { x: ends[i].x, y: ends[i].y }; }
      }
      if (best) return best;
      // 2. otherwise the closest bit of any line (so they just touch)
      if (!data) return null;
      bd = R;
      var x0 = Math.max(0, Math.round(x - R)), x1 = Math.min(dw - 1, Math.round(x + R));
      var y0 = Math.max(0, Math.round(y - R)), y1 = Math.min(dh - 1, Math.round(y + R));
      for (var yy = y0; yy <= y1; yy++) {
        for (var xx = x0; xx <= x1; xx++) {
          if (data[(yy * dw + xx) * 4 + 3] <= 60) continue;
          var dd = Math.hypot(xx + 0.5 - x, yy + 0.5 - y);
          if (dd < bd) { bd = dd; best = { x: xx + 0.5, y: yy + 0.5 }; }
        }
      }
      return best;
    },

    // a soft ring where the line will snap to
    draw: function (ctx) {
      if (!this.hint) return;
      var t = performance.now() / 1000;
      ctx.save();
      ctx.strokeStyle = "rgba(94,58,112,0.75)";
      ctx.fillStyle = "rgba(94,58,112,0.15)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.hint.x, this.hint.y, 7 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  };
})();
