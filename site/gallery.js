import { KINDS } from './engine/spec.js';
import { calm, el, getSpice, loadShelf, Player, watch } from './player.js';
import { drawReel, REEL_SPICES } from './reel.js';

const SHAPES = { square: ['Square', [1, 1]], tall: ['Tall', [9, 16]], wide: ['Wide', [16, 9]] };
const params = new URLSearchParams(location.search);
const state = { kind: params.get('kind') in KINDS ? params.get('kind') : '', shape: 'square', words: params.get('q') || '' };

const shelf = await loadShelf();
const grid = document.getElementById('grid');
const pixels = (width) => Math.round(width * Math.min(devicePixelRatio || 1, 1.5));

// The film at the top.
const reel = document.getElementById('reel');
REEL_SPICES.forEach(getSpice);
const film = new Player(reel, true, { shape: [9, 16], width: pixels(reel.clientWidth || 300) });
film.draw = drawReel;
if (calm.matches) film.time = 1.6;
watch(film);
reel.addEventListener('click', () => film.set({ playing: !film.playing }));

const jars = shelf.map(({ id, json }) => {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const jar = el('a', { class: 'jar', href: `s/${id}/`, 'data-kind': json.kind },
    el('span', { class: 'lid' }),
    el('span', { class: 'glass' }, canvas),
    el('span', { class: 'label' }, el('strong', { text: json.name }), el('span', { text: `${KINDS[json.kind].label.replace(/s$/, '')} by @${json.by}` })));
  return { id, json, jar, canvas, player: null, text: [json.name, json.about, json.kind, json.by, ...json.tags].join(' ').toLowerCase() };
});
grid.append(...jars.map((j) => j.jar));

// A jar is only filled when somebody scrolls near it.
const near = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const j = jars.find((q) => q.jar === entry.target);
    if (entry.isIntersecting && !j.player) fill(j);
    if (j.player) j.player.set({ visible: entry.isIntersecting });
  }
}, { rootMargin: '200px' });
jars.forEach((j) => near.observe(j.jar));

function fill(j) {
  const spice = getSpice(j.id);
  j.player = new Player(j.canvas, spice, { shape: SHAPES[state.shape][1], width: pixels(j.canvas.clientWidth || 260) });
  j.player.time = spice.seconds * 0.45;
  if (calm.matches) {
    j.jar.addEventListener('pointerenter', () => j.player.set({ playing: true }));
    j.jar.addEventListener('pointerleave', () => j.player.set({ playing: false }));
  }
}

function chips(id, entries, key) {
  document.getElementById(id).append(...entries.map(([value, label]) => el('button', {
    type: 'button', 'data-value': value, 'aria-pressed': String(state[key] === value), text: label,
    onclick(event) {
      state[key] = value;
      for (const b of event.target.parentElement.children) b.setAttribute('aria-pressed', String(b === event.target));
      update(key === 'shape');
    },
  })));
}

function update(reshape) {
  if (reshape) {
    grid.dataset.shape = state.shape;
    for (const j of jars) j.player?.resize(SHAPES[state.shape][1], pixels(j.canvas.clientWidth || 260));
  }
  const words = state.words.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const j of jars) {
    const hit = (!state.kind || j.json.kind === state.kind) && words.every((q) => j.text.includes(q));
    j.jar.hidden = !hit;
    if (hit) shown++;
  }
  const makers = new Set(jars.map((j) => j.json.by)).size;
  document.getElementById('count').textContent = shown === jars.length
    ? `${shown} on the shelf, made by ${makers === 1 ? 'one person' : `${makers} people`} so far`
    : shown ? `${shown} of ${jars.length}` : 'Nothing like that yet. That makes it a good one to add.';
}

chips('kinds', [['', 'All'], ...Object.entries(KINDS).map(([k, v]) => [k, v.label])], 'kind');
chips('shapes', Object.entries(SHAPES).map(([k, [label]]) => [k, label]), 'shape');
const search = document.getElementById('search');
search.value = state.words;
search.addEventListener('input', () => { state.words = search.value; update(false); });
update(true);
