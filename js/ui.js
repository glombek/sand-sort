/* Heads-up display, toast messages and the confirm dialog. */
'use strict';

const $ = id => document.getElementById(id);
function updateHud() {
  $('levelLbl').textContent = S.friend ? `Friend · Lv ${S.level}` : S.daily ? 'Daily · ' + keyDate(S.daily).toLocaleDateString([], { day: 'numeric', month: 'short' }) : `Level ${S.level}`;
  $('diffLbl').textContent = `${diffName(S.d)} · difficulty ${S.d}`;
  $('movesLbl').textContent = S.moves;
  const pen = penaltyOf(S);
  $('parLbl').textContent = 'pours' + (pen ? ` +${pen}` : '') + (S.par != null ? ` · par ${S.par}` : '');
  $('timeLbl').textContent = fmtTime(playTime());
  $('undoBtn').disabled = !S.history.length;
  $('jarBtn').disabled = S.extraUsed;
}
let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// The rule card, shown once: the first time a round with a collar is on screen with nothing
// else open. updateLock() runs whenever that can change. The clock stops while it is open.
const ruleOpen = () => !$('ruleOverlay').hidden;
function updateRule() {
  const others = [...document.querySelectorAll('.overlay')].some(o => o.id !== 'ruleOverlay' && !o.hidden);
  if (!S || !S.collar || S.won || save.collarSeen || others || replay) { hideRule(); return; }
  if (ruleOpen()) return;
  const name = COLOUR_NAMES[S.collar.c];
  $('ruleText').textContent = `Only ${name} goes in the ${name}-collared jar.`;
  $('ruleSub').textContent = `${name[0].toUpperCase() + name.slice(1)} has to finish there. You can pour any colour out.`;
  drawRuleArt();
  S.elapsed = playTime();
  $('ruleOverlay').hidden = false;
}
function hideRule() {
  if (!ruleOpen()) return;
  $('ruleOverlay').hidden = true;
  tStart = performance.now();
}
$('ruleBtn').onclick = () => { Sound.init(); save.collarSeen = true; persist(); hideRule(); };

// One reusable "are you sure?" dialog: runs onYes only if the player confirms.
// As with the menu, the play timer keeps running while it is open.
let confirmAction = null, confirmFrom = null;
function askConfirm(title, text, yes, onYes) {
  confirmAction = onYes; confirmFrom = document.activeElement;
  $('confirmTitle').textContent = title; $('confirmText').textContent = text; $('confirmYes').textContent = yes;
  $('confirmOverlay').hidden = false;
  $('app').inert = true; // keeps keyboard and screen reader inside the dialog
  $('confirmNo').focus();
}
function closeConfirm(ok) {
  if ($('confirmOverlay').hidden) return;
  const action = confirmAction;
  $('confirmOverlay').hidden = true; $('app').inert = false; confirmAction = null;
  if (confirmFrom) confirmFrom.focus();
  if (ok) action();
}
$('confirmYes').onclick = () => { Sound.init(); closeConfirm(true); };
$('confirmNo').onclick = () => { Sound.init(); closeConfirm(false); };
