/* Sand Sort — offline PWA sand sorting puzzle. */
'use strict';

// ---------------------------------------------------------------- palette
// Calm, colour-blind safe palette, chosen by measurement: every pair of colours stays at
// least 15.6 CIEDE2000 apart for normal vision AND simulated protanopia, deuteranopia
// and tritanopia (Machado 2009), with saturation capped for a calm look and every
// colour clearly visible on the dark background. Ordered so each level's colours are
// as distinct as possible: the first 3 are >= 37 apart, the first 4 >= 33.
const PALETTE = [
  '#882f07', // rust
  '#b8befe', // periwinkle
  '#dbb64c', // ochre
  '#4459a9', // denim
  '#b47308', // amber
  '#7d82d9', // lavender blue
  '#b5fbf5', // ice
  '#52b0ab', // teal
  '#6f5c51', // umber
  '#e5f3be', // pale lime
  '#a0a27e', // sage
  '#716f82', // dusk grey
];
// Optional symbols drawn on each layer (menu → Colour-blind symbols).
const SYMBOLS = ['circle', 'triangle', 'square', 'diamond', 'plus', 'ring', 'star', 'cross', 'hex', 'dots', 'chevron', 'bar'];

// Sand-art bottle shapes. f(t) = half-width (fraction of max) of the body from
// bottom (t=0) to top (t=1); neck = neck width as a fraction of the bottle width.
const SHAPES = {
  tube:      { neck: 0.66, f: () => 0.82 },
  flask:     { neck: 0.5,  f: t => 1 - 0.45 * t * t },
  urn:       { neck: 0.52, f: t => 0.78 + 0.22 * Math.sin(t * Math.PI * 2 - Math.PI / 2) },
  hourglass: { neck: 0.56, f: t => 0.64 + 0.36 * Math.abs(Math.cos(Math.PI * t)) },
  onion:     { neck: 0.46, f: t => Math.max(0.55, 0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.25))) },
  gourd:     { neck: 0.5,  f: t => 0.79 + 0.21 * Math.cos(t * Math.PI * 3) },
};
const SHAPE_NAMES = Object.keys(SHAPES);
function shapeFor(level) {
  const r = mulberry32(level * 131 + 5)();
  let i = Math.floor(r * SHAPE_NAMES.length);
  if (level > 1 && i === Math.floor(mulberry32((level - 1) * 131 + 5)() * SHAPE_NAMES.length)) i = (i + 1) % SHAPE_NAMES.length;
  return SHAPE_NAMES[i];
}

// ---------------------------------------------------------------- storage
const STORE_KEY = 'sandsort.v1';
const defaults = { level: 1, attempt: 0, rating: 1, solved: 0, sfx: true, celebrate: true, volume: 80, limit: { kind: 'off', n: 0, per: 'day' }, plays: [], vibe: true, symbols: false, current: null };
let save = Object.assign({}, defaults);
try { Object.assign(save, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* ignore */ }
// Older saves had one 'sound' switch: carry it over to both new switches.
if ('sound' in save) { if (save.sound === false) { save.sfx = false; save.celebrate = false; } delete save.sound; }
save.daily = Object.assign({ done: '', skipped: '', streak: 0, round: null }, save.daily);
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- analytics
// Cookieless Plausible events. No seeds, layouts or device details are sent.
function track(name, props) {
  try { if (window.plausible) window.plausible(name, props ? { props } : undefined); } catch (e) { /* ignore */ }
}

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
// There is no upper limit: past difficulty ~80 every round uses the top settings
// (12 colours, 6-unit bottles, hardest layout of the candidates) and levels keep coming.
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

// ---------------------------------------------------------------- generator
function generate(level, score, seed) {
  const p = paramsFor(score);
  const used = seed != null ? seed : level * 7919 + p.d * 104729 + 17;
  const rnd = mulberry32(used);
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
    return generate(level + 1000, Math.max(1, score - 3), seed != null ? seed + 1000 : undefined);
  }
  candidates.sort((a, b) => a.metric - b.metric);
  const pick = candidates[Math.round(p.hardness * (candidates.length - 1))];
  return { jars: pick.jars, cap: p.cap, d: p.d, seed: used };
}

// ---------------------------------------------------------------- game state
let S = null; // { level, d, cap, jars, history, moves, extraUsed, hints, undos }

function newRound() {
  // Each further puzzle on the same level gets its own seed (kept to 32 bits for friend links).
  const n = save.attempt || 0;
  const seed = n ? (save.level * 7919 + paramsFor(save.rating).d * 104729 + 17 + n * 15485863) >>> 0 : undefined;
  const g = generate(save.level, save.rating, seed);
  S = { level: save.level, seed: g.seed, d: g.d, cap: g.cap, shape: shapeFor(save.level), jars: g.jars, initial: JSON.stringify(g.jars),
        history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: null, parExact: false, elapsed: 0 };
  tStart = performance.now();
  saveCurrent();
  requestPar();
}
// The same puzzle from the start, with pours and help cleared. `passed` marks a round
// whose level is already passed, so repeating it for a perfect score can't lose the pass.
function freshCopy(r, passed) {
  return { level: r.level, seed: r.seed, d: r.d, cap: r.cap, shape: r.shape, jars: JSON.parse(r.initial), initial: r.initial,
           history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: r.par, parExact: r.parExact, parMoves: r.parMoves, elapsed: 0, passed };
}
function saveCurrent() {
  if (S && !S.won && !document.hidden) { S.elapsed = playTime(); tStart = performance.now(); }
  stash();
}
// The level round and the daily challenge are stored separately, so either can be paused.
function stash() { if (S && S.daily) save.daily.round = S; else if (S && S.friend) save.friendRound = S; else save.current = S; persist(); }
// Daily and friend challenges are side rounds: they never move your level or rating.
const sideRound = () => !!(S && (S.daily || S.friend));

// ---------------------------------------------------------------- timer
let tStart = performance.now();
function playTime() {
  if (!S) return 0;
  if (S.won || document.hidden) return S.elapsed || 0;
  return (S.elapsed || 0) + (performance.now() - tStart);
}
function fmtTime(ms) {
  const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
}

