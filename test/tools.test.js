import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { planEdit } from '../lib/edit.js';
import { flashes, inspect } from '../lib/inspect.js';
import { files } from '../lib/shelf.js';
import { readWords } from '../lib/words.js';
import { starter } from '../engine/starters.js';
import { FILE, reference } from '../scripts/reference.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'clipspice-'));
process.on('exit', () => fs.rmSync(box, { recursive: true, force: true }));
const put = (name, data) => { const file = path.join(box, name); fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data)); return file; };
const cli = (...args) => spawnSync(process.execPath, [path.join(root, 'bin', 'clipspice.js'), ...args], { cwd: box, encoding: 'utf8' });
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

test('subtitles and speech files become words', () => {
  const srt = readWords(put('a.srt', '1\r\n00:00:01,000 --> 00:00:03,000\r\nHello <i>big</i>\r\nworld\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nBye\r\n'));
  assert.deepEqual(srt.map((w) => w.text), ['Hello', 'big', 'world', 'Bye']);
  assert.equal(srt[0].start, 1);
  assert.ok(Math.abs(srt[2].end - 3) < 1e-9);
  assert.equal(readWords(put('a.vtt', 'WEBVTT\n\n00:01.500 --> 00:02.000\nHi there\n'))[0].start, 1.5);
  assert.equal(readWords(put('w.json', { segments: [{ words: [{ word: ' Hi', start: 0, end: 0.4 }, { word: ' you', start: 0.5, end: 1 }] }] }))[1].text, 'you');
  assert.equal(readWords(put('x.json', [{ text: 'two words', start: 0, end: 1 }])).length, 2);
  assert.throws(() => readWords(put('no.srt', 'nothing')), /no timed words/);
});

test('dangerous flicker is counted, calm pictures are not', () => {
  const grid = (v) => new Float64Array(144).fill(v);
  const strobe = Array.from({ length: 48 }, (_, k) => grid(Math.floor(k / 2) % 2 ? 0.9 : 0.05));
  assert.ok(flashes(strobe, 24) > 3);
  assert.ok(flashes(Array.from({ length: 48 }, (_, k) => grid(k / 48)), 24) < 1);
  const corner = strobe.map((g) => g.map((v, k) => (k < 20 ? v : 0.3)));
  assert.equal(flashes(corner, 24), 0); // too small to matter
});

