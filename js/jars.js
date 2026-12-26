/* Draws one jar: bottle outline, sand layers, symbols, glass and cork. */
'use strict';

const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const wave = (x, k) => Math.sin(x * 0.31 + k * 1.7) * 1.3 + Math.sin(x * 0.11 + k * 0.9) * 1.1;

// Right-hand half-widths of the bottle outline, from the mouth (y=0) to the bottom.
const outlineCache = new Map();
function outline(shape, w, h) {
  const key = shape + '|' + w.toFixed(2) + '|' + h.toFixed(2);
  let pts = outlineCache.get(key);
  if (pts) return pts;
  if (outlineCache.size > 64) outlineCache.clear();
  const sh = SHAPES[shape] || SHAPES.tube;
  const nw = w * sh.neck / 2, bodyTop = NECKH, shoulder = bodyTop - w * 0.24;
  const bodyH = h - bodyTop;
  const topHW = sh.f(1) * w / 2;
  pts = [[nw, 0], [nw, shoulder]];
  for (let i = 1; i <= 8; i++) {
    const s = i / 8;
    pts.push([(1 - s) * (1 - s) * nw + 2 * (1 - s) * s * topHW + s * s * topHW, shoulder + (bodyTop - shoulder) * s * s]);
  }
  const rb = Math.min(bodyH * 0.45, w * 0.34);
  const ys = [];
  for (let i = 1; i <= 40; i++) ys.push(bodyTop + (bodyH - rb) * i / 40);
  for (let i = 1; i <= 14; i++) ys.push(h - rb + rb * i / 14);
  for (const y of ys) {
    const yb = h - y;
    const round = yb < rb ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - yb / rb, 2))) : 1;
    pts.push([sh.f(Math.min(1, yb / bodyH)) * w / 2 * round, y]);
  }
  outlineCache.set(key, pts);
  return pts;
}
// Bottle path in local coords (top-left at 0,0). open=true leaves the mouth open (for stroking).
function bottlePath(g, shape, w, h, inset = 0, open = false) {
  const pts = outline(shape, w, h), cx = w / 2;
  g.beginPath();
  if (open) {
    for (let i = 0; i < pts.length; i++) { const [hx, y] = pts[i]; g[i ? 'lineTo' : 'moveTo'](cx - hx, y); }
    for (let i = pts.length - 1; i >= 0; i--) { const [hx, y] = pts[i]; g.lineTo(cx + hx, y); }
    return;
  }
  for (let i = 0; i < pts.length; i++) {
    const [hx, y] = pts[i];
    g[i ? 'lineTo' : 'moveTo'](cx + Math.max(0, hx - inset), Math.min(y, h - inset));
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const [hx, y] = pts[i];
    g.lineTo(cx - Math.max(0, hx - inset), Math.min(y, h - inset));
  }
  g.closePath();
}
// The coloured collar: a smooth, bulging band around the outside of the neck, with a light
// edge so dark colours show up. Same local coords as the bottle; nw = neck width.
function drawCollar(g, c, w, nw) {
  const hw = nw / 2 + w * 0.1, y0 = w * 0.1, y1 = w * 0.44, bow = w * 0.06, cx = w / 2;
  const band = () => {
    g.beginPath(); g.moveTo(cx - hw, y0); g.quadraticCurveTo(cx, y0 + bow * 2, cx + hw, y0);
    g.lineTo(cx + hw, y1); g.quadraticCurveTo(cx, y1 + bow * 2, cx - hw, y1); g.closePath();
  };
  g.save();
  g.lineJoin = 'round';
  band(); g.strokeStyle = 'rgba(10,16,24,0.85)'; g.lineWidth = 5; g.stroke();
  g.strokeStyle = '#fff6e0'; g.lineWidth = 2.6; g.stroke();
  g.fillStyle = PALETTE[c]; g.fill();
  const sheen = g.createLinearGradient(cx - hw, 0, cx + hw, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.16)'); sheen.addColorStop(0.3, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
  g.fillStyle = sheen; g.fill();
  if (save.symbols) drawSymbol(g, c, cx, (y0 + y1) / 2 + bow, w * 0.12);
  g.restore();
}
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
function drawSymbol(g, c, x, y, r) {
  const light = luminance(PALETTE[c]) > 0.6;
  g.save();
  g.translate(x, y);
  g.fillStyle = g.strokeStyle = light ? 'rgba(45,35,35,0.6)' : 'rgba(255,255,255,0.8)';
  g.lineWidth = Math.max(1.5, r * 0.32); g.lineCap = g.lineJoin = 'round';
  const poly = (n, rot, rr = r) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); };
  switch (SYMBOLS[c]) {
    case 'circle': g.beginPath(); g.arc(0, 0, r * 0.75, 0, 6.283); g.fill(); break;
    case 'triangle': poly(3, -Math.PI / 2); g.fill(); break;
    case 'square': g.fillRect(-r * 0.68, -r * 0.68, r * 1.36, r * 1.36); break;
    case 'diamond': poly(4, 0); g.fill(); break;
    case 'plus': g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); break;
    case 'ring': g.beginPath(); g.arc(0, 0, r * 0.7, 0, 6.283); g.stroke(); break;
    case 'star': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); break;
    case 'cross': g.beginPath(); g.moveTo(-r * 0.7, -r * 0.7); g.lineTo(r * 0.7, r * 0.7); g.moveTo(r * 0.7, -r * 0.7); g.lineTo(-r * 0.7, r * 0.7); g.stroke(); break;
    case 'hex': poly(6, 0, r * 0.85); g.stroke(); break;
    case 'dots': g.beginPath(); g.arc(-r * 0.5, 0, r * 0.36, 0, 6.283); g.arc(r * 0.5, 0, r * 0.36, 0, 6.283); g.fill(); break;
    case 'chevron': g.beginPath(); g.moveTo(-r * 0.8, r * 0.4); g.lineTo(0, -r * 0.45); g.lineTo(r * 0.8, r * 0.4); g.stroke(); break;
    case 'bar': g.beginPath(); g.moveTo(-r * 0.85, 0); g.lineTo(r * 0.85, 0); g.stroke(); break;
  }
  g.restore();
}

