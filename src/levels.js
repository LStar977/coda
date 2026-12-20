// The three scenes of the prototype, built in tile coordinates.
//   prelude  The real apartment at night. He plays three notes; the fourth will not come.
//   room     Movement I begins: the same room, floating in a pale void, its doors looping back.
//   dream    Falling Upstairs, Tempo, the Hall of Portraits and the Silence.
import { T } from './const.js';
import { Level } from './world.js';
import { PulseKey, StairKey, Drifter, Hammer, BString, Rail, Metronome, Pedal, LostNote, Candle, WrongNote, Hush, Door, PianoProp } from './objects.js';
import { piano, sfx } from './audio.js';
import { seeded } from './util.js';

export function buildScene(name) {
  return { prelude, room, dream }[name]();
}

// ───────────── Prelude: Nocturne ─────────────
// A close-up, one-screen scene drawn at real scale over the apartment painting (world px / T).
const px = (v) => v / T;
function prelude() {
  const L = new Level('prelude', 8, 6);
  Object.assign(L, { style: 'apartment', music: 'nocturne', amb: 'rain', walk: 42, noJump: true, minX: 26, maxX: 182 });
  L.view = { x: 0, w: 297.7, floorAt: 600 };
  L.block(0, 4, 8, 2, { hidden: true });
  L.spawn = { x: 40, y: 160 };
  L.deco('apartment', 0, 0, { floor: 160, w: 297.7 });
  L.deco('prop', px(261), px(52), { k: 'frameCat', ps: 0.11, ay: 0 });
  L.deco('prop', px(80), px(160), { k: 'bowl', ps: 0.05 });
  L.deco('prop', px(94), px(160.5), { k: 'mouse', ps: 0.032 });
  L.deco('prop', px(129), px(160), { k: 'scratchPost', ps: 0.13 });
  L.deco('prop', px(176), px(160), { k: 'bench', ps: 0.11 });
  const pianoProp = L.add(new PianoProp(px(190), px(160), 1, 104));
  L.trigger(px(62), px(96), (G) => G.thought('I keep filling her bowl.'));
  L.trigger(px(140), px(170), (G) => G.thought("I haven't played since."));
  return { L, path: [], script: preludeScript(pianoProp) };
}

function preludeScript(pianoProp) {
  const S = { st: 'idle', t: 0, n: 0, playT: 0 }, BENCH = 176, FLOOR = 160;
  return {
    S,
    update(h, G) {
      const p = G.player, I = G.input, N = G.neko;
      S.t += h; S.playT = Math.max(0, S.playT - h);
      p.playing = S.playT > 0;
      const atPiano = Math.abs(p.x - BENCH) < 16 && p.grounded;
      if (S.st === 'idle') {
        if (atPiano) {
          G.prompt = { x: BENCH, y: FLOOR - 100, text: 'play' };
          if (I.pressed.interact) { S.st = 'seated'; S.t = 0; p.state = 'locked'; p.pose = 'sit'; p.x = BENCH - 2; p.y = FLOOR; p.face = 1; G.hint('E — play a note', 6); }
        }
      } else if (S.st === 'seated') {
        if (S.t > 0.3) G.prompt = { x: 200, y: FLOOR - 92, text: 'play' };
        if (S.t > 0.3 && (I.pressed.interact || I.pressed.jump)) {
          if (S.n < 3) { piano([72, 69, 77][S.n], { vel: 0.55, wet: 0.55 }); G.fx.note(200, FLOOR - 70); S.n++; S.t = 0.3; S.playT = 0.6; }
          else { sfx.dead(); S.playT = 0.3; S.st = 'silence'; S.t = 0; G.hint(''); }
        }
      } else if (S.st === 'silence') {
        if (S.t > 1.6 && !S.bell) { S.bell = true; sfx.bell(89, 0.14); N.visible = true; N.mode = 'eyes'; N.face = -1; N.place(252, FLOOR - 2); }
        if (S.t > 2.7 && !S.th) { S.th = true; G.thought('...Neko?'); }
        if (S.t > 3.9 && !S.walk) { S.walk = true; N.mode = 'body'; N.goTo(214, FLOOR, { speed: 24 }); }
        if (S.t > 6.2 && !S.up) { S.up = true; pianoProp.lidT = 1; N.goTo(238, FLOOR - 52, { hop: true, arc: 26 }); }
        if (S.t > 7.6 && !S.dive) {
          S.dive = true;
          N.goTo(256, FLOOR - 40, { hop: true, arc: 18, done: () => { N.visible = false; sfx.bell(96, 0.06); G.fx.spark(256, FLOOR - 46, 12, 40); } });
        }
        if (S.t > 8.8) { S.st = 'follow'; p.state = 'normal'; p.pose = null; G.thought('Wait —'); }
      } else if (S.st === 'follow') {
        if (Math.abs(p.x - BENCH) < 24 && p.grounded) {
          G.prompt = { x: 214, y: FLOOR - 80, text: 'follow her' };
          if (I.pressed.interact) { S.st = 'done'; G.goScene('room', { card: ['I.  Dolce', 'denial'] }); }
        }
      }
    },
  };
}

