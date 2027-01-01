import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileSpice, readControls } from '../engine/compile.js';
import { compile, compileText } from '../engine/expr.js';
import { functions, rand, timed } from '../engine/math.js';
import { flatten, parsePath, trim } from '../engine/path.js';
import { pages } from '../engine/text.js';
import { likeness } from '../engine/likeness.js';
import { starter } from '../engine/starters.js';
import { tidy } from '../engine/tidy.js';
import { createPainter } from '../engine/draw.js';
import { KINDS } from '../engine/spec.js';
import { createCanvas, painter } from '../lib/node-canvas.js';

const types = new Map([['t', 'number'], ['d', 'number'], ['tint', 'color'], ['title', 'text']]);
const scope = { t: 1.5, d: 3, tint: [255, 0, 0, 1], title: 'Hi' };
const run = (src) => compile(src, types).run(scope);
const fails = (src, reason) => assert.throws(() => compile(src, types), reason, src);

test('formulas follow the usual order', () => {
  for (const [src, want] of [['1+2*3', 7], ['(1+2)*3', 9], ['2^3^2', 512], ['-2^2', -4], ['7%4', 3], ['1-2-3', -4], ['8/2/2', 2], ['.5+1.', 1.5],
    ['1<2 && 2<1', 0], ['1<2 || 2<1', 1], ['!0', 1], ['t > 1 ? 5 : 6', 5], ['1 ? 0 ? 1 : 2 : 3', 2], ['2--1', 3], ['1/0', 0], ['mod(-1,3)', 2]]) assert.equal(run(src), want, src);
});

test('colours and numbers don\'t mix by accident', () => {
  assert.deepEqual(run('mix(tint, #00f, 0.5)'), [127.5, 0, 127.5, 1]);
  assert.deepEqual(run('#fff'), [255, 255, 255, 1]);
  assert.equal(run('fade(tint, 0.5)')[3], 0.5);
  fails('tint + 1', /needs a number/);
  fails('mix(1, tint, 1)', /two numbers or two colours/);
  fails('t > 1 ? tint : 1', /colour on one side/);
  fails('sin(tint)', /where it needs a number/);
});

