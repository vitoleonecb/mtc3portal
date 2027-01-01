// Design-time generator for email-safe, blurred PNG backgrounds.
// Run from the repository root: node back_end/script_testing/generateEmailBackgrounds.js
// ImageMagick's `magick` command is required only when regenerating the assets.
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRng, pickFrom } from '../utils/random.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'front_end/my-app-vite/public/email-art');
const palette = ['#FFFFFF', '#000000', '#57A15E', '#D9D9D9', '#994242', '#D2A478'];
const temp = await mkdtemp(path.join(tmpdir(), 'mtc-email-background-'));
await mkdir(output, { recursive: true });

function mixWithWhite(hex, strength) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  return `#${channels.map((channel) => Math.round(255 * (1 - strength) + channel * strength).toString(16).padStart(2, '0')).join('')}`;
}

try {
  for (let variant = 1; variant <= 8; variant += 1) {
    const rng = createRng(`mtc-email-squares:${variant}`);
    const tiles = [];
    const positions = [];
    for (let i = 0; i < 10; i += 1) {
      let x;
      let y;
      let spaced = false;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        x = Math.round(rng() < 0.5 ? -25 + rng() * 155 : 460 + rng() * 155);
        y = Math.round(24 + rng() * 660);
        spaced = positions.every((point) => ((x - point.x) / 600) ** 2 + ((y - point.y) / 720) ** 2 >= 0.19 ** 2);
        if (spaced) break;
      }
      if (!spaced) continue;
      positions.push({ x, y });
      const size = Math.round(75 + rng() * 65);
      const color = pickFrom(rng, palette);
      const radius = Math.round(size * 0.085);
      // Premix the pale colors with white, then render the face opaque so the
      // offset shadow never shows through the square itself.
      tiles.push(`<rect x="${x - 5}" y="${y + 5}" width="${size}" height="${size}" rx="${radius}" fill="#e6e6e6"/>
        <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${mixWithWhite(color, 0.23)}" stroke="${mixWithWhite('#000000', 0.13)}"/>`);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720"><rect width="600" height="720" fill="#ffffff"/>${tiles.join('')}</svg>`;
    const source = path.join(temp, `background-${variant}.svg`);
    const target = path.join(output, `background-${variant}.png`);
    await writeFile(source, svg);
    const result = spawnSync('magick', [source, '-blur', '0x0.7', '-strip', '-depth', '8', target], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`Could not render ${target}: ${result.stderr || result.error}`);
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}

console.log(`Generated 8 blurred email backgrounds in ${output}`);
