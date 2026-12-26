/* Menu: stats, settings, problem reports and reset. */
'use strict';

$('menuBtn').onclick = () => {
  Sound.init();
  $('issueLink').href = issueLink(); refreshDailyBtn(); refreshLimitUi(); $('volRange').value = save.volume ?? 80; $('sfxChk').checked = save.sfx; $('celebChk').checked = save.celebrate; $('symChk').checked = save.symbols; $('vibeChk').checked = save.vibe;
  $('stats').innerHTML = `<div><b>${save.solved}</b>solved</div><div><b>${save.perfect || 0}</b>perfect</div><div><b>${save.level}</b>level</div><div><b>${Math.floor(save.rating)}</b>difficulty</div>`;
  $('menuOverlay').hidden = false;
};
// "Report a problem" opens a new GitHub issue with the current game's seed filled in,
// so the exact puzzle can be regenerated.
const ISSUE_URL = 'https://github.com/glombek/sand-sort/issues/new';
function issueLink() {
  const seed = seedOf(S);
  const game = S.daily ? `Daily challenge ${S.daily}` : S.friend ? `Friend challenge, level ${S.level}` : `Level ${S.level}`;
  const body = [
    '**What happened?**', '', '', '**What did you expect?**', '', '',
    '---', '**Game details**',
    `- Game: ${game}`,
    `- Seed: \`${seed}\``,
    `- Difficulty: ${S.d} (rating ${save.rating}), ${S.jars.length} jars of ${S.cap}${S.extraUsed ? ', extra jar used' : ''}`,
    ...(S.collar ? [`- Collar: jar ${S.collar.k + 1}, ${COLOUR_NAMES[S.collar.c]} (\`${S.collar.k}-${S.collar.c}\`)`] : []),
    ...(S.big ? [`- Big jar: setting ${S.big.setting}, jar ${S.big.k + 1} holds ${capOf(S.big.k)}, layout from difficulty ${S.big.layout}`] : []),
    ...(S.broken != null ? [`- Broken bottle: jar ${S.broken + 1} holds ${capOf(S.broken)}${S.layout ? `, layout from difficulty ${S.layout}` : ''}`] : []),
    `- Pours so far: ${S.moves}${S.won ? ' (solved)' : ''}`,
    `- Starting layout: \`${S.initial}\``,
    `- Device: ${navigator.userAgent}`,
  ].join('\n');
  return `${ISSUE_URL}?title=${encodeURIComponent(game + ': ')}&body=${encodeURIComponent(body)}`;
}
$('closeMenuBtn').onclick = () => { $('menuOverlay').hidden = true; updateLock(); };
$('sfxChk').onchange = e => { save.sfx = e.target.checked; persist(); };
$('volRange').oninput = e => { save.volume = +e.target.value; Sound.setVolume(); };
$('volRange').onchange = e => { save.volume = +e.target.value; persist(); Sound.init(); Sound.setVolume(); Sound.tap(0.5); };
$('celebChk').onchange = e => { save.celebrate = e.target.checked; persist(); };
$('symChk').onchange = e => { save.symbols = e.target.checked; persist(); requestRender(); };
$('vibeChk').onchange = e => { save.vibe = e.target.checked; persist(); };
$('resetBtn').onclick = () => {
  if (!confirm('Reset all progress? This cannot be undone.')) return;
  const { sfx, celebrate, volume, vibe, symbols, limit, plays } = save;
  save = Object.assign({}, defaults, { sfx, celebrate, volume, vibe, symbols, limit, plays });
  save.daily = { done: '', skipped: '', streak: 0, round: null };
  persist(); track('Progress reset');
  $('menuOverlay').hidden = $('winOverlay').hidden = true;
  startRound();
};
