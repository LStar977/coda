// Audio for Coda. The piano is a recorded grand (the Salamander Grand Piano, CC BY 3.0, in
// audio/salamander/), with a modelled upright as its fallback. Everything else is synthesised in
// the browser: pads, strings, pizzicato bass, celesta, Neko's bell, soft percussion, ambience
// beds, and a muffle filter for the Silence.
import { clamp, rand } from './util.js';

let ac = null, master = null, muffle = null, verb = null;
let musicBus = null, sfxBus = null, ambBus = null, nbuf = null, muted = false;
const VOL = { master: 0.85, music: 0.62, sfx: 0.5, amb: 0.4 };

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const now = () => (ac ? ac.currentTime : performance.now() / 1000);
export const AUDIO = { get ac() { return ac; }, get muted() { return muted; } };

export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { ac = new AC({ latencyHint: 'interactive' }); } catch { return null; }
  master = ac.createGain(); master.gain.value = muted ? 0 : VOL.master;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 3; comp.attack.value = 0.006; comp.release.value = 0.3;
  muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.4;
  muffle.connect(master); master.connect(comp); comp.connect(ac.destination);
  verb = ac.createConvolver(); verb.buffer = makeIR(3.4);
  const vOut = ac.createGain(); vOut.gain.value = 0.62; verb.connect(vOut); vOut.connect(muffle);
  musicBus = bus(VOL.music); sfxBus = bus(VOL.sfx); ambBus = bus(VOL.amb);
  nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = nbuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  ambience._boot();
  return ac;
}
function bus(v) { const g = ac.createGain(); g.gain.value = v; g.connect(muffle); return g; }
/** a silent gain stage on the music bus, faded in and out by the score */
export function makeLayer() { const g = ac.createGain(); g.gain.value = 0; g.connect(musicBus); return g; }
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : VOL.master, ac.currentTime, 0.05);
  return muted;
}
/** 0 = clear, 1 = heard through a wall */
export function setMuffle(k) {
  if (!muffle) return;
  const f = 260 + 17700 * Math.pow(1 - clamp(k, 0, 1), 2.4);
  muffle.frequency.setTargetAtTime(f, ac.currentTime, 0.12);
}
export function setDuck(k) {
  if (!master || muted) return;
  master.gain.setTargetAtTime(VOL.master * (1 - k * 0.55), ac.currentTime, 0.15);
}

/** warm hall reverb: decaying noise that darkens as it fades */
function makeIR(sec) {
  const sr = ac.sampleRate, len = Math.floor(sr * sec), b = ac.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, x = Math.random() * 2 - 1;
      lp += (0.85 - 0.75 * t) * (x - lp);
      d[i] = i < sr * 0.014 ? 0 : lp * Math.pow(1 - t, 2.5) * 0.7;
    }
  }
  return b;
}
function route(node, dest, wet = 0.3, pan = 0) {
  let n = node;
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
  n.connect(dest || sfxBus);
  if (wet > 0) { const s = ac.createGain(); s.gain.value = wet; n.connect(s); s.connect(verb); }
}
function env(g, t, a, d, peak, hold = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  if (hold > 0) g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
}
function noise({ dur = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, gain = 0.3, a = 0.004, delay = 0, wet = 0.2, bus = sfxBus, hold = 0 }) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource(); s.buffer = nbuf; s.loop = true; s.playbackRate.value = rand(0.9, 1.1);
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + hold + dur);
  const g = ac.createGain(); env(g, t, a, dur, gain, hold);
  s.connect(f); f.connect(g); route(g, bus, wet);
  s.start(t, Math.random()); s.stop(t + a + hold + dur + 0.05);
}
function tone({ f0 = 440, f1 = f0, dur = 0.2, type = 'sine', gain = 0.2, a = 0.004, delay = 0, wet = 0.2, bus = sfxBus, hold = 0 }) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + hold + dur);
  const g = ac.createGain(); env(g, t, a, dur, gain, hold);
  o.connect(g); route(g, bus, wet);
  o.start(t); o.stop(t + a + hold + dur + 0.05);
}