// Build display segments [{c, h}] (h in units) for jar k, including pour-in-progress fractions.
function segmentsFor(k) {
  const j = S.jars[k];
  const segs = [];
  for (const c of j) {
    if (segs.length && segs[segs.length - 1].c === c) segs[segs.length - 1].h += 1;
    else segs.push({ c, h: 1 });
  }
  let mound = 0;
  if (anim && anim.phase === 'pour') {
    const p = anim.p;
    if (k === anim.i && segs.length) {
      segs[segs.length - 1].h -= anim.amt * p;
      if (segs[segs.length - 1].h <= 0.001) segs.pop();
    }
    if (k === anim.j) {
      const add = anim.amt * p;
      if (segs.length && segs[segs.length - 1].c === anim.c) segs[segs.length - 1].h += add;
      else segs.push({ c: anim.c, h: add });
      mound = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.45 + 0.1 * (1 - p);
    }
  }
  if (anim && anim.phase === 'back' && k === anim.j) {
    mound = Math.max(0, 1 - anim.p * 3) * 0.12; // settle
  }
  return { segs, mound };
}

// Draw bottle k with its top-left at (x,y). Everything is drawn in the bottle's own
// coordinate system so the sand texture travels and tilts with the glass.
function drawJar(k, x, y, w, h, now, highlight, noShadow) {
  const { segs, mound } = segmentsFor(k);
  const u = UH, shape = S.shape, sh = SHAPES[shape] || SHAPES.tube;
  ctx.save();
  ctx.translate(x, y);
  if (!noShadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(w / 2, h + 5, w * 0.52 * Math.max(0.55, sh.f(0.1)), w * 0.11, 0, 0, 6.283); ctx.fill();
  }
  // glass back
  bottlePath(ctx, shape, w, h);
  const glass = ctx.createLinearGradient(0, 0, w, 0);
  glass.addColorStop(0, 'rgba(255,255,255,0.16)');
  glass.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  glass.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = glass; ctx.fill();

  // sand
  ctx.save();
  bottlePath(ctx, shape, w, h, 2.5);
  ctx.clip();
  const bottom = h - 2.5;
  let level = 0;
  const topEdge = (xx, y1, s, isTop) => {
    let yy = y1 + wave(xx, s + 1);
    if (isTop) { const t = (xx / w) * 2 - 1; yy -= (1 - t * t) * (2 + mound * u); }
    return yy;
  };
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    const y0 = bottom - level * u;
    const y1 = bottom - (level + seg.h) * u;
    const isTop = s === segs.length - 1;
    ctx.beginPath();
    for (let xx = 0; xx <= w; xx += 3) {
      const yy = s === 0 ? y0 + 4 : y0 + wave(xx, s);
      if (xx === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    for (let xx = w; xx >= 0; xx -= 3) ctx.lineTo(xx, topEdge(xx, y1, s, isTop));
    ctx.closePath();
    ctx.fillStyle = patterns[seg.c];
    ctx.fill();
    // Dark sand gets a brighter edge, so it stands out from the background and other dark layers.
    const dark = luminance(PALETTE[seg.c]) < 0.3;
    ctx.strokeStyle = shade(PALETTE[seg.c], dark ? 0.6 : 0.3);
    ctx.globalAlpha = dark ? 0.9 : 0.5; ctx.lineWidth = dark ? 1.6 : 1.2;
    ctx.beginPath();
    for (let xx = 0; xx <= w; xx += 3) { const yy = topEdge(xx, y1, s, isTop) + 1; if (xx === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
    ctx.stroke(); ctx.globalAlpha = 1;
    if (save.symbols) {
      for (let n = 0; n < Math.floor(seg.h + 0.001); n++) drawSymbol(ctx, seg.c, w / 2, bottom - (level + n + 0.5) * u, Math.min(u, w) * 0.2);
    }
    level += seg.h;
  }
  const shd = ctx.createLinearGradient(0, 0, w, 0);
  shd.addColorStop(0, 'rgba(60,20,0,0.3)'); shd.addColorStop(0.28, 'rgba(60,20,0,0)');
  shd.addColorStop(0.7, 'rgba(60,20,0,0)'); shd.addColorStop(1, 'rgba(60,20,0,0.34)');
  ctx.fillStyle = shd; ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // glass outline
  bottlePath(ctx, shape, w, h, 0, true);
  ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
  ctx.strokeStyle = highlight ? 'rgba(255,255,240,0.98)' : 'rgba(255,255,255,0.78)';
  if (highlight) { ctx.shadowColor = 'rgba(255,250,200,0.9)'; ctx.shadowBlur = 14; }
  ctx.stroke();
  ctx.shadowBlur = 0;
  // curved reflections following the glass
  const pts = outline(shape, w, h);
  const reflect = (k2, from, to, alpha, lw) => {
    ctx.beginPath(); let started = false;
    for (const [hx, yy] of pts) {
      if (yy < from || yy > to) continue;
      const px = w / 2 + hx * k2;
      if (started) ctx.lineTo(px, yy); else { ctx.moveTo(px, yy); started = true; }
    }
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  };
  reflect(-0.66, NECKH + 6, h - Math.min(w * 0.38, h * 0.2), 0.42, w * 0.075);
  reflect(0.72, NECKH + h * 0.12, NECKH + h * 0.42, 0.18, w * 0.04);
  // neck rim
  const nw = w * sh.neck;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.roundRect((w - nw) / 2 - 3, -4, nw + 6, 7, 3.5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke();

  // cork when complete
  if (lids[k]) {
    const t = lids[k] < 0 ? 1 : Math.min(1, (now - lids[k]) / 650);
    const drop = (1 - ease(t)) * -40;
    const lw = nw * 0.92, lh = w * 0.4;
    const lx = (w - lw) / 2, ly = -lh * 0.55 + drop;
    ctx.globalAlpha = Math.min(1, t * 2);
    const cg = ctx.createLinearGradient(0, ly, 0, ly + lh);
    cg.addColorStop(0, '#d9a066'); cg.addColorStop(1, '#a8703d');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, Math.min(lw, lh) * 0.3); ctx.fill();
    ctx.fillStyle = 'rgba(90,50,20,0.35)';
    for (let i = 0; i < 6; i++) ctx.fillRect(lx + ((i * 37) % 100) / 100 * lw * 0.85 + 2, ly + ((i * 53) % 100) / 100 * lh * 0.7 + 2, 2, 2);
    ctx.globalAlpha = 1;
  }
  if (S.collar && k === S.collar.k) drawCollar(ctx, S.collar.c, w, nw);
  ctx.restore();
}
// The top of this round's bottle on the rule card, wearing the collar.
function drawRuleArt() {
  const cv = $('ruleArt'), g = cv.getContext('2d'), k = 80 / JW;
  cv.width = 100 * DPR; cv.height = 84 * DPR;
  g.setTransform(k * DPR, 0, 0, k * DPR, 10 * DPR, 8 * DPR);
  const nw = JW * (SHAPES[S.shape] || SHAPES.tube).neck;
  bottlePath(g, S.shape, JW, JH);
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
  g.strokeStyle = 'rgba(106,58,23,0.5)'; g.lineWidth = 3 / k; g.lineJoin = 'round'; g.stroke();
  g.fillStyle = '#b89b80';
  g.beginPath(); g.roundRect((JW - nw) / 2 - 3, -4, nw + 6, 7, 3.5); g.fill();
  drawCollar(g, S.collar.c, JW, nw);
}
