// The score and the beat clock. One clock (the Web Audio clock, corrected for output latency)
// drives both the music and everything in the world that moves on the beat.
import { AUDIO, now, piano, pad, strings, pizz, celesta, softKick, brush, tick, makeLayer, prewarm, sfx } from './audio.js';
import { clamp } from './util.js';

const CH = (name, bass, tones, tones2) => ({ name, bass, tones, tones2 });

// Neko's song: an 8-bar melody in F major built from the four notes she stepped on as a
// kitten (C A F E). [bar, beat, length in beats, midi note, group]. Group 0 is what the
// pianist still remembers; each Lost Note found restores one more group.
const MELODY = [
  [0, 0, 1, 72, 0], [0, 1, 1, 69, 0], [0, 2, 1, 77, 0], [0, 3, 1, 76, 1],
  [1, 0, 2, 76, 1], [1, 2, 1, 74, 2], [1, 3, 1, 72, 2],
  [2, 0, 1, 69, 3], [2, 1, 1, 65, 3], [2, 2, 1, 74, 4], [2, 3, 1, 72, 4],
  [3, 0, 2, 70, 5], [3, 2, 1, 69, 5], [3, 3, 1, 65, 6],
  [4, 0, 1, 72, 0], [4, 1, 1, 69, 0], [4, 2, 1, 77, 0], [4, 3, 1, 76, 1],
  [5, 0, 2, 74, 2], [5, 2, 1, 72, 6], [5, 3, 1, 70, 7],
  [6, 0, 1, 69, 3], [6, 1, 1, 70, 7], [6, 2, 1, 74, 4], [6, 3, 1, 77, 5],
  [7, 0, 1, 67, 6], [7, 1, 1, 72, 7], [7, 2, 2, 76, 0],
];
export const THEME = MELODY;

export const SONGS = {
  // the apartment: no music, only the clock
  nocturne: { bpm: 66, quiet: true, chords: [CH('Fmaj7', 41, [48, 53, 57, 64])], melody: [] },
  // Movement I, Dolce: warm and slightly unsteady, the song with notes missing
  dolce: {
    bpm: 84,
    chords: [
      CH('Fmaj7', 41, [48, 53, 57, 64]), CH('C/E', 40, [48, 55, 60, 64]), CH('Dm7', 38, [45, 53, 57, 60]), CH('Bbmaj7', 34, [41, 50, 53, 57]),
      CH('F/A', 33, [48, 53, 57, 60]), CH('Bbmaj7', 34, [41, 50, 53, 57]), CH('Gm7', 31, [43, 50, 53, 58]), CH('Csus4', 36, [43, 48, 53, 55], [43, 48, 52, 55]),
    ],
    melody: MELODY,
  },
};
for (const S of Object.values(SONGS)) {
  S.at = new Map();
  for (const n of S.melody) {
    const k = n[0] * 8 + n[1] * 2;
    if (!S.at.has(k)) S.at.set(k, []);
    S.at.get(k).push({ m: n[3], len: n[2], g: n[4] });
  }
}
const SCALE = [];
for (let m = 57; m <= 93; m++) if ([5, 7, 9, 10, 0, 2, 4].includes(m % 12)) SCALE.push(m);