// ---------------------------------------------------------------- par (worker)
let parWorker = null;
try {
  parWorker = new Worker('par-worker.js');
  parWorker.onmessage = e => (e.data.type === 'closest' ? onClosest(e.data) : onPar(e.data));
  parWorker.onerror = () => { parWorker = null; requestPar(); }; // work it out here instead
} catch (e) { parWorker = null; }
const roundId = () => S.level + ':' + S.initial;
function requestPar() {
  if (!S || S.par != null) return;
  const msg = { id: roundId(), jars: JSON.parse(S.initial), cap: S.cap };
  if (parWorker) parWorker.postMessage(msg);
  else setTimeout(() => onPar(Object.assign({ id: msg.id }, computePar(msg.jars, msg.cap))), 50);
}
function onPar(r) {
  if (!S || r.id !== roundId()) return;
  if (r.par == null) S.parUnknown = true;
  else { S.par = r.par; S.parExact = r.exact; S.parMoves = r.moves; }
  if (!S.won) stash();
  updateHud();
  // Par can arrive after the win: only then is it known whether the level is passed.
  if (S.won && lastWin) { settleLevel(); renderWin(); updateLock(); }
}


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
  let ctx = null, master = null, verb = null;
  // Buffers are made once and reused if the audio context has to be rebuilt.
  let pinkBuf = null, grainBuf = null, irBuf = null;
  function makeBuffers(sr) {
    if (pinkBuf && pinkBuf.sampleRate === sr) return;
    const mk = (ch, len) => new AudioBuffer({ numberOfChannels: ch, length: len, sampleRate: sr });
    irBuf = mk(2, Math.floor(sr * 1.6));
    for (let ch = 0; ch < 2; ch++) {
      const d = irBuf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.5) * 0.4;
    }
    pinkBuf = mk(2, sr * 3);
    for (let ch = 0; ch < 2; ch++) {
      const d = pinkBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    grainBuf = mk(2, sr * 2);
    for (let ch = 0; ch < 2; ch++) {
      const d = grainBuf.getChannelData(ch);
      for (let g = 0; g < 1200; g++) {
        const pos = Math.floor(Math.random() * d.length);
        const amp = 0.15 + Math.pow(Math.random(), 2) * 0.5;
        const decay = 6 + Math.random() * 18;
        for (let i = 0; i < decay * 5 && pos + i < d.length; i++) d[pos + i] += amp * Math.exp(-i / decay) * (Math.random() * 2 - 1);
      }
    }
  }
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    makeBuffers(ctx.sampleRate);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 2.5;
    comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = volGain(); master.connect(comp);
    verb = ctx.createConvolver(); verb.buffer = irBuf;
    const wet = ctx.createGain(); wet.gain.value = 0.1;
    verb.connect(wet); wet.connect(comp);
  }
  // Volume slider: 100 = loudest; each step is 0.4 dB, so 80 (default) = -8 dB.
  const volGain = () => 0.68 * Math.pow(10, ((save.volume ?? 80) - 100) * 0.4 / 20);
  function setVolume() { if (master && ctx) master.gain.setTargetAtTime(volGain(), ctx.currentTime, 0.02); }
  function unlock() {
    // A silent buffer played inside a user gesture starts audio on iOS.
    try { const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); b.connect(ctx.destination); b.start(0); } catch (e) { /* ignore */ }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function init() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    if (!ctx || ctx.state === 'closed') build();
    if (ctx) unlock();
  }
  // iOS suspends or breaks the audio context while the app is in the background.
  // Throw it away; the next touch builds a fresh one.
  function reset() {
    if (ctx) { try { ctx.close().catch(() => {}); } catch (e) { /* ignore */ } }
    ctx = null;
  }
  const on = (kind = 'sfx') => {
    if (!ctx || !(kind === 'celebrate' ? save.celebrate : save.sfx)) return false;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return true;
  };
  function out(node, dry = 1, wet = 1) {
    const d = ctx.createGain(); d.gain.value = dry; node.connect(d); d.connect(master);
    const w = ctx.createGain(); w.gain.value = wet; node.connect(w); w.connect(verb);
  }
  function env(g, t, end, peak, attack, release) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, Math.max(t + attack, end - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, end + release);
  }
  function lfo(freq, depth, param, t, stop) {
    const o = ctx.createOscillator(); o.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = depth;
    o.connect(g); g.connect(param); o.start(t); o.stop(stop);
  }
  // Smooth swell: eases in over the first ~35% and out over the last ~40%, then a soft tail.
  function swell(param, t, dur, peak) {
    const n = 96, curve = new Float32Array(n);
    const ss = x => x * x * (3 - 2 * x);
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1);
      curve[i] = Math.max(0.00001, peak * ss(Math.min(1, x / 0.35)) * ss(Math.min(1, (1 - x) / 0.4)));
    }
    param.value = 0.00001;
    param.setValueCurveAtTime(curve, t, dur);
  }
  // Trickling sand: a stream of tiny individual grain ticks over a faint hiss.
  function pour(duration, fillFrom, fillTo) {
    if (!on()) return;
    const t = ctx.currentTime + 0.02, dur = duration + 0.5, stop = t + dur + 0.1;
    // grains
    const gs = ctx.createBufferSource(); gs.buffer = grainBuf; gs.loop = true;
    gs.playbackRate.value = 0.9 + Math.random() * 0.1;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(3200 - fillFrom * 600, t);
    bp.frequency.linearRampToValueAtTime(2900 - fillTo * 700, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
    const gg = ctx.createGain(); swell(gg.gain, t, dur, 0.18);
    gs.connect(bp); bp.connect(lp); lp.connect(gg); out(gg, 1, 0.35);
    gs.start(t, Math.random()); gs.stop(stop);
    // faint airy hiss underneath
    const hs = ctx.createBufferSource(); hs.buffer = pinkBuf; hs.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2400; hp.Q.value = 0.4;
    const hg = ctx.createGain(); swell(hg.gain, t, dur, 0.012);
    hs.connect(hp); hp.connect(hg); out(hg, 1, 0.3);
    hs.start(t, Math.random() * 2); hs.stop(stop);
  }
  // One struck partial with its own decay.
  function partial(freq, when, decay, vol, wet = 0.6) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g); out(g, 1, wet); o.start(t); o.stop(t + decay + 0.05);
  }
  // One soft, muffled struck partial.
  function softPartial(freq, decay, vol, cutoff, wet) {
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.frequency.value = freq;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(f); f.connect(g); out(g, 1, wet); o.start(t); o.stop(t + decay + 0.05);
  }
  function contact(vol, cutoff) {
    const t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = pinkBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f); f.connect(g); g.connect(master);
    n.start(t, Math.random() * 2); n.stop(t + 0.07);
  }
  // Calm, dull glass tap (fingertip on a sand-filled bottle). Fuller = a touch lower.
  function tap(fill = 0.5, vol = 1) {
    if (!on()) return;
    const f0 = (980 + (1 - fill) * 260) * (0.98 + Math.random() * 0.04);
    contact(0.21 * vol, 1100);
    softPartial(f0, 0.32, 0.092 * vol, 1800, 0.45);
    softPartial(f0 * 2.7, 0.12, 0.017 * vol, 1800, 0.3);
  }
  // Dull, hollow knock: an empty bottle (or one that won't take the sand). Pitched
  // high enough for a phone speaker to reproduce, but muffled so it stays dull.
  function knock() {
    if (!on()) return;
    const f0 = 640 * (0.97 + Math.random() * 0.06);
    contact(0.6, 1500);
    softPartial(f0, 0.17, 0.26, 2000, 0.2);
    softPartial(f0 * 2.25, 0.08, 0.1, 2000, 0.15);
  }
  // A cork pushed into the neck: a short squeak of cork on glass, then a soft pop
  // as it seats (timed to the lid landing). Mid-range so a phone speaker plays it.
  function cork(delay = 0) {
    if (!on()) return;
    const t = ctx.currentTime + delay;
    const sq = ctx.createOscillator(); sq.type = 'sawtooth';
    sq.frequency.setValueAtTime(800, t); sq.frequency.linearRampToValueAtTime(1150, t + 0.12);
    const sbp = ctx.createBiquadFilter(); sbp.type = 'bandpass'; sbp.frequency.value = 1700; sbp.Q.value = 4;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    sq.connect(sbp); sbp.connect(sg); sg.connect(master); sq.start(t); sq.stop(t + 0.15);
    const tp = t + 0.13;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(1250, tp); o.frequency.exponentialRampToValueAtTime(520, tp + 0.06);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, tp); og.gain.exponentialRampToValueAtTime(0.45, tp + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, tp + 0.09);
    o.connect(og); out(og, 1, 0.3); o.start(tp); o.stop(tp + 0.12);
    const n = ctx.createBufferSource(); n.buffer = pinkBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, tp); ng.gain.exponentialRampToValueAtTime(0.8, tp + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0001, tp + 0.045);
    n.connect(f); f.connect(ng); ng.connect(master); n.start(tp, Math.random() * 2); n.stop(tp + 0.06);
  }
  // Level complete: a quiet, slowly swelling chord (no bright arpeggio).
  function win() {
    if (!on('celebrate')) return;
    const t0 = ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
      const t = t0 + i * 0.22;
      const o = ctx.createOscillator(); o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      o.connect(g); out(g, 1, 0.6); o.start(t); o.stop(t + 3.3);
    });
  }
  // Per-sound loudness, set by measuring rendered peaks: taps/knock/cork peak around
  // -12..-14 dBFS, sand around -16, and the chime ~8 dB below the knock (it sustains, so it sounds louder than its peak).
  const LEVEL = { tap: 3.9, knock: 3.6, cork: 0.85, pour: 3.2, win: 2.1 };
  // Route everything a sound creates through its own gain stage.
  function bus(level, fn) {
    const m = master, v = verb;
    const gm = ctx.createGain(); gm.gain.value = level; gm.connect(m);
    const gv = ctx.createGain(); gv.gain.value = level; gv.connect(v);
    master = gm; verb = gv;
    try { fn(); } finally { master = m; verb = v; }
  }
  const wrap = (name, fn) => (...a) => { if (ctx) bus(LEVEL[name], () => fn(...a)); };
  return { init, reset, LEVEL, setVolume, pour: wrap('pour', pour), tap: wrap('tap', tap), knock: wrap('knock', knock), cork: wrap('cork', cork), win: wrap('win', win) };
})();
// Haptics. Android: Vibration API.
// iOS has no Vibration API. iOS plays its own haptic when the user toggles a switch
// control, and since iOS 26.5 only a real user tap does it (a scripted click no
// longer works). So an invisible switch covers the board: the player's own tap
// flips it, and taps that shouldn't buzz cancel the flip.
let tickPending = false;
function vibrate(p, fromTap = false) {
  if (!save.vibe) return;
  if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } return; }
  if (fromTap) tickPending = true;
}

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
let L = []; // per jar: { x, y, w, h, u }
let JW = 40, UH = 30, JH = 160, NECKH = 25;
function layout() {
  const n = S.jars.length, cap = S.cap;
  let rows = n <= 5 ? 1 : n <= 12 ? 2 : 3;
  if (W > H * 1.3 && n <= 9) rows = 1;
  const perRow = Math.ceil(n / rows);
  const cellW = (W - 16) / perRow;
  let w = Math.min(76, cellW * 0.7);
  const rowAvail = (H - 20) / rows;
  const lift = () => w * 0.55;
  let u = Math.min(w * 0.85, (rowAvail * 0.9 - w * 0.75 - lift()) / cap);
  if (u < w * 0.6) w = Math.max(24, u / 0.6);
  JW = w; UH = u; NECKH = w * 0.62; JH = NECKH + cap * u + 3;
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
  if (typeof placePad === 'function') placePad();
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
    ctx.strokeStyle = shade(PALETTE[seg.c], 0.3);
    ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2;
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
  ctx.restore();
}

