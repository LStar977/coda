// Coda: main loop, scenes, camera, the beat and Tempo, soft respawns, saving and rendering.
import { W, H, T, P, C, SUB, glow } from './const.js';
import { Input } from './input.js';
import { audioInit, toggleMute, ambience, setMuffle, setDuck, sfx, now, loadPianoSamples } from './audio.js';
import { music } from './music.js';
import { FX } from './fx.js';
import { Player } from './player.js';
import { Neko } from './neko.js';
import { Silence, drawDecor } from './objects.js';
import { buildScene } from './levels.js';
import * as D from './draw.js';
import * as HUD from './hud.js';
import * as SC from './scenery.js';
import { ART, loadArt, artLost } from './art.js';
import { drawGirl } from './girl.js';
import { clamp, damp, rand } from './util.js';
import { drawPart } from './art.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const SAVE_KEY = 'coda.save.v1', SET_KEY = 'coda.settings.v1';
// the art (about 38 MB) and the recorded piano (2 MB) load together; a stalled piano gives up after 15 s
let artP = 0, pianoP = 0;
const showLoad = () => { G.loadP = artP * 0.95 + pianoP * 0.05; };
Promise.race([loadPianoSamples((p) => { pianoP = p; showLoad(); }), new Promise((r) => setTimeout(r, 15000))]).then(() => { G.pianoDone = true; });
music.prewarmAll();
const artLoad = loadArt((p) => { artP = p; showLoad(); }).then(() => { G.artDone = true; });

const G = {
  mode: 'note', time: 0, fps: 60, input: new Input(), fx: new FX(),
  cam: { x: 0, y: 0, z: 1 }, camR: { x: 0, y: 0, z: 1 }, camT: { x: 0, y: 0 },
  level: null, sceneName: null, player: null, neko: null, silence: new Silence(), script: null,
  flags: {}, settings: { wideWindow: false, infiniteDash: false, reducedMotion: false },
  beat: 0, beatOn: false, lastBeatN: null, beatPulse: 0, latency: 0,
  tempo: 1, streak: 0, lastAccentBeat: -99, tempoShow: 0,
  prompt: null, hush: 0, danger: 0,
  thoughtMsg: null, hintMsg: null, toastMsg: null, cardMsg: null,
  notes: new Set(), checkpoint: null, loops: 0,
  respawn: null, trans: null, collapseT: -1, ending: false, endT: 0,
  titleT: 0, titleSel: 0, titleItems: [], titleCam: { x: 0, y: 0 }, pauseSel: 0, debug: false,
  stats: { time: 0, returns: 0 }, pxScale: 1, loadP: 0, artDone: false, pianoDone: false,
};
window.__G = G;
try { Object.assign(G.settings, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch { /* defaults */ }
const readSave = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } };

Object.assign(G, {
  thought(text, dur = 3.8) { this.thoughtMsg = { text, t: 0, dur }; },
  hint(text, dur = 4.5) { this.hintMsg = text ? { text, t: 0, dur } : null; },
  toast() { this.toastMsg = { t: 0 }; },
  card(title, sub, dur = 4.8) { this.cardMsg = { title, sub, t: 0, dur }; },
  onScreen(x, y, m = 80) { const c = this.cam; return x > c.x - m && x < c.x + W + m && y > c.y - m && y < c.y + H + m; },
  toScreen(x, y) { const c = this.camR; return { x: (x - c.x - W / 2) * c.z + W / 2, y: (y - c.y - H / 2) * c.z + H / 2 }; },
  nearHazard(x, y, r) { for (const o of this.level.objects) if (o.near && o.near(x, y, r)) return true; return false; },

  /** was this action on the beat? Updates the Accent streak and Tempo */
  checkAccent(kind, perf) {
    if (!this.beatOn) return false;
    const at = music.simNow != null ? music.simNow : perf != null ? now() - clamp((performance.now() - perf) / 1000, 0, 0.1) : now();
    const d = music.beatDist(at), win = this.settings.wideWindow ? P.wideWindow : P.window;
    if (d <= win) {
      this.streak++; this.lastAccentBeat = this.beat;
      if (this.streak >= 2) { this.streak = 0; this.setTempo(this.tempo + 1); }
      return true;
    }
    if (kind !== 'land') { this.streak = 0; this.setTempo(this.tempo - 1); }
    return false;
  },
  setTempo(v) { v = clamp(v, 1, 4); if (v !== this.tempo) { this.tempo = v; music.tempo = v; this.tempoShow = 2.5; } },
  onAccent(x, y) { this.fx.ring(x, y, 8, 54, 0.55, true, 2.2); this.fx.spark(x, y, 6, 90); },
  unlock(name) {
    if (this.flags[name]) return;
    this.flags[name] = true;
    const msg = {
      sustain: 'Hold Space while falling — Sustain',
      staccato: 'Shift + a direction — Staccato, a quick dash',
      glissando: 'Glissando — land on a long string to slide. Down lets go.',
    }[name];
    if (msg) this.hint(msg, 6.5);
    const p = music.palette();
    sfx.arp([p[1] + 12, p[2] + 12, p[3] + 12, p[4] + 12], 0.08, 0.06);
    this.save();
  },
  startBeat() {
    this.setBeat(true);
    this.thought('One. Two. Three. Four.');
    this.unlock('staccato');
    setTimeout(() => { if (this.mode === 'play') this.hint('Jump, dash or land on the beat — an Accent', 6); }, 6800);
    this.save();
  },
  setBeat(on) { this.beatOn = on; this.flags.beat = on || this.flags.beat; music.beatOn = on; this.lastAccentBeat = this.beat; },
  collectNote(n) {
    this.notes.add(n.id);
    const restored = music.restore(this.notes.size);
    sfx.arp(restored.map((m) => m + 12), 0.11, 0.07);
    this.fx.spark(n.x, n.y, 18, 170); this.fx.ring(n.x, n.y, 10, 80, 0.8, true, 2.5);
    this.toast(); this.save();
  },
  setCheckpoint(c) { this.checkpoint = { scene: this.sceneName, id: c.id, x: c.x, y: c.y }; sfx.candle(); this.save(); },
  softRespawn(reason) {
    const p = this.player;
    if (!p || p.state === 'fade' || this.respawn || this.ending) return;
    p.state = 'fade'; this.respawn = { t: 0, reason }; this.stats.returns++;
    sfx.swirl(); this.fx.ink(p.x, p.y - 36, 8, 140);
  },
  caught() { if (this.respawn || this.ending) return; this.softRespawn('silence'); if (this.respawn) this.respawn.chase = true; },
  beginChase() {
    if (this.silence.active) return;
    this.silence.begin(this.player.x - 880);
    this.thought('No. Not yet.');
  },
  collapse(x0, x1) {
    if (this.collapseT >= 0) return;
    this.collapseT = 0; this.ending = true;
    const L = this.level;
    L.fill(x0, 13, x1 - x0 + 2, 5, 0);
    for (const b of L.blocks) if (b.y >= 13 * T - 1 && b.x + b.w > x0 * T && b.x < x0 * T) { b.w = x0 * T - b.x; b.polys = null; b.dripList = null; }
    for (let i = 0; i < 26; i++) this.fx.add({ k: 'ink', x: rand(x0 * T, (x1 + 1) * T), y: 13 * T + rand(0, 60), vx: rand(-40, 40), vy: rand(-120, 30), g: 1300, life: 2.2, r: rand(6, 18) });
    this.thought('Neko —', 3);
    sfx.thud(1.3);
  },
  goScene(name, opts = {}) { if (!this.trans) this.trans = { t: 0, name, opts, did: false }; },
  enterDoor(door) {
    if (this.trans) return;
    sfx.door();
    if (door.right) this.goScene('dream');
    else this.trans = { t: 0, loop: true, did: false };
  },
  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ scene: this.sceneName, cp: this.checkpoint?.id || null, notes: [...this.notes], flags: this.flags, loops: this.loops })); } catch { /* storage full or blocked */ }
  },
  saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ } },
  pauseItems() {
    const s = this.settings, onoff = (v) => (v ? 'on' : 'off');
    return [
      { label: 'Resume', act: () => resume() },
      { label: 'Return to the last candle', act: () => { resume(); returnToCandle(); } },
      { label: `Wider beat window: ${onoff(s.wideWindow)}`, act: () => { s.wideWindow = !s.wideWindow; this.saveSettings(); } },
      { label: `Unlimited Staccato: ${onoff(s.infiniteDash)}`, act: () => { s.infiniteDash = !s.infiniteDash; this.saveSettings(); } },
      { label: `Reduced motion: ${onoff(s.reducedMotion)}`, act: () => { s.reducedMotion = !s.reducedMotion; this.saveSettings(); } },
      { label: 'Quit to title', act: () => { setDuck(0); toTitle(); } },
    ];
  },
});