// ───────────── the piano ─────────────
// Recorded: the Salamander Grand Piano (a Yamaha C5) by Alexander Holm, CC BY 3.0, sampled in
// minor thirds from A0 to C8 (the Tone.js project's 128 kbps MP3 set). A note plays the nearest
// recording, re-pitched by at most a semitone. There is one recorded velocity, so quieter notes
// are also darkened. Until the recordings arrive, or for any that fail, the modelled piano below
// plays instead.
const SAMPLE_DIR = new URL('../audio/salamander/', import.meta.url).href;
const SAMPLE_GAIN = 0.33;     // with SNORM, matches the modelled piano's loudness at a middling touch (measured)
const SAMP = new Map();       // midi -> AudioBuffer
const SNORM = new Map();      // midi -> gain that evens out the recordings' levels (they vary by up to 7 dB)
const PSTAT = { sampled: 0, modelled: 0 };
let samplesP = null;
const sampleNote = (m) => 21 + 3 * Math.round((clamp(m, 21, 108) - 21) / 3);
const sampleName = (m) => ({ 0: 'C', 3: 'Ds', 6: 'Fs', 9: 'A' })[m % 12] + (Math.floor(m / 12) - 1);
/** fetch and decode the recordings (needs no user gesture); resolves to how many arrived */
export function loadPianoSamples(onProgress = () => {}) {
  if (samplesP) return samplesP;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, notes = [];
  for (let m = 21; m <= 108; m += 3) notes.push(m);
  if (!OAC || !window.fetch) return (samplesP = Promise.resolve(0));
  const dec = new OAC(2, 1, 44100);
  let done = 0;
  samplesP = Promise.all(notes.map(async (m) => {
    try {
      const r = await fetch(SAMPLE_DIR + sampleName(m) + '.mp3');
      if (!r.ok) throw new Error(`${r.status}`);
      const data = await r.arrayBuffer();
      const buf = await new Promise((res, rej) => { const q = dec.decodeAudioData(data, res, rej); if (q && q.catch) q.catch(rej); });
      SNORM.set(m, 1 / Math.max(1e-4, startLoudness(buf)));
      SAMP.set(m, buf);
    } catch { /* this stretch of the keyboard keeps the modelled piano */ }
    onProgress(++done / notes.length);
  })).then(() => SAMP.size);
  return samplesP;
}
/** how loud a recording starts: RMS of its first 0.4 s (both channels) through the playback low-pass
 *  at a middling velocity */
function startLoudness(buf) {
  const sr = buf.sampleRate, n = Math.min(buf.length, Math.round(0.4 * sr));
  const w = (2 * Math.PI * Math.min(0.45 * sr, 800 + 0.42 * 0.42 * 12000)) / sr, cw = Math.cos(w), al = Math.sin(w) / (2 * Math.pow(10, 0.2 / 20));
  const a0 = 1 + al, b0 = (1 - cw) / 2 / a0, b1 = (1 - cw) / a0, a1 = (-2 * cw) / a0, a2 = (1 - al) / a0;
  let e = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const x = buf.getChannelData(ch);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const y = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; e += y * y; }
  }
  return Math.sqrt(e / (n * buf.numberOfChannels));
}
function sampledNote(midi, buf, t, vel, amp, o) {
  const s = ac.createBufferSource(), rate = Math.pow(2, (midi - sampleNote(midi)) / 12);
  s.buffer = buf; s.playbackRate.value = rate;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800 + vel * vel * 12000; f.Q.value = 0.2;
  const g = ac.createGain(), peak = amp * SAMPLE_GAIN * SNORM.get(sampleNote(midi)); g.gain.value = peak;
  let end = t + buf.duration / rate;
  if (o.dur) { g.gain.setValueAtTime(peak, t + o.dur); g.gain.setTargetAtTime(0.0001, t + o.dur, 0.13); end = Math.min(end, t + o.dur + 1); }
  s.connect(f); f.connect(g); route(g, o.bus, o.wet ?? 0.32, o.pan || 0);
  s.start(t); s.stop(end + 0.02);
  PSTAT.sampled++;
}
/** dev: for checking the recordings' pitch and loudness against the modelled piano */
export const PIANO_DEV = { SAMP, SNORM, PSTAT, sampleNote, renderPiano: (m) => renderPiano(m), PSR: 32000, filters: { sampled: (v) => 800 + v * v * 12000, modelled: (v) => 650 + v * v * 9000 } };

