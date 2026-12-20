// Level pieces. Anything that moves on the beat reads G.beat (the heard musical position),
// so the world and the music can never drift apart.
import { T, P, C, glow, inkA } from './const.js';
import { clamp, lerp, fract, mod, rand, TAU, ease, damp } from './util.js';
import { music } from './music.js';
import { sfx } from './audio.js';
import { noteGlyph } from './fx.js';
import * as D from './draw.js';
import { ART, drawPart } from './art.js';
import * as SC from './scenery.js';

const platInit = (o, x, y, w) => Object.assign(o, { plat: true, active: true, left: x, right: x + w, top: y, prevTop: y, dx: 0, vx: 0, vy: 0 });

/** black key that is solid only on alternate beats */
export class PulseKey {
  constructor(tx, ty, phase, w = 2) {
    this.x = tx * T; this.y = ty * T; this.w = w * T; this.phase = phase;
    platInit(this, this.x, this.y, this.w);
    this.active = false; this.k = 0; this.warn = 0;
  }
  update(h, G) {
    const on = (b) => G.beatOn && mod(Math.floor(b), 2) === this.phase;
    // a little grace either side so landing just early or leaving just late still works
    this.active = on(G.beat - 0.3) || on(G.beat + 0.15);
    this.k = damp(this.k, on(G.beat) ? 1 : 0, 22, h);
    this.warn = G.beatOn && !on(G.beat) ? fract(G.beat) : 0;
  }
  draw(ctx) {
    const x = this.x + 2, y = this.y, w = this.w - 4, k = this.k;
    if (ART.part.blackKey) {
      const s = w / 218;
      ctx.save();
      ctx.globalAlpha = 0.15 + (this.warn > 0.55 ? (this.warn - 0.55) * 0.7 : 0);
      drawPart(ctx, 'blackKey', x + w / 2, y, 0, s, 0.5, 0.06);
      if (k > 0.02) { ctx.globalAlpha = k; drawPart(ctx, 'blackKey', x + w / 2, y - (1 - k) * 6, 0, s, 0.5, 0.06); }
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.setLineDash([5, 6]); ctx.strokeStyle = inkA(0.35); ctx.lineWidth = 1.5;
    D.roundRect(ctx, x, y, w, 26, 4); ctx.stroke(); ctx.setLineDash([]);
    if (this.warn > 0.55) { ctx.fillStyle = inkA((this.warn - 0.55) * 0.55); D.roundRect(ctx, x, y, w, 26, 4); ctx.fill(); }
    if (k > 0.02) {
      ctx.globalAlpha = k; ctx.fillStyle = C.ink;
      D.roundRect(ctx, x, y - (1 - k) * 6, w, 26, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(234,227,210,0.22)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 5, y + 4); ctx.lineTo(x + w - 5, y + 4); ctx.stroke();
    }
    ctx.restore();
  }
}

/** white key of the stair: each landing plays the next note of Neko's song */
export class StairKey {
  constructor(tx, ty, w = 2) {
    this.x = tx * T; this.y = ty * T; this.w = w * T;
    platInit(this, this.x, this.y, this.w);
    this.press = 0; this.still = true;   // never moves, so it is a fair place to come back to
  }
  update(h) { this.press = Math.max(0, this.press - h * 4); }
  onLand(G) { this.press = 1; music.noteStair(); G.fx.note(this.x + this.w / 2, this.y - 30); }
  draw(ctx) {
    const d = this.press * 5, x = this.x + 2, y = this.y + d, w = this.w - 4;
    if (ART.part.whiteKey) {
      ctx.save(); ctx.shadowColor = 'rgba(23,21,27,0.6)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 5;
      drawPart(ctx, 'whiteKey', x + w / 2, y, 0, w / 414, 0.5, 0.08, 1, 1.25);
      ctx.restore(); return;
    }
    ctx.fillStyle = C.key; D.roundRect(ctx, x, y, w, 28, 3); ctx.fill();
    ctx.fillStyle = 'rgba(23,21,27,0.12)'; ctx.fillRect(x, y + 20, w, 8);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4; D.roundRect(ctx, x, y, w, 28, 3); ctx.stroke();
  }
}

/** furniture drifting in the void, moving in time with the music */
export class Drifter {
  constructor(tx, ty, w, kind, o = {}) {
    this.cx = tx * T; this.cy = ty * T; this.w = w * T; this.kind = kind;
    this.ax = (o.ax || 0) * T; this.ay = (o.ay ?? 0.35) * T; this.bars = o.bars || 1; this.ph = o.ph || 0;
    this.x = this.cx; this.t = 0; this.init = false;
    platInit(this, this.cx - this.w / 2, this.cy, this.w);
  }
  update(h, G) {
    this.t += h;
    const a = (TAU * G.beat) / (this.bars * 4) + this.ph;
    const nx = this.cx + this.ax * Math.sin(a), ny = this.cy + this.ay * Math.sin(this.ax ? a * 2 + 0.6 : a);
    if (!this.init) { this.x = nx; this.top = this.prevTop = ny; this.init = true; }
    this.dx = nx - this.x; this.prevTop = this.top; this.x = nx; this.top = ny;
    this.vx = this.dx / h; this.vy = (this.top - this.prevTop) / h;
    this.left = this.x - this.w / 2; this.right = this.x + this.w / 2;
  }
  draw(ctx) {
    const art = { chair: ['chairRaft', 236, 0.56, 1.05], door: ['doorRaft', 460, 0.12, 1], plank: ['plank', 370, 0.08, 1] }[this.kind];
    if (art && ART.part[art[0]]) { drawPart(ctx, art[0], this.x, this.top, 0, (this.w / art[1]) * art[3], 0.5, art[2]); return; }
    if (this.kind === 'chair') D.chair(ctx, this.x, this.top, this.w);
    else if (this.kind === 'door') D.doorRaft(ctx, this.x, this.top, this.w);
    else if (this.kind === 'plank') D.plank(ctx, this.x, this.top, this.w, this.t);
    else D.table(ctx, this.x, this.top, this.w);
  }
}

/** felt piano hammer hanging from a beam: falls on its beat of the bar */
export class Hammer {
  constructor(tx, anchorTy, floorTy, off, period = 4) {
    this.x = tx * T; this.anchor = anchorTy * T; this.rest = this.anchor + 18; this.down = floorTy * T - 34;
    this.off = off; this.period = period; this.y = this.rest; this.lethal = false; this.last = -1; this.hw = 26; this.hh = 34;
  }
  update(h, G) {
    if (!G.beatOn) { this.y = this.rest; this.lethal = false; return; }
    const b = G.beat - this.off, n = Math.floor(b / this.period), l = b - n * this.period;
    let y = this.rest;
    if (l < 0.1) y = lerp(this.rest, this.down, (l / 0.1) ** 2);
    else if (l < 0.5) y = this.down;
    else if (l < 1.7) y = lerp(this.down, this.rest, ease.io((l - 0.5) / 1.2));
    else if (l > this.period - 0.6) y = this.rest - 16 * Math.sin((Math.PI * (l - (this.period - 0.6))) / 0.6);
    if (l >= 0.1 && l < 0.5 && n !== this.last) {
      this.last = n;
      if (G.onScreen(this.x, this.down)) { sfx.thud(0.8); G.fx.dust(this.x, this.down + this.hh, 6, 0.9); }
    }
    this.y = y;
    this.lethal = y > this.rest + (this.down - this.rest) * 0.3;
    if (this.lethal && G.player.overlaps(this.x - this.hw + 5, this.y + 4, this.x + this.hw - 5, this.y + this.hh)) G.softRespawn('hammer');
  }
  near(x, y, r) { return Math.abs(x - this.x) < r * 0.8 + this.hw && y > this.rest - 40; }
  draw(ctx) {
    const x = this.x, y = this.y;
    if (ART.part.hammerHead) {
      const s = 0.62, len = y - this.anchor + 6;
      drawPart(ctx, 'hammerRod', x, this.anchor - 4, 0, s, 0.5, 0, 1, len / (214 * s));
      drawPart(ctx, 'hammerHead', x, y - 4, 0, s, 0.5, 0.04);
      return;
    }
    ctx.fillStyle = C.char; ctx.fillRect(x - 3, this.anchor, 6, y - this.anchor + 4);
    ctx.fillStyle = C.ink; ctx.fillRect(x - 12, this.anchor, 24, 8);
    ctx.fillStyle = '#2e2933'; D.roundRect(ctx, x - this.hw, y, this.hw * 2, this.hh, 12); ctx.fill();
    ctx.fillStyle = 'rgba(234,227,210,0.12)'; D.roundRect(ctx, x - this.hw + 6, y + 6, this.hw * 2 - 12, 9, 4); ctx.fill();
  }
}

/** short piano string: bounces you up, high if you land on the beat */
export class BString {
  constructor(tx, ty, w) {
    this.x0 = tx * T; this.x1 = (tx + w) * T; this.y = ty * T + 12;
    platInit(this, this.x0, this.y, this.x1 - this.x0);
    this.vib = 0; this.ph = 0;
  }
  update(h) { this.vib = Math.max(0, this.vib - h * 1.6); this.ph += h * 50; }
  onLand(G, p, acc) {
    p.vy = acc ? -1180 : -760; p.grounded = false; p.ground = null; p.launch = true; p.jumping = false; p.fallY = p.y;
    this.vib = acc ? 1 : 0.6;
    const pal = music.palette();
    sfx.pluck(pal[acc ? 5 : 2] || 72, acc ? 1.2 : 0.8);
    if (acc) sfx.pluck((pal[5] || 72) + 12, 0.6);
    G.fx.note(p.x, p.y - 30, acc);
  }
  draw(ctx) {
    const { x0, x1, y } = this;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4; ctx.beginPath();
    for (let i = 0; i <= 20; i++) { const k = i / 20, x = lerp(x0, x1, k); ctx.lineTo(x, y + Math.sin(k * Math.PI) * Math.sin(this.ph) * this.vib * 8); }
    ctx.stroke();
    ctx.fillStyle = C.char;
    for (const x of [x0, x1]) { ctx.fillRect(x - 3, y - 4, 6, 14); ctx.beginPath(); ctx.arc(x, y - 5, 3.5, 0, TAU); ctx.fill(); }
  }
}

/** long string for Glissando: an x-monotonic polyline (tile points) */
export class Rail {
  constructor(pts) {
    this.isRail = true;
    this.pts = pts.map(([x, y]) => ({ x: x * T, y: y * T }));
    this.seg = []; let s = 0;
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i], b = this.pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
      this.seg.push({ a, b, len, s0: s, tx: (b.x - a.x) / len, ty: (b.y - a.y) / len }); s += len;
    }
    this.len = s; this.x0 = this.pts[0].x; this.x1 = this.pts[this.pts.length - 1].x;
    this.vib = 0; this.vibS = 0; this.ph = 0;
  }
  _segX(x) { for (const g of this.seg) if (x <= g.b.x) return g; return this.seg[this.seg.length - 1]; }
  _segS(s) { for (const g of this.seg) if (s <= g.s0 + g.len) return g; return this.seg[this.seg.length - 1]; }
  yAt(x) { const g = this._segX(x); return lerp(g.a.y, g.b.y, clamp((x - g.a.x) / (g.b.x - g.a.x), 0, 1)); }
  sAt(x) { const g = this._segX(x); return g.s0 + clamp((x - g.a.x) / (g.b.x - g.a.x), 0, 1) * g.len; }
  posAt(s) { const g = this._segS(s), k = clamp((s - g.s0) / g.len, 0, 1); return { x: lerp(g.a.x, g.b.x, k), y: lerp(g.a.y, g.b.y, k) }; }
  tanAt(s) { const g = this._segS(s); return { x: g.tx, y: g.ty }; }
  touch(s) { this.vib = 1; this.vibS = s; }
  update(h) { this.vib = Math.max(0, this.vib - h * 0.9); this.ph += h * 38; }
  draw(ctx) {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath();
    for (const g of this.seg) {
      const n = Math.max(2, Math.round(g.len / 12));
      for (let i = 0; i <= n; i++) {
        const k = i / n, s = g.s0 + k * g.len, env = Math.exp(-Math.abs(s - this.vibS) / 220);
        const d = this.vib * 5 * env * Math.sin(this.ph + s * 0.05);
        ctx.lineTo(lerp(g.a.x, g.b.x, k) - g.ty * d, lerp(g.a.y, g.b.y, k) + g.tx * d);
      }
    }
    ctx.stroke();
    ctx.fillStyle = C.char;
    for (const p of [this.pts[0], this.pts[this.pts.length - 1]]) { ctx.fillRect(p.x - 3, p.y - 6, 6, 16); ctx.beginPath(); ctx.arc(p.x, p.y - 7, 4, 0, TAU); ctx.fill(); }
  }
}

