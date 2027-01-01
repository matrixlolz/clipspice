// The tests that every spice has to pass. They run on your computer with
// "npm run check" and again on GitHub for each pull request.

import path from 'node:path';
import { compileSpice, readControls } from '../engine/compile.js';
import { demoBackdrops, SENTENCE, speak, drawCaption } from '../engine/demo.js';
import { TooMuch } from '../engine/draw.js';
import { isStillStarter, likeness } from '../engine/likeness.js';
import { LIMITS } from '../engine/spec.js';
import { starter } from '../engine/starters.js';
import { pages } from '../engine/text.js';
import { createCanvas, painter } from './node-canvas.js';
import { files, open } from './shelf.js';
import fs from 'node:fs';

const SHAPES = { tall: [180, 320], wide: [320, 180], square: [240, 240] };
const LONG_TEXT = 'A much longer line that somebody will surely type in here one day';

const backdrops = new Map();
function backdropFrame(id, w, h) {
  if (!backdrops.has(id)) {
    const hit = files().find((f) => f.kind === 'backdrop' && f.id === id);
    backdrops.set(id, hit ? open(hit.file).spice : null);
  }
  const spice = backdrops.get(id);
  if (!spice) return null;
  const canvas = createCanvas(w, h);
  painter.draw(canvas.getContext('2d'), spice, { t: spice.seconds * 0.35, d: spice.seconds });
  return canvas;
}

const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;

function difference(a, b) {
  let sum = 0;
  for (let k = 0; k < a.length; k += 4) sum += Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]);
  return sum / (a.length * 0.75);
}

// Brightness as the eye sees it, 0 to 1, for a 12 by 12 grid.
const LINEAR = Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function brightness(data, w, h) {
  const grid = new Float64Array(144);
  const count = new Float64Array(144);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const k = (y * w + x) * 4;
    const cell = Math.floor((y / h) * 12) * 12 + Math.floor((x / w) * 12);
    grid[cell] += 0.2126 * LINEAR[data[k]] + 0.7152 * LINEAR[data[k + 1]] + 0.0722 * LINEAR[data[k + 2]];
    count[cell]++;
  }
  return grid.map((v, k) => v / count[k]);
}

/**
 * Counts flashes in the way that WCAG 2.3.1 describes: a clear jump in
 * brightness and back, over a quarter of the picture, more than three times
 * within one second. Such flicker can trigger seizures.
 */
export function flashes(frames, fps) {
  const cells = frames[0].length;
  const turns = Array.from({ length: frames.length }, () => 0);
  for (let c = 0; c < cells; c++) {
    let [low, high, way] = [frames[0][c], frames[0][c], 0];
    for (let f = 1; f < frames.length; f++) {
      const v = frames[f][c];
      if (way >= 0 && v > high) high = v;
      if (way <= 0 && v < low) low = v;
      if (way >= 0 && high - v >= 0.1 && v < 0.8) { if (way !== 0 || high - low >= 0.1) turns[f]++; way = -1; low = v; }
      else if (way <= 0 && v - low >= 0.1 && low < 0.8) { turns[f]++; way = 1; high = v; }
    }
  }
  const jumps = turns.map((q) => (q / cells >= 0.25 ? 1 : 0));
  let worst = 0;
  for (let f = 0; f < jumps.length; f++) worst = Math.max(worst, jumps.slice(f, f + fps).reduce((a, b) => a + b, 0));
  return worst / 2;
}

/**
 * Looks at one file from every side.
 * "all" are the spices that it has to differ from: the ones on the shelf.
 * @returns {{ id, problems: {at, says}[], tips: string[], spice, time }}
 */
