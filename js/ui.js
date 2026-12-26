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
function toast(msg, ms = 2200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// The rule card, shown once for each kind of special jar: the first time a round with one is
// on screen with nothing else open. updateLock() runs whenever that can change. The clock stops while it is open.
const RULES = [
  { seen: 'bigSeen', on: () => S.big && S.collar, title: 'Big jar', art: drawBigArt, text: () => [`Only ${COLOUR_NAMES[S.collar.c]} goes in the big jar. Fill it to finish.`, 'You can pour any colour out.'] },
  { seen: 'bigOpenSeen', on: () => S.big && S.goal, title: 'Big jar', art: drawBigArt, text: () => ['Fill the big jar with one colour.', "One colour has twice as much sand as the others. It's up to you to spot which."] },
  { seen: 'collarSeen', on: () => S.collar && !S.big, title: 'Coloured collar', art: drawCollarArt, text() {
    const name = COLOUR_NAMES[S.collar.c];
    return [`Only ${name} goes in the ${name}-collared jar.`, `${name[0].toUpperCase() + name.slice(1)} has to finish there. You can pour any colour out.`];
  } },
  { seen: 'bottleSeen', on: () => S.broken != null, title: 'Broken bottle', art: drawBottleArt, text: () => [`This bottle is broken: it holds ${capOf(S.broken)} and can't be corked.`, 'Empty it to finish.'] },
];
let rule = null; // the one on the card
const ruleOpen = () => !$('ruleOverlay').hidden;
function updateRule() {
  const others = [...document.querySelectorAll('.overlay')].some(o => o.id !== 'ruleOverlay' && !o.hidden);
  const due = S && !S.won && !others && !replay && RULES.find(r => r.on() && !save[r.seen]);
  if (!due) { hideRule(); return; }
  if (ruleOpen()) return;
  rule = due;
  const [text, sub] = rule.text();
  $('ruleTitle').textContent = rule.title;
  $('ruleText').textContent = text; $('ruleSub').textContent = sub;
  drawRuleArt(rule.art);
  S.elapsed = playTime();
  $('ruleOverlay').hidden = false;
}
function hideRule() {
  if (!ruleOpen()) return;
  $('ruleOverlay').hidden = true;
  tStart = performance.now();
}
$('ruleBtn').onclick = () => { Sound.init(); save[rule.seen] = true; persist(); hideRule(); updateRule(); }; // a round can have two cards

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