/** Neko's old metronome: starting it starts the beat */
export class Metronome {
  constructor(tx, ty) { this.x = tx * T; this.y = ty * T; this.started = false; this.ang = 0; }
  update(h, G) {
    const p = G.player, near = Math.abs(p.x - this.x) < 64 && Math.abs(p.y - this.y) < 50;
    if (!this.started) {
      if (near && p.grounded) {
        G.prompt = { x: this.x, y: this.y - 160, text: 'start' };
        if (G.input.pressed.interact) { this.started = true; G.startBeat(); }
      }
      this.ang = damp(this.ang, 0, 4, h);
    } else this.ang = 0.42 * Math.cos(Math.PI * G.beat);
  }
  draw(ctx) {
    const x = this.x, y = this.y;
    if (ART.part.metroBody) {
      drawPart(ctx, 'metroBody', x, y, 0, 0.47, 0.5, 0.98);
      drawPart(ctx, 'metroArm', x, y - 34, this.ang, 0.42, 0.5, 0.95);
      return;
    }
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(x - 36, y); ctx.lineTo(x + 36, y); ctx.lineTo(x + 15, y - 132); ctx.lineTo(x - 15, y - 132); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.paper2;
    ctx.beginPath(); ctx.moveTo(x - 20, y - 30); ctx.lineTo(x + 20, y - 30); ctx.lineTo(x + 9, y - 120); ctx.lineTo(x - 9, y - 120); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C.char; ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) { const yy = y - 40 - i * 9, hw = lerp(17, 8, i / 9) - 3; ctx.beginPath(); ctx.moveTo(x - hw, yy); ctx.lineTo(x - hw + 5, yy); ctx.stroke(); }
    ctx.save(); ctx.translate(x, y - 34); ctx.rotate(this.ang);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -106); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(-9, -66); ctx.lineTo(9, -66); ctx.lineTo(6, -80); ctx.lineTo(-6, -80); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = C.ink; ctx.fillRect(x - 42, y - 8, 84, 8);
  }
}

