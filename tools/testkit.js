// Dev-only play-test helpers. In the browser console: const T = await import('/tools/testkit.js')
const key = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (code, hold = 40) => { key(code, 'keydown'); await wait(hold); key(code, 'keyup'); };
const hold = (code) => key(code, 'keydown');
const release = (code) => key(code, 'keyup');
const until = async (f, ms = 10000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await wait(30); return f(); };

/** start a fresh game and drop the pianist into a scene at tile (tx, ty), with abilities */
async function go(scene, tx, ty, flags = {}) {
  const G = window.__G;
  await until(() => G && G.mode !== 'note' || (tap('Space'), false), 4000);
  if (G.mode === 'title') G.startNew();
  Object.assign(G.flags, flags);
  G.loadScene(scene);
  if (flags.beat) G.setBeat(true);
  for (const o of G.level.objects) if ('started' in o) o.started = G.beatOn;
  if (tx !== undefined) { G.player.teleport(tx * 40, ty * 40); G.neko.skipTo(tx * 40); G.snapCam(); }
  return G;
}
/** record the pianist's path for `ms` while a sequence of timed key actions plays */
async function run(actions, ms) {
  const G = window.__G, log = [], t0 = performance.now();
  const iv = setInterval(() => { const p = G.player; log.push([Math.round(performance.now() - t0), +(p.x / 40).toFixed(2), +(p.y / 40).toFixed(2), p.state, p.grounded ? 1 : 0]); }, 30);
  for (const [at, fn] of actions) { const d = at - (performance.now() - t0); if (d > 0) await wait(d); fn(); }
  const rest = ms - (performance.now() - t0); if (rest > 0) await wait(rest);
  clearInterval(iv);
  return log;
}
/**
 * Run the game for `seconds` of simulated time at 120 Hz, independent of the browser's frame rate,
 * applying timed actions [[t, fn], ...]. Returns a log of [t, x, y, state, grounded] in tiles.
 */
async function sim(seconds, actions = [], { every = 0.05, step = 1 / 120 } = {}) {
  const G = window.__G, { music } = await import('../src/music.js'), { now } = await import('../src/audio.js');
  G.freeze = true;
  if (music.simNow == null) music.simNow = now();
  const acts = [...actions].sort((a, b) => a[0] - b[0]), log = [];
  let t = 0, ai = 0, next = 0;
  while (t < seconds) {
    while (ai < acts.length && acts[ai][0] <= t + 1e-9) acts[ai++][1]();
    music.simNow += step; G.sim(step); t += step;
    if (t >= next) { next += every; const p = G.player; log.push([+t.toFixed(2), +(p.x / 40).toFixed(2), +(p.y / 40).toFixed(2), p.state, p.grounded ? 1 : 0]); }
  }
  return log;
}
/** stop simulating: hand the clock back to the audio and let the game run in real time */
async function live() { const { music } = await import('../src/music.js'); music.simNow = null; window.__G.freeze = false; }
Object.assign(window, { __key: key, __tap: tap, __hold: hold, __release: release, __wait: wait, __until: until, __go: go, __run: run });
export { key, tap, hold, release, wait, until, go, run, sim, live };
