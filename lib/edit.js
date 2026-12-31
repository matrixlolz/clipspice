// A whole video, described by one small file: clips in a row, spices on top.

import fs from 'node:fs';
import path from 'node:path';
import { readControls } from '../engine/compile.js';
import { drawCaption } from '../engine/demo.js';
import { nearest } from '../engine/expr.js';
import { pages } from '../engine/text.js';
import { openFrames, probe } from './ffmpeg.js';
import { createCanvas, painter } from './node-canvas.js';
import { get } from './shelf.js';
import { readWords } from './words.js';

export const SIZES = { tall: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] };
const PHOTO = /\.(png|jpe?g|webp|bmp|gif|avif)$/i;

export function readSize(value = 'tall') {
  if (SIZES[value]) return SIZES[value];
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(value);
  if (!m) throw new Error(`"${value}" isn't a size. Use tall, wide, square or something like 1280x720`);
  return [Number(m[1]), Number(m[2])].map((q) => q - (q % 2));
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Reads an edit file and works out when everything happens. Lists all problems at once. */
export function planEdit(file) {
  const folder = path.dirname(path.resolve(file));
  let json;
  try {
    json = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${path.basename(file)} isn't valid JSON: ${error.message}`);
  }
  const problems = [];
  const say = (at, says) => problems.push(`${at} ${says}`);
  const attempt = (at, run) => { try { return run(); } catch (error) { say(at, error.message); return null; } };
  const known = (object, allowed, at) => {
    for (const key of Object.keys(object)) {
      if (allowed.includes(key)) continue;
      const hit = nearest(key, allowed);
      say(`${at}.${key}`, `isn't something this place knows${hit ? `. Did you mean "${hit}"?` : `. It knows: ${allowed.join(', ')}`}`);
    }
  };
  const number = (value, fallback, min, max, at) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !(value >= min && value <= max)) { say(at, `needs a number from ${min} to ${max}`); return fallback; }
    return value;
  };
  const find = (name, at) => {
    const full = path.resolve(folder, String(name));
    if (!fs.existsSync(full)) { say(at, `can't find "${name}" next to the edit file`); return null; }
    return full;
  };
  const useSpice = (value, kinds, at) => {
    const spice = attempt(at, () => get(/[\\/]|\.json$/.test(value.use) ? path.resolve(folder, value.use) : String(value.use), kinds));
    if (!spice) return null;
    if (value.with !== undefined && !isObject(value.with)) say(`${at}.with`, 'needs to be an object of controls');
    const { values, problems: wrong } = readControls(spice, isObject(value.with) ? value.with : {});
    wrong.forEach((q) => say(`${at}.with`, q));
    return { spice, controls: values };
  };

  if (!isObject(json)) throw new Error('The edit file needs to be one { } object');
  known(json, ['size', 'fps', 'clips', 'layers', 'music', 'note'], 'edit');
  const [w, h] = attempt('size', () => readSize(json.size)) || SIZES.tall;
  const fps = number(json.fps, 30, 1, 60, 'fps');
  if (!Array.isArray(json.clips) || !json.clips.length) say('clips', 'needs a list with at least one clip');

  const clips = [];
  let end = 0;
  for (const [k, c] of (Array.isArray(json.clips) ? json.clips : []).entries()) {
    const at = `clips[${k}]`;
    if (!isObject(c)) { say(at, 'needs to be an object'); continue; }
    known(c, ['src', 'use', 'with', 'from', 'to', 'seconds', 'fit', 'focus', 'speed', 'volume', 'words', 'effects', 'join', 'note'], at);
    const clip = { effects: [], words: [], volume: number(c.volume, 1, 0, 4, `${at}.volume`), speed: number(c.speed, 1, 0.5, 4, `${at}.speed`), from: number(c.from, 0, 0, 1e6, `${at}.from`) };
    if ((c.src === undefined) === (c.use === undefined)) { say(at, 'needs either "src" (a video or photo) or "use" (a backdrop)'); continue; }
    if (c.use !== undefined) {
      Object.assign(clip, useSpice(c, ['backdrop'], at));
      if (!clip.spice) continue;
      clip.seconds = number(c.seconds, clip.spice.seconds, 0.1, 3600, `${at}.seconds`);
    } else {
      clip.file = find(c.src, `${at}.src`);
      if (!clip.file) continue;
      clip.still = PHOTO.test(clip.file);
      const info = probe(clip.file);
      if (!info.picture) { say(`${at}.src`, `"${c.src}" has no picture that ffmpeg can read`); continue; }
      clip.sound = !clip.still && info.sound;
      if (clip.still) clip.seconds = number(c.seconds, 3, 0.1, 3600, `${at}.seconds`);
      else {
        const to = number(c.to, info.seconds ?? 1e6, 0, 1e6, `${at}.to`);
        clip.seconds = number(c.seconds, (Math.min(to, info.seconds ?? to) - clip.from) / clip.speed, 0.1, 36000, `${at}.seconds`);
        if (!(clip.seconds >= 0.1)) { say(at, `has nothing to show: "from" is ${clip.from} and the file is ${info.seconds} seconds long`); continue; }
        if (info.seconds && clip.from + clip.seconds * clip.speed > info.seconds + 0.25) { say(at, `runs past the end of "${c.src}", which is ${info.seconds} seconds long`); continue; }
      }
      clip.fit = c.fit ?? 'cover';
      if (!['cover', 'contain', 'blur'].includes(clip.fit)) say(`${at}.fit`, 'needs to be "cover", "contain" or "blur"');
      const focus = Array.isArray(c.focus) ? c.focus : [c.focus ?? 0.5, 0.5];
      clip.focus = focus.length === 2 && focus.every((q) => typeof q === 'number' && q >= 0 && q <= 1) ? focus : (say(`${at}.focus`, 'needs [left to right, top to bottom], each 0 to 1'), [0.5, 0.5]);
      if (c.words !== undefined) {
        const list = find(c.words, `${at}.words`);
        if (list) clip.words = attempt(`${at}.words`, () => readWords(list)) || [];
      }
    }
    if (c.join !== undefined && clips.length) {
      const join = typeof c.join === 'string' ? { use: c.join } : c.join;
      if (!isObject(join)) say(`${at}.join`, 'needs the name of a transition');
      else {
        known(join, ['use', 'with', 'seconds'], `${at}.join`);
        const hit = useSpice(join, ['transition'], `${at}.join`);
        if (hit) {
          const most = Math.min(clips.at(-1).seconds - (clips.at(-1).join?.seconds || 0), clip.seconds) * 0.95;
          clip.join = { ...hit, seconds: Math.min(number(join.seconds, hit.spice.seconds, 0.1, 10, `${at}.join.seconds`), most) };
        }
      }
    } else if (c.join !== undefined) say(`${at}.join`, 'can\'t be on the first clip, because nothing comes before it');
    clip.start = Math.max(0, end - (clip.join?.seconds || 0));
    end = clip.start + clip.seconds;
    clip.words = clip.words
      .map((q) => ({ text: q.text, start: clip.start + (q.start - clip.from) / clip.speed, end: clip.start + (q.end - clip.from) / clip.speed }))
      .filter((q) => (q.start + q.end) / 2 > clip.start && (q.start + q.end) / 2 < end)
      .map((q) => ({ ...q, start: Math.max(q.start, clip.start), end: Math.min(q.end, end) }));
    for (const [e, value] of (Array.isArray(c.effects) ? c.effects : c.effects === undefined ? [] : (say(`${at}.effects`, 'needs a list'), [])).entries()) {
      const effect = typeof value === 'string' ? { use: value } : value;
      const where = `${at}.effects[${e}]`;
      if (!isObject(effect)) { say(where, 'needs the name of an effect'); continue; }
      known(effect, ['use', 'with', 'at', 'seconds'], where);
      const hit = useSpice(effect, ['effect'], where);
      if (!hit) continue;
      const start = number(effect.at, 0, 0, clip.seconds, `${where}.at`);
      clip.effects.push({ ...hit, at: start, seconds: number(effect.seconds, clip.seconds - start, 0.05, 36000, `${where}.seconds`) });
    }
    clips.push(clip);
  }

  const layers = [];
  const spoken = clips.flatMap((c) => c.words).sort((a, b) => a.start - b.start);
  if (json.layers !== undefined && !Array.isArray(json.layers)) say('layers', 'needs a list');
  for (const [k, l] of (Array.isArray(json.layers) ? json.layers : []).entries()) {
    const at = `layers[${k}]`;
    if (!isObject(l) || l.use === undefined) { say(at, 'needs "use" with the name of a title, caption or overlay'); continue; }
    known(l, ['use', 'with', 'at', 'seconds', 'words', 'note'], at);
    const hit = useSpice(l, ['title', 'overlay', 'caption'], at);
    if (!hit) continue;
    const layer = { ...hit, at: number(l.at, 0, 0, 36000, `${at}.at`) };
    if (hit.spice.kind === 'caption') {
      let words = spoken;
      if (l.words !== undefined) {
        const list = find(l.words, `${at}.words`);
        words = ((list && attempt(`${at}.words`, () => readWords(list))) || []).map((q) => ({ ...q, start: q.start + layer.at, end: q.end + layer.at }));
      }
      if (!words.length && !problems.length) say(at, 'has no words to show. Put "words": "talk.srt" on the clip, or on this layer');
      layer.pages = pages(words, hit.spice.page);
      layer.layouts = new Map();
    } else {
      const rest = Math.max(0.1, end - layer.at);
      layer.seconds = l.seconds === 'end' ? rest : number(l.seconds, Math.min(hit.spice.seconds, rest), 0.1, 36000, `${at}.seconds`);
      if (layer.at >= end && end > 0) say(`${at}.at`, `is after the end of the video (${end.toFixed(1)} seconds)`);
      layer.layouts = new Map();
    }
    layers.push(layer);
  }

  let music = null;
  if (json.music !== undefined) {
    const m = typeof json.music === 'string' ? { src: json.music } : json.music;
    if (!isObject(m)) say('music', 'needs a file name, or an object with "src"');
    else {
      known(m, ['src', 'volume', 'from', 'duck'], 'music');
      const full = find(m.src, 'music.src');
      if (full && !probe(full).sound) say('music.src', 'has no sound in it');
      music = { file: full, volume: number(m.volume, 0.35, 0, 4, 'music.volume'), from: number(m.from, 0, 0, 36000, 'music.from'), duck: m.duck !== false };
    }
  }
  if (problems.length) throw new Error(`${path.basename(file)} has ${problems.length === 1 ? 'a problem' : `${problems.length} problems`}:\n${problems.map((q) => `  ${q}`).join('\n')}`);
  return { w, h, fps, seconds: end, clips, layers, music };
}

