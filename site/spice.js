import { demoLength } from './engine/demo.js';
import { KINDS } from './engine/spec.js';
import { calm, controlFields, copyButton, el, getSpice, loadShelf, Player, watch } from './player.js';

const id = document.body.dataset.spice;
const shelf = await loadShelf();
const { json } = shelf.find((s) => s.id === id);
const spice = getSpice(id);
const SHAPES = { tall: ['Tall', [9, 16], 540], square: ['Square', [1, 1], 720], wide: ['Wide', [16, 9], 960] };
const first = SHAPES[spice.demo.shape] ? spice.demo.shape : 'square';

const canvas = document.getElementById('stage');
const player = new Player(canvas, spice, { shape: SHAPES[first][1], width: SHAPES[first][2] });
watch(player);
if (calm.matches) player.time = demoLength(spice) * 0.5;

const play = document.getElementById('play');
const label = () => { play.textContent = player.playing ? 'Pause' : 'Play'; };
play.addEventListener('click', () => { player.set({ playing: !player.playing }); label(); });
label();
document.getElementById('shapes').append(...Object.entries(SHAPES).map(([key, [text, shape, width]]) => el('button', {
  type: 'button', 'aria-pressed': String(key === first), text,
  onclick(event) {
    for (const b of event.target.parentElement.children) b.setAttribute('aria-pressed', String(b === event.target));
    player.resize(shape, width);
  },
})));

const overlaid = ['title', 'overlay'].includes(spice.kind);
let values = {};
const quote = (v) => `"${String(v).replace(/(["\\$`])/g, '\\$1')}"`;
function command() {
  const changed = Object.entries(values).filter(([k, v]) => v !== spice.controls[k].default);
  if (overlaid) return `npx github:matrixlolz/clipspice make ${id}${changed.map(([k, v]) => ` \\\n  --with ${k}=${quote(v)}`).join('')} \\\n  -o ${id}.mov`;
  const it = { use: id, ...(changed.length ? { with: Object.fromEntries(changed) } : {}) };
  const line = JSON.stringify(it).replace(/([:,])"/g, '$1 "').replace(/":(?! )/g, '": ');
  return {
    caption: `"layers": [${line}]`, transition: `"clips": [\n  { "src": "one.mp4" },\n  { "src": "two.mp4", "join": ${line} }\n]`,
    effect: `"clips": [{ "src": "one.mp4", "effects": [${line}] }]`, backdrop: `"clips": [${line.replace(/}$/, ', "seconds": 5}')}]`,
  }[spice.kind];
}
function prompt() {
  const changed = Object.entries(values).filter(([k, v]) => v !== spice.controls[k].default).map(([k, v]) => `${k} "${v}"`);
  return `Use the ClipSpice ${spice.kind} "${id}"${changed.length ? ` with ${changed.join(', ')}` : ''} in my video. ClipSpice is at https://github.com/matrixlolz/clipspice, and its README says how to run it.`;
}
const code = document.getElementById('command');
const { fields } = controlFields(spice, (now) => { values = now; player.set({ controls: now }); code.textContent = command(); });
if (fields.length) document.getElementById('controls').append(el('h2', { text: 'Make it yours' }), ...fields);
code.textContent = command();
document.getElementById('copies').append(copyButton(overlaid ? 'Copy command' : 'Copy for your edit file', command), copyButton('Copy a request for your AI', prompt));
document.getElementById('source').textContent = JSON.stringify(json, null, 2);

const more = shelf.filter((s) => s.id !== id && s.json.kind === json.kind).slice(0, 8);
document.getElementById('more-title').textContent = `More ${KINDS[json.kind].label.toLowerCase()}`;
document.getElementById('more').append(...more.map((s) => {
  const small = el('canvas', { 'aria-hidden': 'true' });
  const jar = el('a', { class: 'jar', href: `../${s.id}/`, 'data-kind': s.json.kind }, el('span', { class: 'lid' }), el('span', { class: 'glass' }, small),
    el('span', { class: 'label' }, el('strong', { text: s.json.name }), el('span', { text: `by @${s.json.by}` })));
  const its = getSpice(s.id);
  const p = new Player(small, its, { width: 300 });
  p.time = its.seconds * 0.45;
  watch(p);
  return jar;
}));
