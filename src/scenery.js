// Painted scenery from the round 1 art: parallax sky, drifting fragments and foreground
// curtains for the dream; tiled walls; the apartment backdrop; title and end screens.
import { W, H, C, glow } from './const.js';
import { ART, drawPart } from './art.js';
import { clamp } from './util.js';

const img = (n) => ART.img[n];

/** dream sky: one wide painting that drifts slowly; the moon arrives as you travel */
export function drawSkyArt(ctx, cam, levelW) {
  const sky = img('bg_dream_sky');
  if (!sky) return false;
  const par = 0.035, need = W + Math.max(0, levelW - W) * par;
  const s = Math.max(H * 1.08 / sky.height, need / sky.width);
  const x = -cam.x * par, y = -clamp(cam.y * 0.03, 0, 40) - 10;
  ctx.drawImage(sky, x, y, sky.width * s, sky.height * s);
  return true;
}
/** pale fragments of rooms, tiled, at middle distance */
export function drawMidArt(ctx, cam, t) {
  const mid = img('bg_dream_mid');
  if (!mid) return false;
  const s = 0.46, w = mid.width * s, h = mid.height * s, gap = 320, span = w + gap, par = 0.18;
  let x0 = -((cam.x * par) % span);
  if (x0 > 0) x0 -= span;
  const y = 20 - cam.y * 0.06 + Math.sin(t * 0.25) * 6;
  ctx.save(); ctx.globalAlpha = 0.3;
  for (let x = x0, i = 0; x < W; x += span, i++) {
    const flip = Math.floor((cam.x * par + x - x0) / span) % 2 === 1;
    if (flip) { ctx.save(); ctx.translate(x + w, y + (i % 2) * 30); ctx.scale(-1, 1); ctx.drawImage(mid, 0, 0, w, h); ctx.restore(); }
    else ctx.drawImage(mid, x, y + (i % 2) * 30, w, h);
  }
  ctx.restore();
  return true;
}
/** torn curtains and hanging lamps at the top, a few lost things along the bottom */
export function drawFgArt(ctx, cam) {
  const fg = img('bg_dream_fg');
  if (!fg) return false;
  const s = H / fg.height, w = fg.width * s, par = 1.2;
  let x0 = -((cam.x * par) % w);
  if (x0 > 0) x0 -= w;
  const y = clamp(-cam.y * 0.04, -30, 10) - 6;
  ctx.save(); ctx.globalAlpha = 0.92;
  for (let x = x0; x < W; x += w) ctx.drawImage(fg, x, y, w, H + 12);
  ctx.restore();
  return true;
}
/** fill a world rect with a source region of an image, tiled, alternate tiles mirrored so seams match */
export function wallTiles(ctx, name, src, x, y, w, h, alpha = 1) {
  const im = img(name);
  if (!im) return false;
  const [sx, sy, sw, sh] = src, s = h / sh, tw = sw * s;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let i = 0, tx = x; tx < x + w; i++, tx += tw) {
    if (i % 2) { ctx.save(); ctx.translate(tx + tw, y); ctx.scale(-1, 1); ctx.drawImage(im, sx, sy, sw, sh, 0, 0, tw, h); ctx.restore(); }
    else ctx.drawImage(im, sx, sy, sw, sh, tx, y, tw, h);
  }
  ctx.restore();
  return true;
}
/** the apartment wall, mirrored so the door is on the left; floor line at world y `floorY` */
export function drawApartmentArt(ctx, x, floorY, width) {
  const im = img('bg_apartment');
  if (!im) return false;
  const s = width / im.width, top = floorY - 880 * s;
  ctx.save(); ctx.translate(x + width, top); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, width, im.height * s); ctx.restore();
  return true;
}

// ───────────── title and end ─────────────
export function drawTitleArt(ctx, G) {
  const ka = img('key_art'), logo = img('logo');
  if (!ka) return false;
  const s = W / ka.width, h = ka.height * s, drift = Math.sin(G.time * 0.08) * 6;
  ctx.drawImage(ka, -6 + drift, (H - h) / 2 - 10, W + 12, h + 12);
  const fade = ctx.createLinearGradient(0, 0, W * 0.55, 0);
  fade.addColorStop(0, 'rgba(234,227,210,0.55)'); fade.addColorStop(1, 'rgba(234,227,210,0)');
  ctx.fillStyle = fade; ctx.fillRect(0, 0, W * 0.6, H);
  if (logo) {
    const a = clamp(G.titleT / 2, 0, 1), lw = 470, ls = lw / 1384;
    ctx.save(); ctx.globalAlpha = a;
    ctx.drawImage(logo, 86, 60, 1384, 878, 70, 70, lw, 878 * ls);
    ctx.restore();
  }
  return true;
}
export function drawEndArt(ctx, G, a) {
  const mem = img('memory_4');
  if (!mem) return;
  const pol = ART.part.polaroid;
  ctx.save(); ctx.globalAlpha = a;
  const x = 150, y = 150, size = 400;
  if (pol) {
    ctx.save(); ctx.translate(x + size / 2, y + size / 2 + 22); ctx.rotate(-0.04);
    drawPart(ctx, 'polaroid', 0, 0, 0, (size * 1.18) / (pol.w - 8), 0.5, 0.5);
    ctx.restore();
  }
  ctx.save(); ctx.translate(x + size / 2, y + size / 2); ctx.rotate(-0.04);
  ctx.drawImage(mem, -size / 2 + 4, -size / 2 - 2, size - 8, size - 8);
  ctx.restore();
  ctx.restore();
}
export { glow, C };
