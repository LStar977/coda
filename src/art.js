// The GPT art: loads the sheets, cuts each piece into its own canvas (with a dark copy for limbs
// on the far side of the body), and keeps the backgrounds whole. Boxes were found by alpha
// connected-components on each sheet: [x, y, w, h] in sheet pixels.
// Round 1 is used as delivered. The pianist comes from round 2's pianist_parts_v2.png, in the copy
// tools/prep_sheet.mjs makes (solid interiors, and the open tube ends of her limbs closed off).
const DIR = new URL('../art/raw/CODA_round1/', import.meta.url).href;
const SRC = { pianist_parts_v2: new URL('../art/CODA_round2/', import.meta.url).href };

const CROPS = {
  pianist_parts_v2: {
    ref2: [79, 67, 226, 898],
    head2Calm: [465, 49, 134, 140], head2Closed: [779, 49, 135, 140], head2Startled: [1103, 49, 133, 140],
    bodice2: [477, 252, 113, 174], skirt2: [717, 242, 210, 283], skirt2Flare: [1022, 240, 361, 287],
    upper2A: [430, 552, 51, 131], upper2B: [540, 554, 52, 130], fore2A: [695, 563, 46, 124], fore2Bell: [810, 563, 69, 125],
    hand2A: [968, 585, 34, 78], hand2B: [1071, 585, 35, 78], hand2Reach: [1200, 599, 81, 40], hand2Play: [1370, 600, 85, 31],
    thigh2A: [431, 720, 71, 258], thigh2B: [568, 721, 71, 257], shin2A: [747, 737, 64, 240], shin2B: [883, 738, 63, 238],
    shoe2A: [1081, 837, 111, 48], shoe2B: [1272, 835, 111, 50],
  },
  neko_parts: {
    nHeadOpen: [284, 14, 198, 234], nHeadClosed: [680, 24, 202, 220], nHeadFront: [1052, 10, 208, 246], body: [526, 266, 442, 172],
    fUpperA: [384, 466, 92, 188], fUpperB: [592, 466, 92, 188], fLowerA: [820, 466, 94, 194], fLowerB: [1012, 464, 90, 196],
    hThighA: [138, 670, 144, 210], hThighB: [378, 674, 130, 206], hLowerA: [640, 690, 82, 176], hLowerB: [812, 690, 74, 174],
    hFootA: [1018, 730, 164, 110], hFootB: [1230, 730, 172, 110],
    tail1: [56, 918, 272, 74], tail2: [390, 926, 258, 58], tail3: [704, 932, 254, 46], tail4: [1002, 938, 208, 34], tail5: [1268, 920, 212, 54],
  },
  neko_ref: {
    sit: [140, 72, 198, 382], walk: [436, 148, 452, 280], run: [978, 194, 526, 182], leap: [56, 558, 474, 320], sleep: [622, 652, 354, 216], look: [1046, 530, 414, 366],
  },
  objects_platforms: {
    whiteKey: [42, 72, 414, 80], blackKey: [556, 62, 218, 88], keyRow: [884, 48, 602, 112], hammer: [106, 212, 76, 312],
    hammerRod: [106, 212, 76, 214], hammerHead: [106, 426, 76, 98],
    metroBody: [332, 222, 228, 298], metroArm: [676, 218, 36, 288], string: [840, 314, 632, 92], pedal: [42, 576, 260, 176],
    plank: [346, 604, 370, 162], chairRaft: [764, 528, 236, 252], doorRaft: [1044, 600, 460, 120],
    page1: [132, 812, 308, 176], page2: [578, 848, 356, 108], page3: [1042, 792, 268, 196],
  },
  objects_pickups: {
    note: [84, 222, 144, 174], candleOff: [334, 164, 202, 270], candleOn: [612, 190, 206, 244], polaroid: [882, 166, 244, 266],
    cushion: [1184, 222, 318, 188], bowl: [42, 670, 232, 132], mouse: [302, 672, 264, 172], yarn: [606, 638, 242, 206],
    stand: [888, 514, 272, 384], bell: [1202, 584, 288, 260],
  },
  dissonance: {
    wrongFull: [154, 38, 388, 386], hushFull: [800, 56, 518, 354], wnBody: [70, 472, 206, 168], wnStem: [416, 434, 238, 230],
    wnLeg1: [108, 700, 82, 122], wnLeg2: [232, 700, 50, 124], wnLeg3: [332, 698, 48, 126], wnLeg4: [440, 698, 32, 126],
    hushBody: [760, 428, 296, 342], strip1: [1166, 434, 318, 94], strip2: [1162, 554, 290, 74], strip3: [1192, 660, 196, 62],
    freedNote: [682, 800, 164, 192],
  },
  grand_piano: { pianoOpen: [806, 72, 704, 624], pianoClosed: [32, 262, 698, 434], bench: [610, 762, 314, 230] },
  apartment_props: {
    armchair: [100, 58, 280, 294], sideTable: [444, 154, 158, 194], floorLamp: [656, 16, 152, 334], bookshelf: [896, 16, 270, 334],
    clock: [1280, 10, 130, 344], window: [64, 396, 298, 318], coatRack: [436, 386, 120, 334], doorClosed: [634, 394, 218, 320],
    doorOpen: [932, 394, 244, 334], frameCat: [1242, 420, 216, 262], frameEmpty: [146, 750, 226, 260], vase: [468, 742, 202, 264],
    scratchPost: [780, 748, 206, 260], books: [1104, 780, 272, 220],
  },
  silence: {
    wave: [0, 0, 1010, 1024], splash: [1040, 60, 420, 340],
    scrap1: [958, 440, 210, 215], scrap2: [1175, 370, 270, 155], scrap3: [1145, 540, 310, 185], scrap4: [955, 685, 270, 170], scrap5: [1262, 735, 240, 175],
  },
};
// limbs on the far side of the body get a darker copy
const DARK = ['upper2B', 'fore2A', 'hand2B', 'hand2Reach', 'hand2Play', 'thigh2B', 'shin2B', 'shoe2B', 'fUpperB', 'fLowerB', 'hThighB', 'hLowerB', 'hFootB'];
const WHOLE = ['bg_apartment', 'bg_dream_sky', 'bg_dream_mid', 'bg_dream_fg', 'bg_hallway', 'key_art', 'logo', 'memory_4'];