// Position of the source jar during a pour, in world coords.
function pourPose(a, now) {
  const src = L[a.i], dst = L[a.j];
  const home = { x: src.x + src.w / 2, y: src.y - lifts[a.i] * src.w * 0.55, ang: 0 };
  const side = dst.x + dst.w / 2 < W / 2 ? 1 : -1; // body extends towards the roomier side
  const ang = -side * (Math.PI / 2 + 0.22);
  const lipLocal = -side * src.w * (SHAPES[S.shape] || SHAPES.tube).neck / 2; // lip that ends lowest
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
  if (marks.length || hint || shakes.some(s => s && now - s < 400) || lids.some(l => l > 0 && now - l < 700)) active = true;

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
  for (let n = 0; n < 22; n++) {
    const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
    sparkles.push({ x: r.x + r.w / 2, y: r.y + r.h * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
      s: 4 + Math.random() * 5, life: 1, col: cols[n % 3] });
  }
}

// ---------------------------------------------------------------- moves
function startPour(i, j, speed = 1) {
  const amt = pourAmount(i, j);
  const c = topOf(S.jars[i]);
  busy = true; hint = null;
  anim = { i, j, amt, c, phase: 'go', t0: performance.now(), p: 0,
    dur: { go: 480 * speed, pour: (750 + 260 * amt) * speed, back: 460 * speed } };
  selected = -1;
  requestRender();
}
function startPourSound() {
  const from = S.jars[anim.j].length / S.cap;
  Sound.pour(anim.dur.pour / 1000, from, from + anim.amt / S.cap);
}
function commitPour(now) {
  const { i, j, amt } = anim;
  if (replay) {
    for (let n = 0; n < amt; n++) S.jars[j].push(S.jars[i].pop());
    if (isComplete(S.jars[j], S.cap)) { lids[j] = now; burst(j); Sound.cork(0.38); }
    replay.idx++; updateReplayBar();
    return;
  }
  S.history.push(JSON.stringify(S.jars));
  (S.log || (S.log = [])).push([i, j]);
  if (S.history.length > 300) S.history.shift();
  for (let n = 0; n < amt; n++) S.jars[j].push(S.jars[i].pop());
  S.moves++;
  if (isComplete(S.jars[j], S.cap)) {
    lids[j] = now; burst(j);
    Sound.cork(0.38); vibrate(15);
  }
  saveCurrent();
  updateHud();
}
function afterMove() {
  if (replay) { replayStep(); return; }
  if (S.won) { requestRender(); return; }
  if (isWon()) {
    setTimeout(onWin, 450);
  } else if (!hasMoves()) {
    toast('No moves left — undo or add a jar');
  }
  requestRender();
}