// ───────────── scenes ─────────────
function loadScene(name, opts = {}) {
  const sc = buildScene(name), L = sc.L;
  Object.assign(G, { sceneName: name, level: L, script: sc.script, silence: new Silence(), collapseT: -1, ending: false, respawn: null });
  G.fx.clear();
  for (const o of L.objects) if (o.id && 'got' in o && G.notes.has(o.id)) o.got = true;
  let sx = L.spawn.x, sy = L.spawn.y;
  G.checkpoint = null;
  if (opts.checkpoint) {
    const c = L.objects.find((o) => o.id === opts.checkpoint);
    if (c) { c.light(G, true); sx = c.x + 30; sy = c.y; G.checkpoint = { scene: name, id: c.id, x: c.x, y: c.y }; }
  }
  G.player = new Player(G, sx, sy);
  G.neko = new Neko(G, sc.path);
  if (opts.checkpoint) G.neko.skipTo(sx);
  G.setBeat(!!G.flags.beat && name === 'dream');
  for (const o of L.objects) if ('started' in o) o.started = G.beatOn;
  if (music.name !== L.music) music.play(L.music);
  ambience.play(L.amb);
  if (opts.card) G.card(opts.card[0], opts.card[1]);
  G.snapCam();
  G.save();
}
function startNew() {
  Object.assign(G, { flags: {}, notes: new Set(), loops: 0, tempo: 1, streak: 0, stats: { time: 0, returns: 0 }, thoughtMsg: null, hintMsg: null, cardMsg: null, toastMsg: null });
  music.restored = new Set([0]); music.tempo = 1; music.stairIdx = 0;
  loadScene('prelude');
  G.mode = 'play';
}
function continueGame(sv) {
  Object.assign(G, { flags: sv.flags || {}, notes: new Set(sv.notes || []), loops: sv.loops || 0, tempo: 1, streak: 0, stats: { time: 0, returns: 0 } });
  music.restored = new Set([0]); music.tempo = 1;
  for (let i = 1; i <= G.notes.size; i++) music.restore(i);
  loadScene(sv.scene || 'prelude', { checkpoint: sv.cp });
  G.mode = 'play';
}
function toTitle() {
  G.mode = 'title'; G.titleT = 0; G.titleSel = 0;
  const sv = readSave();
  G.titleItems = sv && sv.scene && sv.scene !== 'prelude' ? [{ label: 'Continue', act: () => continueGame(sv) }, { label: 'Begin again', act: startNew }] : [{ label: 'Begin', act: startNew }];
  music.restored = new Set([0]); music.tempo = 1; music.beatOn = false;
  music.play('dolce');
  ambience.play('void');
  setMuffle(0);
}
function resume() { G.mode = 'play'; setDuck(0); }
function returnToCandle() {
  const c = G.checkpoint;
  if (c && c.scene === G.sceneName) {
    G.player.teleport(c.x + 30, c.y);
    if (G.silence.active) G.silence.begin(G.player.x - 760, 1.0);
    G.snapCam();
  } else loadScene(G.sceneName);
}
G.loadScene = loadScene; G.startNew = startNew;
/** dev: advance the game by dt without rendering (used by the test kit with G.freeze set) */
G.sim = (dt) => { G.time += dt; G.input.update(G.time); if (G.mode === 'play') updPlay(dt); };

// ───────────── camera ─────────────
function camTarget() {
  const L = G.level, p = G.player, z = L.view ? W / L.view.w : L.zoom || 1, hw = W / (2 * z), hh = H / (2 * z);
  let cx, cy;
  if (L.view) { cx = L.view.x + hw; cy = 160 - L.view.floorAt / z + hh; }
  else if (L.camFix) { cx = L.camFix.x + W / 2; cy = L.camFix.y + H / 2; }
  else {
    cx = p.x + (p.face * 90 + clamp(p.vx, -400, 400) * 0.25) / z;
    cy = L.camY ?? p.y - 120 + (p.vy > 350 ? 70 : 0);
    if (G.silence.active) cx += 110;
    cx = clamp(cx, hw, L.width - hw); cy = clamp(cy, hh, L.height - hh);
  }
  G.camT.x = cx - W / 2; G.camT.y = cy - H / 2; G.camT.z = z;
}
G.snapCam = () => { camTarget(); G.cam.x = G.camT.x; G.cam.y = G.camT.y; G.cam.z = G.camT.z; };
function updCam(dt) {
  camTarget();
  const c = G.cam;
  c.x = damp(c.x, G.camT.x, 4.2, dt); c.y = damp(c.y, G.camT.y, 3.4, dt);
  c.z = G.camT.z * (1 + (G.beatOn && !G.settings.reducedMotion ? 0.006 * G.beatPulse : 0));
}

