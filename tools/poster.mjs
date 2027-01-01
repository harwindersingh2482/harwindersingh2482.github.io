// Takes the opening picture and the social preview from the live scene itself, so that nothing jumps when the 3D takes over.
// Needs `npm run dev`. Run it again after every change to the model, the light or the first camera pose.
import { chromium } from 'playwright-core';
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
mkdirSync('public', { recursive: true });
const URL = process.env.URL ?? 'http://localhost:4316';
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
async function shoot(viewport, scale, { centred, css, freeze }) {
  const c = await b.newContext({ viewport, deviceScaleFactor: scale });
  const p = await c.newPage();
  if (centred) {
    await p.route(/poses\.json/, async (r) => {
      const res = await r.fetch();
      await r.fulfill({ response: res, body: (await res.text()).replace(/(["']?shift["']?\s*:\s*)0?\.44/, '$10') });
    });
  }
  // the first frame stays: the cable has not lit up yet
  if (freeze) await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.goto(URL);
  await p.addStyleTag({ content: css });
  await p.waitForFunction(() => document.querySelector('.stage').dataset.scene === 'ready', null, { timeout: 30000, polling: 100 });
  await p.waitForTimeout(freeze ? 700 : 2500);
  const shot = await p.screenshot();
  await c.close();
  return shot;
}
const [poster, social] = await Promise.all([
  shoot({ width: 2600, height: 1000 }, 1.2, { centred: true, freeze: true, css: '.bar, .chapter__text, .poster, .skip { display: none !important; }' }),
  shoot({ width: 1200, height: 630 }, 2, { css: '.bar, .skip, .chapter--hero .actions { display: none !important; }' }),
]);
await b.close();
for (const w of [1560, 2340, 3120]) {
  await sharp(poster).resize({ width: w }).webp({ quality: 86, smartSubsample: true, effort: 6 }).toFile(`src/assets/stills/poster-${w}.webp`);
  console.log(`poster-${w}`, (statSync(`src/assets/stills/poster-${w}.webp`).size / 1024).toFixed(0), 'KB');
}
await sharp(social).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile('public/social.jpg');
console.log('social', (statSync('public/social.jpg').size / 1024).toFixed(0), 'KB');
