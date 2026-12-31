// Turns a spice file (plain data) into something that can be drawn, and lists
// every problem it finds in words a newcomer can act on.

import { compile, compileText, ExprError, nearest } from './expr.js';
import { functions, timed } from './math.js';
import { parsePath } from './path.js';
import { CAPTION_NAMES, CLIP_SHAPES, COMMON, DRAWS, FONTS, KINDS, LIMITS, MEASURED, MEASURED_CAPTION, NAMES, PIECE_NAMES } from './spec.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (words) => words.map((w) => `"${w}"`).join(', ');
const RESERVED = new Set([...Object.keys(NAMES), ...Object.keys(PIECE_NAMES), ...Object.keys(CAPTION_NAMES), ...Object.keys(functions), ...Object.keys(timed), 'caption', 'constructor', 'prototype']);
const NAME = /^[a-z][a-zA-Z0-9]{0,23}$/;

const TOP = ['name', 'kind', 'by', 'about', 'seconds', 'tags', 'controls', 'page', 'demo', 'layers', 'let', 'note', 'after', '$schema'];

export function compileSpice(json) {
  const problems = [];
  const say = (at, says) => problems.push({ at, says });
  const done = () => ({ problems, spice: null });

  if (!isObject(json)) {
    say('file', 'needs to be one { } object');
    return done();
  }
  const known = (object, allowed, at) => {
    for (const key of Object.keys(object)) {
      if (allowed.includes(key)) continue;
      const hit = nearest(key, allowed);
      say(at ? `${at}.${key}` : key, `isn't something a spice can have here${hit ? `. Did you mean "${hit}"?` : ''}`);
    }
  };
  known(json, TOP, '');

  const words = (key, min, max) => {
    const v = json[key];
    if (typeof v !== 'string' || v.trim().length < min || v.length > max) say(key, `needs ${min} to ${max} letters of text`);
    else if (/[<>]/.test(v)) say(key, 'can\'t contain < or >');
  };
  words('name', 2, 28);
  words('about', 20, 160);
  if (typeof json.by !== 'string' || !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(json.by)) say('by', 'needs your GitHub name, without the @');
  if (json.after !== undefined && (typeof json.after !== 'string' || !/^[a-z0-9-]{2,40}$/.test(json.after))) say('after', 'needs the file name (without .json) of the spice that yours started from');
  if (!Object.hasOwn(KINDS, json.kind)) {
    say('kind', `needs to be one of ${list(Object.keys(KINDS))}`);
    return done();
  }
  if (typeof json.seconds !== 'number' || !(json.seconds >= 0.2 && json.seconds <= LIMITS.seconds)) say('seconds', `needs a number from 0.2 to ${LIMITS.seconds}`);
  if (!Array.isArray(json.tags) || json.tags.length < 2 || json.tags.length > 6 || json.tags.some((t) => typeof t !== 'string' || !/^[a-z0-9][a-z0-9 -]{1,19}$/.test(t))) {
    say('tags', 'needs 2 to 6 short words in small letters, so that people and agents can find your spice');
  }

  // Controls: what someone may change without opening the file.
  const controls = {};
  const types = new Map(Object.keys(NAMES).map((n) => [n, 'number']));
  const caption = json.kind === 'caption';
  if (caption) {
    types.set('caption', 'text');
    types.set('now', 'number');
  }
  if (json.controls !== undefined && !isObject(json.controls)) say('controls', 'needs to be an object');
  else {
    const entries = Object.entries(json.controls || {});
    if (entries.length > LIMITS.controls) say('controls', `can have ${LIMITS.controls} at most`);
    for (const [name, c] of entries) {
      const at = `controls.${name}`;
      if (!NAME.test(name)) { say(at, 'needs a name of letters and numbers that starts with a small letter'); continue; }
      if (RESERVED.has(name)) { say(at, `can't be called "${name}", because that name already means something in expressions`); continue; }
      if (!isObject(c) || !['text', 'number', 'color', 'font'].includes(c.type)) { say(at, 'needs a "type": "text", "number", "color" or "font"'); continue; }
      if (typeof c.label !== 'undefined' && (typeof c.label !== 'string' || c.label.length > 30)) say(`${at}.label`, 'needs up to 30 letters');
      if (c.type === 'text') {
        known(c, ['type', 'default', 'label', 'max'], at);
        if (typeof c.default !== 'string' || !c.default.trim() || c.default.length > LIMITS.text) say(`${at}.default`, 'needs some text');
      } else if (c.type === 'color') {
        known(c, ['type', 'default', 'label'], at);
        if (typeof c.default !== 'string' || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.default)) say(`${at}.default`, 'needs a colour like "#ffcc00"');
      } else if (c.type === 'font') {
        known(c, ['type', 'default', 'label'], at);
        if (!Object.hasOwn(FONTS, c.default)) say(`${at}.default`, `needs one of the fonts: ${list(Object.keys(FONTS))}`);
      } else {
        known(c, ['type', 'default', 'label', 'min', 'max', 'step'], at);
        if (![c.default, c.min, c.max].every(Number.isFinite) || c.min >= c.max || c.default < c.min || c.default > c.max) say(at, 'needs "min", "max" and a "default" between them');
      }
      controls[name] = { ...c };
      if (c.type !== 'font') types.set(name, c.type === 'text' ? 'text' : c.type);
    }
  }

  const page = { words: 4, letters: 30 };
  if (json.page !== undefined) {
    if (!caption) say('page', 'only works in a caption');
    else if (!isObject(json.page)) say('page', 'needs to be an object, like {"words": 4}');
    else {
      known(json.page, ['words', 'letters'], 'page');
      for (const [key, min, max] of [['words', 1, 12], ['letters', 8, 90]]) {
        const v = json.page[key];
        if (v === undefined) continue;
        if (!Number.isInteger(v) || v < min || v > max) say(`page.${key}`, `needs a whole number from ${min} to ${max}`);
        else page[key] = v;
      }
    }
  }
  if (json.demo !== undefined) {
    if (!isObject(json.demo)) say('demo', 'needs to be an object');
    else {
      known(json.demo, ['backdrop', 'backdrop2', 'shape'], 'demo');
      for (const key of ['backdrop', 'backdrop2']) if (json.demo[key] !== undefined && !/^[a-z0-9-]{2,40}$/.test(json.demo[key])) say(`demo.${key}`, 'needs the name of a backdrop file');
      if (json.demo.shape !== undefined && !['tall', 'wide', 'square'].includes(json.demo.shape)) say('demo.shape', 'needs to be "tall", "wide" or "square"');
    }
  }

  // Texts with a name can be measured by every other layer.
  const scan = (layers, inRepeat, at) => {
    if (!Array.isArray(layers)) return;
    layers.forEach((l, k) => {
      if (!isObject(l)) return;
      if (l.draw === 'text' && l.as !== undefined) {
        const where = `${at}[${k}].as`;
        if (typeof l.as !== 'string' || !NAME.test(l.as)) say(where, 'needs a name of letters and numbers that starts with a small letter');
        else if (inRepeat || l.repeat !== undefined) say(where, 'can\'t be used on a repeated layer');
        else {
          if (types.has(`${l.as}_w`)) say(where, `is used twice: "${l.as}"`);
          for (const end of Object.keys({ ...MEASURED, ...(caption ? MEASURED_CAPTION : {}) })) types.set(l.as + end, 'number');
        }
      }
      if (l.draw === 'group') scan(l.layers, inRepeat || l.repeat !== undefined, `${at}[${k}].layers`);
    });
  };
  scan(json.layers, false, 'layers');

  let count = 0;
  const uses = { frames: new Set(), text: false, controls: new Set(), time: false };
  const mark = (names) => names.forEach((n) => {
    if (Object.hasOwn(controls, n)) uses.controls.add(n);
    if (n === 't' || n === 'p' || n === 'since' || n === 'on' || n === 'now' || n.includes('_on_')) uses.time = true;
  });

  function expression(value, want, types, at) {
    try {
      const node = compile(value, types);
      mark(node.names);
      if (node.type !== want) {
        say(at, `needs a ${want === 'color' ? 'colour' : want}, but gets a ${node.type === 'color' ? 'colour' : node.type}`);
        return null;
      }
      if (want !== 'number') return node.run;
      const { run } = node;
      return (s) => { const v = run(s); return Number.isFinite(v) ? (v > 1e5 ? 1e5 : v < -1e5 ? -1e5 : v) : 0; };
    } catch (error) {
      if (!(error instanceof ExprError)) throw error;
      say(at, `${error.message}   (in: ${String(value).slice(0, 80)})`);
      return null;
    }
  }

  function paint(value, types, at) {
    if (!isObject(value)) return expression(value, 'color', types, at);
    known(value, ['gradient', 'angle', 'stops'], at);
    if (!['linear', 'radial'].includes(value.gradient)) say(`${at}.gradient`, 'needs to be "linear" or "radial"');
    if (!Array.isArray(value.stops) || value.stops.length < 2 || value.stops.length > 8) {
      say(`${at}.stops`, 'needs 2 to 8 pairs like ["#ff0000", 0]');
      return null;
    }
    const angle = expression(value.angle ?? 90, 'number', types, `${at}.angle`);
    const stops = value.stops.map((stop, k) => {
      if (!Array.isArray(stop) || stop.length !== 2) { say(`${at}.stops[${k}]`, 'needs a colour and a place, like ["#ff0000", 0]'); return null; }
      return [expression(stop[0], 'color', types, `${at}.stops[${k}][0]`), expression(stop[1], 'number', types, `${at}.stops[${k}][1]`)];
    });
    return (s) => ({ radial: value.gradient === 'radial', angle: angle(s), stops: stops.map(([c, k]) => [Math.min(1, Math.max(0, k(s))), c(s)]) });
  }

  function property(spec, value, types, at) {
    if (value === undefined) {
      if (spec.fallback === undefined || spec.fallback === null) return null;
      if (['one', 'font'].includes(spec.type)) return spec.fallback;
      value = spec.fallback;
    }
    switch (spec.type) {
      case 'number': return expression(value, 'number', types, at);
      case 'color': return expression(value, 'color', types, at);
      case 'paint': return paint(value, types, at);
      case 'one':
        if (!spec.options.includes(value)) { say(at, `needs to be one of ${list(spec.options)}`); return spec.fallback ?? spec.options[0]; }
        return value;
      case 'font':
        if (Object.hasOwn(FONTS, value)) return value;
        if (controls[value]?.type === 'font') { uses.controls.add(value); return { control: value }; }
        say(at, `needs one of the fonts (${list(Object.keys(FONTS))}) or the name of a font control`);
        return 'Poppins';
      case 'text':
        try {
          const node = compileText(value, types);
          mark(node.names);
          return node.run;
        } catch (error) {
          if (!(error instanceof ExprError)) throw error;
          say(at, error.message);
          return null;
        }
      case 'path':
        try { return parsePath(value); } catch (error) { say(at, error.message); return null; }
      case 'crop': {
        if (!Array.isArray(value) || value.length !== 4) { say(at, 'needs four values: [left, top, width, height], each 0 to 1'); return null; }
        const parts = value.map((v, k) => expression(v, 'number', types, `${at}[${k}]`));
        return parts.every(Boolean) ? (s) => parts.map((f) => f(s)) : null;
      }
      case 'parts': {
        if (!isObject(value)) { say(at, `needs an object with ${list(Object.keys(spec.parts))}`); return null; }
        known(value, Object.keys(spec.parts), at);
        const out = {};
        for (const [key, part] of Object.entries(spec.parts)) out[key] = property(part, value[key], types, `${at}.${key}`);
        return out;
      }
      case 'name': return value;
      default: throw new Error(`unknown type ${spec.type}`);
    }
  }

  function lets(value, types, at) {
    if (value === undefined) return [];
    if (!isObject(value)) { say(at, 'needs to be an object of names and expressions'); return []; }
    const entries = Object.entries(value);
    if (entries.length > LIMITS.lets) say(at, `can hold ${LIMITS.lets} names at most`);
    const out = [];
    for (const [name, src] of entries) {
      const where = `${at}.${name}`;
      if (!NAME.test(name)) { say(where, 'needs a name of letters and numbers that starts with a small letter'); continue; }
      if (RESERVED.has(name)) { say(where, `can't be called "${name}", because that name already means something`); continue; }
      if (Object.hasOwn(controls, name)) { say(where, `has the same name as a control`); continue; }
      try {
        const node = compile(src, types);
        mark(node.names);
        types.set(name, node.type);
        out.push([name, node.run]);
      } catch (error) {
        if (!(error instanceof ExprError)) throw error;
        say(where, `${error.message}   (in: ${String(src).slice(0, 80)})`);
        types.set(name, 'number');
      }
    }
    return out;
  }

  function clipShape(value, types, at) {
    if (value === undefined) return null;
    if (!isObject(value) || !CLIP_SHAPES.includes(value.draw)) { say(at, `needs a shape: {"draw": ...} with ${list(CLIP_SHAPES)}`); return null; }
    const allowed = { ...DRAWS[value.draw].props };
    for (const key of ['fill', 'stroke', 'strokeWidth', 'cap', 'dash', 'dashGap', 'dashMove', 'trimStart', 'trimEnd']) delete allowed[key];
    for (const key of ['x', 'y', 'dx', 'dy', 'rotate', 'scale', 'scaleX', 'scaleY', 'skew']) allowed[key] = COMMON[key];
    known(value, ['draw', 'note', ...Object.keys(allowed)], at);
    const props = {};
    for (const [key, spec] of Object.entries(allowed)) {
      if (spec.required && value[key] === undefined) say(`${at}.${key}`, 'is missing');
      props[key] = property(spec, value[key], types, `${at}.${key}`);
    }
    return { draw: value.draw, props };
  }

  function layer(value, outer, depth, inGroup, at) {
    if (!isObject(value)) { say(at, 'needs to be a { } object'); return null; }
    if (++count > LIMITS.layers) { if (count === LIMITS.layers + 1) say('layers', `can be ${LIMITS.layers} at most, groups included`); return null; }
    if (!Object.hasOwn(DRAWS, value.draw)) {
      const hit = typeof value.draw === 'string' ? nearest(value.draw, Object.keys(DRAWS)) : null;
      say(`${at}.draw`, `needs to be one of ${list(Object.keys(DRAWS))}${hit ? `. Did you mean "${hit}"?` : ''}`);
      return null;
    }
    const spec = DRAWS[value.draw];
    known(value, ['draw', 'note', 'let', 'repeat', 'when', 'clip', ...(spec.layers ? ['layers'] : []), ...Object.keys(COMMON), ...Object.keys(spec.block || {}), ...Object.keys(spec.props)], at);

    const out = { draw: value.draw, at, props: {}, block: {} };
    const types = new Map(outer);
    if (value.repeat !== undefined) out.repeat = expression(value.repeat, 'number', outer, `${at}.repeat`);
    const isText = value.draw === 'text';
    if (isText) {
      uses.text = true;
      for (const name of [...Object.keys(PIECE_NAMES), ...(caption ? Object.keys(CAPTION_NAMES) : [])]) types.set(name, 'number');
      if (out.repeat && value.split && value.split !== 'none') say(`${at}.repeat`, 'can\'t be combined with "split". Put the text in a group and repeat the group');
    }
    out.lets = lets(value.let, types, `${at}.let`);
    if (value.when !== undefined) out.when = expression(value.when, 'number', types, `${at}.when`);
    out.clip = clipShape(value.clip, types, `${at}.clip`);

    for (const [target, specs] of [[out.block, spec.block || {}], [out.props, { ...COMMON, ...spec.props }]]) {
      for (const [key, s] of Object.entries(specs)) {
        if (s.required && value[key] === undefined) { say(`${at}.${key}`, 'is missing'); continue; }
        if (s.type === 'parts' && value[key] === undefined) continue;
        if (value.draw === 'grain' && key === 'blend' && value.blend === undefined) { target.blend = 'overlay'; continue; }
        const given = value[key] !== undefined;
        // Skip the common properties that aren't set, so that drawing stays quick.
        if (!given && s.type === 'number' && (s.fallback === 0 || s.fallback === 1) && Object.hasOwn(COMMON, key)) continue;
        target[key] = property(s, value[key], types, `${at}.${key}`);
      }
    }
    if (['text', 'box', 'circle', 'star', 'path'].includes(value.draw) && value.fill === undefined && value.stroke === undefined) say(at, 'needs a "fill" or a "stroke", or nobody will see it');
    if (value.blend === 'erase' && !inGroup) say(`${at}.blend`, 'can only be "erase" inside a group, where it cuts a hole in that group');
    if (value.draw === 'frame') {
      const want = json.kind === 'transition' ? ['from', 'to'] : json.kind === 'effect' ? ['clip'] : [];
      if (!want.length) say(`${at}.draw`, `can't be "frame" in a ${json.kind}; only effects and transitions get to redraw the video`);
      else if (!want.includes(value.of)) say(`${at}.of`, `needs to be ${want.map((q) => `"${q}"`).join(' or ')} in a ${json.kind}`);
      else uses.frames.add(value.of);
      out.props.placed = value.x !== undefined || value.y !== undefined;
    }
    if (spec.layers) {
      if (depth >= LIMITS.depth) say(at, `is a group inside too many groups (${LIMITS.depth} at most)`);
      else out.layers = layers(value.layers, types, depth + 1, true, `${at}.layers`);
      out.isolated = Array.isArray(value.layers) && value.layers.some((l) => l?.blend === 'erase');
    }
    return out;
  }

  function layers(value, types, depth, inGroup, at) {
    if (!Array.isArray(value) || !value.length) { say(at, 'needs a list with at least one layer'); return []; }
    return value.map((l, k) => layer(l, types, depth, inGroup, `${at}[${k}]`)).filter(Boolean);
  }

  const topLets = lets(json.let, types, 'let');
  const compiled = layers(json.layers, types, 0, false, 'layers');

  if (json.kind === 'transition' && uses.frames.size < 2 && !problems.length) say('layers', 'need to draw both "from" and "to", or the clips won\'t join');
  if (json.kind === 'effect' && !uses.frames.has('clip') && !problems.length) say('layers', 'need a {"draw": "frame", "of": "clip"} layer, or the video disappears');
  if (caption && !JSON.stringify(json.layers ?? '').includes('{caption}') && !problems.length) say('layers', 'need a text layer with "text": "{caption}"');
  if (!uses.time && !problems.length) say('layers', 'don\'t move. Use t, p, enter() or leave() somewhere');
  for (const name of Object.keys(controls)) if (!uses.controls.has(name) && !problems.length) say(`controls.${name}`, 'isn\'t used by any layer');

  if (problems.length) return done();
  return {
    problems,
    spice: {
      name: json.name, kind: json.kind, by: json.by, about: json.about, seconds: json.seconds, tags: json.tags,
      after: json.after, demo: json.demo || {}, controls, page, lets: topLets, layers: compiled,
    },
  };
}

