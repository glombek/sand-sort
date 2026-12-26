/* Starts the game. Loaded last. */
'use strict';

function boot() {
  buildPatterns();
  const fr = save.friendRound;
  if (save.active === 'friend' && fr && !fr.won && Array.isArray(fr.jars)) { S = fr; tStart = performance.now(); requestPar(); resetView(); }
  else loadLevelRound();
  resize(); updateHud(); updateLock();
  if (!offerFriend()) offerDaily();
}

// ---------------------------------------------------------------- page events and timers
// These can fire between two scripts while the page loads, so they are all set up here,
// once everything they use exists. Handlers for the same event run in this order.
setInterval(() => { if (S && !S.won) $('timeLbl').textContent = fmtTime(playTime()); }, 500);
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeConfirm(false); });
// Leaving the app or opening a friend link cancels, so the daily, lock and friend overlays never stack on it.
document.addEventListener('visibilitychange', () => { if (document.hidden) closeConfirm(false); });
window.addEventListener('popstate', () => closeConfirm(false));
setInterval(updateLock, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateLock(); });
window.addEventListener('popstate', () => offerFriend());
document.addEventListener('visibilitychange', () => { if (!document.hidden && offeredDay !== dayKey()) offerDaily(); });
['touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => Sound.init(), { passive: true }));
window.addEventListener('pageshow', e => { if (e.persisted) Sound.reset(); });
window.addEventListener('resize', resize);
// The board can also change size without a window resize (e.g. iOS safe-area changes).
if (window.ResizeObserver) new ResizeObserver(() => {
  const r = board.getBoundingClientRect();
  if (r.width !== W || r.height !== H) resize();
}).observe(board);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Sound.reset();
  if (!S || S.won) return;
  if (document.hidden) { if (!ruleOpen()) S.elapsed = (S.elapsed || 0) + (performance.now() - tStart); stash(); }
  else tStart = performance.now();
});
boot();
