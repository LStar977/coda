// Small particle system: charcoal dust, floating note glyphs, yellow sparks, rings, ink drops, motes.
import { C } from './const.js';
import { rand, TAU } from './util.js';
import { drawPart } from './art.js';

export class FX {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }
  add(p) {
    p.t = 0; p.vx = p.vx || 0; p.vy = p.vy || 0;
    if (this.list.length < 700) this.list.push(p);
    return p;
  }
  update(h) {
    let j = 0;
    for (const p of this.list) {
      p.t += h; p.x += p.vx * h; p.y += p.vy * h;
      if (p.g) p.vy += p.g * h;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * h); p.vx *= k; p.vy *= k; }
      if (p.t < p.life) this.list[j++] = p;
    }
    this.list.length = j;
  }
  draw(ctx, front) {
    for (const p of this.list) if (!!p.front === front) DRAW[p.k](ctx, p, p.t / p.life);
    ctx.globalAlpha = 1;
  }
  dust(x, y, n = 5, s = 1) {
    for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + rand(-12, 12) * s, y: y - rand(0, 4), vx: rand(-60, 60) * s, vy: rand(-40, -5) * s, drag: 3, r: rand(3, 7) * s, life: rand(0.35, 0.6) });
  }
  note(x, y, yellow = false, s = 1) {
    this.add({ k: 'note', x, y, vx: rand(-14, 14), vy: rand(-55, -35), r: s, yellow, rot: rand(-0.3, 0.3), life: 1.3, front: true });
  }
  spark(x, y, n = 8, sp = 120) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(0.3, 1) * sp;
      this.add({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.5, life: rand(0.5, 0.9), r: rand(1.5, 3), front: true });
    }
  }
  ring(x, y, r0, r1, life = 0.5, yellow = false, w = 2) { this.add({ k: 'ring', x, y, r0, r1, life, yellow, w, front: true }); }
  ink(x, y, n = 6, sp = 160) {
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0), v = rand(0.4, 1) * sp;
      this.add({ k: 'ink', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 900, life: rand(0.5, 0.9), r: rand(2, 4.5) });
    }
  }
  mote(x, y) { this.add({ k: 'mote', x, y, vy: rand(-14, -4), vx: rand(-8, 8), life: rand(4, 8), r: rand(0.8, 2), ph: rand(0, TAU) }); }
  rain(x, y) { this.add({ k: 'rain', x, y, vx: -40, vy: 900, life: 0.5 }); }
}

const DRAW = {
  dust(ctx, p, k) { ctx.globalAlpha = (1 - k) * 0.26; ctx.fillStyle = C.char; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.6 + k * 1.3), 0, TAU); ctx.fill(); },
  note(ctx, p, k) { ctx.globalAlpha = Math.min(1, (1 - k) * 1.4) * 0.8; noteGlyph(ctx, p.x, p.y, 0.55 * p.r, p.yellow ? C.yellow : C.ink, p.rot); },
  spark(ctx, p, k) { ctx.globalAlpha = 1 - k; ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, TAU); ctx.fill(); },
  ring(ctx, p, k) {
    const e = 1 - Math.pow(1 - k, 3);
    ctx.globalAlpha = (1 - k) * (p.yellow ? 0.75 : 0.28);
    ctx.strokeStyle = p.yellow ? C.yellow : C.char; ctx.lineWidth = p.w * (1 - k * 0.6);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * e, 0, TAU); ctx.stroke();
  },
  ink(ctx, p, k) { ctx.globalAlpha = 1 - k * k; ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.4), 0, TAU); ctx.fill(); },
  mote(ctx, p, k) { ctx.globalAlpha = Math.sin(k * Math.PI) * 0.32; ctx.fillStyle = C.char; ctx.beginPath(); ctx.arc(p.x + Math.sin(p.t * 1.3 + p.ph) * 6, p.y, p.r, 0, TAU); ctx.fill(); },
  img(ctx, p, k) { ctx.globalAlpha = Math.min(1, (1 - k) * 2) * (p.a ?? 1); drawPart(ctx, p.part, p.x, p.y, p.rot + p.vr * p.t, p.s, 0.5, 0.5); },
  rain(ctx, p, k) { ctx.globalAlpha = 0.25 * (1 - k); ctx.strokeStyle = C.mid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 2, p.y - 16); ctx.stroke(); },
};

/** an eighth note drawn in ink */
export function noteGlyph(ctx, x, y, s, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(0, 0, 7, 5, -0.45, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(6, -26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -26); ctx.quadraticCurveTo(15, -20, 13, -10); ctx.stroke();
  ctx.restore();
}
