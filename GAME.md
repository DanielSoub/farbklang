# Game: Farbklang (Arbeitstitel), Team Haumea

Shared notes for this team and its AI agents. Agents: read this at the start of every session and keep it short and current.

## Team
- Size: 1 (solo)
- Daniel

## Concept
- Kreatives Zen-Spiel ohne Ziel, für Handy und PC (Touch, Maus, Stift). Malen + Zentangle + Klangwelten.
- Farben = weiche Aquarell-Verläufe; jede Farbe = Harmonie (hell/warm = Dur/Lydisch, dunkel = Jazz/alteriert). "Nass mischen" verwischt Farben, "Verlaufen lassen" lässt alles ineinanderfließen (Musik folgt trotzdem der gewählten Farbe).
- Ausmalen: Flächen, die von Linien umschlossen sind, füllen sich mit Aquarellfarbe.
- Linien (frei/gerade) und Muster in allen Farben. Linie = Melodie: oben hoch, unten tief; Tempo des Malens = Intervalle (langsam = Tonleiter-Schritte, mittel = ohne Halbtöne, schnell = nur Akkordtöne ≥ kleine Terz, weniger Noten); rund = weich, zackig = rau/stakkato. Farbige Tusche nutzt die Harmonie ihrer Farbe, schwarze Tusche die Farbe darunter.
- Muster (11): Perlen, Bögen, Spirale, Blüte, Ringe + Zentangle-Klassiker Halbmond (Crescent Moon), Blasen (Tipple), Blitz (Static), Geflecht (Hollibaugh), Schnecken (Printemps), Schach (Knightsbridge) – jedes mit eigener Musik.
- Dunkle Farben aufgehellt: Glut = Mixolydisch ♭6, Indigo = Dorisch m6/9, Pflaume = Moll-Pentatonik m9, Mitternacht = Lydisch-Dominant (Jazz).
- Standard: Stil **Präzise**, Tempo **Fließend**. In Präzise ist die Begleitung des Spiels schlicht und folgt der Melodie: ein Bass-Ton pro Takt, Bassdrum auf der Takt-Eins und wo die Melodie auf einen Schlag fällt, ganz leiser Shaker bei Zwischentönen; der Groove der Melodie (aus Muster + Malweise) ist in Präzise stärker ausgeprägt.
- Zwei Kompositions-Stile (Knopf in der Zeitleiste, `Compose.style`): **Interpretativ** = wie unten (1 Takt pro Farbe). **Präzise** = Linie/Muster + Farbe darunter bilden eine Gruppe; jede neue Linie bekommt neue Takte am Ende (chronologisch, in der Tonart ihrer Farbe, max. 16 Takte, dann 2. Stimme/Variation); Farbe allein macht keinen Takt; Farbe über Linie ändert die Tonart dieser Gruppe.
- Einheiten (compose.js `addUnit`): Instrument entscheidet. Gleiches Instrument im selben Farb-Takt → das neue Muster VARIIERT die Melodie dieses Instruments (`varyUnit`, neue Töne ersetzen alte im Zeitfenster; andere Instrumente unberührt). Neues Instrument → eigene Einheit, wird nie in andere Melodien gemischt. Takt schon belegt → Takt teilen (zweite Hälfte, wenn die erste Melodie ≤ halber Takt) oder 2. Stimme: Töne rasten auf den Rhythmus der ersten Stimme ein, Tonhöhe beim Abspielen auf konsonantes Intervall (Terz/Quinte/Sexte/Oktave) zur ersten Stimme. Max. 4 Einheiten pro Takt (älteste 2. Stimme fällt weg).
- Interpretativ: Linie bleibt ganz und gehört zur Farbe, auf der sie überwiegend liegt (Startfarbe zählt doppelt). Farbe übermalen verschiebt eine Melodie nur, wenn ≥ 50 % ihrer Töne unter dem Pinsel liegen.
- Streicher weicher: langsamer Bogen-Einsatz, dunkler (Lowpass 1750 Hz), 3 leicht verstimmte Stimmen, sanftes Vibrato, längeres Ausklingen, mehr Hall.
- Gong sanfter (weicher Einschwung, dunkler) und klingt ~11 s aus.
- NEUE STRUKTUR Komponieren (= Interpretativ): 1 Abschnitt = 1 Takt (STEPS 16). Jede Farbe bekommt genau EINEN Takt, in der Reihenfolge des ersten Malens (max. 8; danach ersetzt eine neue Farbe die zuerst gewählte). Stück wächst nicht von selbst. Linien/Muster über einer Farbe → deren Takt; auf leerem Papier → nächster freier Takt. Takt mit 2 Melodien → 2. Stimme, dann Variation. Farbe über Linien malen → diese Melodien wandern in den Takt der Farbe. Vorlagen legen pro Leitlinie einen ungefärbten Takt an, den die ersten Farben übernehmen. Beim Zeichnen leuchtet der Ziel-Takt in der Zeitleiste (gestrichelt „+“ = neuer Takt).
- Malen mit Flächenfarbe ist stumm, kein Akkord-Pad mehr (Farbe bestimmt nur die Tonart). Beim Antippen einer Farbe: sanfter Akkord, der in ~3 s verklingt (Audio.colorChime).
- Kein Dauerklang mehr: Meeresrauschen entfernt, Akkord-Pad nur beim Malen bzw. solange ein Stück mit Inhalt läuft (setPadBase).
- Hörbarkeit: neue Melodie wird nach dem Malen sofort einmal vorgespielt (Rest wird leiser, `audition`), neuer Balken in der Zeitleiste leuchtet; eigene Melodien lauter, Begleitung leiser; jede Linie bekommt genug Noten (~1 pro 45 px), schnell gemalt = Sechzehntel, langsam = Achtel; leiser Downtempo-Beat (Teil der Begleitung, entfällt sobald eigene Rhythmen da sind). Nebel-Tonart jetzt 5-tönig.
- Das Spiel komponiert mit (compose.js): Takte ohne eigene Melodie spielen Variationen der nächstfrüheren (Terz höher / gespiegelt / ruhiger); nur Farben → eigenes Motiv des Spiels; Begleitung: weicher Bass (E-Piano) in jedem Takt, Harfen-Arpeggio in Takten ohne eigene Melodie. Je mehr gemalt, desto mehr eigenes. Im Aufführen-Modus Schalter „Begleitung“.
- Sound-Stabilität (audio.js): verdrängte Stimmen werden wirklich gestoppt (nicht nur stumm), max. 44 Stimmen (Handy 30), max. 20 neue Töne/100 ms (Handy 14), Schutz vor ungültigen Werten, Audio-Kontext wird automatisch fortgesetzt.
- Ausmalen legt die Tonart fest wie Farbe (auch auf leerer Leinwand; zählt für Tutorial-Schritt 1). Über einer anderen Farbe nur, wenn die Füllung mehr Fläche einnimmt als die vorige Farbe insgesamt (`Fill.decide`). Im Komponieren wandern Melodien in der Fläche dann in den Takt der Füll-Farbe.
- Spielgefühl: Autosave (IndexedDB, `js/store.js`, „Weitermachen“ im Start-Panel); Radierer (Werkzeug, entfernt nur überwischte Noten); kurzer Willkommensbildschirm + 3-Schritte-Einführung + Tipps beim ersten Werkzeug-Wechsel (`js/coach.js`), ausführliche Anleitung hinter „?“; Werkzeuge vereinfacht (Linie = Frei/Gerade/Kreis), Seltenes unter „⋯ Mehr“; Vibration am Handy (Z.Haptic); Belohnungen (Funkeln beim Ausmalen, Schimmer bei fertigem Muster, Leuchten + Klang nach erstem Durchlauf); Zeitleiste: Takt antippen = nur dieser Takt, lange drücken = stumm; ● Aufnahme als Audiodatei (`js/recorder.js`); Ruhebild nach 25 s (`js/idle.js`).
- Streicher = MusyngKite-Aufnahmen (CC BY-SA 3.0), Gong noch leiser/sanfter.
- Aufführen-Modus (3. Knopf oben links, `js/perform.js`): Stück läuft weiter, Bild = Effekt-Pad (x: Filter dunkel↔hell, y: Echo-Wurf, gleitet beim Loslassen zurück); Regler Bass/Mitte/Höhen/Hall/Echo, Echo-Rhythmus 1/8 · 1/4 · punktiert (tempo-synchron), Schalter Melodien/Rhythmus/Klangteppich, Neutral. Master-Effektkette in audio.js (EQ → Low-/Highpass → Kompressor). Beim Verlassen wird alles zurückgesetzt.
- Kreis-Werkzeug (Taste 7): Mitte antippen, nach außen ziehen (Magnet); Musik = runde Melodie durch den Akkord hinauf und zurück, klein = hoch, groß = tief, mit Swing.
- Instrumente = echte Aufnahmen (assets/instruments/, FluidR3_GM, CC BY 3.0 – Credit im Intro + CREDITS.md): Vibraphon, Klavier, E-Piano, Harfe, Streicher, Flöte, Kalimba, Celesta, Handpan(Steel Drums, stark gefiltert); weich gemacht (Filter, Fade-in, Hall, Chorus-Dopplung). Gong + Fallback (offline/ladend) = Synth.
- Harmonie-Hilfe etwas lockerer: Akkordtöne nur auf Hauptschlägen, Sprünge bis Sexte (Oktaven erlaubt), nur Halbton-Reibungen vermieden, max. 5 Stimmen.
- (alt) Synth-Instrumente (audio.js): Klavier mit 3 Saiten, Helligkeit klingt ab, Hammer; Streicher-Ensemble mit Korpus-Resonanzen, Bogenrauschen, spätem Vibrato; Flöte mit Atem und Chiff; Kalimba mit Zungen-Obertönen und Holzkasten; Glocken mit Metallstab-Obertönen; Glas als geriebenes Kristallglas; Handpan und Gong verfeinert.
- 8 Instrumente: Glas, Klavier, Streicher, Flöte, Kalimba, Glocken, Handpan, Gong. Das gewählte Instrument gilt für ALLES, was danach gemalt wird (auch Farb-Klänge, Muster). Audio stiehlt bei zu vielen Stimmen die älteste (statt neue Töne zu verschlucken).
- Magnet (Linie/Gerade/Kreis, an/aus in der Leiste, Radius klein: Finger 11 px, Maus 7 px): Linien rasten an Linien-Enden bzw. der nächsten Linie ein (Ring zeigt das Ziel), damit Flächen geschlossen sind.
- Harmonie-Hilfe beim Komponieren (immer an, in compose.js `guide`): Melodien in mittlerer Lage; auf Zählzeiten Akkordtöne; keine Sprünge > Quinte; letzter Ton landet auf Grundton/Quinte; keine Halb-/Ganzton-Reibungen zwischen Stimmen; max. 4 Melodietöne gleichzeitig. Gerade = festes ruhiges Arpeggio-Motiv (rauf/runter je nach Richtung), Perlen = Spieluhr-Ostinato.
- Mitspiel-Licht: beim Komponieren leuchtet die Stelle der gerade klingenden Note weich auf, eine Lichtspur folgt der Melodie entlang der Zeichnung, und die Farbflächen der laufenden Takte atmen jeden Takt sanft auf (fx.js glow/trail/area).
- Groove (compose.js `groove`): je nach Malweise Swing, punktiert (lang-kurz) oder Synkopen + Betonungen und minimale menschliche Ungenauigkeit; Geraden bleiben gleichmäßig.
- Deckkraft-Regler für Farbe/Ausmalen: 30–80 % (Standard 80 % ≈ wie bisher), ohne Prozentanzeige.
- Start-Vorlagen: auf frischer Leinwand (nach „Beginnen“ und „Neue Leinwand“) Auswahl Leeres Blatt / Wellen / Mandala / Kachel – schwarze Zentangle-Linien ohne Farbe, deren Leitlinien eine Beispiel-Melodie ergeben (schaltet auf Komponieren). `js/templates.js`.
- Frei → Komponieren: frei Gemaltes (Farben, Linien, Geraden, Muster, Flächen) wird gemerkt und beim Wechsel sofort zum Stück (Farben = Takte, Linien/Muster = Melodien, Flächen = Rhythmen). Rückgängig/Neue Leinwand berücksichtigt das.
- Mandala-Knopf auch unten in der Leiste (gut fürs Handy). Kleiner Pfeil oben am Menü klappt alle Menüs ein (nur „Menü“-Knopf bleibt).
- Komponieren – immer Musik: Abschnitte ohne eigene Melodie loopen die nächstfrühere Melodie (leiser). Pausen in Melodien max. 2 Schläge. Neue Farbe/Melodie füllt neue bzw. leere Abschnitte; ist das Stück voll (8 Abschnitte = 16 Takte): eine NEUE Flächenfarbe bekommt trotzdem 2 Takte – sie ersetzt einen Abschnitt der Farbe mit den meisten Abschnitten (bei Gleichstand die zuerst gewählte Farbe); gleiche Farbe = harmonische 2. Stimme (Terz drüber/drunter je nachdem ob höher/tiefer gemalt), danach bzw. auf leerem Papier = Variation (neue Töne ersetzen alte im Zeitfenster, reihum).
- Trommeln-Werkzeug: Punkt-Art in der Leiste wählen (Tiefe Trommel, Tom, Rahmentrommel, Handpan, Holz, Besen, Shaker, Zimbel) – jede Punkt-Art = eigene Trommel, der Punkt sieht aus wie das Symbol. Handpan gestimmt: oben hoch, unten tief. Im Komponieren-Modus werden Taps auf die nächste 16tel quantisiert und loopen alle 2 Takte.
- Zwei Modi: **Frei** (Klang reagiert live) und **Komponieren** (Loop-Stück): neue Farbe = +2 Takte mit ihrer Harmonie – außer man malt mit der Farbe über Linien/Muster: dann wechseln die Takte dieser Melodien in die Tonart der neuen Farbe (kein neuer Abschnitt); Linie = Melodie (rund legato, zackig stakkato). Malzeit wird Musikzeit: 1 s malen = 0,5 s Melodie, aufs Raster gesetzt (max. 4 Takte, Pausen max. 2 Schläge). Über einer Farbe gemalt → Melodie spielt in den Takten dieser Farbe; über mehrere Farben → die Melodie wandert: jeder Teil in die Takte seiner Farbe, der letzte Ton klingt als Echo in den nächsten Teil hinüber. Auf leerem Papier werden Melodien NACHEINANDER eingereiht (auf volle Schläge); reicht das Stück nicht, wächst es mit der letzten Harmonie (max. 16 Takte), danach beginnt eine neue Schicht von vorn. Gerade = Arpeggio; Perlen = Spieluhr; Bögen = Wellen; Spirale = chromatische Läufe; Blüte = Akkord-Arpeggio; Ringe = tiefe Pulse; ausgemalte Fläche = sanfter Percussion-Rhythmus (groß = tief, klein = Shaker/Clave). Max. 8 Abschnitte, 14 Melodien, 5 Flächen-Rhythmen, 64 Taps; Zeitleiste zeigt Farben + Melodie-Balken; Rückgängig nimmt auch Musik zurück.

