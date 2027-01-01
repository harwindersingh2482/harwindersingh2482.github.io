// Compares the opening picture with the first 3D frame at several window sizes. Needs a running server (URL).
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const URL = process.env.URL ?? 'http://localhost:4317';
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
async function shot(viewport, live) {
  const c = await b.newContext({ viewport });
  const p = await c.newPage();
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  if (!live) await p.route(/\.glb/, () => {});
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction((w) => document.querySelector('.stage').dataset.scene === w, live ? 'ready' : 'loading', { timeout: 25000, polling: 100 });
  await p.waitForTimeout(700);
  const s = await p.screenshot();
  await c.close();
  return sharp(s).removeAlpha().raw().toBuffer();
}
await Promise.all([[1280, 720], [1440, 900], [1920, 1080], [2560, 1080]].map(async ([width, height]) => {
  const [a, z] = await Promise.all([shot({ width, height }, false), shot({ width, height }, true)]);
  let sum = 0, far = 0;
  for (let i = 0; i < a.length; i += 3) { const d = Math.max(Math.abs(a[i] - z[i]), Math.abs(a[i + 1] - z[i + 1]), Math.abs(a[i + 2] - z[i + 2])); sum += d; if (d > 40) far++; }
  const n = a.length / 3;
  console.log(`${width}x${height}: mean difference ${(sum / n).toFixed(2)} of 255, clearly different pixels ${((far / n) * 100).toFixed(2)}%`);
}));
await b.close();
