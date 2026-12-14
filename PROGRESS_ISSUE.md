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

- [x] Colour-blind friendly, calm palette (Paul Tol based, lightness-separated) + optional symbols on each layer
- [x] Sand-art bottles: 6 shapes (urn, flask, hourglass, onion, gourd, tube), shape changes every level
- [x] Sand texture moves and tilts with the glass; the falling stream's texture scrolls
- [x] Flowing sand sound: pink-noise stream with flutter, soft grains, low landing rumble, soft reverb
- [x] Share on the win screen: image card (Web Share API), falls back to text, then clipboard
- [x] Par: fewest pours from an A* search in a Web Worker (exact on nearly every level), "+N over par", extra praise for perfect solves
- [x] Play timer (pauses in background); time and par included in sharing
- [x] No upper limit: past ~difficulty 80 every round uses the top settings, endlessly
- [x] Custom domain CNAME sandsort.joe.gl
- [x] Dusk background (dark, cool) for strong contrast with every sand colour
- [x] iOS fixes: audio unlock on touchend/click + audioSession "playback" (plays with silent switch on), haptics via iOS 18 switch-toggle, background fills home-indicator area
- [x] Service worker is network-first with auto-reload, so updates appear on next launch

- [x] Gentler audio: soft glass tap pitched by fill, dull knock for empty bottles, much softer pour, quieter chimes
- [x] Audio rebuilt after the app is backgrounded (iOS breaks the old context)
- [x] iOS haptic tick queued to touchend (iOS only allows it there)
- [x] Par verified against brute-force BFS: 60/60 puzzles match
- [x] "Show par solution" on the win screen when over par: replays the optimal pours (stats/progress untouched)
- [x] Calmer pacing (~2x slower pours, gentler lift, slower thinner stream); tap sound only on pick-up; duller glass tap; trickling grain sound that eases in/out
- [x] Near-inaudible sound mix; cork sound for a filled bottle; soft swelling chord on win; separate Sound effects / Celebration sounds settings; haptics only on empty/invalid taps
- [x] "Compare with par": replays the par route closest to the player's pours (matching pours fast in teal, pause with You/Par labels where par differs, then par's finish); volume raised ~2x
- [x] Louder effects only (empty knock and cork ~4x, glass tap ~3x, sand ~2x); celebration level unchanged
- [x] Haptic tick with every glass tap sound (pick up, put down, tapping a finished bottle)
- [x] iOS 26.5 blocked scripted switch haptics: board now covered by an invisible real switch the player's tap toggles (cancelled for silent taps) — needs on-device check
- [x] Knock and cork ~2.5x louder, glass tap ~1.4x, gentler limiter
- [x] Sound levels set by measurement (+~10 dB effects): taps/knock/cork peak -11..-15 dBFS, sand -17, chime ~8 dB below the knock; cork rebuilt as squeak + pop and knock raised in pitch so phone speakers play them
- [x] Volume slider in the menu (default -8 dB); glass tap a further -2.5 dB
- [x] Palette re-chosen by measurement: worst pair under any colour-vision type 6.1 → 15.6 CIEDE2000 (calm chroma cap, ordered for early levels); glass tap -3.5 dB
- [x] Play limit: N rounds or N minutes per hour/day; editable until reached, then locked until the next hour/midnight; a round in progress always finishes
- [x] Daily challenge: seeded by the date (same puzzle for everyone, weekday difficulty), offered on load until done or skipped, playable from the menu, streaks, stats-only share card
- [x] "Report a problem or suggest an idea" link in the menu opens a GitHub issue pre-filled with the game, seed, difficulty, starting layout and device
- [x] Friend challenges: level shares carry level, difficulty, seed and the sharer's pours/time in the link; opening it offers "Accept challenge" or "Continue/Start my levels", and the win screen compares scores
- [x] Help penalties in shared/competitive scores: undo +1, hint +3, extra jar +5 (score = pours + penalty; par, friend links and share card use it)
- [x] Share text keeps the link mid-sentence so iOS Messages shows one text bubble (no separate link preview); durations as "3m 36s" so they aren't read as clock times

## To do
- [ ] Turn on GitHub Pages (Settings → Pages → main / root)
- [ ] Re-test on iPhone after update: sound, haptics, bottom strip
- [ ] Cloudflare DNS: CNAME sandsort → glombek.github.io (DNS only), then Enforce HTTPS
- [ ] Ideas: hidden "mystery" layers at high difficulty
