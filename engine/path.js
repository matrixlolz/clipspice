// Shapes as lists of points, and a small reader for SVG paths.

const NUMBERS = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };

/** Reads an SVG path. Gives absolute commands, or throws with a plain reason. */
export function parsePath(src) {
  if (typeof src !== 'string') throw new Error('needs an SVG path in quotes');
  if (src.length > 3000) throw new Error('is longer than 3000 characters; try a simpler shape');
  const tokens = src.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || [];
  if (src.replace(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?|[\s,+]/g, '')) throw new Error('has characters that don\'t belong in a path');
  const out = [];
  let [x, y, sx, sy] = [0, 0, 0, 0];
  let k = 0;
  let cmd = null;
  while (k < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[k])) cmd = tokens[k++];
    else if (cmd === null) throw new Error('has to start with M');
    const up = cmd.toUpperCase();
    if (!(up in NUMBERS)) throw new Error(`uses "${cmd}"; only M L H V C Q Z work here`);
    if (!out.length && up !== 'M') throw new Error('has to start with M');
    const count = NUMBERS[up];
    const v = tokens.slice(k, k + count).map(Number);
    if (v.length < count || v.some((q) => !Number.isFinite(q))) throw new Error(`has too few numbers after "${cmd}"`);
    k += count;
    const rel = cmd !== up;
    const abs = (arr) => arr.map((q, i) => (rel ? q + (i % 2 ? y : x) : q));
    if (up === 'Z') {
      out.push(['Z']);
      [x, y] = [sx, sy];
      cmd = null;
      continue;
    }
    if (up === 'H') { x = rel ? x + v[0] : v[0]; out.push(['L', x, y]); }
    else if (up === 'V') { y = rel ? y + v[0] : v[0]; out.push(['L', x, y]); }
    else {
      const a = abs(v);
      out.push([up, ...a]);
      [x, y] = a.slice(-2);
      if (up === 'M') { [sx, sy] = [x, y]; cmd = rel ? 'l' : 'L'; }
    }
  }
  if (!out.length) throw new Error('is empty');
  return out;
}

/** Turns path commands into lists of points. */
export function flatten(commands) {
  const lines = [];
  let line = null;
  let [x, y] = [0, 0];
  const curve = (at) => {
    for (let s = 1; s <= 20; s++) line.push(at(s / 20));
  };
  for (const [cmd, ...v] of commands) {
    if (cmd === 'M') lines.push((line = [[v[0], v[1]]]));
    else if (!line) continue;
    else if (cmd === 'L') line.push([v[0], v[1]]);
    else if (cmd === 'C') {
      const [x0, y0] = [x, y];
      curve((k) => { const q = 1 - k; return [q * q * q * x0 + 3 * q * q * k * v[0] + 3 * q * k * k * v[2] + k * k * k * v[4], q * q * q * y0 + 3 * q * q * k * v[1] + 3 * q * k * k * v[3] + k * k * k * v[5]]; });
    } else if (cmd === 'Q') {
      const [x0, y0] = [x, y];
      curve((k) => { const q = 1 - k; return [q * q * x0 + 2 * q * k * v[0] + k * k * v[2], q * q * y0 + 2 * q * k * v[1] + k * k * v[3]]; });
    } else if (cmd === 'Z') {
      line.push([...line[0]]);
      [x, y] = line[0];
      lines.push((line = [[x, y]]));
      continue;
    }
    [x, y] = v.slice(-2);
  }
  return lines.filter((l) => l.length > 1);
}

export function boxPoints(w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const [a, b] = [w / 2, h / 2];
  if (r === 0) return [[[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]]];
  const pts = [];
  const corner = (cx, cy, from) => {
    for (let s = 0; s <= 8; s++) { const q = from + (s / 8) * (Math.PI / 2); pts.push([cx + Math.cos(q) * r, cy + Math.sin(q) * r]); }
  };
  corner(a - r, -b + r, -Math.PI / 2);
  corner(a - r, b - r, 0);
  corner(-a + r, b - r, Math.PI / 2);
  corner(-a + r, -b + r, Math.PI);
  pts.push([...pts[0]]);
  return [pts];
}

export function circlePoints(rx, ry) {
  const pts = [];
  for (let s = 0; s <= 72; s++) { const q = (s / 72) * 2 * Math.PI - Math.PI / 2; pts.push([Math.cos(q) * rx, Math.sin(q) * ry]); }
  return [pts];
}

export function starPoints(points, radius, inner) {
  const count = Math.max(3, Math.min(60, Math.round(points)));
  const pts = [];
  const steps = inner === null ? count : count * 2;
  for (let s = 0; s <= steps; s++) {
    const q = (s / steps) * 2 * Math.PI - Math.PI / 2;
    const r = inner !== null && s % 2 ? inner : radius;
    pts.push([Math.cos(q) * r, Math.sin(q) * r]);
  }
  return [pts];
}

/** Keeps only the part of the lines between two places, each 0 to 1. */
export function trim(lines, from, to) {
  from = Math.max(0, Math.min(1, from));
  to = Math.max(0, Math.min(1, to));
  if (from <= 0 && to >= 1) return lines;
  if (to <= from) return [];
  const long = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let total = 0;
  for (const l of lines) for (let k = 1; k < l.length; k++) total += long(l[k - 1], l[k]);
  const [start, end] = [from * total, to * total];
  const out = [];
  let at = 0;
  for (const l of lines) {
    let part = null;
    for (let k = 1; k < l.length; k++) {
      const [a, b] = [l[k - 1], l[k]];
      const size = long(a, b);
      const next = at + size;
      if (next > start && at < end && size > 0) {
        const cut = (q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
        const s = Math.max(0, (start - at) / size);
        const e = Math.min(1, (end - at) / size);
        if (!part) out.push((part = [cut(s)]));
        part.push(cut(e));
      }
      at = next;
    }
  }
  return out;
}

export function trace(ctx, lines, open = false) {
  ctx.beginPath();
  for (const l of lines) {
    const closed = !open && l.length > 2 && Math.abs(l[0][0] - l[l.length - 1][0]) < 1e-6 && Math.abs(l[0][1] - l[l.length - 1][1]) < 1e-6;
    ctx.moveTo(l[0][0], l[0][1]);
    for (let k = 1; k < l.length - (closed ? 1 : 0); k++) ctx.lineTo(l[k][0], l[k][1]);
    if (closed) ctx.closePath();
  }
}