export function inspect(file, all = files()) {
  const id = path.basename(file, '.json');
  const problems = [];
  const tips = [];
  const say = (at, says) => problems.push({ at, says });
  const result = (spice, time) => ({ id, file, problems, tips, spice, time });

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 40) say('file name', 'needs small letters, numbers and single dashes, like "my-title.json"');
  if (fs.statSync(file).size > LIMITS.bytes) say('file', `is bigger than ${LIMITS.bytes / 1000} KB`);
  const { json, spice, problems: found } = open(file);
  problems.push(...found);
  if (!spice) return result(null, 0);
  const folder = path.basename(path.dirname(file));
  if (all.some((f) => path.resolve(f.file) === path.resolve(file)) && folder !== spice.kind) say('kind', `is "${spice.kind}", but the file is in the "${folder}" folder`);
  for (const other of all) {
    if (path.resolve(other.file) === path.resolve(file)) continue;
    if (other.id === id) say('file name', `is taken: ${other.kind}/${other.id}.json`);
    const its = open(other.file).json;
    if (!its) continue;
    if (its.name?.toLowerCase() === spice.name.toLowerCase()) say('name', `is taken by ${other.kind}/${other.id}.json`);
    if (other.kind === spice.kind) {
      const same = likeness(json, its);
      if (same > 0.85) say('layers', `are ${Math.round(same * 100)}% the same as ${other.kind}/${other.id}.json. Change what it does, not only its colours or words`);
      else if (same > 0.6) tips.push(`It shares ${Math.round(same * 100)}% of its parts with "${other.id}". If you started from it, add "after": "${other.id}".`);
    }
  }
  if (spice.after && !all.some((f) => f.id === spice.after)) say('after', `names "${spice.after}", which isn't on the shelf`);
  for (const key of ['backdrop', 'backdrop2']) if (spice.demo[key] && !all.some((f) => f.kind === 'backdrop' && f.id === spice.demo[key])) say(`demo.${key}`, `names "${spice.demo[key]}", which isn't a backdrop on the shelf`);
  if (problems.length) return result(null, 0);

  const [one, two] = demoBackdrops(spice);
  const words = pages(speak(SENTENCE), spice.page);
  const overlaid = ['title', 'overlay', 'caption'].includes(spice.kind);
  const render = (w, h, t, d, { controls, over = false, sentence = words } = {}) => {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const frames = spice.kind === 'transition' ? { from: backdropFrame(one, w, h), to: backdropFrame(two, w, h) }
      : spice.kind === 'effect' ? { clip: backdropFrame(one, w, h) } : undefined;
    if (over && overlaid) ctx.drawImage(backdropFrame(one, w, h), 0, 0);
    if (spice.kind === 'caption') drawCaption(painter, ctx, spice, sentence, t, controls);
    else painter.draw(ctx, spice, { t, d, controls, frames });
    return canvas;
  };
  const length = spice.kind === 'caption' ? words.at(-1).end : spice.seconds;

  try {
    // In every shape, something has to show, and a background has to cover everything.
    for (const [shape, [w, h]] of Object.entries(SHAPES)) {
      const data = pixels(render(w, h, length * 0.5, length));
      let seen = 0;
      let holes = 0;
      for (let k = 3; k < data.length; k += 4) { if (data[k] > 24) seen++; if (data[k] < 250) holes++; }
      const total = data.length / 4;
      if (overlaid && seen / total < 0.0015) say('layers', `show almost nothing halfway through on a ${shape} picture`);
      if (overlaid && spice.kind === 'caption' && seen / total > 0.75) say('layers', `cover the whole ${shape} picture. A ${spice.kind} should leave the video visible`);
      if (!overlaid && holes / total > 0.002) say('layers', `leave ${Math.max(0.2, (holes / total) * 100).toFixed(1)}% of a ${shape} picture empty. Fill it to the edges`);
      if (spice.kind === 'transition') {
        for (const [t, name, other] of [[0, 'start', one], [spice.seconds, 'end', two]]) {
          const gap = difference(pixels(render(w, h, t, length)), pixels(backdropFrame(other, w, h)));
          if (gap > 2.5) say('layers', `don't ${name} with the plain ${name === 'start' ? 'first' : 'second'} clip on a ${shape} picture, so there would be a jump`);
        }
      }
      if (spice.kind === 'backdrop') {
        const gap = difference(pixels(render(w, h, 0, length)), pixels(render(w, h, spice.seconds, length)));
        if (gap > 4) say('layers', `don't loop on a ${shape} picture: the last moment has to look like the first. Use p with whole turns, like wave(p)`);
      }
    }
    // It has to move, and to look the same each time.
    const [w, h] = SHAPES[spice.demo.shape || 'wide'];
    const moments = [0.08, 0.2, 0.4, 0.6, 0.8, 0.94].map((k) => pixels(render(w, h, length * k, length, { over: true })));
    if (Math.max(...moments.slice(1).map((m, k) => difference(moments[k], m))) < 0.05) say('layers', 'don\'t visibly move');
    if (difference(pixels(render(w, h, length * 0.4, length)), pixels(render(w, h, length * 0.4, length))) > 0) say('layers', 'don\'t give the same picture twice');
    // People make things shorter and longer, and type more than you expect.
    if (spice.kind !== 'caption') for (const d of [Math.max(0.3, spice.seconds * 0.5), spice.seconds * 2.5]) render(w, h, d * 0.5, d);
    const texts = Object.entries(spice.controls).filter(([, c]) => c.type === 'text');
    if (overlaid && (texts.length || spice.kind === 'caption')) {
      const controls = readControls(spice, Object.fromEntries(texts.map(([name]) => [name, LONG_TEXT]))).values;
      const sentence = pages(speak('Extraordinarily complicated circumstances notwithstanding everybody'), spice.page);
      const t = spice.kind === 'caption' ? sentence[0].start + (sentence[0].end - sentence[0].start) * 0.9 : length * 0.55;
      const data = pixels(render(180, 320, t, length, { controls, sentence }));
      let edge = 0;
      for (let y = 0; y < 320; y++) for (const x of [0, 179]) if (data[(y * 180 + x) * 4 + 3] > 128) edge++;
      if (edge > 60 && spice.kind === 'caption') say('layers', 'run off the sides of a tall picture when the words are long. Set "width" and "lines"');
    }
    // No dangerous flicker.
    const fps = 24;
    const small = [];
    const count = Math.min(24 * 5, Math.ceil(Math.max(length, spice.kind === 'transition' ? 1 : 0) * fps));
    for (let k = 0; k < count; k++) small.push(brightness(pixels(render(96, 96, Math.min(k / fps, length), length, { over: true })), 96, 96));
    const worst = flashes(small, fps);
    if (worst > 3) say('layers', `flash about ${Math.round(worst)} times in one second. More than 3 can trigger seizures, so calm it down`);
    // And it should be quick at full size.
    const [fw, fh] = spice.demo.shape === 'wide' ? [1920, 1080] : [1080, 1920];
    render(fw, fh, length * 0.5, length).data?.();
    const began = performance.now();
    render(fw, fh, length * 0.45, length).data?.();
    const time = performance.now() - began;
    if (time > 2500) say('layers', `take ${(time / 1000).toFixed(1)} seconds for one full-size picture. Use fewer copies or less blur`);
    else if (time > 600) tips.push(`One full-size picture takes ${Math.round(time)} ms. Fewer copies or less blur would make it quicker.`);
    if (isStillStarter(json, starter(spice.kind, id))) say('layers', 'still move like the ones from the start. Change what they do, not only the colours or words');
    return result(problems.length ? null : spice, time);
  } catch (error) {
    if (!(error instanceof TooMuch)) throw error;
    say('layers', error.message);
    return result(null, 0);
  }
}
