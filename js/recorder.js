// Record: everything you hear is recorded and saved as an audio file when you stop.

var Z = window.Z || (window.Z = {});

(function () {
  var rec = null, chunks = [], type = "", t0 = 0;

  function ui() {
    var b = document.getElementById("cRec");
    if (!b) return;
    b.classList.toggle("rec", Z.Rec.on);
    b.title = Z.Rec.on ? "Aufnahme beenden und speichern" : "Aufnehmen: speichert dein Stück als Musikdatei";
  }

  Z.Rec = {
    on: false,
    toggle: function () { if (this.on) this.stop(); else this.start(); },

    start: function () {
      Z.Audio.init();
      var stream = Z.Audio.recordStream();
      if (!stream || !window.MediaRecorder) { Z.UI.toast("Aufnehmen geht in diesem Browser leider nicht", 3000); return; }
      var types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];
      type = "";
      for (var i = 0; i < types.length; i++) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) { type = types[i]; break; }
      }
      try { rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream); }
      catch (e) { Z.UI.toast("Aufnehmen geht in diesem Browser leider nicht", 3000); return; }
      chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        var mime = rec.mimeType || type || "audio/webm";
        var blob = new Blob(chunks, { type: mime });
        var ext = /mp4/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : "webm";
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "farbklang-stueck." + ext;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        var sec = Math.round((Date.now() - t0) / 1000);
        Z.UI.toast("Aufnahme gespeichert (" + sec + " Sek.)", 3000);
      };
      rec.start(500);
      t0 = Date.now();
      this.on = true;
      ui();
      if (Z.Compose.on && !Z.Compose.playing) Z.Compose.setPlaying(true);
      Z.UI.toast("Aufnahme läuft … tippe nochmal auf ● zum Speichern", 3000);
    },

    stop: function () {
      if (rec && rec.state !== "inactive") rec.stop();
      this.on = false;
      ui();
    }
  };
})();
