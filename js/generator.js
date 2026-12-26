/* Seeded puzzle generator and the difficulty score that drives it. */
'use strict';

// ---------------------------------------------------------------- rng
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- difficulty
// The difficulty score is a rating that grows as you solve rounds (faster when you
// solve cleanly, slower when you lean on hints or the extra jar). Every round is
// generated from it on the fly.
// There is no upper limit: past difficulty ~80 every round uses the top settings
// (12 colours, 6-unit bottles, hardest layout of the candidates) and levels keep coming.
function paramsFor(score) {
  const d = Math.max(1, Math.floor(score));
  let colors, cap;
  if (d < 30) { cap = 4; colors = Math.min(12, 3 + Math.floor((d - 1) / 3)); }
  else if (d < 60) { cap = 5; colors = Math.min(12, 7 + Math.floor((d - 30) / 4)); }
  else { cap = 6; colors = Math.min(12, 8 + Math.floor((d - 60) / 5)); }
  // How hard a candidate to pick among the generated ones (0 = easiest, 1 = hardest).
  const hardness = Math.min(1, 0.15 + (d - 1) / 35);
  return { d, colors, cap, empties: 2, hardness };
}
function diffName(d) {
  return d < 6 ? 'Easy' : d < 15 ? 'Medium' : d < 30 ? 'Hard' : d < 60 ? 'Expert' : 'Master';
}

// ---------------------------------------------------------------- generator
function generate(level, score, seed) {
  const p = paramsFor(score);
  const used = seed != null ? seed : level * 7919 + p.d * 104729 + 17;
  const rnd = mulberry32(used);
  const candidates = [];
  for (let attempt = 0; attempt < 40 && candidates.length < 7; attempt++) {
    const units = [];
    for (let c = 0; c < p.colors; c++) for (let k = 0; k < p.cap; k++) units.push(c);
    for (let i = units.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [units[i], units[j]] = [units[j], units[i]]; }
    const jars = [];
    for (let c = 0; c < p.colors; c++) jars.push(units.slice(c * p.cap, (c + 1) * p.cap));
    // No jar should start finished or nearly finished.
    if (jars.some(j => j.every(x => x === j[0]))) continue;
    let pairs = 0;
    for (const j of jars) for (let k = 1; k < j.length; k++) if (j[k] === j[k - 1]) pairs++;
    for (let e = 0; e < p.empties; e++) jars.push([]);
    const sol = solve(jars, p.cap, 25000);
    if (!sol) continue;
    // Difficulty metric: search effort + solution length, fewer same-colour neighbours = harder.
    const metric = Math.log2(sol.nodes + 1) * 4 + sol.moves.length - pairs * 2;
    candidates.push({ jars, metric });
  }
  if (!candidates.length) { // extremely unlikely; fall back to an easier layout
    return generate(level + 1000, Math.max(1, score - 3), seed != null ? seed + 1000 : undefined);
  }
  candidates.sort((a, b) => a.metric - b.metric);
  const pick = candidates[Math.round(p.hardness * (candidates.length - 1))];
  return { jars: pick.jars, cap: p.cap, d: p.d, seed: used };
}

// ---------------------------------------------------------------- collar
// From COLLAR.from difficulty, some rounds put a coloured collar { k, c } on one of the
// jars that starts full: only colour c can be poured into jar k, and c must finish there.
// At first the collar matches the sand at the bottom of its jar, which is easier; from
// COLLAR.anyFrom it is any colour on any jar. It is chosen after the layout, from its own
// random numbers, so the same seed gives the same layout with or without it.
const COLLAR = { from: 6, anyFrom: 15, share: 1 / 3, tries: 6 };
function pickCollar({ jars, cap, d, seed }) {
  if (d < COLLAR.from) return null;
  const rnd = mulberry32(seed ^ 0x5C011A2);
  if (rnd() >= COLLAR.share) return null;
  const full = jars.map((j, k) => k).filter(k => jars[k].length);
  for (let n = 0; n < COLLAR.tries && full.length; n++) {
    const k = full.splice(Math.floor(rnd() * full.length), 1)[0], any = Math.floor(rnd() * paramsFor(d).colors);
    const collar = checkCollar(jars, cap, { k, c: d < COLLAR.anyFrom ? jars[k][0] : any });
    if (collar) return collar;
  }
  return null;
}
// The collar itself if it fits the layout and the round can still be solved, otherwise null.
function checkCollar(jars, cap, collar) {
  return collar && jars[collar.k] && jars[collar.k].length && jars.some(j => j.includes(collar.c)) && solve(jars, cap, 10000, { collar }) ? collar : null;
}

