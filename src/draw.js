// Procedural ink-on-paper drawing: paper and grain textures, "boiling" ink blocks, the pianist,
// Neko, furniture and the dream backdrops. Placeholder art until the GPT art arrives.
import { W, H, T, C, P, glow, inkA } from './const.js';
import { clamp, lerp, seeded, TAU } from './util.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ───────────── textures ─────────────
let paper = null, grain = null, vign = null, clouds = null;
export function paperTex() {
  if (paper) return paper;
  paper = mk(W, H);
  const g = paper.getContext('2d'), R = seeded(7);
  g.fillStyle = C.paper; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = R() * W, y = R() * H, r = 40 + R() * 170, dark = R() < 0.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, dark ? 'rgba(120,100,70,0.05)' : 'rgba(255,250,240,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.lineWidth = 0.7;
  for (let i = 0; i < 900; i++) {
    const x = R() * W, y = R() * H, a = R() * TAU, l = 3 + R() * 9;
    g.strokeStyle = R() < 0.5 ? 'rgba(90,80,60,0.07)' : 'rgba(255,255,250,0.13)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
  return paper;
}
export function grainTex() {
  if (grain) return grain;
  grain = mk(256, 256);
  const g = grain.getContext('2d'), id = g.createImageData(256, 256), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  g.putImageData(id, 0, 0);
  return grain;
}
export function vignetteTex() {
  if (vign) return vign;
  vign = mk(W, H);
  const g = vign.getContext('2d'), gr = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  gr.addColorStop(0, 'rgba(40,30,20,0)'); gr.addColorStop(1, 'rgba(40,30,20,0.42)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return vign;
}
function cloudTex() {
  if (clouds) return clouds;
  const cw = 2400;
  clouds = mk(cw, H);
  const g = clouds.getContext('2d'), R = seeded(31);
  for (let i = 0; i < 60; i++) {
    const x = R() * cw, y = 60 + R() * (H - 160), r = 60 + R() * 220, a = 0.03 + R() * 0.06;
    for (const ox of [-cw, 0, cw]) {
      const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
      gr.addColorStop(0, `rgba(80,72,64,${a})`); gr.addColorStop(1, 'rgba(80,72,64,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y - r, 2 * r, 2 * r);
    }
  }
  return clouds;
}
/** canvases can be wiped when the GPU drops them; detect and rebuild */
export function texturesLost() {
  if (!paper) return false;
  try { return paper.getContext('2d').getImageData(2, 2, 1, 1).data[3] === 0; } catch { return false; }
}
export function resetTextures() { paper = grain = vign = clouds = null; }

// ───────────── ink helpers ─────────────
function inkPoly(x, y, w, h, seed, v, step = 14, j = 1.5) {
  const R = seeded(seed * 7 + v * 131 + 17), pts = [];
  const edge = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) { const t = i / n; pts.push(x0 + (x1 - x0) * t + (R() - 0.5) * 2 * j, y0 + (y1 - y0) * t + (R() - 0.5) * 2 * j); }
  };
  edge(x, y, x + w, y); edge(x + w, y, x + w, y + h); edge(x + w, y + h, x, y + h); edge(x, y + h, x, y);
  return pts;
}
function fillPts(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); ctx.fill();
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
/** a solid ink block whose outline redraws a little each few frames, like hand animation */
export function drawBlock(ctx, b, t) {
  if (b.hidden) return;
  const h = b.ledge ? 12 : b.h;
  if (!b.polys) b.polys = [0, 1, 2].map((v) => inkPoly(b.x, b.y, b.w, h, b.seed, v));
  ctx.fillStyle = b.fill || C.ink;
  fillPts(ctx, b.polys[Math.floor(t * 7) % 3]);
  if (b.ledge) {
    ctx.fillStyle = C.ink2;
    for (const x of [b.x + 10, b.x + b.w - 14]) { ctx.beginPath(); ctx.moveTo(x, b.y + 11); ctx.lineTo(x + 4, b.y + 11); ctx.lineTo(x + 2, b.y + 22); ctx.closePath(); ctx.fill(); }
    return;
  }
  if (b.drips !== false) {
    if (!b.dripList) {
      const R = seeded(b.seed * 13 + 5); b.dripList = [];
      for (let x = b.x + 8; x < b.x + b.w - 8; x += 10 + R() * 26) if (R() < 0.55) b.dripList.push({ x, w: 2 + R() * 4, l: 3 + R() * 12 });
    }
    ctx.beginPath();
    for (const d of b.dripList) { ctx.moveTo(d.x - d.w, b.y + b.h - 1); ctx.quadraticCurveTo(d.x, b.y + b.h + d.l * 1.5, d.x + d.w, b.y + b.h - 1); }
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(234,227,210,0.15)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(b.x + 4, b.y + 4); ctx.lineTo(b.x + b.w - 4, b.y + 4); ctx.stroke();
  if (b.boards) {
    ctx.strokeStyle = 'rgba(234,227,210,0.07)';
    for (let x = b.x + 60; x < b.x + b.w; x += 120) { ctx.beginPath(); ctx.moveTo(x, b.y + 6); ctx.lineTo(x, b.y + 30); ctx.stroke(); }
  }
}

// ───────────── the pianist ─────────────
function pose(p) {
  const s = clamp(Math.abs(p.vx) / P.runMax, 0, 1.2), ph = p.runPh;
  const o = { hip: -38, tf: 0.05, kf: 0.06, tb: -0.04, kb: 0.05, af: 0.08, ef: 0.2, ab: -0.05, eb: 0.15, ground: p.grounded };
  if (p.pose === 'sit') return { ...o, hip: -22, tf: 1.45, kf: 1.5, tb: 1.4, kb: 1.45, af: 1.15, ef: 0.5, ab: 1.0, eb: 0.55, ground: false, fixedHip: true };
  if (p.state === 'rail') return { ...o, tf: 0.95, kf: 1.5, tb: 0.25, kb: 1.35, af: 1.3, ef: 0.2, ab: -1.2, eb: 0.2 };
  if (p.state === 'dash') return { ...o, hip: -40, tf: 0.9, kf: 1.4, tb: -0.7, kb: 0.5, af: -1.1, ef: 0.3, ab: -1.4, eb: 0.2, ground: false, fixedHip: true };
  if (!p.grounded) {
    if (p.sustaining) return { ...o, hip: -40, tf: 0.2, kf: 0.6, tb: 0.05, kb: 0.8, af: 1.95, ef: 0.1, ab: -1.95, eb: 0.1, ground: false, fixedHip: true };
    if (p.vy < 0) return { ...o, hip: -40, tf: 0.65, kf: 1.25, tb: -0.25, kb: 0.45, af: 1.75, ef: 0.35, ab: -0.7, eb: 0.3, ground: false, fixedHip: true };
    return { ...o, hip: -40, tf: 0.35, kf: 0.45, tb: -0.2, kb: 0.65, af: 1.15, ef: 0.25, ab: -1.0, eb: 0.2, ground: false, fixedHip: true };
  }
  if (s > 0.06) {
    const k = Math.min(1, s);
    return {
      ...o,
      tf: 0.62 * Math.sin(ph) * k, kf: k * (0.12 + 1.1 * Math.max(0, Math.cos(ph))),
      tb: 0.62 * Math.sin(ph + Math.PI) * k, kb: k * (0.12 + 1.1 * Math.max(0, Math.cos(ph + Math.PI))),
      af: -0.55 * Math.sin(ph) * k + 0.1, ef: 0.45 + 0.35 * k, ab: 0.55 * Math.sin(ph) * k, eb: 0.4 + 0.3 * k,
    };
  }
  return o;
}
function legPts(hipY, a, k) {
  const kx = Math.sin(a) * 19, ky = hipY + Math.cos(a) * 19;
  return { kx, ky, fx: kx + Math.sin(a - k) * 19, fy: ky + Math.cos(a - k) * 19, sa: a - k };
}
export function drawPianist(ctx, p, alpha = 1, silhouette = false) {
  const o = pose(p);
  // keep the lower foot on the ground
  let hip = o.hip;
  if (o.ground) {
    const lf = legPts(0, o.tf, o.kf), lb = legPts(0, o.tb, o.kb);
    hip = -Math.max(lf.fy, lb.fy);
  }
  const ink = silhouette ? inkA(1) : C.ink, far = silhouette ? inkA(1) : '#3a3540', skin = silhouette ? inkA(1) : C.skin;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y); ctx.scale(p.face, 1);
  ctx.scale(1 + p.squash * 0.45, 1 - p.squash);
  ctx.rotate(p.lean);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const leg = (a, k, col, w) => {
    const L = legPts(hip, a, k);
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(0, hip); ctx.lineTo(L.kx, L.ky); ctx.lineTo(L.fx, L.fy); ctx.stroke();
    ctx.save(); ctx.translate(L.fx, L.fy); ctx.rotate(-L.sa * 0.35); ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(3.5, -1.5, 6.5, 3, 0, 0, TAU); ctx.fill(); ctx.restore();
  };
  const arm = (a, e, col, bell) => {
    const sx = 0, sy = hip - 25, ex = sx + Math.sin(a) * 14, ey = sy + Math.cos(a) * 14, hx = ex + Math.sin(a + e) * 13, hy = ey + Math.cos(a + e) * 13;
    ctx.strokeStyle = col; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hx + Math.sin(a + e) * 2, hy + Math.cos(a + e) * 2, 2.9, 0, TAU); ctx.fill();
    if (bell && !silhouette) { ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(hx - Math.sin(a + e) * 1.5, hy - Math.cos(a + e) * 1.5, 2.1, 0, TAU); ctx.fill(); }
  };
  // far side
  arm(o.ab, o.eb, far, true);
  leg(o.tb, o.kb, far, 5.2);
  // coat tails
  ctx.save(); ctx.translate(-4, hip + 1); ctx.rotate(clamp(p.coat.a, -0.3, 1.6) + 0.12);
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-4.5, 27); ctx.lineTo(-1, 29); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
  ctx.rotate(-0.12);
  ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(0.5, 25); ctx.lineTo(3.5, 26); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
  ctx.restore();
  // near leg
  leg(o.tf, o.kf, ink, 5.6);
  // torso: the tailcoat
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(-6, hip + 4); ctx.lineTo(-7.5, hip - 22); ctx.quadraticCurveTo(-6, hip - 28, -1.5, hip - 28.5);
  ctx.lineTo(4, hip - 28.5); ctx.quadraticCurveTo(9, hip - 22, 8, hip - 15); ctx.lineTo(6.5, hip - 1); ctx.lineTo(4, hip + 5); ctx.closePath(); ctx.fill();
  if (!silhouette) {
    // white shirt and the untied bow tie
    ctx.fillStyle = C.skin;
    ctx.beginPath(); ctx.moveTo(1.5, hip - 28); ctx.lineTo(6.8, hip - 27.5); ctx.lineTo(5.2, hip - 15); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(3.8, hip - 26.5); ctx.lineTo(3.2 + Math.sin(p.hair.a * 2) * 0.8, hip - 18.5); ctx.moveTo(5, hip - 26.5); ctx.lineTo(6 + Math.sin(p.hair.a * 2 + 1) * 0.8, hip - 20); ctx.stroke();
  }
  // head
  const hx = 2.2, hy = hip - 36;
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(hx, hy, 7.2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx + 6.8, hy - 1); ctx.lineTo(hx + 9.2, hy + 1.8); ctx.lineTo(hx + 6.6, hy + 2.6); ctx.closePath(); ctx.fill();
  // hair: a messy dark mass with a forelock that swings
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(hx - 7.8, hy + 2.5); ctx.quadraticCurveTo(hx - 9.5, hy - 7, hx - 2, hy - 9.2);
  ctx.quadraticCurveTo(hx + 6, hy - 10.5, hx + 8.2, hy - 4.5);
  const fl = clamp(p.hair.a, -0.6, 0.8);
  ctx.quadraticCurveTo(hx + 9.5 + fl * 2, hy - 1 + fl * 2, hx + 6.5 + fl * 3, hy + 1.5 + fl * 3);
  ctx.quadraticCurveTo(hx + 4.5, hy - 4, hx + 1, hy - 3.5);
  ctx.quadraticCurveTo(hx - 3.5, hy - 1, hx - 4, hy + 4); ctx.closePath(); ctx.fill();
  if (!silhouette) { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(hx + 4.4, hy - 0.6, 0.95, 0, TAU); ctx.fill(); }
  // near arm
  arm(o.af, o.ef, ink, false);
  ctx.restore();
}

