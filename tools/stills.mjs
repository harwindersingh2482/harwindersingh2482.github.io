// Compresses the finished renders and the photos for the web.
import { existsSync, mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
mkdirSync('src/assets/stills', { recursive: true });
mkdirSync('src/assets/photos', { recursive: true });
const out = [];
const put = async (from, to, width, quality) => {
  if (!existsSync(from)) return console.log('missing', from);
  await sharp(from).removeAlpha().resize({ width, withoutEnlargement: true }).webp({ quality, smartSubsample: true, effort: 5 }).toFile(`src/assets/${to}.webp`);
  out.push([to, statSync(`src/assets/${to}.webp`).size]);
};
await Promise.all(['hero', 'mic', 'phone', 'console', 'film', 'web', 'loop'].flatMap((n) => [
  put(`blender/stills/${n}-tall.png`, `stills/${n}-tall`, 1200, 90), put(`blender/stills/${n}-tall.png`, `stills/${n}-tall-720`, 720, 90),
  put(`blender/stills/${n}-wide.png`, `stills/${n}-wide`, 1800, 90), put(`blender/stills/${n}-wide.png`, `stills/${n}-wide-1100`, 1100, 90),
]).concat([
  put('blender/textures/photo-shirt.webp', 'photos/shirt', 1254, 86), put('blender/textures/photo-shirt.webp', 'photos/shirt-800', 800, 82),
  put('blender/textures/photo-mic.webp', 'photos/mic', 956, 86), put('blender/textures/photo-mic.webp', 'photos/mic-640', 640, 82),
]));
// empty key caps for the boards further down the page, cut to their edges
for (const [n, to] of [[1, 'cap'], [2, 'cap-wide']]) {
  if (!existsSync(`blender/stills/cap-${n}.png`)) continue;
  await sharp(await sharp(`blender/stills/cap-${n}.png`).trim({ threshold: 1 }).png().toBuffer()).webp({ quality: 90, alphaQuality: 95 }).toFile(`src/assets/${to}.webp`);
  out.push([to, statSync(`src/assets/${to}.webp`).size]);
}
console.log(out.sort().map(([n, s]) => `${n} ${(s / 1024).toFixed(0)}KB`).join('  '));
