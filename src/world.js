// A level: a tile grid for static collision (1 = solid ink, 2 = one-way ledge), the ink
// blocks that draw it, moving platforms, rails, objects, decor and trigger zones.
// Builder coordinates are in tiles; everything stored is in pixels.
import { T } from './const.js';

let seedN = 1;
export class Level {
  constructor(name, cols, rows) {
    this.name = name; this.cols = cols; this.rows = rows;
    this.grid = new Uint8Array(cols * rows);
    this.blocks = []; this.objects = []; this.plats = []; this.rails = [];
    this.decor = []; this.triggers = []; this.walls = [];
    this.spawn = { x: 3 * T, y: 10 * T };
    this.deathY = rows * T + 160;
    this.camFix = null; this.style = 'void';
  }
  get width() { return this.cols * T; }
  get height() { return this.rows * T; }
  at(cx, cy) {
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) return 0;
    return this.grid[cy * this.cols + cx];
  }
  fill(x, y, w, h, v) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);   // the grid only has whole tiles
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      if (i >= 0 && i < this.cols && j >= 0 && j < this.rows) this.grid[j * this.cols + i] = v;
    }
  }
  /** solid ink block */
  block(x, y, w, h, o = {}) {
    this.fill(x, y, w, h, 1);
    const b = { x: x * T, y: y * T, w: w * T, h: h * T, seed: seedN++, ...o };
    this.blocks.push(b);
    return b;
  }
  /** one-way ledge you can jump up through */
  ledge(x, y, w, o = {}) {
    this.fill(x, y, w, 1, 2);
    const b = { x: x * T, y: y * T, w: w * T, h: 12, ledge: true, seed: seedN++, ...o };
    this.blocks.push(b);
    return b;
  }
  add(o) {
    this.objects.push(o);
    if (o.plat) this.plats.push(o);
    if (o.isRail) this.rails.push(o);
    return o;
  }
  /** call fn(G) the first time the player stands inside the zone (tiles) */
  trigger(x0, x1, fn, o = {}) {
    this.triggers.push({ x0: x0 * T, x1: x1 * T, y0: (o.y0 ?? -99) * T, y1: (o.y1 ?? 999) * T, fn, once: o.once !== false, done: false });
  }
  deco(kind, x, y, o = {}) {
    const d = { kind, x: x * T, y: y * T, ...o };
    this.decor.push(d);
    return d;
  }
}