// ───────────── Neko ─────────────
export function drawNeko(ctx, n, glowK = 0) {
  if (!n.visible) return;
  ctx.save();
  ctx.translate(n.x, n.y); ctx.scale(n.face, 1);
  ctx.globalAlpha = n.alpha;
  const eye = (x, y, w = 2.3) => {
    const r = 9 + glowK * 6, gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, glow(0.55 + glowK * 0.3)); gr.addColorStop(1, glow(0));
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    const bl = n.blink > 0 ? 0.15 : 1;
    ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.ellipse(x, y, w, 1.7 * bl, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(x + 0.3, y, 0.55, 1.4 * bl, 0, 0, TAU); ctx.fill();
  };
  if (n.mode === 'eyes') { eye(-4, -9, 2.6); eye(5, -9, 2.6); ctx.restore(); return; }
  ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const rim = () => { ctx.strokeStyle = 'rgba(214,205,188,0.55)'; ctx.lineWidth = 1; };
  if (n.pose === 'sit') {
    // tail wrapped round the paws
    const sw = Math.sin(n.t * 1.6) * 2;
    ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-9, -2); ctx.bezierCurveTo(-19, 0, -14, 4, 2 + sw, 2.5); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-11, 0); ctx.bezierCurveTo(-13, -10, -9, -17, -2, -19.5); ctx.quadraticCurveTo(5, -21, 7, -14);
    ctx.lineTo(8, 0); ctx.closePath(); ctx.fill();
    rim(); ctx.beginPath(); ctx.moveTo(-10.5, -6); ctx.bezierCurveTo(-11, -13, -7, -18, -2, -19.5); ctx.stroke();
    ctx.fillStyle = C.ink;
    if (n.lookBack) {
      ctx.beginPath(); ctx.arc(2, -24, 7, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4, -27); ctx.lineTo(-3.5, -34); ctx.lineTo(1, -29.5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, -27); ctx.lineTo(7.5, -34); ctx.lineTo(3, -29.5); ctx.closePath(); ctx.fill();
      eye(-0.8, -24.5, 1.9); eye(4.8, -24.5, 1.9);
    } else {
      ctx.beginPath(); ctx.arc(4, -24, 7, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(9.5, -25); ctx.lineTo(12.5, -22.5); ctx.lineTo(9.5, -20.5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(1.5, -35); ctx.lineTo(5, -29.5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4.5, -29.5); ctx.lineTo(7.5, -35); ctx.lineTo(9, -27.5); ctx.closePath(); ctx.fill();
      eye(8, -25);
    }
    ctx.restore();
    return;
  }
  // walking, running or leaping
  const run = n.pose === 'run', air = n.pose === 'hop', ph = n.ph;
  const bob = run ? Math.abs(Math.sin(ph)) * 2 : 0;
  ctx.rotate(air ? clamp(n.tilt, -0.5, 0.5) : 0);
  // tail: a chain that streams behind
  ctx.lineWidth = 3.2; ctx.beginPath();
  let tx = -13, ty = -13 - bob, a = air ? -2.3 : run ? -1.95 : -2.5;
  ctx.moveTo(tx, ty);
  for (let i = 0; i < 5; i++) { a += 0.22 + Math.sin(n.t * 3 + i * 0.8) * 0.12; tx += Math.cos(a) * 5.5; ty += Math.sin(a) * 5.5; ctx.lineTo(tx, ty); }
  ctx.stroke();
  // legs
  ctx.lineWidth = 2.8;
  const legs = [[8, 0], [6, Math.PI], [-8, Math.PI / 2], [-10, Math.PI * 1.5]];
  for (const [x, o] of legs) {
    const sw = air ? (x > 0 ? 0.9 : -0.9) : run ? Math.sin(ph + o) * 0.7 : Math.sin(ph + o) * 0.35;
    ctx.beginPath(); ctx.moveTo(x, -9 - bob); ctx.lineTo(x + Math.sin(sw) * 10, -9 - bob + Math.cos(sw) * 10); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, -12 - bob, run ? 16 : 14.5, run ? 6.5 : 7.2, 0, 0, TAU); ctx.fill();
  rim(); ctx.beginPath(); ctx.ellipse(0, -12 - bob, run ? 16 : 14.5, run ? 6.5 : 7.2, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.beginPath(); ctx.arc(14, -18 - bob, 6.6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(19, -19 - bob); ctx.lineTo(22, -16.5 - bob); ctx.lineTo(19, -14.5 - bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(10.5, -22 - bob); ctx.lineTo(11.5, -29 - bob); ctx.lineTo(15, -23.5 - bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(14.5, -23.5 - bob); ctx.lineTo(17.5, -29 - bob); ctx.lineTo(18.5, -21.5 - bob); ctx.closePath(); ctx.fill();
  eye(17.5, -19 - bob);
  ctx.restore();
}

// ───────────── furniture and decor (world space) ─────────────
const stroke = (ctx, col = C.ink, w = 2) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };
/** an armchair whose seat top is at y (x is the centre) */
export function chair(ctx, x, y, w, col = C.ink) {
  ctx.fillStyle = col;
  roundRect(ctx, x - w / 2, y, w, 18, 5); ctx.fill();
  roundRect(ctx, x - w / 2 - 4, y - 34, 16, 52, 6); ctx.fill();
  roundRect(ctx, x + w / 2 - 12, y - 10, 14, 28, 6); ctx.fill();
  ctx.fillRect(x - w / 2 + 6, y + 18, 5, 12); ctx.fillRect(x + w / 2 - 11, y + 18, 5, 12);
}
export function doorRaft(ctx, x, y, w, col = C.ink) {
  ctx.fillStyle = col; roundRect(ctx, x - w / 2, y, w, 14, 3); ctx.fill();
  stroke(ctx, 'rgba(234,227,210,0.18)', 1.2);
  ctx.strokeRect(x - w / 2 + 8, y + 3, w / 2 - 14, 8); ctx.strokeRect(x + 6, y + 3, w / 2 - 14, 8);
  ctx.fillStyle = 'rgba(234,227,210,0.3)'; ctx.beginPath(); ctx.arc(x + w / 2 - 8, y + 7, 2, 0, TAU); ctx.fill();
}
export function plank(ctx, x, y, w, t, col = C.ink) {
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w, 11);
  ctx.fillStyle = C.faint; stroke(ctx, C.char, 1);
  for (let i = 0; i < 3; i++) {
    const px = x - w / 2 + 14 + i * (w / 3), sw = Math.sin(t * 1.5 + i * 2) * 3;
    ctx.beginPath(); ctx.moveTo(px, y + 11); ctx.lineTo(px + 14, y + 11); ctx.lineTo(px + 12 + sw, y + 32); ctx.lineTo(px - 2 + sw, y + 30); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
export function table(ctx, x, y, w, col = C.ink) {
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w, 9);
  ctx.fillRect(x - w / 2 + 8, y + 9, 5, 34); ctx.fillRect(x + w / 2 - 13, y + 9, 5, 34);
}
export function bookshelf(ctx, x, y, w, h, col = C.char) {
  ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = C.faint;
  const R = seeded(Math.round(x));
  for (let sy = y + 10; sy < y + h - 20; sy += 34) {
    let bx = x + 6;
    while (bx < x + w - 10) { const bw = 4 + R() * 6, bh = 16 + R() * 10; ctx.globalAlpha = 0.35 + R() * 0.3; ctx.fillRect(bx, sy + 26 - bh, bw, bh); bx += bw + 1.5; }
    ctx.globalAlpha = 1;
  }
}
export function frame(ctx, x, y, w, h, cat, col = C.char) {
  stroke(ctx, col, 3); ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = 'rgba(234,227,210,0.55)'; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  if (cat) {
    ctx.fillStyle = col;
    const cx = x + w / 2, cy = y + h - 6;
    ctx.beginPath(); ctx.moveTo(cx - 9, cy); ctx.bezierCurveTo(cx - 11, cy - 12, cx - 6, cy - 18, cx, cy - 18); ctx.quadraticCurveTo(cx + 6, cy - 17, cx + 6, cy); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 2, cy - 22, 6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 2, cy - 25); ctx.lineTo(cx - 1, cy - 31); ctx.lineTo(cx + 2, cy - 27); ctx.moveTo(cx + 3, cy - 27); ctx.lineTo(cx + 6, cy - 31); ctx.lineTo(cx + 7, cy - 24); ctx.fill();
  }
}
export function grandfatherClock(ctx, x, y, hands, t, col = C.char) {
  ctx.fillStyle = col;
  ctx.fillRect(x - 14, y - 150, 28, 150); roundRect(ctx, x - 20, y - 190, 40, 46, 8); ctx.fill();
  ctx.fillStyle = C.faint; ctx.beginPath(); ctx.arc(x, y - 167, 15, 0, TAU); ctx.fill();
  if (hands) {
    stroke(ctx, col, 1.6);
    const a1 = t * 0.05, a2 = t * 0.6;
    ctx.beginPath(); ctx.moveTo(x, y - 167); ctx.lineTo(x + Math.sin(a1) * 8, y - 167 - Math.cos(a1) * 8); ctx.moveTo(x, y - 167); ctx.lineTo(x + Math.sin(a2) * 12, y - 167 - Math.cos(a2) * 12); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(234,227,210,0.25)'; ctx.fillRect(x - 6, y - 120, 12, 70);
}
export function windowRain(ctx, x, y, w, h, t, night = true) {
  ctx.fillStyle = night ? '#a9a194' : C.faint; ctx.fillRect(x, y, w, h);
  const R = seeded(Math.round(x * 3));
  for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(234,227,210,0.35)'; const lx = x + R() * w, ly = y + h * 0.55 + R() * h * 0.4; ctx.beginPath(); ctx.arc(lx, ly, 1.5 + R() * 2.5, 0, TAU); ctx.fill(); }
  stroke(ctx, 'rgba(234,227,210,0.45)', 1);
  for (let i = 0; i < 26; i++) {
    const rx = x + ((R() * w + t * 30) % w), ry = y + ((R() * h + t * (240 + R() * 200)) % h);
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 1.5, ry + 10); ctx.stroke();
  }
  stroke(ctx, C.ink, 5); ctx.strokeRect(x, y, w, h);
  stroke(ctx, C.ink, 3); ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.moveTo(x, y + h * 0.45); ctx.lineTo(x + w, y + h * 0.45); ctx.stroke();
  ctx.fillStyle = C.ink; ctx.fillRect(x - 8, y + h, w + 16, 7);
}
export function floorLamp(ctx, x, y, on = true) {
  if (on) {
    const gr = ctx.createRadialGradient(x, y - 120, 0, x, y - 120, 150);
    gr.addColorStop(0, 'rgba(255,246,225,0.55)'); gr.addColorStop(1, 'rgba(255,246,225,0)');
    ctx.fillStyle = gr; ctx.fillRect(x - 150, y - 270, 300, 300);
  }
  ctx.fillStyle = C.ink; ctx.fillRect(x - 2, y - 118, 4, 118); ctx.fillRect(x - 14, y - 4, 28, 4);
  ctx.beginPath(); ctx.moveTo(x - 20, y - 112); ctx.lineTo(x + 20, y - 112); ctx.lineTo(x + 13, y - 140); ctx.lineTo(x - 13, y - 140); ctx.closePath(); ctx.fill();
}
/** grand piano in side view, keyboard at the left (x = keyboard end), floor at y */
export function grandPiano(ctx, x, y, lid = 0, cushion = true) {
  ctx.fillStyle = C.ink;
  ctx.beginPath(); ctx.moveTo(x, y - 88); ctx.lineTo(x + 220, y - 88); ctx.quadraticCurveTo(x + 262, y - 86, x + 250, y - 62); ctx.lineTo(x, y - 62); ctx.closePath(); ctx.fill();
  ctx.fillRect(x - 18, y - 74, 22, 12);
  for (const lx of [x + 6, x + 205]) { ctx.fillRect(lx, y - 62, 8, 56); ctx.fillRect(lx - 3, y - 8, 14, 8); }
  ctx.fillRect(x + 110, y - 62, 6, 46); ctx.fillRect(x + 100, y - 18, 26, 5);
  ctx.fillStyle = C.key; ctx.fillRect(x - 18, y - 76, 20, 3);
  ctx.save(); ctx.translate(x + 6, y - 88); ctx.rotate(-lid * 0.55);
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(220, 0); ctx.quadraticCurveTo(258, 2, 246, -6); ctx.lineTo(0, -5); ctx.closePath(); ctx.fill();
  if (cushion && lid < 0.05) { ctx.fillStyle = C.char; roundRect(ctx, 140, -18, 44, 13, 6); ctx.fill(); ctx.fillStyle = 'rgba(234,227,210,0.18)'; ctx.fillRect(150, -15, 22, 3); }
  ctx.restore();
  if (lid > 0.05) { stroke(ctx, C.ink, 3); ctx.beginPath(); ctx.moveTo(x + 200, y - 88); ctx.lineTo(x + 200 - 20 * lid, y - 88 - 90 * lid); ctx.stroke(); }
}
export function bench(ctx, x, y) { ctx.fillStyle = C.ink; ctx.fillRect(x - 22, y - 28, 44, 8); ctx.fillRect(x - 18, y - 20, 4, 20); ctx.fillRect(x + 14, y - 20, 4, 20); }
export function bowl(ctx, x, y) { ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(x - 13, y - 9); ctx.lineTo(x + 13, y - 9); ctx.lineTo(x + 9, y); ctx.lineTo(x - 9, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = C.mid; ctx.fillRect(x - 11, y - 9, 22, 2); }
export function coatRack(ctx, x, y) { stroke(ctx, C.ink, 4); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 150); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 140); ctx.lineTo(x - 12, y - 150); ctx.moveTo(x, y - 140); ctx.lineTo(x + 12, y - 150); ctx.stroke(); ctx.fillStyle = C.char; ctx.beginPath(); ctx.moveTo(x - 10, y - 146); ctx.quadraticCurveTo(x - 20, y - 90, x - 6, y - 60); ctx.lineTo(x + 2, y - 62); ctx.quadraticCurveTo(x - 8, y - 100, x - 2, y - 140); ctx.closePath(); ctx.fill(); }
export function doorway(ctx, x, y, w, h, open, col = C.ink) {
  ctx.fillStyle = open ? '#2a262c' : C.paper2; ctx.fillRect(x, y, w, h);
  stroke(ctx, col, 4); ctx.strokeRect(x, y, w, h);
  if (!open) { stroke(ctx, col, 1.5); ctx.strokeRect(x + 7, y + 8, w - 14, h * 0.4); ctx.strokeRect(x + 7, y + h * 0.52, w - 14, h * 0.38); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + w - 9, y + h * 0.5, 2.6, 0, TAU); ctx.fill(); }
}
export function wallLamp(ctx, x, y) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, 70);
  gr.addColorStop(0, 'rgba(255,248,230,0.5)'); gr.addColorStop(1, 'rgba(255,248,230,0)');
  ctx.fillStyle = gr; ctx.fillRect(x - 70, y - 70, 140, 140);
  ctx.fillStyle = C.char; ctx.fillRect(x - 2, y, 4, 14); ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.lineTo(x + 5, y - 12); ctx.lineTo(x - 5, y - 12); ctx.closePath(); ctx.fill();
}

