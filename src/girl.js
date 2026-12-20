// The pianist (a young woman in a black dress), cut from pianist_parts_v2.png. Every piece was
// lined up against the standing figure drawn on the same sheet, so at rest the rig redraws that
// figure: joints are measured on it in sheet px (from her near hip joint) and the whole body is
// scaled by RIG.K into world px (she stands about 86 px tall).
// Neko is drawn from neko_parts.png (walking) and neko_ref.png (sitting, looking back, leaping).
import { ART, drawPart, partSize } from './art.js';
import { P, glow } from './const.js';
import { clamp } from './util.js';

const SN = 0.052;   // Neko's parts
const SR = 0.075;   // Neko's reference poses

/**
 * K: world px per sheet px. legX: her near hip, world px from her centre. Joints in sheet px from
 * that hip. Pieces: a = the joint the piece hangs from, e = where the next joint sits on it (both
 * 0..1 of its box), s = its scale on her figure (the sheet drew the limbs short and wide, so they
 * are stretched to her drawing's proportions).
 */
export const RIG = {
  K: 0.096, legX: -2.4, hipFar: 6,
  sit: { hip: -24, flare: 1, rot: -0.35, sx: 1, sy: 0.95 },   // at the piano: the full skirt draped over her lap
  waist: [36, -88], skirt: [36, -100], neck: [23, -257], shoulder: [-9, -237], shoulderFar: [-2, -235],
  piece: {
    head: { a: [0.522, 0.916], s: [1.1, 1.1] },
    bodice2: { a: [0.535, 0.966], s: [1.04, 1.04] },
    skirt2: { a: [0.526, 0], s: [1.07, 1.09] },
    skirt2Flare: { a: [0.557, 0.02], s: [0.98, 1] },
    thigh2A: { a: [0.55, 0.07], e: [0.507, 0.926], s: [1, 0.92] },
    thigh2B: { a: [0.52, 0.07], e: [0.493, 0.926], s: [1, 0.92] },
    shin2A: { a: [0.508, 0.108], e: [0.523, 0.925], s: [0.94, 1.25] },
    shin2B: { a: [0.508, 0.109], e: [0.492, 0.929], s: [0.94, 1.25] },
    shoe2A: { a: [0.2, 0.04], s: [1.015, 1.015] },
    shoe2B: { a: [0.2, 0.06], s: [1, 1] },
    upper2A: { a: [0.49, 0.09], e: [0.44, 0.83], s: [0.88, 1.42] },
    upper2B: { a: [0.52, 0.09], e: [0.567, 0.823], s: [0.88, 1.42] },
    fore2Bell: { a: [0.275, 0.12], e: [0.42, 0.92], s: [0.86, 1.2], bell: [0.74, 0.9] },
    fore2A: { a: [0.41, 0.12], e: [0.62, 0.935], s: [0.86, 1.2] },
    hand2A: { a: [0.37, 0.1], s: [1.2, 1.2] },
    hand2B: { a: [0.35, 0.1], s: [1.2, 1.2] },
    hand2Reach: { a: [0.136, 0.35], s: [1.2, 1.2] },
    hand2Play: { a: [0.13, 0.45], s: [1.2, 1.2] },
  },
};
const spec = (k) => RIG.piece[k.startsWith('head2') ? 'head' : k.replace(/Dark$/, '')];

/** draws piece k with its joint at (x, y), turned `ang` forward from how it hangs on the sheet */
function seg(ctx, k, x, y, ang, sx = 1, sy = 1) {
  const sp = spec(k);
  drawPart(ctx, k, x, y, -ang, RIG.K, sp.a[0], sp.a[1], sp.s[0] * sx, sp.s[1] * sy);
}
/** where a point of piece k (by default the next joint) lands when it hangs from (x, y) at `ang` */
function pointOn(k, x, y, ang, pt = spec(k).e) {
  const sp = spec(k), { w, h } = partSize(k), K = RIG.K;
  const dx = (pt[0] - sp.a[0]) * w * sp.s[0] * K, dy = (pt[1] - sp.a[1]) * h * sp.s[1] * K;
  const c = Math.cos(ang), s = Math.sin(ang);
  return [x + c * dx + s * dy, y - s * dx + c * dy];
}
const soleDepth = () => { const sp = spec('shoe2A'); return (1 - sp.a[1]) * partSize('shoe2A').h * sp.s[1] * RIG.K; };
/** knee and ankle of a leg hanging from (hx, hy): thigh angle a forward, knee bent k back */
function legPoints(hx, hy, a, k, far) {
  const knee = pointOn(far ? 'thigh2B' : 'thigh2A', hx, hy, a);
  return [knee, pointOn(far ? 'shin2B' : 'shin2A', knee[0], knee[1], a - k)];
}