export const music = {
  song: null, name: null, spb: 60 / 84, start: 0, step: 0, nextT: 0, timer: null, L: null, tg: {},
  tempo: 1, beatOn: false, restored: new Set([0]), offset: 0,
  jumpIdx: 1, lastJumpT: -9, lastJumpNote: 72, glIdx: 10, stairIdx: 0,
  simNow: null,   // tests can drive the clock directly
  clock() { return this.simNow ?? now(); },

  play(name) {
    const S = SONGS[name];
    this.name = name; this.song = S; this.spb = 60 / S.bpm;
    this.start = now() + 0.12; this.step = 0; this.nextT = this.start;
    if (AUDIO.ac && !this.L) this.L = { lh: makeLayer(), mel: makeLayer(), pad: makeLayer(), bass: makeLayer(), str: makeLayer(), ctr: makeLayer(), perc: makeLayer(), tick: makeLayer() };
    if (this.L) this._applyLayers(now(), true);
    if (!this.timer) this.timer = setInterval(() => this._tick(), 25);
  },
  stop() { this.song = null; },
  /** every piano note the game can play, rendered in the background before it is needed */
  prewarmAll() {
    const list = [];
    for (let m = 31; m <= 64; m++) list.push(m);
    for (let m = 65; m <= 96; m++) list.push(m);
    prewarm(list);
  },
  latency() { const a = AUDIO.ac; return a ? (a.outputLatency || 0) + (a.baseLatency || 0) : 0; },
  /** musical position, in beats, of what the player is hearing at audio time `at` */
  beat(at = this.clock()) { return (at - this.latency() - this.offset - this.start) / this.spb; },
  /** seconds from audio time `at` to the nearest beat as heard */
  beatDist(at = this.clock()) { const b = this.beat(at); return Math.abs(b - Math.round(b)) * this.spb; },
  chordAt(b) {
    const S = this.song;
    if (!S) return SONGS.dolce.chords[0];
    const n = S.chords.length, bar = Math.floor(b / 4), C = S.chords[((bar % n) + n) % n];
    return C.tones2 && ((b % 4) + 4) % 4 >= 2 ? { ...C, tones: C.tones2 } : C;
  },
  /** chord tones of the current harmony in a bright middle register */
  palette(b = this.beat()) {
    const C = this.chordAt(b), pcs = new Set([C.bass % 12, ...C.tones.map((m) => m % 12)]), out = [];
    for (let m = 62; m <= 88; m++) if (pcs.has(m % 12)) out.push(m);
    return out;
  },
  restore(group) {
    if (this.restored.has(group)) return [];
    this.restored.add(group);
    return MELODY.filter((n) => n[4] === group).map((n) => n[3]);
  },

  // ───── notes the player's moves play (always in key) ─────
  noteJump(accent) {
    const p = this.palette();
    if (now() - this.lastJumpT > 1.2) this.jumpIdx = 1;
    this.lastJumpT = now();
    const m = p[Math.min(this.jumpIdx, p.length - 1)];
    this.jumpIdx = this.jumpIdx + 1 >= p.length ? 1 : this.jumpIdx + 1;
    this.lastJumpNote = m;
    piano(m, { vel: accent ? 0.62 : 0.42, wet: 0.38, dur: 1.5 });
    if (accent) { piano(m + 12 <= 96 ? m + 12 : m - 12, { vel: 0.38, wet: 0.45, dur: 1.6 }); celesta(m + 12, now(), 0.035); }
    return m;
  },
  noteLand(accent, hard) {
    const p = this.palette();
    piano(p[0] - 12, { vel: hard ? 0.3 : 0.2, wet: 0.3, dur: 0.9 });
    if (accent) piano(p[2], { vel: 0.34, wet: 0.4, dur: 1.2 });
  },
  noteStab(accent) {
    const p = this.palette(), chord = [p[1], p[2], p[3]];
    for (const m of chord) piano(m, { vel: accent ? 0.6 : 0.44, dur: 0.16, wet: 0.25 });
    if (accent) { piano(p[0] - 12, { vel: 0.45, dur: 0.45 }); piano(chord[2] + 12, { vel: 0.4, dur: 0.3 }); }
  },
  noteSustain() {
    piano(this.lastJumpNote, { vel: 0.28, wet: 0.75 });
    celesta(this.lastJumpNote + 12, now(), 0.022);
  },
  noteGliss(dir, speed) {
    this.glIdx = clamp(this.glIdx + dir, 0, SCALE.length - 1);
    if (this.glIdx === 0 || this.glIdx === SCALE.length - 1) this.glIdx = 10;
    piano(SCALE[this.glIdx], { vel: 0.2 + 0.25 * clamp(speed / 900, 0, 1), dur: 0.35, wet: 0.3 });
  },
  /** the white-key stair plays Neko's song, one note per key */
  noteStair() {
    const n = MELODY[this.stairIdx % MELODY.length];
    this.stairIdx++;
    piano(n[3], { vel: 0.62, wet: 0.42, dur: n[2] * this.spb + 0.5 });
    return n[3];
  },
  noteResolve() {
    const p = this.palette();
    sfx.arp([p[2] + 12, p[3] + 12, p[4] + 12], 0.05, 0.05);
    piano(p[0], { vel: 0.4, wet: 0.5, dur: 1.4 });
  },

  // ───── the score ─────
  _targets() {
    const S = this.song, tp = this.tempo;
    if (!S || S.quiet) return { lh: 0, mel: 0, pad: 0, bass: 0, str: 0, ctr: 0, perc: 0, tick: S ? 1 : 0 };
    return {
      lh: 1, mel: 1, pad: 0.9,
      bass: tp >= 2 ? 1 : 0, str: tp >= 3 ? 1 : 0, ctr: tp >= 4 ? 1 : 0, perc: tp >= 4 ? 1 : 0,
      tick: this.beatOn ? (tp <= 2 ? 1 : 0.35) : 0,
    };
  },
  _applyLayers(t, instant) {
    const tg = this._targets();
    for (const k in this.L) {
      const g = this.L[k].gain;
      if (instant) { g.cancelScheduledValues(t); g.setValueAtTime(tg[k], t); } else g.setTargetAtTime(tg[k], t, 0.5);
    }
    this.tg = tg;
  },
  _tick() {
    const ac = AUDIO.ac;
    if (!this.song || !ac) return;
    if (!this.L) { this.L = { lh: makeLayer(), mel: makeLayer(), pad: makeLayer(), bass: makeLayer(), str: makeLayer(), ctr: makeLayer(), perc: makeLayer(), tick: makeLayer() }; this._applyLayers(ac.currentTime, true); }
    const h = this.spb / 2;
    if (this.nextT < ac.currentTime - 0.2) { this.step = Math.ceil((ac.currentTime - this.start) / h); this.nextT = this.start + this.step * h; }
    while (this.nextT < ac.currentTime + 0.15) { this._step(this.step, this.nextT); this.step++; this.nextT = this.start + this.step * h; }
  },
  _step(step, t) {
    const S = this.song, L = this.L, spb = this.spb, e = ((step % 8) + 8) % 8, bar = Math.floor(step / 8);
    if (e === 0) this._applyLayers(t);
    if (S.quiet) { if (e % 2 === 0) tick(t, false, L.tick, 0.045); return; }
    const C = S.chords[bar % S.chords.length], tones = e >= 4 && C.tones2 ? C.tones2 : C.tones, tg = this.tg;
    if (e === 0) {
      if (tg.pad) pad([C.bass + 12, C.tones[1], C.tones[2]], t, spb * 4, 0.045, L.pad);
      if (tg.str) strings([C.tones[1] + 12, C.tones[2] + 12, C.tones[3] + 12], t, spb * 4, 0.03, L.str);
    }
    // left hand: a slow rolling nocturne figure
    const pat = [C.bass, tones[0], tones[1], tones[2], tones[3], tones[2], tones[1], tones[0]];
    piano(pat[e], { t, vel: e === 0 ? 0.46 : e === 4 ? 0.34 : 0.27, bus: L.lh, wet: 0.36, dur: e === 0 ? spb * 3.8 : spb * 1.5 });
    // Neko's song, with only the remembered notes
    const notes = S.at.get((bar % 8) * 8 + e);
    if (notes) for (const n of notes) {
      if (!this.restored.has(n.g)) continue;
      piano(n.m, { t, vel: 0.56, bus: L.mel, wet: 0.42, dur: n.len * spb + 0.25 });
      if (tg.ctr) celesta(n.m + 12, t, 0.028, L.ctr);
    }
    if (tg.bass && (e === 0 || e === 4)) pizz(C.bass + 12, t, 0.3, L.bass);
    if (tg.perc) { if (e === 0 || e === 4) softKick(t, 0.15, L.perc); if (e === 2 || e === 6) brush(t, 0.045, L.perc); }
    if (tg.tick && e % 2 === 0) tick(t, e === 0, L.tick, 0.06);
  },
};
