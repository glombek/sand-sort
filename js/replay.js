/* Compare with par. */
'use strict';

// Replays the par solution closest to the player's pours: the player's matching
// pours first (fast, teal), a pause where par goes a different way, then par's finish.
let replay = null; // { moves, idx, k, deviation, shownDev }
let marks = [];    // labels drawn above bottles: { k, text, color, row }
const YOU = '#d96a5b', PAR = '#d98a2b';
function setBar(text, matched) {
  const bar = document.getElementById('replayBar');
  document.getElementById('replayText').textContent = text;
  bar.classList.toggle('matched', !!matched);
}
function updateReplayBar() {
  if (!replay) return;
  const n = replay.moves.length;
  if (replay.idx < replay.k) setBar(`✓ Your pours match par · ${replay.idx}/${n}`, true);
  else setBar(`Par route · ${replay.idx}/${n}`, false);
}
function startReplay() {
  if (!lastWin || !S || S.level !== lastWin.level || busy || replay) return;
  document.getElementById('winOverlay').hidden = true;
  document.getElementById('replayBar').hidden = false;
  document.body.classList.add('replaying');
  setBar('Finding the closest par route…', false);
  replay = { pending: true };
  const msg = { id: roundId(), type: 'closest', jars: JSON.parse(S.initial), cap: S.cap, log: S.log || [], collar: S.collar };
  if (parWorker) parWorker.postMessage(msg);
  else setTimeout(() => onClosest({ id: msg.id, result: closestPar(msg.jars, msg.cap, msg.log, msg.collar) }), 30);
}
function onClosest(d) {
  if (!replay || !replay.pending || !S || d.id !== roundId()) return;
  let r = d.result;
  if (!r && S.parMoves) r = { k: 0, moves: S.parMoves, deviation: (S.log || [])[0] || null };
  if (!r) { endReplay(); toast('Par solution not available'); return; }
  S.jars = JSON.parse(S.initial);
  replay = { moves: r.moves, idx: 0, k: r.k, deviation: r.deviation, shownDev: false };
  resetView(); layout(); requestRender();
  updateReplayBar();
  setTimeout(replayStep, 700);
}
function replayStep() {
  if (!replay || replay.pending) return;
  const rp = replay;
  if (rp.idx >= rp.moves.length) { marks = []; setTimeout(endReplay, 1400); return; }
  const [i, j] = rp.moves[rp.idx];
  const live = () => replay === rp;
  // Where the player left par: show their pour, then par's.
  if (rp.idx === rp.k && !rp.shownDev) {
    rp.shownDev = true;
    // let the previous bottle settle before labelling
    if (rp.k && !rp.settled) { rp.settled = true; setTimeout(() => { if (live()) { rp.shownDev = false; replayStep(); } }, 700); return; }
    const dv = rp.deviation, n = S.jars.length;
    marks = [];
    if (dv && dv[0] < n && dv[1] < n) {
      marks.push({ k: dv[0], text: 'You: from', color: YOU }, { k: dv[1], text: 'You: to', color: YOU, row: dv[1] === dv[0] ? 1 : 0 });
      setBar(`Par differs at pour ${rp.k + 1}`, false);
    } else setBar(`Par differs at pour ${rp.k + 1}`, false);
    requestRender();
    setTimeout(() => {
      if (!live()) return;
      marks = [{ k: i, text: 'Par: from', color: PAR }, { k: j, text: 'Par: to', color: PAR }];
      requestRender();
      setTimeout(() => { if (live()) { marks = []; updateReplayBar(); replayStep(); } }, 1600);
    }, 2200);
    return;
  }
  const fast = rp.idx < rp.k;
  setTimeout(() => {
    if (!live()) return;
    selected = i; Sound.tap(S.jars[i].length / S.cap, 0.6); requestRender();
    setTimeout(() => { if (live()) startPour(i, j, fast ? 0.5 : 1); }, fast ? 300 : 650);
  }, fast ? 150 : 450);
}
function endReplay() {
  if (!replay) return;
  replay = null; marks = [];
  selected = -1;
  document.getElementById('replayBar').hidden = true;
  document.body.classList.remove('replaying');
  requestRender();
  document.getElementById('winOverlay').hidden = false;
}
$('parBtn').onclick = () => { Sound.init(); track('Par replay'); startReplay(); };
$('replayDone').onclick = () => { Sound.init(); endReplay(); };
