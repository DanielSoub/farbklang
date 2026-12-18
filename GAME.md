# Game: Farbklang (Arbeitstitel), Team Haumea

Shared notes for this team and its AI agents. Agents: read this at the start of every session and keep it short and current.

## Team
- Size: (noch nicht bekannt – nachfragen)
- (names)

## Concept
- Kreatives Zen-Spiel ohne Ziel, für Handy und PC (Touch, Maus, Stift). Malen + Zentangle + Klangwelten.
- Farben = weiche Aquarell-Verläufe; jede Farbe = Harmonie (hell/warm = Dur/Lydisch, dunkel = Jazz/alteriert). "Nass mischen" verwischt Farben, "Verlaufen lassen" lässt alles ineinanderfließen (Musik folgt trotzdem der gewählten Farbe).
- Ausmalen: Flächen, die von Linien umschlossen sind, füllen sich mit Aquarellfarbe.
- Linien (frei/gerade) und Muster in allen Farben. Linie = Melodie: oben hoch, unten tief; rund = weich, zackig = rau/stakkato. Farbige Tusche nutzt die Harmonie ihrer Farbe, schwarze Tusche die Farbe darunter.
- 7 Instrumente: Glas, Klavier, Streicher, Flöte, Kalimba, Glocken, Gong.
- Zwei Modi: **Frei** (Klang reagiert live) und **Komponieren** (Loop-Stück): neue Farbe = +2 Takte mit ihrer Harmonie; Linie = Melodie (rund legato, zackig stakkato); Gerade = Arpeggio; Perlen = Ostinato; Bögen = Wellen; Spirale = chromatische Läufe; Blüte = Akkord-Arpeggio; Ringe = tiefe Pulse; ausgemalte Fläche = sanfter Percussion-Rhythmus (groß = tief, klein = Shaker/Clave). Max. 8 Abschnitte, 10 Melodien, 5 Rhythmen; Rückgängig nimmt auch Musik zurück.

## Controls
- Oben links: Frei / Komponieren, darunter aktuelle Harmonie
- Untere Leiste: Farbe / Ausmalen / Linie / Gerade / Muster (+ Farben, Muster-Arten, Größe, Nass mischen, Verlaufen lassen); im Komponieren-Modus Zeitleiste, Play/Pause, Tempo
- Oben rechts: Instrument, Spiegel/Mandala, Rückgängig, Neue Leinwand, Speichern, Klang an/aus, Hilfe
- PC-Tasten: 1–5 Werkzeuge, M Spiegel, Strg+Z Rückgängig, Leertaste Play/Pause (Komponieren)

## Files
- `index.html`: page, UI markup, script order
- `style.css`: look of panels, dock, intro, compose bar
- `js/harmony.js`: palette with scales + chords, note helpers, colour "field" (which colour where)
- `js/audio.js`: sound engine (pad, 7 instruments, soft percussion, reverb, echo, ambience)
- `js/canvas.js`: layers (paper, colour, ink), symmetry, undo (incl. composition), export
- `js/brushes.js`: watercolour brush (dry/wet), "let it run", coloured calligraphic ink
- `js/fill.js`: flood fill of closed areas (ink = walls)
- `js/patterns.js`: Zentangle patterns
- `js/compose.js`: composition mode (sections, tracks, percussion, scheduler)
- `js/fx.js`: ripples and floating dust motes
- `js/ui.js`: dock, swatches, instrument panel, mode switch, timeline, toasts
- `js/main.js`: pointer input → tools, animation loop
- `game.json`: title and description for the workshop gallery

## Currently working on
- (person / agent: what, which files)

## Ideas / next steps
- Mehr Muster (Schuppen, Gitter, Schraffur), Klangwelten wählbar (Regen, Wald, Meer)
- Komposition als Audio-Datei speichern
