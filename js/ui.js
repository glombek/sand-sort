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
