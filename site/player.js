// Plays spices on canvases. Used by the gallery, the pages of single spices and the studio.

import { compileSpice } from './engine/compile.js';
import { drawDemo } from './engine/demo.js';
import { createPainter } from './engine/draw.js';
import { hasFilter } from './engine/filter.js';
import { FONTS } from './engine/spec.js';

export const painter = createPainter((w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
});

const root = new URL('./', import.meta.url);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Fonts load when something first needs them. Until then a spare font stands in.
const wanted = new Set();
let fontsChanged = () => {};
export const onFonts = (run) => { fontsChanged = run; };
export function loadFonts(json) {
  const text = JSON.stringify(json);
  for (const [name, { file }] of Object.entries(FONTS)) {
    if (wanted.has(name) || !(text.includes(`"${name}"`) || name === 'Poppins Bold')) continue;
    wanted.add(name);
    const face = new FontFace(`cs ${name}`, `url("${new URL(`fonts/${file}.ttf`, root)}")`);
    face.load().then((ready) => { document.fonts.add(ready); for (const p of players) p.forget(); fontsChanged(); }).catch(() => {});
  }
}

const compiled = new Map();
let shelf = null;
export async function loadShelf() {
  shelf ||= await (await fetch(new URL('spices.json', root))).json();
  return shelf;
}
export function getSpice(id) {
  if (!compiled.has(id)) {
    const entry = shelf?.find((s) => s.id === id);
    if (entry) loadFonts(entry.json);
    compiled.set(id, entry ? compileSpice(entry.json).spice : null);
  }
  return compiled.get(id);
}

const players = new Set();
let running = false;

/** One canvas with one spice on it. */
export class Player {
  constructor(canvas, spice, { shape = [1, 1], width = 360, controls } = {}) {
    Object.assign(this, { canvas, spice, controls, time: 0, playing: !calm.matches, visible: true, fresh: true, last: null });
    this.ctx = canvas.getContext('2d');
    this.resize(shape, width);
    players.add(this);
    start();
  }
  resize([a, b], width) {
    // Without a filter of its own, a canvas needs more time for each dot.
    const w = Math.max(2, Math.round(hasFilter(this.ctx) ? width : Math.min(width, 640)));
    this.canvas.width = w;
    this.canvas.height = Math.round((w * b) / a);
    this.fresh = true;
    start();
  }
  set(changes) {
    Object.assign(this, changes);
    this.fresh = true;
    start();
  }
  forget() { this.fresh = true; start(); }
  stop() { players.delete(this); }
  tick(now) {
    if (this.playing && this.visible && this.last !== null) this.time += Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
  }
  paint() {
    if (!this.spice) return;
    this.fresh = false;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    try {
      if (this.draw) this.draw(this.ctx, this.time);
      else drawDemo(painter, this.ctx, this.spice, this.time, { getBackdrop: this.getBackdrop || getSpice, controls: this.controls });
      this.onpaint?.(this.time);
    } catch (error) {
      this.playing = false;
      this.onerror?.(error);
    }
  }
}

// All players share the time of each frame, so that the page stays smooth
// however many of them are in view.
let turn = 0;
function start() {
  if (running) return;
  running = true;
  requestAnimationFrame(loop);
}
function loop(now) {
  const all = [...players].filter((p) => p.visible && (p.fresh || p.playing));
  if (!all.length) { running = false; for (const p of players) p.last = null; return; }
  for (const p of players) p.tick(now);
  const end = performance.now() + 11;
  for (let k = 0; k < all.length; k++) {
    all[(turn + k) % all.length].paint();
    if (performance.now() > end) { turn = (turn + k + 1) % all.length; break; }
  }
  requestAnimationFrame(loop);
}

export function watch(player) {
  const seen = new IntersectionObserver(([entry]) => { player.visible = entry.isIntersecting; if (entry.isIntersecting) start(); }, { rootMargin: '60px' });
  seen.observe(player.canvas);
}

/** Builds elements without ever turning text into markup. */
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return node;
}

export function copyButton(label, text) {
  const button = el('button', { type: 'button', class: 'small', text: label });
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(typeof text === 'function' ? text() : text); button.textContent = 'Copied'; }
    catch { button.textContent = 'Select it by hand, please'; }
    setTimeout(() => { button.textContent = label; }, 1600);
  });
  return button;
}

/** Fields for the controls of a spice. Calls back with all values on each change. */
export function controlFields(spice, onchange) {
  const values = Object.fromEntries(Object.entries(spice.controls).map(([k, c]) => [k, c.default]));
  const fields = Object.entries(spice.controls).map(([name, c]) => {
    let input;
    if (c.type === 'text') input = el('input', { type: 'text', value: c.default, maxlength: 280 });
    else if (c.type === 'color') input = el('input', { type: 'color', value: c.default.length === 4 ? `#${[...c.default.slice(1)].map((q) => q + q).join('')}` : c.default });
    else if (c.type === 'font') input = el('select', {}, Object.keys(FONTS).map((f) => el('option', { value: f, selected: f === c.default, text: f })));
    else input = el('input', { type: c.max > 100000 ? 'number' : 'range', min: c.min, max: c.max, step: c.step ?? 'any', value: c.default });
    input.addEventListener('input', () => {
      let v = c.type === 'number' ? Number(input.value) : input.value;
      if (c.type === 'number') v = Math.min(c.max, Math.max(c.min, v));
      values[name] = v === '' ? ' ' : v;
      if (c.type === 'font') loadFonts([v]);
      onchange({ ...values });
    });
    return el('label', { class: 'field' }, el('span', { text: c.label || name }), input);
  });
  return { fields, values };
}
