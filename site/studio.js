import { compileSpice } from './engine/compile.js';
import { demoLength } from './engine/demo.js';
import { isStillStarter, likeness } from './engine/likeness.js';
import { functions, timed } from './engine/math.js';
import { CAPTION_NAMES, COMMON, DRAWS, FONTS, KINDS, MEASURED, NAMES, PIECE_NAMES } from './engine/spec.js';
import { calm, controlFields, copyButton, el, loadFonts, loadShelf, onFonts, Player } from './player.js';
import { starter } from './engine/starters.js';
import { tidy } from './engine/tidy.js';

const $ = (id) => document.getElementById(id);
const DRAFT = 'clipspice-draft';
const REPO = 'https://github.com/matrixlolz/clipspice';
const SHAPES = { tall: ['Tall', [9, 16], 540], square: ['Square', [1, 1], 720], wide: ['Wide', [16, 9], 960] };

const shelf = await loadShelf();
const code = $('code');
const player = new Player($('stage'), null, { shape: SHAPES.square[1], width: SHAPES.square[2] });
let json = null;
let from = '';
let shape = '';
let controlsKey = '';

// Where the text comes from: a link, the last draft, or a fresh start.
$('from').append(
  el('optgroup', { label: 'Something new' }, Object.keys(KINDS).map((k) => el('option', { value: `new:${k}`, text: `A new ${k}` }))),
  ...Object.entries(KINDS).map(([kind, { label }]) => el('optgroup', { label }, shelf.filter((s) => s.json.kind === kind).map((s) => el('option', { value: s.id, text: s.json.name })))),
);
$('from').addEventListener('change', () => begin($('from').value));

function begin(value) {
  $('from').value = value;
  if (value.startsWith('new:')) {
    from = '';
    write(starter(value.slice(4), `my-${value.slice(4)}`));
    notice('Change anything. It moves while you type.');
    return;
  }
  const entry = shelf.find((s) => s.id === value);
  if (!entry) { begin('new:title'); return; }
  from = entry.id;
  const { name, kind, by, about, seconds, ...rest } = entry.json;
  write({ name: `${name} 2`.slice(0, 28), kind, by: 'your-github-name', about, seconds, after: entry.id, ...rest });
  notice(`This is a copy of ${name} by @${by}. Turn it into something of your own.`);
}
const notice = (text) => { $('notice').textContent = text; };
function write(value) { code.value = tidy(value); shape = ''; read(); }

const query = new URLSearchParams(location.search);
if (query.get('try')) {
  // Shows a file from a pull request. Only from GitHub, and it is only data.
  let url = null;
  try { url = new URL(query.get('try')); } catch { /* handled below */ }
  if (url?.protocol === 'https:' && url.host === 'raw.githubusercontent.com') {
    try {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error();
      code.value = (await answer.text()).slice(0, 20000);
      notice(`From ${url.pathname.split('/').slice(1, 3).join('/')}, not on the shelf yet.`);
      read();
    } catch { begin('new:title'); notice('That file couldn\'t be loaded from GitHub.'); }
  } else { begin('new:title'); notice('Only files from raw.githubusercontent.com can be opened here.'); }
} else if (query.get('from')) begin(query.get('from'));
else {
  let draft = null;
  try { draft = localStorage.getItem(DRAFT); } catch { /* private window */ }
  if (draft) { code.value = draft; notice('Your last draft. Pick something else above to start over.'); $('from').value = ''; read(); } else begin('new:title');
}

function read() {
  try { localStorage.setItem(DRAFT, code.value); } catch { /* private window */ }
  let problems;
  let spice = null;
  try {
    json = JSON.parse(code.value);
    ({ problems, spice } = compileSpice(json));
  } catch (error) {
    json = null;
    problems = [{ at: 'The text', says: `isn't complete JSON yet: ${where(error.message)}` }];
  }
  show($('problems'), problems, problems.length ? '' : 'This works. The full test runs on GitHub when you share it.');
  if (!spice) return;
  loadFonts(json);
  const wanted = spice.demo.shape || 'square';
  if (!shape) pickShape(wanted);
  const key = JSON.stringify(json.controls ?? {});
  if (key !== controlsKey) {
    controlsKey = key;
    const { fields } = controlFields(spice, (now) => player.set({ controls: now }));
    $('controls').replaceChildren(...fields);
    player.set({ controls: undefined });
  }
  if (!player.spice && calm.matches) player.time = demoLength(spice) * 0.5;
  player.set({ spice, playing: player.stopped ? false : player.playing });
}

function where(message) {
  const m = /position (\d+)/.exec(message);
  if (!m) return message;
  const before = code.value.slice(0, Number(m[1])).split('\n');
  return `look near line ${before.length}, letter ${before.at(-1).length + 1}. Often it is a comma that is missing or one too many.`;
}
function show(list, problems, good) {
  list.replaceChildren(...problems.slice(0, 12).map((p) => el('li', {}, el('b', { text: p.at }), ` ${p.says}`)), ...(good ? [el('li', { class: 'good', text: good })] : []));
}

let wait = 0;
code.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(read, 180); });
code.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.altKey) return;
  // Tab writes two spaces. Escape first, then Tab, moves on to the next button.
  if (code.dataset.leave) return;
  event.preventDefault();
  code.setRangeText('  ', code.selectionStart, code.selectionEnd, 'end');
});
code.addEventListener('keyup', (event) => { if (event.key === 'Escape') code.dataset.leave = '1'; else delete code.dataset.leave; });
$('tidy').addEventListener('click', () => { if (json) { code.value = tidy(json); read(); } });

