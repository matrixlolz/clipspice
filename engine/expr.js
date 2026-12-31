// A tiny expression language for spices, such as "h/2 + sin(t*4)*3*u".
//
// It is parsed here and turned into plain closures. There is no eval, no
// property access, no loops and no strings, so a spice can calculate and
// nothing else. That is what makes it safe to run a stranger's file.

import { parseHex } from './color.js';
import { functions, power, timed } from './math.js';

const MAX_LENGTH = 400;
const MAX_DEPTH = 40;

export class ExprError extends Error {}

const TOKEN = /\s*(?:(\d+\.?\d*|\.\d+)|(#[0-9a-fA-F]+)|([a-zA-Z_][a-zA-Z0-9_]*)|(<=|>=|==|!=|&&|\|\||[-+*/%^()<>?:,!]))/y;

function tokenize(src) {
  const out = [];
  TOKEN.lastIndex = 0;
  let at = 0;
  while (at < src.length) {
    if (/^\s*$/.test(src.slice(at))) break;
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(src);
    if (!m) throw new ExprError(`doesn't understand "${src.slice(at).trim().slice(0, 12)}"`);
    at = TOKEN.lastIndex;
    if (m[1] !== undefined) out.push({ kind: 'number', value: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ kind: 'color', value: m[2] });
    else if (m[3] !== undefined) out.push({ kind: 'name', value: m[3] });
    else out.push({ kind: 'op', value: m[4] });
  }
  return out;
}

const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
const BINARY = {
  '||': (a, b) => (s) => (a(s) || b(s) ? 1 : 0),
  '&&': (a, b) => (s) => (a(s) && b(s) ? 1 : 0),
  '==': (a, b) => (s) => (a(s) === b(s) ? 1 : 0),
  '!=': (a, b) => (s) => (a(s) !== b(s) ? 1 : 0),
  '<': (a, b) => (s) => (a(s) < b(s) ? 1 : 0),
  '>': (a, b) => (s) => (a(s) > b(s) ? 1 : 0),
  '<=': (a, b) => (s) => (a(s) <= b(s) ? 1 : 0),
  '>=': (a, b) => (s) => (a(s) >= b(s) ? 1 : 0),
  '+': (a, b) => (s) => a(s) + b(s),
  '-': (a, b) => (s) => a(s) - b(s),
  '*': (a, b) => (s) => a(s) * b(s),
  '/': (a, b) => (s) => { const v = b(s); return v === 0 ? 0 : a(s) / v; },
  '%': (a, b) => (s) => { const v = b(s); return v === 0 ? 0 : a(s) % v; },
};

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = keep;
    }
  }
  return row[b.length];
}

export function nearest(word, options) {
  let best = null;
  let score = Math.max(2, Math.floor(word.length / 2)) + 1;
  for (const option of options) {
    const s = editDistance(word.toLowerCase(), option.toLowerCase());
    if (s < score) [best, score] = [option, s];
  }
  return best;
}

const didYouMean = (word, options) => {
  const hit = nearest(word, options);
  return hit ? `. Did you mean "${hit}"?` : '';
};

/**
 * @param {string|number} src   the expression
 * @param {Map<string,string>} types  names that may be used, and their type
 * @returns {{type: 'number'|'color'|'text', run: (scope: object) => any, names: Set<string>}}
 */