/** Draws an edit moment by moment. Moments may only go forward. */
export function player(plan) {
  const { w, h, fps } = plan;
  const pair = [createCanvas(w, h), createCanvas(w, h)];

  async function clipFrame(clip, time, spare) {
    const local = Math.max(0, time - clip.start);
    let picture;
    if (clip.spice) {
      picture = spare;
      const ctx = picture.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      painter.draw(ctx, clip.spice, { t: local % clip.spice.seconds, d: clip.spice.seconds, controls: clip.controls });
    } else {
      clip.frames ||= openFrames(clip.file, { w, h, fps, from: clip.from, seconds: clip.seconds, fit: clip.fit, focus: clip.focus, speed: clip.speed, still: clip.still });
      picture = await clip.frames.at(Math.round(local * fps));
    }
    let borrowed = null;
    for (const e of clip.effects) {
      if (local < e.at || local > e.at + e.seconds) continue;
      const out = painter.borrow(w, h);
      painter.draw(out.getContext('2d'), e.spice, { t: local - e.at, d: e.seconds, controls: e.controls, frames: { clip: picture } });
      if (borrowed) painter.giveBack(borrowed);
      borrowed = picture = out;
    }
    return { picture, done: () => borrowed && painter.giveBack(borrowed) };
  }

  return {
    async draw(ctx, time) {
      time = Math.min(time, plan.seconds - 1e-6);
      const active = plan.clips.filter((c) => time >= c.start && time < c.start + c.seconds);
      const [a, b] = active.length > 1 ? active.slice(-2) : [active[0], null];
      ctx.save();
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      if (a && b?.join && time < b.start + b.join.seconds) {
        const [from, to] = [await clipFrame(a, time, pair[0]), await clipFrame(b, time, pair[1])];
        painter.draw(ctx, b.join.spice, { t: time - b.start, d: b.join.seconds, controls: b.join.controls, frames: { from: from.picture, to: to.picture } });
        from.done();
        to.done();
      } else if (a) {
        const { picture, done } = await clipFrame(b || a, time, pair[0]);
        ctx.drawImage(picture, 0, 0);
        done();
      }
      for (const l of plan.layers) {
        if (l.pages) drawCaption(painter, ctx, l.spice, l.pages, time, l.controls, l.layouts);
        else if (time >= l.at && time < l.at + l.seconds) painter.draw(ctx, l.spice, { t: time - l.at, d: l.seconds, controls: l.controls, layouts: l.layouts });
      }
      ctx.restore();
      for (const c of plan.clips) if (c.frames && time > c.start + c.seconds + 0.5) { c.frames.close(); c.frames = null; }
    },
    close() {
      for (const c of plan.clips) { c.frames?.close(); c.frames = null; }
    },
  };
}

