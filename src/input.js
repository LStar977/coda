// Keyboard + gamepad input mapped to actions, with press buffering and precise press times
// (event timestamps) so on-beat checks are not off by a frame.
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyJ: 'jump', KeyZ: 'jump',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyK: 'dash', KeyX: 'dash',
  KeyE: 'interact', KeyF: 'interact',
  Escape: 'pause', KeyP: 'pause', Enter: 'confirm', NumpadEnter: 'confirm',
  KeyH: 'debug', KeyM: 'mute',
};
// standard gamepad: A jump, B/X/RT dash, Y interact, Start pause, d-pad
const PAD = { 0: 'jump', 1: 'dash', 2: 'dash', 7: 'dash', 3: 'interact', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export class Input {
  constructor() {
    this.keys = new Set();
    this.events = [];
    this.prev = {}; this.held = {}; this.pressed = {}; this.released = {};
    this.lastPress = {}; this.pressPerf = {};
    this.time = 0; this.mx = 0; this.my = 0;
    this.pad = false; this.any = false; this._any = false;
    addEventListener('keydown', (e) => {
      this._any = true;
      const a = KEYMAP[e.code];
      if (!a) return;
      e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.events.push(a);
      this.pressPerf[a] = e.timeStamp || performance.now();
      this.pad = false;
    });
    addEventListener('keyup', (e) => {
      if (KEYMAP[e.code]) { e.preventDefault(); this.keys.delete(e.code); }
    });
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pointerdown', () => { this._any = true; });
  }

  update(time) {
    this.time = time;
    const held = {};
    for (const code of this.keys) held[KEYMAP[code]] = true;
    let ax = 0, ay = 0;
    let pads = [];   // a sandboxed frame (e.g. an embedded page) may refuse gamepad access
    try { pads = navigator.getGamepads ? navigator.getGamepads() || [] : []; } catch { /* keyboard only */ }
    for (const p of pads) {
      if (!p || !p.connected) continue;
      p.buttons.forEach((b, i) => { if ((b.pressed || b.value > 0.5) && PAD[i]) { held[PAD[i]] = true; this.pad = true; } });
      const x = p.axes[0] || 0, y = p.axes[1] || 0;
      if (Math.hypot(x, y) > 0.3) { ax = x; ay = y; this.pad = true; }
      break;
    }
    const pressed = {};
    for (const a in held) if (!this.prev[a]) { pressed[a] = true; if (!this.events.includes(a)) this.pressPerf[a] = performance.now(); }
    for (const a of this.events) pressed[a] = true;
    this.events.length = 0;
    for (const a in pressed) this.lastPress[a] = time;
    const released = {};
    for (const a in this.prev) if (!held[a]) released[a] = true;
    this.any = this._any || Object.keys(pressed).length > 0;
    this._any = false;
    this.prev = held; this.held = held; this.pressed = pressed; this.released = released;

    let mx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    let my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    if (Math.abs(ax) > 0.3) mx = ax;
    if (Math.abs(ay) > 0.3) my = ay;
    this.mx = Math.max(-1, Math.min(1, mx));
    this.my = Math.max(-1, Math.min(1, my));
  }
  /** true if the action was pressed within the last `win` seconds and not yet consumed */
  buffered(a, win = 0.13) {
    const t = this.lastPress[a];
    return t !== undefined && this.time - t <= win;
  }
  consume(a) { delete this.lastPress[a]; }
  /** 8-way direction from the stick or keys, or null when neutral */
  dir8() {
    const x = Math.abs(this.mx) > 0.35 ? Math.sign(this.mx) : 0;
    const y = Math.abs(this.my) > 0.35 ? Math.sign(this.my) : 0;
    if (!x && !y) return null;
    const m = Math.hypot(x, y);
    return { x: x / m, y: y / m };
  }
}