// Help costs points in scores you compare or share: each undo +1, each hint +3, the
// extra jar +5. Score = pours + penalty; par and friend challenges use the score.
const PENALTY = { undo: 1, hint: 3, jar: 5 };
const penaltyOf = r => (r.undos || 0) * PENALTY.undo + (r.hints || 0) * PENALTY.hint + (r.extraUsed ? PENALTY.jar : 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function aidsText(w) {
  const a = [];
  if (w.hints) a.push(plural(w.hints, 'hint'));
  if (w.undos) a.push(plural(w.undos, 'undo'));
  if (w.extraUsed) a.push('extra jar');
  return a.join(', ');
}
// "14 pours" or "18 (14 pours +4 for 1 hint, 1 undo)"
const scoreText = w => (w.pen ? `${w.score} (${w.moves} pours +${w.pen} for ${aidsText(w)})` : `${w.moves} pours`);
// A level is passed, and the next one opens, when the score is close enough to par:
// within PASS.min pours, or PASS.share of par on longer rounds. A best guess for now;
// tune it with the 'over par' values of the 'Level reached' and 'Level not passed' events.
const PASS = { min: 5, share: 0.25 };
const passMargin = par => Math.max(PASS.min, Math.ceil(par * PASS.share));
const PRAISE = ['Perfect pour!', 'Not a grain wasted!', 'Sand master!', 'Flawless flow!', 'Pure zen!'];
function onWin() {
  S.elapsed = playTime(); S.won = true;
  const perfect = S.par != null && S.moves + penaltyOf(S) <= S.par;
  Sound.win(); vibrate(20);
  for (let k = 0; k < S.jars.length; k++) if (S.jars[k].length) { burst(k); if (perfect) burst(k); }
  requestRender();
  // The daily challenge doesn't count towards the play limit.
  if (!S.daily) save.plays = (save.plays || []).map(x => (typeof x === 'number' ? { t: x, ms: 0 } : x))
    .filter(x => x.t > Date.now() - 2 * 86400000).concat({ t: Date.now(), ms: Math.round(S.elapsed) });
  if (sideRound()) {
    save.solved++;
    if (perfect) save.perfect = (save.perfect || 0) + 1;
  }
  if (S.daily) {
    // The daily challenge doesn't move the level or the difficulty rating.
    save.daily.streak = save.daily.done === dayShift(S.daily, -1) ? (save.daily.streak || 0) + 1 : 1;
    save.daily.done = S.daily; save.daily.round = null;
  } else if (S.friend) {
    save.friendRound = null;
  }
  persist();
  const result = resultProps(perfect);
  if (S.daily) track('Daily challenge complete', Object.assign({ streak: save.daily.streak }, result));
  else if (S.friend) track('Friend challenge complete', Object.assign({ result: !S.friend.m ? 'no score' : result.score < S.friend.m ? 'beat' : result.score === S.friend.m ? 'tied' : 'lost' }, result));
  if (!S.daily && limitReached()) track('Play limit reached', { kind: save.limit.kind, amount: save.limit.n, per: save.limit.per });
  lastWin = { level: S.level, daily: S.daily, friend: S.friend, seed: seedOf(S), streak: S.daily ? save.daily.streak : 0, moves: S.moves, pen: penaltyOf(S), score: S.moves + penaltyOf(S), hints: S.hints, undos: S.undos, extraUsed: S.extraUsed, d: S.d, time: S.elapsed, clean: !S.hints && !S.extraUsed && !S.undos,
              praise: PRAISE[Math.floor(Math.random() * PRAISE.length)] };
  settleLevel();
  renderWin();
  setTimeout(() => { document.getElementById('winOverlay').hidden = false; updateLock(); }, 700);
}
// Time is whole minutes to keep the values few.
const resultProps = perfect => ({ pours: S.moves, score: S.moves + penaltyOf(S), hints: S.hints, undos: S.undos, 'extra jar': S.extraUsed ? 'yes' : 'no',
  perfect: perfect ? 'yes' : 'no', time: `${Math.floor(S.elapsed / 60000)} min` });
// Decides once, as soon as par is known, whether the level just solved is passed:
// moves on to the next level, or stays on this one for another go.
function settleLevel() {
  if (sideRound() || lastWin.passed != null) return;
  if (S.par == null && !S.parUnknown) return; // still working out par
  // If par can't be worked out there is nothing to measure against, so let it pass.
  const over = S.par == null ? null : Math.max(0, lastWin.score - S.par);
  const perfect = over === 0;
  const props = Object.assign(over == null ? {} : { 'over par': over }, resultProps(perfect));
  lastWin.passed = S.passed || over == null || over <= passMargin(S.par);
  if (perfect) save.perfect = (save.perfect || 0) + 1;
  if (S.passed) save.current = null; // a repeat: the level and rating have already moved on
  else if (lastWin.passed) {
    let delta = 1;
    if (!S.hints && !S.extraUsed && !S.undos) delta += 0.5;
    if (perfect) delta += 0.25;
    delta -= S.hints * 0.3 + (S.extraUsed ? 0.4 : 0) + Math.min(0.3, S.undos * 0.05);
    delta = Math.max(0.25, Math.min(1.75, delta));
    save.rating = Math.round((save.rating + delta) * 100) / 100;
    save.level = S.level + 1; save.attempt = 0;
    save.solved++;
    save.current = null;
    track('Level reached', Object.assign({ level: save.level, difficulty: Math.floor(save.rating) }, props));
  } else {
    save.current = freshCopy(S, false);
    track('Level not passed', Object.assign({ level: S.level, difficulty: S.d }, props));
  }
  persist();
}
// Par result for the last win: { perfect, over, par } (par may still be computing).
function parResult() {
  if (!lastWin) return null;
  const par = S && S.level === lastWin.level ? S.par : lastWin.par;
  if (par == null) return { par: null };
  lastWin.par = par;
  return { par, perfect: lastWin.score <= par, over: Math.max(0, lastWin.score - par) };
}
function renderWin() {
  if (!lastWin) return;
  const pr = parResult();
  document.getElementById('winText').textContent = `${roundName(lastWin)} · ${scoreText(lastWin)} · ${fmtTime(lastWin.time)}`;
  let sub;
  if (!pr.par) sub = S && S.parUnknown ? 'Par could not be worked out for this one.' : 'Working out par…';
  else if (lastWin.passed === false) sub = `+${pr.over} over par (par ${pr.par}). Get within ${passMargin(pr.par)} of par to move on.`;
  else if (pr.perfect) sub = `✨ ${lastWin.praise} Minimum pours — par ${pr.par}.`;
  else sub = `+${pr.over} over par (par ${pr.par})`;
  if (pr.par && !pr.perfect && lastWin.clean && lastWin.passed !== false) sub += ' · no hints or undos!';
  const f = lastWin.friend;
  if (f && f.m) {
    const vs = lastWin.score < f.m ? `You beat your friend: ${lastWin.score} vs their ${f.m}!`
      : lastWin.score > f.m ? `Your friend scored ${f.m} — so close.`
      : lastWin.time < f.t * 1000 ? `Same score as your friend (${f.m}), and faster!` : `Tied with your friend on ${f.m}.`;
    sub = vs + ' ' + sub;
  }
  if (lastWin.daily && lastWin.streak > 1) sub += ` · 🔥 ${lastWin.streak}-day streak`;
  document.getElementById('winSub').textContent = sub;
  document.querySelector('#winOverlay h2').textContent = pr.par && pr.perfect ? 'Perfect!' : lastWin.passed === false ? 'Not quite!' : 'Sorted!';
  document.getElementById('parBtn').hidden = !(pr.par && !pr.perfect && S && S.level === lastWin.level);
}

// ---------------------------------------------------------------- compare with par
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
  const msg = { id: roundId(), type: 'closest', jars: JSON.parse(S.initial), cap: S.cap, log: S.log || [] };
  if (parWorker) parWorker.postMessage(msg);
  else setTimeout(() => onClosest({ id: msg.id, result: closestPar(msg.jars, msg.cap, msg.log) }), 30);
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

// ---------------------------------------------------------------- share
let lastWin = null;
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
// A shared level carries its puzzle in the link (level, difficulty, seed) plus the
// sharer's pours and time, so friends get the identical puzzle and a score to beat.
// The daily challenge link carries nothing: everyone already has today's puzzle.
function challengeUrl(w) {
  if (w.daily) return shareUrl();
  return `${shareUrl()}?p=${w.level}-${w.d}-${w.seed}&m=${w.score}${w.pen ? '&x=' + w.pen : ''}&t=${Math.round(w.time / 1000)}`;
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
const fillOf = k => S.jars[k].length / S.cap;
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
    if (isComplete(S.jars[k], S.cap)) { Sound.tap(1, 0.7); vibrate(8, true); shakes[k] = performance.now(); requestRender(); return; }
    selected = k; Sound.tap(fillOf(k)); vibrate(8, true);
  } else if (selected === k) {
    selected = -1; Sound.tap(fillOf(k), 0.55); vibrate(6, true);
  } else if (pourAmount(selected, k)) {
    startPour(selected, k);
  } else {
    shakes[k] = performance.now(); Sound.knock(); vibrate([10, 30, 10], true);
    if (S.jars[k].length && !isComplete(S.jars[k], S.cap)) { selected = k; }
  }
  requestRender();
});

