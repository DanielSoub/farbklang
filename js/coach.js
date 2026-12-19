// Gentle start: three guided steps the first time (paint a colour, draw a line over it, compose),
// and a one-line tip the first time each tool is chosen. Remembered in the browser.

var Z = window.Z || (window.Z = {});

(function () {
  function flag(k, v) {
    try { if (v === undefined) return localStorage.getItem("farbklang_" + k); localStorage.setItem("farbklang_" + k, v); } catch (e) { return null; }
  }
  var STEPS = [
    { text: "Wähle unten „Farbe“ und male eine weiche Fläche – oder fülle mit „Ausmalen“ eine Fläche. Jede Farbe ist eine Tonart.", target: '#tools [data-tool="color"]', done: ["color", "fill"] },
    { text: "Nimm jetzt die „Linie“ und zeichne über deine Farbe – hör hin, wie sie klingt.", target: '#tools [data-tool="line"]', done: "line" },
    { text: "Tippe oben links auf „Komponieren“ – dein Bild wird zu einem Musikstück.", target: '#modeSwitch [data-mode="compose"]', done: "compose" }
  ];
  var TIPS = {
    color: "Farbe: weite, weiche Flächen malen – jede Farbe ist eine Tonart.",
    fill: "Ausmalen: tippe in eine Fläche, die von Linien umschlossen ist.",
    line: "Linie: jede Linie wird zur Melodie – oben hoch, unten tief. Wähle frei, gerade oder Kreis.",
    pattern: "Muster: ziehen oder gedrückt halten – das Zentangle wächst und klingt.",
    drum: "Trommeln: wähle eine Punkt-Art und tupfe im Takt.",
    erase: "Radierer: wischt Linien und Muster weg – und ihre Melodien gleich mit."
  };
  var i = -1, hi = null, hideTimer = null;

  function $(id) { return document.getElementById(id); }

  Z.Coach = {
    active: function () { return i >= 0; },

    start: function () {
      if (flag("coach_done")) return;
      i = 0;
      this.show();
    },

    show: function () {
      var c = $("coach"), s = STEPS[i];
      $("coachText").textContent = s.text;
      $("coachStep").textContent = (i + 1) + " / " + STEPS.length;
      c.classList.add("show");
      // the window never stays in the way: it goes after a tap or 5 seconds (the button keeps glowing)
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () { Z.Coach.hide(); }, 5000);
      if (hi) hi.classList.remove("coachHi");
      hi = document.querySelector(s.target);
      if (hi) hi.classList.add("coachHi");
    },

    hide: function () { clearTimeout(hideTimer); $("coach").classList.remove("show"); },

    // something happened (a colour stroke, a line, compose mode …)
    event: function (name) {
      if (i < 0 || [].concat(STEPS[i].done).indexOf(name) < 0) return;
      i++;
      if (i >= STEPS.length) this.finish(true);
      else this.show();
    },

    finish: function (praise) {
      i = -1;
      this.hide();
      if (hi) { hi.classList.remove("coachHi"); hi = null; }
      flag("coach_done", "1");
      if (praise) Z.UI.toast("Wunderbar! Jetzt gehört die Leinwand dir. Das ? oben erklärt alles Weitere.", 4500);
    },

    // first time a tool is chosen: one short sentence
    toolTip: function (tool) {
      if (i >= 0 || !Z.UI.started || !TIPS[tool] || flag("tip_" + tool)) return;
      flag("tip_" + tool, "1");
      Z.UI.toast(TIPS[tool], 4000);
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    var skip = $("coachSkip");
    if (skip) skip.addEventListener("click", function (e) { e.stopPropagation(); Z.Coach.finish(false); });
    var box = $("coach");
    if (box) box.addEventListener("click", function () { Z.Coach.hide(); });
  });
})();
