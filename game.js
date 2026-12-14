/* Sand Sort — offline PWA sand sorting puzzle. */
'use strict';

// ---------------------------------------------------------------- palette
const PALETTE = [
  '#e8473d', // ruby
  '#f59a2c', // amber
  '#f7d23e', // sun
  '#5dba49', // leaf
  '#25b3a5', // teal
  '#3f8fe0', // sky
  '#8a5cd6', // violet
  '#ef6fae', // rose
  '#8c5a3a', // cocoa
  '#f4f0e4', // snow
  '#3d3b45', // coal
  '#bde24a', // lime
];

// ---------------------------------------------------------------- storage
const STORE_KEY = 'sandsort.v1';
const defaults = { level: 1, rating: 1, solved: 0, sound: true, vibe: true, current: null };
let save = Object.assign({}, defaults);
try { Object.assign(save, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* ignore */ }
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- rng
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- difficulty
// The difficulty score is a rating that grows as you solve rounds (faster when you
// solve cleanly, slower when you lean on hints or the extra jar). Every round is
// generated from it on the fly.
function paramsFor(score) {
  const d = Math.max(1, Math.floor(score));
  let colors, cap;
  if (d < 30) { cap = 4; colors = Math.min(12, 3 + Math.floor((d - 1) / 3)); }
  else if (d < 60) { cap = 5; colors = Math.min(12, 7 + Math.floor((d - 30) / 4)); }
  else { cap = 6; colors = Math.min(12, 8 + Math.floor((d - 60) / 5)); }
  // How hard a candidate to pick among the generated ones (0 = easiest, 1 = hardest).
  const hardness = Math.min(1, 0.15 + (d - 1) / 35);
  return { d, colors, cap, empties: 2, hardness };
}
function diffName(d) {
  return d < 6 ? 'Easy' : d < 15 ? 'Medium' : d < 30 ? 'Hard' : d < 60 ? 'Expert' : 'Master';
}

// ---------------------------------------------------------------- solver
// Depth-first search with state de-duplication. Returns {moves, nodes} or null.
function solve(jars, cap, maxNodes = 40000) {
  const start = jars.map(j => j.map(c => String.fromCharCode(97 + c)).join(''));
  const seen = new Set();
  const path = [];
  let nodes = 0;
  const won = s => s.every(j => j.length === 0 || (j.length === cap && /^(.)\1*$/.test(j)));
  function dfs(s) {
    if (won(s)) return true;
    if (++nodes > maxNodes) return false;
    const key = s.slice().sort().join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    const firstEmpty = s.findIndex(x => x.length === 0);
    const moves = [];
    for (let i = 0; i < s.length; i++) {
      const a = s[i];
      if (!a.length) continue;
      const top = a[a.length - 1];
      let run = 1;
      while (run < a.length && a[a.length - 1 - run] === top) run++;
      const uniform = run === a.length;
      if (uniform && a.length === cap) continue;
      for (let j = 0; j < s.length; j++) {
        if (i === j) continue;
        const b = s[j];
        if (b.length >= cap) continue;
        if (b.length === 0) { if (uniform || j !== firstEmpty) continue; }
        else if (b[b.length - 1] !== top) continue;
        const amt = Math.min(run, cap - b.length);
        let pri = b.length === 0 ? 0 : (amt === run ? 3 : 1);
        if (b.length && /^(.)\1*$/.test(b)) pri += 1;
        moves.push([pri, i, j, amt, top]);
      }
    }
    moves.sort((x, y) => y[0] - x[0]);
    for (const [, i, j, amt, top] of moves) {
      const ns = s.slice();
      ns[i] = s[i].slice(0, s[i].length - amt);
      ns[j] = s[j] + top.repeat(amt);
      path.push([i, j]);
      if (dfs(ns)) return true;
      path.pop();
      if (nodes > maxNodes) return false;
    }
    return false;
  }
  return dfs(start) ? { moves: path.slice(), nodes } : null;
}

// ---------------------------------------------------------------- generator
function generate(level, score) {
  const p = paramsFor(score);
  const rnd = mulberry32(level * 7919 + p.d * 104729 + 17);
  const candidates = [];
  for (let attempt = 0; attempt < 40 && candidates.length < 7; attempt++) {
    const units = [];
    for (let c = 0; c < p.colors; c++) for (let k = 0; k < p.cap; k++) units.push(c);
    for (let i = units.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [units[i], units[j]] = [units[j], units[i]]; }
    const jars = [];
    for (let c = 0; c < p.colors; c++) jars.push(units.slice(c * p.cap, (c + 1) * p.cap));
    // No jar should start finished or nearly finished.
    if (jars.some(j => j.every(x => x === j[0]))) continue;
    let pairs = 0;
    for (const j of jars) for (let k = 1; k < j.length; k++) if (j[k] === j[k - 1]) pairs++;
    for (let e = 0; e < p.empties; e++) jars.push([]);
    const sol = solve(jars, p.cap, 25000);
    if (!sol) continue;
    // Difficulty metric: search effort + solution length, fewer same-colour neighbours = harder.
    const metric = Math.log2(sol.nodes + 1) * 4 + sol.moves.length - pairs * 2;
    candidates.push({ jars, metric });
  }
  if (!candidates.length) { // extremely unlikely; fall back to an easier layout
    return generate(level + 1000, Math.max(1, score - 3));
  }
  candidates.sort((a, b) => a.metric - b.metric);
  const pick = candidates[Math.round(p.hardness * (candidates.length - 1))];
  return { jars: pick.jars, cap: p.cap, d: p.d };
}

// ---------------------------------------------------------------- game state
let S = null; // { level, d, cap, jars, history, moves, extraUsed, hints, undos }

function newRound() {
  const g = generate(save.level, save.rating);
  S = { level: save.level, d: g.d, cap: g.cap, jars: g.jars, initial: JSON.stringify(g.jars),
        history: [], moves: 0, extraUsed: false, hints: 0, undos: 0 };
  saveCurrent();
}
function saveCurrent() { save.current = S; persist(); }

const topOf = j => j[j.length - 1];
function runOf(j) { let r = 0; const t = topOf(j); for (let k = j.length - 1; k >= 0 && j[k] === t; k--) r++; return r; }
function isComplete(j, cap) { return j.length === cap && j.every(x => x === j[0]); }
function pourAmount(i, k) {
  const a = S.jars[i], b = S.jars[k];
  if (i === k || !a.length || b.length >= S.cap) return 0;
  if (b.length && topOf(b) !== topOf(a)) return 0;
  return Math.min(runOf(a), S.cap - b.length);
}
function isWon() { return S.jars.every(j => j.length === 0 || isComplete(j, S.cap)); }
function hasMoves() {
  for (let i = 0; i < S.jars.length; i++) for (let k = 0; k < S.jars.length; k++) {
    if (pourAmount(i, k) && !(isComplete(S.jars[i], S.cap))) {
      // pouring a uniform jar into an empty one is not progress
      if (!S.jars[k].length && runOf(S.jars[i]) === S.jars[i].length) continue;
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- audio
const Sound = (() => {
  let ctx = null, grainBuf = null, hissBuf = null, master = null;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    const sr = ctx.sampleRate;
    // Granular buffer: thousands of tiny decaying clicks = grains of sand hitting each other.
    const len = sr * 2;
    grainBuf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = grainBuf.getChannelData(ch);
      const grains = 9000;
      for (let g = 0; g < grains; g++) {
        const pos = Math.floor(Math.random() * len);
        const amp = Math.pow(Math.random(), 2.2) * 0.9;
        const decay = 20 + Math.random() * 90; // samples
        const glen = Math.floor(decay * 5);
        const sign = Math.random() < 0.5 ? -1 : 1;
        for (let s = 0; s < glen && pos + s < len; s++) {
          d[pos + s] += sign * amp * Math.exp(-s / decay) * (Math.random() * 2 - 1);
        }
      }
    }
    // Soft hiss bed.
    hissBuf = ctx.createBuffer(1, sr, sr);
    const h = hissBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < h.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; h[i] = last; }
  }
  const on = () => save.sound && ctx;

  // Sand pour: granular crackle through a filter that rises as the target jar fills.
  function pour(duration, fillFrom, fillTo) {
    if (!on()) return;
    const t = ctx.currentTime;
    const end = t + duration;
    const src = ctx.createBufferSource(); src.buffer = grainBuf; src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(1600 + fillFrom * 2600, t);
    bp.frequency.linearRampToValueAtTime(1600 + fillTo * 2600, end);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.85, t + 0.09);
    g.gain.setValueAtTime(0.85, end - 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.18);
    src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(master);
    src.start(t, Math.random() * 1.5); src.stop(end + 0.25);

    const hs = ctx.createBufferSource(); hs.buffer = hissBuf; hs.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.exponentialRampToValueAtTime(0.18, t + 0.12);
    hg.gain.exponentialRampToValueAtTime(0.0001, end + 0.2);
    hs.connect(lp); lp.connect(hg); hg.connect(master);
    hs.start(t); hs.stop(end + 0.25);
  }
  function tone(freq, when, dur, vol, type = 'sine') {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  // Glassy tink when picking a jar up.
  function tink(pitch = 1) {
    if (!on()) return;
    tone(2350 * pitch, 0, 0.18, 0.07); tone(3520 * pitch, 0, 0.12, 0.035); tone(5800 * pitch, 0, 0.06, 0.02);
  }
  function thud() {
    if (!on()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
  }
  function complete() {
    if (!on()) return;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { tone(f, i * 0.07, 0.9, 0.08); tone(f * 2.01, i * 0.07, 0.4, 0.02); });
  }
  function win() {
    if (!on()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
    notes.forEach((f, i) => { tone(f, i * 0.09, 1.2, 0.07); tone(f * 1.5, i * 0.09 + 0.02, 0.8, 0.025, 'triangle'); });
  }
  function buzz() {
    if (!on()) return;
    tone(180, 0, 0.12, 0.06, 'triangle'); tone(150, 0.06, 0.14, 0.05, 'triangle');
  }
  return { init, pour, tink, thud, complete, win, buzz };
})();
function vibrate(p) { if (save.vibe && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- graphics helpers
const board = document.getElementById('board');
const ctx = board.getContext('2d');
const bg = document.getElementById('bg');
let DPR = 1, W = 0, H = 0;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Grain texture per colour.
const patterns = [];
const grainShades = [];
function buildPatterns() {
  PALETTE.forEach((hex, idx) => {
    const c = document.createElement('canvas');
    const size = 128;
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = hex; g.fillRect(0, 0, size, size);
    const rnd = mulberry32(idx * 31 + 7);
    for (let i = 0; i < 2600; i++) {
      const v = rnd();
      g.fillStyle = v < 0.45 ? shade(hex, -0.12 - rnd() * 0.18) : v < 0.9 ? shade(hex, 0.1 + rnd() * 0.25) : shade(hex, -0.35);
      const s = rnd() < 0.8 ? 1 : 1.6;
      g.globalAlpha = 0.5 + rnd() * 0.5;
      g.beginPath(); g.arc(rnd() * size, rnd() * size, s * 0.75, 0, 6.283); g.fill();
    }
    // occasional sparkly quartz grain
    g.globalAlpha = 0.9;
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(rnd() * size, rnd() * size, 1, 1); }
    patterns[idx] = ctx.createPattern(c, 'repeat');
    grainShades[idx] = [shade(hex, -0.25), shade(hex, -0.1), hex, shade(hex, 0.15), shade(hex, 0.3)];
  });
}

function drawBackground() {
  const w = window.innerWidth, h = window.innerHeight;
  bg.width = w * DPR; bg.height = h * DPR;
  const g = bg.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#f7c98b'); sky.addColorStop(0.45, '#f2a766'); sky.addColorStop(1, '#d9774a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // sun
  const sx = w * 0.78, sy = h * 0.2, sr = Math.min(w, h) * 0.16;
  const sun = g.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.4);
  sun.addColorStop(0, 'rgba(255,245,210,0.95)'); sun.addColorStop(0.3, 'rgba(255,225,160,0.45)'); sun.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, h);
  // dunes
  const dunes = [
    { y: 0.62, a: 0.06, f: 1.3, c1: '#e9955a', c2: '#d9804a' },
    { y: 0.74, a: 0.07, f: 0.9, c1: '#de8350', c2: '#c86d3f' },
    { y: 0.86, a: 0.05, f: 1.7, c1: '#cf7044', c2: '#b85d37' },
  ];
  dunes.forEach((d, i) => {
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const y = h * d.y + Math.sin(x / w * Math.PI * d.f + i * 2) * h * d.a + Math.sin(x / w * 9 + i) * h * 0.008;
      g.lineTo(x, y);
    }
    g.lineTo(w, h); g.closePath();
    const gr = g.createLinearGradient(0, h * (d.y - d.a), 0, h);
    gr.addColorStop(0, d.c1); gr.addColorStop(1, d.c2);
    g.fillStyle = gr; g.fill();
  });
  // fine grain over everything
  const rnd = mulberry32(99);
  g.globalAlpha = 0.08;
  for (let i = 0; i < w * h / 60; i++) { g.fillStyle = rnd() < 0.5 ? '#fff' : '#7a3a10'; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- layout
let L = []; // per jar: { x, y, w, h, u }
let JW = 40, UH = 30, JH = 160;
function layout() {
  const n = S.jars.length, cap = S.cap;
  let rows = n <= 5 ? 1 : n <= 12 ? 2 : 3;
  if (W > H * 1.3 && n <= 9) rows = 1;
  const perRow = Math.ceil(n / rows);
  const cellW = (W - 16) / perRow;
  let w = Math.min(72, cellW * 0.64);
  const rowAvail = (H - 20) / rows;
  const lift = () => w * 0.55;
  let u = Math.min(w * 0.85, (rowAvail * 0.9 - w * 0.45 - lift()) / cap);
  if (u < w * 0.6) w = Math.max(24, u / 0.6);
  JW = w; UH = u; JH = w * 0.4 + cap * u + w * 0.12;
  const rowH = JH + lift() + 18;
  const top = (H - rows * rowH) / 2 + lift() + 6;
  L = [];
  for (let r = 0, idx = 0; r < rows; r++) {
    const count = Math.min(perRow, n - idx);
    const cw = Math.min(cellW, w * 1.75);
    const startX = (W - cw * count) / 2;
    for (let c = 0; c < count; c++, idx++) {
      L.push({ x: startX + cw * c + (cw - w) / 2, y: top + r * rowH, w, h: JH });
    }
  }
}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  const r = board.getBoundingClientRect();
  W = r.width; H = r.height;
  board.width = Math.round(W * DPR); board.height = Math.round(H * DPR);
  drawBackground();
  if (S) layout();
  requestRender();
}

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

function resetView() {
  selected = -1; anim = null; particles = []; sparkles = []; hint = null; busy = false;
  lifts = S.jars.map(() => 0); shakes = S.jars.map(() => 0);
  lids = S.jars.map(j => (isComplete(j, S.cap) ? -1 : 0));
}

const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const wave = (x, k) => Math.sin(x * 0.31 + k * 1.7) * 1.3 + Math.sin(x * 0.11 + k * 0.9) * 1.1;

function jarPath(g, x, y, w, h) {
  const r = w * 0.42;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y + h - r);
  g.quadraticCurveTo(x, y + h, x + r, y + h);
  g.lineTo(x + w - r, y + h);
  g.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
  g.lineTo(x + w, y);
  g.closePath();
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

// Draw a jar with its top-left at (x,y) in the current transform.
function drawJar(k, x, y, w, h, now, highlight, noShadow) {
  const { segs, mound } = segmentsFor(k);
  const u = UH;
  // shadow
  if (!noShadow) {
  ctx.save();
  ctx.fillStyle = 'rgba(90,35,5,0.18)';
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + h + 6, w * 0.62, w * 0.12, 0, 0, 6.283); ctx.fill();
  ctx.restore();
  }

  // glass body back
  jarPath(ctx, x, y, w, h);
  const glass = ctx.createLinearGradient(x, 0, x + w, 0);
  glass.addColorStop(0, 'rgba(255,255,255,0.20)');
  glass.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  glass.addColorStop(1, 'rgba(255,255,255,0.24)');
  ctx.fillStyle = glass; ctx.fill();

  // sand
  ctx.save();
  jarPath(ctx, x + 2.5, y, w - 5, h - 2.5);
  ctx.clip();
  const bottom = y + h - 2.5;
  let level = 0;
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    const y0 = bottom - level * u;
    const y1 = bottom - (level + seg.h) * u;
    const isTop = s === segs.length - 1;
    ctx.beginPath();
    // bottom edge (wavy boundary with layer below, flat at jar bottom)
    for (let xx = 0; xx <= w; xx += 3) {
      const yy = s === 0 ? y0 + 4 : y0 + wave(xx, s);
      if (xx === 0) ctx.moveTo(x + xx, yy); else ctx.lineTo(x + xx, yy);
    }
    // top edge
    for (let xx = w; xx >= 0; xx -= 3) {
      let yy = y1 + wave(xx, s + 1);
      if (isTop) {
        const t = (xx / w) * 2 - 1;
        yy -= (1 - t * t) * (2 + mound * u);
      }
      ctx.lineTo(x + xx, yy);
    }
    ctx.closePath();
    ctx.save();
    ctx.translate(x * 0.0, 0);
    ctx.fillStyle = patterns[seg.c];
    ctx.fill();
    ctx.restore();
    // lighter crest on each layer's top
    ctx.strokeStyle = shade(PALETTE[seg.c], 0.28);
    ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let xx = 0; xx <= w; xx += 3) {
      let yy = y1 + wave(xx, s + 1) + 1;
      if (isTop) { const t = (xx / w) * 2 - 1; yy -= (1 - t * t) * (2 + mound * u); }
      if (xx === 0) ctx.moveTo(x + xx, yy); else ctx.lineTo(x + xx, yy);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
    level += seg.h;
  }
  // inner shading (curvature)
  const sh = ctx.createLinearGradient(x, 0, x + w, 0);
  sh.addColorStop(0, 'rgba(60,20,0,0.28)'); sh.addColorStop(0.25, 'rgba(60,20,0,0)');
  sh.addColorStop(0.7, 'rgba(60,20,0,0)'); sh.addColorStop(1, 'rgba(60,20,0,0.32)');
  ctx.fillStyle = sh; ctx.fillRect(x, y, w, h);
  ctx.restore();

  // glass outline + highlights
  jarPath(ctx, x, y, w, h);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = highlight ? 'rgba(255,255,240,0.98)' : 'rgba(255,255,255,0.75)';
  if (highlight) { ctx.shadowColor = 'rgba(255,250,200,0.9)'; ctx.shadowBlur = 14; }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.roundRect(x + w * 0.14, y + w * 0.35, w * 0.09, h - w * 0.9, w * 0.05); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(x + w * 0.74, y + w * 0.4, w * 0.05, h * 0.35, w * 0.03); ctx.fill();
  // rim
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.roundRect(x - 3, y - 4, w + 6, 7, 3.5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.stroke();

  // cork lid when complete
  if (lids[k]) {
    const t = lids[k] < 0 ? 1 : Math.min(1, (now - lids[k]) / 380);
    const drop = (1 - ease(t)) * -40;
    const lw = w * 0.86, lh = w * 0.42;
    const lx = x + (w - lw) / 2, ly = y - lh * 0.55 + drop;
    ctx.globalAlpha = Math.min(1, t * 2);
    const cg = ctx.createLinearGradient(0, ly, 0, ly + lh);
    cg.addColorStop(0, '#d9a066'); cg.addColorStop(1, '#a8703d');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, lh * 0.3); ctx.fill();
    ctx.fillStyle = 'rgba(90,50,20,0.35)';
    for (let i = 0; i < 6; i++) ctx.fillRect(lx + ((i * 37) % 100) / 100 * lw * 0.9 + 2, ly + ((i * 53) % 100) / 100 * lh * 0.7 + 2, 2, 2);
    ctx.globalAlpha = 1;
  }
}