test('the check finds what a person would see', () => {
  const check = (kind, change) => {
    const json = starter(kind, 'zz-test');
    Object.assign(json, { by: 'octocat', name: 'Zz Test' });
    change(json);
    // Only the backdrops, so that a new spice on the shelf can't break this test.
    return inspect(put('zz-test.json', json), files().filter((f) => f.id === 'golden-hills')).problems.map((p) => p.says).join('\n');
  };
  assert.match(check('title', () => {}), /^still move like the ones from the start/);
  assert.match(check('title', (j) => { j.controls.color.default = '#ffffff'; j.controls.title.default = 'Hello'; }), /^still move like/);
  assert.equal(check('title', (j) => { j.layers[0].rotate = '(1-k)*40'; j.layers[0].dy = '0'; j.layers[0].split = 'letter'; }), '');
  assert.equal(check('title', (j) => { j.layers.unshift({ draw: 'circle', radius: '30*u*enter(0.4)', fill: '#ffffff', y: 'h*0.4', opacity: '1-leave(0.3)' }); }), '');
  assert.match(check('title', (j) => { j.layers[0].dx = '9*w'; }), /show almost nothing/);
  assert.match(check('transition', (j) => { j.layers[1].dx = '(1-p*0.8)*w'; }), /end with the plain second clip|leave .* empty/);
  assert.match(check('backdrop', (j) => { j.layers[1].y = 'rand(i, 2)*h + t*9*u'; }), /don't loop/);
  assert.match(check('backdrop', (j) => { j.layers[0].fill = 'fract(t*6) > 0.5 ? color : #000000'; j.controls.color.default = '#ffffff'; }), /flash about/);
  assert.match(check('effect', (j) => { j.layers[0].scale = '0.8+0.01*wave(t)'; j.layers[0].edges = 'none'; }), /empty/);
  const twin = JSON.parse(fs.readFileSync(files().find((f) => f.id === 'slam').file, 'utf8'));
  assert.match(inspect(put('slam-two.json', { ...twin, name: 'Slam Two' })).problems.map((p) => p.says).join(), /% the same as title\/slam/);
});

test('an edit file is planned, and its mistakes are listed together', () => {
  const good = planEdit(put('good.json', { size: '320x180', clips: [{ use: 'night-drive', seconds: 2 }, { use: 'sea-breeze', seconds: 2, join: { use: 'whip-pan', seconds: 0.5 } }], layers: [{ use: 'slam', at: 3, seconds: 'end' }] }));
  assert.equal(good.seconds, 3.5);
  assert.equal(good.clips[1].start, 1.5);
  assert.equal(good.layers[0].seconds, 0.5);
  assert.throws(() => planEdit(put('bad.json', { clips: [{ use: 'night-drve' }, { src: 'nope.mp4' }], layers: [{ use: 'slam', with: { titel: 'x' } }, { use: 'whip-pan' }] })), (error) => {
    for (const part of [/4 problems/, /Did you mean "night-drive"/, /can't find "nope.mp4"/, /Did you mean "title"/, /is a transition/]) assert.match(error.message, part);
    return true;
  });
});

test('the command line answers', () => {
  assert.match(cli('help').stdout, /clipspice make/);
  assert.match(cli('list', 'neon').stdout, /neon-sign/);
  assert.equal(JSON.parse(cli('list', '--kind', 'caption', '--json').stdout)[0].kind, 'caption');
  assert.match(cli('show', 'slam').stdout, /title/);
  const wrong = cli('make', 'slm');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /Did you mean "slam"/);
  assert.equal(cli('make', 'slam', '-o', 'one.png', '--size', 'square', '--with', 'title=Hi there').status, 0);
  assert.ok(fs.statSync(path.join(box, 'one.png')).size > 5000);
  assert.equal(cli('look', 'crumble', '-o', 'sheet.png', '--frames', '4').status, 0);
});

test('videos come out with the right size, length and sound', { skip: !hasFfmpeg && 'ffmpeg is not here' }, () => {
  spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=25:d=2', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', path.join(box, 'talk.mp4')]);
  put('talk.srt', '1\n00:00:00,500 --> 00:00:01,500\nhello from here\n');
  put('cut.json', { size: '180x320', fps: 12, clips: [{ src: 'talk.mp4', from: 0.5, fit: 'blur', words: 'talk.srt', effects: ['handheld', 'movie-bars'] }, { src: 'one.png', seconds: 1, join: 'iris-pop' }], layers: [{ use: 'loud-and-clear' }], music: 'talk.mp4' });
  fs.copyFileSync(path.join(box, 'one.png'), path.join(box, 'keep.png'));
  const done = cli('edit', 'cut.json', '-o', 'cut.mp4');
  assert.equal(done.status, 0, done.stderr);
  const facts = spawnSync('ffmpeg', ['-i', path.join(box, 'cut.mp4')], { encoding: 'utf8' }).stderr;
  assert.match(facts, /180x320/);
  assert.match(facts, /Audio: aac/);
  assert.match(facts, /Duration: 00:00:01\.[67]/);
  assert.equal(cli('make', 'follow-tap', '-o', 'clear.mov', '--size', '180x320', '--seconds', '0.5', '--fps', '10').status, 0);
  assert.match(spawnSync('ffmpeg', ['-i', path.join(box, 'clear.mov')], { encoding: 'utf8' }).stderr, /yuva444p/);
});

test('the reference is up to date', () => {
  assert.equal(fs.readFileSync(FILE, 'utf8').replace(/\r/g, ''), reference(), 'Run "npm run reference" and commit docs/REFERENCE.md');
});
