// Measures words, breaks them into lines and cuts them into pieces.

import { FONTS } from './spec.js';

export const family = (font) => `"cs ${font}", "cs Poppins Bold", sans-serif`;

// Languages that join their letters fall apart when each letter moves alone,
// so there "letter" works like "word".
const JOINED = /[\u0600-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u1800-\u18AF]/;
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const letters = (text) => (segmenter ? [...segmenter.segment(text)].map((s) => s.segment) : [...text]);

function setFont(ctx, font, size, spacing) {
  ctx.font = `${size}px ${family(font)}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function wrap(words, widths, space, limit) {
  const lines = [];
  let line = [];
  let width = 0;
  words.forEach((word, k) => {
    if (word === '\n') { lines.push(line); line = []; width = 0; return; }
    const next = line.length ? width + space + widths[k] : widths[k];
    if (line.length && next > limit) { lines.push(line); line = [k]; width = widths[k]; }
    else { line.push(k); width = next; }
  });
  lines.push(line);
  return lines.filter((l) => l.length);
}

/**
 * Lays text out around (0, 0).
 * @returns {{size, width, height, pieces: {text, x, y, w, h, line, word, rows?}[], drop}}
 */
export function layout(ctx, o) {
  let text = o.text.replace(/[^\S\n]+/g, ' ').trim();
  if (o.case === 'upper') text = text.toLocaleUpperCase();
  if (o.case === 'lower') text = text.toLocaleLowerCase();
  const words = text.split(/( |\n)/).filter((q) => q !== ' ' && q !== '');
  const maxLines = Math.max(1, Math.round(o.lines));
  const limit = Math.max(1, o.width);
  let size = Math.min(2000, Math.max(1, o.size));
  let lines;
  let widths;
  let space;
  let cap;
  let step;
  const gap = (now) => (o.split === 'word' || o.split === 'letter' ? o.gap * (now / o.size) : 0);
  for (let attempt = 0; attempt < 60; attempt++) {
    setFont(ctx, o.font, size, o.spacing * (size / o.size));
    widths = words.map((q) => (q === '\n' ? 0 : ctx.measureText(q).width));
    space = ctx.measureText(' ').width + gap(size);
    cap = ctx.measureText('H').actualBoundingBoxAscent || size * 0.7;
    step = size * o.lineHeight;
    lines = wrap(words, widths, space, limit);
    const tall = (lines.length - 1) * step + cap;
    if (size <= 4 || (lines.length <= maxLines && Math.max(0, ...widths) <= limit && tall <= o.height)) break;
    size *= 0.94;
  }
  // Even out the lines, so that no word is left alone on the last one.
  if (lines.length > 1 && !words.includes('\n')) {
    let [low, high] = [Math.max(...widths), limit];
    for (let k = 0; k < 14; k++) {
      const middle = (low + high) / 2;
      if (wrap(words, widths, space, middle).length > lines.length) low = middle;
      else high = middle;
    }
    lines = wrap(words, widths, space, high);
  }

  const spacing = o.spacing * (size / o.size);
  const rows = lines.map((line) => {
    const rtl = RTL.test(words[line[0]]);
    const full = line.map((k) => words[k]).join(' ');
    const width = Math.max(0, ctx.measureText(full).width - spacing + gap(size) * (line.length - 1));
    const spots = line.map((k, q) => {
      const before = line.slice(0, q).map((z) => words[z]).join(' ');
      const x = q ? ctx.measureText(`${before} `).width + gap(size) * q : 0;
      const w = Math.max(0, widths[k] - spacing);
      return { text: words[k], x: rtl ? width - x - w : x, w };
    });
    return { text: full, width, spots };
  });
  const width = Math.max(0, ...rows.map((r) => r.width));
  const height = Math.max(0, (rows.length - 1) * step + cap);
  const left = o.align === 'left' ? 0 : o.align === 'right' ? -width : -width / 2;
  const top = o.valign === 'top' ? 0 : o.valign === 'bottom' ? -height : -height / 2;
  const startOf = (row) => (o.align === 'left' ? left : o.align === 'right' ? left + width - row.width : left + (width - row.width) / 2);

  const pieces = [];
  const spoken = []; // where each word sits, for captions
  let word = 0;
  rows.forEach((row, line) => {
    const y = top + line * step + cap / 2;
    const start = startOf(row);
    if (o.split === 'line') pieces.push({ text: row.text, x: start + row.width / 2, y, w: row.width, h: cap, line, word });
    for (const spot of row.spots) {
      const x = start + spot.x;
      spoken.push({ x: x + spot.w / 2, y, w: spot.w });
      if (o.split === 'word' || (o.split === 'letter' && JOINED.test(spot.text))) {
        pieces.push({ text: spot.text, x: x + spot.w / 2, y, w: spot.w, h: cap, line, word });
      } else if (o.split === 'letter') {
        let sofar = '';
        for (const letter of letters(spot.text)) {
          const from = sofar ? ctx.measureText(sofar).width : 0;
          sofar += letter;
          const to = ctx.measureText(sofar).width - spacing;
          pieces.push({ text: letter, x: x + (from + to) / 2, y, w: to - from, h: cap, line, word });
        }
      }
      word++;
    }
  });
  if (o.split === 'none' && rows.length) {
    pieces.push({
      x: left + width / 2, y: top + height / 2, w: width, h: height, line: 0, word: 0,
      rows: rows.map((row, line) => ({ text: row.text, x: startOf(row) - (left + width / 2), y: top + line * step + cap - (top + height / 2) })),
    });
  }
  return { size, spacing, width, height, x: left + width / 2, y: top + height / 2, pieces, spoken, drop: cap / 2 };
}

export function prepare(ctx, font, plan) {
  setFont(ctx, font, plan.size, plan.spacing);
}

/** Groups timed words into the pages that a caption shows one after another. */
export function pages(words, { words: most = 4, letters: longest = 30 } = {}) {
  const out = [];
  let page = null;
  for (const word of words) {
    const text = String(word.text).replace(/[\s]+/g, ' ').trim();
    if (!text) continue;
    const last = page?.words[page.words.length - 1];
    const full = page && (page.words.length >= most
      || page.words.reduce((sum, q) => sum + q.text.length + 1, 0) + text.length > longest
      || word.start - last.end > 0.7
      || (/[.!?।]$/.test(last.text) && page.words.length > 1));
    if (!page || full) out.push((page = { words: [] }));
    page.words.push({ text: text.replace(/ /g, '\u00a0'), start: word.start, end: Math.max(word.end, word.start + 0.05) });
  }
  out.forEach((q, k) => {
    q.start = q.words[0].start;
    const end = q.words[q.words.length - 1].end;
    const next = out[k + 1]?.words[0].start ?? Infinity;
    // Stay on screen until the next page if it comes soon, else a moment longer.
    q.end = next - end < 0.7 ? next : end + 0.35;
  });
  return out;
}

export { FONTS };
