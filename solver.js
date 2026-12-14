/* Sand Sort solvers — shared by the page and the par worker. */
'use strict';

// Fast depth-first search (not optimal): used to check a round can be solved.
// Depth-first search with state de-duplication. Returns {moves, nodes} or null.
function solve(jars, cap, maxNodes = 40000) {
  const start = jars.map(j => j.map(c => String.fromCharCode(97 + c)).join(''));
  const seen = new Set();
  const path = [];
  let nodes = 0;
  const won = s => s.every(j => j.length === 0 || (j.length === cap && /^(.)\1*$/.test(j)));
  function dfs(s) {
    if (won(s)) return true;
    if (++nodes > maxNodes) return false;
    const key = s.slice().sort().join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    const firstEmpty = s.findIndex(x => x.length === 0);
    const moves = [];
    for (let i = 0; i < s.length; i++) {
      const a = s[i];
      if (!a.length) continue;
      const top = a[a.length - 1];
      let run = 1;
      while (run < a.length && a[a.length - 1 - run] === top) run++;
      const uniform = run === a.length;
      if (uniform && a.length === cap) continue;
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue;
        const b = s[j];
        if (b.length >= cap) continue;
        if (b.length === 0) { if (uniform || j !== firstEmpty) continue; }
        else if (b[b.length - 1] !== top) continue;
        const amt = Math.min(run, cap - b.length);
        let pri = b.length === 0 ? 0 : (amt === run ? 3 : 1);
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
function astar(jars, cap, maxNodes = 80000, weight = 1) {
  const enc = jars.map(j => j.map(c => String.fromCharCode(97 + c)).join(''));
  const nColors = new Set(enc.join('')).size;
  const hOf = s => { let r = 0; for (const j of s) for (let i = 0; i < j.length; i++) if (i === 0 || j[i] !== j[i - 1]) r++; return r - nColors; };
  const key = s => s.slice().sort().join('|');
  const heap = new Heap((x, y) => x.f < y.f || (x.f === y.f && x.g > y.g));
  const h0 = hOf(enc);
  heap.push({ s: enc, g: 0, h: h0, f: weight * h0, parent: null, mv: null });
  const best = new Map([[key(enc), 0]]);
  let nodes = 0;
  while (heap.size) {
    const n = heap.pop();
    if (n.h === 0) {
      const moves = [];
      for (let x = n; x.parent; x = x.parent) moves.push(x.mv);
      return { moves: moves.reverse(), exact: weight === 1, nodes };
    }
    if (best.get(key(n.s)) < n.g) continue;
    if (++nodes > maxNodes) return null;
    const s = n.s;
    const firstEmpty = s.findIndex(x => x.length === 0);
    for (let i = 0; i < s.length; i++) {
      const a = s[i];
      if (!a.length) continue;
      const top = a[a.length - 1];
      let run = 1;
      while (run < a.length && a[a.length - 1 - run] === top) run++;
      const uniform = run === a.length;
      if (uniform && a.length === cap) continue;
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue;
        const b = s[j];
        if (b.length >= cap) continue;
        if (b.length === 0) { if (uniform || j !== firstEmpty) continue; }
        else if (b[b.length - 1] !== top) continue;
        const amt = Math.min(run, cap - b.length);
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
function computePar(jars, cap) {
  let r = astar(jars, cap, 120000, 1);
  if (r) return { par: r.moves.length, exact: true, moves: r.moves };
  for (const w of [1.3, 1.8, 3]) {
    r = astar(jars, cap, 120000, w);
    if (r) return { par: r.moves.length, exact: false, moves: r.moves };
  }
  r = solve(jars, cap, 300000);
  return r ? { par: r.moves.length, exact: false, moves: r.moves } : { par: null, exact: false, moves: null };
}

// Best next pour for a hint (fast, near-optimal).
function hintPath(jars, cap) {
  return astar(jars, cap, 25000, 1.5) || astar(jars, cap, 40000, 3) || solve(jars, cap, 60000);
}
