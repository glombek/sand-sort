/* Daily challenge. */
'use strict';

// One puzzle per calendar day, the same for everyone: the date seeds the generator.
// Difficulty follows the weekday (gentle Monday, toughest Sunday). It is offered when
// the game loads and today's isn't done; it can be skipped and played later from the menu.
const DAILY_D = [32, 8, 11, 14, 18, 22, 26]; // Sun..Sat
const pad2 = n => String(n).padStart(2, '0');
const dayKey = (t = new Date()) => `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
const keyDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const dayShift = (key, n) => { const t = keyDate(key); t.setDate(t.getDate() + n); return dayKey(t); };
const dayLabel = key => keyDate(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
function daySeed(key) { let h = 2166136261; for (const ch of 'sandsort:' + key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function roundName(r) { return r.daily ? `Daily · ${dayLabel(r.daily)}` : r.friend ? `Challenge · Level ${r.level}` : `Level ${r.level}`; }
function dailyInProgress(key = dayKey()) { const r = save.daily.round; return r && r.daily === key && !r.won ? r : null; }
function startDaily() {
  const key = dayKey();
  const resume = dailyInProgress(key);
  if (S && !S.won && !S.daily) saveCurrent();
  save.active = 'daily';
  if (resume) { S = resume; tStart = performance.now(); requestPar(); }
  else {
    const seed = daySeed(key);
    const g = generate(0, DAILY_D[keyDate(key).getDay()], seed);
    S = { daily: key, level: 'daily-' + key, seed: g.seed, d: g.d, cap: g.cap, shape: SHAPE_NAMES[seed % SHAPE_NAMES.length], jars: g.jars,
          initial: JSON.stringify(g.jars), collar: pickCollar(g), history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: null, parExact: false, elapsed: 0 };
    tStart = performance.now(); saveCurrent(); requestPar();
  }
  for (const id of ['dailyOverlay', 'winOverlay', 'menuOverlay']) $(id).hidden = true;
  resetView(); layout(); updateHud(); requestRender(); updateLock();
}
function backToLevels() {
  if (sideRound() && !S.won) saveCurrent();
  save.active = 'levels'; persist();
  loadLevelRound(); layout(); updateHud(); requestRender(); updateLock();
}
let offeredDay = '';
function offerDaily() {
  const key = dayKey(), dl = save.daily;
  offeredDay = key;
  if (dl.done === key || dl.skipped === key || sideRound()) return;
  if (!$('winOverlay').hidden || !$('menuOverlay').hidden || !$('friendOverlay').hidden || replay) return;
  $('dailyText').textContent = `${dayLabel(key)} · ${diffName(DAILY_D[keyDate(key).getDay()])}. The same puzzle for everyone today.`;
  const streak = dl.done === dayShift(key, -1) && dl.streak ? dl.streak : 0;
  $('dailySub').textContent = streak ? `🔥 ${streak}-day streak — keep it going` : 'Solve it to start a streak.';
  $('dailyPlay').textContent = dailyInProgress(key) ? 'Continue daily challenge' : 'Play daily challenge';
  $('lockOverlay').hidden = true; hideRule(); // these come back if the daily is skipped
  $('dailyOverlay').hidden = false;
}
function refreshDailyBtn() {
  const b = $('dailyMenuBtn'), key = dayKey();
  if (sideRound() && !S.won) { b.textContent = 'Back to levels'; b.disabled = false; return; }
  const done = save.daily.done === key;
  b.textContent = done ? 'Daily challenge done ✓' : dailyInProgress(key) ? 'Continue daily challenge' : 'Play daily challenge';
  // A level just won must be settled (par known) before leaving it, or the win is lost.
  b.disabled = done || !!(S.won && !sideRound() && lastWin && lastWin.passed == null);
}
$('dailyPlay').onclick = () => { Sound.init(); track('Daily challenge', { action: 'played', from: 'prompt' }); startDaily(); };
$('dailySkip').onclick = () => {
  track('Daily challenge', { action: 'skipped', from: 'prompt' });
  save.daily.skipped = dayKey(); persist();
  $('dailyOverlay').hidden = true;
  tStart = performance.now(); // the prompt's time doesn't count
  updateLock();
};
$('lockDailyBtn').onclick = () => { Sound.init(); track('Daily challenge', { action: 'played', from: 'lock' }); startDaily(); };
$('dailyMenuBtn').onclick = () => {
  Sound.init();
  if (sideRound() && !S.won) { $('menuOverlay').hidden = true; backToLevels(); }
  else { track('Daily challenge', { action: 'played', from: 'menu' }); startDaily(); }
};
