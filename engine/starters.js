// The first version of a new spice: small, complete and easy to change.

const layers = {
  title: [{ draw: 'text', text: '{title}', font: 'Poppins Black', size: '16*u', split: 'word', let: { k: 'outBack(enter(0.4, i*0.1))' }, dy: '(1-k)*10*u', opacity: 'enter(0.2, i*0.1) * (1-leave(0.3))', fill: 'color' }],
  caption: [{ draw: 'text', text: '{caption}', font: 'Poppins Black', size: '11*u', y: 'h*0.7', lines: 2, split: 'word', gap: '1*u', scale: '1 + 0.1*on', fill: 'on ? color : #ffffff', stroke: '#111111', strokeWidth: '1.2*u' }],
  transition: [{ draw: 'frame', of: 'from', dx: '-inOutCubic(p)*w' }, { draw: 'frame', of: 'to', dx: '(1-inOutCubic(p))*w' }],
  overlay: [{ draw: 'star', radius: '14*u*outBack(enter(0.4))', inner: '6*u*outBack(enter(0.4))', rotate: 't*40', opacity: '1-leave(0.3)', fill: 'color' }],
  effect: [{ draw: 'frame', of: 'clip', scale: '1.05 + 0.05*wave(t/2)', edges: 'mirror' }],
  backdrop: [{ draw: 'box', width: 'w', height: 'h', fill: 'color' }, { draw: 'circle', repeat: 12, x: 'rand(i, 1)*w', y: 'fract(rand(i, 2) - p)*(h+20*u) - 10*u', radius: '(2 + 6*rand(i, 3))*u', fill: '#ffffff', opacity: 0.25 }],
};
const seconds = { title: 3, caption: 3, transition: 0.8, overlay: 3, effect: 3, backdrop: 6 };

export function starter(kind, id) {
  const name = id.split('-').map((q) => q[0].toUpperCase() + q.slice(1)).join(' ').slice(0, 28);
  const controls = {};
  if (kind === 'title') controls.title = { type: 'text', default: 'Your words here', label: 'Words' };
  if (!['transition', 'effect'].includes(kind)) controls.color = { type: 'color', default: kind === 'backdrop' ? '#3b2fd6' : '#ffd23f', label: 'Colour' };
  return {
    name, kind, by: 'your-github-name', about: 'Say in one or two sentences what people will see.', seconds: seconds[kind], tags: ['new', 'change me'],
    demo: { backdrop: 'golden-hills', shape: kind === 'transition' || kind === 'effect' ? 'wide' : 'tall' },
    ...(Object.keys(controls).length ? { controls } : {}), layers: structuredClone(layers[kind]),
  };
}
