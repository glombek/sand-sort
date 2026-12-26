/* Winning a round: the result, whether the level is passed, and what comes next. */
'use strict';

let lastWin = null;
const PRAISE = ['Perfect pour!', 'Not a grain wasted!', 'Sand master!', 'Flawless flow!', 'Pure zen!'];
function onWin() {
  S.elapsed = playTime(); S.won = true;
  const perfect = S.par != null && S.moves + penaltyOf(S) <= S.par;
  Sound.win(); vibrate(20);
  for (let k = 0; k < S.jars.length; k++) if (S.jars[k].length) { burst(k); if (perfect) burst(k); }
  requestRender();
  // The daily challenge doesn't count towards the play limit.
  if (!S.daily) save.plays = (save.plays || []).map(x => (typeof x === 'number' ? { t: x, ms: 0 } : x))
    .filter(x => x.t > Date.now() - 2 * 86400000).concat({ t: Date.now(), ms: Math.round(S.elapsed) });
  if (sideRound()) {
    save.solved++;
    if (perfect) save.perfect = (save.perfect || 0) + 1;
  }
  if (S.daily) {
    // The daily challenge doesn't move the level or the difficulty rating.
    save.daily.streak = save.daily.done === dayShift(S.daily, -1) ? (save.daily.streak || 0) + 1 : 1;
    save.daily.done = S.daily; save.daily.round = null;
  } else if (S.friend) {
    save.friendRound = null;
  }
  persist();
  const result = resultProps(perfect);
  if (S.daily) track('Daily challenge complete', Object.assign({ streak: save.daily.streak }, result));
  else if (S.friend) track('Friend challenge complete', Object.assign({ result: !S.friend.m ? 'no score' : result.score < S.friend.m ? 'beat' : result.score === S.friend.m ? 'tied' : 'lost' }, result));
  if (!S.daily && limitReached()) track('Play limit reached', { kind: save.limit.kind, amount: save.limit.n, per: save.limit.per });
  lastWin = winSummary();
  settleLevel();
  renderWin();
  setTimeout(() => { document.getElementById('winOverlay').hidden = false; updateLock(); }, 700);
}
const winSummary = () => ({ level: S.level, daily: S.daily, friend: S.friend, seed: seedOf(S), collar: S.collar, layout: S.layout, big: S.big, streak: S.daily ? save.daily.streak : 0, moves: S.moves, pen: penaltyOf(S), score: S.moves + penaltyOf(S), hints: S.hints, undos: S.undos, extraUsed: S.extraUsed, d: S.d, time: S.elapsed, clean: !S.hints && !S.extraUsed && !S.undos,
  praise: PRAISE[Math.floor(Math.random() * PRAISE.length)] });
// The app was closed, or the level left, before par was known. onWin() has already run
// for this round, so only bring back its win screen, which settles once par arrives.
function reopenWin() {
  lastWin = winSummary();
  settleLevel();
  renderWin();
  $('winOverlay').hidden = false;
}
// Time is whole minutes to keep the values few.
const resultProps = perfect => ({ pours: S.moves, score: S.moves + penaltyOf(S), hints: S.hints, undos: S.undos, 'extra jar': S.extraUsed ? 'yes' : 'no',
  perfect: perfect ? 'yes' : 'no', time: `${Math.floor(S.elapsed / 60000)} min` });
