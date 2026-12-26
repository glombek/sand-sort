/* Scoring: par, points for help and the pass mark. */
'use strict';

// ---------------------------------------------------------------- par (worker)
let parWorker = null;
try {
  parWorker = new Worker('par-worker.js');
  parWorker.onmessage = e => (e.data.type === 'closest' ? onClosest(e.data) : onPar(e.data));
  parWorker.onerror = () => { parWorker = null; requestPar(); }; // work it out here instead
} catch (e) { parWorker = null; }
const roundId = () => S.level + ':' + S.initial + (S.collar ? `:${S.collar.k}-${S.collar.c}` : '');
function requestPar() {
  if (!S || S.par != null) return;
  const msg = { id: roundId(), jars: JSON.parse(S.initial), cap: S.cap, collar: S.collar };
  if (parWorker) parWorker.postMessage(msg);
  else setTimeout(() => onPar(Object.assign({ id: msg.id }, computePar(msg.jars, msg.cap, msg.collar))), 50);
}
function onPar(r) {
  if (!S || r.id !== roundId()) return;
  if (r.par == null) S.parUnknown = true;
  else { S.par = r.par; S.parExact = r.exact; S.parMoves = r.moves; }
  if (!S.won) stash();
  updateHud();
  // Par can arrive after the win: only then is it known whether the level is passed.
  if (S.won && lastWin) { settleLevel(); renderWin(); updateLock(); }
}

// ---------------------------------------------------------------- score and pass mark
// Help costs points in scores you compare or share: each undo +1, each hint +3, the
// extra jar +5. Score = pours + penalty; par and friend challenges use the score.
const PENALTY = { undo: 1, hint: 3, jar: 5 };
const penaltyOf = r => (r.undos || 0) * PENALTY.undo + (r.hints || 0) * PENALTY.hint + (r.extraUsed ? PENALTY.jar : 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function aidsText(w) {
  const a = [];
  if (w.hints) a.push(plural(w.hints, 'hint'));
  if (w.undos) a.push(plural(w.undos, 'undo'));
  if (w.extraUsed) a.push('extra jar');
  return a.join(', ');
}
// "14 pours" or "18 (14 pours +4 for 1 hint, 1 undo)"
const scoreText = w => (w.pen ? `${w.score} (${w.moves} pours +${w.pen} for ${aidsText(w)})` : `${w.moves} pours`);
// A level is passed, and the next one opens, when the score is close enough to par:
// within PASS.min pours, or PASS.share of par on longer rounds. A best guess for now;
// tune it with the 'over par' values of the 'Level reached' and 'Level not passed' events.
const PASS = { min: 5, share: 0.25 };
const passMargin = par => Math.max(PASS.min, Math.ceil(par * PASS.share));
// Par result for the last win: { perfect, over, par } (par may still be computing).
function parResult() {
  if (!lastWin) return null;
  const par = S && S.level === lastWin.level ? S.par : lastWin.par;
  if (par == null) return { par: null };
  lastWin.par = par;
  return { par, perfect: lastWin.score <= par, over: Math.max(0, lastWin.score - par) };
}