export function compile(src, types) {
  if (typeof src === 'number') {
    if (!Number.isFinite(src)) throw new ExprError('needs a normal number');
    return { type: 'number', run: () => src, names: new Set(), constant: true };
  }
  if (typeof src !== 'string') throw new ExprError('needs a number or an expression in quotes');
  if (src.trim() === '') throw new ExprError('is empty');
  if (src.length > MAX_LENGTH) throw new ExprError(`is longer than ${MAX_LENGTH} characters. Split it up with "let"`);

  const tokens = tokenize(src);
  const names = new Set();
  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos]?.kind === 'op' ? tokens[pos].value : null;
  const eat = (op) => (peek() === op ? (pos++, true) : false);
  const need = (op) => {
    if (!eat(op)) throw new ExprError(`is missing a "${op}"`);
  };
  const wantNumber = (node, where) => {
    if (node.type !== 'number') throw new ExprError(`uses a ${node.type === 'color' ? 'colour' : 'text'} ${where}, which needs a number`);
    return node;
  };

  function ternary() {
    if (++depth > MAX_DEPTH) throw new ExprError('has too many brackets inside each other');
    const test = binary(0);
    let node = test;
    if (eat('?')) {
      wantNumber(test, 'before "?"');
      const yes = ternary();
      need(':');
      const no = ternary();
      if (yes.type !== no.type) throw new ExprError('gives a colour on one side of ":" and a number on the other');
      node = { type: yes.type, run: (s) => (test.run(s) ? yes.run(s) : no.run(s)) };
    }
    depth--;
    return node;
  }

  function binary(level) {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    while (LEVELS[level].includes(peek())) {
      const op = tokens[pos++].value;
      const right = binary(level + 1);
      wantNumber(left, `next to "${op}"`);
      wantNumber(right, `next to "${op}"`);
      left = { type: 'number', run: BINARY[op](left.run, right.run) };
    }
    return left;
  }

  function unary() {
    if (++depth > MAX_DEPTH) throw new ExprError('has too many signs or brackets inside each other');
    let node;
    if (eat('-')) {
      const { run } = wantNumber(unary(), 'after "-"');
      node = { type: 'number', run: (s) => -run(s) };
    } else if (eat('+')) {
      node = wantNumber(unary(), 'after "+"');
    } else if (eat('!')) {
      const { run } = wantNumber(unary(), 'after "!"');
      node = { type: 'number', run: (s) => (run(s) ? 0 : 1) };
    } else {
      node = primary();
      if (eat('^')) {
        const right = wantNumber(unary(), 'after "^"');
        const left = wantNumber(node, 'before "^"');
        node = { type: 'number', run: (s) => power(left.run(s), right.run(s)) };
      }
    }
    depth--;
    return node;
  }

  function primary() {
    const token = tokens[pos++];
    if (!token) throw new ExprError('stops too early');
    if (token.kind === 'number') return { type: 'number', run: () => token.value };
    if (token.kind === 'color') {
      const color = parseHex(token.value);
      if (!color) throw new ExprError(`has a colour that isn't #rgb or #rrggbb: ${token.value}`);
      return { type: 'color', run: () => color };
    }
    if (token.kind === 'op') {
      if (token.value !== '(') throw new ExprError(`has a "${token.value}" in an unexpected place`);
      const node = ternary();
      need(')');
      return node;
    }
    return peek() === '(' ? call(token.value) : variable(token.value);
  }

  function variable(name) {
    const type = types.get(name);
    if (!type) {
      if (functions[name] || timed[name]) throw new ExprError(`needs brackets after "${name}"`);
      throw new ExprError(`uses "${name}", which doesn't exist here${didYouMean(name, [...types.keys()])}`);
    }
    names.add(name);
    return { type, run: (s) => s[name] };
  }

  function call(name) {
    const isTimed = Object.hasOwn(timed, name);
    const fn = isTimed ? timed[name] : Object.hasOwn(functions, name) ? functions[name] : null;
    if (!fn) throw new ExprError(`calls "${name}()", which doesn't exist${didYouMean(name, [...Object.keys(functions), ...Object.keys(timed)])}`);
    need('(');
    const args = [];
    if (!eat(')')) {
      do args.push(ternary()); while (eat(','));
      need(')');
    }
    if (args.length < fn.min || args.length > fn.args.length) {
      const range = fn.min === fn.args.length ? fn.min : `${fn.min} to ${fn.args.length}`;
      throw new ExprError(`gives "${name}()" ${args.length} value${args.length === 1 ? '' : 's'}; it takes ${range}`);
    }
    let gives = fn.gives;
    args.forEach((arg, i) => {
      const want = fn.args[i];
      if (want === 'any') {
        if (arg.type === 'text' || arg.type !== args[0].type) throw new ExprError(`mixes different things in "${name}()"; use two numbers or two colours`);
        gives = arg.type;
      } else if (arg.type !== want) {
        throw new ExprError(`gives "${name}()" a ${arg.type === 'color' ? 'colour' : arg.type} where it needs a ${want === 'color' ? 'colour' : want}`);
      }
    });
    const runs = args.map((a) => a.run);
    const { run } = fn;
    if (isTimed) {
      names.add('t');
      return { type: gives, run: (s) => run(s.t, s.d, ...runs.map((r) => r(s))) };
    }
    const [a, b, c] = runs;
    if (runs.length === 1) return { type: gives, run: (s) => run(a(s)) };
    if (runs.length === 2) return { type: gives, run: (s) => run(a(s), b(s)) };
    if (runs.length === 3) return { type: gives, run: (s) => run(a(s), b(s), c(s)) };
    return { type: gives, run: (s) => run(...runs.map((r) => r(s))) };
  }

  const node = ternary();
  if (pos < tokens.length) throw new ExprError(`has something extra at "${tokens[pos].value}"`);
  return { type: node.type, run: node.run, names };
}

const plain = (v) => (typeof v === 'string' ? v : Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));

/** Text with expressions in curly brackets: "Level {round(score)}". */
export function compileText(src, types) {
  if (typeof src !== 'string') throw new ExprError('needs text in quotes');
  if (src.length > MAX_LENGTH) throw new ExprError(`is longer than ${MAX_LENGTH} characters`);
  const parts = [];
  const names = new Set();
  let rest = src;
  while (rest) {
    const open = rest.indexOf('{');
    if (open < 0) {
      parts.push(rest);
      break;
    }
    const close = rest.indexOf('}', open);
    if (close < 0) throw new ExprError('has a "{" with no "}" after it');
    if (open) parts.push(rest.slice(0, open));
    const inner = compile(rest.slice(open + 1, close), types);
    if (inner.type === 'color') throw new ExprError('puts a colour inside text');
    inner.names.forEach((n) => names.add(n));
    parts.push(inner.run);
    rest = rest.slice(close + 1);
  }
  return { type: 'text', names, run: (s) => parts.map((p) => (typeof p === 'string' ? p : plain(p(s)))).join('') };
}
