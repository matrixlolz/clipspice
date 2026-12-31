// Reads timed words from the files that subtitle and speech tools make.

import fs from 'node:fs';
import path from 'node:path';

const seconds = (text) => {
  const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(text);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : NaN;
};

// Subtitles only say when a sentence starts and ends. Longer words get more of that time.
function spread(text, start, end) {
  const words = text.replace(/<[^>]*>|\{\\[^}]*\}/g, '').split(/\s+/).filter(Boolean);
  const weight = words.map((q) => q.length + 2);
  const total = weight.reduce((a, b) => a + b, 0);
  let at = start;
  return words.map((q, k) => {
    const next = at + ((end - start) * weight[k]) / total;
    const word = { text: q, start: at, end: next };
    at = next;
    return word;
  });
}

function fromSubtitles(text) {
  const out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((q) => q.includes('-->'));
    if (at < 0) continue;
    const [start, end] = lines[at].split('-->').map(seconds);
    if (Number.isFinite(start) && end > start) out.push(...spread(lines.slice(at + 1).join(' '), start, end));
  }
  return out;
}

function fromJson(json) {
  const list = Array.isArray(json) ? json : json.words ?? json.segments ?? json.chunks;
  if (!Array.isArray(list)) throw new Error('needs a list of words, or "words" or "segments"');
  return list.flatMap((q) => {
    if (Array.isArray(q.words) && q.words.length) return fromJson(q.words);
    const text = String(q.text ?? q.word ?? q.punctuated_word ?? '').trim();
    const [start, end] = [Number(q.start ?? q.timestamp?.[0]), Number(q.end ?? q.timestamp?.[1])];
    if (!text || !Number.isFinite(start) || !Number.isFinite(end)) return [];
    return /\s/.test(text) ? spread(text, start, end) : [{ text, start, end }];
  });
}

export function readWords(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  let words;
  try {
    words = path.extname(file).toLowerCase() === '.json' ? fromJson(JSON.parse(text)) : fromSubtitles(text);
  } catch (error) {
    throw new Error(`${path.basename(file)}: ${error.message}`);
  }
  if (!words.length) throw new Error(`${path.basename(file)} has no timed words. Use .srt, .vtt, or .json with {"text", "start", "end"} for each word`);
  return words.sort((a, b) => a.start - b.start);
}
