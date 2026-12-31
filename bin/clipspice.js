#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const HELP = `ClipSpice: motion graphics for any video. Every effect is one small file.

  clipspice list [words]            what is on the shelf (--kind title, --json)
  clipspice show <spice>            what it does and what you can change (--json)
  clipspice make <spice> -o out.mov one effect as a video file
  clipspice edit <edit.json> -o out.mp4
                                    cut clips together and put spices on them
  clipspice look <spice | edit.json> [-o look.png]
                                    a sheet of still pictures, to see how it looks
  clipspice new <kind> <name>       start a spice of your own
  clipspice check [files]           run the tests that a spice has to pass
  clipspice studio                  the gallery and editor on your own computer

Options for make and look
  --with title="Hello" --with color=#ff0000   change controls
  --size tall | wide | square | 1280x720      (tall)
  --seconds 3   --fps 30   --at 1.5 (a .png of that moment)
  --over        put it on a demo picture instead of leaving it see-through
Files: .mov and .webm keep the background see-through, .mp4 and .gif don't, .png is one picture.`;

const options = {
  output: { type: 'string', short: 'o' }, kind: { type: 'string' }, json: { type: 'boolean' }, with: { type: 'string', multiple: true },
  size: { type: 'string' }, seconds: { type: 'string' }, fps: { type: 'string' }, at: { type: 'string' }, over: { type: 'boolean' },
  frames: { type: 'string' }, port: { type: 'string' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' }, quick: { type: 'boolean' },
};

async function main() {
  const { values: o, positionals } = parseArgs({ options, allowPositionals: true });
  const [command, ...rest] = positionals;
  if (o.version) return console.log(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version);
  if (!command || o.help || command === 'help') return console.log(HELP);
  const commands = { list, show, make, edit, look, new: create, check, studio };
  if (!Object.hasOwn(commands, command)) {
    const { nearest } = await import('../engine/expr.js');
    const hit = nearest(command, Object.keys(commands));
    throw new Error(`There is no command "${command}"${hit ? `. Did you mean "${hit}"?` : ''}\nRun clipspice help to see them all.`);
  }
  return commands[command](rest, o);
}

const number = (text, name, min, max) => {
  const v = Number(text);
  if (!(v >= min && v <= max)) throw new Error(`--${name} needs a number from ${min} to ${max}`);
  return v;
};
const one = (rest, what) => {
  if (!rest[0]) throw new Error(`Say which ${what}, like: clipspice ${what === 'edit file' ? 'edit my-video.json -o out.mp4' : 'make slam -o out.mov'}`);
  return rest[0];
};
const describe = (id, s) => ({
  id, kind: s.kind, name: s.name, by: s.by, about: s.about, seconds: s.seconds, tags: s.tags,
  controls: Object.fromEntries(Object.entries(s.controls).map(([k, c]) => [k, c])),
});

async function shelf() {
  const { files, open } = await import('../lib/shelf.js');
  return files().map((f) => ({ ...f, spice: open(f.file).spice })).filter((f) => f.spice);
}

async function list(rest, o) {
  const { KINDS } = await import('../engine/spec.js');
  if (o.kind && !Object.hasOwn(KINDS, o.kind)) throw new Error(`--kind is one of ${Object.keys(KINDS).join(', ')}`);
  const words = rest.join(' ').toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (await shelf()).filter((f) => !o.kind || f.kind === o.kind).filter((f) => {
    const text = [f.id, f.spice.name, f.spice.about, f.kind, ...f.spice.tags].join(' ').toLowerCase();
    return words.every((q) => text.includes(q));
  });
  if (o.json) return console.log(JSON.stringify(hits.map((f) => describe(f.id, f.spice)), null, 2));
  if (!hits.length) return console.log('Nothing on the shelf fits. Try fewer words, or make it: clipspice new title my-title');
  for (const [kind, { label }] of Object.entries(KINDS)) {
    const some = hits.filter((f) => f.kind === kind);
    if (!some.length) continue;
    console.log(`\n${label}`);
    for (const f of some) console.log(`  ${f.id.padEnd(18)} ${f.spice.about}`);
  }
  console.log(`\n${hits.length} spices. See one closer: clipspice show ${hits[0].id}`);
}

async function show(rest, o) {
  const { get } = await import('../lib/shelf.js');
  const id = one(rest, 'spice');
  const s = get(id);
  if (o.json) return console.log(JSON.stringify(describe(id, s), null, 2));
  console.log(`${s.name}, a ${s.kind} by @${s.by}\n${s.about}\nMade for ${s.seconds} seconds. Tags: ${s.tags.join(', ')}\n\nYou can change:`);
  const entries = Object.entries(s.controls);
  if (!entries.length) console.log('  nothing, it just works');
  for (const [name, c] of entries) console.log(`  ${name.padEnd(10)} ${(c.label || '').padEnd(24)} ${c.type}${c.type === 'number' ? ` ${c.min} to ${c.max}` : ''}, now ${JSON.stringify(c.default)}`);
}

function readWith(list = []) {
  return Object.fromEntries(list.map((q) => {
    const k = q.indexOf('=');
    if (k < 1) throw new Error(`--with needs name=value, like --with title="Hello", but got "${q}"`);
    return [q.slice(0, k), q.slice(k + 1)];
  }));
}

// Draws one spice at any moment, over a demo picture or over nothing.
async function stage(id, o) {
  const { get } = await import('../lib/shelf.js');
  const { readControls } = await import('../engine/compile.js');
  const { readSize } = await import('../lib/edit.js');
  const { createCanvas, painter } = await import('../lib/node-canvas.js');
  const { drawDemo, demoLength } = await import('../engine/demo.js');
  const spice = get(id);
  const { values: controls, problems } = readControls(spice, readWith(o.with));
  if (problems.length) throw new Error(problems.join('\n'));
  const [w, h] = readSize(o.size || spice.demo.shape || 'tall');
  const given = o.seconds === undefined ? null : number(o.seconds, 'seconds', 0.1, 600);
  const clear = ['title', 'overlay', 'caption'].includes(spice.kind) && !o.over;
  const timed = ['title', 'overlay'].includes(spice.kind);
  const staged = given && spice.kind !== 'caption' ? { ...spice, seconds: given } : spice;
  const seconds = clear && timed ? staged.seconds : given && spice.kind === 'caption' ? given : demoLength(staged);
  const layouts = new Map();
  const draw = (time) => {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (clear && timed) painter.draw(ctx, staged, { t: time, d: staged.seconds, controls, layouts });
    else drawDemo(painter, ctx, staged, time, { getBackdrop: (b) => get(b), controls, bare: clear });
    return canvas;
  };
  return { spice, w, h, seconds, clear, draw };
}

function save(file, data) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, data);
}
const progress = (k, all) => {
  if (process.stderr.isTTY && (k % 10 === 0 || k === all)) process.stderr.write(`\r${Math.round((k / all) * 100)}%${k === all ? '\n' : ''}`);
};