// ───────────── backdrops ─────────────
export function drawSky(ctx, cam, moon = true) {
  ctx.drawImage(paperTex(), 0, 0);
  const cl = cloudTex(), cw = cl.width;
  let ox = -((cam.x * 0.06) % cw); if (ox > 0) ox -= cw;
  const oy = clamp(-cam.y * 0.03, -60, 60);
  ctx.globalAlpha = 0.9;
  ctx.drawImage(cl, ox, oy); ctx.drawImage(cl, ox + cw, oy);
  ctx.globalAlpha = 1;
  if (!moon) return;
  const mx = W * 0.76 - cam.x * 0.015, my = 150 - cam.y * 0.02;
  const halo = ctx.createRadialGradient(mx, my, 40, mx, my, 220);
  halo.addColorStop(0, glow(0.22)); halo.addColorStop(1, glow(0));
  ctx.fillStyle = halo; ctx.fillRect(mx - 220, my - 220, 440, 440);
  const body = ctx.createRadialGradient(mx - 14, my - 16, 8, mx, my, 62);
  body.addColorStop(0, '#f7dc8d'); body.addColorStop(1, '#efbd4c');
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(mx, my, 58, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(160,120,50,0.12)';
  for (const [dx, dy, r] of [[-18, -8, 11], [14, 16, 8], [20, -18, 6], [-6, 24, 5]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, TAU); ctx.fill(); }
}
/** pale fragments of rooms drifting far away (parallax) */
const FRAG_W = 2800;
let frags = null;
export function drawFragments(ctx, cam, t) {
  if (!frags) {
    const R = seeded(77); frags = [];
    const kinds = ['room', 'stairs', 'door', 'clock', 'window', 'chair', 'room', 'stairs'];
    for (let i = 0; i < 16; i++) frags.push({ k: kinds[i % kinds.length], x: (i / 16) * FRAG_W + R() * 120, y: 120 + R() * 380, s: 0.6 + R() * 0.7, r: (R() - 0.5) * 0.5, ph: R() * TAU });
  }
  const par = 0.32;
  ctx.save();
  stroke(ctx, 'rgba(110,100,90,0.32)', 2);
  for (const f of frags) {
    let sx = ((f.x - cam.x * par) % FRAG_W + FRAG_W) % FRAG_W - 200;
    if (sx > W + 200) continue;
    const sy = f.y - cam.y * 0.12 + Math.sin(t * 0.3 + f.ph) * 8;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(f.r + Math.sin(t * 0.2 + f.ph) * 0.05); ctx.scale(f.s, f.s);
    ctx.fillStyle = 'rgba(200,191,175,0.35)';
    if (f.k === 'room') { ctx.fillRect(-60, -40, 120, 80); ctx.strokeRect(-60, -40, 120, 80); ctx.strokeRect(-30, -22, 24, 30); ctx.beginPath(); ctx.moveTo(-70, 40); ctx.lineTo(70, 40); ctx.stroke(); }
    else if (f.k === 'stairs') { ctx.beginPath(); ctx.moveTo(-60, 40); for (let i = 0; i < 6; i++) { ctx.lineTo(-60 + i * 20, 40 - i * 14); ctx.lineTo(-40 + i * 20, 40 - i * 14); } ctx.stroke(); }
    else if (f.k === 'door') { ctx.fillRect(-18, -40, 36, 80); ctx.strokeRect(-18, -40, 36, 80); ctx.beginPath(); ctx.arc(10, 2, 2.5, 0, TAU); ctx.stroke(); }
    else if (f.k === 'clock') { ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16); ctx.moveTo(0, 0); ctx.lineTo(10, 4); ctx.stroke(); }
    else if (f.k === 'window') { ctx.fillRect(-26, -34, 52, 68); ctx.strokeRect(-26, -34, 52, 68); ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 34); ctx.moveTo(-26, 0); ctx.lineTo(26, 0); ctx.stroke(); }
    else if (f.k === 'chair') { ctx.strokeRect(-20, -10, 40, 12); ctx.strokeRect(-22, -40, 10, 42); ctx.beginPath(); ctx.moveTo(-16, 2); ctx.lineTo(-16, 22); ctx.moveTo(16, 2); ctx.lineTo(16, 22); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}
/** dark shapes hanging close to the camera */
export function drawForeground(ctx, cam, t, from, to) {
  const par = 1.25, R = seeded(911);
  ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
  for (let x = from; x < to; x += 700 + R() * 500) {
    const len = 40 + R() * 120, sx = x - cam.x * par, sw = Math.sin(t * 0.7 + x) * 0.04;
    if (sx < -80 || sx > W + 80) continue;
    ctx.save(); ctx.translate(sx, -cam.y * 0.15 - 10); ctx.rotate(sw);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-22, len + 26); ctx.lineTo(22, len + 26); ctx.lineTo(10, len); ctx.lineTo(-10, len); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
/** wallpaper wall with a ragged top edge */
export function wallpaper(ctx, x, y, w, h, seed, peel = 0) {
  ctx.fillStyle = C.paper2; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(150,140,125,0.12)';
  for (let sx = x + 12; sx < x + w; sx += 46) ctx.fillRect(sx, y, 10, h);
  ctx.fillStyle = 'rgba(150,140,125,0.1)';
  const R = seeded(seed);
  for (let sx = x + 30; sx < x + w; sx += 46) for (let sy = y + 30; sy < y + h; sy += 60) { ctx.beginPath(); ctx.arc(sx + 5, sy, 3.5, 0, TAU); ctx.fill(); }
  if (peel) {
    ctx.fillStyle = C.paper; stroke(ctx, 'rgba(95,89,82,0.35)', 1);
    for (let i = 0; i < peel; i++) {
      const px = x + R() * w, py = y + 20 + R() * (h * 0.5), pw = 14 + R() * 16, ph = 40 + R() * 80;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + pw, py); ctx.quadraticCurveTo(px + pw + 8, py + ph * 0.7, px + pw * 0.5, py + ph); ctx.quadraticCurveTo(px - 4, py + ph * 0.6, px, py); ctx.fill(); ctx.stroke();
      stroke(ctx, 'rgba(95,89,82,0.25)', 0.8);
      for (let l = 0; l < 4; l++) { ctx.beginPath(); ctx.moveTo(px + 3, py + 10 + l * 7); ctx.lineTo(px + pw - 3, py + 10 + l * 7); ctx.stroke(); }
      stroke(ctx, 'rgba(95,89,82,0.35)', 1);
    }
  }
}