// ───────────── Movement I: the same room ─────────────
function room() {
  const L = new Level('room', 32, 18);
  Object.assign(L, { style: 'void', music: 'dolce', amb: 'void' });
  L.camFix = { x: 0, y: 0 };
  L.deco('tiles', 3.5, 3, { img: 'bg_apartment', src: [790, 0, 390, 860], w: 25 * T, h: 11 * T });
  L.deco('prop', 7.9, 9.6, { k: 'window', ps: 0.44 });
  L.deco('prop', 12.6, 5.6, { k: 'frameCat', ps: 0.22, ay: 0, until: 1 }); L.deco('prop', 12.6, 5.6, { k: 'frameEmpty', ps: 0.21, ay: 0, from: 1 });
  L.deco('prop', 21.3, 4.6, { k: 'frameCat', ps: 0.18, ay: 0, until: 2 }); L.deco('prop', 21.3, 4.6, { k: 'frameEmpty', ps: 0.17, ay: 0, from: 2 });
  L.deco('prop', 26.8, 14, { k: 'clock', ps: 0.42 });
  L.deco('prop', 13.9, 14, { k: 'floorLamp', ps: 0.36 });
  L.block(3, 14, 26, 2);
  L.block(3, 6, 1, 8, { drips: false, noBoards: true });
  L.block(28, 7, 1, 7, { drips: false, noBoards: true });
  L.ledge(10, 12, 3, { art: { k: 'armchair', ps: 0.47, x: 11.5 * T, y: 12 * T + 2, ax: 0.5, ay: 0.6 } });
  L.block(15, 9, 3, 5, { art: { k: 'bookshelf', x: 15 * T - 4, y: 9 * T - 6, ps: 1, sx: 128 / 270, sy: 210 / 334, ax: 0, ay: 0 } });
  L.ledge(20, 9, 3, { art: { k: 'sideTable', ps: 0.72, x: 21.5 * T, y: 9 * T - 3, ax: 0.5, ay: 0.06 } });
  L.ledge(23, 6, 4, { art: { k: 'plank', ps: 0.45, x: 25 * T, y: 6 * T - 2, ax: 0.5, ay: 0.08 } });
  L.add(new Door(6, 11, false)); L.add(new Door(15.7, 6, true)); L.add(new Door(24.4, 3, false));
  L.spawn = { x: 5 * T, y: 14 * T };
  let t = 0, hinted = 0;
  return {
    L,
    path: [{ x: 17.6, y: 9, near: 999 }],
    script: {
      update(h, G) {
        t += h;
        if (hinted === 0 && t > 2.4) { hinted = 1; G.hint('A / D or arrows — walk', 4); }
        if (hinted === 1 && t > 7) { hinted = 2; G.hint('Space — jump (hold to jump higher)', 5); }
      },
    },
  };
}

