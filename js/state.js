/* What the game remembers: saved progress, the round being played and its timer. */
'use strict';

// ---------------------------------------------------------------- storage
const STORE_KEY = 'sandsort.v1';
const defaults = { level: 1, attempt: 0, rating: 1, solved: 0, sfx: true, celebrate: true, volume: 80, limit: { kind: 'off', n: 0, per: 'day' }, plays: [], vibe: true, symbols: false, collarSeen: false, bottleSeen: false, bigSeen: false, bigOpenSeen: false, bigMet: false, bigLast: false, current: null };
let save = Object.assign({}, defaults);
try { Object.assign(save, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* ignore */ }
// Older saves had one 'sound' switch: carry it over to both new switches.
if ('sound' in save) { if (save.sound === false) { save.sfx = false; save.celebrate = false; } delete save.sound; }
save.daily = Object.assign({ done: '', skipped: '', streak: 0, round: null }, save.daily);
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- game state
let S = null; // { level, d, cap, jars, collar, history, moves, extraUsed, hints, undos }
// A round with a broken bottle also has sizes (layers each jar holds, where it isn't cap),
// broken (which jar must end up empty) and layout (the difficulty its layout was made for).
// A round with a big jar has sizes and big { k, setting, layout }, and either a collar on that jar
// or, in setting C, goal { k, c }: the colour that must finish there, which players work out.
const rulesOf = r => ({ collar: r.collar, sizes: r.sizes, broken: r.broken, goal: r.goal }); // for the solver
// The jar one colour has to finish in and that colour, { k, c }, if this round has one.
const homeJar = () => S.collar || S.goal;

function newRound() {
  // Each further puzzle on the same level gets its own seed (kept to 32 bits for friend links).
  const n = save.attempt || 0;
  const seed = n ? (save.level * 7919 + paramsFor(save.rating).d * 104729 + 17 + n * 15485863) >>> 0 : undefined;
  const g = generate(save.level, save.rating, seed);
  S = { level: save.level, seed: g.seed, d: g.d, shape: shapeFor(save.level), ...dealJars(g, { first: !save.bigMet, skip: save.bigLast }),
        history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: null, parExact: false, elapsed: 0 };
  // The first big jar is always the easiest setting, and there are never two in a row.
  save.bigLast = !!S.big; if (S.big) save.bigMet = true;
  tStart = performance.now();
  saveCurrent();
  requestPar();
}
// The same puzzle from the start, with pours and help cleared. `passed` marks a round
// whose level is already passed, so repeating it for a perfect score can't lose the pass.
function freshCopy(r, passed) {
  return { level: r.level, seed: r.seed, d: r.d, cap: r.cap, shape: r.shape, jars: JSON.parse(r.initial), initial: r.initial, collar: r.collar, sizes: r.sizes, broken: r.broken, layout: r.layout, goal: r.goal, big: r.big,
           history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: r.par, parExact: r.parExact, parMoves: r.parMoves, elapsed: 0, passed };
}
function saveCurrent() {
  if (S && !S.won && !document.hidden) { S.elapsed = playTime(); tStart = performance.now(); }
  stash();
}
// The level round and the daily challenge are stored separately, so either can be paused.
function stash() { if (S && S.daily) save.daily.round = S; else if (S && S.friend) save.friendRound = S; else save.current = S; persist(); }
// Daily and friend challenges are side rounds: they never move your level or rating.
const sideRound = () => !!(S && (S.daily || S.friend));
function seedOf(r) { return r.seed != null ? r.seed : r.daily ? daySeed(r.daily) : r.level * 7919 + r.d * 104729 + 17; }
function startRound() {
  newRound();
  resetView(); layout(); updateHud(); requestRender();
  updateLock();
}
function loadLevelRound() {
  const cur = save.current;
  if (cur && (cur.level === save.level || cur.passed) && Array.isArray(cur.jars)) {
    S = cur;
    if (!S.shape) S.shape = shapeFor(S.level);
    if (S.elapsed == null) S.elapsed = 0;
    tStart = performance.now();
    if (S.won) reopenWin();
    requestPar();
    resetView();
  } else {
    newRound(); resetView();
  }
}

// ---------------------------------------------------------------- timer
let tStart = performance.now();
function playTime() {
  if (!S) return 0;
  if (S.won || document.hidden || ruleOpen()) return S.elapsed || 0;
  return (S.elapsed || 0) + (performance.now() - tStart);
}
function fmtTime(ms) {
  const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
}
