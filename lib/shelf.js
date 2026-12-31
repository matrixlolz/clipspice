// Finds and opens the spices on the shelf (the "spices" folder).

import fs from 'node:fs';
import path from 'node:path';
import { compileSpice } from '../engine/compile.js';
import { nearest } from '../engine/expr.js';
import { KINDS } from '../engine/spec.js';
import { ROOT } from './node-canvas.js';

export const SHELF = path.join(ROOT, 'spices');

export function files() {
  return Object.keys(KINDS).flatMap((kind) => {
    const folder = path.join(SHELF, kind);
    if (!fs.existsSync(folder)) return [];
    return fs.readdirSync(folder).filter((f) => f.endsWith('.json')).sort()
      .map((f) => ({ id: f.slice(0, -5), kind, file: path.join(folder, f) }));
  });
}

export function open(file) {
  let json;
  try {
    json = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return { json: null, spice: null, problems: [{ at: 'file', says: `isn't valid JSON: ${error.message}` }] };
  }
  return { json, ...compileSpice(json) };
}

const opened = new Map();
/** Opens a spice by name, or a file of your own by path. */
export function get(id, kinds) {
  const fits = (spice) => {
    if (kinds && !kinds.includes(spice.kind)) throw new Error(`"${id}" is a ${spice.kind}, but this place needs ${kinds.map((k) => (k[0] === 'o' || k[0] === 'e' ? `an ${k}` : `a ${k}`)).join(' or ')}`);
    return spice;
  };
  if (opened.has(id)) return fits(opened.get(id));
  const all = files();
  const own = /[\\/]|\.json$/.test(id);
  const file = own ? path.resolve(id) : all.find((s) => s.id === id)?.file;
  if (!file || !fs.existsSync(file)) {
    const hit = own ? null : nearest(id, all.map((s) => s.id));
    throw new Error(`There is no spice called "${id}"${hit ? `. Did you mean "${hit}"?` : ''}`);
  }
  const { spice, problems } = open(file);
  if (!spice) throw new Error(`${path.basename(file)} has problems:\n${problems.map((q) => `  ${q.at} ${q.says}`).join('\n')}`);
  opened.set(id, spice);
  return fits(spice);
}