function girlPose(p) {
  const s = clamp(Math.abs(p.vx) / P.runMax, 0, 1.2), ph = p.runPh, air = !p.grounded && p.state !== 'rail';
  // standing as in her drawing: arms hanging a little forward, the far leg a step ahead
  const o = { tf: 0, kf: 0.02, tb: 0.02, kb: 0.03, af: 0.14, ef: 0.14, ab: 0.06, eb: 0.1, ground: true, hand: 'relaxed', head: 'head2Calm', headRot: 0 };
  if (p.pose === 'sit') Object.assign(o, { sit: true, tf: 1.45, kf: 1.5, tb: 1.38, kb: 1.42, af: 0.45, ef: 1.1, ab: 0.4, eb: 1.15, hand: 'play', ground: false });
  else if (p.state === 'rail') Object.assign(o, { tf: 0.85, kf: 1.4, tb: 0.2, kb: 1.25, af: 1.2, ef: 0.25, ab: -1.1, eb: 0.25 });
  else if (p.state === 'dash') Object.assign(o, { tf: 0.8, kf: 1.3, tb: -0.55, kb: 0.45, af: -1.0, ef: 0.25, ab: -1.25, eb: 0.2, ground: false, head: 'head2Startled' });
  else if (air) {
    if (p.sustaining) Object.assign(o, { tf: 0.18, kf: 0.5, tb: 0.04, kb: 0.7, af: 1.8, ef: 0.12, ab: -1.8, eb: 0.12, head: 'head2Closed', headRot: -0.1, ground: false });
    else if (p.vy < 0) Object.assign(o, { tf: 0.6, kf: 1.15, tb: -0.22, kb: 0.45, af: 1.7, ef: 0.35, ab: -0.6, eb: 0.3, hand: 'reach', ground: false });
    else Object.assign(o, { tf: 0.32, kf: 0.45, tb: -0.18, kb: 0.62, af: 1.1, ef: 0.25, ab: -0.95, eb: 0.2, ground: false, head: p.vy > 650 ? 'head2Startled' : 'head2Calm' });
  } else if (s > 0.02) {
    const k = Math.sqrt(Math.min(1, s));
    Object.assign(o, {
      tf: 0.5 * Math.sin(ph) * k, kf: k * (0.1 + 0.95 * Math.max(0, Math.cos(ph))),
      tb: 0.5 * Math.sin(ph + Math.PI) * k, kb: k * (0.1 + 0.95 * Math.max(0, Math.cos(ph + Math.PI))),
      af: 0.14 - 0.08 * k - 0.42 * Math.sin(ph) * k, ef: 0.14 + 0.4 * k, ab: 0.42 * Math.sin(ph) * k - 0.04, eb: 0.2 + 0.35 * k,
    });
  }
  if (p.blink > 0 && o.head === 'head2Calm') o.head = 'head2Closed';
  if (p.state === 'fade' || p.playing) o.head = 'head2Closed';
  // the dress swings behind her when she runs, and billows (the flared skirt) when she leaves the ground
  const st = RIG.sit;
  o.flare = o.sit ? st.flare : clamp(p.flare ?? (air || p.state === 'dash' ? 1 : 0), 0, 1);
  o.skRot = clamp(p.coat.a * 0.2, -0.2, 0.35) + Math.sin(p.anim * 2.1) * 0.012;
  o.skX = 1 + Math.min(s, 1) * 0.06;
  o.skY = 1 - Math.min(s, 1) * 0.03;
  o.flRot = o.sit ? st.rot : o.skRot * 0.5;
  o.flX = o.sit ? st.sx : 1; o.flY = o.sit ? st.sy : 1;
  o.headRot -= p.lean * 0.3;
  return o;
}

