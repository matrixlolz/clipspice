// Lines up spice files: npm run tidy [files]
import fs from 'node:fs';
import { tidy } from '../engine/tidy.js';
import { files } from '../lib/shelf.js';

const given = process.argv.slice(2);
for (const file of given.length ? given : files().map((s) => s.file)) {
  const before = fs.readFileSync(file, 'utf8');
  const after = `${tidy(JSON.parse(before))}\n`;
  if (after === before) continue;
  fs.writeFileSync(file, after);
  console.log(`tidied ${file}`);
}
