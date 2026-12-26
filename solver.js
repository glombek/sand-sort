/* Sand Sort solvers — shared by the page and the par worker. */
'use strict';

// Some rounds have special jars, described by an optional rules object:
//   collar { k, c }  jar k only takes colour c, and c must finish there
//   sizes [...]      layers each jar holds; a jar with no entry holds the round's `cap`
//   broken k         jar k never counts as finished, so it must end up empty
//   goal { k, c }    colour c must finish in jar k, as with a collar, but jar k takes any colour
const jarSize = (k, cap, rules) => (rules && rules.sizes && rules.sizes[k]) || cap;
// The rules as the searches use them. Colour cc must finish in jar ck, from the collar or the
// goal (-1 and '' without either). `only` is the jar that takes nothing but cc: ck with a collar.
// kind: jars with the same kind are interchangeable ('' is a plain jar).
function searchRules(jars, cap, rules) {
  const { collar, goal, broken = -1 } = rules || {}, to = collar || goal;
  const ck = to ? to.k : -1, cc = to ? String.fromCharCode(97 + to.c) : '', only = collar ? ck : -1;
  const size = jars.map((j, i) => jarSize(i, cap, rules));
  const kind = size.map((n, i) => (n === cap ? '' : n) + (i === ck ? '!' : '') + (i === broken ? '~' : ''));
  const plain = kind.every(x => !x);
  return {
    ck, cc, only, size, kind,
    start: jars.map(j => j.map(c => String.fromCharCode(97 + c)).join('')),
    // A state's key ignores the order of jars of the same kind.
    key: s => (plain ? s.slice() : s.map((x, i) => kind[i] + x)).sort().join('|'),
    won: s => s.every((j, i) => j.length === 0 || (i !== broken && j.length === size[i] && /^(.)\1*$/.test(j) && (ck < 0 || (i === ck) === (j[0] === cc)))),
    // Whether jar i, holding nothing but `top`, is already where it belongs. A goal jar that isn't
    // full yet can still be worth emptying, because it takes other colours too.
    home: (i, len, top) => i !== broken && (i === only || len === size[i]) && (i === ck) === (top === cc),
    // Whether jar j is the first empty one of its kind: pouring into any other is the same move.
    firstEmpty: (s, j) => s.findIndex((x, i) => x.length === 0 && kind[i] === kind[j]) === j,
  };
}

// Fast depth-first search (not optimal): used to check a round can be solved.
// Depth-first search with state de-duplication. Returns {moves, nodes} or null.
function solve(jars, cap, maxNodes = 40000, rules = null) {
  const { ck, cc, only, size, kind, start, key: stateKey, won, home, firstEmpty } = searchRules(jars, cap, rules);
  const seen = new Set();
  const path = [];
  let nodes = 0;
  function dfs(s) {
    if (won(s)) return true;
    if (++nodes > maxNodes) return false;
    const key = stateKey(s);
    if (seen.has(key)) return false;
    seen.add(key);
    const moves = [];
    for (let i = 0; i < s.length; i++) {
      const a = s[i];
      if (!a.length) continue;
      const top = a[a.length - 1];
      let run = 1;
      while (run < a.length && a[a.length - 1 - run] === top) run++;
      const uniform = run === a.length;
      if (uniform && home(i, a.length, top)) continue;
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue;
        const b = s[j];
        if (b.length >= size[j]) continue;
        if (j === only && top !== cc) continue;
        if (b.length === 0) { if ((uniform && kind[i] === kind[j]) || !firstEmpty(s, j)) continue; }
        else if (b[b.length - 1] !== top) continue;
        const amt = Math.min(run, size[j] - b.length);
        let pri = b.length === 0 && (j !== ck || top !== cc) ? 0 : (amt === run ? 3 : 1);
        if (b.length && /^(.)\1*$/.test(b)) pri += 1;
        moves.push([pri, i, j, amt, top]);
      }
    }
    moves.sort((x, y) => y[0] - x[0]);
    for (const [, i, j, amt, top] of moves) {
      const ns = s.slice();
      ns[i] = s[i].slice(0, s[i].length - amt);
      ns[j] = s[j] + top.repeat(amt);
      path.push([i, j]);
      if (dfs(ns)) return true;
      path.pop();
      if (nodes > maxNodes) return false;
    }
    return false;
  }
  return dfs(start) ? { moves: path.slice(), nodes } : null;
}


