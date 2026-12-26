/* The two canvases: sand textures, background and where each jar goes. */
'use strict';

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

// Calm desert at dusk: dark, cool and low-saturation so every sand colour stands out.
function drawBackground() {
  const br = bg.getBoundingClientRect();
  const w = Math.max(br.width, window.innerWidth), h = Math.max(br.height, window.innerHeight);
  bg.width = w * DPR; bg.height = h * DPR;
  const g = bg.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#101823'); sky.addColorStop(0.55, '#1a2635'); sky.addColorStop(1, '#202c3b');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const rnd = mulberry32(42);
  // stars
  for (let i = 0; i < w * h / 5000; i++) {
    g.globalAlpha = 0.15 + rnd() * 0.45;
    g.fillStyle = '#e8eef7';
    g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.6, rnd() * 1.1 + 0.3, 0, 6.283); g.fill();
  }
  g.globalAlpha = 1;
  // soft moon glow
  const mx = w * 0.8, my = h * 0.13, mr = Math.min(w, h) * 0.05;
  const glow = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 6);
  glow.addColorStop(0, 'rgba(230,220,200,0.20)'); glow.addColorStop(1, 'rgba(230,220,200,0)');
  g.fillStyle = glow; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(240,232,215,0.85)';
  g.beginPath(); g.arc(mx, my, mr, 0, 6.283); g.fill();
  // dunes with a faint warm rim of last light
  const dunes = [
    { y: 0.66, a: 0.05, f: 1.3, c1: '#1d2a38', c2: '#18232f' },
    { y: 0.77, a: 0.06, f: 0.9, c1: '#18222e', c2: '#131b25' },
    { y: 0.88, a: 0.04, f: 1.7, c1: '#121a23', c2: '#0e141b' },
  ];
  dunes.forEach((d, i) => {
    const pts = [];
    for (let x = 0; x <= w; x += 8) pts.push([x, h * d.y + Math.sin(x / w * Math.PI * d.f + i * 2) * h * d.a + Math.sin(x / w * 9 + i) * h * 0.006]);
    g.beginPath(); g.moveTo(0, h);
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.lineTo(w, h); g.closePath();
    const gr = g.createLinearGradient(0, h * (d.y - d.a), 0, h);
    gr.addColorStop(0, d.c1); gr.addColorStop(1, d.c2);
    g.fillStyle = gr; g.fill();
    g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = 'rgba(214,160,110,0.16)'; g.lineWidth = 1.5; g.stroke();
  });
  // fine grain
  g.globalAlpha = 0.05;
  for (let i = 0; i < w * h / 60; i++) { g.fillStyle = rnd() < 0.5 ? '#fff' : '#000'; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- layout
let L = []; // per jar: { x, y, w, h }
let JW = 40, UH = 30, JH = 160; // an ordinary jar's width, layer height and height
const NECK = 0.62; // height of a jar's neck and shoulders, as a share of its width
// The big jar stands on the left across the first two rows, so its layers are as high as any
// other jar's. BIG_W is its width in ordinary jars, where there is room.
const BIG_W = 1.25;
function layout() {
  const n = S.jars.length, cap = S.cap, big = S.big ? S.big.k : -1, places = n + (S.big ? 1 : 0);
  let rows = places <= 5 ? 1 : places <= 12 ? 2 : 3;
  if (W > H * 1.3 && n <= 9) rows = 1;
  if (S.big) rows = Math.max(2, rows);
  const perRow = Math.ceil(places / rows);
  const cellW = (W - 16) / perRow;
  let w = Math.min(76, cellW * 0.7);
  const rowAvail = (H - 20) / rows;
  const lift = () => w * 0.55;
  let u = Math.min(w * 0.85, (rowAvail * 0.9 - w * 0.75 - lift()) / cap);
  if (u < w * 0.6) w = Math.max(24, u / 0.6);
  if (u < 10) { w = Math.min(w, rowAvail * 0.9 / (cap * 0.6 + 0.75 + 0.55)); u = w * 0.6; } // a very low board, such as a phone on its side
  JW = w; UH = u; JH = w * NECK + cap * u + 3;
  const rowH = JH + lift() + 18;
  const top = (H - rows * rowH) / 2 + lift() + 6;
  const cw = Math.min(cellW, w * 1.75);
  // Jars in a row stand on the same line, whatever their height.
  const place = (k, r, x, jw) => {
    const h = jw * (k === S.broken ? BREAK : NECK) + capOf(k) * u + 3;
    L[k] = { x: x + (cw - jw) / 2, y: top + r * rowH + JH - h, w: jw, h };
  };
  L = [];
  const rest = S.jars.map((j, k) => k).filter(k => k !== big);
  for (let r = 0; r < rows; r++) {
    const beside = S.big && r < 2 ? 1 : 0, row = rest.splice(0, perRow - beside);
    const startX = (W - cw * (row.length - beside)) / 2;
    row.forEach((k, c) => place(k, r, startX + cw * c, w));
  }
  if (S.big) place(big, 1, (W - cw * perRow) / 2, Math.min(w * BIG_W, cw * 0.95));
}

function resize() {
  if (typeof placePad === 'function') placePad();
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  const r = board.getBoundingClientRect();
  W = r.width; H = r.height;
  board.width = Math.round(W * DPR); board.height = Math.round(H * DPR);
  drawBackground();
  if (S) layout();
  requestRender();
}
