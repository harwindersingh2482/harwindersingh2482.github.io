// node tools/page.mjs WxH[t] name columns   The whole page as columns of one picture (t = touch device).
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const [size = '390x844t', name = 'phone', cols = '4'] = process.argv.slice(2);
const t = size.endsWith('t');
const [width, height] = size.replace('t', '').split('x').map(Number);
const b = await chromium.launch({ channel: 'msedge' });
const c = await b.newContext({ viewport: { width, height }, isMobile: t, hasTouch: t, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const p = await c.newPage();
await p.goto(process.env.URL ?? 'http://localhost:4316', { waitUntil: 'load' });
await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 30)); } scrollTo({ top: 0, behavior: 'instant' }); await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
await p.waitForTimeout(300);
const img = await p.screenshot({ fullPage: true });
await b.close();
const m = await sharp(img).metadata();
const H = Math.ceil(m.height / +cols);
const parts = await Promise.all(Array.from({ length: +cols }, async (_, i) => ({ input: await sharp(img).extract({ left: 0, top: i * H, width: m.width, height: Math.min(H, m.height - i * H) }).png().toBuffer(), left: i * (m.width + 12), top: 0 })));
await sharp({ create: { width: +cols * (m.width + 12), height: H, channels: 3, background: '#888' } }).composite(parts).png().toFile(`review/page-${name}.png`);
