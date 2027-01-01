// Blur and colour changes for browsers whose canvas has no "filter", which is
// every browser on an iPhone. It follows the same sums as the real one.

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export const hasFilter = (ctx) => typeof ctx.filter === 'string';

/** The same changes, written the way a canvas wants them. */
export function filterText({ blur, bright, contrast, saturate, hue }) {
  return [
    blur && `blur(${blur.toFixed(2)}px)`, bright !== 1 && `brightness(${bright.toFixed(3)})`, contrast !== 1 && `contrast(${contrast.toFixed(3)})`,
    saturate !== 1 && `saturate(${saturate.toFixed(3)})`, hue && `hue-rotate(${hue.toFixed(1)}deg)`,
  ].filter(Boolean).join(' ');
}

/**
 * How to draw something that gets blurred: how many times smaller, and how much
 * room around it. A wide blur looks the same on a small picture and is faster.
 */
export function planFor({ blur }) {
  let shrink = 1;
  while (blur / shrink > 2.5) shrink *= 2;
  return { shrink, room: Math.ceil(blur * 3) };
}

// A soft blur, across and then down. Every dot becomes the weighted middle of
// the ones around it. Colours count by how solid they are.
function soften(image, sigma) {
  const { width, height, data } = image;
  const reach = Math.ceil(sigma * 3);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, k) => Math.exp(-((k - reach) ** 2) / (2 * sigma * sigma)));
  const sum = weights.reduce((a, b) => a + b, 0);
  let from = new Float32Array(data.length);
  let to = new Float32Array(data.length);
  for (let k = 0; k < data.length; k += 4) {
    const a = data[k + 3];
    if (!a) continue;
    from[k] = (data[k] * a) / 255;
    from[k + 1] = (data[k + 1] * a) / 255;
    from[k + 2] = (data[k + 2] * a) / 255;
    from[k + 3] = a;
  }
  for (const [step, length, lineStep, lines] of [[4, width, 4 * width, height], [4 * width, height, 4, width]]) {
    for (let line = 0; line < lines; line++) {
      for (let at = 0; at < length; at++) {
        let [r, g, b, a] = [0, 0, 0, 0];
        const first = Math.max(0, at - reach);
        const last = Math.min(length - 1, at + reach);
        for (let q = first, k = line * lineStep + first * step; q <= last; q++, k += step) {
          if (!from[k + 3]) continue;
          const weight = weights[q - at + reach] / sum;
          r += from[k] * weight;
          g += from[k + 1] * weight;
          b += from[k + 2] * weight;
          a += from[k + 3] * weight;
        }
        const k = line * lineStep + at * step;
        to[k] = r;
        to[k + 1] = g;
        to[k + 2] = b;
        to[k + 3] = a;
      }
    }
    [from, to] = [to, from];
  }
  for (let k = 0; k < data.length; k += 4) {
    const a = from[k + 3];
    data[k] = a ? (from[k] * 255) / a : 0;
    data[k + 1] = a ? (from[k + 1] * 255) / a : 0;
    data[k + 2] = a ? (from[k + 2] * 255) / a : 0;
    data[k + 3] = a;
  }
}

function recolour({ data: q }, { bright, contrast, saturate, hue }) {
  // Brightness and contrast are the same for red, green and blue: one table.
  const table = new Float32Array(256);
  for (let v = 0; v < 256; v++) table[v] = clamp(clamp(v * bright) * contrast + 127.5 * (1 - contrast));
  // Saturation and hue mix the three: two tables of nine numbers.
  const mix = (c, s) => [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
  const steps = [];
  if (saturate !== 1) steps.push(mix(saturate, 0));
  if (hue) steps.push(mix(Math.cos((hue * Math.PI) / 180), Math.sin((hue * Math.PI) / 180)));
  const plain = Uint8ClampedArray.from(table);
  for (let k = 0; !steps.length && k < q.length; k += 4) {
    q[k] = plain[q[k]];
    q[k + 1] = plain[q[k + 1]];
    q[k + 2] = plain[q[k + 2]];
  }
  steps.forEach(([a, b, c, d, e, f, g, h, i], step) => {
    const from = step ? null : table;
    for (let k = 0; k < q.length; k += 4) {
      const x = q[k];
      const y = q[k + 1];
      const z = q[k + 2];
      const red = from ? from[x] : x;
      const green = from ? from[y] : y;
      const blue = from ? from[z] : z;
      q[k] = a * red + b * green + c * blue;
      q[k + 1] = d * red + e * green + f * blue;
      q[k + 2] = g * red + h * green + i * blue;
    }
  });
}

/** Changes the picture on a canvas in place. "shrink" says how much smaller than life it is. */
export function applyFilter(canvas, filter, shrink = 1) {
  const ctx = canvas.getContext('2d');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // Drawing it small and then large again is already a little blur.
  if (filter.blur) soften(image, Math.sqrt(Math.max(0.01, (filter.blur / shrink) ** 2 - (shrink > 1 ? 0.25 : 0))));
  if (filter.bright !== 1 || filter.contrast !== 1 || filter.saturate !== 1 || filter.hue) recolour(image, filter);
  ctx.putImageData(image, 0, 0);
}
