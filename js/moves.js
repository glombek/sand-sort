/* Pouring rules, making a pour, and the undo, restart, hint and extra jar buttons. */
'use strict';

// ---------------------------------------------------------------- rules
const topOf = j => j[j.length - 1];
function runOf(j) { let r = 0; const t = topOf(j); for (let k = j.length - 1; k >= 0 && j[k] === t; k--) r++; return r; }
// How many layers jar k holds.
const capOf = k => jarSize(k, S.cap, S);
// Whether colour c may finish in jar k: a home jar (one with a collar, or the big jar) and its colour go together.
const rightJar = (k, c, home = homeJar()) => !home || (k === home.k) === (c === home.c);
// Full of one colour, in the right jar, and not the broken bottle.
function isComplete(k) {
  const j = S.jars[k];
  return k !== S.broken && j.length === capOf(k) && j.every(x => x === j[0]) && rightJar(k, j[0]);
}
function pourAmount(i, k, ignoreCollar) {
  const a = S.jars[i], b = S.jars[k];
  if (i === k || !a.length || b.length >= capOf(k)) return 0;
  if (b.length && topOf(b) !== topOf(a)) return 0;
  if (S.collar && k === S.collar.k && topOf(a) !== S.collar.c && !ignoreCollar) return 0;
  return Math.min(runOf(a), capOf(k) - b.length);
}
function isWon() { return S.jars.every((j, k) => j.length === 0 || isComplete(k)); }
function hasMoves() {
  for (let i = 0; i < S.jars.length; i++) for (let k = 0; k < S.jars.length; k++) {
    if (pourAmount(i, k) && !isComplete(i)) {
      // pouring a uniform jar into an empty one is not progress, unless it goes from a wrong jar to a right one or one is the broken bottle
      const top = topOf(S.jars[i]), moving = (i === S.broken) !== (k === S.broken) || (!rightJar(i, top) && rightJar(k, top));
      if (!moving && !S.jars[k].length && runOf(S.jars[i]) === S.jars[i].length) continue;
      return true;
    }
  }
  return false;
}
// Everything else is sorted and only the broken bottle's sand is left to move.
function onlyBottleLeft(jars) {
  const rest = jars.map((j, k) => k).filter(k => k !== S.broken && jars[k].length);
  return S.broken != null && jars[S.broken].length > 0 && rest.every(k => runOf(jars[k]) === jars[k].length && rightJar(k, topOf(jars[k]))) && new Set(rest.map(k => topOf(jars[k]))).size === rest.length;
}

// ---------------------------------------------------------------- moves
function startPour(i, j, speed = 1) {
  const amt = pourAmount(i, j);
  const c = topOf(S.jars[i]);
  busy = true; hint = null;
  anim = { i, j, amt, c, phase: 'go', t0: performance.now(), p: 0,
    dur: { go: 480 * speed, pour: (750 + 260 * amt) * speed, back: 460 * speed } };
  selected = -1;
  requestRender();
}
function startPourSound() {
  const from = fillOf(anim.j);
  Sound.pour(anim.dur.pour / 1000, from, from + anim.amt / capOf(anim.j));
}
function commitPour(now) {
  const { i, j, amt } = anim;
  if (replay) {
    for (let n = 0; n < amt; n++) S.jars[j].push(S.jars[i].pop());
    if (isComplete(j)) { lids[j] = now; burst(j); Sound.cork(0.38); }
    replay.idx++; updateReplayBar();
    return;
  }
  S.history.push(JSON.stringify(S.jars));
  (S.log || (S.log = [])).push([i, j]);
  if (S.history.length > 300) S.history.shift();
  for (let n = 0; n < amt; n++) S.jars[j].push(S.jars[i].pop());
  S.moves++;
  if (isComplete(j)) {
    lids[j] = now; burst(j);
    Sound.cork(0.38); vibrate(15);
  } else if (S.goal && !S.goalTold && j !== S.goal.k && S.jars[j].length === capOf(j) && S.jars[j].every(x => x === S.goal.c)) {
    S.goalTold = true; // without a collar, the missing cork could look like a bug
    toast("There's more of this colour. It belongs in the big jar.", 4000);
  }
  saveCurrent();
  updateHud();
}
function afterMove() {
  if (replay) { replayStep(); return; }
  if (S.won) { requestRender(); return; }
  if (isWon()) {
    setTimeout(onWin, 450);
  } else if (!hasMoves()) {
    toast('No moves left — undo or add a jar');
  } else if (onlyBottleLeft(S.jars) && !(S.history.length && onlyBottleLeft(JSON.parse(topOf(S.history))))) {
    nudge = { k: S.broken, t0: performance.now() };
  }
  requestRender();
}

// ---------------------------------------------------------------- buttons
// Finish the pour in progress at once, so a button tapped during it isn't ignored.
function finishPour() {
  if (!anim || replay) return;
  if (anim.phase !== 'back') commitPour(performance.now());
  anim = null; busy = false; afterMove();
}
$('undoBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || !S.history.length || isWon()) return; // a winning pour stands: the win screen is on its way
  S.jars = JSON.parse(S.history.pop());
  if (S.log) S.log.pop();
  S.moves = Math.max(0, S.moves - 1); S.undos++;
  lids = S.jars.map((j, k) => (isComplete(k) ? -1 : 0));
  selected = -1; hint = null;
  Sound.tap(0.3, 0.6); saveCurrent(); updateHud(); requestRender(); trackHelp('undo');
  toast(`Undo · +${PENALTY.undo} to your score`);
};
$('restartBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || isWon()) return;
  if (!S.moves) { restartPuzzle(); return; } // nothing to lose
  const pen = penaltyOf(S);
  askConfirm('Restart puzzle?', `This clears your ${plural(S.moves, 'pour')}. ` + (pen ? `The +${pen} for help you've used stays, and the clock keeps running.` : 'The clock keeps running.'), 'Restart', restartPuzzle);
};
function restartPuzzle() {
  let jars = JSON.parse(S.initial);
  if (S.extraUsed) jars.push([]);
  S.jars = jars; S.history = []; S.log = []; S.moves = 0;
  resetView(); saveCurrent(); updateHud(); requestRender();
  toast('Restarted');
}
$('hintBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || isWon()) return;
  const sol = hintPath(S.jars, S.cap, rulesOf(S));
  if (!sol || !sol.moves.length) { toast(sol ? 'Already solved!' : 'No solution from here — try undo'); return; }
  const [i, j] = sol.moves[0];
  S.hints++; saveCurrent(); updateHud(); trackHelp('hint'); toast(`Hint · +${PENALTY.hint} to your score`);
  selected = i; hint = { i, j };
  Sound.tap(0.2, 0.8);
  requestRender();
};
$('jarBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || S.extraUsed || isWon()) return;
  askConfirm('Add an extra jar?', `You get one empty jar, but it adds +${PENALTY.jar} to your score. It can't be taken back, even by restarting.`, `Add jar (+${PENALTY.jar})`, addJar);
};
function addJar() {
  S.extraUsed = true;
  S.jars.push([]);
  S.history = S.history.map(h => { const a = JSON.parse(h); a.push([]); return JSON.stringify(a); });
  lifts.push(0); shakes.push(0); lids.push(0);
  layout(); saveCurrent(); updateHud(); requestRender();
  Sound.knock(); trackHelp('extra jar'); toast(`Extra jar · +${PENALTY.jar} to your score`);
}
const trackHelp = type => track('Help used', { type, round: S.daily ? 'daily' : S.friend ? 'friend' : 'level' });