export function drawGirl(ctx, p, alpha = 1) {
  const R = RIG, K = R.K, o = girlPose(p), hipN = R.legX, hipF = R.legX + R.hipFar * K;
  let hip;
  if (o.sit) hip = R.sit.hip;
  else if (o.ground) hip = -(Math.max(legPoints(hipN, 0, o.tf, o.kf, false)[1][1], legPoints(hipF, 0, o.tb, o.kb, true)[1][1]) + soleDepth());
  else hip = -(legPoints(hipN, 0, 0, 0, false)[1][1] * 0.95 + soleDepth());
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y); ctx.scale(p.face, 1);
  ctx.scale(1 + p.squash * 0.4, 1 - p.squash);
  ctx.rotate(p.lean);
  const breathe = o.ground && !o.sit ? Math.sin(p.anim * 2) * 0.25 : 0;
  const at = ([x, y], b = 0) => [hipN + x * K, hip + y * K + b];
  // the far arm is hidden behind her body unless it swings wide (running, jumping, floating)
  const farA = o.ground && !o.sit && p.state !== 'rail' ? clamp((Math.abs(o.ab - 0.06) - 0.14) / 0.2, 0, 1) : 1;
  if (farA > 0.01) { ctx.save(); ctx.globalAlpha *= farA; arm(ctx, at(R.shoulderFar, breathe), o.ab, o.eb, true, o); ctx.restore(); }
  leg(ctx, hipF, hip, o.tb, o.kb, true);
  leg(ctx, hipN, hip, o.tf, o.kf, false);
  skirt(ctx, at(R.skirt), o);
  const w = at(R.waist, breathe * 0.3), n = at(R.neck, breathe);
  seg(ctx, 'bodice2', w[0], w[1], 0);
  seg(ctx, o.head, n[0], n[1], -o.headRot);
  arm(ctx, at(R.shoulder, breathe), o.af, o.ef, false, o);
  ctx.restore();
}
/** the hanging skirt, swapped for the flared one (a short cross-fade around f = 0.5) as she leaves the ground */
function skirt(ctx, [x, y], o) {
  const f = o.flare, a = clamp(3 - 4 * f, 0, 1), b = clamp(4 * f - 1, 0, 1);
  if (a > 0) { ctx.save(); ctx.globalAlpha *= a; seg(ctx, 'skirt2', x, y, -o.skRot, o.skX, o.skY); ctx.restore(); }
  if (b > 0) { ctx.save(); ctx.globalAlpha *= b; seg(ctx, 'skirt2Flare', x, y, -o.flRot, o.flX * (0.9 + 0.1 * f), o.flY * (0.92 + 0.08 * f)); ctx.restore(); }
}
function leg(ctx, hx, hy, a, k, far) {
  const d = far ? 'Dark' : '', th = (far ? 'thigh2B' : 'thigh2A') + d, sh = (far ? 'shin2B' : 'shin2A') + d;
  const [knee, ankle] = legPoints(hx, hy, a, k, far);
  seg(ctx, th, hx, hy, a);
  seg(ctx, sh, knee[0], knee[1], a - k);   // the shin's rounded top covers the thigh's end: the knee
  seg(ctx, (far ? 'shoe2B' : 'shoe2A') + d, ankle[0], ankle[1], (a - k) * 0.3);
}
function arm(ctx, [sx, sy], a, e, far, o) {
  const d = far ? 'Dark' : '', up = (far ? 'upper2B' : 'upper2A') + d, fo = (far ? 'fore2A' : 'fore2Bell') + d, fa = a + e;
  const el = pointOn(up, sx, sy, a), wr = pointOn(fo, el[0], el[1], fa);
  seg(ctx, up, sx, sy, a);
  seg(ctx, fo, el[0], el[1], fa);
  if (o.hand === 'reach') seg(ctx, 'hand2Reach' + d, wr[0], wr[1], fa - Math.PI / 2);
  else if (o.hand === 'play') seg(ctx, 'hand2Play' + d, wr[0], wr[1], fa - Math.PI / 2);
  else seg(ctx, far ? 'hand2BDark' : 'hand2A', wr[0], wr[1], fa - 0.03);
  if (!far) {   // Neko's bell, tied at her wrist: a faint warm glow
    const [bx, by] = pointOn(fo, el[0], el[1], fa, spec(fo).bell), r = 3.2;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, r); g.addColorStop(0, glow(0.22)); g.addColorStop(1, glow(0));
    ctx.fillStyle = g; ctx.fillRect(bx - r, by - r, 2 * r, 2 * r);
  }
}