// ───────────── the modelled piano (fallback) ─────────────
// Each note is additive synthesis of inharmonic partials on two slightly detuned strings
// (the "worn" beating), with a two-stage decay and a felt-hammer thump. Rendered once at
// 32 kHz into a Float32Array, then played back through a velocity-controlled low-pass.
const PSR = 32000;
const pData = new Map(), pBufs = new Map();
const WORN = 1.5; // cents of mistuning between unison strings
function renderPiano(midi) {
  const f0 = mtof(midi);
  const dur = clamp(4.2 * Math.pow(262 / f0, 0.45), 1.4, 4.6);
  const N = Math.floor(PSR * dur), d = new Float32Array(N);
  const P = Math.max(3, Math.min(11, Math.floor(7000 / f0)));
  const tau0 = clamp(1.8 * Math.pow(262 / f0, 0.6), 0.35, 4);
  for (let k = 1; k <= P; k++) {
    const fk = k * f0 * Math.sqrt(1 + 0.00028 * k * k);
    if (fk > PSR * 0.45) break;
    const amp = Math.pow(k, -1.3) * (k === 1 ? 1 : 0.8);
    const tau = tau0 / (1 + 0.45 * (k - 1));
    const d1 = Math.exp(-1 / (tau * PSR)), d2 = Math.exp(-1 / (tau * 3.6 * PSR));
    for (const s of [-1, 1]) {
      const f = fk * Math.pow(2, (s * (0.5 + WORN * 0.5)) / 1200);
      const w = (2 * Math.PI * f) / PSR, c = 2 * Math.cos(w), ph = Math.random() * 6.283;
      let y1 = Math.sin(ph), y2 = Math.sin(ph - w), e1 = amp * 0.36, e2 = amp * 0.14;
      for (let i = 0; i < N; i++) {
        const y = c * y1 - y2; y2 = y1; y1 = y;
        d[i] += y * (e1 + e2);
        e1 *= d1; e2 *= d2;
      }
    }
  }
  // felt hammer: a short burst of filtered noise
  const hn = Math.floor(PSR * 0.016), hc = Math.min(0.9, ((2.4 * f0) / PSR) * 6.283);
  let lp = 0;
  for (let i = 0; i < hn; i++) { lp += hc * ((Math.random() * 2 - 1) - lp); d[i] += lp * 0.1 * (1 - i / hn); }
  let pk = 0;
  for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(d[i]));
  const g = 0.8 / (pk || 1), fi = Math.floor(PSR * 0.002), fo = Math.floor(PSR * 0.08);
  for (let i = 0; i < N; i++) { let m = g; if (i < fi) m *= i / fi; if (i > N - fo) m *= (N - i) / fo; d[i] *= m; }
  return d;
}
function pianoBuf(midi) {
  let b = pBufs.get(midi);
  if (b) return b;
  let d = pData.get(midi);
  if (!d) d = renderPiano(midi);
  b = ac.createBuffer(1, d.length, PSR);
  b.getChannelData(0).set(d);
  pBufs.set(midi, b); pData.delete(midi);
  return b;
}
/** render notes ahead of time in small slices so the first play never hitches (only the notes no
 *  recording covers, once the recordings have arrived or failed) */
