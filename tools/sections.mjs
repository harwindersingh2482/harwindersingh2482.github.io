// node tools/sections.mjs WxH name [touch]   One picture per section below the work chapters.
import { chromium } from 'playwright-core';
const [size = '1440x900', name = 'desk', touch] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, isMobile: !!touch, hasTouch: !!touch });
const p = await c.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('http://localhost:4316', { waitUntil: 'load' });
await p.waitForTimeout(1500);
for (const s of ['about', 'experience', 'skills', 'contact']) {
  const el = p.locator('.' + s);
  await el.scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  await el.screenshot({ path: `review/${name}-${s}.png` });
}
console.log('overflow', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
await b.close();
