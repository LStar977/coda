export const W = 1280, H = 720;
export const T = 40;          // tile size in px
export const SUB = 1 / 120;   // largest physics step in seconds

// Player movement, tuned for a gentle, floaty feel
export const P = {
  w: 22, h: 72,
  runMax: 290, runAccel: 2600, runDecel: 3200, airAccel: 1900, airDecel: 650,
  gravUp: 1900, gravDown: 2350, apexBand: 120, apexHang: 0.5, fallMax: 840,
  jumpV: 730, cut: 0.42, coyote: 0.1, buffer: 0.13,
  sustainGrav: 380, sustainFall: 92, sustainMax: 1.9,
  dashSpeed: 780, dashTime: 0.15, dashAccent: 0.18,
  railMin: 210, railMax: 1000, railGrav: 1400,
  window: 0.1, wideWindow: 0.16,
};

export const C = {
  paper: '#eae3d2', paper2: '#e1d9c7', key: '#f3eee3', ink: '#17151b', ink2: '#2b2830',
  char: '#5f5952', mid: '#978f84', pale: '#c9c0ae', faint: '#d8d0bf', yellow: '#f2c14e', skin: '#ece2d2',
};
export const glow = (a) => `rgba(242,193,78,${a})`;
export const inkA = (a) => `rgba(23,21,27,${a})`;
