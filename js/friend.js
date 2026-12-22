/* Friend challenges. */
'use strict';

// Opening a shared link (?p=level-difficulty-seed&m=pours&t=seconds) offers that exact
// puzzle; the player can accept it or carry on with their own levels.
let friendOffer = null;
function parseFriend() {
  const q = new URLSearchParams(location.search), m = /^(\d{1,6})-(\d{1,4})-(\d{1,10})$/.exec(q.get('p') || '');
  if (!m) return null;
  const level = +m[1], d = +m[2], seed = +m[3];
  if (!level || !d || seed > 4294967295) return null;
  const mm = Math.max(0, +q.get('m') || 0);
  return { level, d, seed, m: mm, x: Math.min(mm, Math.max(0, +q.get('x') || 0)), t: Math.max(0, +q.get('t') || 0) };
}
function offerFriend() {
  const f = parseFriend();
  if (!f) return false;
  history.replaceState(null, '', location.pathname); // don't re-offer on reload
  friendOffer = f;
  $('friendText').textContent = `Level ${f.level} · ${diffName(f.d)}.` + (!f.m ? ' Can you sort it?' : f.x ? ` Your friend scored ${f.m} (${f.m - f.x} pours +${f.x} for help) in ${fmtTime(f.t * 1000)}. Can you beat that?` : ` Your friend sorted it in ${f.m} pours (${fmtTime(f.t * 1000)}). Can you beat that?`);
  const locked = limitReached();
  $('friendSub').textContent = locked ? `Play limit reached — challenges open again at ${fmtClock(periodEnd(save.limit.per))}.` : 'Undo +1, hint +3, extra jar +5 count against your score. It won\'t change your own level.';
  $('friendPlay').disabled = locked;
  const mine = save.current && save.current.moves > 0;
  $('friendSkip').textContent = save.solved || mine ? 'Continue my levels' : 'Start my own levels';
  $('dailyOverlay').hidden = true; $('lockOverlay').hidden = true;
  $('friendOverlay').hidden = false;
  return true;
}
function startFriend(f) {
  if (limitReached()) { updateLock(); return; }
  if (S && !S.won) saveCurrent();
  const g = generate(f.level, f.d, f.seed);
  S = { friend: { m: f.m, t: f.t }, level: f.level, seed: g.seed, d: g.d, cap: g.cap, shape: shapeFor(f.level), jars: g.jars,
        initial: JSON.stringify(g.jars), history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: null, parExact: false, elapsed: 0 };
  save.active = 'friend';
  tStart = performance.now(); saveCurrent(); requestPar();
  for (const id of ['friendOverlay', 'dailyOverlay', 'winOverlay', 'menuOverlay']) $(id).hidden = true;
  resetView(); layout(); updateHud(); requestRender(); updateLock();
}
$('friendPlay').onclick = () => { Sound.init(); track('Friend challenge', { action: 'accepted' }); startFriend(friendOffer); };
$('friendSkip').onclick = () => {
  Sound.init(); track('Friend challenge', { action: 'declined' });
  $('friendOverlay').hidden = true;
  if (sideRound()) backToLevels(); else { tStart = performance.now(); updateLock(); }
  offerDaily();
};
