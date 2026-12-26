/* Play limit. */
'use strict';

// Optional limit per clock hour or per day, either a number of solved rounds or
// minutes of play. A round in progress always plays to the end; once a solved round
// reaches the limit, no new round can start until the period resets. The setting can
// be changed freely until the limit is reached, then it is locked until the reset.
// The daily challenge is exempt: it can always be played and is never counted.
const LIMIT_AMOUNTS = { rounds: [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30], minutes: [5, 10, 15, 20, 30, 45, 60, 90, 120] };
function periodStart(per, t = Date.now()) {
  const d = new Date(t);
  if (per === 'hour') d.setMinutes(0, 0, 0); else d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function periodEnd(per) {
  const d = new Date(periodStart(per));
  if (per === 'hour') d.setHours(d.getHours() + 1); else d.setDate(d.getDate() + 1);
  return d.getTime();
}
const limitOn = () => !!(save.limit && save.limit.n > 0 && LIMIT_AMOUNTS[save.limit.kind]);
// Solved rounds (except the daily challenge) are logged as { t: when solved, ms: play time }.
function usedThisPeriod() {
  if (!limitOn()) return 0;
  const from = periodStart(save.limit.per);
  const rows = (save.plays || []).map(x => (typeof x === 'number' ? { t: x, ms: 0 } : x)).filter(x => x.t >= from);
  return save.limit.kind === 'minutes' ? rows.reduce((sum, x) => sum + x.ms, 0) / 60000 : rows.length;
}
const limitReached = () => limitOn() && usedThisPeriod() >= save.limit.n;
const fmtClock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function fmtWait(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function amountText(n) {
  return save.limit.kind === 'minutes' ? `${n} minute${n === 1 ? '' : 's'}` : `${n} round${n === 1 ? '' : 's'}`;
}
function updateLock() {
  const locked = limitReached();
  const fresh = S && !S.daily && !S.won && S.moves === 0 && !(S.history && S.history.length);
  const show = locked && fresh && $('winOverlay').hidden && $('friendOverlay').hidden && $('dailyOverlay').hidden && !replay;
  $('lockOverlay').hidden = !show;
  if (show) { tStart = performance.now(); S.elapsed = 0; } // the clock doesn't run while resting
  if (locked) {
    const end = periodEnd(save.limit.per);
    $('lockText').textContent = `You've played your ${amountText(save.limit.n)} ${save.limit.per === 'hour' ? 'for this hour' : 'for today'}.`;
    $('lockSub').textContent = `Next round at ${fmtClock(end)} (in ${fmtWait(end - Date.now())})`;
    $('lockDailyBtn').hidden = save.daily.done === dayKey();
    $('lockDailyBtn').textContent = dailyInProgress() ? 'Continue daily challenge' : 'Play daily challenge';
  }
  updateRule();
  const nb = $('nextBtn');
  const daily = sideRound();
  const passed = lastWin ? lastWin.passed : true, pr = parResult();
  nb.disabled = !daily && (locked || passed == null);
  nb.textContent = daily ? 'Back to levels' : locked ? `Next round at ${fmtClock(periodEnd(save.limit.per))}` : passed == null ? 'Working out par…' : passed ? 'Level up!' : 'New puzzle';
  // Anything short of perfect can be retried on the same puzzle.
  $('retryBtn').hidden = daily || locked || passed == null || !pr || !pr.par || pr.perfect;
  $('winMenuBtn').hidden = !locked;
  if (!$('menuOverlay').hidden) { refreshLimitUi(); refreshDailyBtn(); }
}
function fillAmounts(kind, value) {
  const sel = $('limitN');
  sel.innerHTML = (LIMIT_AMOUNTS[kind] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const list = LIMIT_AMOUNTS[kind] || [];
  sel.value = String(list.includes(value) ? value : list[Math.min(2, list.length - 1)] || '');
}
function refreshLimitUi() {
  const L = save.limit || { kind: 'off', n: 0, per: 'day' };
  const on = limitOn(), locked = limitReached();
  $('limitKind').value = on ? L.kind : 'off';
  fillAmounts(on ? L.kind : 'rounds', L.n);
  $('limitPer').value = L.per || 'day';
  $('limitN').hidden = $('limitPer').hidden = !on;
  $('limitKind').disabled = $('limitN').disabled = $('limitPer').disabled = locked;
  let msg = 'Play as much as you like.';
  if (locked) msg = `Limit reached. You can change this after ${fmtClock(periodEnd(L.per))}.`;
  else if (on) {
    const used = usedThisPeriod();
    const usedTxt = L.kind === 'minutes' ? `${Math.floor(used)} of ${L.n} min` : `${used} of ${L.n} rounds`;
    msg = `${usedTxt} played ${L.per === 'hour' ? 'this hour' : 'today'} · resets at ${fmtClock(periodEnd(L.per))}. ` +
      (L.kind === 'minutes' ? 'The round you are on always finishes. ' : '') + 'Locks once reached.';
  }
  $('limitStatus').textContent = msg;
}
function onLimitChange(e) {
  if (limitReached()) { refreshLimitUi(); return; }
  const kind = $('limitKind').value;
  if (kind === 'off') save.limit = { kind: 'off', n: 0, per: $('limitPer').value || 'day' };
  else {
    if (e && e.target.id === 'limitKind') fillAmounts(kind, -1);
    save.limit = { kind, n: +$('limitN').value, per: $('limitPer').value || 'day' };
  }
  persist(); refreshLimitUi(); updateLock();
  track('Play limit set', save.limit.kind === 'off' ? { kind: 'off' } : { kind: save.limit.kind, amount: save.limit.n, per: save.limit.per });
}
['limitKind', 'limitN', 'limitPer'].forEach(id => { $(id).onchange = onLimitChange; });
$('lockMenuBtn').onclick = () => $('menuBtn').onclick();
$('winMenuBtn').onclick = () => $('menuBtn').onclick();
