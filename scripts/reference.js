// Writes docs/REFERENCE.md from the tables that the engine reads: npm run reference
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { functions, timed } from '../engine/math.js';
import { BLENDS, CAPTION_NAMES, COMMON, DRAWS, FONTS, LIMITS, MEASURED, MEASURED_CAPTION, NAMES, PIECE_NAMES } from '../engine/spec.js';

export const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'REFERENCE.md');
const cell = (text) => String(text).replace(/\|/g, '\\|');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const usual = (s) => (s.type === 'parts' ? `object: ${Object.entries(s.parts).map(([k, v]) => `\`${k}\``).join(', ')}` : s.required ? 'needed' : s.fallback === undefined || s.fallback === null ? '' : `\`${s.fallback}\``);
const props = (list) => table(['Name', 'What it does', 'If you leave it out'], Object.entries(list).map(([k, s]) => [`\`${k}\``, s.type === 'one' && s.options.length < 7 ? `${s.help}: ${s.options.map((o) => `\`${o}\``).join(', ')}` : s.help, usual(s)]));
const names = (list) => table(['Name', 'What it is'], Object.entries(list).map(([k, v]) => [`\`${k}\``, v]));

export function reference() {
  return `# Everything you can write in a spice

This page is made from the engine by \`npm run reference\`, so it is always complete. If you are new, read [FORMAT.md](FORMAT.md) first.

## Names in formulas

${names(NAMES)}

In a text that is split into pieces:

${names(PIECE_NAMES)}

In a caption, for each piece:

${names({ ...CAPTION_NAMES })}

After a text layer with \`"as": "title"\`, every layer can use:

${names(Object.fromEntries([...Object.entries(MEASURED), ...Object.entries(MEASURED_CAPTION).map(([k, v]) => [k, `${v} (captions only)`])].map(([k, v]) => [`title${k}`, v])))}

## Things to draw

${Object.entries(DRAWS).map(([name, d]) => `### ${name}\n\n${d.help}\n${d.block ? `\nFor the whole text:\n\n${props(d.block)}\n\nFor each piece:\n` : ''}${Object.keys(d.props).length ? `\n${props(d.props)}\n` : ''}`).join('\n')}
## What every layer understands

\`draw\` says what it is. \`note\` is for people and does nothing. \`when\` draws the layer only while its formula is more than 0. \`repeat\` draws it many times, and \`i\` counts from 0. \`let\` gives names to formulas. \`clip\` is a shape (box, circle, star or path) to look through.

${props(COMMON)}

Ways to \`blend\`: ${Object.keys(BLENDS).map((b) => `\`${b}\``).join(', ')}. \`erase\` cuts a hole and only works inside a group.

## Functions

${table(['Function', 'What it gives'], Object.entries({ ...timed, ...functions }).filter(([k]) => !/^(in|out|inOut)[A-Z]/.test(k)).map(([k, f]) => [`\`${k}(${f.args.map((_, i) => (i < f.min ? 'abc'[i] ?? 'd' : `${'abcd'[i]}?`)).join(', ')})\``, f.help]))}

Easing curves turn a steady 0 to 1 into something livelier. Put \`in\` (slow start), \`out\` (slow end) or \`inOut\` in front of Sine, Quad, Cubic, Quart, Expo, Circ, Back, Elastic or Bounce: \`outBack(enter(0.4))\`.

## Fonts

${table(['Font', 'Feel'], Object.entries(FONTS).map(([k, f]) => [k, f.feel]))}

## Limits

${table(['What', 'At most'], Object.entries({ 'Layers in a file': LIMITS.layers, 'Groups inside groups': LIMITS.depth, 'Copies of one layer': LIMITS.repeat, 'Things drawn in one picture': LIMITS.drawn, 'Names in one "let"': LIMITS.lets, Controls: LIMITS.controls, 'Letters in one text': LIMITS.text, 'Size of the file': `${LIMITS.bytes / 1000} KB`, 'Length of the demo': `${LIMITS.seconds} seconds` }))}
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  fs.writeFileSync(FILE, reference());
  console.log('Wrote docs/REFERENCE.md');
}
