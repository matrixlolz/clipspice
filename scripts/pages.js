// What the website is made of. Used by the build and by the local server.

import fs from 'node:fs';
import path from 'node:path';
import { KINDS } from '../engine/spec.js';
import { files, open } from '../lib/shelf.js';
import { ROOT } from '../lib/node-canvas.js';

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Every good spice, newest makers and all. Broken files are left out with a warning. */
export function shelf() {
  return files().flatMap(({ id, kind, file }) => {
    const { json, spice, problems } = open(file);
    if (spice) return [{ id, kind, json }];
    console.warn(`Left out ${id}: ${problems[0].at} ${problems[0].says}`);
    return [];
  });
}

export function spicePage({ id, json }, all) {
  const before = all.find((s) => s.id === json.after);
  const after = before ? `, after <a href="../${before.id}/">${escape(before.json.name)}</a> by @${escape(before.json.by)}` : '';
  const one = `${/^[aeiou]/.test(json.kind) ? 'an' : 'a'} ${json.kind}`;
  const words = { one, One: one[0].toUpperCase() + one.slice(1), id, name: json.name, kind: json.kind, by: json.by, about: json.about };
  return fs.readFileSync(path.join(ROOT, 'site', 'spice.html'), 'utf8')
    .replace(/\{\{(\w+)\}\}/g, (_, key) => (key === 'after' ? after : escape(words[key])));
}

/** A plain list for AI agents that read the website instead of the repository. */
export function agentText(all) {
  const lines = Object.entries(KINDS).flatMap(([kind, { label }]) => [`\n## ${label}\n`, ...all.filter((s) => s.kind === kind).map((s) => {
    const controls = Object.entries(s.json.controls || {}).map(([k, c]) => `${k} (${c.type})`).join(', ');
    return `- ${s.id}: ${s.json.about}${controls ? ` Controls: ${controls}.` : ''}`;
  })]);
  return `# ClipSpice\n\n> Motion graphics for any video. Every effect is one JSON file, drawn by a small engine, with no browser needed.\n\nRun it with: npx github:matrixlolz/clipspice help\nHow to use it as an agent: https://raw.githubusercontent.com/matrixlolz/clipspice/main/skills/clipspice/SKILL.md\n${lines.join('\n')}\n`;
}
