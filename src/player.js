// The pianist: smooth, forgiving platforming with four musical moves.
// Run and jump; Sustain (hold jump while falling to float); Staccato (8-way dash);
// Glissando (land on a long string to slide along it). Position is the feet centre.
import { P, T } from './const.js';
import { clamp, approach, sign, damp, spring, rand } from './util.js';
import { music } from './music.js';
import { sfx } from './audio.js';

export class Player {
  constructor(G, x, y) {
    this.G = G;
    this.face = 1;
    this.coat = { a: 0, v: 0 }; this.hair = { a: 0, v: 0 };
    this.trail = []; this.trailT = 0;
    this.pose = null; this.flash = 0; this.playing = false;
    this.anim = 0; this.blink = 0; this.blinkT = 3;
    this.teleport(x, y);
  }
  teleport(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, state: 'normal', grounded: true, ground: 'tile', lastPlat: null, coyote: 0,
      jumping: false, launch: false, canDash: true, dashT: 0, dashCD: 0, dashDir: { x: 1, y: 0 }, dashAccent: false,
      sustaining: false, sustainT: 0, rail: null, railS: 0, railV: 0, railNoteD: 0, railIgnore: null, railIgnoreT: 0,
      dropT: 0, fallY: y, safe: { x, y }, safeT: 0, runPh: 0, lastStep: 0, squash: 0, lean: 0, flare: 0,
    });
    this.trail.length = 0;
  }
  overlaps(x0, y0, x1, y1) {
    return this.x + P.w / 2 > x0 && this.x - P.w / 2 < x1 && this.y > y0 && this.y - P.h < y1;
  }
  get cy() { return this.y - P.h / 2; }

  update(h) {
    const G = this.G, I = G.input;
    this.flash = Math.max(0, this.flash - h * 3);
    if (this.state === 'locked' || this.state === 'fade') { this.vx = damp(this.vx, 0, 12, h); this._anim(h); return; }
    this.dashCD = Math.max(0, this.dashCD - h);
    this.railIgnoreT = Math.max(0, this.railIgnoreT - h);
    this.dropT = Math.max(0, this.dropT - h);
    // ride a moving platform
    if (this.grounded && this.ground && this.ground !== 'tile') {
      const p = this.ground;
      if (p.active && this.x + P.w / 2 > p.left && this.x - P.w / 2 < p.right) { this._moveX(p.dx || 0); this.y = p.top; }
      else this._leaveGround();
    }
    if (this.state === 'rail') { this._rail(h); this._anim(h); return; }
    if (Math.abs(I.mx) > 0.2 && this.state !== 'dash') this.face = sign(I.mx);
    if (this.state === 'normal' && G.flags.staccato && I.buffered('dash', 0.1) && this.dashCD <= 0 && (this.canDash || G.settings.infiniteDash)) {
      I.consume('dash'); this._startDash();
    }
    if (this.state === 'dash') this._dash(h); else this._normal(h);
    const prevX = this.x, prevBot = this.y;
    this._moveX(this.vx * h);
    this._moveY(this.vy * h, prevX, prevBot);
    if (this.state !== 'rail') this._probeGround(h);
    this._safe(h);
    if (this.y > G.level.deathY) G.softRespawn('fall');
    this._anim(h);
  }

  _normal(h) {
    const G = this.G, I = G.input, L = G.level, target = I.mx * (L.walk || P.runMax);
    let a;
    if (this.grounded) a = target !== 0 && (sign(target) === sign(this.vx) || Math.abs(this.vx) < 1) ? P.runAccel : P.runDecel;
    else a = target !== 0 ? P.airAccel : P.airDecel;
    if (Math.abs(this.vx) > P.runMax && (target === 0 || sign(target) === sign(this.vx))) a = this.grounded ? P.runDecel * 0.4 : P.airDecel * 0.4;
    this.vx = approach(this.vx, target, a * h);
    // drop through a ledge: down + jump
    if (this.grounded && I.held.down && I.buffered('jump', P.buffer) && this._onOneWay()) {
      I.consume('jump'); this.dropT = 0.25; this.y += 2; this._leaveGround(); return;
    }
    if (I.buffered('jump', P.buffer) && (this.grounded || this.coyote > 0) && !L.noJump) { I.consume('jump'); this._jump(); }
    if (!I.held.jump && this.jumping && this.vy < 0 && !this.launch) { this.vy *= P.cut; this.jumping = false; }
    if (this.grounded) return;
    let g = this.vy < 0 ? P.gravUp : P.gravDown;
    if (I.held.jump && Math.abs(this.vy) < P.apexBand) g *= P.apexHang;
    const sus = G.flags.sustain && I.held.jump && this.vy > 0 && this.sustainT < P.sustainMax;
    if (sus && !this.sustaining) { music.noteSustain(); G.fx.ring(this.x, this.y - 40, 10, 50, 0.8, false, 1.5); }
    this.sustaining = sus;
    if (sus) {
      this.sustainT += h;
      this.vy = this.vy > P.sustainFall ? Math.max(P.sustainFall, this.vy - 1700 * h) : Math.min(P.sustainFall, this.vy + P.sustainGrav * h);
    } else this.vy = Math.min(this.vy + g * h, P.fallMax);
    if (this.vy >= 0) this.launch = false;
  }
  _jump() {
    const G = this.G, acc = G.checkAccent('jump', G.input.pressPerf.jump);
    const plat = this.ground && this.ground !== 'tile' ? this.ground : this.lastPlat;
    this.vy = -P.jumpV * (acc ? 1.07 : 1);
    if (plat) { this.vx += plat.vx || 0; if ((plat.vy || 0) < 0) this.vy += plat.vy; }
    this.grounded = false; this.ground = null; this.lastPlat = null; this.coyote = 0;
    this.jumping = true; this.launch = false; this.fallY = this.y; this.squash = -0.16;
    music.noteJump(acc);
    G.fx.dust(this.x, this.y, 3, 0.6);
    if (acc) G.onAccent(this.x, this.y - 36);
  }
  _startDash() {
    const G = this.G, I = G.input;
    let d = I.dir8() || { x: this.face, y: 0 };
    if (this.grounded && d.y > 0) d = { x: d.x ? sign(d.x) : this.face, y: 0 };
    this.dashDir = d;
    if (d.x) this.face = sign(d.x);
    this.dashAccent = G.checkAccent('dash', I.pressPerf.dash);
    this.dashT = this.dashAccent ? P.dashAccent : P.dashTime;
    this.state = 'dash'; this.canDash = false;
    this.sustaining = false; this.jumping = false; this.launch = false;
    if (d.y < 0) { this.grounded = false; this.ground = null; }
    this.vx = d.x * P.dashSpeed; this.vy = d.y * P.dashSpeed;
    music.noteStab(this.dashAccent);
    sfx.whoosh(this.dashAccent ? 1.3 : 1);
    if (this.dashAccent) G.onAccent(this.x, this.y - 36);
  }
  _dash(h) {
    this.dashT -= h;
    this.vx = this.dashDir.x * P.dashSpeed; this.vy = this.dashDir.y * P.dashSpeed;
    if (this.dashT <= 0) {
      this.state = 'normal'; this.dashCD = 0.08;
      this.vx = this.dashDir.x * P.runMax * 1.15;
      this.vy = this.dashDir.y < 0 ? this.dashDir.y * P.dashSpeed * 0.42 : this.dashDir.y > 0 ? 220 : 0;
      this.fallY = this.y;
    }
  }
  refillDash() { this.canDash = true; this.flash = 1; }

  // ───── collision ─────
  _solidBody(x) {
    const L = this.G.level, r0 = Math.floor((this.y - P.h + 2) / T), r1 = Math.floor((this.y - 2) / T);
    const c0 = Math.floor((x - P.w / 2) / T), c1 = Math.floor((x + P.w / 2) / T);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) if (L.at(cx, cy) === 1) return true;
    return false;
  }
  _moveX(dx) {
    if (!dx) return;
    const L = this.G.level;
    this.x += dx;
    const r0 = Math.floor((this.y - P.h + 2) / T), r1 = Math.floor((this.y - 2) / T);
    if (dx > 0) {
      const cx = Math.floor((this.x + P.w / 2) / T);
      for (let cy = r0; cy <= r1; cy++) if (L.at(cx, cy) === 1) { this.x = cx * T - P.w / 2 - 0.01; this.vx = Math.min(0, this.vx); break; }
    } else {
      const cx = Math.floor((this.x - P.w / 2) / T);
      for (let cy = r0; cy <= r1; cy++) if (L.at(cx, cy) === 1) { this.x = (cx + 1) * T + P.w / 2 + 0.01; this.vx = Math.max(0, this.vx); break; }
    }
    this.x = clamp(this.x, L.minX ?? P.w / 2, L.maxX ?? L.width - P.w / 2);
  }
  _headHit(cy) {
    const L = this.G.level;
    for (let cx = Math.floor((this.x - P.w / 2 + 1) / T); cx <= Math.floor((this.x + P.w / 2 - 1) / T); cx++) if (L.at(cx, cy) === 1) return true;
    return false;
  }
  _moveY(dy, prevX, prevBot) {
    const L = this.G.level;
    this.y += dy;
    if (dy > 0) {
      if ((this.state !== 'dash' || this.dashDir.y > 0) && this._tryRail(prevX, prevBot)) return;
      const cy = Math.floor(this.y / T);
      let landY = null, plat = null;
      for (let cx = Math.floor((this.x - P.w / 2 + 1) / T); cx <= Math.floor((this.x + P.w / 2 - 1) / T); cx++) {
        const v = L.at(cx, cy);
        if (v === 1 || (v === 2 && prevBot <= cy * T + 0.5 && this.dropT <= 0)) { landY = cy * T; break; }
      }
      if (this.dropT <= 0) for (const p of L.plats) {
        if (!p.active || this.x + P.w / 2 <= p.left || this.x - P.w / 2 >= p.right) continue;
        const pt = p.prevTop ?? p.top;
        if (prevBot <= Math.max(pt, p.top) + 0.5 && this.y >= p.top && (landY === null || p.top < landY)) { landY = p.top; plat = p; }
      }
      if (landY !== null) { this.y = landY; this._land(plat); }
    } else if (dy < 0) {
      const cy = Math.floor((this.y - P.h) / T);
      if (this._headHit(cy)) {
        const x0 = this.x;
        let freed = false;
        for (let n = 1; n <= 9 && !freed; n++) for (const s of [1, -1]) {
          this.x = x0 + s * n;
          if (!this._headHit(cy) && !this._solidBody(this.x)) { freed = true; break; }
        }
        if (!freed) { this.x = x0; this.y = (cy + 1) * T + P.h; this.vy = 0; this.jumping = false; }
      }
    }
  }
  _land(plat) {
    const G = this.G, impact = this.vy, fell = this.y - this.fallY;
    this.vy = 0; this.grounded = true; this.ground = plat || 'tile'; this.coyote = 0;
    this.jumping = false; this.launch = false; this.sustaining = false; this.sustainT = 0;
    if (this.state === 'dash') { this.state = 'normal'; this.vx = this.dashDir.x * P.runMax * 1.2; }
    if (!this.canDash) this.refillDash();
    const acc = impact > 200 && fell > 20 ? G.checkAccent('land') : false;
    if (plat && plat.onLand) plat.onLand(G, this, acc);
    if (!this.grounded) { if (acc) G.onAccent(this.x, this.y - 10); return; }
    if (impact > 200) {
      this.squash = 0.2 * clamp(impact / 800, 0.35, 1);
      music.noteLand(acc, impact > 600);
      sfx.land(clamp(impact / 700, 0.3, 1));
      G.fx.dust(this.x, this.y, impact > 600 ? 7 : 4, 0.8);
    }
    if (acc) G.onAccent(this.x, this.y - 10);
  }
  _leaveGround() {
    this.lastPlat = this.ground && this.ground !== 'tile' ? this.ground : null;
    this.grounded = false; this.ground = null; this.coyote = P.coyote; this.fallY = this.y;
  }
  _onOneWay() {
    if (this.ground && this.ground !== 'tile') return true;
    const L = this.G.level, cy = Math.floor((this.y + 1) / T);
    for (let cx = Math.floor((this.x - P.w / 2 + 1) / T); cx <= Math.floor((this.x + P.w / 2 - 1) / T); cx++) if (L.at(cx, cy) === 1) return false;
    return true;
  }
  _probeGround(h) {
    if (!this.grounded) { this.coyote = Math.max(0, this.coyote - h); if (this.coyote <= 0) this.lastPlat = null; return; }
    if (this.vy < 0) { this.grounded = false; return; }
    const L = this.G.level;
    let ok = false;
    if (this.ground === 'tile') {
      const cy = Math.floor((this.y + 1) / T);
      for (let cx = Math.floor((this.x - P.w / 2 + 1) / T); cx <= Math.floor((this.x + P.w / 2 - 1) / T); cx++) {
        const v = L.at(cx, cy);
        if (v === 1 || (v === 2 && this.dropT <= 0)) { ok = true; break; }
      }
      if (!ok) for (const p of L.plats) if (p.active && this.x + P.w / 2 > p.left && this.x - P.w / 2 < p.right && Math.abs(this.y - p.top) < 2) { this.ground = p; ok = true; break; }
    } else if (this.ground) {
      const p = this.ground;
      ok = p.active && this.x + P.w / 2 > p.left && this.x - P.w / 2 < p.right && Math.abs(this.y - p.top) < 3;
    }
    if (!ok) this._leaveGround();
  }
  /** remember solid ground that is a fair place to come back to */
  _safe(h) {
    this.safeT -= h;
    if (this.safeT > 0 || !this.grounded || this.state !== 'normal') return;
    this.safeT = 0.12;
    const g = this.ground;
    if (g && g !== 'tile') {
      if (g.still && this.x > g.left + 10 && this.x < g.right - 10) this.safe = { x: this.x, y: this.y };
      return;
    }
    const L = this.G.level, cy = Math.floor((this.y + 1) / T);
    const under = (x) => L.at(Math.floor(x / T), cy) !== 0;
    if (under(this.x - 20) && under(this.x + 20) && !this.G.nearHazard(this.x, this.y - 30, 110)) this.safe = { x: this.x, y: this.y };
  }

  // ───── Glissando ─────
  _tryRail(prevX, prevBot) {
    for (const r of this.G.level.rails) {
      if (r === this.railIgnore && this.railIgnoreT > 0) continue;
      if (this.x < r.x0 || this.x > r.x1) continue;
      const ry = r.yAt(this.x), py = r.yAt(clamp(prevX, r.x0, r.x1));
      if (prevBot <= py + 3 && this.y >= ry) { this.y = ry; this._attachRail(r); return true; }
    }
    return false;
  }
  _attachRail(r) {
    const G = this.G;
    if (!G.flags.glissando) G.unlock('glissando');
    this.railS = r.sAt(this.x);
    const t = r.tanAt(this.railS);
    let v = this.vx * t.x + this.vy * t.y;
    if (Math.abs(v) < P.railMin) v = (Math.abs(this.vx) > 30 ? sign(this.vx) : t.y > 0.05 ? 1 : t.y < -0.05 ? -1 : this.face) * P.railMin;
    Object.assign(this, { state: 'rail', rail: r, railV: v, grounded: false, ground: null, sustaining: false, sustainT: 0, jumping: false, launch: false, railNoteD: 0 });
    if (!this.canDash) this.refillDash();
    r.touch(this.railS);
    music.noteLand(false, false);
    G.fx.dust(this.x, this.y, 3, 0.5);
  }
  _rail(h) {
    const G = this.G, I = G.input, r = this.rail, t = r.tanAt(this.railS);
    this.railV += P.railGrav * t.y * h + I.mx * 260 * h;
    this.railV *= 1 - 0.08 * h;
    this.railV = clamp(this.railV, -P.railMax, P.railMax);
    if (Math.abs(this.railV) < 70) this.railV = sign(this.railV || this.face) * 70;
    this.railS += this.railV * h;
    if (this.railS < 0 || this.railS > r.len) { this._leaveRail(false); return; }
    const p = r.posAt(this.railS);
    this.x = p.x; this.y = p.y; this.face = sign(this.railV);
    this.railNoteD += Math.abs(this.railV) * h;
    if (this.railNoteD > 34) { this.railNoteD = 0; music.noteGliss(t.y * sign(this.railV) > 0 ? -1 : 1, Math.abs(this.railV)); }
    r.touch(this.railS);
    if (I.buffered('jump', P.buffer)) { I.consume('jump'); this._leaveRail(true); return; }
    if (I.pressed.down) { this._leaveRail(false); this.railIgnoreT = 0.35; return; }
    if (G.flags.staccato && I.buffered('dash', 0.1) && (this.canDash || G.settings.infiniteDash)) { I.consume('dash'); this._leaveRail(false); this._startDash(); }
  }
  _leaveRail(jump) {
    const r = this.rail, t = r.tanAt(clamp(this.railS, 0, r.len));
    this.vx = t.x * this.railV; this.vy = t.y * this.railV;
    this.railIgnore = r; this.railIgnoreT = 0.22; this.rail = null; this.state = 'normal'; this.fallY = this.y;
    if (jump) {
      const acc = this.G.checkAccent('jump', this.G.input.pressPerf.jump);
      this.vy = Math.min(this.vy, 0) - P.jumpV * 0.92 * (acc ? 1.07 : 1);
      this.jumping = true; this.launch = false;
      music.noteJump(acc);
      if (acc) this.G.onAccent(this.x, this.y - 36);
    }
  }

  // ───── animation state ─────
  _anim(h) {
    const sp = Math.abs(this.vx);
    this.anim += h;
    this.blinkT -= h;
    if (this.blinkT <= 0) { this.blink = 0.13; this.blinkT = rand(2.6, 5.5); }
    this.blink = Math.max(0, this.blink - h);
    if (this.grounded && this.state === 'normal' && sp > 8) {
      const stride = 30 + 44 * clamp(sp / P.runMax, 0, 1);
      this.runPh += (Math.PI * sp / stride) * h;
      const st = Math.floor(this.runPh / Math.PI);
      if (st !== this.lastStep) { this.lastStep = st; if (st % 2 === 0 && sp > 120) sfx.step(); }
    } else if (this.grounded) this.runPh = damp(this.runPh, Math.round(this.runPh / Math.PI) * Math.PI, 8, h);
    this.squash = approach(this.squash, 0, h * 1.5);
    let leanT = clamp(this.vx / P.runMax, -1.3, 1.3) * this.face * (this.grounded ? 0.1 : 0.05);
    if (this.state === 'dash') leanT = Math.abs(this.dashDir.x) * 0.38;
    if (this.state === 'rail') leanT = 0.1;
    this.lean = damp(this.lean, leanT, 12, h);
    const back = clamp(sp / P.runMax, 0, 1.6) * 0.55 + (this.grounded ? 0 : clamp(this.vy * 0.0011, -0.5, 0.9)) + (this.sustaining ? 0.8 : 0) + (this.state === 'dash' ? 0.9 : 0);
    spring(this.coat, back, 70, 9, h);
    // her skirt billows out when she leaves the ground and settles when she lands
    const flareT = (!this.grounded && this.state !== 'rail') || this.state === 'dash' ? 1 : 0;
    this.flare = damp(this.flare, flareT, flareT ? 9 : 11, h);
    spring(this.hair, clamp(-this.vy * 0.0009, -0.5, 0.6) + sp * 0.0008, 110, 11, h);
    if (this.state === 'dash' || (this.state === 'rail' && Math.abs(this.railV) > 600)) {
      this.trailT -= h;
      if (this.trailT <= 0) { this.trailT = 0.025; this.trail.push({ x: this.x, y: this.y, t: 0 }); }
    }
    for (const t of this.trail) t.t += h;
    while (this.trail.length && this.trail[0].t > 0.24) this.trail.shift();
  }
}