export function prewarm(list) {
  (samplesP || Promise.resolve(0)).then(() => {
    const q = [...new Set(list)].filter((m) => !SAMP.has(sampleNote(m)) && !pData.has(m) && !pBufs.has(m));
    const step = () => {
      const t0 = performance.now();
      while (q.length && performance.now() - t0 < 8) { const m = q.shift(); if (!pData.has(m) && !pBufs.has(m)) pData.set(m, renderPiano(m)); }
      if (q.length) setTimeout(step, 20);
    };
    if (q.length) setTimeout(step, 30);
  });
}
export function piano(midi, o = {}) {
  if (!ac || muted) return;
  midi = Math.round(clamp(midi, 21, 108));
  const t = Math.max(o.t ?? 0, ac.currentTime), vel = clamp(o.vel ?? 0.6, 0.04, 1), amp = vel * (o.gain ?? 1);
  const rec = SAMP.get(sampleNote(midi));
  if (rec) { sampledNote(midi, rec, t, vel, amp, o); return; }
  PSTAT.modelled++;
  const buf = pianoBuf(midi);
  const s = ac.createBufferSource(); s.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650 + vel * vel * 9000; f.Q.value = 0.2;
  const g = ac.createGain(); g.gain.value = amp;
  let end = t + buf.duration;
  if (o.dur) { g.gain.setValueAtTime(amp, t + o.dur); g.gain.setTargetAtTime(0.0001, t + o.dur, 0.08); end = Math.min(end, t + o.dur + 0.6); }
  s.connect(f); f.connect(g); route(g, o.bus, o.wet ?? 0.32, o.pan || 0);
  s.start(t); s.stop(end + 0.02);
}

// ───────────── other instruments ─────────────
export function pad(midis, t, len, gain, dest) {
  if (!ac || muted) return;
  const g = ac.createGain(), a = Math.min(1.3, len * 0.35);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + a);
  g.gain.setValueAtTime(gain, t + len - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.2);
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 850; f.Q.value = 0.5;
  for (const m of midis) for (const [type, det, v] of [['triangle', -6, 1], ['sawtooth', 7, 0.3]]) {
    const o = ac.createOscillator(); o.type = type; o.frequency.value = mtof(m); o.detune.value = det;
    const og = ac.createGain(); og.gain.value = v; o.connect(og); og.connect(f);
    o.start(t); o.stop(t + len + 1.3);
  }
  f.connect(g); route(g, dest, 0.55);
}
export function strings(midis, t, len, gain, dest) {
  if (!ac || muted) return;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.5);
  g.gain.setValueAtTime(gain, t + len - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.1);
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700; f.Q.value = 0.6;
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5.2; lg.gain.value = 6; lfo.connect(lg);
  for (const m of midis) for (const det of [-9, 9]) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
    lg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + len + 1.2);
  }
  lfo.start(t); lfo.stop(t + len + 1.2);
  f.connect(g); route(g, dest, 0.5);
}
const ks = new Map();
function ksBuf(freq, bright = 0.4, len = 1.4) {
  const key = `${Math.round(freq * 10)}_${bright}`;
  let b = ks.get(key);
  if (b) return b;
  const sr = ac.sampleRate, N = Math.max(2, Math.round(sr / freq)), total = Math.round(sr * len);
  b = ac.createBuffer(1, total, sr);
  const d = b.getChannelData(0), ring = new Float32Array(N);
  for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
  let idx = 0, prev = 0;
  const k = 0.4965 + bright * 0.003;
  for (let i = 0; i < total; i++) { const v = ring[idx]; ring[idx] = k * (v + prev); prev = v; d[i] = v; idx = (idx + 1) % N; }
  ks.set(key, b);
  return b;
}
export function pizz(midi, t, gain, dest) {
  if (!ac || muted) return;
  const s = ac.createBufferSource(); s.buffer = ksBuf(mtof(midi), 0.2);
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1000;
  const g = ac.createGain(); g.gain.value = gain;
  s.connect(f); f.connect(g); route(g, dest, 0.3);
  s.start(t);
}
export function celesta(midi, t, gain, dest, wet = 0.45) {
  if (!ac || muted) return;
  t = Math.max(t, ac.currentTime);
  const f0 = mtof(midi);
  for (const [r, dec, a] of [[1, 1.5, 1], [2.001, 0.55, 0.22], [4.02, 0.22, 0.3], [6.97, 0.09, 0.08]]) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g); route(g, dest, wet); o.start(t); o.stop(t + dec + 0.05);
  }
}
/** Neko's bell: a small brass bell, bright and inharmonic */
export function bell(midi, t, gain, dest, wet = 0.6) {
  if (!ac || muted) return;
  t = Math.max(t, ac.currentTime);
  const f0 = mtof(midi);
  for (const [r, dec, a] of [[1, 2.6, 1], [2.0, 1.7, 0.45], [2.76, 1.2, 0.4], [4.07, 0.8, 0.26], [5.4, 0.5, 0.16], [6.9, 0.3, 0.1]]) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g); route(g, dest, wet); o.start(t); o.stop(t + dec + 0.05);
  }
}
export function softKick(t, gain, dest) {
  if (!ac || muted) return;
  const o = ac.createOscillator(); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.22);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g); route(g, dest, 0.15); o.start(t); o.stop(t + 0.35);
}
export function brush(t, gain, dest) {
  if (!ac || muted) return;
  const s = ac.createBufferSource(); s.buffer = nbuf;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 0.7;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  s.connect(f); f.connect(g); route(g, dest, 0.2); s.start(t, Math.random()); s.stop(t + 0.2);
}
/** a wooden metronome / clock tick */
export function tick(t, accent, dest, gain = 0.08) {
  if (!ac || muted) return;
  const s = ac.createBufferSource(); s.buffer = nbuf;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = accent ? 2100 : 2900; f.Q.value = 6;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * (accent ? 1.3 : 1), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  s.connect(f); f.connect(g); route(g, dest, 0.25); s.start(t, Math.random()); s.stop(t + 0.06);
}

