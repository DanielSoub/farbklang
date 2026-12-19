// Fill ("Ausmalen"): tap inside an area that is closed by lines, and it fills with watercolour.
// The lines (ink layer) are the walls. Works at screen resolution for speed.

var Z = window.Z || (window.Z = {});

(function () {
  var pending = []; // fills that are fading in

  function hsla(h, s, l, a) {
    return "hsla(" + h.toFixed(1) + "," + s.toFixed(1) + "%," + l.toFixed(1) + "%," + a.toFixed(3) + ")";
  }

  // scanline flood fill on a wall map; marks pixels in mask, returns how many
  function flood(wall, mask, w, h, sx, sy) {
    var start = sy * w + sx;
    if (wall[start] || mask[start]) return 0;
    var count = 0;
    var stack = [sx, sy];
    while (stack.length) {
      var y = stack.pop(), x = stack.pop();
      var i = y * w + x;
      while (x > 0 && !wall[i - 1] && !mask[i - 1]) { x--; i--; }
      var upOpen = false, downOpen = false;
      while (x < w && !wall[i] && !mask[i]) {
        mask[i] = 1;
        count++;
        if (y > 0) {
          var u = i - w;
          if (!wall[u] && !mask[u]) { if (!upOpen) { stack.push(x, y - 1); upOpen = true; } } else upOpen = false;
        }
        if (y < h - 1) {
          var dn = i + w;
          if (!wall[dn] && !mask[dn]) { if (!downOpen) { stack.push(x, y + 1); downOpen = true; } } else downOpen = false;
        }
        x++; i++;
      }
    }
    return count;
  }

  Z.Fill = {
    // returns { frac (share of the screen), cx, cy } or null if there is nothing to fill
    at: function (x, y, idx) {
      var L = Z.Layers;
      var w = Math.round(L.W), h = Math.round(L.H);

      // ink layer at screen resolution -> walls
      var small = document.createElement("canvas");
      small.width = w; small.height = h;
      var sc = small.getContext("2d");
      sc.drawImage(L.ink, 0, 0, w, h);
      var data = sc.getImageData(0, 0, w, h).data;
      var wall = new Uint8Array(w * h);
      for (var i = 0, j = 3; i < wall.length; i++, j += 4) if (data[j] > 50) wall[i] = 1;

      var mask = new Uint8Array(w * h);
      var total = 0;
      var seeds = Z.Sym.points(x, y);
      for (var s = 0; s < seeds.length; s++) {
        var sx = Math.round(seeds[s].x), sy = Math.round(seeds[s].y);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        total += flood(wall, mask, w, h, sx, sy);
      }
      if (!total) return null;

      // mask -> image, and remember where the colour went (for the harmony under the pen)
      var mImg = sc.createImageData(w, h), grid = [];
      var md = mImg.data;
      var minX = w, minY = h, maxX = 0, maxY = 0;
      for (var k = 0, q = 3; k < mask.length; k++, q += 4) {
        if (mask[k]) {
          md[q] = 255;
          var px = k % w, py = (k / w) | 0;
          if (px < minX) minX = px; if (px > maxX) maxX = px;
          if (py < minY) minY = py; if (py > maxY) maxY = py;
          if (px % 40 === 0 && py % 40 === 0) grid.push({ x: px, y: py });
        }
      }
      sc.putImageData(mImg, 0, 0);

      // grow the mask by ~2px so the colour slips under the lines (no white gaps)
      var D = L.dpr;
      var big = document.createElement("canvas");
      big.width = L.color.width; big.height = L.color.height;
      var bc = big.getContext("2d");
      var offs = [[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2], [-1.5, -1.5], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5]];
      for (var o = 0; o < offs.length; o++) bc.drawImage(small, offs[o][0] * D, offs[o][1] * D, big.width, big.height);

      // watercolour: lighter in the middle where you tapped, deeper towards the edges, some blotches
      var paint = document.createElement("canvas");
      paint.width = big.width; paint.height = big.height;
      var pc = paint.getContext("2d");
      pc.setTransform(D, 0, 0, D, 0, 0);
      var c = Z.PALETTE[idx].hsl;
      var reach = Math.max(maxX - minX, maxY - minY, 40);
      var op = Z.ColorBrush.opacity() / 0.85; // the opacity slider (at most 70 % covering)
      var g = pc.createRadialGradient(x, y, 0, x, y, reach);
      g.addColorStop(0, hsla(c.h, c.s, Math.min(97, c.l + 9), 0.55 * op));
      g.addColorStop(0.7, hsla(c.h, Math.min(100, c.s + 6), c.l, 0.75 * op));
      g.addColorStop(1, hsla(c.h, Math.min(100, c.s + 10), Math.max(5, c.l - 6), 0.85 * op));
      pc.fillStyle = g;
      pc.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);
      for (var b = 0; b < 14; b++) {
        var bx = minX + Math.random() * (maxX - minX), by = minY + Math.random() * (maxY - minY);
        var br = 10 + Math.random() * reach * 0.3;
        var bg = pc.createRadialGradient(bx, by, 0, bx, by, br);
        var dl = (Math.random() - 0.5) * 12;
        bg.addColorStop(0, hsla(c.h + (Math.random() - 0.5) * 12, c.s, Math.max(5, Math.min(97, c.l + dl)), 0.25 * op));
        bg.addColorStop(1, hsla(c.h, c.s, c.l, 0));
        pc.fillStyle = bg;
        pc.fillRect(bx - br, by - br, br * 2, br * 2);
      }
      pc.setTransform(1, 0, 0, 1, 0, 0);
      pc.globalCompositeOperation = "destination-in";
      pc.drawImage(big, 0, 0);

      pending.push({ canvas: paint, a: 0, cx: x, cy: y, color: Z.PALETTE[idx].hex });
      // the key: the fill sets it like painting – but over another colour only if it now covers
      // more area than that colour does (a small fill inside a big painted area keeps the old key)
      if (!grid.length) grid.push({ x: Math.round(x), y: Math.round(y) }); // tiny areas: at least where you tapped
      var took = this.decide(grid, idx);
      if (took) grid.forEach(function (p) { Z.Field.add(p.x, p.y, 52, idx); });
      return { frac: total / (w * h), cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, took: took, pts: grid };
    },

    decide: function (grid, idx) {
      if (!grid.length) return false;
      var votes = {}, prev = -1, best = 0;
      grid.forEach(function (p) { var c = Z.Field.at(p.x, p.y); if (c >= 0 && c !== idx) votes[c] = (votes[c] || 0) + 1; });
      for (var k in votes) if (votes[k] > best) { best = votes[k]; prev = +k; }
      if (prev < 0) return true;                       // empty paper (or the same colour): the fill decides
      var W = Z.Layers.W, H = Z.Layers.H, prevArea = 0;  // how much of the canvas the old colour covers
      for (var y = 20; y < H; y += 40) for (var x = 20; x < W; x += 40) if (Z.Field.at(x, y) === prev) prevArea++;
      return grid.length > prevArea;
    },

    // fade in, then bake into the colour layer
    update: function (dt) {
      for (var i = pending.length - 1; i >= 0; i--) {
        var p = pending[i];
        p.a = Math.min(1, p.a + dt / 0.9);
        if (p.a >= 1) {
          if (p.cx !== undefined && dt > 0) { Z.FX.sparkle(p.cx, p.cy, p.color, 22); Z.Haptic.buzz([12, 40, 12]); }
          var c = Z.Layers.colorCtx;
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.drawImage(p.canvas, 0, 0);
          c.restore();
          pending.splice(i, 1);
        }
      }
    },

    // drawn on top of the colour layer while fading in
    drawPending: function (ctx, w, h) {
      for (var i = 0; i < pending.length; i++) {
        ctx.globalAlpha = pending[i].a * pending[i].a;
        ctx.drawImage(pending[i].canvas, 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
    },

    // finish all fades right away (before undo / snapshot)
    flush: function () { for (var i = 0; i < pending.length; i++) pending[i].a = 1; this.update(0); },
    clear: function () { pending = []; }
  };
})();
