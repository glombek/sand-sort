/* Animation state, the render loop and everything drawn around the jars. */
'use strict';

// ---------------------------------------------------------------- view state
let selected = -1;
let lifts = [];        // current lift amount per jar (0..1)
let shakes = [];       // shake start time per jar
let lids = [];         // lid drop start time per jar (or 0)
let anim = null;       // pour animation
let particles = [];
let sparkles = [];
let hint = null;
let busy = false;
let nudge = null;      // { k, t0 }: jar k rocks once

function resetView() {
  selected = -1; anim = null; particles = []; sparkles = []; hint = null; busy = false; nudge = null;
  lifts = S.jars.map(() => 0); shakes = S.jars.map(() => 0);
  lids = S.jars.map((j, k) => (isComplete(k) ? -1 : 0));
}

// Position of the source jar during a pour, in world coords.
function pourPose(a, now) {
  const src = L[a.i], dst = L[a.j];
  const home = { x: src.x + src.w / 2, y: src.y - lifts[a.i] * src.w * 0.55, ang: 0 };
  const side = dst.x + dst.w / 2 < W / 2 ? 1 : -1; // body extends towards the roomier side
  const ang = -side * (Math.PI / 2 + 0.22 * Math.min(1, JH / src.h) ** 2); // a big jar tips less, or its far end would rise too high
  const [lx, ly] = lipOf(a.i, -side); // lip that ends lowest
  const turned = r => ({ x: lx * Math.cos(r) - ly * Math.sin(r), y: lx * Math.sin(r) + ly * Math.cos(r) });
  const { x: ox, y: oy } = turned(ang);
  const target = { x: dst.x + dst.w / 2 - ox + side * 2, y: dst.y - 22 - oy, ang };
  let t = 0;
  if (a.phase === 'go') t = ease(a.p);
  else if (a.phase === 'pour') t = 1;
  else t = 1 - ease(a.p);
  const pose = { x: home.x + (target.x - home.x) * t, y: home.y + (target.y - home.y) * t, ang: target.ang * t };
  const lip = turned(pose.ang);
  pose.lip = { x: pose.x + lip.x, y: pose.y + lip.y };
  return pose;
}

function surfaceY(k) {
  const { segs } = segmentsFor(k);
  const lvl = segs.reduce((s, x) => s + x.h, 0);
  return L[k].y + L[k].h - 2.5 - lvl * UH;
}

// ---------------------------------------------------------------- render loop
let rafOn = false;
function requestRender() { if (!rafOn) { rafOn = true; requestAnimationFrame(frame); } }

function frame(now) {
  rafOn = false;
  let active = false;
  // advance pour animation
  if (anim) {
    active = true;
    const el = now - anim.t0;
    const d = anim.dur[anim.phase];
    anim.p = Math.min(1, el / d);
    if (anim.phase === 'pour') emitGrains(now);
    if (anim.p >= 1) {
      if (anim.phase === 'go') { anim.phase = 'pour'; anim.t0 = now; anim.p = 0; startPourSound(); }
      else if (anim.phase === 'pour') { commitPour(now); anim.phase = 'back'; anim.t0 = now; anim.p = 0; }
      else { anim = null; busy = false; afterMove(); }
    }
  }
  // lifts
  for (let k = 0; k < lifts.length; k++) {
    const target = (k === selected && !anim) ? 1 : 0;
    if (anim && k === anim.i) continue;
    const nl = lifts[k] + (target - lifts[k]) * 0.14;
    if (Math.abs(nl - target) > 0.002) { lifts[k] = nl; active = true; } else lifts[k] = target;
  }
  // particles
  if (particles.length || sparkles.length) active = true;
  for (const p of particles) {
    p.vy += 0.28; p.x += p.vx; p.y += p.vy;
    if (p.y >= p.floor) p.dead = true;
  }
  particles = particles.filter(p => !p.dead);
  for (const s of sparkles) { s.life -= 0.014; s.x += s.vx; s.y += s.vy; s.vy += 0.05; }
  sparkles = sparkles.filter(s => s.life > 0);
  if (nudge && now - nudge.t0 > 1000) nudge = null;
  if (marks.length || hint || nudge || shakes.some(s => s && now - s < 400) || lids.some(l => l > 0 && now - l < 700)) active = true;

  draw(now);
  if (active) requestRender();
}

