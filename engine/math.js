// The functions that a spice may call. Everything here is pure: the same input
// always gives the same output, so every frame can be drawn on its own.

import { hsl, mixColors } from './color.js';

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ramp = (x, a, b) => (a === b ? (x >= b ? 1 : 0) : clamp((x - a) / (b - a), 0, 1));

// Repeatable "random" number from 0 to 1.
export function rand(a, b = 0, c = 0) {
  let h = 2166136261;
  for (const v of [a, b, c]) {
    h = Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 1540483477);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

// Smooth random curve from -1 to 1.
function noise(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const k = f * f * (3 - 2 * f);
  return (rand(i, seed, 7) * (1 - k) + rand(i + 1, seed, 7) * k) * 2 - 1;
}

// A negative number has no half power. Give 0 instead of "not a number".
export const power = (a, b) => { const v = a ** b; return Number.isNaN(v) ? 0 : v; };

const bounce = (k) => {
  if (k < 1 / 2.75) return 7.5625 * k * k;
  if (k < 2 / 2.75) return 7.5625 * (k -= 1.5 / 2.75) * k + 0.75;
  if (k < 2.5 / 2.75) return 7.5625 * (k -= 2.25 / 2.75) * k + 0.9375;
  return 7.5625 * (k -= 2.625 / 2.75) * k + 0.984375;
};

// Easing curves. Each takes 0 to 1 and gives 0 to 1 (some overshoot on the way).
const easeIn = {
  Sine: (k) => 1 - Math.cos((k * Math.PI) / 2),
  Quad: (k) => k * k,
  Cubic: (k) => k * k * k,
  Quart: (k) => k ** 4,
  Expo: (k) => (k <= 0 ? 0 : 2 ** (10 * k - 10)),
  Circ: (k) => 1 - Math.sqrt(1 - k * k),
  Back: (k) => 2.70158 * k * k * k - 1.70158 * k * k,
  Elastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : -(2 ** (10 * k - 10)) * Math.sin(((k * 10 - 10.75) * 2 * Math.PI) / 3)),
  Bounce: (k) => 1 - bounce(1 - k),
};

export const eases = {};
for (const [name, fn] of Object.entries(easeIn)) {
  eases[`in${name}`] = (k) => fn(clamp(k, 0, 1));
  eases[`out${name}`] = (k) => 1 - fn(1 - clamp(k, 0, 1));
  eases[`inOut${name}`] = (k) => {
    k = clamp(k, 0, 1);
    return k < 0.5 ? fn(k * 2) / 2 : 1 - fn(2 - k * 2) / 2;
  };
}

const num = (min, max = min) => ({ args: Array(max).fill('number'), min, gives: 'number' });
const f = (shape, run, help) => ({ ...shape, run, help });

// name -> { args, min, gives, run(...values), help }
export const functions = {
  sin: f(num(1), Math.sin, 'sine, in radians'),
  cos: f(num(1), Math.cos, 'cosine, in radians'),
  tan: f(num(1), Math.tan, 'tangent, in radians'),
  atan2: f(num(2), Math.atan2, 'angle of (y, x), in radians'),
  abs: f(num(1), Math.abs, 'distance from zero'),
  sign: f(num(1), Math.sign, '-1, 0 or 1'),
  floor: f(num(1), Math.floor, 'round down'),
  ceil: f(num(1), Math.ceil, 'round up'),
  round: f(num(1), Math.round, 'round to the nearest whole number'),
  fract: f(num(1), (x) => x - Math.floor(x), 'the part after the decimal point'),
  sqrt: f(num(1), (x) => Math.sqrt(Math.max(0, x)), 'square root'),
  pow: f(num(2), power, 'a to the power b'),
  exp: f(num(1), Math.exp, 'e to the power x'),
  log: f(num(1), (x) => Math.log(Math.max(1e-9, x)), 'natural logarithm'),
  mod: f(num(2), (a, b) => (b === 0 ? 0 : ((a % b) + b) % b), 'remainder, never negative'),
  min: f(num(2, 4), (...v) => Math.min(...v), 'smallest value'),
  max: f(num(2, 4), (...v) => Math.max(...v), 'largest value'),
  hypot: f(num(2), Math.hypot, 'length of (x, y)'),
  clamp: f(num(1, 3), (x, a = 0, b = 1) => clamp(x, a, b), 'keep x between a and b (0 and 1 if you leave them out)'),
  ramp: f(num(3), ramp, 'goes from 0 to 1 while x goes from a to b'),
  step: f(num(2), (edge, x) => (x >= edge ? 1 : 0), '0 before the edge, 1 after it'),
  smooth: f(num(3), (x, a, b) => { const k = ramp(x, a, b); return k * k * (3 - 2 * k); }, 'like ramp, with a soft start and end'),
  wave: f(num(1), (x) => Math.sin(x * 2 * Math.PI), 'one full up and down for each 1 that x moves'),
  tri: f(num(1), (x) => 1 - 4 * Math.abs(x - Math.floor(x) - 0.5) , 'like wave, with straight lines'),
  rand: f(num(1, 3), rand, 'repeatable random number from 0 to 1 for this seed'),
  noise: f(num(1, 2), noise, 'smooth random curve from -1 to 1'),
  spring: f(num(1, 2), (k, bounces = 3) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(bounces * 2 * Math.PI * k) * (1 - k)), 'arrives and wobbles, like a spring'),
  mix: { args: ['any', 'any', 'number'], min: 3, gives: 'any', run: (a, b, k) => (Array.isArray(a) ? mixColors(a, b, clamp(k, 0, 1)) : a + (b - a) * k), help: 'a when k is 0, b when k is 1; works on numbers and colours' },
  rgb: { args: ['number', 'number', 'number'], min: 3, gives: 'color', run: (r, g, b) => [r, g, b, 1], help: 'colour from red, green, blue (0 to 255)' },
  hsl: { args: ['number', 'number', 'number'], min: 3, gives: 'color', run: hsl, help: 'colour from hue (0 to 360), saturation and lightness (0 to 100)' },
  fade: { args: ['color', 'number'], min: 2, gives: 'color', run: (c, a) => [c[0], c[1], c[2], c[3] * clamp(a, 0, 1)], help: 'the same colour, more see-through' },
  fixed: { args: ['number', 'number'], min: 2, gives: 'text', run: (x, n) => x.toFixed(clamp(Math.round(n), 0, 4)), help: 'number as text with n decimals' },
  comma: { args: ['number'], min: 1, gives: 'text', run: (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), help: 'whole number as text, like 12,500' },
  clock: { args: ['number'], min: 1, gives: 'text', run: (x) => { const s = Math.max(0, Math.floor(x)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, help: 'seconds as text, like 01:30' },
};
for (const [name, run] of Object.entries(eases)) functions[name] = f(num(1), run, 'easing curve, 0 to 1');

// These two read the clock, so the compiler hands them t and d.
export const timed = {
  enter: { args: ['number', 'number'], min: 1, gives: 'number', run: (t, d, dur, delay = 0) => ramp(t, delay, delay + dur), help: 'enter(seconds, delay): goes from 0 to 1 at the start' },
  leave: { args: ['number', 'number'], min: 1, gives: 'number', run: (t, d, dur, early = 0) => ramp(t, d - early - dur, d - early), help: 'leave(seconds, early): goes from 0 to 1 at the end' },
};