export const ART = { ready: false, part: {}, img: {}, error: null };

function load(name) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(name)); i.src = (SRC[name] || DIR) + name + '.png'; });
}
function cut(img, [x, y, w, h], pad = 4) {
  const c = document.createElement('canvas');
  c.width = w + pad * 2; c.height = h + pad * 2;
  c.getContext('2d').drawImage(img, x - pad, y - pad, w + pad * 2, h + pad * 2, 0, 0, w + pad * 2, h + pad * 2);
  return { c, w: c.width, h: c.height, pad };
}
/** horizontal centre of the drawing near its top and bottom edges, and its first/last opaque rows (0..1) */
function measure(p) {
  const g = p.c.getContext('2d'), d = g.getImageData(0, 0, p.w, p.h).data, iw = p.w - p.pad * 2, ih = p.h - p.pad * 2;
  let top = -1, bot = -1;
  const rowMass = (y) => { let sx = 0, n = 0; for (let x = 0; x < p.w; x++) if (d[(y * p.w + x) * 4 + 3] > 128) { sx += x; n++; } return n ? sx / n : -1; };
  for (let y = 0; y < p.h && top < 0; y++) if (rowMass(y) >= 0) top = y;
  for (let y = p.h - 1; y >= 0 && bot < 0; y--) if (rowMass(y) >= 0) bot = y;
  const band = (y0, y1) => { let s = 0, n = 0; for (let y = y0; y <= y1; y++) { const m = rowMass(y); if (m >= 0) { s += m; n++; } } return n ? s / n : p.w / 2; };
  const span = bot - top, f = (v, size) => (v - p.pad) / size;
  p.m = { tx: f(band(top, top + span * 0.12), iw), bx: f(band(bot - span * 0.12, bot), iw), top: f(top, ih), bot: f(bot, ih) };
}
function darken(p, k = 0.32) {
  const c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
  const g = c.getContext('2d');
  g.drawImage(p.c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(18,16,22,${k})`; g.fillRect(0, 0, p.w, p.h);
  return { ...p, c };
}

/** loads everything; onProgress(0..1). Resolves even if some art is missing (the game falls back to ink drawings). */
export async function loadArt(onProgress = () => {}) {
  const sheets = Object.keys(CROPS), total = sheets.length + WHOLE.length;
  let done = 0;
  const tick = () => onProgress(++done / total);
  await Promise.all([
    ...sheets.map(async (s) => {
      try {
        const img = await load(s);
        for (const [k, box] of Object.entries(CROPS[s])) {
          const p = cut(img, box);
          measure(p);
          ART.part[k] = p;
          if (DARK.includes(k)) ART.part[k + 'Dark'] = darken(p);
        }
      } catch (e) { ART.error = e.message; }
      tick();
    }),
    ...WHOLE.map(async (n) => { try { ART.img[n] = await load(n); } catch (e) { ART.error = e.message; } tick(); }),
  ]);
  // the open-piano lid and cushion need the same pieces flipped so the keyboard faces left
  for (const k of ['pianoOpen', 'pianoClosed']) if (ART.part[k]) ART.part[k + 'L'] = flip(ART.part[k]);
  ART.ready = !!(ART.part.bodice2 && ART.part.body);
  return ART;
}
function flip(p) {
  const c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
  const g = c.getContext('2d'); g.translate(p.w, 0); g.scale(-1, 1); g.drawImage(p.c, 0, 0);
  return { ...p, c };
}
/** a part canvas lost to a GPU reset reads back as fully transparent */
export function artLost() {
  const p = ART.part.bodice2;
  if (!p) return false;
  try { return p.c.getContext('2d').getImageData(p.w >> 1, p.h >> 1, 1, 1).data[3] === 0; } catch { return false; }
}

/**
 * Draw part `k` so that its anchor (ax, ay as 0..1 of the cut, before padding) sits at (x, y),
 * rotated by `rot`, scaled by s (and optional sx/sy multipliers).
 */
export function drawPart(ctx, k, x, y, rot, s, ax, ay, sx = 1, sy = 1) {
  const p = ART.part[k];
  if (!p) return;
  const iw = p.w - p.pad * 2, ih = p.h - p.pad * 2;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(s * sx, s * sy);
  ctx.drawImage(p.c, -(p.pad + ax * iw), -(p.pad + ay * ih));
  ctx.restore();
}
export const partSize = (k) => { const p = ART.part[k]; return p ? { w: p.w - p.pad * 2, h: p.h - p.pad * 2 } : { w: 0, h: 0 }; };
