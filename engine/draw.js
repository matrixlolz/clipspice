// Draws one moment of a spice on a canvas. The same code runs in the browser
// and on the command line, so what people see in the gallery is what they get.

import { css, parseHex } from './color.js';
import { applyFilter, filterText, hasFilter, planFor } from './filter.js';
import { rand } from './math.js';
import { boxPoints, circlePoints, flatten, starPoints, trace, trim } from './path.js';
import { BLENDS, LIMITS } from './spec.js';
import { layout, prepare } from './text.js';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
export class TooMuch extends Error {}

/**
 * One canvas maker for each place this runs in: (width, height) => canvas.
 * "ownFilter" blurs without the help of the canvas, for the ones that can't.
 */
export function createPainter(makeCanvas, { ownFilter } = {}) {
  const spare = new Map();
  const own = () => (ownFilter ??= !hasFilter(makeCanvas(1, 1).getContext('2d')));
  let noise = null;

  function borrow(w, h) {
    const key = `${w}x${h}`;
    const canvas = spare.get(key)?.pop() || makeCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    return canvas;
  }
  function giveBack(canvas) {
    const key = `${canvas.width}x${canvas.height}`;
    if (!spare.has(key)) spare.set(key, []);
    const shelf = spare.get(key);
    if (shelf.length < 6) shelf.push(canvas);
  }

  function noiseTile() {
    if (noise) return noise;
    noise = makeCanvas(256, 256);
    const ctx = noise.getContext('2d');
    const image = ctx.createImageData(256, 256);
    for (let k = 0; k < 65536; k++) {
      const v = Math.round(255 * rand(k, 11));
      image.data.set([v, v, v, 255], k * 4);
    }
    ctx.putImageData(image, 0, 0);
    return noise;
  }

  /**
   * @param ctx     canvas context to draw on
   * @param spice   from compileSpice()
   * @param moment  { t, d, controls, frames: {clip, from, to}, words, instance }
   */
  function draw(ctx, spice, moment) {
    const { width: w, height: h } = ctx.canvas;
    const d = Math.max(0.01, moment.d ?? spice.seconds);
    const t = clamp(moment.t, 0, d);
    const words = moment.words || [];
    const state = { spice, ctx, w, h, drawn: 0, steps: 0, moment, fonts: {}, layouts: moment.layouts || new Map() };

    const root = Object.assign(Object.create(null), { t, d, p: t / d, w, h, u: Math.min(w, h) / 100, pi: Math.PI, i: 0, n: 1 });
    for (const [name, c] of Object.entries(spice.controls)) {
      const v = moment.controls?.[name] ?? c.default;
      if (c.type === 'font') state.fonts[name] = v;
      else root[name] = c.type === 'color' ? parseHex(v) : v;
    }
    if (spice.kind === 'caption') {
      root.caption = words.map((q) => q.text).join(' ');
      root.now = -1;
      words.forEach((q, k) => { if (t >= q.start) root.now = k; });
    }
    for (const [name, run] of spice.lets) root[name] = run(root);
    measureNamed(state, spice.layers, root, root);
    // Lets may use the size of a named text, so work them out again.
    for (const [name, run] of spice.lets) root[name] = run(root);

    ctx.save();
    try {
      for (const layer of spice.layers) drawLayer(state, ctx, layer, root);
    } finally {
      ctx.restore();
    }
    return state.drawn;
  }

  const child = (scope) => Object.create(scope);
  const num = (props, key, scope, fallback) => (props[key] ? props[key](scope) : fallback);

  function measureNamed(state, layers, scope, root) {
    for (const layer of layers) {
      if (layer.draw === 'group' && !layer.repeat) {
        const inner = child(scope);
        for (const [name, run] of layer.lets) inner[name] = run(inner);
        measureNamed(state, layer.layers || [], inner, root);
      } else if (layer.draw === 'text' && layer.block.as) {
        const inner = blockScope(layer, scope);
        const plan = plan_(state, layer, inner);
        const [x, y, name] = [num(layer.props, 'x', inner, 0), num(layer.props, 'y', inner, 0), layer.block.as];
        root[`${name}_x`] = x + plan.x;
        root[`${name}_y`] = y + plan.y;
        root[`${name}_w`] = plan.width;
        root[`${name}_h`] = plan.height;
        if (state.spice.kind === 'caption' && plan.spoken.length) {
          const words = state.moment.words;
          const now = clamp(root.now, 0, plan.spoken.length - 1);
          const [a, b] = [plan.spoken[Math.max(0, now - 1)], plan.spoken[now]];
          const k = 1 - (1 - clamp((root.t - (words[now]?.start ?? 0)) / 0.14, 0, 1)) ** 3;
          for (const [end, key] of [['_on_x', 'x'], ['_on_y', 'y'], ['_on_w', 'w']]) {
            root[name + end] = a[key] + (b[key] - a[key]) * k + (key === 'x' ? x : key === 'y' ? y : 0);
          }
        }
      }
    }
  }

  function blockScope(layer, scope) {
    const inner = child(scope);
    Object.assign(inner, { line: 0, word: 0, pw: 0, ph: 0, px: 0, py: 0, on: 0, since: -1, i: 0, n: 1 });
    for (const [name, run] of layer.lets) inner[name] = run(inner);
    return inner;
  }

  function plan_(state, layer, scope) {
    const b = layer.block;
    const o = {
      text: b.text(scope),
      font: typeof b.font === 'string' ? b.font : state.fonts[b.font.control],
      size: Math.max(1, b.size(scope)), width: b.width(scope), height: b.height(scope), lines: b.lines(scope),
      lineHeight: b.lineHeight(scope), spacing: b.spacing(scope), gap: b.gap(scope),
      align: b.align, valign: b.valign, case: b.case, split: b.split,
    };
    o.text = o.text.slice(0, LIMITS.text);
    const key = `${layer.at}|${o.text}|${o.font}|${o.size}|${o.width}|${o.height}|${o.lines}|${o.lineHeight}|${o.spacing}|${o.gap}`;
    let plan = state.layouts.get(key);
    if (!plan) {
      state.ctx.save();
      plan = layout(state.ctx, o);
      state.ctx.restore();
      plan.font = o.font;
      if (state.layouts.size > 300) state.layouts.clear();
      state.layouts.set(key, plan);
    }
    return plan;
  }

  function drawLayer(state, ctx, layer, outer) {
    const copies = layer.repeat ? clamp(Math.round(layer.repeat(outer)), 0, LIMITS.repeat) : 1;
    for (let k = 0; k < copies; k++) {
      if (++state.steps > LIMITS.steps) throw new TooMuch(`goes through more than ${LIMITS.steps} copies in one frame`);
      const scope = child(outer);
      if (layer.repeat) { scope.i = k; scope.n = copies; }
      if (layer.draw === 'text') { drawText(state, ctx, layer, layer.repeat ? scope : outer); continue; }
      for (const [name, run] of layer.lets) scope[name] = run(scope);
      if (layer.when && !(layer.when(scope) > 0)) continue;
      if (layer.draw === 'group') drawGroup(state, ctx, layer, scope);
      else if (layer.draw === 'frame') drawFrame(state, ctx, layer, scope);
      else if (layer.draw === 'grain') drawGrain(state, ctx, layer, scope);
      else drawShape(state, ctx, layer, scope);
    }
  }

  function countOne(state) {
    if (++state.drawn > LIMITS.drawn) throw new TooMuch(`draws more than ${LIMITS.drawn} things in one frame`);
  }

  // Moves, turns, fades and mixes. Gives the context to draw on and what to
  // call after that, or nothing if it wouldn't be visible.
  function begin(state, ctx, layer, scope, x, y, { composite = true, plain = false, reach } = {}) {
    const p = layer.props;
    const opacity = clamp(num(p, 'opacity', scope, 1), 0, 1);
    if (composite && opacity <= 0.002) return null;
    const scale = num(p, 'scale', scope, 1);
    const [sx, sy] = [scale * num(p, 'scaleX', scope, 1), scale * num(p, 'scaleY', scope, 1)];
    if (Math.abs(sx) < 1e-4 || Math.abs(sy) < 1e-4) return null;
    ctx.save();
    if (layer.clip) applyClip(state, ctx, layer.clip, scope);
    move(ctx, x + num(p, 'dx', scope, 0), y + num(p, 'dy', scope, 0), num(p, 'rotate', scope, 0), num(p, 'skew', scope, 0), sx, sy);
    if (composite) {
      ctx.globalAlpha *= opacity;
      if (p.blend && p.blend !== 'normal') ctx.globalCompositeOperation = BLENDS[p.blend];
      const filter = plain ? null : filterOf(state, p, scope);
      if (filter && own()) return aside(ctx, filter, p.glow || p.shadow ? null : reach);
      if (filter) ctx.filter = filterText(filter);
    }
    return { ctx, end: () => ctx.restore() };
  }

  // Draws on a canvas of its own first, changes that one, then puts it in place.
  // "reach" is how far the drawing goes from its middle, if that is known.
  function aside(ctx, filter, reach) {
    const { shrink, room } = planFor(filter);
    const m = ctx.getTransform();
    const { width, height } = ctx.canvas;
    let [left, top, right, bottom] = [-room, -room, width + room, height + room];
    if (reach) {
      const [rx, ry] = [Math.abs(m.a) * reach[0] + Math.abs(m.c) * reach[1] + room + 2, Math.abs(m.b) * reach[0] + Math.abs(m.d) * reach[1] + room + 2];
      [left, top] = [Math.floor(clamp(m.e - rx, left, right)), Math.floor(clamp(m.f - ry, top, bottom))];
      [right, bottom] = [clamp(m.e + rx, left, right), clamp(m.f + ry, top, bottom)];
    }
    // A few sizes only, so that the canvases can be used again.
    const size = (length) => { let n = 32; while (n < length / shrink) n *= 2; return Math.min(n, Math.ceil((Math.max(width, height) + 2 * room) / shrink)); };
    const canvas = borrow(size(right - left), size(bottom - top));
    const inner = canvas.getContext('2d');
    inner.save();
    inner.setTransform(m.a / shrink, m.b / shrink, m.c / shrink, m.d / shrink, (m.e - left) / shrink, (m.f - top) / shrink);
    return {
      ctx: inner,
      end: () => {
        inner.restore();
        applyFilter(canvas, filter, shrink);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(canvas, left, top, canvas.width * shrink, canvas.height * shrink);
        ctx.restore();
        giveBack(canvas);
      },
    };
  }

  // The same for a canvas that is already drawn.
  function soften(canvas, filter) {
    const { width, height } = canvas;
    const { ctx, end } = aside(canvas.getContext('2d'), filter);
    ctx.drawImage(canvas, 0, 0);
    canvas.getContext('2d').clearRect(0, 0, width, height);
    end();
  }

  function move(ctx, x, y, rotate, skew, sx, sy) {
    ctx.translate(x, y);
    if (rotate) ctx.rotate(rotate * DEG);
    if (skew) ctx.transform(1, 0, Math.tan(clamp(skew, -80, 80) * DEG), 1, 0, 0);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  }

  function filterOf(state, p, scope) {
    if (!p.blur && !p.bright && !p.contrast && !p.saturate && !p.hue) return null;
    const blur = clamp(num(p, 'blur', scope, 0), 0, Math.min(state.w, state.h) * 0.25);
    const out = { blur: blur > 0.05 ? blur : 0, bright: 1, contrast: 1, saturate: 1, hue: 0 };
    for (const key of ['bright', 'contrast', 'saturate']) {
      const v = clamp(num(p, key, scope, 1), 0, 6);
      if (Math.abs(v - 1) > 0.004) out[key] = v;
    }
    const hue = num(p, 'hue', scope, 0);
    if (Math.abs(hue) > 0.2) out.hue = hue;
    return out.blur || out.bright !== 1 || out.contrast !== 1 || out.saturate !== 1 || out.hue ? out : null;
  }

  // Runs "paint" once for each shadow or glow and once for the thing itself.
  function withLight(state, ctx, p, scope, paint) {
    const most = Math.min(state.w, state.h) * 0.3;
    if (p.shadow) {
      const s = p.shadow;
      ctx.save();
      ctx.shadowColor = css(s.color(scope));
      ctx.shadowOffsetX = s.x(scope);
      ctx.shadowOffsetY = s.y(scope);
      ctx.shadowBlur = clamp(s.blur(scope), 0, most);
      paint();
      ctx.restore();
    }
    if (p.glow) {
      const passes = clamp(Math.round(p.glow.strength(scope)), 0, 4);
      const size = clamp(p.glow.size(scope), 0, most);
      if (passes && size > 0.1) {
        ctx.save();
        ctx.shadowColor = css(p.glow.color(scope));
        ctx.shadowBlur = size;
        for (let k = 0; k < passes; k++) paint();
        ctx.restore();
      }
    }
    if (!p.shadow && !p.glow) paint();
    else if (p.glow) paint();
  }

  function style(ctx, paint, scope, w, h) {
    const v = paint(scope);
    if (Array.isArray(v)) return css(v);
    let g;
    if (v.radial) g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1e-3, w / 2, h / 2));
    else {
      const [cx, cy] = [Math.cos(v.angle * DEG), Math.sin(v.angle * DEG)];
      const reach = (Math.abs(cx) * w + Math.abs(cy) * h) / 2;
      g = ctx.createLinearGradient(-cx * reach, -cy * reach, cx * reach, cy * reach);
    }
    for (const [at, color] of v.stops) g.addColorStop(at, css(color));
    return g;
  }

  // The outline of a shape around (0, 0), and its size.
  function shapeOf(draw, p, scope) {
    if (draw === 'box') {
      const [w, h] = [Math.max(0, p.width(scope)), Math.max(0, p.height(scope))];
      return { lines: boxPoints(w, h, p.radius(scope)), w, h };
    }
    if (draw === 'circle') {
      const rx = Math.max(0, p.radius(scope));
      const ry = p.radiusY ? Math.max(0, p.radiusY(scope)) : rx;
      return { lines: circlePoints(rx, ry), w: rx * 2, h: ry * 2, pie: true };
    }
    if (draw === 'star') {
      const r = Math.max(0, p.radius(scope));
      return { lines: starPoints(p.points(scope), r, p.inner ? p.inner(scope) : null), w: r * 2, h: r * 2 };
    }
    const k = p.size(scope) / 100;
    const lines = (p.flat ||= flatten(p.path)).map((l) => l.map(([x, y]) => [(x - 50) * k, (y - 50) * k]));
    return { lines, w: 100 * k, h: 100 * k };
  }

  function applyClip(state, ctx, clip, scope) {
    const p = clip.props;
    const before = ctx.getTransform();
    const scale = num(p, 'scale', scope, 1);
    move(ctx, num(p, 'x', scope, 0) + num(p, 'dx', scope, 0), num(p, 'y', scope, 0) + num(p, 'dy', scope, 0), num(p, 'rotate', scope, 0), num(p, 'skew', scope, 0),
      scale * num(p, 'scaleX', scope, 1), scale * num(p, 'scaleY', scope, 1));
    trace(ctx, shapeOf(clip.draw, p, scope).lines);
    ctx.setTransform(before.a, before.b, before.c, before.d, before.e, before.f);
    ctx.clip();
  }

  function drawShape(state, outside, layer, scope) {
    const p = layer.props;
    let [x, y] = [num(p, 'x', scope, 0), num(p, 'y', scope, 0)];
    let shape;
    if (layer.draw === 'line') {
      const [x2, y2] = [p.x2(scope), p.y2(scope)];
      const [mx, my] = [(x + x2) / 2, (y + y2) / 2];
      shape = { lines: [[[x - mx, y - my], [x2 - mx, y2 - my]]], w: Math.abs(x2 - x), h: Math.abs(y2 - y), open: true };
      [x, y] = [mx, my];
    } else shape = shapeOf(layer.draw, p, scope);
    const [from, to] = [num(p, 'trimStart', scope, 0), num(p, 'trimEnd', scope, 1)];
    const cut = from > 0 || to < 1;
    const lines = cut ? trim(shape.lines, from, to) : shape.lines;
    const width = num(p, 'strokeWidth', scope, 0);
    const reach = layer.draw === 'path' ? null : [shape.w / 2 + 2 * width, shape.h / 2 + 2 * width];
    const place = lines.length && begin(state, outside, layer, scope, x, y, { reach });
    if (!place) return;
    const { ctx } = place;
    countOne(state);
    withLight(state, ctx, p, scope, () => {
      if (p.fill) {
        if (shape.pie && cut) {
          ctx.beginPath();
          for (const l of lines) { ctx.moveTo(0, 0); for (const q of l) ctx.lineTo(q[0], q[1]); ctx.closePath(); }
        } else trace(ctx, lines, shape.open);
        ctx.fillStyle = style(ctx, p.fill, scope, shape.w, shape.h);
        ctx.fill();
      }
      if (p.stroke && width > 0) {
        trace(ctx, lines, shape.open || cut);
        ctx.lineWidth = width;
        ctx.lineCap = p.cap === 'flat' ? 'butt' : 'round';
        ctx.lineJoin = p.cap === 'flat' ? 'miter' : 'round';
        const dash = num(p, 'dash', scope, 0);
        if (dash > 0.5) {
          ctx.setLineDash([dash, num(p, 'dashGap', scope, 0) || dash]);
          ctx.lineDashOffset = -num(p, 'dashMove', scope, 0);
        }
        ctx.strokeStyle = style(ctx, p.stroke, scope, shape.w, shape.h);
        ctx.stroke();
      }
    });
    place.end();
  }

  function drawText(state, outside, layer, outer) {
    const block = blockScope(layer, outer);
    if (layer.repeat) { block.i = outer.i; block.n = outer.n; for (const [name, run] of layer.lets) block[name] = run(block); }
    const plan = plan_(state, layer, block);
    const p = layer.props;
    const [x, y] = [num(p, 'x', block, 0), num(p, 'y', block, 0)];
    const words = state.moment.words || [];
    const split = layer.block.split !== 'none';
    plan.pieces.forEach((piece, k) => {
      const scope = child(outer);
      if (split) { scope.i = k; scope.n = plan.pieces.length; }
      Object.assign(scope, { line: piece.line, word: piece.word, pw: piece.w, ph: piece.h, px: x + piece.x, py: y + piece.y });
      if (state.spice.kind === 'caption') {
        const word = words[piece.word];
        scope.on = outer.now === piece.word ? 1 : 0;
        scope.since = word ? scope.t - word.start : -1;
      }
      for (const [name, run] of layer.lets) scope[name] = run(scope);
      if (layer.when && !(layer.when(scope) > 0)) return;
      const edge = plan.size + 2 * num(p, 'strokeWidth', scope, 0);
      const reach = p.plate ? null : [piece.w / 2 + edge, piece.h / 2 + edge];
      const place = begin(state, outside, layer, scope, x + piece.x, y + piece.y, { reach });
      if (!place) return;
      const { ctx } = place;
      countOne(state);
      if (p.plate) {
        const q = p.plate;
        const [bw, bh] = [piece.w + 2 * q.padX(scope), piece.h + 2 * q.padY(scope)];
        ctx.save();
        ctx.globalAlpha *= clamp(q.opacity(scope), 0, 1);
        ctx.scale(q.scaleX(scope), q.scaleY(scope));
        const box = () => {
          trace(ctx, boxPoints(Math.max(0, bw), Math.max(0, bh), q.radius(scope)));
          ctx.fillStyle = style(ctx, q.fill, scope, bw, bh);
          ctx.fill();
        };
        if (ctx.globalAlpha > 0.002) withLight(state, ctx, { shadow: p.shadow }, scope, box);
        ctx.restore();
      }
      prepare(ctx, plan.font, plan);
      const rows = piece.rows || [{ text: piece.text, x: -piece.w / 2, y: plan.drop }];
      const width = p.stroke ? num(p, 'strokeWidth', scope, 0) : 0;
      withLight(state, ctx, { shadow: p.plate ? null : p.shadow, glow: p.glow }, scope, () => {
        if (width > 0) {
          ctx.lineWidth = p.fill ? width * 2 : width;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = style(ctx, p.stroke, scope, piece.w, piece.h);
          for (const row of rows) ctx.strokeText(row.text, row.x, row.y);
        }
        if (p.fill) {
          ctx.fillStyle = style(ctx, p.fill, scope, piece.w, piece.h);
          for (const row of rows) ctx.fillText(row.text, row.x, row.y);
        }
      });
      place.end();
    });
  }

  function drawFrame(state, outside, layer, scope) {
    const p = layer.props;
    const source = state.moment.frames?.[p.of];
    if (!source) return;
    const { w, h } = state;
    const [cx, cy, cw, ch] = p.crop ? p.crop(scope).map((v) => clamp(v, 0, 1)) : [0, 0, 1, 1];
    if (cw <= 0 || ch <= 0) return;
    const [bw, bh] = [num(p, 'width', scope, cw * w), num(p, 'height', scope, ch * h)];
    const x = p.placed ? num(p, 'x', scope, 0) : (cx + cw / 2) * w;
    const y = p.placed ? num(p, 'y', scope, 0) : (cy + ch / 2) * h;
    // Filters are slow on pictures, and a solid picture can be made lighter or
    // darker without one: add some of it to itself, or put some black on it.
    const solid = !p.opacity && !p.blur && !p.contrast && !p.saturate && !p.hue && (!p.blend || p.blend === 'normal') && p.channel === 'all';
    const bright = solid ? clamp(num(p, 'bright', scope, 1), 0, 2) : 1;
    const place = begin(state, outside, layer, scope, x, y, { plain: solid });
    if (!place) return;
    const { ctx } = place;
    countOne(state);
    let image = source;
    const borrowed = [];
    const pixels = num(p, 'pixels', scope, 0);
    if (pixels > 1.5) {
      const [sw, sh] = [Math.max(1, Math.round(w / pixels)), Math.max(1, Math.round(h / pixels))];
      const small = makeCanvas(sw, sh);
      small.getContext('2d').drawImage(image, 0, 0, sw, sh);
      image = small;
      ctx.imageSmoothingEnabled = false;
    }
    if (p.channel !== 'all') {
      const one = borrow(image.width, image.height);
      const g = one.getContext('2d');
      g.drawImage(image, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = { red: '#f00', green: '#0f0', blue: '#00f' }[p.channel];
      g.fillRect(0, 0, one.width, one.height);
      image = one;
      borrowed.push(one);
    }
    const radius = num(p, 'radius', scope, 0);
    if (p.shadow || p.glow) {
      // The light around a picture is the light around a box of its size.
      // It is a hair smaller, so that no dark edge peeks out between two pieces.
      withLight(state, ctx, p, scope, () => { trace(ctx, boxPoints(Math.max(0, bw - 2), Math.max(0, bh - 2), radius)); ctx.fillStyle = '#000'; ctx.fill(); });
    }
    if (radius > 0.5) { trace(ctx, boxPoints(bw, bh, radius)); ctx.clip(); }
    const cut = [cx * image.width, cy * image.height, Math.min(cw, 1 - cx) * image.width, Math.min(ch, 1 - cy) * image.height];
    if (cut[2] > 0.01 && cut[3] > 0.01) {
      ctx.drawImage(image, ...cut, -bw / 2, -bh / 2, bw, bh);
      if (bright > 1.004) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= bright - 1;
        ctx.drawImage(image, ...cut, -bw / 2, -bh / 2, bw, bh);
        ctx.restore();
      } else if (bright < 0.996) {
        ctx.fillStyle = `rgba(0,0,0,${1 - bright})`;
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      }
      if (p.edges === 'mirror') {
        for (const mx of [-1, 0, 1]) for (const my of [-1, 0, 1]) {
          if (!mx && !my) continue;
          ctx.save();
          ctx.translate(mx * bw, my * bh);
          ctx.scale(mx ? -1 : 1, my ? -1 : 1);
          ctx.drawImage(image, ...cut, -bw / 2 - 0.5, -bh / 2 - 0.5, bw + 1, bh + 1);
          ctx.restore();
        }
      }
    }
    place.end();
    borrowed.forEach(giveBack);
  }

  function drawGrain(state, outside, layer, scope) {
    const p = layer.props;
    const { w, h } = state;
    const place = begin(state, outside, layer, scope, 0, 0);
    if (!place) return;
    const { ctx } = place;
    countOne(state);
    const tile = noiseTile();
    const size = 256 * clamp(p.size(scope), 0.5, 20);
    const seed = p.seed(scope);
    const [ox, oy] = [-rand(seed, 1) * size, -rand(seed, 2) * size];
    for (let x = ox; x < w; x += size) for (let y = oy; y < h; y += size) ctx.drawImage(tile, x, y, size, size);
    place.end();
  }

  function drawGroup(state, ctx, layer, scope) {
    const p = layer.props;
    const [x, y] = [num(p, 'x', scope, 0), num(p, 'y', scope, 0)];
    const opacity = clamp(num(p, 'opacity', scope, 1), 0, 1);
    if (opacity <= 0.002) return;
    const filter = filterOf(state, p, scope);
    const alone = layer.isolated || opacity < 0.998 || (p.blend && p.blend !== 'normal') || filter || p.glow || p.shadow;
    const paint = (target) => {
      if (!begin(state, target, layer, scope, x, y, { composite: false })) return;
      target.translate(-x, -y);
      try {
        for (const l of layer.layers) drawLayer(state, target, l, scope);
      } finally {
        target.restore();
      }
    };
    if (!alone) { paint(ctx); return; }
    const canvas = borrow(state.w, state.h);
    try {
      const inner = canvas.getContext('2d');
      const m = ctx.getTransform();
      inner.save();
      inner.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
      paint(inner);
      inner.restore();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha *= opacity;
      if (p.blend && p.blend !== 'normal') ctx.globalCompositeOperation = BLENDS[p.blend];
      if (filter && own()) soften(canvas, filter);
      else if (filter) ctx.filter = filterText(filter);
      countOne(state);
      withLight(state, ctx, p, scope, () => ctx.drawImage(canvas, 0, 0));
      ctx.restore();
    } finally {
      giveBack(canvas);
    }
  }

  return { draw, borrow, giveBack };
}
