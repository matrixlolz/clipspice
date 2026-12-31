// What a spice file may contain. The checker, the compiler and the reference
// in docs/FORMAT.md all read these tables, so there is one place to change.

export const KINDS = {
  title: { label: 'Titles', about: 'Animated words that sit on top of a video.' },
  caption: { label: 'Captions', about: 'Subtitles that follow the voice, word by word.' },
  transition: { label: 'Transitions', about: 'The way one clip turns into the next.' },
  overlay: { label: 'Overlays', about: 'Stickers, counters, name tags and other things on top of a video.' },
  effect: { label: 'Effects', about: 'Changes to the clip itself: shakes, zooms, looks.' },
  backdrop: { label: 'Backdrops', about: 'Moving backgrounds, drawn from nothing.' },
};

export const FONTS = {
  Anton: { file: 'anton', feel: 'tall, heavy, loud' },
  'Archivo Black': { file: 'archivo-black', feel: 'wide, heavy, modern' },
  Bangers: { file: 'bangers', feel: 'comic book' },
  'Bebas Neue': { file: 'bebas-neue', feel: 'tall, clean, poster' },
  Bungee: { file: 'bungee', feel: 'chunky signboard' },
  'DM Serif': { file: 'dm-serif', feel: 'elegant, magazine' },
  Monoton: { file: 'monoton', feel: 'neon tubes' },
  Pacifico: { file: 'pacifico', feel: 'brush script' },
  'Permanent Marker': { file: 'permanent-marker', feel: 'felt pen' },
  Poppins: { file: 'poppins', feel: 'friendly, clear, also Hindi' },
  'Poppins Bold': { file: 'poppins-bold', feel: 'friendly, strong, also Hindi' },
  'Poppins Black': { file: 'poppins-black', feel: 'friendly, very heavy, also Hindi' },
  'Press Start 2P': { file: 'press-start-2p', feel: 'old video game' },
  'Space Mono': { file: 'space-mono', feel: 'typewriter, code' },
};

export const BLENDS = {
  normal: 'source-over',
  add: 'lighter',
  screen: 'screen',
  multiply: 'multiply',
  overlay: 'overlay',
  lighten: 'lighten',
  darken: 'darken',
  difference: 'difference',
  'soft-light': 'soft-light',
  'hard-light': 'hard-light',
  dodge: 'color-dodge',
  erase: 'destination-out',
};

// Limits that keep every spice quick to draw and quick to review.
export const LIMITS = {
  layers: 40, // layers in a file, groups included
  depth: 4, // groups inside groups
  repeat: 300, // copies of one layer
  lets: 24, // names in one "let"
  drawn: 2500, // things drawn in one frame
  steps: 12000, // copies looked at in one frame, drawn or not
  bytes: 12000, // size of the file
  seconds: 12, // length of the demo
  controls: 10,
  text: 280, // letters in one text
};

const N = (fallback, help) => ({ type: 'number', fallback, help });
const one = (options, fallback, help) => ({ type: 'one', options, fallback, help });

// Properties that every layer understands.
export const COMMON = {
  x: N('w/2', 'where it is, from the left edge'),
  y: N('h/2', 'where it is, from the top edge'),
  dx: N(0, 'push it right by this much'),
  dy: N(0, 'push it down by this much'),
  rotate: N(0, 'turn, in degrees'),
  scale: N(1, 'size, 1 is normal'),
  scaleX: N(1, 'width only'),
  scaleY: N(1, 'height only'),
  skew: N(0, 'lean, in degrees'),
  opacity: N(1, '0 is invisible, 1 is solid'),
  blend: one(Object.keys(BLENDS), 'normal', 'how it mixes with what is below'),
  blur: N(0, 'softness, in pixels, so use u'),
  bright: N(1, 'brightness, 1 is normal'),
  contrast: N(1, 'contrast, 1 is normal'),
  saturate: N(1, 'colour strength, 0 is black and white'),
  hue: N(0, 'shift all colours, in degrees'),
  glow: { type: 'parts', parts: { color: { type: 'color', fallback: '#fff' }, size: N('4*u', ''), strength: N(1, '') }, help: 'light around it' },
  shadow: { type: 'parts', parts: { color: { type: 'color', fallback: '#000' }, x: N(0, ''), y: N('0.6*u', ''), blur: N('1.5*u', '') }, help: 'shadow under it' },
};

const PAINT = {
  fill: { type: 'paint', help: 'colour or gradient inside' },
  stroke: { type: 'paint', help: 'colour or gradient of the outline' },
  strokeWidth: N('0.5*u', 'thickness of the outline'),
};
const LINE = {
  cap: one(['round', 'flat'], 'round', 'ends of a line'),
  dash: N(0, 'length of each dash, 0 for a solid line'),
  dashGap: N(0, 'space between dashes (same as dash if left out)'),
  dashMove: N(0, 'slides the dashes along the line'),
  trimStart: N(0, 'draw the outline from here (0 to 1)'),
  trimEnd: N(1, 'draw the outline up to here (0 to 1)'),
};

