// The pictures and words that show a spice off, in the gallery and in checks.
// Nothing here is filmed: the "clips" are backdrops from the shelf.

import { pages } from './text.js';

export const SENTENCE = 'This is how your words look when every single beat lands right on time';
export const SHAPES = { tall: [9, 16], wide: [16, 9], square: [1, 1] };

export const speak = (sentence, pace = 0.32) => sentence.split(' ').map((text, k) => ({ text, start: 0.1 + k * pace, end: 0.1 + (k + 0.94) * pace }));

export const demoBackdrops = (spice) => {
  const one = spice.demo.backdrop || 'golden-hills';
  return [one, spice.demo.backdrop2 || (one === 'city-lights' ? 'golden-hills' : 'city-lights')];
};

/** How long one round of the demo takes. */
export function demoLength(spice) {
  if (spice.kind === 'caption') return pages(speak(SENTENCE), spice.page).at(-1).end;
  if (spice.kind === 'transition') return spice.seconds + 1.4;
  if (spice.kind === 'title' || spice.kind === 'overlay') return spice.seconds + 0.5;
  return spice.seconds;
}

/**
 * Draws a spice over its demo pictures at one moment.
 * @param getBackdrop (id) => compiled backdrop, or null while it loads
 */
export function drawDemo(painter, ctx, spice, time, { getBackdrop, controls, words, bare = false } = {}) {
  const { width: w, height: h } = ctx.canvas;
  const picture = (id) => {
    const canvas = painter.borrow(w, h);
    const backdrop = getBackdrop(id);
    if (backdrop) painter.draw(canvas.getContext('2d'), backdrop, { t: time % backdrop.seconds, d: backdrop.seconds });
    return canvas;
  };
  const length = demoLength(spice);
  const now = time % length;
  const [one, two] = demoBackdrops(spice);
  if (spice.kind === 'backdrop') {
    painter.draw(ctx, spice, { t: time % spice.seconds, d: spice.seconds, controls });
  } else if (spice.kind === 'transition') {
    const [from, to] = [picture(one), picture(two)];
    painter.draw(ctx, spice, { t: Math.min(Math.max(now - 0.7, 0), spice.seconds), d: spice.seconds, controls, frames: { from, to } });
    painter.giveBack(from);
    painter.giveBack(to);
  } else if (spice.kind === 'effect') {
    const clip = picture(one);
    painter.draw(ctx, spice, { t: now, d: spice.seconds, controls, frames: { clip } });
    painter.giveBack(clip);
  } else {
    if (!bare) {
      const under = picture(one);
      ctx.drawImage(under, 0, 0);
      painter.giveBack(under);
    }
    if (spice.kind === 'caption') drawCaption(painter, ctx, spice, words || pages(speak(SENTENCE), spice.page), now, controls);
    else if (now <= spice.seconds) painter.draw(ctx, spice, { t: now, d: spice.seconds, controls });
  }
}

/** Draws the page of a caption that belongs to this moment, if there is one. */
export function drawCaption(painter, ctx, spice, allPages, time, controls, layouts) {
  const page = allPages.find((q) => time >= q.start && time < q.end);
  if (!page) return;
  painter.draw(ctx, spice, {
    t: time - page.start, d: page.end - page.start, controls, layouts,
    words: page.words.map((q) => ({ ...q, start: q.start - page.start, end: q.end - page.start })),
  });
}
