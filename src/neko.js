// Neko: the guide. She waits at points along a path until the pianist comes close (and, for
// some points, until the pianist has learned something), then runs or leaps to the next one. She is a
// ghost, so she may cross gaps he cannot. Scripts can also move her directly.
import { T } from './const.js';
import { clamp, lerp, fract, rand } from './util.js';
import { drawNeko } from './draw.js';
import { ART } from './art.js';
import { drawNekoArt } from './girl.js';

export class Neko {
  constructor(G, path = []) {
    this.G = G;
    this.path = path.map((p) => ({ ...p, x: p.x * T, y: p.y * T }));
    this.i = 0;
    const p0 = this.path[0] || { x: -999, y: -999 };
    Object.assign(this, { x: p0.x, y: p0.y, face: 1, pose: 'sit', mode: 'body', visible: path.length > 0, alpha: 1, t: 0, ph: 0, blink: 0, blinkT: 2, lookBack: false, move: null, tilt: 0, eyeK: 0 });
  }
  place(x, y) { this.x = x; this.y = y; this.move = null; this.pose = 'sit'; }
  goTo(x, y, o = {}) {
    const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy);
    const run = !o.hop && Math.abs(dy) < 6 && d > 30;
    const speed = o.speed || (run ? 330 : 420);
    this.move = {
      x0: this.x, y0: this.y, x1: x, y1: y, t: 0, dur: Math.max(0.28, d / speed), run, speed, done: o.done,
      arc: run ? 0 : o.glide ? 30 : (o.arc ?? clamp(24 + d * 0.2 + Math.max(0, -dy * 0.3), 24, 170)),
    };
    if (Math.abs(dx) > 2) this.face = dx > 0 ? 1 : -1;
  }
  update(h) {
    const G = this.G;
    this.t += h;
    this.blinkT -= h;
    if (this.blinkT <= 0) { this.blink = 0.12; this.blinkT = rand(2.5, 5); }
    this.blink = Math.max(0, this.blink - h);
    this.eyeK = G.beatOn ? Math.exp(-fract(G.beat) * 5) : 0;
    if (this.move) {
      const m = this.move;
      m.t += h / m.dur;
      const k = Math.min(1, m.t);
      this.x = lerp(m.x0, m.x1, k);
      this.y = lerp(m.y0, m.y1, k) - m.arc * 4 * k * (1 - k);
      const walk = m.run && m.speed < 160;
      this.pose = m.run ? (walk ? 'walk' : 'run') : 'hop';
      this.ph += h * Math.PI * m.speed / (walk ? 13 : 40);
      this.tilt = m.run ? 0 : (k < 0.5 ? -0.3 : 0.25) * (m.y1 < m.y0 ? 1 : 0.6);
      if (k >= 1) { this.move = null; this.pose = 'sit'; if (m.done) m.done(); }
      return;
    }
    const pt = this.path[this.i], nx = this.path[this.i + 1];
    if (pt && nx) {
      const p = G.player, near = pt.near ?? 5;
      const ready = (!pt.flag || G.flags[pt.flag]) && (near === 0 || Math.hypot(p.x - this.x, p.y - this.y) < near * T);
      if (ready) { this.i++; this.goTo(nx.x, nx.y, nx); return; }
    }
    const p = G.player;
    this.pose = 'sit';
    this.lookBack = (p.x - this.x) * this.face < -20;
  }
  /** jump straight to the path point nearest x (used when restoring a save) */
  skipTo(x) {
    let best = 0;
    for (let i = 0; i < this.path.length; i++) if (this.path[i].x <= x + 4 * T) best = i;
    this.i = best;
    this.place(this.path[best].x, this.path[best].y);
  }
  draw(ctx) { if (ART.ready) drawNekoArt(ctx, this, this.eyeK); else drawNeko(ctx, this, this.eyeK); }
}