function draw(now) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!S) return;
  for (let k = 0; k < S.jars.length; k++) {
    if (anim && k === anim.i) continue;
    const r = L[k];
    let dx = 0;
    if (shakes[k] && now - shakes[k] < 400) {
      const t = (now - shakes[k]) / 400;
      dx = Math.sin(t * 30) * 6 * (1 - t);
    }
    const lift = lifts[k] * r.w * 0.55;
    const hl = (k === selected) || (hint && (k === hint.j) && Math.sin(now / 160) > 0);
    ctx.save();
    if (nudge && k === nudge.k) { // rocks on its base
      const t = Math.max(0, now - nudge.t0) / 1000;
      ctx.translate(r.x + r.w / 2, r.y + r.h); ctx.rotate(Math.sin(t * 19) * 0.13 * (1 - t)); ctx.translate(-r.x - r.w / 2, -r.y - r.h);
    }
    drawJar(k, r.x + dx, r.y - lift, r.w, r.h, now, hl);
    ctx.restore();
  }
  if (hint) {
    const r = L[hint.j];
    const bob = Math.sin(now / 180) * 5;
    ctx.fillStyle = 'rgba(255,255,245,0.95)';
    ctx.beginPath();
    const ax = r.x + r.w / 2, ay = r.y - 26 + bob;
    ctx.moveTo(ax - 10, ay - 12); ctx.lineTo(ax + 10, ay - 12); ctx.lineTo(ax, ay); ctx.closePath(); ctx.fill();
  }
  // labels above bottles (par comparison)
  for (const m of marks) {
    const r = L[m.k];
    if (!r) continue;
    ctx.font = '800 12px system-ui, sans-serif';
    const tw = ctx.measureText(m.text).width + 16;
    const x = r.x + r.w / 2 - tw / 2, y = r.y - lifts[m.k] * r.w * 0.55 - 34 - (m.row || 0) * 24;
    ctx.fillStyle = m.color;
    ctx.beginPath(); ctx.roundRect(x, y, tw, 20, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(m.text, x + tw / 2, y + 10.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  // falling stream
  if (anim && anim.phase === 'pour') {
    const pose = pourPose(anim, now);
    const sy = surfaceY(anim.j);
    const fade = Math.min(1, (1 - anim.p) * 4);
    const sw = JW * 0.1 * Math.min(1, anim.p * 5) * fade;
    if (sw > 0.3) {
      ctx.save();
      const pat = patterns[anim.c];
      if (pat.setTransform) pat.setTransform(new DOMMatrix().translate(0, (now * 0.15) % 128));
      ctx.fillStyle = pat;
      ctx.beginPath();
      ctx.moveTo(pose.lip.x - sw / 2, pose.lip.y);
      ctx.lineTo(pose.lip.x + sw / 2, pose.lip.y);
      ctx.lineTo(pose.lip.x + sw * 0.35, sy);
      ctx.lineTo(pose.lip.x - sw * 0.35, sy);
      ctx.closePath(); ctx.fill();
      if (pat.setTransform) pat.setTransform(new DOMMatrix());
      ctx.restore();
    }
  }
  for (const p of particles) { ctx.fillStyle = p.col; ctx.fillRect(p.x, p.y, p.s, p.s); }
  // the moving jar on top
  if (anim) {
    const pose = pourPose(anim, now);
    const r = L[anim.i];
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.ang);
    drawJar(anim.i, -r.w / 2, 0, r.w, r.h, now, false, true);
    ctx.restore();
  }
  for (const s of sparkles) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.fillStyle = s.col;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.life * 4);
    const z = s.s * s.life;
    ctx.beginPath(); ctx.moveTo(0, -z); ctx.lineTo(z * 0.3, 0); ctx.lineTo(0, z); ctx.lineTo(-z * 0.3, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-z, 0); ctx.lineTo(0, z * 0.3); ctx.lineTo(z, 0); ctx.lineTo(0, -z * 0.3); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function emitGrains(now) {
  if (anim.p > 0.92) return;
  const pose = pourPose(anim, now);
  const floor = surfaceY(anim.j) - 2;
  const shades = grainShades[anim.c];
  for (let n = 0; n < 3; n++) {
    particles.push({
      x: pose.lip.x + (Math.random() - 0.5) * JW * 0.16,
      y: pose.lip.y + Math.random() * 4,
      vx: (Math.random() - 0.5) * 0.9,
      vy: 0.3 + Math.random() * 0.8,
      s: Math.random() < 0.7 ? 1.6 : 2.4,
      col: shades[(Math.random() * shades.length) | 0],
      floor,
    });
  }
  // splash at the landing point
  if (Math.random() < 0.3) {
    const r = L[anim.j];
    particles.push({ x: r.x + r.w / 2 + (Math.random() - 0.5) * r.w * 0.5, y: floor - 2, vx: (Math.random() - 0.5) * 2.5,
      vy: -0.8 - Math.random() * 1.2, s: 1.6, col: shades[(Math.random() * 5) | 0], floor: floor + 1 });
  }
}

function burst(k) {
  const r = L[k];
  const cols = ['#fffbe6', '#ffe7a3', shade(PALETTE[S.jars[k][0]], 0.4)];
  const tall = r.h > JH; // the sparkles come from all along a big jar
  for (let n = 0; n < (tall ? 40 : 22); n++) {
    const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
    sparkles.push({ x: r.x + r.w / 2, y: r.y + r.h * (tall ? 0.1 + Math.random() * 0.7 : 0.3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
      s: 4 + Math.random() * 5, life: 1, col: cols[n % 3] });
  }
}