// ---------------------------------------------------------------- HUD & buttons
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
setInterval(() => { if (S && !S.won) $('timeLbl').textContent = fmtTime(playTime()); }, 500);
let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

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
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeConfirm(false); });
// Leaving the app or opening a friend link cancels, so the daily, lock and friend overlays never stack on it.
document.addEventListener('visibilitychange', () => { if (document.hidden) closeConfirm(false); });
window.addEventListener('popstate', () => closeConfirm(false));

// Finish the pour in progress at once, so a button tapped during it isn't ignored.
function finishPour() {
  if (!anim || replay) return;
  if (anim.phase !== 'back') commitPour(performance.now());
  anim = null; busy = false; afterMove();
}
$('undoBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || !S.history.length || isWon()) return; // a winning pour stands: the win screen is on its way
  S.jars = JSON.parse(S.history.pop());
  if (S.log) S.log.pop();
  S.moves = Math.max(0, S.moves - 1); S.undos++;
  lids = S.jars.map(j => (isComplete(j, S.cap) ? -1 : 0));
  selected = -1; hint = null;
  Sound.tap(0.3, 0.6); saveCurrent(); updateHud(); requestRender(); trackHelp('undo');
  toast(`Undo · +${PENALTY.undo} to your score`);
};
$('restartBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || isWon()) return;
  if (!S.moves) { restartPuzzle(); return; } // nothing to lose
  const pen = penaltyOf(S);
  askConfirm('Restart puzzle?', `This clears your ${plural(S.moves, 'pour')}. ` + (pen ? `The +${pen} for help you've used stays, and the clock keeps running.` : 'The clock keeps running.'), 'Restart', restartPuzzle);
};
function restartPuzzle() {
  let jars = JSON.parse(S.initial);
  if (S.extraUsed) jars.push([]);
  S.jars = jars; S.history = []; S.log = []; S.moves = 0;
  resetView(); saveCurrent(); updateHud(); requestRender();
  toast('Restarted');
}
$('hintBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || isWon()) return;
  const sol = hintPath(S.jars, S.cap);
  if (!sol || !sol.moves.length) { toast(sol ? 'Already solved!' : 'No solution from here — try undo'); return; }
  const [i, j] = sol.moves[0];
  S.hints++; saveCurrent(); updateHud(); trackHelp('hint'); toast(`Hint · +${PENALTY.hint} to your score`);
  selected = i; hint = { i, j };
  Sound.tap(0.2, 0.8);
  requestRender();
};
$('jarBtn').onclick = () => {
  Sound.init();
  finishPour();
  if (busy || S.extraUsed || isWon()) return;
  askConfirm('Add an extra jar?', `You get one empty jar, but it adds +${PENALTY.jar} to your score. It can't be taken back, even by restarting.`, `Add jar (+${PENALTY.jar})`, addJar);
};
function addJar() {
  S.extraUsed = true;
  S.jars.push([]);
  S.history = S.history.map(h => { const a = JSON.parse(h); a.push([]); return JSON.stringify(a); });
  lifts.push(0); shakes.push(0); lids.push(0);
  layout(); saveCurrent(); updateHud(); requestRender();
  Sound.knock(); trackHelp('extra jar'); toast(`Extra jar · +${PENALTY.jar} to your score`);
}
const trackHelp = type => track('Help used', { type, round: S.daily ? 'daily' : S.friend ? 'friend' : 'level' });
$('shareBtn').onclick = () => { Sound.init(); Sound.tap(0.2, 0.7); shareResult(); };
$('parBtn').onclick = () => { Sound.init(); track('Par replay'); startReplay(); };
$('replayDone').onclick = () => { Sound.init(); endReplay(); };
$('nextBtn').onclick = () => {
  if (sideRound()) { Sound.init(); $('winOverlay').hidden = true; backToLevels(); return; }
  if (limitReached()) { updateLock(); return; }
  if (!lastWin || lastWin.passed == null) return; // par still being worked out
  Sound.init();
  if (!lastWin.passed) save.attempt = (save.attempt || 0) + 1; // same level, new puzzle
  $('winOverlay').hidden = true;
  startRound();
};
function retryPuzzle() {
  if (sideRound() || !lastWin || lastWin.passed == null) return;
  if (limitReached()) { updateLock(); return; }
  $('winOverlay').hidden = true;
  S = freshCopy(S, lastWin.passed);
  tStart = performance.now(); saveCurrent();
  resetView(); layout(); updateHud(); requestRender(); updateLock();
}
$('retryBtn').onclick = () => { Sound.init(); retryPuzzle(); };
$('menuBtn').onclick = () => {
  Sound.init();
  $('issueLink').href = issueLink(); refreshDailyBtn(); refreshLimitUi(); $('volRange').value = save.volume ?? 80; $('sfxChk').checked = save.sfx; $('celebChk').checked = save.celebrate; $('symChk').checked = save.symbols; $('vibeChk').checked = save.vibe;
  $('stats').innerHTML = `<div><b>${save.solved}</b>solved</div><div><b>${save.perfect || 0}</b>perfect</div><div><b>${save.level}</b>level</div><div><b>${Math.floor(save.rating)}</b>difficulty</div>`;
  $('menuOverlay').hidden = false;
};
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
  $('menuOverlay').hidden = true;
  startRound();
};