// Binary min-heap.
class Heap {
  constructor(less) { this.a = []; this.less = less; }
  get size() { return this.a.length; }
  push(x) {
    const a = this.a; a.push(x);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}

// A* search for the fewest pours. Heuristic: (number of colour runs) − (number of
// colours). A pour can merge at most one run, so it never overestimates; with
// weight 1 the result is optimal. weight > 1 trades optimality for speed.
// With a collar or a goal, 1 is added until its colour is at the bottom of its jar: that jar
// has to be emptied first, and the pour that starts it again merges nothing.
function astar(jars, cap, maxNodes = 80000, weight = 1, rules = null) {
  const { ck, cc, only, size, kind, start: enc, key, won, home, firstEmpty } = searchRules(jars, cap, rules);
  const nColors = new Set(enc.join('')).size;
  const hOf = s => { let r = 0; for (const j of s) for (let i = 0; i < j.length; i++) if (i === 0 || j[i] !== j[i - 1]) r++; return r - nColors + (ck < 0 || s[ck][0] === cc ? 0 : 1); };
  const heap = new Heap((x, y) => x.f < y.f || (x.f === y.f && x.g > y.g));
  const h0 = hOf(enc);
  heap.push({ s: enc, g: 0, h: h0, f: weight * h0, parent: null, mv: null });
  const best = new Map([[key(enc), 0]]);
  let nodes = 0;
  while (heap.size) {
    const n = heap.pop();
    if (won(n.s)) {
      const moves = [];
      for (let x = n; x.parent; x = x.parent) moves.push(x.mv);
      return { moves: moves.reverse(), exact: weight === 1, nodes };
    }
    if (best.get(key(n.s)) < n.g) continue;
    if (++nodes > maxNodes) return null;
    const s = n.s;
    for (let i = 0; i < s.length; i++) {
      const a = s[i];
      if (!a.length) continue;
      const top = a[a.length - 1];
      let run = 1;
      while (run < a.length && a[a.length - 1 - run] === top) run++;
      const uniform = run === a.length;
      if (uniform && home(i, a.length, top)) continue;
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue;
        const b = s[j];
        if (b.length >= size[j]) continue;
        if (j === only && top !== cc) continue;
        if (b.length === 0) { if ((uniform && kind[i] === kind[j]) || !firstEmpty(s, j)) continue; }
        else if (b[b.length - 1] !== top) continue;
        const amt = Math.min(run, size[j] - b.length);
        const ns = s.slice();
        ns[i] = a.slice(0, a.length - amt);
        ns[j] = b + top.repeat(amt);
        const g = n.g + 1, k = key(ns);
        const old = best.get(k);
        if (old !== undefined && old <= g) continue;
        best.set(k, g);
        const h = hOf(ns);
        heap.push({ s: ns, g, h, f: g + weight * h, parent: n, mv: [i, j] });
      }
    }
  }
  return null;
}

// Par = fewest pours that solve the round. Exact when the optimal search finishes
// within budget; otherwise the best near-optimal answer found.
function computePar(jars, cap, rules) {
  let r = astar(jars, cap, 120000, 1, rules);
  if (r) return { par: r.moves.length, exact: true, moves: r.moves };
  for (const w of [1.3, 1.8, 3]) {
    r = astar(jars, cap, 120000, w, rules);
    if (r) return { par: r.moves.length, exact: false, moves: r.moves };
  }
  r = solve(jars, cap, 300000, rules);
  return r ? { par: r.moves.length, exact: false, moves: r.moves } : { par: null, exact: false, moves: null };
}

// Best next pour for a hint (fast, near-optimal).
function hintPath(jars, cap, rules) {
  return astar(jars, cap, 25000, 1.5, rules) || astar(jars, cap, 40000, 3, rules) || solve(jars, cap, 60000, rules);
}

// Apply a pour in place using the game's rules. Returns false if not allowed.
function applyPour(s, i, j, cap, rules) {
  const a = s[i], b = s[j], size = jarSize(j, cap, rules);
  if (!a || !b || i === j || !a.length || b.length >= size) return false;
  const top = a[a.length - 1];
  if (rules && rules.collar && j === rules.collar.k && top !== rules.collar.c) return false;
  if (b.length && b[b.length - 1] !== top) return false;
  let run = 0;
  for (let q = a.length - 1; q >= 0 && a[q] === top; q--) run++;
  for (let n = Math.min(run, size - b.length); n > 0; n--) b.push(a.pop());
  return true;
}

// The par solution closest to the player's pours: the longest prefix of the
// player's pours that can still be finished in par, followed by an optimal finish.
// f(k) = k + (fewest pours from the state after k of the player's pours) never
// decreases, so the prefixes that keep par form one block: binary search it.
function closestPar(jars, cap, log, rules) {
  const n0 = jars.length;
  const states = [jars.map(j => j.slice())], used = [];
  for (const [i, j] of log || []) {
    if (i >= n0 || j >= n0) break; // the extra jar isn't part of par
    const s = states[states.length - 1].map(x => x.slice());
    if (!applyPour(s, i, j, cap, rules)) break;
    states.push(s); used.push([i, j]);
  }
  const rest = k => astar(states[k], cap, 150000, 1, rules);
  const r0 = rest(0);
  if (!r0) return null;
  const par = r0.moves.length;
  let lo = 1, hi = used.length, bestK = 0, bestRest = r0.moves;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = rest(mid);
    if (r && mid + r.moves.length === par) { bestK = mid; bestRest = r.moves; lo = mid + 1; }
    else hi = mid - 1;
  }
  return { k: bestK, par, moves: used.slice(0, bestK).concat(bestRest), deviation: (log || [])[bestK] || null };
}