// ───────────── Movement I: the dream ─────────────
function dream() {
  const L = new Level('dream', 332, 30);
  Object.assign(L, { style: 'void', music: 'dolce', amb: 'void', zoom: 1.12 });
  L.spawn = { x: 3 * T, y: 22 * T };

  // A. Falling Upstairs
  L.block(0, 22, 12, 4);
  L.add(new Candle('c1', 7.5, 22));
  L.add(new Drifter(15.5, 22, 3, 'chair', { ay: 0.35, bars: 1 }));
  L.add(new Drifter(21.5, 21, 3.5, 'door', { ax: 1.6, ay: 0.2, bars: 2 }));
  L.add(new Drifter(28, 20, 3, 'plank', { ay: 0.6, bars: 2, ph: Math.PI / 2 }));
  L.add(new LostNote('n1', 21.5, 17.2));
  L.block(32, 20, 6, 3);
  L.trigger(33, 36, (G) => G.thought('She was always faster than me.'));
  for (let i = 0; i < 12; i++) L.add(new StairKey(38 + i * 2.5, 19 - i, 2));
  L.add(new LostNote('n2', 52.2, 10));
  L.block(68, 8, 5, 2);
  L.add(new Pedal(70, 8));
  L.block(86, 12, 20, 4);
  L.add(new Candle('c2', 88, 12));
  L.add(new Metronome(95, 12));
  L.trigger(93, 97, (G) => { if (!G.beatOn) G.thought('Her old metronome. She hated it.'); });

  // B. Tempo
  for (const [x, ph] of [[107, 0], [110, 1], [113, 0], [116, 1], [119, 0]]) L.add(new PulseKey(x, 12, ph));
  L.trigger(104, 106, (G) => { if (G.beatOn) G.thought('One, two. One, two.'); });
  L.block(122, 12, 27, 4);
  L.block(126, 4, 18, 3, { drips: false, noBoards: true });
  L.add(new Hammer(130.5, 7, 12, 0)); L.add(new Hammer(135.5, 7, 12, 1)); L.add(new Hammer(140.5, 7, 12, 2));
  L.add(new BString(150, 13, 2.5)); L.add(new BString(155, 12.5, 2.5)); L.add(new BString(160, 11.5, 2.5));
  L.trigger(146, 149, (G) => G.hint('Land on a string on the beat to fly higher', 5));
  L.add(new LostNote('n3', 156.2, 5));
  L.block(164, 9, 7, 4);
  L.trigger(165, 170, (G) => G.hint('Jump, then Shift — Staccato — to cross', 5), { y0: 0, y1: 10 });
  L.add(new LostNote('n4', 174.5, 4.2));
  L.block(178, 9, 8, 4);
  L.add(new Candle('c3', 180, 9));

  // C. Hall of Portraits
  L.deco('tiles', 186, 4, { img: 'bg_hallway', src: [0, 0, 1536, 830], w: 77 * T, h: 9 * T });
  const R = seeded(12);
  for (let i = 0; i < 12; i++) {
    const x = 189 + i * 6.1, cat = R() < 1 - (i / 11) * 1.05;
    L.deco('prop', x, 4.25 + (i % 2) * 0.35, { k: cat ? 'frameCat' : 'frameEmpty', ps: 0.17, ay: 0 });
  }
  L.block(186, 2, 77, 2, { drips: false, noBoards: true });
  L.block(186, 13, 18, 4);
  L.trigger(189, 192, (G) => G.thought('She is in every picture.'));
  L.add(new WrongNote(195, 13, 190, 202));
  L.trigger(193, 197, (G) => G.hint('Dash through a Wrong Note on the beat to set it free', 6), { y0: 9 });
  L.add(new LostNote('n6', 196, 5.6));
  L.add(new Rail([[200, 10.6], [216.4, 12.7]]));
  L.block(216, 13, 8, 4);
  L.ledge(217, 10, 3); L.ledge(220, 7, 3);
  L.add(new Rail([[222.8, 7.4], [238, 11], [242, 10]]));
  L.trigger(226, 236, (G) => G.thought('Was she?'));
  L.ledge(246, 7, 3);
  L.add(new LostNote('n5', 247.5, 5.8));
  L.block(246, 13, 24, 4);
  L.add(new Hush(254, 8.5));
  L.add(new Candle('c4', 258, 13));
  L.trigger(259.2, 262, (G) => G.beginChase());

  // D. The Silence
  L.block(273, 13, 6, 4);
  L.ledge(281, 12, 3);
  L.add(new Drifter(287.5, 12, 3, 'door', { ax: 0, ay: 0.3, bars: 1 }));
  L.add(new LostNote('n7', 287.5, 8.6));
  L.block(291, 12, 6, 5);
  L.add(new Rail([[297.3, 10.6], [309.6, 12.8]]));
  L.block(310, 13, 22, 4);
  L.deco('door', 324.8, 10, { w: 1.5 * T, h: 3 * T, open: true });
  L.trigger(318, 321, (G) => G.collapse(313, 330));

  const path = [
    { x: 10.5, y: 22, near: 6 },
    { x: 15.5, y: 21.6, near: 0 }, { x: 21.5, y: 20.8, near: 0 }, { x: 28, y: 19.8, near: 0 }, { x: 35.5, y: 20, near: 5 },
    { x: 39, y: 19, near: 0 }, { x: 44, y: 17, near: 0 }, { x: 49, y: 15, near: 0 }, { x: 54, y: 13, near: 0 }, { x: 59, y: 11, near: 0 }, { x: 64, y: 9, near: 0 },
    { x: 71.6, y: 8, near: 4, flag: 'sustain' },
    { x: 79, y: 9.6, near: 0, glide: true }, { x: 91, y: 12, near: 6 },
    { x: 100.5, y: 12, near: 5, flag: 'beat' },
    { x: 108, y: 12, near: 0 }, { x: 111, y: 12, near: 0 }, { x: 114, y: 12, near: 0 }, { x: 117, y: 12, near: 0 }, { x: 120, y: 12, near: 0 }, { x: 124.5, y: 12, near: 5 },
    { x: 147, y: 12, near: 5 },
    { x: 151.2, y: 13.3, near: 0 }, { x: 156.2, y: 12.8, near: 0 }, { x: 161.2, y: 11.8, near: 0 }, { x: 167, y: 9, near: 5 },
    { x: 182.5, y: 9, near: 6 },
    { x: 190, y: 13, near: 5 }, { x: 203, y: 13, near: 4 }, { x: 217.5, y: 13, near: 5 }, { x: 222, y: 7, near: 4 }, { x: 247.5, y: 7, near: 0 }, { x: 252, y: 13, near: 5 }, { x: 257, y: 13, near: 3 },
    { x: 268, y: 13, near: 0 }, { x: 276, y: 13, near: 0 }, { x: 282.5, y: 12, near: 0 }, { x: 294, y: 12, near: 0 }, { x: 314, y: 13, near: 0 }, { x: 323.8, y: 13, near: 999 },
  ];
  return { L, path, script: null };
}