// ---------------------------------------------------------------- play limit
// Optional limit per clock hour or per day, either a number of solved rounds or
// minutes of play. A round in progress always plays to the end; once a solved round
// reaches the limit, no new round can start until the period resets. The setting can
// be changed freely until the limit is reached, then it is locked until the reset.
// The daily challenge is exempt: it can always be played and is never counted.
const LIMIT_AMOUNTS = { rounds: [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30], minutes: [5, 10, 15, 20, 30, 45, 60, 90, 120] };
function periodStart(per, t = Date.now()) {
  const d = new Date(t);
  if (per === 'hour') d.setMinutes(0, 0, 0); else d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function periodEnd(per) {
  const d = new Date(periodStart(per));
  if (per === 'hour') d.setHours(d.getHours() + 1); else d.setDate(d.getDate() + 1);
  return d.getTime();
}
const limitOn = () => !!(save.limit && save.limit.n > 0 && LIMIT_AMOUNTS[save.limit.kind]);
// Solved rounds (except the daily challenge) are logged as { t: when solved, ms: play time }.
function usedThisPeriod() {
  if (!limitOn()) return 0;
  const from = periodStart(save.limit.per);
  const rows = (save.plays || []).map(x => (typeof x === 'number' ? { t: x, ms: 0 } : x)).filter(x => x.t >= from);
  return save.limit.kind === 'minutes' ? rows.reduce((sum, x) => sum + x.ms, 0) / 60000 : rows.length;
}
const limitReached = () => limitOn() && usedThisPeriod() >= save.limit.n;
const fmtClock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function fmtWait(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function amountText(n) {
  return save.limit.kind === 'minutes' ? `${n} minute${n === 1 ? '' : 's'}` : `${n} round${n === 1 ? '' : 's'}`;
}
function updateLock() {
  const locked = limitReached();
  const fresh = S && !S.daily && !S.won && S.moves === 0 && !(S.history && S.history.length);
  const show = locked && fresh && $('winOverlay').hidden && $('friendOverlay').hidden && $('dailyOverlay').hidden && !replay;
  $('lockOverlay').hidden = !show;
  if (show) { tStart = performance.now(); S.elapsed = 0; } // the clock doesn't run while resting
  if (locked) {
    const end = periodEnd(save.limit.per);
    $('lockText').textContent = `You've played your ${amountText(save.limit.n)} ${save.limit.per === 'hour' ? 'for this hour' : 'for today'}.`;
    $('lockSub').textContent = `Next round at ${fmtClock(end)} (in ${fmtWait(end - Date.now())})`;
    $('lockDailyBtn').hidden = save.daily.done === dayKey();
    $('lockDailyBtn').textContent = dailyInProgress() ? 'Continue daily challenge' : 'Play daily challenge';
  }
  const nb = $('nextBtn');
  const daily = sideRound();
  const passed = lastWin ? lastWin.passed : true, pr = parResult();
  nb.disabled = !daily && (locked || passed == null);
  nb.textContent = daily ? 'Back to levels' : locked ? `Next round at ${fmtClock(periodEnd(save.limit.per))}` : passed == null ? 'Working out par…' : passed ? 'Level up!' : 'New puzzle';
  // Anything short of perfect can be retried on the same puzzle.
  $('retryBtn').hidden = daily || locked || passed == null || !pr || !pr.par || pr.perfect;
  $('winMenuBtn').hidden = !locked;
  if (!$('menuOverlay').hidden) { refreshLimitUi(); refreshDailyBtn(); }
}
function fillAmounts(kind, value) {
  const sel = $('limitN');
  sel.innerHTML = (LIMIT_AMOUNTS[kind] || []).map(v => `<option value="${v}">${v}</option>`).join('');
  const list = LIMIT_AMOUNTS[kind] || [];
  sel.value = String(list.includes(value) ? value : list[Math.min(2, list.length - 1)] || '');
}
function refreshLimitUi() {
  const L = save.limit || { kind: 'off', n: 0, per: 'day' };
  const on = limitOn(), locked = limitReached();
  $('limitKind').value = on ? L.kind : 'off';
  fillAmounts(on ? L.kind : 'rounds', L.n);
  $('limitPer').value = L.per || 'day';
  $('limitN').hidden = $('limitPer').hidden = !on;
  $('limitKind').disabled = $('limitN').disabled = $('limitPer').disabled = locked;
  let msg = 'Play as much as you like.';
  if (locked) msg = `Limit reached. You can change this after ${fmtClock(periodEnd(L.per))}.`;
  else if (on) {
    const used = usedThisPeriod();
    const usedTxt = L.kind === 'minutes' ? `${Math.floor(used)} of ${L.n} min` : `${used} of ${L.n} rounds`;
    msg = `${usedTxt} played ${L.per === 'hour' ? 'this hour' : 'today'} · resets at ${fmtClock(periodEnd(L.per))}. ` +
      (L.kind === 'minutes' ? 'The round you are on always finishes. ' : '') + 'Locks once reached.';
  }
  $('limitStatus').textContent = msg;
}
function onLimitChange(e) {
  if (limitReached()) { refreshLimitUi(); return; }
  const kind = $('limitKind').value;
  if (kind === 'off') save.limit = { kind: 'off', n: 0, per: $('limitPer').value || 'day' };
  else {
    if (e && e.target.id === 'limitKind') fillAmounts(kind, -1);
    save.limit = { kind, n: +$('limitN').value, per: $('limitPer').value || 'day' };
  }
  persist(); refreshLimitUi(); updateLock();
  track('Play limit set', save.limit.kind === 'off' ? { kind: 'off' } : { kind: save.limit.kind, amount: save.limit.n, per: save.limit.per });
}
['limitKind', 'limitN', 'limitPer'].forEach(id => { $(id).onchange = onLimitChange; });
$('lockMenuBtn').onclick = () => $('menuBtn').onclick();
$('winMenuBtn').onclick = () => $('menuBtn').onclick();
setInterval(updateLock, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateLock(); });

// ---------------------------------------------------------------- boot
function startRound() {
  newRound();
  resetView(); layout(); updateHud(); requestRender();
  updateLock();
}
function loadLevelRound() {
  const cur = save.current;
  if (cur && !cur.won && (cur.level === save.level || cur.passed) && Array.isArray(cur.jars)) {
    S = cur;
    if (!S.shape) S.shape = shapeFor(S.level);
    if (S.elapsed == null) S.elapsed = 0;
    tStart = performance.now();
    requestPar();
    resetView();
  } else {
    newRound(); resetView();
  }
}
function boot() {
  buildPatterns();
  const fr = save.friendRound;
  if (save.active === 'friend' && fr && !fr.won && Array.isArray(fr.jars)) { S = fr; tStart = performance.now(); requestPar(); resetView(); }
  else loadLevelRound();
  resize(); updateHud(); updateLock();
  if (!offerFriend()) offerDaily();
}
function seedOf(r) { return r.seed != null ? r.seed : r.daily ? daySeed(r.daily) : r.level * 7919 + r.d * 104729 + 17; }

// ---------------------------------------------------------------- friend challenges
// Opening a shared link (?p=level-difficulty-seed&m=pours&t=seconds) offers that exact
// puzzle; the player can accept it or carry on with their own levels.
let friendOffer = null;
function parseFriend() {
  const q = new URLSearchParams(location.search), m = /^(\d{1,6})-(\d{1,4})-(\d{1,10})$/.exec(q.get('p') || '');
  if (!m) return null;
  const level = +m[1], d = +m[2], seed = +m[3];
  if (!level || !d || seed > 4294967295) return null;
  const mm = Math.max(0, +q.get('m') || 0);
  return { level, d, seed, m: mm, x: Math.min(mm, Math.max(0, +q.get('x') || 0)), t: Math.max(0, +q.get('t') || 0) };
}
function offerFriend() {
  const f = parseFriend();
  if (!f) return false;
  history.replaceState(null, '', location.pathname); // don't re-offer on reload
  friendOffer = f;
  $('friendText').textContent = `Level ${f.level} · ${diffName(f.d)}.` + (!f.m ? ' Can you sort it?' : f.x ? ` Your friend scored ${f.m} (${f.m - f.x} pours +${f.x} for help) in ${fmtTime(f.t * 1000)}. Can you beat that?` : ` Your friend sorted it in ${f.m} pours (${fmtTime(f.t * 1000)}). Can you beat that?`);
  const locked = limitReached();
  $('friendSub').textContent = locked ? `Play limit reached — challenges open again at ${fmtClock(periodEnd(save.limit.per))}.` : 'Undo +1, hint +3, extra jar +5 count against your score. It won\'t change your own level.';
  $('friendPlay').disabled = locked;
  const mine = save.current && save.current.moves > 0;
  $('friendSkip').textContent = save.solved || mine ? 'Continue my levels' : 'Start my own levels';
  $('dailyOverlay').hidden = true; $('lockOverlay').hidden = true;
  $('friendOverlay').hidden = false;
  return true;
}
function startFriend(f) {
  if (limitReached()) { updateLock(); return; }
  if (S && !S.won) saveCurrent();
  const g = generate(f.level, f.d, f.seed);
  S = { friend: { m: f.m, t: f.t }, level: f.level, seed: g.seed, d: g.d, cap: g.cap, shape: shapeFor(f.level), jars: g.jars,
        initial: JSON.stringify(g.jars), history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: null, parExact: false, elapsed: 0 };
  save.active = 'friend';
  tStart = performance.now(); saveCurrent(); requestPar();
  for (const id of ['friendOverlay', 'dailyOverlay', 'winOverlay', 'menuOverlay']) $(id).hidden = true;
  resetView(); layout(); updateHud(); requestRender(); updateLock();
}
$('friendPlay').onclick = () => { Sound.init(); track('Friend challenge', { action: 'accepted' }); startFriend(friendOffer); };
$('friendSkip').onclick = () => {
  Sound.init(); track('Friend challenge', { action: 'declined' });
  $('friendOverlay').hidden = true;
  if (sideRound()) backToLevels(); else { tStart = performance.now(); updateLock(); }
  offerDaily();
};
window.addEventListener('popstate', () => offerFriend());

// ---------------------------------------------------------------- daily challenge
// One puzzle per calendar day, the same for everyone: the date seeds the generator.
// Difficulty follows the weekday (gentle Monday, toughest Sunday). It is offered when
// the game loads and today's isn't done; it can be skipped and played later from the menu.
const DAILY_D = [32, 8, 11, 14, 18, 22, 26]; // Sun..Sat
const pad2 = n => String(n).padStart(2, '0');
const dayKey = (t = new Date()) => `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
const keyDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const dayShift = (key, n) => { const t = keyDate(key); t.setDate(t.getDate() + n); return dayKey(t); };
const dayLabel = key => keyDate(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
function daySeed(key) { let h = 2166136261; for (const ch of 'sandsort:' + key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function roundName(r) { return r.daily ? `Daily · ${dayLabel(r.daily)}` : r.friend ? `Challenge · Level ${r.level}` : `Level ${r.level}`; }
function dailyInProgress(key = dayKey()) { const r = save.daily.round; return r && r.daily === key && !r.won ? r : null; }
function startDaily() {
  const key = dayKey();
  const resume = dailyInProgress(key);
  if (S && !S.won && !S.daily) saveCurrent();
  save.active = 'daily';
  if (resume) { S = resume; tStart = performance.now(); requestPar(); }
  else {
    const seed = daySeed(key);
    const g = generate(0, DAILY_D[keyDate(key).getDay()], seed);
    S = { daily: key, level: 'daily-' + key, seed: g.seed, d: g.d, cap: g.cap, shape: SHAPE_NAMES[seed % SHAPE_NAMES.length], jars: g.jars,
          initial: JSON.stringify(g.jars), history: [], log: [], moves: 0, extraUsed: false, hints: 0, undos: 0, par: null, parExact: false, elapsed: 0 };
    tStart = performance.now(); saveCurrent(); requestPar();
  }
  for (const id of ['dailyOverlay', 'winOverlay', 'menuOverlay']) $(id).hidden = true;
  resetView(); layout(); updateHud(); requestRender(); updateLock();
}
function backToLevels() {
  if (sideRound() && !S.won) saveCurrent();
  save.active = 'levels'; persist();
  loadLevelRound(); layout(); updateHud(); requestRender(); updateLock();
}
let offeredDay = '';
function offerDaily() {
  const key = dayKey(), dl = save.daily;
  offeredDay = key;
  if (dl.done === key || dl.skipped === key || sideRound()) return;
  if (!$('winOverlay').hidden || !$('menuOverlay').hidden || !$('friendOverlay').hidden || replay) return;
  $('dailyText').textContent = `${dayLabel(key)} · ${diffName(DAILY_D[keyDate(key).getDay()])}. The same puzzle for everyone today.`;
  const streak = dl.done === dayShift(key, -1) && dl.streak ? dl.streak : 0;
  $('dailySub').textContent = streak ? `🔥 ${streak}-day streak — keep it going` : 'Solve it to start a streak.';
  $('dailyPlay').textContent = dailyInProgress(key) ? 'Continue daily challenge' : 'Play daily challenge';
  $('lockOverlay').hidden = true; // comes back if the daily is skipped
  $('dailyOverlay').hidden = false;
}
function refreshDailyBtn() {
  const b = $('dailyMenuBtn'), key = dayKey();
  if (sideRound() && !S.won) { b.textContent = 'Back to levels'; b.disabled = false; return; }
  const done = save.daily.done === key;
  b.textContent = done ? 'Daily challenge done ✓' : dailyInProgress(key) ? 'Continue daily challenge' : 'Play daily challenge';
  // A level just won must be settled (par known) before leaving it, or the win is lost.
  b.disabled = done || !!(S.won && !sideRound() && lastWin && lastWin.passed == null);
}
$('dailyPlay').onclick = () => { Sound.init(); track('Daily challenge', { action: 'played', from: 'prompt' }); startDaily(); };
$('dailySkip').onclick = () => {
  track('Daily challenge', { action: 'skipped', from: 'prompt' });
  save.daily.skipped = dayKey(); persist();
  $('dailyOverlay').hidden = true;
  tStart = performance.now(); // the prompt's time doesn't count
  updateLock();
};
$('lockDailyBtn').onclick = () => { Sound.init(); track('Daily challenge', { action: 'played', from: 'lock' }); startDaily(); };
$('dailyMenuBtn').onclick = () => {
  Sound.init();
  if (sideRound() && !S.won) { $('menuOverlay').hidden = true; backToLevels(); }
  else { track('Daily challenge', { action: 'played', from: 'menu' }); startDaily(); }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && offeredDay !== dayKey()) offerDaily(); });
['touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => Sound.init(), { passive: true }));
window.addEventListener('pageshow', e => { if (e.persisted) Sound.reset(); });
window.addEventListener('resize', resize);
// The board can also change size without a window resize (e.g. iOS safe-area changes).
if (window.ResizeObserver) new ResizeObserver(() => {
  const r = board.getBoundingClientRect();
  if (r.width !== W || r.height !== H) resize();
}).observe(board);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Sound.reset();
  if (!S || S.won) return;
  if (document.hidden) { S.elapsed = (S.elapsed || 0) + (performance.now() - tStart); stash(); }
  else tStart = performance.now();
});
boot();
