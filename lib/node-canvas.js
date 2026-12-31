// The command line's canvas: the engine draws here exactly as in the browser.

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { FONTS } from '../engine/spec.js';
import { createPainter } from '../engine/draw.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let canvas;
try {
  canvas = await import('@napi-rs/canvas');
} catch {
  console.error('ClipSpice needs its drawing library. Run "npm install" in this folder first.');
  process.exit(1);
}

export const { createCanvas, loadImage } = canvas;
for (const [name, { file }] of Object.entries(FONTS)) {
  canvas.GlobalFonts.registerFromPath(path.join(ROOT, 'fonts', `${file}.ttf`), `cs ${name}`);
}
export const painter = createPainter(createCanvas);
