/* Touch input: taps on jars, and buttons that don't drop taps. */
'use strict';

// ---------------------------------------------------------------- jars
function hitJar(px, py) {
  for (let k = 0; k < L.length; k++) {
    const r = L[k];
    const lift = lifts[k] * r.w * 0.55;
    const top = Math.min(r.y, r.y + r.h - JH); // a short jar can be tapped as high up as the others
    const padX = Math.max(8, (r.w * 0.5));
    if (px >= r.x - padX / 2 && px <= r.x + r.w + padX / 2 && py >= top - lift - 30 && py <= r.y + r.h + 16) return k;
  }
  return -1;
}
const fillOf = k => S.jars[k].length / capOf(k);
const hapticPad = document.getElementById('hapticPad');
function placePad() {
  const r = board.getBoundingClientRect();
  Object.assign(hapticPad.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
}
// Only let the switch flip (and so buzz on iOS) when this tap asked for a haptic.
hapticPad.addEventListener('click', e => {
  if (e.target !== hapticPad) return;
  if (!tickPending) e.preventDefault();
  tickPending = false;
});
hapticPad.addEventListener('pointerdown', e => {
  tickPending = false;
  Sound.init();
  if (busy || !S || replay) return;
  const rect = board.getBoundingClientRect();
  const k = hitJar(e.clientX - rect.left, e.clientY - rect.top);
  if (k < 0) { if (selected >= 0) Sound.tap(fillOf(selected), 0.5); selected = -1; requestRender(); return; }
  if (selected < 0) {
    if (!S.jars[k].length) { shakes[k] = performance.now(); Sound.knock(); vibrate(10, true); requestRender(); return; }
    if (isComplete(k)) { Sound.tap(1, 0.7); vibrate(8, true); shakes[k] = performance.now(); requestRender(); return; }
    selected = k; Sound.tap(fillOf(k)); vibrate(8, true);
  } else if (selected === k) {
    selected = -1; Sound.tap(fillOf(k), 0.55); vibrate(6, true);
  } else if (pourAmount(selected, k)) {
    startPour(selected, k);
  } else {
    shakes[k] = performance.now(); Sound.knock(); vibrate([10, 30, 10], true);
    if (pourAmount(selected, k, true)) toast(`Only ${COLOUR_NAMES[S.collar.c]} goes in this jar`); // only the collar stopped it
    if (S.jars[k].length && !isComplete(k)) { selected = k; }
  }
  requestRender();
});

// ---------------------------------------------------------------- buttons
// Browsers drop the click when the finger slides a little or another finger is on the
// screen. Take the touch itself instead, as long as it ends on (or just beside) the button.
// Cards can scroll, so there a touch that travels is left to the browser.
document.querySelectorAll('button').forEach(b => {
  const scrolls = !!b.closest('.card');
  let taken = -Infinity, from = null;
  b.addEventListener('touchstart', e => { from = e.changedTouches[0]; }, { passive: true });
  b.addEventListener('touchend', e => {
    const t = [...e.changedTouches].find(c => b.contains(c.target)) || e.changedTouches[0], r = b.getBoundingClientRect(), slack = 12;
    if (t.clientX < r.left - slack || t.clientX > r.right + slack || t.clientY < r.top - slack || t.clientY > r.bottom + slack) return;
    if (scrolls && (!from || Math.hypot(t.clientX - from.clientX, t.clientY - from.clientY) > slack)) return;
    if (e.cancelable) e.preventDefault(); // no second, browser-made click
    taken = performance.now();
    b.click();
  });
  // In case the browser still makes its own click for a touch already taken.
  b.addEventListener('click', e => { if (e.isTrusted && performance.now() - taken < 500) e.stopImmediatePropagation(); }, true);
});