// ───────────── update ─────────────
function step(h, first) {
  G.beat = music.beat();
  G.hush = 0; G.danger = 0;
  const L = G.level, p = G.player;
  for (const o of L.objects) o.update(h, G);
  G.silence.update(h, G);
  p.update(h);
  G.neko.update(h);
  if (G.script) G.script.update(h, G);
  if (p.state !== 'fade') for (const tr of L.triggers) {
    if (!tr.done && p.x >= tr.x0 && p.x <= tr.x1 && p.y >= tr.y0 && p.y <= tr.y1) { tr.fn(G); if (tr.once) tr.done = true; }
  }
  G.fx.update(h);
  if (first) G.input.pressed = {};   // presses are handled once per frame, not once per substep
}
function updPlay(dt) {
  if (G.input.pressed.pause && !G.trans) { G.mode = 'pause'; G.pauseSel = 0; setDuck(1); return; }
  G.stats.time += dt;
  G.latency = music.latency();
  const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
  G.prompt = null;
  for (let i = 0; i < n; i++) step(h, i === 0);
  if (G.beatOn) {
    const bn = Math.floor(G.beat);
    if (bn !== G.lastBeatN) {
      G.lastBeatN = bn; G.beatPulse = 1;
      const p = G.player;
      if (p.state !== 'fade') G.fx.ring(p.x, p.y - 36, 24, 52, 0.6, false, 1.2);
    }
  }
  G.beatPulse = Math.max(0, G.beatPulse - dt * 4);
  if (G.beatOn && G.tempo > 1 && G.beat - G.lastAccentBeat > 8) { G.lastAccentBeat = G.beat; G.setTempo(G.tempo - 1); }
  G.tempoShow = Math.max(0, G.tempoShow - dt);
  setMuffle(Math.max(G.hush, G.danger));
  updRespawn(dt); updTrans(dt); updCollapse(dt); updMsgs(dt);
  updCam(dt);
  if (G.level.style !== 'apartment' && Math.random() < dt * 5) G.fx.mote(G.cam.x + rand(0, W), G.cam.y + rand(120, H + 40));
  if (G.level.style !== 'apartment' && ART.part.page1 && Math.random() < dt * 0.35) G.fx.add({ k: 'img', part: ['page1', 'page2', 'page3'][Math.floor(rand(0, 3))], x: G.cam.x + W + 40, y: G.cam.y + rand(60, 500), vx: rand(-90, -40), vy: rand(-12, 12), life: 14, s: rand(0.05, 0.08), rot: rand(-0.5, 0.5), vr: rand(-0.3, 0.3), a: 0.55 });
}
function updRespawn(dt) {
  const r = G.respawn;
  if (!r) return;
  r.t += dt;
  if (r.t >= 0.42 && !r.moved) {
    r.moved = true;
    const p = G.player;
    if (r.chase && G.checkpoint) { p.teleport(G.checkpoint.x + 30, G.checkpoint.y); G.silence.begin(p.x - 760, 1.0); }
    else {
      p.teleport(p.safe.x, p.safe.y);
      // a fall during the chase should not hand her straight to the Silence
      if (G.silence.active) { G.silence.front = Math.min(G.silence.front, p.x - 620); G.silence.wait = 0.8; }
    }
    p.state = 'fade';
    for (const o of G.level.objects) if (o.reset) o.reset();
    G.snapCam();
  }
  if (r.t >= 0.9) { G.player.state = 'normal'; G.respawn = null; }
}
function updTrans(dt) {
  const tr = G.trans;
  if (!tr) return;
  tr.t += dt;
  if (tr.t >= 0.7 && !tr.did) {
    tr.did = true;
    if (tr.loop) {
      G.loops++;
      G.player.teleport(G.level.spawn.x, G.level.spawn.y); G.snapCam();
      G.thought(['The same room.', 'Again.', 'She knows the way out.'][Math.min(G.loops - 1, 2)]);
    } else if (tr.end) { G.mode = 'end'; G.endT = 0; music.stop(); ambience.play(null); setMuffle(0); G.save(); }
    else loadScene(tr.name, tr.opts);
  }
  if (tr.t >= 1.5) G.trans = null;
}
function updCollapse(dt) {
  if (G.collapseT < 0) return;
  G.collapseT += dt;
  if (G.collapseT > 2.0 && !G.trans) G.trans = { t: 0, end: true, did: false };
}
function updMsgs(dt) {
  for (const k of ['thoughtMsg', 'hintMsg', 'cardMsg']) { const m = G[k]; if (m) { m.t += dt; if (m.t > m.dur) G[k] = null; } }
  if (G.toastMsg) { G.toastMsg.t += dt; if (G.toastMsg.t > 3.4) G.toastMsg = null; }
}
function menuNav(items, selKey) {
  const I = G.input;
  if (I.pressed.down) { G[selKey] = (G[selKey] + 1) % items.length; sfx.page(); }
  if (I.pressed.up) { G[selKey] = (G[selKey] + items.length - 1) % items.length; sfx.page(); }
  if (I.pressed.confirm || I.pressed.jump || I.pressed.interact) items[G[selKey]].act();
}

