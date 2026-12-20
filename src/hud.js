// Text and screens: content note, title, prompts, handwritten thoughts, hints, the Lost Notes
// count, movement title cards, pause menu and the end of the slice.
import { W, H, C, glow, inkA } from './const.js';
import { clamp, TAU } from './util.js';
import { noteGlyph } from './fx.js';
import { drawEndArt } from './scenery.js';

const SERIF = "'Cormorant Garamond', Georgia, serif", HAND = "'Caveat', 'Segoe Script', cursive";
const font = (ctx, px, fam = SERIF, style = '') => { ctx.font = `${style} ${px}px ${fam}`.trim(); };
const fadeIO = (t, dur, a = 0.5, b = 0.8) => clamp(Math.min(t / a, (dur - t) / b), 0, 1);

function centerText(ctx, s, x, y, col = C.ink, a = 1, halo = false) {
  ctx.globalAlpha = a; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (halo) { ctx.save(); ctx.shadowColor = 'rgba(234,227,210,0.95)'; ctx.shadowBlur = 14; ctx.fillText(s, x, y); ctx.fillText(s, x, y); ctx.restore(); }
  ctx.fillText(s, x, y); ctx.globalAlpha = 1;
}
function fermata(ctx, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 8, 22, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  const g = ctx.createRadialGradient(0, 2, 0, 0, 2, 14); g.addColorStop(0, glow(0.6)); g.addColorStop(1, glow(0));
  ctx.fillStyle = g; ctx.fillRect(-14, -12, 28, 28);
  ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(0, 2, 4.2, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawNote(ctx, G) {
  const a = clamp(G.time / 1.2, 0, 1);
  font(ctx, 26, SERIF, 'italic'); centerText(ctx, 'A note before you begin', W / 2, H / 2 - 70, C.char, a);
  font(ctx, 34); centerText(ctx, 'Coda is a short game about grief and the loss of a pet.', W / 2, H / 2 - 10, C.ink, a);
  font(ctx, 24, SERIF, 'italic'); centerText(ctx, 'Headphones recommended.', W / 2, H / 2 + 36, C.char, a);
  font(ctx, 22);
  if (G.artDone && G.pianoDone) centerText(ctx, 'press any key', W / 2, H - 90, C.char, a * (0.5 + 0.5 * Math.sin(G.time * 2.4)));
  else centerText(ctx, `preparing the paper and ink  ${Math.round(G.loadP * 100)}%`, W / 2, H - 90, C.char, a * 0.7);
}

export function drawTitle(ctx, G) {
  const a = clamp(G.titleT / 2, 0, 1);
  if (G.titleArt) {
    const cx = 305;
    ctx.save(); ctx.globalAlpha = a;
    font(ctx, 26, SERIF, 'italic'); centerText(ctx, 'a pianist, her cat, and an unfinished song', cx, 392, C.ink2, a);
    G.titleItems.forEach((it, i) => {
      const sel = i === G.titleSel, y = 466 + i * 48;
      font(ctx, sel ? 34 : 28, SERIF, sel ? '600' : '');
      centerText(ctx, it.label, cx, y, sel ? C.ink : C.char, a);
      if (sel) { ctx.fillStyle = C.yellow; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(cx - ctx.measureText(it.label).width / 2 - 22, y + 1, 4, 0, TAU); ctx.fill(); }
    });
    font(ctx, 19, SERIF, 'italic');
    centerText(ctx, 'move  A D or arrows     jump  Space     dash  Shift', cx, 600, C.ink2, a * 0.85);
    centerText(ctx, 'interact  E     pause  Esc     mute  M', cx, 628, C.ink2, a * 0.85);
    font(ctx, 16, SERIF, 'italic');
    centerText(ctx, 'piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0', cx, 686, C.ink2, a * 0.8);
    ctx.restore();
    return;
  }
  ctx.save(); ctx.globalAlpha = a;
  fermata(ctx, W / 2, 168, 1.2);
  font(ctx, 132, SERIF, '600'); ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '24px';
  ctx.fillText('CODA', W / 2 + 12, 262);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  font(ctx, 28, SERIF, 'italic'); centerText(ctx, 'a pianist, her cat, and an unfinished song', W / 2, 344, C.char, a);
  const items = G.titleItems;
  items.forEach((it, i) => {
    const sel = i === G.titleSel, y = 452 + i * 48;
    font(ctx, sel ? 34 : 28, SERIF, sel ? '600' : '');
    centerText(ctx, it.label, W / 2, y, sel ? C.ink : C.char, a);
    if (sel) { ctx.fillStyle = C.yellow; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(W / 2 - ctx.measureText(it.label).width / 2 - 22, y + 1, 4, 0, TAU); ctx.fill(); ctx.globalAlpha = a; }
  });
  font(ctx, 19, SERIF, 'italic');
  centerText(ctx, 'move  A D / arrows     jump  Space     dash  Shift     interact  E     pause  Esc', W / 2, H - 46, C.char, a * 0.85);
  ctx.restore();
}

/** in-play overlay: prompts, thoughts, hints, counters, cards */
export function drawOverlay(ctx, G) {
  // interaction prompt above things you can use
  if (G.prompt && G.player.state !== 'fade') {
    const s = G.toScreen(G.prompt.x, G.prompt.y), k = G.input.pad ? 'Y' : 'E';
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(s.x, s.y, 14, 0, TAU); ctx.fill();
    font(ctx, 19, SERIF, '600'); centerText(ctx, k, s.x, s.y + 1, C.paper);
    font(ctx, 23, SERIF, 'italic'); ctx.textAlign = 'left'; ctx.fillStyle = C.ink;
    ctx.save(); ctx.shadowColor = 'rgba(234,227,210,0.95)'; ctx.shadowBlur = 12; ctx.fillText(G.prompt.text, s.x + 22, s.y + 1); ctx.fillText(G.prompt.text, s.x + 22, s.y + 1); ctx.restore();
    ctx.fillText(G.prompt.text, s.x + 22, s.y + 1);
  }
  // handwritten thought
  const th = G.thoughtMsg;
  if (th) {
    const a = fadeIO(th.t, th.dur, 0.6, 1.0);
    font(ctx, 40, HAND);
    centerText(ctx, th.text, W / 2, H - 128, C.ink, a * 0.95, true);
  }
  const hm = G.hintMsg;
  if (hm && hm.text) { font(ctx, 25, SERIF, 'italic'); centerText(ctx, hm.text, W / 2, H - 70, C.ink2, fadeIO(hm.t, hm.dur, 0.4, 0.8), true); }
  // Lost Notes count and Tempo, briefly, when they change
  const tm = G.toastMsg;
  if (tm) {
    const a = fadeIO(tm.t, 3.4, 0.3, 1.0);
    ctx.globalAlpha = a; noteGlyph(ctx, W - 132, 64, 1, C.yellow); ctx.globalAlpha = 1;
    font(ctx, 28, SERIF, '600'); ctx.textAlign = 'left'; ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.fillText(`${G.notes.size} / 7`, W - 112, 58); ctx.globalAlpha = 1;
  }
  if (G.tempoShow > 0 && G.beatOn) {
    const a = clamp(G.tempoShow, 0, 1);
    font(ctx, 17, SERIF, 'italic'); ctx.textAlign = 'right'; ctx.globalAlpha = a * 0.8; ctx.fillStyle = C.char; ctx.fillText('tempo', W - 108, 104);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i < G.tempo ? C.ink : inkA(0.18); ctx.beginPath(); ctx.arc(W - 92 + i * 16, 100, 5, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  const cd = G.cardMsg;
  if (cd) drawCard(ctx, cd.title, cd.sub, fadeIO(cd.t, cd.dur, 1.2, 1.4));
}

export function drawCard(ctx, title, sub, a, col = C.ink) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a * 0.28; ctx.strokeStyle = col; ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) { const y = H / 2 - 54 + i * 18; ctx.beginPath(); ctx.moveTo(W / 2 - 330, y); ctx.lineTo(W / 2 + 330, y); ctx.stroke(); }
  ctx.restore();
  font(ctx, 76, SERIF, '600'); centerText(ctx, title, W / 2, H / 2 - 20, col, a);
  if (sub) { font(ctx, 30, SERIF, 'italic'); centerText(ctx, sub, W / 2, H / 2 + 46, col === C.ink ? C.char : col, a); }
}

export function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(234,227,210,0.88)'; ctx.fillRect(0, 0, W, H);
  font(ctx, 64, SERIF, '600'); centerText(ctx, 'Fermata', W / 2, 150);
  font(ctx, 24, SERIF, 'italic'); centerText(ctx, 'paused', W / 2, 200, C.char);
  G.pauseItems().forEach((it, i) => {
    const sel = i === G.pauseSel, y = 290 + i * 50;
    font(ctx, sel ? 32 : 27, SERIF, sel ? '600' : '');
    centerText(ctx, it.label, W / 2, y, sel ? C.ink : C.char);
    if (sel) { ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(W / 2 - ctx.measureText(it.label).width / 2 - 22, y + 1, 4, 0, TAU); ctx.fill(); }
  });
  font(ctx, 19, SERIF, 'italic'); centerText(ctx, 'up / down to choose, Enter or Space to change', W / 2, H - 56, C.char);
}

export function drawEnd(ctx, G) {
  const t = G.endT;
  ctx.fillStyle = '#121014'; ctx.fillRect(0, 0, W, H);
  drawCard(ctx, 'II.  Fortissimo', 'anger', fadeIO(t, 4.6, 1.2, 1.2), C.paper);
  if (t < 5) return;
  const a = clamp((t - 5) / 1.5, 0, 1);
  drawEndArt(ctx, G, a);
  const cx = 860;
  font(ctx, 38, HAND); centerText(ctx, 'You always waited for me here.', 350, 640, '#d8cfbd', a);
  font(ctx, 50, SERIF, '600'); centerText(ctx, 'End of the first movement', cx, 220, C.paper, a);
  font(ctx, 26, SERIF, 'italic'); centerText(ctx, 'This is the playable prototype of Coda.', cx, 272, '#b9b0a0', a);
  const mins = Math.floor(G.stats.time / 60), secs = Math.floor(G.stats.time % 60);
  font(ctx, 30); centerText(ctx, `Lost Notes found  ${G.notes.size} / 7`, cx, 360, C.paper, a);
  centerText(ctx, `Time  ${mins}:${String(secs).padStart(2, '0')}`, cx, 404, C.paper, a);
  font(ctx, 24, SERIF, 'italic'); centerText(ctx, 'Thank you for playing.', cx, 480, '#b9b0a0', a);
  font(ctx, 18, SERIF, 'italic'); centerText(ctx, 'Piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0)', cx, 528, '#8f877a', a);
  font(ctx, 21); centerText(ctx, 'Enter — play again', cx, H - 70, '#b9b0a0', a * (0.6 + 0.4 * Math.sin(t * 2)));
}

export function drawDebug(ctx, G) {
  const p = G.player;
  const lines = [
    `fps ${G.fps.toFixed(0)}  scene ${G.level?.name}`,
    `beat ${G.beat.toFixed(2)}  on ${G.beatOn}  tempo ${G.tempo}  streak ${G.streak}`,
    p ? `x ${(p.x / 40).toFixed(1)}  y ${(p.y / 40).toFixed(1)}  vx ${p.vx.toFixed(0)}  vy ${p.vy.toFixed(0)}  ${p.state}${p.grounded ? ' ground' : ''}` : '',
    `flags ${Object.keys(G.flags).filter((k) => G.flags[k]).join(' ')}`,
    `muffle ${Math.max(G.hush, G.danger).toFixed(2)}  latency ${(G.latency * 1000).toFixed(0)} ms`,
  ];
  ctx.fillStyle = 'rgba(234,227,210,0.8)'; ctx.fillRect(8, 8, 470, 18 * lines.length + 10);
  ctx.font = '13px monospace'; ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, 14, 14 + i * 18));
}