// Decides once, as soon as par is known, whether the level just solved is passed:
// moves on to the next level, or stays on this one for another go.
function settleLevel() {
  if (sideRound() || lastWin.passed != null) return;
  if (S.par == null && !S.parUnknown) return; // still working out par
  // If par can't be worked out there is nothing to measure against, so let it pass.
  const over = S.par == null ? null : Math.max(0, lastWin.score - S.par);
  const perfect = over === 0;
  const props = Object.assign(over == null ? {} : { 'over par': over }, S.big ? { variant: 'big jar ' + S.big.setting } : S.collar ? { variant: 'collar' } : S.broken != null ? { variant: 'broken bottle' } : {}, resultProps(perfect));
  lastWin.passed = S.passed || over == null || over <= passMargin(S.par);
  if (perfect) save.perfect = (save.perfect || 0) + 1;
  if (S.passed) save.current = null; // a repeat: the level and rating have already moved on
  else if (lastWin.passed) {
    let delta = 1;
    if (!S.hints && !S.extraUsed && !S.undos) delta += 0.5;
    if (perfect) delta += 0.25;
    delta -= S.hints * 0.3 + (S.extraUsed ? 0.4 : 0) + Math.min(0.3, S.undos * 0.05);
    delta = Math.max(0.25, Math.min(1.75, delta));
    save.rating = Math.round((save.rating + delta) * 100) / 100;
    save.level = S.level + 1; save.attempt = 0;
    save.solved++;
    save.current = null;
    track('Level reached', Object.assign({ level: save.level, difficulty: Math.floor(save.rating) }, props));
  } else {
    save.attempt = (save.attempt || 0) + 1; // same level, new puzzle, however the win screen is left
    save.current = null;
    track('Level not passed', Object.assign({ level: S.level, difficulty: S.d }, props));
  }
  persist();
}
function renderWin() {
  if (!lastWin) return;
  const pr = parResult();
  document.getElementById('winText').textContent = `${roundName(lastWin)} · ${scoreText(lastWin)} · ${fmtTime(lastWin.time)}`;
  let sub;
  if (!pr.par) sub = S && S.parUnknown ? 'Par could not be worked out for this one.' : 'Working out par…';
  else if (lastWin.passed === false) sub = `+${pr.over} over par (par ${pr.par}). Get within ${passMargin(pr.par)} of par to move on.`;
  else if (pr.perfect) sub = `✨ ${lastWin.praise} Minimum pours — par ${pr.par}.`;
  else sub = `+${pr.over} over par (par ${pr.par})`;
  if (pr.par && !pr.perfect && lastWin.clean && lastWin.passed !== false) sub += ' · no hints or undos!';
  const f = lastWin.friend;
  if (f && f.m) {
    const vs = lastWin.score < f.m ? `You beat your friend: ${lastWin.score} vs their ${f.m}!`
      : lastWin.score > f.m ? `Your friend scored ${f.m} — so close.`
      : lastWin.time < f.t * 1000 ? `Same score as your friend (${f.m}), and faster!` : `Tied with your friend on ${f.m}.`;
    sub = vs + ' ' + sub;
  }
  if (lastWin.daily && lastWin.streak > 1) sub += ` · 🔥 ${lastWin.streak}-day streak`;
  document.getElementById('winSub').textContent = sub;
  document.querySelector('#winOverlay h2').textContent = pr.par && pr.perfect ? 'Perfect!' : lastWin.passed === false ? 'Not quite!' : 'Sorted!';
  document.getElementById('parBtn').hidden = !(pr.par && !pr.perfect && S && S.level === lastWin.level);
}
$('nextBtn').onclick = () => {
  if (sideRound()) { Sound.init(); $('winOverlay').hidden = true; backToLevels(); return; }
  if (limitReached()) { updateLock(); return; }
  if (!lastWin || lastWin.passed == null) return; // par still being worked out
  Sound.init();
  $('winOverlay').hidden = true;
  startRound();
};
function retryPuzzle() {
  if (!S.won || sideRound() || !lastWin || lastWin.passed == null) return;
  if (limitReached()) { updateLock(); return; }
  if (!lastWin.passed) save.attempt--; // back to this puzzle: the new one still comes after it
  $('winOverlay').hidden = true;
  S = freshCopy(S, lastWin.passed);
  tStart = performance.now(); saveCurrent();
  resetView(); layout(); updateHud(); requestRender(); updateLock();
}
$('retryBtn').onclick = () => { Sound.init(); retryPuzzle(); };
