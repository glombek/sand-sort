# Sand Sort

Play at https://sandsort.joe.gl

An offline mobile puzzle game (PWA): sort the coloured sand so that each jar holds a single colour.

- **Play:** tap a jar, then tap another to pour. Sand only lands on the same colour or in an empty jar.
- **Generated rounds:** every round is generated on the fly from a *difficulty score*. The score rises as you solve rounds, faster when you solve without hints, undos or the extra jar. A built-in solver checks that every round can be solved and picks a harder or easier layout to match the score. The score also sets the number of colours (3 to 12) and the jar size (4, 5 or 6).
- **Coloured collar:** from Medium difficulty, about one round in three has a jar with a coloured collar. Only that colour can be poured into the jar, and it has to finish there. At first the collar matches the sand at the bottom of its jar; from Hard it can be any colour. The settings are `COLLAR` in `js/generator.js`. Friend links carry the collar (`&c=jar-colour`), so changing the settings never changes a shared puzzle.
- **Broken bottle:** from Hard difficulty, about one round in five has a broken bottle in place of one of the two spare jars, never together with a collar except in a big jar round. It holds only 2 layers, can't be corked, and has to be empty to finish. That is much harder, so these rounds use the layout of a lower difficulty. The settings are `BOTTLE` in `js/generator.js`, chosen by simulation. Friend links carry the difficulty of the layout (`&b=layout-difficulty`), so changing how often the bottle appears or how easy its layouts are never changes a shared puzzle.
- **Big jar:** from Expert difficulty, about one round in eight has a jar of twice the size. It starts full of mixed sand, and one colour has twice as much sand as the others and has to finish there. There are four settings: A (a collar on the big jar and three spare jars), B (a collar, two spares and a broken bottle), C (no collar, so any colour can be poured in and players work out the right one) and D (a collar and two spares, only from Master). A player's first big jar level is always A, and there are never two in a row. The settings are `BIG` in `js/generator.js`, chosen by simulation. Friend links carry the setting and the difficulty of the layout (`&j=setting-layout`), so changing how often each setting appears or how easy its layouts are never changes a shared puzzle.
- **Passing a level:** the next level opens when your score (pours plus help penalties) is within 5 of par, or within 25% of par if that is more. Otherwise you stay on the level and get a new puzzle. Any puzzle solved short of perfect can be retried, and retrying never loses a pass. The threshold is `PASS` in `js/score.js`. Daily and friend challenges have no threshold.
- **Progress:** level, difficulty score, settings and the round in progress are saved in `localStorage`.
- **Offline:** a service worker caches every file, and the game can be installed to the home screen.
- **Analytics:** cookieless [Plausible](https://plausible.io) page views and game events (levels reached and not passed, daily and friend challenge results, shares, play limits). No seeds, layouts or device details are sent. Events are dropped while offline.
- **Sound:** granular sand-pour audio synthesised with Web Audio (no audio files).

## Code
Plain scripts with no framework or bundler. They share top-level names, and `index.html` loads them in the order below. While loading, a script can use only what the scripts above it define; inside functions it can use anything. Page events and timers are set up in `js/boot.js`, so they can't fire before everything has loaded.

| File | Holds |
| --- | --- |
| `solver.js` | solver and par search, shared with the worker |
| `js/palette.js` | sand colours and their names, colour-blind symbols, bottle shapes |
| `js/analytics.js` | `track()`, which sends usage events |
| `js/generator.js` | random numbers, difficulty score, puzzle generator, coloured collar, broken bottle, big jar |
| `js/state.js` | saved progress (`save`), the current round (`S`), starting and loading rounds, play timer |
| `js/score.js` | par (through the worker), help penalties, pass mark |
| `js/audio.js` | sound effects, haptics |
| `js/canvas.js` | canvases, sand textures, background, jar layout |
| `js/jars.js` | drawing one jar |
| `js/render.js` | animation state, render loop, falling sand and sparkles |
| `js/ui.js` | `$()`, level and pours display, toast, rule card, confirm dialog |
| `js/input.js` | taps on jars, reliable button taps |
| `js/moves.js` | pouring rules, pours, undo, restart, hint, extra jar |
| `js/win.js` | win screen, passing a level, next and retry buttons |
| `js/replay.js` | comparing your pours with par |
| `js/share.js` | share picture, message and link |
| `js/menu.js` | menu, settings, problem reports, reset |
| `js/limit.js` | play limit and lock screen |
| `js/friend.js` | friend challenge links |
| `js/daily.js` | daily challenge |
| `js/boot.js` | starts the game, page events and timers |

`par-worker.js` runs the par search off the main thread, and `sw.js` is the service worker.

## Colours
The palette in `js/palette.js` is the 11 basic colour names (red, orange, yellow, green, blue, purple, pink, brown, grey, white, black) plus turquoise, so that no two colours share an everyday name. The shades were chosen by measurement and player feedback, with extra space between grey and green.

`python3 tools/palette.py` (needs numpy) measures the palette: every pair is at least 13.2 CIEDE2000 apart for normal vision and for simulated protanopia, deuteranopia and tritanopia. Re-run it before changing colours. It also searches for a palette with the largest measured gaps, but that search ignores colour names and can return several greys, browns or purples.

## Hosting
Static files only, hosted on GitHub Pages. All paths are relative, so it works from a project subpath. For local development, serve the repository root with any static server, such as `python3 -m http.server`.

Every push to `main` runs `.github/workflows/deploy.yml`, which deploys the files listed in `ASSETS` in `sw.js`. `tools/build.js` names the service worker cache after a hash of those files, so installed copies update without a manual version bump. When you add a file, add it to `ASSETS` (and a script also needs a tag in `index.html`). The build fails if a listed file is missing, or if a script or stylesheet in use is not listed.

To see what will be deployed, run `node tools/build.js <empty folder>` (needs Node, no packages).

**One-time setup:** in the repository's **Settings > Pages**, set **Source** to **GitHub Actions**, and check that **Custom domain** is still `sandsort.joe.gl`. GitHub ignores the `CNAME` file for sites deployed this way.
