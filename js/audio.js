/* Sound effects and haptics. */
'use strict';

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

// ---------------------------------------------------------------- haptics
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