/** the giant sustain pedal: unlocks Sustain */
export class Pedal {
  constructor(tx, ty) { this.x = tx * T; this.y = ty * T; this.taken = false; this.t = 0; }
  update(h, G) {
    this.t += h;
    if (!this.taken && G.player.overlaps(this.x - 34, this.y - 40, this.x + 34, this.y)) { this.taken = true; G.unlock('sustain'); G.fx.spark(this.x, this.y - 20, 16, 140); }
  }
  draw(ctx) {
    const x = this.x, y = this.y;
    if (!this.taken) {
      const r = 46 + Math.sin(this.t * 3) * 6, g = ctx.createRadialGradient(x, y - 14, 0, x, y - 14, r);
      g.addColorStop(0, glow(0.45)); g.addColorStop(1, glow(0));
      ctx.fillStyle = g; ctx.fillRect(x - r, y - 14 - r, 2 * r, 2 * r);
    }
    if (ART.part.pedal) { ctx.save(); if (this.taken) ctx.globalAlpha = 0.55; drawPart(ctx, 'pedal', x, y, 0, 0.3, 0.5, 0.94); ctx.restore(); return; }
    ctx.fillStyle = C.ink; ctx.fillRect(x - 30, y - 10, 22, 10);
    ctx.fillStyle = this.taken ? C.mid : C.yellow; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 14, y - 12); ctx.quadraticCurveTo(x + 10, y - 24, x + 32, y - 22); ctx.quadraticCurveTo(x + 36, y - 18, x + 30, y - 15); ctx.quadraticCurveTo(x + 8, y - 13, x - 12, y - 5); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

/** a glowing yellow note: restores part of Neko's song */
export class LostNote {
  constructor(id, tx, ty) { this.id = id; this.x = tx * T; this.y = ty * T; this.t = rand(0, 6); this.got = false; this.front = true; }
  update(h, G) {
    this.t += h;
    if (this.got) return;
    const p = G.player;
    if (Math.hypot(p.x - this.x, p.cy - this.y) < 40) { this.got = true; G.collectNote(this); }
  }
  draw(ctx) {
    if (this.got) return;
    const y = this.y + Math.sin(this.t * 2) * 5, r = 30 + Math.sin(this.t * 3) * 4;
    const g = ctx.createRadialGradient(this.x, y, 0, this.x, y, r);
    g.addColorStop(0, glow(0.5)); g.addColorStop(1, glow(0));
    ctx.fillStyle = g; ctx.fillRect(this.x - r, y - r, 2 * r, 2 * r);
    if (ART.part.note) drawPart(ctx, 'note', this.x, y, Math.sin(this.t * 1.3) * 0.15, 0.22, 0.5, 0.5);
    else noteGlyph(ctx, this.x - 3, y + 10, 1.05, C.yellow, Math.sin(this.t * 1.3) * 0.15);
  }
}

/** checkpoint candle; for a moment a faint Neko curls beside the flame */
export class Candle {
  constructor(id, tx, ty) { this.id = id; this.x = tx * T; this.y = ty * T; this.lit = false; this.t = rand(0, 5); this.litT = 9; }
  light(G, quiet) { this.lit = true; this.litT = quiet ? 9 : 0; if (!quiet) G.setCheckpoint(this); }
  update(h, G) {
    this.t += h; this.litT += h;
    const p = G.player;
    if (!this.lit && Math.abs(p.x - this.x) < 36 && Math.abs(p.y - this.y) < 70) this.light(G);
  }
  draw(ctx) {
    const x = this.x, y = this.y;
    if (this.lit) {
      const f = 1 + Math.sin(this.t * 13) * 0.06 + Math.sin(this.t * 7.3) * 0.05, r = 60 * f;
      const g = ctx.createRadialGradient(x, y - 34, 0, x, y - 34, r);
      g.addColorStop(0, glow(0.4)); g.addColorStop(1, glow(0));
      ctx.fillStyle = g; ctx.fillRect(x - r, y - 34 - r, 2 * r, 2 * r);
      if (this.litT < 3.2 && ART.part.sleep) {
        ctx.save(); ctx.globalAlpha = Math.sin((this.litT / 3.2) * Math.PI) * 0.55;
        drawPart(ctx, 'sleep', x + 30, y, 0, 0.09, 0.5, 0.96);
        ctx.restore();
      } else if (this.litT < 3.2) {
        const a = Math.sin((this.litT / 3.2) * Math.PI) * 0.4;
        ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.char; ctx.translate(x + 26, y);
        ctx.beginPath(); ctx.ellipse(0, -7, 14, 7, 0, Math.PI, TAU); ctx.lineTo(14, 0); ctx.lineTo(-14, 0); ctx.fill();
        ctx.beginPath(); ctx.arc(9, -8, 5.5, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    if (ART.part.candleOn) { drawPart(ctx, this.lit ? 'candleOn' : 'candleOff', x, y, 0, 0.2, 0.5, 0.97); return; }
    ctx.fillStyle = C.ink; ctx.fillRect(x - 9, y - 5, 18, 5); ctx.fillRect(x - 3, y - 9, 6, 4);
    ctx.fillStyle = C.key; ctx.fillRect(x - 4, y - 28, 8, 20); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x - 4, y - 28, 8, 20);
    ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(x, y - 28); ctx.lineTo(x, y - 32); ctx.stroke();
    if (this.lit) {
      const fl = Math.sin(this.t * 11) * 1.2;
      ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.moveTo(x, y - 46 + fl); ctx.quadraticCurveTo(x + 5, y - 36, x, y - 31); ctx.quadraticCurveTo(x - 5, y - 36, x, y - 46 + fl); ctx.fill();
    }
  }
}

/** Wrong Note: a small lost ink creature; an on-beat Staccato sets it free */
export class WrongNote {
  constructor(tx, ty, x0, x1) {
    this.x = tx * T; this.y = ty * T; this.x0 = x0 * T; this.x1 = x1 * T;
    this.dir = 1; this.freed = false; this.ft = 0; this.t = rand(0, 5); this.hop = 0;
  }
  update(h, G) {
    this.t += h;
    if (this.freed) { this.ft += h; return; }
    this.x += this.dir * 38 * h;
    if (this.x > this.x1) { this.x = this.x1; this.dir = -1; } else if (this.x < this.x0) { this.x = this.x0; this.dir = 1; }
    const f = fract(G.beat);
    this.hop = G.beatOn && f < 0.45 ? Math.sin((f / 0.45) * Math.PI) * 10 : 0;
    const p = G.player;
    if (p.state !== 'fade' && p.overlaps(this.x - 14, this.y - 30 - this.hop, this.x + 14, this.y - this.hop)) {
      if (p.state === 'dash' && p.dashAccent) this.free(G); else G.softRespawn('dissonance');
    }
  }
  free(G) {
    this.freed = true; this.ft = 0;
    G.player.refillDash(); music.noteResolve();
    G.fx.spark(this.x, this.y - 16, 14, 160); G.fx.ring(this.x, this.y - 16, 8, 60, 0.6, true);
  }
  near(x, y, r) { return !this.freed && Math.hypot(x - this.x, y - this.y) < r; }
  draw(ctx) {
    if (this.freed) {
      if (this.ft < 1.4) {
        const k = this.ft / 1.4; ctx.globalAlpha = 1 - k;
        if (ART.part.freedNote) drawPart(ctx, 'freedNote', this.x, this.y - 24 - k * 60, 0, 0.18, 0.5, 0.5); else noteGlyph(ctx, this.x, this.y - 20 - k * 60, 1, C.yellow);
        ctx.globalAlpha = 1;
      }
      return;
    }
    const t = this.t;
    if (ART.part.wrongFull) {
      const sq = this.hop > 0 ? 1 + this.hop * 0.012 : 1 - Math.max(0, Math.sin(t * 9)) * 0.03;
      ctx.save(); ctx.translate(this.x, this.y - this.hop); ctx.scale(this.dir, 1); ctx.rotate(Math.sin(t * 4) * 0.05);
      drawPart(ctx, 'wrongFull', 0, 0, 0, 0.115, 0.5, 0.95, 1 / sq, sq);
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(this.x, this.y - this.hop); ctx.scale(this.dir, 1);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const lx = -8 + i * 5.5, sw = Math.sin(t * 9 + i * 1.7) * 3; ctx.beginPath(); ctx.moveTo(lx, -9); ctx.lineTo(lx + sw - 2, -4); ctx.lineTo(lx + sw, 0); ctx.stroke(); }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(0, -13, 11, 8, -0.35, 0, TAU); ctx.fill();
    ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(7, -17); ctx.quadraticCurveTo(10, -30, 5, -40); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(5, -40); ctx.quadraticCurveTo(14 + Math.sin(t * 5) * 3, -36, 12, -28); ctx.stroke();
    ctx.fillStyle = C.paper; ctx.beginPath(); ctx.arc(3, -15, 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(3.4, -14.2, 1.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(6, -17); ctx.stroke();
    ctx.restore();
  }
}

/** Hush: a drifting shroud of sheet music that muffles the music nearby */
export class Hush {
  constructor(tx, ty) { this.hx = tx * T; this.hy = ty * T; this.x = this.hx; this.y = this.hy; this.freed = false; this.ft = 0; this.t = rand(0, 9); }
  reset() { if (!this.freed) { this.x = this.hx; this.y = this.hy; } }
  update(h, G) {
    this.t += h; this.lastX = this.x;
    if (this.freed) { this.ft += h; return; }
    const p = G.player, dx = p.x - this.x, dy = p.cy - this.y, d = Math.hypot(dx, dy) || 1;
    if (d < 420 && p.state !== 'fade') { this.x += (dx / d) * 42 * h; this.y += (dy / d) * 42 * h; }
    else { this.x = damp(this.x, this.hx, 0.5, h); this.y = damp(this.y, this.hy, 0.5, h); }
    G.hush = Math.max(G.hush, clamp(1 - d / 330, 0, 1) * 0.75);
    if (d < 32 && p.state !== 'fade') { if (p.state === 'dash' && p.dashAccent) this.free(G); else G.softRespawn('dissonance'); }
  }
  free(G) {
    this.freed = true; this.ft = 0;
    G.player.refillDash(); music.noteResolve();
    G.fx.spark(this.x, this.y, 16, 150); G.fx.ring(this.x, this.y, 10, 70, 0.7, true);
  }
  near(x, y, r) { return !this.freed && Math.hypot(x - this.x, y - this.y) < r + 40; }
  draw(ctx) {
    if (this.freed) { if (this.ft < 1.4) { const k = this.ft / 1.4; ctx.globalAlpha = 1 - k; if (ART.part.freedNote) drawPart(ctx, 'freedNote', this.x, this.y - k * 60, 0, 0.18, 0.5, 0.5); else noteGlyph(ctx, this.x, this.y - k * 60, 1.1, C.yellow); ctx.globalAlpha = 1; } return; }
    const x = this.x, y = this.y + Math.sin(this.t * 1.7) * 4, t = this.t;
    if (ART.part.hushBody) {
      const face = G_face(this);
      ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
      ['strip1', 'strip2', 'strip3'].forEach((k, i) => drawPart(ctx, k, -6, 10 + i * 6, Math.PI * 0.86 + Math.sin(t * 2.3 + i * 1.3) * 0.22, 0.11, 0.04, 0.5));
      drawPart(ctx, 'hushBody', 0, 0, Math.sin(t * 1.3) * 0.06, 0.15, 0.5, 0.45);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.strokeStyle = C.char; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x - 10 + i * 10, y + 14); ctx.quadraticCurveTo(x - 12 + i * 10 + Math.sin(t * 3 + i) * 6, y + 30, x - 8 + i * 10 + Math.sin(t * 2 + i) * 8, y + 44); ctx.stroke(); }
    ctx.fillStyle = '#8c857b';
    ctx.beginPath(); ctx.moveTo(x - 22, y + 16); ctx.quadraticCurveTo(x - 26, y - 22, x, y - 28); ctx.quadraticCurveTo(x + 26, y - 22, x + 22, y + 16);
    for (let i = 4; i >= 0; i--) ctx.lineTo(x - 22 + i * 11, y + 16 + (i % 2 ? 6 : 0) + Math.sin(t * 4 + i) * 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(234,227,210,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x - 18, y - 12 + i * 5); ctx.lineTo(x + 18, y - 12 + i * 5); ctx.stroke(); }
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.ellipse(x - 7, y - 6, 3.5, 5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 7, y - 6, 3.5, 5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

const G_face = (o) => (o.lastX !== undefined && o.x < o.lastX - 0.01 ? -1 : 1);
/** the Silence: a tide of ink that erases the world behind you */
export class Silence {
  constructor() { this.front = -1e9; this.active = false; this.speed = 235; this.wait = 0; this.t = 0; }
  begin(x, wait = 1.2) { this.front = x; this.active = true; this.wait = wait; }
  update(h, G) {
    this.t += h;
    if (!this.active) return;
    const p = G.player;
    if (this.wait > 0) this.wait -= h; else this.front += this.speed * h;
    this.front = Math.max(this.front, p.x - 1000);
    G.danger = Math.max(G.danger, clamp(1 - (p.x - this.front) / 720, 0, 1));
    if (Math.random() < h * 14) G.fx.ink(this.front + rand(-10, 20), G.cam.y + rand(80, 680), 1, 220);
    if (ART.part.scrap1 && Math.random() < h * 1.6) {
      const k = ['scrap1', 'scrap2', 'scrap3', 'scrap4', 'scrap5', 'page1', 'page2', 'page3'][Math.floor(Math.random() * 8)];
      G.fx.add({ k: 'img', part: k, x: this.front + rand(-20, 30), y: G.cam.y + rand(60, 560), vx: rand(60, 190), vy: rand(-70, 30), g: 40, drag: 0.3, life: 2.4, s: rand(0.09, 0.14), rot: rand(-1, 1), vr: rand(-1.6, 1.6), front: true });
    }
    if (p.state !== 'fade' && this.front > p.x - 14) G.caught();
  }
  draw(ctx, G) {
    if (!this.active) return;
    const x0 = G.cam.x - 80, top = G.cam.y - 80, bot = G.cam.y + 820, f = this.front, t = this.t;
    if (f < x0 - 40) return;
    if (ART.part.wave) {
      const s = 0.95, ww = 1010 * s, wy = G.cam.y + 360 + Math.sin(t * 0.9) * 10, left = f + 40 - ww, solid = left + ww * 0.5;
      ctx.fillStyle = '#26232a'; ctx.fillRect(x0, top, Math.max(0, solid - x0), bot - top);
      const gr = ctx.createLinearGradient(solid, 0, solid + 220, 0);
      gr.addColorStop(0, '#26232a'); gr.addColorStop(1, 'rgba(38,35,42,0)');
      ctx.fillStyle = gr; ctx.fillRect(solid, top, 220, bot - top);
      drawPart(ctx, 'wave', f + 40, wy, Math.sin(t * 0.7) * 0.015, s, 1, 0.5, 1 + Math.sin(t * 1.3) * 0.02, 1);
      return;
    }
    const edge = (o) => { const pts = []; for (let y = top; y <= bot; y += 16) pts.push(f + o + Math.sin(y * 0.021 + t * 2.1) * 22 + Math.sin(y * 0.053 - t * 3.3) * 10 + Math.sin(y * 0.11 + t * 5) * 4, y); return pts; };
    ctx.fillStyle = 'rgba(23,21,27,0.35)';
    let pts = edge(26); ctx.beginPath(); ctx.moveTo(x0, top); for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.lineTo(x0, bot); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.ink;
    pts = edge(0); ctx.beginPath(); ctx.moveTo(x0, top); for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.lineTo(x0, bot); ctx.closePath(); ctx.fill();
    // faint outlines of lost things inside the dark
    ctx.save(); ctx.globalAlpha = 0.16; ctx.strokeStyle = C.pale; ctx.lineWidth = 2;
    const by = G.cam.y + 520;
    D.chair(ctx, f - 300 + Math.sin(t * 0.4) * 20, by - 40 + Math.sin(t * 0.7) * 10, 90, 'rgba(201,192,174,0.5)');
    ctx.beginPath(); ctx.arc(f - 150, by - 70 + Math.sin(t) * 8, 9, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f - 160, by - 30); ctx.quadraticCurveTo(f - 166, by - 62, f - 150, by - 62); ctx.quadraticCurveTo(f - 138, by - 60, f - 140, by - 30); ctx.stroke();
    ctx.restore();
  }
}

/** a door in the room that repeats */
export class Door {
  constructor(tx, ty, right) { this.x = tx * T; this.y = ty * T; this.w = 1.5 * T; this.h = 3 * T; this.right = right; }
  update(h, G) {
    const p = G.player;
    if (p.grounded && p.x > this.x && p.x < this.x + this.w && Math.abs(p.y - (this.y + this.h)) < 10) {
      G.prompt = { x: this.x + this.w / 2, y: this.y - 18, text: 'open' };
      if (G.input.pressed.interact || G.input.pressed.up) G.enterDoor(this);
    }
  }
  draw(ctx) {
    if (ART.part.doorClosed) { drawPart(ctx, 'doorClosed', this.x + this.w / 2, this.y + this.h, 0, this.h / 320, 0.5, 0.99); return; }
    D.doorway(ctx, this.x, this.y, this.w, this.h, false);
  }
}

/** the grand piano in the apartment */
export class PianoProp {
  constructor(tx, ty, s = 1, len = 104) { this.x = tx * T; this.y = ty * T; this.s = s; this.len = len; this.lid = 0; this.lidT = 0; }
  update(h) { this.lid = damp(this.lid, this.lidT, 3, h); }
  draw(ctx) {
    if (ART.part.pianoClosedL) {
      const s = this.len / 698;
      const sx = this.x + this.len * 0.56, sy = this.y - 12, g = ctx.createRadialGradient(sx, sy, 2, sx, sy, this.len * 0.5);
      g.addColorStop(0, 'rgba(20,17,22,0.72)'); g.addColorStop(0.6, 'rgba(20,17,22,0.35)'); g.addColorStop(1, 'rgba(20,17,22,0)');
      ctx.save(); ctx.translate(sx, sy); ctx.scale(1, 0.42); ctx.translate(-sx, -sy); ctx.fillStyle = g; ctx.fillRect(sx - this.len * 0.5, sy - this.len * 0.5, this.len, this.len); ctx.restore();
      ctx.save();
      ctx.globalAlpha = 1 - this.lid; drawPart(ctx, 'pianoClosedL', this.x, this.y, 0, s, 0, 0.985);
      ctx.globalAlpha = this.lid; drawPart(ctx, 'pianoOpenL', this.x, this.y, 0, s, 0, 0.985);
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(this.x, this.y); ctx.scale(this.s, this.s); D.grandPiano(ctx, 0, 0, this.lid, true); ctx.restore();
  }
}

/** static decor, drawn behind (or with front: true, in front of) the play layer */
export function drawDecor(ctx, d, G) {
  if (d.until !== undefined && G.loops >= d.until) return;
  if (d.from !== undefined && G.loops < d.from) return;
  if (d.s && !d._scaled) {
    ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s); ctx.translate(-d.x, -d.y);
    d._scaled = true; drawDecor(ctx, d, G); d._scaled = false;
    ctx.restore(); return;
  }
  switch (d.kind) {
    case 'wall': D.wallpaper(ctx, d.x, d.y, d.w, d.h, d.seed || 3, d.peel || 0); break;
    case 'window': D.windowRain(ctx, d.x, d.y, d.w, d.h, G.time); break;
    case 'frame': D.frame(ctx, d.x, d.y, d.w, d.h, d.cat && !(d.fade !== undefined && G.loops >= d.fade)); break;
    case 'clock': D.grandfatherClock(ctx, d.x, d.y, !(d.stop !== undefined && G.loops >= d.stop), G.time); break;
    case 'lamp': D.floorLamp(ctx, d.x, d.y); break;
    case 'wallLamp': D.wallLamp(ctx, d.x, d.y); break;
    case 'bench': D.bench(ctx, d.x, d.y); break;
    case 'bowl': D.bowl(ctx, d.x, d.y); break;
    case 'coat': D.coatRack(ctx, d.x, d.y); break;
    case 'shelf': D.bookshelf(ctx, d.x, d.y, d.w, d.h); break;
    case 'chair': D.chair(ctx, d.x, d.y, d.w, d.col || C.ink); break;
    case 'table': D.table(ctx, d.x, d.y, d.w); break;
    case 'door': D.doorway(ctx, d.x, d.y, d.w, d.h, d.open); break;
    case 'books': D.bookshelf(ctx, d.x, d.y, d.w, d.h, '#2a2630'); break;
    case 'prop': {
      if (!ART.part[d.k]) break;
      ctx.save();
      if (d.a !== undefined) ctx.globalAlpha = d.a;
      if (d.flip) { ctx.translate(d.x, 0); ctx.scale(-1, 1); ctx.translate(-d.x, 0); }
      drawPart(ctx, d.k, d.x, d.y, d.rot || 0, d.ps || 0.3, d.ax ?? 0.5, d.ay ?? 0.98, d.sx || 1, d.sy || 1);
      ctx.restore();
      break;
    }
    case 'tiles': if (!SC.wallTiles(ctx, d.img, d.src, d.x, d.y, d.w, d.h, d.a ?? 1)) D.wallpaper(ctx, d.x, d.y, d.w, d.h, 5, 0); break;
    case 'apartment': SC.drawApartmentArt(ctx, d.x, d.floor, d.w); break;
  }
}
