# Progress: Sand Sort PWA

## Done
- [x] Sand sorting game logic: pour rules, win detection, detection of no moves left
- [x] Rounds generated on the fly from a difficulty score, each one checked solvable by a built-in solver
- [x] Adaptive difficulty: score rises by +1, +1.5 for a clean solve, less after hints, undos or the extra jar
- [x] Score sets the number of colours (3 to 12), jar size (4, 5 or 6) and which layout is picked (harder or easier)
- [x] Undo, restart, hint (from the solver), one extra jar per round
- [x] localStorage: level, difficulty, settings and the round in progress (restored after reload)
- [x] Graphics: grain textures, wavy layer edges, falling grains, a sand mound that builds while pouring, glass jars, cork lids and sparkles when a jar is done, desert background
- [x] Sound (Web Audio, no files): granular sand pour whose pitch rises as the jar fills, glass tink, chime when a jar is complete, win arpeggio
- [x] PWA: manifest, cache-first service worker, icons (including maskable), works offline
- [x] Headless test: one level solved end to end, no console errors

## To do
- [ ] Turn on GitHub Pages (Settings → Pages → main / root)
- [ ] Test on real iOS and Android devices (install to home screen, sound, vibration)
- [ ] Ideas: colour-blind symbols, hidden "mystery" layers at high difficulty, daily puzzle