// Position of the source jar during a pour, in world coords.
function pourPose(a, now) {
  const src = L[a.i], dst = L[a.j];
  const home = { x: src.x + src.w / 2, y: src.y - lifts[a.i] * src.w * 0.55, ang: 0 };
  const side = dst.x + dst.w / 2 < W / 2 ? 1 : -1; // body extends towards the roomier side
  const ang = -side * (Math.PI / 2 + 0.22);
  const lipLocal = -side * src.w / 2; // lip that ends lowest
  const ox = lipLocal * Math.cos(ang), oy = lipLocal * Math.sin(ang);
  const target = { x: dst.x + dst.w / 2 - ox + side * 2, y: dst.y - 22 - oy, ang };
  let t = 0;
  if (a.phase === 'go') t = ease(a.p);
  else if (a.phase === 'pour') t = 1;
  else t = 1 - ease(a.p);
  const pose = { x: home.x + (target.x - home.x) * t, y: home.y + (target.y - home.y) * t, ang: target.ang * t };
  pose.lip = { x: pose.x + lipLocal * Math.cos(pose.ang), y: pose.y + lipLocal * Math.sin(pose.ang) };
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
    const nl = lifts[k] + (target - lifts[k]) * 0.3;
    if (Math.abs(nl - target) > 0.002) { lifts[k] = nl; active = true; } else lifts[k] = target;
  }
  // particles
  if (particles.length || sparkles.length) active = true;
  for (const p of particles) {
    p.vy += 0.55; p.x += p.vx; p.y += p.vy;
    if (p.y >= p.floor) p.dead = true;
  }
  particles = particles.filter(p => !p.dead);
  for (const s of sparkles) { s.life -= 0.022; s.x += s.vx; s.y += s.vy; s.vy += 0.05; }
  sparkles = sparkles.filter(s => s.life > 0);
  if (hint || shakes.some(s => s && now - s < 400) || lids.some(l => l > 0 && now - l < 400)) active = true;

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
    drawJar(k, r.x + dx, r.y - lift, r.w, r.h, now, hl);
  }
  if (hint) {
    const r = L[hint.j];
    const bob = Math.sin(now / 180) * 5;
    ctx.fillStyle = 'rgba(255,255,245,0.95)';
    ctx.beginPath();
    const ax = r.x + r.w / 2, ay = r.y - 26 + bob;
    ctx.moveTo(ax - 10, ay - 12); ctx.lineTo(ax + 10, ay - 12); ctx.lineTo(ax, ay); ctx.closePath(); ctx.fill();
  }
  // falling stream
  if (anim && anim.phase === 'pour') {
    const pose = pourPose(anim, now);
    const sy = surfaceY(anim.j);
    const fade = Math.min(1, (1 - anim.p) * 6);
    const sw = JW * 0.16 * Math.min(1, anim.p * 8) * fade;
    if (sw > 0.3) {
      ctx.save();
      ctx.fillStyle = patterns[anim.c];
      ctx.beginPath();
      ctx.moveTo(pose.lip.x - sw / 2, pose.lip.y);
      ctx.lineTo(pose.lip.x + sw / 2, pose.lip.y);
      ctx.lineTo(pose.lip.x + sw * 0.35, sy);
      ctx.lineTo(pose.lip.x - sw * 0.35, sy);
      ctx.closePath(); ctx.fill();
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
  for (let n = 0; n < 7; n++) {
    particles.push({
      x: pose.lip.x + (Math.random() - 0.5) * JW * 0.22,
      y: pose.lip.y + Math.random() * 4,
      vx: (Math.random() - 0.5) * 0.9,
      vy: Math.random() * 1.5,
      s: Math.random() < 0.7 ? 1.6 : 2.4,
      col: shades[(Math.random() * shades.length) | 0],
      floor,
    });
  }
  // splash at the landing point
  if (Math.random() < 0.6) {
    const r = L[anim.j];
    particles.push({ x: r.x + r.w / 2 + (Math.random() - 0.5) * r.w * 0.5, y: floor - 2, vx: (Math.random() - 0.5) * 2.5,
      vy: -1.5 - Math.random() * 2, s: 1.6, col: shades[(Math.random() * 5) | 0], floor: floor + 1 });
  }
}

function burst(k) {
  const r = L[k];
  const cols = ['#fffbe6', '#ffe7a3', shade(PALETTE[S.jars[k][0]], 0.4)];
  for (let n = 0; n < 22; n++) {
    const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
    sparkles.push({ x: r.x + r.w / 2, y: r.y + r.h * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
      s: 4 + Math.random() * 5, life: 1, col: cols[n % 3] });
  }
}

// ---------------------------------------------------------------- moves
function startPour(i, j) {
  const amt = pourAmount(i, j);
  const c = topOf(S.jars[i]);
  busy = true; hint = null;
  anim = { i, j, amt, c, phase: 'go', t0: performance.now(), p: 0,
    dur: { go: 230, pour: 330 + 120 * amt, back: 240 } };
  selected = -1;
  requestRender();
}
function startPourSound() {
  const from = S.jars[anim.j].length / S.cap;
  Sound.pour(anim.dur.pour / 1000, from, from + anim.amt / S.cap);
  vibrate(8);
}
function commitPour(now) {
  const { i, j, amt } = anim;
  S.history.push(JSON.stringify(S.jars));
  if (S.history.length > 300) S.history.shift();
  for (let n = 0; n < amt; n++) S.jars[j].push(S.jars[i].pop());
  S.moves++;
  if (isComplete(S.jars[j], S.cap)) {
    lids[j] = now; burst(j);
    Sound.complete(); vibrate([15, 40, 25]);
  } else Sound.thud();
  saveCurrent();
  updateHud();
}
function afterMove() {
  if (isWon()) {
    setTimeout(onWin, 450);
  } else if (!hasMoves()) {
    toast('No moves left — undo or add a jar');
  }
  requestRender();
}

function onWin() {
  Sound.win(); vibrate([20, 60, 20, 60, 40]);
  for (let k = 0; k < S.jars.length; k++) if (S.jars[k].length) burst(k);
  requestRender();
  let delta = 1;
  if (!S.hints && !S.extraUsed && !S.undos) delta += 0.5;
  delta -= S.hints * 0.3 + (S.extraUsed ? 0.4 : 0) + Math.min(0.3, S.undos * 0.05);
  delta = Math.max(0.25, Math.min(1.5, delta));
  save.rating = Math.round((save.rating + delta) * 100) / 100;
  save.solved++;
  save.level = S.level + 1;
  save.current = null;
  persist();
  document.getElementById('winText').textContent = `Level ${S.level} solved in ${S.moves} moves`;
  const clean = !S.hints && !S.extraUsed && !S.undos;
  document.getElementById('winSub').textContent = clean ? 'Flawless! Difficulty rising faster.' : `Next difficulty: ${Math.floor(save.rating)}`;
  setTimeout(() => { document.getElementById('winOverlay').hidden = false; }, 700);
}

// ---------------------------------------------------------------- input
function hitJar(px, py) {
  for (let k = 0; k < L.length; k++) {
    const r = L[k];
    const lift = lifts[k] * r.w * 0.55;
    const padX = Math.max(8, (r.w * 0.5));
    if (px >= r.x - padX / 2 && px <= r.x + r.w + padX / 2 && py >= r.y - lift - 30 && py <= r.y + r.h + 16) return k;
  }
  return -1;
}
board.addEventListener('pointerdown', e => {
  Sound.init();
  if (busy || !S) return;
  const rect = board.getBoundingClientRect();
  const k = hitJar(e.clientX - rect.left, e.clientY - rect.top);
  if (k < 0) { selected = -1; requestRender(); return; }
  if (selected < 0) {
    if (!S.jars[k].length || isComplete(S.jars[k], S.cap)) { shakes[k] = performance.now(); Sound.buzz(); requestRender(); return; }
    selected = k; Sound.tink(1); vibrate(5);
  } else if (selected === k) {
    selected = -1; Sound.tink(0.85);
  } else if (pourAmount(selected, k)) {
    startPour(selected, k);
  } else {
    shakes[k] = performance.now(); Sound.buzz(); vibrate([10, 30, 10]);
    if (S.jars[k].length && !isComplete(S.jars[k], S.cap)) { selected = k; Sound.tink(1); }
  }
  requestRender();
});

// ---------------------------------------------------------------- HUD & buttons
const $ = id => document.getElementById(id);
function updateHud() {
  $('levelLbl').textContent = `Level ${S.level}`;
  $('diffLbl').textContent = `${diffName(S.d)} · difficulty ${S.d}`;
  $('movesLbl').textContent = S.moves;
  $('undoBtn').disabled = !S.history.length;
  $('jarBtn').disabled = S.extraUsed;
}
let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

$('undoBtn').onclick = () => {
  Sound.init();
  if (busy || !S.history.length) return;
  S.jars = JSON.parse(S.history.pop());
  S.moves = Math.max(0, S.moves - 1); S.undos++;
  lids = S.jars.map(j => (isComplete(j, S.cap) ? -1 : 0));
  selected = -1; hint = null;
  Sound.tink(0.7); saveCurrent(); updateHud(); requestRender();
};
$('restartBtn').onclick = () => {
  Sound.init();
  if (busy) return;
  let jars = JSON.parse(S.initial);
  if (S.extraUsed) jars.push([]);
  S.jars = jars; S.history = []; S.moves = 0;
  resetView(); saveCurrent(); updateHud(); requestRender();
  toast('Restarted');
};
$('hintBtn').onclick = () => {
  Sound.init();
  if (busy) return;
  const sol = solve(S.jars, S.cap, 60000);
  if (!sol || !sol.moves.length) { toast(sol ? 'Already solved!' : 'No solution from here — try undo'); return; }
  const [i, j] = sol.moves[0];
  S.hints++; saveCurrent();
  selected = i; hint = { i, j };
  Sound.tink(1.2);
  requestRender();
};
$('jarBtn').onclick = () => {
  Sound.init();
  if (busy || S.extraUsed) return;
  S.extraUsed = true;
  S.jars.push([]);
  S.history = S.history.map(h => { const a = JSON.parse(h); a.push([]); return JSON.stringify(a); });
  lifts.push(0); shakes.push(0); lids.push(0);
  layout(); saveCurrent(); updateHud(); requestRender();
  Sound.tink(0.9);
};
$('nextBtn').onclick = () => {
  Sound.init();
  $('winOverlay').hidden = true;
  startRound();
};
$('menuBtn').onclick = () => {
  Sound.init();
  $('soundChk').checked = save.sound; $('vibeChk').checked = save.vibe;
  $('stats').innerHTML = `<div><b>${save.solved}</b>solved</div><div><b>${S.level}</b>level</div><div><b>${Math.floor(save.rating)}</b>difficulty</div>`;
  $('menuOverlay').hidden = false;
};
$('closeMenuBtn').onclick = () => { $('menuOverlay').hidden = true; };
$('soundChk').onchange = e => { save.sound = e.target.checked; persist(); };
$('vibeChk').onchange = e => { save.vibe = e.target.checked; persist(); };
$('resetBtn').onclick = () => {
  if (!confirm('Reset all progress? This cannot be undone.')) return;
  const { sound, vibe } = save;
  save = Object.assign({}, defaults, { sound, vibe });
  persist();
  $('menuOverlay').hidden = true;
  startRound();
};

// ---------------------------------------------------------------- boot
function startRound() {
  newRound();
  resetView(); layout(); updateHud(); requestRender();
}
function boot() {
  buildPatterns();
  const cur = save.current;
  if (cur && cur.level === save.level && Array.isArray(cur.jars)) {
    S = cur;
    resetView();
  } else {
    newRound(); resetView();
  }
  resize(); updateHud();
}
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
boot();
