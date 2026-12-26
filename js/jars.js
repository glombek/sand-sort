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
  const nw = w * sh.neck / 2, bodyTop = w * NECK, shoulder = bodyTop - w * 0.24;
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
// The broken bottle is the lower part of the same outline, snapped off a little above its
// layers. BREAK is the height of the broken part as a share of the jar's width, and EDGE its
// line from left to right (0 = highest, 1 = lowest), at the front and the back of the glass.
const BREAK = 0.38;
const EDGE = { front: [0, 0.8, 0.4, 0.65], back: [0, 0.3, 0.1, 0.65] };
function edgeY(side, t, w) {
  const e = EDGE[side], x = t * (e.length - 1), i = Math.min(e.length - 2, Math.floor(x));
  return w * BREAK * (e[i] + (e[i + 1] - e[i]) * ease(x - i));
}
// Half-widths as in outline(), with y = 0 at the highest point of the break.
function brokenOutline(shape, w, h) {
  const full = w * NECK + S.cap * UH + 3, cut = full - h, pts = outline(shape, w, full), n = pts.findIndex(p => p[1] > cut);
  const [a, b] = [pts[n - 1], pts[n]];
  return [[a[0] + (b[0] - a[0]) * (cut - a[1]) / (b[1] - a[1]), 0], ...pts.slice(n).map(([hx, y]) => [hx, y - cut])];
}
// Half-width of the broken bottle at height y.
function halfAt(pts, y) {
  const n = Math.max(1, pts.findIndex(p => p[1] >= y)), [a, b] = [pts[n - 1], pts[n]];
  return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
}
// Continues the current path along the break, from right to left.
function edgeLine(g, side, pts, w, inset = 0) {
  const l = w / 2 - halfAt(pts, edgeY(side, 0, w)) + inset, r = w / 2 + halfAt(pts, edgeY(side, 1, w)) - inset;
  for (let i = 30; i >= 0; i--) g.lineTo(l + (r - l) * i / 30, edgeY(side, i / 30, w));
}
function brokenPath(g, shape, w, h, inset = 0) {
  const pts = brokenOutline(shape, w, h), cx = w / 2;
  g.beginPath();
  edgeLine(g, 'front', pts, w, inset);
  const yl = edgeY('front', 0, w), yr = edgeY('front', 1, w);
  for (const [hx, y] of pts) if (y > yl) g.lineTo(cx - Math.max(0, hx - inset), Math.min(y, h - inset));
  for (let i = pts.length - 1; pts[i][1] > yr; i--) g.lineTo(cx + Math.max(0, pts[i][0] - inset), Math.min(pts[i][1], h - inset));
  g.closePath();
}
// The path of jar k's glass, in local coords.
function glassPath(g, k, w, h, inset, open) {
  if (k === S.broken) brokenPath(g, S.shape, w, h, inset); else bottlePath(g, S.shape, w, h, inset, open);
}
// Where sand leaves jar k when it tips to one side (-1 left, 1 right), from the middle of its top.
function lipOf(k, side) {
  const { w, h } = L[k];
  if (k !== S.broken) return [side * w * (SHAPES[S.shape] || SHAPES.tube).neck / 2, 0];
  const y = edgeY('front', side < 0 ? 0 : 1, w);
  return [side * halfAt(brokenOutline(S.shape, w, h), y), y];
}
// The broken bottle's rim: the far side of the break, then the near side, catching the light.
function drawBreak(g, shape, w, h, far, near) {
  const pts = brokenOutline(shape, w, h);
  g.lineJoin = g.lineCap = 'round';
  g.beginPath(); edgeLine(g, 'back', pts, w); g.strokeStyle = far; g.lineWidth = 1.4; g.stroke();
  g.beginPath(); edgeLine(g, 'front', pts, w); g.strokeStyle = near; g.lineWidth = Math.min(3.4, w * 0.07); g.stroke();
}
// Faint marks etched across the broken bottle, one at the top of each layer it can hold.
function drawEtching(g, w, bottom, u, n, color) {
  g.save();
  g.strokeStyle = color; g.lineWidth = 1.5; g.lineCap = 'round'; g.setLineDash([w * 0.07, w * 0.09]);
  for (let i = 1; i <= n; i++) { g.beginPath(); g.moveTo(0, bottom - i * u); g.quadraticCurveTo(w / 2, bottom - i * u + 5, w, bottom - i * u); g.stroke(); }
  g.restore();
}
// The coloured collar: a glossy, rounded ring around the neck, seen slightly from above. Same
// local coords as the bottle; nw = neck width. It is taller when it has to fit a symbol.
function drawCollar(g, c, w, nw) {
  const hw = nw / 2 + w * 0.065, y0 = w * 0.11, y1 = y0 + w * (save.symbols ? 0.33 : 0.22);
  const cx = w / 2, bow = w * 0.05, r = Math.min(w * 0.07, (y1 - y0) * 0.4), lum = luminance(PALETTE[c]), dark = lum < 0.33;
  const dim = a => `rgba(40,28,20,${lum > 0.95 ? a * 0.4 : a})`; // white is shaded less, or it looks grey
  // A line around the front of the ring, d of the way down it; the ends are pulled in by dx.
  const around = (d, dx) => {
    const y = y0 + (y1 - y0) * d;
    g.beginPath(); g.moveTo(cx - hw + dx, y); g.quadraticCurveTo(cx, y + bow * 2, cx + hw - dx, y);
  };
  const ring = () => {
    around(0, r);
    g.quadraticCurveTo(cx + hw, y0, cx + hw, y0 + r); g.lineTo(cx + hw, y1 - r); g.quadraticCurveTo(cx + hw, y1, cx + hw - r, y1);
    g.quadraticCurveTo(cx, y1 + bow * 2, cx - hw + r, y1);
    g.quadraticCurveTo(cx - hw, y1, cx - hw, y1 - r); g.lineTo(cx - hw, y0 + r); g.quadraticCurveTo(cx - hw, y0, cx - hw + r, y0);
    g.closePath();
  };
  const fade = (x0, ya, x1, yb, stops) => {
    const f = g.createLinearGradient(x0, ya, x1, yb);
    for (const [at, colour] of stops) f.addColorStop(at, colour);
    return f;
  };
  g.save();
  g.lineCap = g.lineJoin = 'round';
  // the far side of the ring, seen through the neck, then the shadow it drops on the glass
  g.beginPath(); g.ellipse(cx, y0 + r * 0.5, hw - r * 0.6, bow * 1.1, 0, Math.PI, 0);
  g.strokeStyle = shade(PALETTE[c], dark ? 0.25 : -0.35); g.lineWidth = w * 0.045; g.stroke();
  g.save(); g.translate(0, w * 0.045); ring(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.restore();
  ring(); g.fillStyle = PALETTE[c]; g.fill();
  // round from side to side, then from top to bottom
  g.fillStyle = fade(cx - hw, 0, cx + hw, 0, [[0, dim(0.55)], [0.2, dim(0.05)], [0.32, 'rgba(255,255,255,0.12)'], [0.55, dim(0)], [0.82, dim(0.18)], [1, dim(0.6)]]);
  g.fill();
  g.fillStyle = fade(0, y0, 0, y1 + bow, [[0, `rgba(255,255,255,${dark ? 0.4 : 0.3})`], [0.4, 'rgba(255,255,255,0)'], [0.6, dim(0)], [1, dim(0.38)]]);
  g.fill();
  // thin edge, lighter on dark colours so they show up at night
  g.strokeStyle = dark ? 'rgba(255,246,224,0.6)' : 'rgba(20,14,10,0.55)'; g.lineWidth = Math.max(0.8, w * 0.018); g.stroke();
  // gloss: a line of light along the top and a bright spot on the left
  around(0.2, r * 1.5); g.strokeStyle = fade(cx - hw, 0, cx + hw, 0, [[0, 'rgba(255,255,255,0)'], [0.3, 'rgba(255,255,255,0.75)'], [0.7, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]);
  g.lineWidth = w * 0.028; g.stroke();
  if (save.symbols) drawSymbol(g, c, cx, (y0 + y1) / 2 + bow, w * 0.115);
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
  let { segs, mound } = segmentsFor(k);
  const u = UH, shape = S.shape, sh = SHAPES[shape] || SHAPES.tube, broken = k === S.broken;
  ctx.save();
  ctx.translate(x, y);
  if (!noShadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(w / 2, h + 5, w * 0.52 * Math.max(0.55, sh.f(0.1)), w * 0.11, 0, 0, 6.283); ctx.fill();
  }
  // glass back
  glassPath(ctx, k, w, h);
  const glass = ctx.createLinearGradient(0, 0, w, 0);
  glass.addColorStop(0, 'rgba(255,255,255,0.16)');
  glass.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  glass.addColorStop(1, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = glass; ctx.fill();

  // sand
  ctx.save();
  glassPath(ctx, k, w, h, 2.5);
  ctx.clip();
  const bottom = h - 2.5;
  if (broken) {
    drawEtching(ctx, w, bottom, u, capOf(k), 'rgba(255,255,255,0.4)');
    mound = Math.min(mound, 0.1); // sand landing here must not pile up past the break
  }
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
  glassPath(ctx, k, w, h, 0, true);
  ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
  ctx.strokeStyle = highlight ? 'rgba(255,255,240,0.98)' : 'rgba(255,255,255,0.78)';
  if (highlight) { ctx.shadowColor = 'rgba(255,250,200,0.9)'; ctx.shadowBlur = 14; }
  ctx.stroke();
  ctx.shadowBlur = 0;
  // curved reflections following the glass
  const pts = broken ? brokenOutline(shape, w, h) : outline(shape, w, h), top = w * (broken ? BREAK : NECK);
  const reflect = (k2, from, to, alpha, lw) => {
    ctx.beginPath(); let started = false;
    for (const [hx, yy] of pts) {
      if (yy < from || yy > to) continue;
      const px = w / 2 + hx * k2;
      if (started) ctx.lineTo(px, yy); else { ctx.moveTo(px, yy); started = true; }
    }
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  };
  reflect(-0.66, top + 6, h - Math.min(w * 0.38, h * 0.2), 0.42, w * 0.075);
  reflect(0.72, top + h * 0.12, top + h * 0.42, 0.18, w * 0.04);
  if (broken) { drawBreak(ctx, shape, w, h, 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0.95)'); ctx.restore(); return; }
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
// The rule card's picture.
function drawRuleArt(art) {
  const cv = $('ruleArt'), g = cv.getContext('2d');
  cv.width = 100 * DPR; cv.height = 84 * DPR;
  g.lineJoin = 'round';
  art(g);
}
const ART = { glass: 'rgba(255,255,255,0.55)', line: 'rgba(106,58,23,0.5)', rim: '#b89b80' };
// The top of this round's bottle, wearing the collar.
function drawCollarArt(g) {
  const k = 80 / JW, nw = JW * (SHAPES[S.shape] || SHAPES.tube).neck;
  g.setTransform(k * DPR, 0, 0, k * DPR, 10 * DPR, 8 * DPR);
  bottlePath(g, S.shape, JW, JH);
  g.fillStyle = ART.glass; g.fill();
  g.strokeStyle = ART.line; g.lineWidth = 3 / k; g.stroke();
  g.fillStyle = ART.rim;
  g.beginPath(); g.roundRect((JW - nw) / 2 - 3, -4, nw + 6, 7, 3.5); g.fill();
  drawCollar(g, S.collar.c, JW, nw);
}
// A big jar beside an ordinary one, shortened to fit. Both wear the round's own shape.
function drawBigArt(g) {
  const neck = (SHAPES[S.shape] || SHAPES.tube).neck, jars = [[14, 24, 40], [48, 32, 76]]; // x, width, height
  for (const [x, w, h] of jars) {
    g.setTransform(DPR, 0, 0, DPR, x * DPR, (80 - h) * DPR);
    bottlePath(g, S.shape, w, h);
    g.fillStyle = ART.glass; g.fill();
    g.strokeStyle = ART.line; g.lineWidth = 2; g.stroke();
    g.fillStyle = ART.rim;
    g.beginPath(); g.roundRect((w - w * neck) / 2 - 1.5, -2, w * neck + 3, 3.5, 1.75); g.fill();
    if (S.collar && w > 24) drawCollar(g, S.collar.c, w, w * neck);
  }
}
// The whole broken bottle.
function drawBottleArt(g) {
  const { w, h } = L[S.broken], k = 78 / h;
  g.setTransform(k * DPR, 0, 0, k * DPR, (50 - w * k / 2) * DPR, 3 * DPR);
  brokenPath(g, S.shape, w, h);
  g.fillStyle = ART.glass; g.fill();
  g.save(); g.clip(); drawEtching(g, w, h - 2.5, UH, capOf(S.broken), ART.line); g.restore();
  brokenPath(g, S.shape, w, h);
  g.strokeStyle = ART.line; g.lineWidth = 3 / k; g.stroke();
  drawBreak(g, S.shape, w, h, ART.line, ART.rim);
}