// The picture.
const play = $('play');
const label = () => { play.textContent = player.playing ? 'Pause' : 'Play'; };
play.addEventListener('click', () => { player.stopped = player.playing; player.set({ playing: !player.playing }); label(); });
label();
const time = $('time');
time.addEventListener('input', () => { player.stopped = true; player.set({ playing: false, time: (time.value / 1000) * demoLength(player.spice) }); label(); });
player.onpaint = (t) => {
  const length = demoLength(player.spice);
  if (player.playing) time.value = ((t % length) / length) * 1000;
  $('clock').textContent = `${(t % length).toFixed(1)} s`;
};
player.onerror = (error) => { show($('problems'), [{ at: 'Drawing', says: error.message }]); label(); };
onFonts(() => player.forget());

function pickShape(key) {
  shape = key;
  for (const b of $('shapes').children) b.setAttribute('aria-pressed', String(b.dataset.value === key));
  player.resize(SHAPES[key][1], SHAPES[key][2]);
}
$('shapes').append(...Object.entries(SHAPES).map(([key, [text]]) => el('button', { type: 'button', 'data-value': key, 'aria-pressed': String(key === shape), text, onclick: () => pickShape(key) })));

// Sharing.
const dialog = $('dialog');
$('share').addEventListener('click', () => {
  if (!$('file').value && json?.name) $('file').value = String(json.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  judge();
  dialog.showModal();
});
$('close').addEventListener('click', () => dialog.close());
$('file').addEventListener('input', judge);
function judge() {
  const id = $('file').value.trim();
  const { problems } = json ? compileSpice(json) : { problems: [{ at: 'The text', says: 'isn\'t complete JSON yet' }] };
  const list = [...problems];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) list.push({ at: 'File name', says: 'needs small letters, numbers and single dashes' });
  else if (shelf.some((s) => s.id === id)) list.push({ at: 'File name', says: 'is already on the shelf' });
  if (json && !problems.length) {
    const twin = shelf.find((s) => s.json.kind === json.kind && likeness(json, s.json) > 0.85);
    if (twin) list.push({ at: 'layers', says: `are still nearly the same as ${twin.json.name}. Change what it does, not only its colours or words` });
  }
  if (json?.by === 'your-github-name') list.push({ at: 'by', says: 'needs your own GitHub name, so that people know who made it' });
  if (json && shelf.some((s) => s.json.name.toLowerCase() === String(json.name).toLowerCase())) list.push({ at: 'name', says: 'is already on the shelf' });
  if (json && /change me/.test(JSON.stringify(json.tags))) list.push({ at: 'tags', says: 'are still the ones from the start. Pick words that people would search for' });
  if (json && /^Say in one or two/.test(json.about)) list.push({ at: 'about', says: 'still has the text from the start' });
  if (json && KINDS[json.kind] && isStillStarter(json, starter(json.kind, 'x'))) list.push({ at: 'layers', says: 'still move like the ones from the start. Change what they do, not only the colours or words' });
  show($('blockers'), list, list.length ? '' : 'Ready to go.');
  const go = $('go');
  if (list.length) { go.removeAttribute('href'); go.setAttribute('aria-disabled', 'true'); go.style.opacity = 0.4; return; }
  const text = `${tidy(json)}\n`;
  const url = `${REPO}/new/main/spices/${json.kind}?${new URLSearchParams({ filename: `${id}.json`, value: text })}`;
  go.removeAttribute('aria-disabled');
  go.style.opacity = 1;
  if (url.length < 7800) go.href = url;
  else {
    go.href = `${REPO}/new/main/spices/${json.kind}?${new URLSearchParams({ filename: `${id}.json` })}`;
    if (!$('blockers').querySelector('button')) $('blockers').append(el('li', {}, 'Your file is too long to travel in a link. Copy it, then paste it on GitHub. ', copyButton('Copy file', () => `${tidy(json)}\n`)));
  }
}

// The words you can use, straight from the tables that the engine reads.
const table = (entries) => el('dl', { class: 'words' }, entries.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
$('words').append(
  el('p', { text: 'Every number can also be a little formula in quotes, such as "h/2 + wave(t)*5*u".' }),
  el('h3', { text: 'Names' }), table(Object.entries({ ...NAMES })),
  el('h3', { text: 'In split text' }), table(Object.entries(PIECE_NAMES)),
  el('h3', { text: 'In captions' }), table(Object.entries({ caption: 'the words of this page, as text: "{caption}"', ...CAPTION_NAMES })),
  el('h3', { text: 'After a text with "as": "title"' }), table(Object.entries(MEASURED).map(([k, v]) => [`title${k}`, v])),
  el('h3', { text: 'Things to draw' }), ...Object.entries(DRAWS).map(([k, d]) => el('details', {}, el('summary', { text: `${k}: ${d.help}` }), table(Object.entries({ ...d.block, ...d.props }).map(([q, s]) => [q, s.help || ''])))),
  el('details', {}, el('summary', { text: 'What every layer understands' }), table(Object.entries({ when: 'draw it only while this is more than 0', repeat: 'draw it this many times; i counts from 0', let: 'names for formulas you use more than once', clip: 'a shape to look through', ...Object.fromEntries(Object.entries(COMMON).map(([k, s]) => [k, s.help])) }))),
  el('details', {}, el('summary', { text: 'Functions' }), table(Object.entries({ ...timed, ...functions }).map(([k, f]) => [`${k}()`, f.help]))),
  el('details', {}, el('summary', { text: 'Fonts' }), table(Object.entries(FONTS).map(([k, f]) => [k, f.feel]))),
);
