/* Sharing a result: the picture, the message and the link. */
'use strict';

function shareCard() {
  return new Promise(resolve => {
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    const cover = Math.max(c.width / bg.width, c.height / bg.height);
    g.drawImage(bg, (c.width - bg.width * cover) / 2, (c.height - bg.height * cover) / 2, bg.width * cover, bg.height * cover);
    const fit = Math.min(1000 / board.width, 930 / board.height);
    if (lastWin.daily) { dailyCardStats(g); c.toBlob(b => resolve(b), 'image/png'); return; }
    g.drawImage(board, (c.width - board.width * fit) / 2, 290 + (930 - board.height * fit) / 2, board.width * fit, board.height * fit);
    g.textAlign = 'center'; g.fillStyle = '#fffaf0';
    g.shadowColor = 'rgba(90,40,10,0.4)'; g.shadowBlur = 16;
    g.font = '800 92px system-ui, sans-serif'; g.fillText('Sand Sort', 540, 130);
    g.font = '700 48px system-ui, sans-serif';
    const pr = parResult();
    g.fillText(`${roundName(lastWin)} · ${lastWin.pen ? 'score ' + lastWin.score : lastWin.moves + ' pours'} · ${fmtTime(lastWin.time)}`, 540, 205);
    g.font = '700 42px system-ui, sans-serif';
    g.fillText(!pr.par ? '' : pr.perfect ? `✨ Perfect — par ${pr.par}` : `+${pr.over} over par (par ${pr.par})`, 540, 265);
    g.font = '600 38px system-ui, sans-serif'; g.fillText(shareUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), 540, 1300);
    c.toBlob(b => resolve(b), 'image/png');
  });
}
// The daily card shows only the stats: no board, colours or bottle shape that could give
// away today's puzzle or its solution.
function dailyCardStats(g) {
  const pr = parResult();
  g.textAlign = 'center'; g.fillStyle = '#fffaf0';
  g.shadowColor = 'rgba(90,40,10,0.4)'; g.shadowBlur = 16;
  g.font = '800 92px system-ui, sans-serif'; g.fillText('Sand Sort', 540, 170);
  g.font = '700 52px system-ui, sans-serif'; g.fillText('Daily challenge · ' + dayLabel(lastWin.daily), 540, 250);
  g.shadowBlur = 0; g.fillStyle = 'rgba(255,250,240,0.10)';
  g.beginPath(); g.roundRect(110, 340, 860, 720, 48); g.fill();
  g.fillStyle = '#fffaf0';
  const rows = [lastWin.pen ? [String(lastWin.score), `score · ${lastWin.moves} pours +${lastWin.pen} for ${aidsText(lastWin)}`] : [String(lastWin.moves), 'pours'], [fmtTime(lastWin.time), 'time'],
    [!pr.par ? '–' : pr.perfect ? '✨ Par' : `+${pr.over}`, !pr.par ? 'par' : pr.perfect ? `perfect · par ${pr.par}` : `over par (par ${pr.par})`]];
  if (lastWin.streak > 1) rows.push([`🔥 ${lastWin.streak}`, 'day streak']);
  const step = 680 / rows.length;
  rows.forEach(([big, small], i) => {
    const y = 340 + step * i + step / 2;
    g.font = '800 104px system-ui, sans-serif'; g.fillText(big, 540, y + 18);
    g.font = '600 40px system-ui, sans-serif'; g.fillStyle = 'rgba(255,250,240,0.75)'; g.fillText(small, 540, y + 70); g.fillStyle = '#fffaf0';
  });
  g.font = '600 38px system-ui, sans-serif'; g.fillText(shareUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), 540, 1300);
}
const shareUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
// A shared level carries its puzzle in the link (level, difficulty, seed and any special
// jars) plus the sharer's pours and time, so friends get the identical puzzle and a
// score to beat.
// The daily challenge link carries nothing: everyone already has today's puzzle.
function challengeUrl(w) {
  if (w.daily) return shareUrl();
  return `${shareUrl()}?p=${w.level}-${w.d}-${w.seed}${w.big ? `&j=${w.big.setting}-${w.big.layout}` : w.collar ? `&c=${w.collar.k}-${w.collar.c}` : ''}${w.layout ? `&b=${w.layout}` : ''}&m=${w.score}${w.pen ? '&x=' + w.pen : ''}&t=${Math.round(w.time / 1000)}`;
}
// Spoken-style duration ("3m 36s") so Messages doesn't underline it as a clock time.
function fmtDur(ms) {
  const t = Math.round(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
}
// The link sits mid-sentence: iOS Messages only splits a link into its own preview
// bubble when it starts or ends the message, so this stays one text bubble (+ the card).
function shareText(w, url) {
  const pr = parResult();
  const par = !pr.par ? '' : pr.perfect ? ' ✨ Perfect, on par!' : ` (+${pr.over} over par ${pr.par})`;
  const name = w.daily ? `Daily challenge ${dayLabel(w.daily)}` : `Level ${w.level}`;
  const score = w.pen ? `score ${w.score}, ${w.moves} pours +${w.pen} for ${aidsText(w)}` : `${w.moves} pours`;
  return `🏜️ Sand Sort, ${name} — ${score} in ${fmtDur(w.time)}${par}\n` +
    (w.daily ? `Today's puzzle is at ${url} for everyone. Your turn!` : `Play the same puzzle at ${url} and see if you can beat me!`);
}
async function shareResult() {
  if (!lastWin) return;
  const text = shareText(lastWin, challengeUrl(lastWin));
  const kind = lastWin.daily ? 'daily' : lastWin.friend ? 'friend' : 'level';
  const shared = method => track('Share', { kind, method });
  try {
    const blob = await shareCard();
    const file = blob && new File([blob], `sand-sort-${lastWin.daily ? 'daily-' + lastWin.daily : 'level-' + lastWin.level}.png`, { type: 'image/png' });
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text });
      shared('image');
      return;
    }
    if (navigator.share) { await navigator.share({ text }); shared('text'); return; }
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard'); shared('clipboard');
  } catch (e) {
    if (e && e.name === 'AbortError') { shared('cancelled'); return; }
    try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); shared('clipboard'); }
    catch (e2) { toast('Sharing not available'); shared('unavailable'); }
  }
}
$('shareBtn').onclick = () => { Sound.init(); Sound.tap(0.2, 0.7); shareResult(); };