// ───────────── loop ─────────────
let lastT = performance.now(), fpsAcc = 0, fpsN = 0, texCheck = 0;
function frame(ts) {
  const dt = clamp((ts - lastT) / 1000, 0, 0.05);
  lastT = ts;
  G.time += dt;
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  texCheck -= dt;
  if (texCheck <= 0) { texCheck = 2; if (D.texturesLost()) D.resetTextures(); if (G.artDone && artLost()) { console.warn('art canvases were reset — reloading'); G.artDone = false; loadArt().then(() => { G.artDone = true; }); } }
  const I = G.input;
  if (G.freeze) { render(); requestAnimationFrame(frame); return; }   // dev: hold a frame for inspection
  I.update(G.time);
  if (I.pressed.mute) toggleMute();
  if (I.pressed.debug) G.debug = !G.debug;
  if (G.mode === 'note') { if (G.time > 0.5 && G.artDone && G.pianoDone && I.any) { audioInit(); toTitle(); } }
  else if (G.mode === 'title') { G.titleT += dt; G.titleCam.x += dt * 24; if (G.titleT > 0.6) menuNav(G.titleItems, 'titleSel'); }
  else if (G.mode === 'play') updPlay(dt);
  else if (G.mode === 'pause') { if (I.pressed.pause) resume(); else menuNav(G.pauseItems(), 'pauseSel'); }
  else if (G.mode === 'end') { G.endT += dt; if (G.endT > 6.5 && (I.pressed.confirm || I.pressed.jump || I.pressed.interact)) toTitle(); }
  render();
  requestAnimationFrame(frame);
}