async function make(rest, o) {
  const id = one(rest, 'spice');
  const out = o.output || `${path.basename(id, '.json')}.mov`;
  const type = path.extname(out).slice(1).toLowerCase();
  const s = await stage(id, o);
  if (type === 'png') {
    const at = o.at === undefined ? s.seconds * 0.5 : number(o.at, 'at', 0, s.seconds);
    save(out, s.draw(at).toBuffer('image/png'));
    return console.log(`Wrote ${out}: ${s.spice.name} at ${at.toFixed(2)} seconds, ${s.w}x${s.h}`);
  }
  const { needFfmpeg, writeVideo, SEE_THROUGH } = await import('../lib/ffmpeg.js');
  const { createCanvas } = await import('../lib/node-canvas.js');
  needFfmpeg();
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const fps = o.fps === undefined ? (type === 'gif' ? 20 : 30) : number(o.fps, 'fps', 1, 60);
  const video = writeVideo(out, { w: s.w, h: s.h, fps });
  const count = Math.max(1, Math.round(s.seconds * fps));
  for (let k = 0; k < count; k++) {
    let canvas;
    try { canvas = s.draw(k / fps); } catch (error) { await video.abort(); throw error; }
    if (s.clear && !SEE_THROUGH.includes(type)) {
      const solid = createCanvas(s.w, s.h);
      const ctx = solid.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, s.w, s.h);
      ctx.drawImage(canvas, 0, 0);
      canvas = solid;
    }
    await video.push(canvas);
    progress(k + 1, count);
  }
  await video.finish();
  console.log(`Wrote ${out}: ${s.spice.name}, ${s.seconds.toFixed(1)} seconds, ${s.w}x${s.h}${s.clear && SEE_THROUGH.includes(type) ? ', see-through background' : ''}`);
}

async function edit(rest, o) {
  const file = one(rest, 'edit file');
  const out = o.output || file.replace(/\.json$/i, '') + '.mp4';
  if (!/\.(mp4|mov|webm|gif)$/i.test(out)) throw new Error('An edit is written as .mp4, .mov, .webm or .gif');
  const { needFfmpeg, writeVideo } = await import('../lib/ffmpeg.js');
  needFfmpeg();
  const { planEdit, player, mixSound } = await import('../lib/edit.js');
  const { createCanvas } = await import('../lib/node-canvas.js');
  const plan = planEdit(file);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const video = writeVideo(out, { ...plan, sound: /\.gif$/i.test(out) ? null : mixSound(plan) });
  const screen = createCanvas(plan.w, plan.h);
  const show = player(plan);
  const count = Math.max(1, Math.round(plan.seconds * plan.fps));
  try {
    for (let k = 0; k < count; k++) {
      await show.draw(screen.getContext('2d'), k / plan.fps);
      await video.push(screen);
      progress(k + 1, count);
    }
  } catch (error) {
    await video.abort();
    throw error;
  } finally {
    show.close();
  }
  await video.finish();
  console.log(`Wrote ${out}: ${plan.seconds.toFixed(1)} seconds, ${plan.w}x${plan.h}, ${plan.fps} pictures a second`);
}

