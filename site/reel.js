// The short film at the top of the page. It is cut in the browser, from the
// same pieces that everybody can use.

import { drawCaption } from './engine/demo.js';
import { pages } from './engine/text.js';
import { getSpice, painter } from './player.js';

const say = (text, pace) => text.split(' ').map((q, k) => ({ text: q, start: 0.15 + k * pace, end: 0.1 + (k + 1) * pace }));

const SCENES = [
  { on: 'night-drive', seconds: 2.7, put: [{ use: 'slam', with: { title: 'spice it up' } }] },
  { on: 'sea-breeze', seconds: 3, join: 'whip-pan', words: say('captions that jump on every single word', 0.38), caption: 'loud-and-clear' },
  { on: 'comic-burst', seconds: 2, join: 'iris-pop', put: [{ use: 'comic-pow', at: 0.3, with: { title: 'wow!' } }] },
  { on: 'golden-hills', seconds: 2.9, join: 'crumble', effect: 'handheld', put: [{ use: 'marker-note', at: 0.5, with: { title: 'made by people like you' } }] },
  { on: 'city-lights', seconds: 2.8, join: 'ribbon-wipe', put: [{ use: 'neon-sign', at: 0.5, with: { title: 'open source' } }] },
];

let at = 0;
for (const scene of SCENES) {
  const join = { 'whip-pan': 0.6, 'iris-pop': 0.8, crumble: 1.3, 'ribbon-wipe': 1 }[scene.join] || 0;
  scene.start = Math.max(0, at - join);
  scene.joinSeconds = join;
  at = scene.start + scene.seconds;
}
export const REEL_SECONDS = at;
export const REEL_SPICES = [...new Set(SCENES.flatMap((s) => [s.on, s.join, s.caption, s.effect, ...(s.put || []).map((q) => q.use)]).filter(Boolean))];

function drawScene(ctx, scene, time) {
  const { width: w, height: h } = ctx.canvas;
  const local = Math.max(0, time - scene.start);
  const back = getSpice(scene.on);
  if (scene.effect) {
    const clip = painter.borrow(w, h);
    painter.draw(clip.getContext('2d'), back, { t: local % back.seconds, d: back.seconds });
    painter.draw(ctx, getSpice(scene.effect), { t: local, d: scene.seconds, frames: { clip } });
    painter.giveBack(clip);
  } else painter.draw(ctx, back, { t: local % back.seconds, d: back.seconds });
  for (const { use, at: from = 0.1, with: controls } of scene.put || []) {
    const d = scene.seconds - from;
    if (local >= from) painter.draw(ctx, getSpice(use), { t: local - from, d, controls });
  }
  if (scene.caption) drawCaption(painter, ctx, getSpice(scene.caption), pages(scene.words, getSpice(scene.caption).page), local);
}

export function drawReel(ctx, time) {
  const { width: w, height: h } = ctx.canvas;
  time %= REEL_SECONDS;
  const active = SCENES.filter((s) => time >= s.start && time < s.start + s.seconds);
  if (active.length < 2) { drawScene(ctx, active[0] || SCENES[0], time); return; }
  const [a, b] = active;
  const [from, to] = [painter.borrow(w, h), painter.borrow(w, h)];
  drawScene(from.getContext('2d'), a, time);
  drawScene(to.getContext('2d'), b, time);
  painter.draw(ctx, getSpice(b.join), { t: time - b.start, d: b.joinSeconds, frames: { from, to } });
  painter.giveBack(from);
  painter.giveBack(to);
}
