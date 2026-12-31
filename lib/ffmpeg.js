// Everything that talks to ffmpeg, the program that reads and writes video.

import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { createCanvas } from './node-canvas.js';

const FFMPEG = process.env.FFMPEG || 'ffmpeg';

export function needFfmpeg() {
  const test = spawnSync(FFMPEG, ['-hide_banner', '-version'], { stdio: 'ignore' });
  if (test.error || test.status !== 0) {
    throw new Error('Videos need ffmpeg, a free program: https://ffmpeg.org/download.html\nPictures (.png) work without it.');
  }
}

const known = new Map();
/** Length, sound and picture of a media file. */
export function probe(file) {
  if (known.has(file)) return known.get(file);
  const { stderr } = spawnSync(FFMPEG, ['-hide_banner', '-nostdin', '-i', file], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const time = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
  const info = {
    seconds: time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : null,
    sound: /Stream #.*Audio:/.test(stderr),
    picture: /Stream #.*Video:/.test(stderr),
  };
  known.set(file, info);
  return info;
}

function fitFilter(fit, w, h, focus, fps, speed) {
  const [fx, fy] = focus;
  const cover = `scale=${w}:${h}:force_original_aspect_ratio=increase:force_divisible_by=2,crop=${w}:${h}:(iw-ow)*${fx}:(ih-oh)*${fy}`;
  const contain = `scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2`;
  const pace = fps ? `${speed === 1 ? '' : `setpts=PTS/${speed},`}fps=${fps}` : 'null'; // a photo has no pace
  if (fit === 'contain') return `[0:v]${pace},${contain},pad=${w}:${h}:-1:-1:black,setsar=1[v]`;
  if (fit === 'blur') return `[0:v]${pace},split[a][b];[a]${cover},gblur=sigma=${Math.round(Math.min(w, h) / 28)},eq=brightness=-0.12[back];[b]${contain}[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1[v]`;
  return `[0:v]${pace},${cover},setsar=1[v]`;
}

/** Reads a video or photo as a row of canvases, each w by h. */
export function openFrames(file, { w, h, fps, from = 0, seconds, fit = 'cover', focus = [0.5, 0.5], speed = 1, still = false }) {
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (!still && from > 0) args.push('-ss', String(from));
  if (!still) args.push('-t', String(seconds * speed + 0.5));
  args.push('-i', file, '-filter_complex', fitFilter(fit, w, h, focus, still ? 0 : fps, speed), '-map', '[v]');
  if (still) args.push('-frames:v', '1');
  args.push('-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1');
  const child = spawn(FFMPEG, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (q) => { errors = (errors + q).slice(-2000); });
  const size = w * h * 4;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  let have = 0; // bytes of the picture being read
  let shown = -1; // number of the picture on the canvas
  let ended = false;
  let failed = null;
  child.on('error', (error) => { failed = error; });
  const chunks = child.stdout[Symbol.asyncIterator]();
  let rest = null;

  async function next() {
    while (have < size) {
      if (!rest) {
        const { value, done } = await chunks.next();
        if (done) { ended = true; return false; }
        rest = value;
      }
      const take = Math.min(rest.length, size - have);
      image.data.set(rest.subarray(0, take), have);
      have += take;
      rest = take < rest.length ? rest.subarray(take) : null;
    }
    have = 0;
    ctx.putImageData(image, 0, 0);
    shown++;
    return true;
  }

  return {
    /** The picture with this number. Numbers may only go up. */
    async at(number) {
      if (still) number = 0;
      while (shown < number && !ended) await next();
      if (failed) throw failed;
      if (shown < 0) throw new Error(`Couldn't read a picture from ${file}${errors ? `:\n${errors.trim()}` : ''}`);
      return canvas; // after the end, the last picture stays
    },
    close() {
      child.stdout.destroy();
      child.kill('SIGKILL');
    },
  };
}

const PICTURE = {
  mp4: ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'],
  mov: ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0'],
  webm: ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '24', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '3'],
  gif: ['-filter_complex', '[0:v]split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', '-loop', '0'],
};
export const SEE_THROUGH = ['mov', 'webm', 'png'];

/** Opens a new video file. Push canvases into it, then finish it. */
export function writeVideo(file, { w, h, fps, sound = null }) {
  const type = file.split('.').pop().toLowerCase();
  if (!PICTURE[type]) throw new Error(`Can't write .${type} files. Use .mp4, .mov (see-through), .webm (see-through), .gif or .png`);
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(fps), '-i', 'pipe:0'];
  if (sound) args.push(...sound.inputs, '-filter_complex', sound.graph, '-map', '0:v', '-map', '[sound]', '-c:a', type === 'webm' ? 'libopus' : 'aac', '-b:a', '192k');
  args.push(...PICTURE[type], file);
  const child = spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (q) => { errors = (errors + q).slice(-4000); });
  child.stdin.on('error', () => {}); // the exit code below says what went wrong
  const closed = once(child, 'close');
  return {
    async push(canvas) {
      if (child.exitCode !== null) throw new Error(`ffmpeg stopped early:\n${errors.trim()}`);
      // getImageData gives colours that aren't mixed with see-through parts, as ffmpeg expects.
      const { data } = canvas.getContext('2d').getImageData(0, 0, w, h);
      if (!child.stdin.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength))) {
        await Promise.race([once(child.stdin, 'drain'), closed]);
      }
    },
    async finish() {
      child.stdin.end();
      const [code] = await closed;
      if (code !== 0) throw new Error(`ffmpeg couldn't write ${file}:\n${errors.trim()}`);
    },
    /** Stops after a mistake and leaves no half-made file behind. */
    async abort() {
      child.kill('SIGKILL');
      await closed;
      fs.rmSync(file, { force: true });
    },
  };
}
