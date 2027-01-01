// How much of one spice is already in another, from 0 to 1. Colours, notes and
// spaces don't count, so a recoloured copy still looks like a copy.

const fingerprint = (json) => {
  const parts = new Set();
  const walk = (v, key) => {
    if (Array.isArray(v)) v.forEach((q) => walk(q, key));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, q]) => k !== 'note' && walk(q, `${key}.${k}`));
    else parts.add(`${key}=${String(v).replace(/\s/g, '').replace(/#[0-9a-f]{3,8}/gi, '#')}`);
  };
  walk(json.layers, '');
  walk(json.let ?? {}, 'let');
  return parts;
};
const compare = (a, b, size) => {
  const [x, y] = [fingerprint(a), fingerprint(b)];
  let both = 0;
  for (const q of x) if (y.has(q)) both++;
  return both / Math.max(1, size(x.size, y.size));
};
export const likeness = (a, b) => compare(a, b, Math.min);

/** True while a new spice still does what its starter did. Adding to it is fine. */
export const isStillStarter = (json, start) => compare(json, start, Math.max) > 0.85;
