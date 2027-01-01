// node tools/look.mjs [url] [WxH] stop...   Screenshots of the live scene at the given chapter positions.
import { chromium } from 'playwright-core';
const [url = 'http://localhost:4316', size = '1440x900', ...stops] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => ['error', 'warning', 'info'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 400)));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(url);
await p.waitForFunction(() => /ready|stills/.test(document.querySelector('.stage').dataset.scene), null, { timeout: 30000 }).catch(() => console.log('scene did not finish'));
console.log('scene:', await p.evaluate(() => document.querySelector('.stage').dataset.scene));
for (const s of stops) {
  await p.evaluate((v) => {
    const c = [...document.querySelectorAll('.chapter')].map((e) => { const r = e.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
    const i = Math.min(c.length - 2, Math.floor(v));
    const y = v <= 0 ? 0 : c[i] + (c[i + 1] - c[i]) * (v - i) - innerHeight / 2;
    scrollTo({ top: y, behavior: 'instant' });
  }, +s);
  await p.waitForTimeout(300);
  await p.waitForFunction(() => document.querySelector('.stage canvas').dataset.settled !== undefined, null, { timeout: 6000 }).catch(() => console.log('not settled at', s));
  await p.screenshot({ path: `review/live-${s}.png` });
}
await b.close();