// ───────────── render ─────────────
function render() {
  const s = G.pxScale;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  if (G.mode === 'note') { ctx.drawImage(D.paperTex(), 0, 0); HUD.drawNote(ctx, G); post(); return; }
  if (G.mode === 'title') {
    G.titleArt = SC.drawTitleArt(ctx, G);
    if (!G.titleArt) { D.drawSky(ctx, G.titleCam, true); D.drawFragments(ctx, G.titleCam, G.time); }
    post(); HUD.drawTitle(ctx, G); return;
  }
  if (G.mode === 'end') { HUD.drawEnd(ctx, G); grainOnly(0.06); return; }
  drawWorld();
  post();
  drawFades();
  HUD.drawOverlay(ctx, G);
  if (G.mode === 'pause') HUD.drawPause(ctx, G);
  if (G.debug) HUD.drawDebug(ctx, G);
}
G.renderNow = () => render();   // dev: time a frame
function drawWorld() {
  const L = G.level, cam = G.cam, s = G.pxScale;
  if (L.style === 'apartment') ctx.drawImage(D.paperTex(), 0, 0);
  else {
    if (!SC.drawSkyArt(ctx, cam, L.width)) D.drawSky(ctx, cam, true);
    if (!SC.drawMidArt(ctx, cam, G.time)) D.drawFragments(ctx, cam, G.time);
  }
  ctx.save();
  const z = cam.z;
  ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
  const cx = Math.round(cam.x * s) / s, cy = Math.round(cam.y * s) / s;
  ctx.translate(-cx, -cy);
  G.camR = { x: cx, y: cy, z };
  const vis = (x0, x1) => x1 > cx - 60 && x0 < cx + W + 60;
  const ox = (o) => [(o.x0 ?? o.x ?? o.hx ?? 0) - 300, (o.x1 ?? o.x ?? o.hx ?? 0) + 300];
  for (const d of L.decor) if (!d.front && vis(d.x - 300, d.x + (d.w || 0) + 300)) drawDecor(ctx, d, G);
  for (const b of L.blocks) {
    if (!vis(b.x, b.x + b.w)) continue;
    const a = b.art;
    if (a && ART.part[a.k]) drawPart(ctx, a.k, a.x, a.y, 0, a.ps ?? 1, a.ax ?? 0.5, a.ay ?? 0, a.sx || 1, a.sy || 1);
    else {
      D.drawBlock(ctx, b, G.time);
      // floating pieces of floor: painted floorboards along the top
      if (!b.ledge && !b.hidden && !b.noBoards && L.style !== 'apartment') SC.wallTiles(ctx, 'bg_hallway', [0, 868, 1536, 156], b.x, b.y - 3, b.w, Math.min(30, b.h * 0.5));
    }
  }
  for (const o of L.objects) if (!o.front && vis(...ox(o))) o.draw(ctx, G);
  G.fx.draw(ctx, false);
  G.neko.draw(ctx);
  drawPlayer();
  for (const d of L.decor) if (d.front && vis(d.x - 200, d.x + (d.w || 0) + 200)) drawDecor(ctx, d, G);
  for (const o of L.objects) if (o.front && vis(...ox(o))) o.draw(ctx, G);
  G.fx.draw(ctx, true);
  G.silence.draw(ctx, G);
  ctx.restore();
  if (L.style !== 'apartment' && !SC.drawFgArt(ctx, cam)) D.drawForeground(ctx, cam, G.time, 0, L.width);
}
function drawPlayer() {
  const p = G.player;
  const art = ART.ready;
  for (const t of p.trail) { const ghost = { ...p, x: t.x, y: t.y }, k = 0.2 * (1 - t.t / 0.24); if (art) drawGirl(ctx, ghost, k); else D.drawPianist(ctx, ghost, k, true); }
  let a = 1;
  if (G.respawn) { const r = G.respawn.t; a = r < 0.42 ? 1 - r / 0.42 : clamp((r - 0.42) / 0.4, 0, 1); }
  if (art) drawGirl(ctx, p, a); else D.drawPianist(ctx, p, a);
  if (p.flash > 0) {
    ctx.strokeStyle = glow(p.flash * 0.8); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y - 36, 30 + (1 - p.flash) * 14, 0, Math.PI * 2); ctx.stroke();
  }
}
function grainOnly(a) {
  const g = D.grainTex(), still = G.settings.reducedMotion;
  const ox = still ? 0 : (Math.random() * 256) | 0, oy = still ? 0 : (Math.random() * 256) | 0;
  ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay';
  for (let y = -oy; y < H; y += 256) for (let x = -ox; x < W; x += 256) ctx.drawImage(g, x, y);
  ctx.restore();
}
function post() { ctx.drawImage(D.vignetteTex(), 0, 0); grainOnly(0.13); }
function drawFades() {
  let a = 0, col = C.paper;
  if (G.respawn) { const r = G.respawn.t; a = r < 0.42 ? r / 0.42 : clamp(1 - (r - 0.42) / 0.48, 0, 1); a *= 0.9; }
  if (G.trans) { const t = G.trans.t; a = Math.max(a, t < 0.7 ? t / 0.7 : clamp(1 - (t - 0.7) / 0.8, 0, 1)); col = '#121014'; }
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
  if (col === C.paper) {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const r = 60 + i * 38 + (1 - a) * 80, s0 = G.time * (1.4 + i * 0.3) + i;
      ctx.globalAlpha = a * (0.5 - i * 0.08);
      ctx.beginPath(); ctx.arc(W / 2, H / 2, r, s0, s0 + 1.6 + i * 0.2); ctx.stroke();
    }
  }
  ctx.restore();
}

function resize() {
  const s = Math.min(innerWidth / W, innerHeight / H), dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.style.width = `${W * s}px`; canvas.style.height = `${H * s}px`;
  canvas.width = Math.round(W * s * dpr); canvas.height = Math.round(H * s * dpr);
  G.pxScale = (W * s * dpr) / W;
}
addEventListener('resize', resize); resize();
canvas.focus();
requestAnimationFrame(frame);