## Controls
- Oben links: Frei / Komponieren, darunter aktuelle Harmonie
- Untere Leiste: Farbe / Ausmalen / Linie / Gerade / Muster / Trommeln (+ Farben, Muster-Arten, Größe, Nass mischen, Verlaufen lassen); im Komponieren-Modus Zeitleiste, Play/Pause, Tempo
- Oben rechts: Instrument, Spiegel/Mandala, Rückgängig, Neue Leinwand, Speichern, Klang an/aus, Hilfe
- PC-Tasten: 1–7 Werkzeuge, M Spiegel, Strg+Z Rückgängig, Leertaste Play/Pause (Komponieren)

## Files
- `index.html`: page, UI markup, script order
- `style.css`: look of panels, dock, intro, compose bar
- `js/harmony.js`: palette with scales + chords, note helpers, colour "field" (which colour where)
- `js/audio.js`: sound engine (pad, 8 instruments, voice stealing, soft percussion, reverb, echo, ambience)
- `js/canvas.js`: layers (paper, colour, ink), symmetry, undo (incl. composition), export
- `js/brushes.js`: watercolour brush (dry/wet), "let it run", coloured calligraphic ink
- `js/fill.js`: flood fill of closed areas (ink = walls)
- `js/patterns.js`: Zentangle patterns (items carry timestamps for composing)
- `js/store.js`, `js/coach.js`, `js/recorder.js`, `js/idle.js`: autosave, onboarding, recording, resting picture
- `js/perform.js`: perform mode (effects pad + controls)
- `js/templates.js`: start templates (Wellen, Mandala, Kachel)
- `js/snap.js`: Magnet / snapping of lines
- `js/drums.js`: drum tool (zones, dots, guide)
- `js/compose.js`: composition mode (sections, sequential melodies, fill beats, recorded taps, scheduler)
- `js/fx.js`: ripples and floating dust motes
- `js/ui.js`: dock, swatches, instrument panel, mode switch, timeline, toasts
- `js/main.js`: pointer input → tools, animation loop
- `game.json`: title and description for the workshop gallery

## Currently working on
- (person / agent: what, which files)

## Ideas / next steps
- Mehr Muster (Schuppen, Gitter, Schraffur), Klangwelten wählbar (Regen, Wald, Meer)
- Komposition als Audio-Datei speichern