export const DRAWS = {
  text: {
    help: 'Words. Split them to move each word or letter on its own.',
    // "block" properties are worked out once for the whole text, the others for each piece.
    block: {
      text: { type: 'text', required: true, help: 'the words; {name} puts in a control' },
      font: { type: 'font', fallback: 'Poppins Black', help: 'one of the fonts, or a font control' },
      size: N('10*u', 'letter size'),
      width: N('0.86*w', 'widest a line may get before it wraps'),
      height: N('0.8*h', 'tallest the whole text may get before it shrinks'),
      lines: N(3, 'most lines before the text shrinks to fit'),
      lineHeight: N(1.1, 'distance between lines, 1 is tight'),
      spacing: N(0, 'extra space between letters'),
      gap: N(0, 'extra space between words, if the text is split by word or letter'),
      align: one(['center', 'left', 'right'], 'center', 'which side x points at'),
      valign: one(['middle', 'top', 'bottom'], 'middle', 'which side y points at'),
      case: one(['as-is', 'upper', 'lower'], 'as-is', 'change to capitals or small letters'),
      split: one(['none', 'line', 'word', 'letter'], 'none', 'move each piece on its own'),
      as: { type: 'name', help: 'gives this text a name, so other layers can use its size' },
    },
    props: {
      ...PAINT,
      plate: {
        type: 'parts',
        parts: { fill: { type: 'paint', fallback: '#000' }, padX: N('1.5*u', ''), padY: N('1.2*u', ''), radius: N('u', ''), opacity: N(1, ''), scaleX: N(1, ''), scaleY: N(1, '') },
        help: 'a box behind each piece',
      },
    },
  },
  box: {
    help: 'A rectangle, with round corners if you like.',
    props: { width: N('20*u', 'width'), height: N('20*u', 'height'), radius: N(0, 'round corners'), ...PAINT, ...LINE },
  },
  circle: {
    help: 'A circle or an oval. Trim it for a ring, or for a pie slice if it has a fill.',
    props: { radius: N('10*u', 'half the width'), radiusY: N(null, 'half the height, for an oval'), ...PAINT, ...LINE },
  },
  star: {
    help: 'A star, or a triangle, hexagon and so on if you leave out "inner".',
    props: { points: N(5, 'how many points'), radius: N('10*u', 'middle to point'), inner: N(null, 'middle to the dent between two points'), ...PAINT, ...LINE },
  },
  line: {
    help: 'A straight line from x, y to x2, y2.',
    props: { x2: N('w/2', 'where it ends, from the left'), y2: N('h/2', 'where it ends, from the top'), stroke: { type: 'paint', fallback: '#fff', help: 'colour' }, strokeWidth: N('0.5*u', 'thickness'), ...LINE },
  },
  path: {
    help: 'Any shape, as an SVG path drawn in a 100 by 100 square.',
    props: { path: { type: 'path', required: true, help: 'SVG path with M L H V C Q Z' }, size: N('20*u', 'size of the 100 by 100 square'), ...PAINT, ...LINE },
  },
  frame: {
    help: 'The video itself, or a piece of it.',
    props: {
      of: one(['clip', 'from', 'to'], null, '"clip" in an effect; "from" or "to" in a transition'),
      crop: { type: 'crop', help: 'the piece to show: [left, top, width, height], each 0 to 1' },
      width: N(null, 'width on screen'),
      height: N(null, 'height on screen'),
      radius: N(0, 'round corners'),
      channel: one(['all', 'red', 'green', 'blue'], 'all', 'only one colour of light, for colour splits'),
      pixels: N(0, 'size of the blocks, for a pixel look'),
      edges: one(['none', 'mirror'], 'none', '"mirror" fills the gap when the picture moves off the edge'),
    },
  },
  grain: {
    help: 'Film grain over the whole picture.',
    props: { size: N('0.25*u', 'size of the specks'), seed: N('floor(t*24)', 'a new number gives new specks') },
  },
  group: {
    help: 'Layers that move, fade or blur as one. x and y are the point it turns around.',
    props: {},
    layers: true,
  },
};

export const CLIP_SHAPES = ['box', 'circle', 'star', 'path'];

// Names that every expression can use.
export const NAMES = {
  t: 'seconds since this spice began',
  d: 'how long this spice lasts, in seconds',
  p: 'progress, from 0 at the start to 1 at the end',
  w: 'width of the picture',
  h: 'height of the picture',
  u: 'one percent of the shorter side, so sizes fit every shape',
  pi: '3.14159...',
  i: 'number of this copy or piece, from 0',
  n: 'how many copies or pieces there are',
};
export const PIECE_NAMES = {
  line: 'which line this piece is on, from 0',
  word: 'which word this piece belongs to, from 0',
  pw: 'width of this piece',
  ph: 'height of this piece',
  px: 'where this piece sits, from the left',
  py: 'where this piece sits, from the top',
};
export const CAPTION_NAMES = {
  on: '1 while this word is spoken, else 0',
  since: 'seconds since this word began (less than 0 before)',
  now: 'number of the word being spoken',
};
export const MEASURED = {
  _x: 'middle of the text, from the left',
  _y: 'middle of the text, from the top',
  _w: 'width of the text',
  _h: 'height of the text',
};
export const MEASURED_CAPTION = {
  _on_x: 'middle of the word being spoken, from the left',
  _on_y: 'middle of the word being spoken, from the top',
  _on_w: 'width of the word being spoken',
};