/** Turns values from a person or an agent into safe ones. Says what it couldn't use. */
export function readControls(spice, given = {}) {
  const values = {};
  const problems = [];
  for (const key of Object.keys(given)) {
    if (Object.hasOwn(spice.controls, key)) continue;
    const hit = nearest(key, Object.keys(spice.controls));
    problems.push(`"${spice.name}" has no control "${key}"${hit ? `. Did you mean "${hit}"?` : `. It has: ${Object.keys(spice.controls).join(', ') || 'none'}`}`);
  }
  for (const [name, c] of Object.entries(spice.controls)) {
    let v = given[name] ?? c.default;
    if (c.type === 'text') v = String(v).slice(0, LIMITS.text);
    else if (c.type === 'number') {
      v = Number(v);
      if (!Number.isFinite(v)) { problems.push(`"${name}" needs a number from ${c.min} to ${c.max}`); v = c.default; }
      if (v < c.min || v > c.max) { problems.push(`"${name}" goes from ${c.min} to ${c.max}`); v = Math.min(c.max, Math.max(c.min, v)); }
    } else if (c.type === 'color') {
      if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) { problems.push(`"${name}" needs a colour like #ffcc00`); v = c.default; }
    } else if (!Object.hasOwn(FONTS, v)) { problems.push(`"${name}" needs one of the fonts: ${Object.keys(FONTS).join(', ')}`); v = c.default; }
    values[name] = v;
  }
  return { values, problems };
}