// ───────────── Neko ─────────────
/** a painted limb segment hanging from its top joint, rotated `ang` forward from straight down */
function limb(ctx, k, x, y, ang, s) {
  const p = ART.part[k];
  if (!p) return;
  const m = p.m;
  drawPart(ctx, k, x, y, -ang, s, m.tx, m.top + 0.05 * (m.bot - m.top));
}
function eyeGlow(ctx, x, y, k) {
  if (k <= 0.02) return;
  const r = 6 + k * 5, g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, glow(0.45 * k)); g.addColorStop(1, glow(0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
/** a reference pose drawn with its feet at (0, 0) */
function refPose(ctx, k, ax, ay) { drawPart(ctx, k, 0, 0, 0, SR, ax, ay); }

export function drawNekoArt(ctx, n, glowK = 0) {
  if (!n.visible) return;
  ctx.save();
  ctx.translate(n.x, n.y); ctx.scale(n.face, 1);
  ctx.globalAlpha = n.alpha;
  if (n.mode === 'eyes') {
    for (const ex of [-3.2, 3.2]) {
      const g = ctx.createRadialGradient(ex, -7, 0, ex, -7, 9);
      g.addColorStop(0, glow(0.75)); g.addColorStop(1, glow(0));
      ctx.fillStyle = g; ctx.fillRect(ex - 9, -16, 18, 18);
      ctx.fillStyle = '#f7d36e'; ctx.beginPath(); ctx.ellipse(ex, -7, 2.2, n.blink > 0 ? 0.3 : 1.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#17151b'; ctx.beginPath(); ctx.ellipse(ex + 0.2, -7, 0.45, n.blink > 0 ? 0.2 : 1.2, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return;
  }
  if (n.pose === 'sit') {
    if (n.lookBack) { refPose(ctx, 'look', 0.52, 0.98); eyeGlow(ctx, 8, -21, glowK); }
    else { refPose(ctx, 'sit', 0.5, 0.98); eyeGlow(ctx, 5, -22.5, glowK); }
  } else if (n.pose === 'hop') {
    ctx.translate(0, -12); ctx.rotate(clamp(n.tilt, -0.45, 0.45));
    refPose(ctx, 'leap', 0.5, 0.5);
    eyeGlow(ctx, 13, -6, glowK);
  } else drawNekoWalk(ctx, n, glowK);
  ctx.restore();
}
/** a simple four-legged walk/run cycle from the part sheet */
function drawNekoWalk(ctx, n, glowK) {
  const run = n.pose === 'run', ph = n.ph, amp = run ? 0.75 : 0.42;
  const bob = Math.abs(Math.sin(ph)) * (run ? 1.6 : 0.6);
  const legLen = 15.5, by = -legLen - 3 - bob;
  const fx = 7, hx = -7;
  // tail: a chain of five pieces streaming back and up
  let tx = -10.5, ty = by - 2.5, a = run ? -2.85 : -2.2;
  const tails = [];
  for (const i of [1, 2, 3, 5]) {
    const k = 'tail' + i, p = ART.part[k], L = (p.w - p.pad * 2) * SN * 0.4 * 0.8;
    tails.push([k, tx, ty, a]);
    tx += Math.cos(a) * L; ty += Math.sin(a) * L;
    a += (run ? 0.08 : 0.5) + Math.sin(n.t * 3 + i * 0.9) * 0.12;
  }
  for (const [k, x, y, r] of tails) drawPart(ctx, k, x, y, r, SN, 0.03, 0.5, 0.4, 1);
  // far legs, body, near legs
  const legs = (far) => {
    const o = far ? Math.PI : 0;
    const fa = Math.sin(ph + o) * amp, ha = Math.sin(ph + o + Math.PI * 0.85) * amp;
    limb(ctx, far ? 'fUpperBDark' : 'fUpperA', fx + (far ? -1 : 0), by + 1, fa, SN);
    const fkx = fx + (far ? -1 : 0) + Math.sin(fa) * 8.2, fky = by + 1 + Math.cos(fa) * 8.2;
    limb(ctx, far ? 'fLowerBDark' : 'fLowerA', fkx, fky, fa * 0.4 - Math.max(0, -Math.cos(ph + o)) * 0.6, SN);
    limb(ctx, far ? 'hThighBDark' : 'hThighA', hx + (far ? 1 : 0), by, ha + 0.25, SN);
    const hkx = hx + (far ? 1 : 0) + Math.sin(ha + 0.25) * 8.5, hky = by + Math.cos(ha + 0.25) * 8.5;
    const la = ha - 0.55;
    limb(ctx, far ? 'hLowerBDark' : 'hLowerA', hkx, hky, la, SN);
    const fp = ART.part.hLowerA.m, llen = (fp.bot - fp.top) * (ART.part.hLowerA.h - 8) * SN * 0.88;
    const hx2 = hkx + Math.sin(la) * llen, hy2 = hky + Math.cos(la) * llen;
    drawPart(ctx, far ? 'hFootBDark' : 'hFootA', hx2, hy2, Math.PI / 2 - (0.75 + Math.max(0, Math.sin(ph + o)) * 0.4), SN, 0.1, 0.3);
  };
  legs(true);
  drawPart(ctx, 'body', 0, by, 0, SN, 0.5, 0.42);
  legs(false);
  drawPart(ctx, n.blink > 0 ? 'nHeadClosed' : 'nHeadOpen', 10.5, by - 2.5 + bob * 0.3, run ? 0.08 : -0.05, SN, 0.32, 0.82);
  eyeGlow(ctx, 14.5, by - 9, glowK);
}