// ───────────── sound effects ─────────────
export const sfx = {
  thud(p = 1) {
    tone({ f0: 95, f1: 46, dur: 0.22, gain: 0.22 * p, wet: 0.25 });
    noise({ dur: 0.12, type: 'lowpass', f0: 420, f1: 120, gain: 0.18 * p, wet: 0.2 });
  },
  pluck(midi, p = 1) {
    if (!ac || muted) return;
    const s = ac.createBufferSource(); s.buffer = ksBuf(mtof(midi), 0.9, 1.6);
    const g = ac.createGain(); g.gain.value = 0.22 * p;
    s.connect(g); route(g, sfxBus, 0.4); s.start();
  },
  whoosh(p = 1) {
    noise({ dur: 0.18, type: 'bandpass', f0: 600, f1: 2600, q: 1.1, gain: 0.07 * p, wet: 0.12 });
  },
  land(p = 1) { noise({ dur: 0.07, type: 'lowpass', f0: 600, f1: 180, gain: 0.07 * p, wet: 0.05 }); },
  step() { if (ac) bell(Math.random() < 0.5 ? 96 : 101, ac.currentTime, 0.005, sfxBus, 0.4); },
  page() {
    for (let i = 0; i < 3; i++) noise({ dur: 0.05, type: 'highpass', f0: 2600, gain: 0.04, delay: i * 0.05 + rand(0, 0.02), wet: 0.2, bus: ambBus });
  },
  swirl() {
    noise({ dur: 0.55, type: 'bandpass', f0: 180, f1: 1300, q: 0.8, gain: 0.07, a: 0.25, wet: 0.5 });
    piano(41, { vel: 0.22, wet: 0.6 });
  },
  candle() {
    noise({ dur: 0.04, type: 'bandpass', f0: 3200, q: 2, gain: 0.08, wet: 0.1 });
    noise({ dur: 0.5, type: 'lowpass', f0: 900, f1: 400, gain: 0.03, a: 0.06, wet: 0.2 });
    if (ac) celesta(77, ac.currentTime + 0.08, 0.05, sfxBus);
  },
  dead() {
    noise({ dur: 0.06, type: 'lowpass', f0: 300, f1: 120, gain: 0.32, wet: 0.08 });
    tone({ f0: 70, f1: 55, dur: 0.06, gain: 0.1, wet: 0 });
  },
  door() { noise({ dur: 0.7, type: 'bandpass', f0: 240, f1: 430, q: 9, gain: 0.12, a: 0.1, wet: 0.35 }); },
  bell(midi = 89, gain = 0.12) { if (ac) bell(midi, ac.currentTime, gain, sfxBus, 0.7); },
  arp(midis, gap = 0.07, gain = 0.06) { if (ac) midis.forEach((m, i) => celesta(m, ac.currentTime + i * gap, gain, sfxBus)); },
};