test('mistakes are explained, with a guess', () => {
  fails('outBak(1)', /Did you mean "outBack"/);
  fails('foo', /doesn't exist here/);
  fails('sin(', /stops too early/);
  fails('sin 1', /needs brackets/);
  fails('(1', /missing a "\)"/);
  fails('1 2', /something extra/);
  fails('#ff', /isn't #rgb/);
  fails('', /empty/);
  fails('sin(1,2)', /it takes 1/);
  fails(`${'('.repeat(60)}1${')'.repeat(60)}`, /too many/);
  fails('1+'.repeat(400), /longer than/);
});

test('formulas can\'t reach anything but numbers', () => {
  for (const src of ['constructor', '__proto__', 'toString()', 'constructor("x")', 't.constructor', 't["x"]', 'globalThis', 'process', 'this', 'window', '`x`', '"x"', 'a=1', 't;t', 'hasOwnProperty(1)', 'valueOf()', '() => 1', 'new Date()', '\\u0061']) {
    assert.throws(() => compile(src, types), undefined, src);
  }
});

test('every function gives normal numbers, also for odd input', () => {
  for (const [name, f] of Object.entries(functions)) {
    if (f.gives !== 'number' || f.args.some((a) => a !== 'number')) continue;
    for (const v of [-3, -0.5, 0, 0.25, 1, 7]) {
      const got = f.run(...f.args.slice(0, f.min).map(() => v));
      assert.ok(typeof got === 'number' && !Number.isNaN(got), `${name}(${v}) gave ${got}`);
    }
  }
  for (const name of Object.keys(functions).filter((n) => /^(in|out|inOut)[A-Z]/.test(n))) {
    assert.ok(Math.abs(functions[name].run(0)) < 1e-3 && Math.abs(functions[name].run(1) - 1) < 1e-3, `${name} should go from 0 to 1`);
  }
  assert.equal(timed.enter.run(0.25, 3, 0.5), 0.5);
  assert.equal(timed.leave.run(3, 3, 0.5), 1);
  assert.equal(rand(5, 1), rand(5, 1));
  assert.notEqual(rand(5, 1), rand(5, 2));
});

test('text can hold formulas', () => {
  const text = (src) => compileText(src, types).run(scope);
  assert.equal(text('{title}, {comma(12500.4)} {t}'), 'Hi, 12,500 1.5');
  assert.equal(text('{clock(90)} {fixed(1.239, 2)}'), '01:30 1.24');
  assert.throws(() => text('{title'), /no "}"/);
  assert.throws(() => text('{tint}'), /colour inside text/);
});

test('SVG paths are read and cut', () => {
  assert.deepEqual(parsePath('m10 10 h20 v10 z'), [['M', 10, 10], ['L', 30, 10], ['L', 30, 20], ['Z']]);
  assert.deepEqual(parsePath('M0 0 10 10'), [['M', 0, 0], ['L', 10, 10]]);
  assert.throws(() => parsePath('L1 1'), /start with M/);
  assert.throws(() => parsePath('M0 0 A1 1 0 0 0 2 2'), /only M L H V C Q Z/);
  assert.throws(() => parsePath('M0 0 L1'), /too few/);
  assert.throws(() => parsePath('M0 0 <script>'), /don't belong|only M L/);
  const half = trim(flatten(parsePath('M0 0 L10 0 L10 10')), 0.25, 0.75);
  assert.deepEqual(half, [[[5, 0], [10, 0], [10, 5]]]);
  assert.deepEqual(trim([[[0, 0], [1, 0]]], 0.5, 0.5), []);
});

test('captions are cut into pages', () => {
  const words = 'one two three. four five'.split(' ').map((text, k) => ({ text, start: k, end: k + 0.9 }));
  const got = pages(words, { words: 4, letters: 30 });
  assert.deepEqual(got.map((p) => p.words.map((w) => w.text).join(' ')), ['one two three.', 'four five']);
  assert.equal(got[0].end, got[1].start);
  assert.deepEqual(pages([], {}), []);
  assert.equal(pages([{ text: ' ', start: 0, end: 1 }]).length, 0);
});

test('every kind has a starter that works', () => {
  for (const kind of Object.keys(KINDS)) {
    const json = starter(kind, `my-${kind}`);
    const { problems, spice } = compileSpice(json);
    assert.deepEqual(problems, [], kind);
    assert.ok(painter.draw(createCanvas(90, 160).getContext('2d'), spice, {
      t: 1, d: 3, words: [{ text: 'hi', start: 0, end: 2 }], frames: { clip: createCanvas(90, 160), from: createCanvas(90, 160), to: createCanvas(90, 160) },
    }) > 0, kind);
    assert.deepEqual(JSON.parse(tidy(json)), json);
  }
});

const title = (changes = {}, layer = {}) => {
  const json = starter('title', 'my-title');
  Object.assign(json.layers[0], layer);
  Object.assign(json, changes);
  return compileSpice(json).problems.map((p) => `${p.at} ${p.says}`).join('\n');
};

test('problems name the place and the way out', () => {
  assert.match(title({ kind: 'titel' }), /kind needs to be one of/);
  assert.match(title({ layerz: [] }), /Did you mean "layers"/);
  assert.match(title({}, { filll: '#fff' }), /layers\[0\]\.filll .*Did you mean "fill"/);
  assert.match(title({}, { fill: '3' }), /needs a colour, but gets a number/);
  assert.match(title({}, { font: 'Comic Sans' }), /needs one of the fonts/);
  assert.match(title({}, { draw: 'frame', of: 'clip' }), /only effects and transitions/);
  assert.match(title({}, { blend: 'erase' }), /inside a group/);
  assert.match(title({ controls: { t: { type: 'number', default: 1, min: 0, max: 2 } } }), /can't be called "t"/);
  assert.match(title({ about: '<img src=x onerror=alert(1)> and some more text' }), /can't contain </);
  assert.match(title({ by: '../../evil' }), /GitHub name/);
  assert.match(title({ layers: [] }), /at least one layer/);
  assert.match(title({ layers: Array(50).fill({ draw: 'box', fill: '#fff', x: 't' }) }), /40 at most/);
});

test('a broken file never crashes the reader', () => {
  const junk = [null, undefined, 0, -1, 1e999, NaN, '', 'x', '{', [], {}, [[]], true, '__proto__', { draw: 'group', layers: [] }, 'M0 0', '#fff'];
  const good = starter('caption', 'a-caption');
  good.layers.push({ draw: 'group', layers: [{ draw: 'path', path: 'M0 0 L9 9', stroke: { gradient: 'linear', stops: [['#fff', 0], ['#000', 1]] }, clip: { draw: 'circle' } }] });
  const spots = [];
  const walk = (value, spot) => { if (value && typeof value === 'object') for (const key of Object.keys(value)) { spots.push([...spot, key]); walk(value[key], [...spot, key]); } };
  walk(good, []);
  for (const spot of spots) for (const bad of junk) {
    const copy = structuredClone(good);
    let at = copy;
    for (const key of spot.slice(0, -1)) at = at[key];
    at[spot.at(-1)] = bad;
    const { spice } = compileSpice(copy);
    if (spice) painter.draw(createCanvas(30, 30).getContext('2d'), spice, { t: 0.5, d: 1, words: [{ text: 'a', start: 0, end: 1 }] });
  }
  for (const bad of junk) assert.equal(compileSpice(bad).spice, null);
  assert.equal(compileSpice(JSON.parse('{"__proto__": {"kind": "title"}, "layers": 1}')).spice, null);
});

test('a greedy file is stopped, drawn or not', () => {
  const nest = (inner, depth) => (depth ? { draw: 'group', repeat: 300, layers: [nest(inner, depth - 1)] } : inner);
  for (const extra of [{}, { when: '0' }, { opacity: 0 }]) {
    const json = starter('overlay', 'greedy');
    json.layers = [nest({ draw: 'box', fill: 'color', x: 't', repeat: 300, ...extra }, 3)];
    const { spice, problems } = compileSpice(json);
    assert.deepEqual(problems, []);
    const began = performance.now();
    assert.throws(() => painter.draw(createCanvas(50, 50).getContext('2d'), spice, { t: 0, d: 1 }), /more than/);
    assert.ok(performance.now() - began < 3000);
  }
});

test('control values are checked', () => {
  const { spice } = compileSpice({ ...starter('title', 'x-y'), controls: { title: { type: 'text', default: 'a' }, color: { type: 'color', default: '#fff' } } });
  assert.deepEqual(readControls(spice, { title: 'Hello', color: '#123456' }), { values: { title: 'Hello', color: '#123456' }, problems: [] });
  const bad = readControls(spice, { titel: 'x', color: 'red' });
  assert.match(bad.problems.join('\n'), /Did you mean "title"/);
  assert.match(bad.problems.join('\n'), /colour like/);
  assert.equal(bad.values.color, '#fff');
});

test('a recoloured copy still counts as a copy', () => {
  const one = starter('title', 'one');
  const two = JSON.parse(JSON.stringify(one).replace('#ffd23f', '#00ff00'));
  assert.equal(likeness(one, two), 1);
  assert.ok(likeness(one, starter('overlay', 'other')) < 0.5);
});

test('letters stay whole in other scripts', () => {
  const json = starter('title', 'my-title');
  json.layers[0].split = 'letter';
  const { spice } = compileSpice(json);
  const count = (text) => painter.draw(createCanvas(300, 300).getContext('2d'), spice, { t: 1.5, d: 3, controls: { title: text } });
  assert.equal(count('abc'), 3);
  assert.equal(count('e\u0301a'), 2); // é as two characters
  assert.equal(count('\u0633\u0644\u0627\u0645'), 1); // Arabic joins its letters, so the word moves as one
});

test('blur and colours look the same without the canvas\'s own filter', () => {
  const own = createPainter(createCanvas, { ownFilter: true });
  const { spice } = compileSpice({
    name: 'Soft', kind: 'title', by: 'x', about: 'A soft box for this test.', seconds: 2, tags: ['soft', 'box'],
    controls: { title: { type: 'text', default: 'Soft', label: 'Words' } },
    layers: [
      { draw: 'box', x: 'w/2', y: 'h/2', width: '60*u', height: '40*u', fill: '#e63322', blur: '4*u', bright: 1.2, contrast: 0.8, saturate: 0.5, hue: 60 },
      { draw: 'text', text: '{title}', font: 'Poppins Black', size: '20*u', fill: '#ffffff', blur: '0.5*u', opacity: 'enter(0.2)' },
    ],
  });
  const pictures = [painter, own].map((p) => {
    const ctx = createCanvas(200, 200).getContext('2d');
    ctx.fillStyle = '#123456';
    ctx.fillRect(0, 0, 200, 200);
    p.draw(ctx, spice, { t: 1, d: 2 });
    return ctx.getImageData(0, 0, 200, 200).data;
  });
  let off = 0;
  pictures[0].forEach((v, k) => { off += Math.abs(v - pictures[1][k]); });
  assert.ok(off / pictures[0].length < 2, `${off / pictures[0].length} away on average`);
});
