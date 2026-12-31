// Runs on GitHub for each pull request. Tests the spices and writes a summary
// that a newcomer can follow, with a link that shows the new spice in motion.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { drawDemo, demoLength } from '../engine/demo.js';
import { inspect } from '../lib/inspect.js';
import { createCanvas, painter, ROOT } from '../lib/node-canvas.js';
import { files, get, open } from '../lib/shelf.js';

const { BASE, HEAD_REPO, HEAD_SHA, GITHUB_STEP_SUMMARY } = process.env;
let changed = [];
if (BASE) {
  const list = execFileSync('git', ['diff', '--name-only', '--diff-filter=d', '-z', `${BASE}...HEAD`], { cwd: ROOT, encoding: 'utf8' });
  changed = list.split('\0').filter((f) => /^spices\/[a-z]+\/[^/]+\.json$/.test(f));
}
// An engine change can break any spice, and so can a new name. Look at all of them.
const all = files().map((f) => f.file);
const results = all.map((file) => inspect(file));
// Text from a pull request goes into a report, so it may not bring its own formatting.
const plain = (text) => String(text).replace(/[\\`*_{}[\]()#+!|<>~@]/g, (c) => `\\${c}`).replace(/\n/g, ' ');

const lines = [];
const isNew = (r) => changed.includes(path.relative(ROOT, r.file).split(path.sep).join('/'));
for (const r of results.filter(isNew)) {
  lines.push(`### ${r.problems.length ? '🔧' : '✅'} ${plain(r.id)}`, '');
  if (r.problems.length) lines.push('A few things need another look:', '', ...r.problems.map((q) => `- **${plain(q.at)}** ${plain(q.says)}`), '', 'Change the file on your branch and this runs again by itself.');
  else lines.push('Everything works in tall, wide and square pictures.');
  for (const tip of r.tips) lines.push('', `Tip: ${plain(tip)}`);
  if (HEAD_REPO && HEAD_SHA) {
    const file = path.relative(ROOT, r.file).split(path.sep).map(encodeURIComponent).join('/');
    const raw = `https://raw.githubusercontent.com/${HEAD_REPO}/${HEAD_SHA}/${file}`;
    lines.push('', `[**See it move in the studio**](https://matrixlolz.github.io/clipspice/studio.html?try=${encodeURIComponent(raw)})`);
  }
  lines.push('');
  const { spice } = open(r.file);
  if (spice && !r.problems.length) {
    const sheet = createCanvas(6 * 300, 300);
    for (let k = 0; k < 6; k++) {
      const canvas = createCanvas(296, 300);
      drawDemo(painter, canvas.getContext('2d'), spice, ((k + 0.5) / 6) * demoLength(spice), { getBackdrop: (id) => get(id) });
      sheet.getContext('2d').drawImage(canvas, k * 300, 0);
    }
    fs.mkdirSync(path.join(ROOT, 'pictures'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'pictures', `${r.id}.png`), sheet.toBuffer('image/png'));
  }
}
const others = results.filter((r) => r.problems.length && !isNew(r));
if (others.length) lines.push('### Spices that were already here and now have problems', '', ...others.flatMap((r) => r.problems.map((q) => `- **${plain(r.id)}** ${plain(q.at)} ${plain(q.says)}`)), '');
if (!lines.length) lines.push(`All ${results.length} spices work.`);

const strays = fs.readdirSync(path.join(ROOT, 'spices'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.endsWith('.json'));
for (const f of strays) lines.push(`- **${plain(f.name)}** isn't a .json file, so it can't be in "spices"`);

const text = `${lines.join('\n')}\n`;
if (GITHUB_STEP_SUMMARY) fs.appendFileSync(GITHUB_STEP_SUMMARY, text);
console.log(text);
if (strays.length || results.some((r) => r.problems.length)) process.exitCode = 1;
