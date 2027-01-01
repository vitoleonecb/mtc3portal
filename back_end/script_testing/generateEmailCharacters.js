// Export the current resting-pose troupe SVGs to transparent, equally sized PNGs.
// Requires ImageMagick only when refreshing assets.
import { readdir, mkdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(root, 'front_end/my-app-vite/src/components/troupe/svg/figures');
const output = path.join(root, 'front_end/my-app-vite/public/email-art');
await mkdir(output, { recursive: true });
for (const file of (await readdir(source)).filter((name) => name.endsWith('.svg'))) {
  const svg = await readFile(path.join(source, file), 'utf8');
  const viewBox = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  if (!viewBox) throw new Error(`Unsupported figure geometry: ${file}`);
  // Some resting poses scale beyond the original viewBox (Fern and Tally).
  // Render with generous overscan, then fit the actual painted bounds.
  const padding = Math.ceil(Math.max(Number(viewBox[1]), Number(viewBox[2])) * 2);
  // Resting SVGs repeat full paths inside animation clip groups. Draw each
  // unique path once so the rasterizer retains the outlines and arm details.
  const draw = [];
  const seen = new Set();
  const groups = [];
  for (const [tag] of svg.matchAll(/<g\b[^>]*>|<\/g>|<path\b[^>]*>/g)) {
    if (tag === '</g>') { groups.pop(); continue; }
    if (tag.startsWith('<g')) {
      const transform = tag.match(/\stransform="([^"]+)"/)?.[1] || '';
      groups.push(transform.replace(/translate\(([^)]+)\)/g, (_, args) => `translate ${args.trim().split(/[ ,]+/).join(',')} `)
        .replace(/scale\(([^)]+)\)/g, (_, args) => `scale ${args},${args} `));
      continue;
    }
    const attributes = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((match) => [match[1], match[2]]));
    const transform = groups.map((value) => value.trim()).filter(Boolean).join(' ');
    const key = JSON.stringify([attributes, transform]);
    if (seen.has(key)) continue;
    seen.add(key);
    draw.push('-fill', attributes.fill || 'none', '-stroke', attributes.stroke || 'none',
      '-strokewidth', attributes['stroke-width'] || '1', '-draw', `push graphic-context translate ${padding},${padding} ${transform} path '${attributes.d}' pop graphic-context`);
  }
  const result = spawnSync('magick', ['-size', `${Math.ceil(Number(viewBox[1])) + padding * 2}x${Math.ceil(Number(viewBox[2])) + padding * 2}`, 'xc:none', ...draw,
    '-trim', '+repage', '-resize', '140x348', '-background', 'none', '-gravity', 'center', '-extent', '156x364', '-depth', '8',
    path.join(output, file.replace('.svg', '.png'))], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || String(result.error));
}
console.log('Exported the current character lineup as PNG stills.');
