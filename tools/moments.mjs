// node tools/moments.mjs WxH stop ms...   What the live scene does after arriving at a chapter: one picture per moment -> review/moments-<stop>.png
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const [size, stop, ...times] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => ['error', 'warning', 'info'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300)));
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(process.env.URL ?? 'http://localhost:4316');
await p.waitForFunction(() => /ready|stills/.test(document.querySelector('.stage').dataset.scene), null, { timeout: 30000, polling: 20 });
if (+stop > 0) {
  await p.evaluate((v) => {
    const c = [...document.querySelectorAll('.chapter')].map((e) => { const r = e.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
    const i = Math.min(c.length - 2, Math.floor(v));
    scrollTo({ top: c[i] + (c[i + 1] - c[i]) * (v - i) - innerHeight / 2, behavior: 'instant' });
  }, +stop);
}
const t0 = Date.now(), shots = [];
for (const t of times) {
  await p.waitForTimeout(Math.max(0, +t - (Date.now() - t0)));
  const at = Date.now() - t0;
  shots.push([await p.screenshot(), at]);
}
await b.close();
const W = 800, H = Math.round(W * h / w), cols = 2;
await sharp({ create: { width: cols * W + 6, height: Math.ceil(shots.length / cols) * (H + 6), channels: 3, background: '#888' } })
  .composite(await Promise.all(shots.map(async ([s], i) => ({ input: await sharp(s).resize(W, H).toBuffer(), left: (i % cols) * (W + 6), top: Math.floor(i / cols) * (H + 6) })))).png().toFile(`review/moments-${stop}.png`);
console.log(stop, 'taken at', shots.map((s) => s[1]).join(', '));
