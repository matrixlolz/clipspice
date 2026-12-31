// Builds the website into "dist": npm run site
import fs from 'node:fs';
import path from 'node:path';
import { drawDemo } from '../engine/demo.js';
import { createCanvas, painter, ROOT } from '../lib/node-canvas.js';
import { get } from '../lib/shelf.js';
import { agentText, shelf, spicePage } from './pages.js';

const out = path.join(ROOT, 'dist');
fs.rmSync(out, { recursive: true, force: true });
for (const folder of ['engine', 'fonts']) fs.cpSync(path.join(ROOT, folder), path.join(out, folder), { recursive: true });
for (const file of fs.readdirSync(path.join(ROOT, 'site'))) if (file !== 'spice.html') fs.copyFileSync(path.join(ROOT, 'site', file), path.join(out, file));

const write = (name, data) => {
  fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
  fs.writeFileSync(path.join(out, name), data);
};
const all = shelf();
write('spices.json', JSON.stringify(all.map(({ id, json }) => ({ id, json }))));
write('llms.txt', agentText(all));
write('.nojekyll', '');

// A picture of each spice, for links that people share.
const picture = (id) => {
  const canvas = createCanvas(1200, 630);
  const spice = get(id);
  drawDemo(painter, canvas.getContext('2d'), spice, spice.kind === 'transition' ? 0.7 + spice.seconds * 0.45 : spice.kind === 'caption' ? 1 : spice.seconds * 0.55, { getBackdrop: (b) => get(b) });
  return canvas;
};
for (const entry of all) {
  write(`s/${entry.id}/index.html`, spicePage(entry, all));
  write(`posters/${entry.id}.png`, picture(entry.id).toBuffer('image/png'));
}
const social = createCanvas(1200, 630);
const ctx = social.getContext('2d');
ctx.fillStyle = '#ffc21a';
ctx.fillRect(0, 0, 1200, 630);
const some = ['neon-sign', 'comic-pow', 'loud-and-clear', 'crumble', 'golden-hills', 'confetti-pop'].filter((id) => all.some((s) => s.id === id));
some.forEach((id, k) => {
  ctx.save();
  ctx.translate(620 + (k % 2) * 300, 30 + Math.floor(k / 2) * 200);
  ctx.beginPath();
  ctx.roundRect(0, 0, 280, 180, 16);
  ctx.clip();
  ctx.drawImage(picture(id), -31, 0, 343, 180);
  ctx.restore();
});
ctx.fillStyle = '#23102e';
ctx.font = '150px "cs Anton"';
ctx.fillText('Spice up', 56, 250);
ctx.fillText('any video.', 56, 410);
ctx.font = '34px "cs Bungee"';
ctx.fillText('ClipSpice', 60, 90);
ctx.font = '30px "cs Poppins"';
ctx.fillText('Every effect is one small file.', 60, 500);
ctx.fillText('Use them. Add yours.', 60, 545);
write('posters/social.png', social.toBuffer('image/png'));

const home = 'https://matrixlolz.github.io/clipspice/';
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'studio.html', ...all.map((s) => `s/${s.id}/`)].map((u) => `<url><loc>${home}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built dist with ${all.length} spices.`);
