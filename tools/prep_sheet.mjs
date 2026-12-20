// Makes the game's copy of the pianist's round 2 parts sheet:   node tools/prep_sheet.mjs
//   art/raw/CODA_round2/pianist_parts_v2.png  (as generated)  ->  art/CODA_round2/pianist_parts_v2.png
// - solid interiors: the generator left the inside of every shape at alpha ~249, so overlapping
//   pieces showed through each other a little
// - the limbs' open tube ends (the cross-section ellipses at the top of each thigh and shin and the
//   bottom of each upper arm, and the pale end caps of the forearms) closed into rounded domes of
//   the same fabric, so the knees and elbows read as joints when the rig bends them
import { fileURLToPath } from 'node:url';
import { readPNG, writePNG } from './png.mjs';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const src = process.argv[2] || here('../art/raw/CODA_round2/pianist_parts_v2.png');
const dst = process.argv[3] || here('../art/CODA_round2/pianist_parts_v2.png');
const S = readPNG(src), { w, d } = S;
for (let i = 3; i < d.length; i += 4) d[i] = Math.max(0, Math.min(255, Math.round((d[i] - 6) * 255 / 234)));
const A = (x, y) => d[(y * w + x) * 4 + 3];
function rowExt(y, x0, x1) { let a = -1, b = -1; for (let x = x0; x <= x1; x++) if (A(x, y) > 128) { if (a < 0) a = x; b = x; } return [a, b]; }
function dome([bx, by, bw, bh], cap, rise, dir = 1) {
  // Closes a limb's open tube end into a rounded dome. dir 1: the top end, -1: the bottom end.
  // cap: rows from that end that hold the drawn ellipse/cap; the dome rises `rise` px beyond the
  // base row. Its fabric is copied from further along the limb (shifted, not mirrored, so no seam
  // shows) and cross-faded into the original over a few rows past the base.
  const end = dir > 0 ? by : by + bh - 1, base = end + dir * cap, [l, r] = rowExt(base + dir * 6, bx - 2, bx + bw + 2);
  const cx = (l + r) / 2, hw = (r - l) / 2 + 0.5, T = cap + 8, src = new Uint8Array(d), FADE = 6;
  for (let i = -2; i < cap + FADE; i++) {
    const y = end + dir * i;            // walking from the end toward the limb's middle
    for (let x = bx - 2; x <= bx + bw + 2; x++) {
      const q = (y * w + x) * 4, sq = ((y + dir * T) * w + x) * 4;
      if (i >= cap) {   // past the base: blend the shifted fabric into the original
        const k = (i - cap + 1) / (FADE + 1);
        if (src[q + 3] > 0) for (let c = 0; c < 3; c++) d[q + c] = Math.round(src[sq + c] * (1 - k) + src[q + c] * k);
        continue;
      }
      const u = (x + 0.5 - cx) / hw, v = (cap - i - 0.5) / rise, r2 = u * u + v * v;
      if (r2 >= 1.05 || v > 1.06) { d[q + 3] = 0; continue; }
      const edge = Math.max(0, Math.min(1, (Math.sqrt(r2) - 0.86) / 0.12));
      const shade = 0.84 + 0.16 * (1 - v);
      for (let c = 0; c < 3; c++) d[q + c] = Math.round(src[sq + c] * shade * (1 - edge) + [44, 41, 39][c] * edge);
      d[q + 3] = Math.round(255 * Math.max(0, Math.min(1, (1.05 - r2) / 0.09)) * (src[sq + 3] / 255));
    }
  }
}
const SHIN = [[747, 737, 64, 240], [883, 738, 63, 238]], THIGH = [[431, 720, 71, 258], [568, 721, 71, 257]];
const FORE = [[695, 563, 46, 124], [810, 563, 69, 125]], UPPER = [[430, 552, 51, 131], [540, 554, 52, 130]];
for (const b of SHIN) dome(b, 26, 15);
for (const b of THIGH) dome(b, 30, 17);
for (const b of FORE) dome(b, 15, 13);
for (const b of UPPER) dome(b, 22, 13, -1);
writePNG(dst, S);
console.log('wrote', dst);