async function look(rest, o) {
  const id = one(rest, 'spice');
  const out = o.output || 'look.png';
  const count = o.frames === undefined ? 12 : number(o.frames, 'frames', 1, 60);
  const { createCanvas } = await import('../lib/node-canvas.js');
  const { get } = await import('../lib/shelf.js');
  let whole = null;
  try { whole = /\.json$/i.test(id) ? JSON.parse(fs.readFileSync(id, 'utf8')) : null; } catch { /* the reader below explains it */ }
  let source;
  if (whole && 'clips' in whole) {
    const { needFfmpeg } = await import('../lib/ffmpeg.js');
    needFfmpeg();
    const { planEdit, player } = await import('../lib/edit.js');
    const plan = planEdit(id);
    const show = player(plan);
    const screen = createCanvas(plan.w, plan.h);
    source = { ...plan, close: show.close, draw: async (t) => { await show.draw(screen.getContext('2d'), t); return screen; } };
  } else {
    get(id);
    source = await stage(id, { ...o, over: true });
  }
  const { w, h, seconds } = source;
  const columns = Math.min(count, w > h ? 4 : 6);
  const [cw, ch] = w > h ? [400, Math.round((400 * h) / w)] : [260, Math.round((260 * h) / w)];
  const sheet = createCanvas(columns * (cw + 8) + 8, Math.ceil(count / columns) * (ch + 34) + 8);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#15161c';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  for (let k = 0; k < count; k++) {
    const t = ((k + 0.5) / count) * seconds;
    const [x, y] = [8 + (k % columns) * (cw + 8), 8 + Math.floor(k / columns) * (ch + 34)];
    ctx.drawImage(await source.draw(t), x, y, cw, ch);
    ctx.fillStyle = '#fff';
    ctx.font = '16px "cs Poppins"';
    ctx.fillText(`${t.toFixed(2)} s`, x + 2, y + ch + 20);
  }
  source.close?.();
  save(out, sheet.toBuffer('image/png'));
  console.log(`Wrote ${out}: ${count} moments from ${seconds.toFixed(1)} seconds. Open it to see how it looks.`);
}

async function create(rest) {
  const { KINDS } = await import('../engine/spec.js');
  const { SHELF, files } = await import('../lib/shelf.js');
  const { starter } = await import('../engine/starters.js');
  const { tidy } = await import('../engine/tidy.js');
  const [kind, name] = rest;
  if (!Object.hasOwn(KINDS, kind ?? '') || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) {
    throw new Error(`Like this: clipspice new title my-title\nKinds: ${Object.keys(KINDS).join(', ')}. The name takes small letters, numbers and dashes.`);
  }
  if (files().some((f) => f.id === name)) throw new Error(`"${name}" is taken. Pick another name.`);
  const file = path.join(SHELF, kind, `${name}.json`);
  save(file, `${tidy(starter(kind, name))}\n`);
  console.log(`Made ${path.relative(process.cwd(), file)}\nOpen it in your editor and run "npm start" to see it move while you change it.`);
}

async function check(rest, o) {
  const { files } = await import('../lib/shelf.js');
  const { inspect } = await import('../lib/inspect.js');
  const list = rest.length ? rest.map((f) => path.resolve(f)) : files().map((f) => f.file);
  let bad = 0;
  const report = [];
  for (const file of list) {
    if (!fs.existsSync(file)) throw new Error(`Can't find ${file}`);
    const r = inspect(file);
    report.push({ id: r.id, problems: r.problems, tips: r.tips });
    if (r.problems.length) bad++;
    if (o.json) continue;
    console.log(`${r.problems.length ? '✗' : '✓'} ${r.id}`);
    for (const q of r.problems) console.log(`    ${q.at} ${q.says}`);
    for (const q of r.tips) console.log(`    Tip: ${q}`);
  }
  if (o.json) console.log(JSON.stringify(report, null, 2));
  else console.log(bad ? `\n${bad} of ${list.length} need another look.` : `\nAll ${list.length} good.`);
  if (bad) process.exitCode = 1;
}

async function studio(rest, o) {
  const { serve } = await import('../scripts/serve.js');
  await serve(o.port ? number(o.port, 'port', 1, 65535) : 4321);
}

main().catch((error) => {
  console.error(error.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ? `${error.message.split('. ')[0]}. Run clipspice help to see the options.` : error.message);
  if (process.env.DEBUG) console.error(error.stack);
  process.exitCode = 1;
});
