# Sand Sort

An offline mobile puzzle game (PWA): sort the coloured sand so that each jar holds a single colour.

- **Play:** tap a jar, then tap another to pour. Sand only lands on the same colour or in an empty jar.
- **Generated rounds:** every round is generated on the fly from a *difficulty score*. The score rises as you solve rounds, faster when you solve without hints, undos or the extra jar. A built-in solver checks that every round can be solved and picks a harder or easier layout to match the score. The score also sets the number of colours (3 to 12) and the jar size (4, 5 or 6).
- **Progress:** level, difficulty score, settings and the round in progress are saved in `localStorage`.
- **Offline:** a service worker caches every file, and the game can be installed to the home screen.
- **Sound:** granular sand-pour audio synthesised with Web Audio (no audio files).

## Hosting
Static files only. Enable GitHub Pages on the `main` branch (root). All paths are relative, so it works from a project subpath.

When you change any file, bump `CACHE` in `sw.js` so installed copies update.
