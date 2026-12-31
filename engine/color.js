// Colours are plain arrays: [red 0-255, green 0-255, blue 0-255, alpha 0-1].

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function parseHex(hex) {
  let s = hex.slice(1);
  if (s.length === 3 || s.length === 4) s = [...s].map((c) => c + c).join('');
  if (s.length !== 6 && s.length !== 8) return null;
  const at = (i) => parseInt(s.slice(i, i + 2), 16);
  return [at(0), at(2), at(4), s.length === 8 ? at(6) / 255 : 1];
}

export function hsl(h, s, l) {
  h = (((h % 360) + 360) % 360) / 60;
  s = clamp(s, 0, 100) / 100;
  l = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255, 1];
}

export const mixColors = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function css(color) {
  const n = (v) => Math.round(clamp(Number.isFinite(v) ? v : 0, 0, 255));
  const a = clamp(Number.isFinite(color[3]) ? color[3] : 1, 0, 1);
  return `rgba(${n(color[0])},${n(color[1])},${n(color[2])},${Math.round(a * 1000) / 1000})`;
}