/** The part of the ffmpeg command that mixes all sounds. */
export function mixSound(plan) {
  const inputs = [];
  const graph = [];
  const voices = [];
  let k = 1; // input 0 is the picture
  plan.clips.forEach((clip, c) => {
    if (!clip.sound || clip.volume === 0) return;
    inputs.push('-ss', String(clip.from), '-t', String(clip.seconds * clip.speed), '-i', clip.file);
    const parts = [`[${k}:a]aresample=48000,aformat=channel_layouts=stereo`];
    if (clip.speed !== 1) parts.push(`atempo=${clip.speed}`);
    if (clip.volume !== 1) parts.push(`volume=${clip.volume}`);
    const [fadeIn, fadeOut] = [clip.join?.seconds || 0.01, plan.clips[c + 1]?.join?.seconds || 0.01];
    parts.push(`afade=t=in:d=${fadeIn}`, `afade=t=out:st=${Math.max(0, clip.seconds - fadeOut)}:d=${fadeOut}`, `adelay=${Math.round(clip.start * 1000)}:all=1`);
    graph.push(`${parts.join(',')}[v${k}]`);
    voices.push(`[v${k}]`);
    k++;
  });
  const total = plan.seconds.toFixed(3);
  if (voices.length) graph.push(`${voices.join('')}amix=inputs=${voices.length}:normalize=0:duration=longest,apad,atrim=0:${total}[voice]`);
  if (plan.music) {
    inputs.push('-stream_loop', '-1', '-ss', String(plan.music.from), '-i', plan.music.file);
    graph.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${total},asetpts=PTS-STARTPTS,volume=${plan.music.volume},afade=t=out:st=${Math.max(0, plan.seconds - 1.2).toFixed(3)}:d=1.2[music]`);
    if (voices.length && plan.music.duck) {
      graph.push('[voice]asplit[said][key]', '[music][key]sidechaincompress=threshold=0.04:ratio=6:attack=40:release=500[under]', '[said][under]amix=inputs=2:normalize=0,alimiter=limit=0.95[sound]');
    } else if (voices.length) graph.push('[voice][music]amix=inputs=2:normalize=0,alimiter=limit=0.95[sound]');
    else graph.push('[music]alimiter=limit=0.95[sound]');
  } else if (voices.length) graph.push('[voice]alimiter=limit=0.95[sound]');
  return graph.length ? { inputs, graph: graph.join(';') } : null;
}
