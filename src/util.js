export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const sign = (v) => (v < 0 ? -1 : 1);
export const fract = (v) => v - Math.floor(v);
export const mod = (a, n) => ((a % n) + n) % n;
export const TAU = Math.PI * 2;

export function approach(v, t, d) {
  return v < t ? Math.min(v + d, t) : Math.max(v - d, t);
}
/** frame-rate independent exponential smoothing */
export function damp(a, b, rate, dt) {
  return lerp(a, b, 1 - Math.exp(-rate * dt));
}
/** damped spring on {a, v} toward target */
export function spring(s, target, k, c, dt) {
  s.v += ((target - s.a) * k - s.v * c) * dt;
  s.a += s.v * dt;
}

export const ease = {
  io: (t) => t * t * (3 - 2 * t),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
};

/** deterministic PRNG for procedural drawing */
export function seeded(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