// ───────────── ambience ─────────────
export const ambience = {
  kind: null, nodes: [], timer: null, pending: undefined,
  _boot() {
    if (!this.timer) this.timer = setInterval(() => this._events(), 220);
    if (this.pending !== undefined) { const k = this.pending; this.pending = undefined; this.kind = null; this.play(k); }
  },
  play(kind) {
    if (!ac) { this.pending = kind; return; }
    if (this.kind === kind) return;
    for (const n of this.nodes) { n.g.gain.setTargetAtTime(0, ac.currentTime, 0.6); const s = n.s; setTimeout(() => { try { s.stop(); } catch { /* already stopped */ } }, 3000); }
    this.nodes = []; this.kind = kind;
    if (!kind) return;
    const bed = (type, f, q, gain, lfoRate = 0.07, lfoDepth = 0.3) => {
      const s = ac.createBufferSource(); s.buffer = nbuf; s.loop = true; s.playbackRate.value = rand(0.8, 1);
      const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(gain, ac.currentTime, 1.2);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = lfoRate; lg.gain.value = f * lfoDepth; lfo.connect(lg); lg.connect(fl.frequency); lfo.start();
      s.connect(fl); fl.connect(g); g.connect(ambBus); s.start();
      this.nodes.push({ s, g });
    };
    if (kind === 'rain') { bed('lowpass', 1800, 0.4, 0.2, 0.05, 0.15); bed('bandpass', 5200, 0.6, 0.05, 0.11, 0.2); bed('lowpass', 150, 0.5, 0.05, 0.03, 0.2); }
    if (kind === 'void') { bed('bandpass', 380, 0.8, 0.1, 0.05, 0.45); bed('lowpass', 120, 0.6, 0.07, 0.03, 0.3); }
    if (kind === 'hall') { bed('bandpass', 300, 0.7, 0.07, 0.04, 0.35); bed('bandpass', 900, 1.2, 0.015, 0.09, 0.3); }
  },
  _events() {
    if (!ac || muted || !this.kind) return;
    if (this.kind === 'rain') {
      if (Math.random() < 0.5) noise({ dur: 0.012, type: 'bandpass', f0: rand(2500, 6000), q: 4, gain: rand(0.008, 0.025), wet: 0.2, bus: ambBus });
      if (Math.random() < 0.006) noise({ dur: 2.2, type: 'lowpass', f0: 160, f1: 60, gain: 0.08, a: 0.5, wet: 0.5, bus: ambBus });
    } else {
      if (Math.random() < 0.02) noise({ dur: 0.6, type: 'bandpass', f0: rand(180, 300), f1: rand(300, 420), q: 10, gain: 0.03, a: 0.15, wet: 0.6, bus: ambBus });
      if (Math.random() < 0.025) sfx.page();
    }
  },
};