// ---------------------------------------------------------------- broken bottle
// From BOTTLE.from difficulty, some rounds swap the last spare jar for a broken bottle: it
// holds only BOTTLE.size layers, never counts as finished and must be empty at the end.
// It never comes with a collar, except in big jar rounds (below). BOTTLE.share is the share of the rounds without one, which
// makes it about 1 in 5 of all rounds. With so little spare room the same layout is much
// harder, so these rounds use the layout of a lower difficulty: about 80% of the round's own,
// or 50% from Expert, where jars are also deeper, and never more than for difficulty 80, where
// ordinary rounds stop getting harder. Chosen by simulation, so that random pouring solves
// them about half as often as an ordinary round of the same difficulty.
// Friend links carry the layout difficulty but not the size, so changing size would change them.
const BOTTLE = { from: 15, share: 0.3, size: 2, layout: d => Math.round(Math.min(d, 80) * (d < 30 ? 0.8 : 0.5)) };
function pickBottle({ d, seed }) {
  return d >= BOTTLE.from && mulberry32(seed ^ 0xB0771E)() < BOTTLE.share ? makeBottle(BOTTLE.layout(d), seed) : null;
}
// The layout for difficulty `layout` with a broken bottle: `sizes` is what each jar holds and
// `broken` is the bottle's jar. Null if it can't be solved.
function makeBottle(layout, seed) {
  const { jars, cap } = generate(0, layout, seed), broken = jars.length - 1;
  const sizes = jars.map((j, k) => (k === broken ? BOTTLE.size : cap));
  return solve(jars, cap, 10000, { sizes, broken }) ? { jars, cap, sizes, broken, layout } : null;
}

// ---------------------------------------------------------------- big jar
// From BIG.from difficulty, some rounds have one jar of twice the size that starts full of mixed
// sand, and twice as much of one colour, which must finish there. There are four settings:
//   A  a collar on the big jar, 3 spare jars
//   B  a collar, 2 spare jars and a broken bottle
//   C  no collar, so players work out the colour themselves, 2 spare jars
//   D  a collar, 2 spare jars
// `mix` is how often each comes up, below and from BIG.hardFrom. A, B and C use the round's own
// layout. D is much harder, so it uses the layout of 60% of the difficulty, and never more than
// for difficulty 80, where ordinary rounds stop getting harder. Chosen by simulation: random
// pouring solves A far more often than an ordinary round of the same difficulty, B and C about
// as often and D about half as often.
// Friend links carry the setting and the layout difficulty, so `mix` and `layout` can be tuned
// freely, but changing `settings`, `tries` or makeBig() would change puzzles already shared.
const BIG = {
  from: 30, share: 1 / 8, hardFrom: 60, tries: 4,
  settings: { A: { collar: true, spares: 3 }, B: { collar: true, spares: 2, bottle: true }, C: { spares: 2 }, D: { collar: true, spares: 2 } },
  mix: [{ A: 0.1, B: 0.45, C: 0.45 }, { A: 0.1, B: 0.3, C: 0.3, D: 0.3 }],
  layout: (d, setting) => (setting === 'D' ? Math.round(Math.min(d, 80) * 0.6) : d),
};
// `first` is for a player who hasn't had a big jar yet: theirs is always A.
function pickBig(g, first) {
  const { d, seed } = g, rnd = mulberry32(seed ^ 0x2B16A2);
  if (d < BIG.from || rnd() >= BIG.share) return null;
  let r = rnd(), setting = 'A';
  if (!first) for (const [name, share] of Object.entries(BIG.mix[d < BIG.hardFrom ? 0 : 1])) { setting = name; if ((r -= share) < 0) break; }
  const layout = BIG.layout(d, setting);
  return makeBig(setting, layout, seed, layout === d ? g : undefined);
}
// The layout for difficulty `layout` with its last colour turned into more of another one (the
// target) and its first two jars tipped into the big jar. Null if it can't be solved.
function makeBig(setting, layout, seed, { jars: plain, cap } = generate(0, layout, seed)) {
  const { collar, spares, bottle } = BIG.settings[setting];
  const full = plain.filter(j => j.length), last = full.length - 1, rnd = mulberry32(seed ^ 0x7A46E7);
  for (let n = 0; n < BIG.tries; n++) {
    const to = { k: 0, c: Math.floor(rnd() * last) };
    const [a, b, ...rest] = full.map(j => j.map(c => (c === last ? to.c : c)));
    const jars = [a.concat(b), ...rest];
    if (jars.some(j => j.every(x => x === j[0]))) continue; // no jar should start full of one colour
    for (let e = 0; e < spares; e++) jars.push([]);
    const broken = bottle ? jars.push([]) - 1 : undefined;
    const sizes = jars.map((j, k) => (k === to.k ? 2 * cap : k === broken ? BOTTLE.size : cap));
    const rules = { sizes, broken, [collar ? 'collar' : 'goal']: to };
    if (solve(jars, cap, 10000, rules)) return { jars, cap, ...rules, big: { k: to.k, setting, layout } };
  }
  return null;
}
// The jars a round starts with: a big jar, or the generated layout g with a collar, a broken
// bottle or neither. `own` is for the player's own levels: { first, skip }, where skip rules a
// big jar out.
function dealJars(g, own = {}) {
  const big = own.skip ? null : pickBig(g, own.first);
  if (big) return startJars(big, big.collar);
  const collar = pickCollar(g);
  return startJars((!collar && pickBottle(g)) || g, collar);
}
const startJars = ({ jars, cap, sizes, broken, layout, goal, big }, collar) => ({ jars, initial: JSON.stringify(jars), cap, collar, sizes, broken, layout, goal, big });
