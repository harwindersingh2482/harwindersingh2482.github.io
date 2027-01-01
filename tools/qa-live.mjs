// Behaviour of the live scene in a real browser with a real graphics card. Needs `npm run build && npm run preview`.
import { chromium } from 'playwright-core';
const URL = process.env.URL ?? 'http://localhost:4317';
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const results = [];
const check = (name, ok, note = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, note); };
const scene = (p) => p.evaluate(() => document.querySelector('.stage').dataset.scene);
const isLive = (p) => p.evaluate(() => document.documentElement.classList.contains('live'));
const until = (p, want) => p.waitForFunction((w) => new RegExp(w).test(document.querySelector('.stage').dataset.scene), want, { timeout: 20000 });
const settled = (p) => p.waitForFunction(() => document.querySelector('.stage canvas').dataset.settled !== undefined, null, { timeout: 8000 });
const jump = (p, y) => p.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y);
const centre = (p, i) => p.evaluate((n) => { const r = document.querySelectorAll('.chapter')[n].getBoundingClientRect(); return r.top + scrollY + r.height / 2 - innerHeight / 2; }, i);
const lose = (p) => p.evaluate(() => document.querySelector('.stage canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
async function open(opts = {}, before) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await c.newPage();
  p.errors = [];
  p.files = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
  p.on('request', (r) => p.files.push(r.url()));
  await before?.(p);
  await p.goto(URL, { waitUntil: 'load' });
  return p;
}
const close = (p) => p.context().close();

const jobs = {
  async jumps() {
    const p = await open({}, (q) => q.route('**/*.glb', async (r) => { await new Promise((f) => setTimeout(f, 1500)); await r.continue(); }));
    const end = await centre(p, 6);
    await jump(p, end);
    await p.waitForTimeout(400);
    check('slow model: text is readable and the opening picture is gone', (await scene(p)) === 'loading' && (await p.evaluate(() => getComputedStyle(document.querySelector('.poster')).opacity)) === '0');
    await jump(p, 0);
    await jump(p, await centre(p, 3));
    await until(p, 'ready');
    await settled(p);
    check('scene opens at the chapter being read', (await p.getAttribute('.stage canvas', 'data-settled')) === '3.000');
    for (let i = 0; i < 4; i++) { await jump(p, end); await p.waitForTimeout(60); await jump(p, 0); await p.waitForTimeout(60); }
    await settled(p);
    check('eight quick jumps end at the right place', (await p.getAttribute('.stage canvas', 'data-settled')) === '0.000');
    await jump(p, await centre(p, 5));
    await p.waitForTimeout(100);
    await settled(p);
    const f1 = await p.getAttribute('.stage canvas', 'data-frames');
    await p.waitForTimeout(1500);
    check('no drawing while nothing moves', f1 === (await p.getAttribute('.stage canvas', 'data-frames')), `${f1} frames in total`);
    await p.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await p.waitForTimeout(600);
    await jump(p, await centre(p, 2));
    await p.waitForTimeout(200);
    await settled(p);
    check('coming back from the bottom of the page shows the right machine', (await p.getAttribute('.stage canvas', 'data-settled')) === '2.000');
    check('no errors', p.errors.length === 0, p.errors.join(' | '));
    await close(p);
  },
  async recovery() {
    const p = await open();
    await until(p, 'ready');
    await jump(p, await centre(p, 4));
    await settled(p);
    await lose(p);
    await p.waitForTimeout(150);
    await until(p, 'ready');
    await settled(p);
    check('lost graphics once: scene comes back at the same chapter', (await p.getAttribute('.stage canvas', 'data-settled')) === '4.000' && (await isLive(p)));
    await lose(p);
    await until(p, 'stills');
    await p.waitForTimeout(500);
    const title = await p.evaluate(() => { const r = document.querySelector('#vyntravio').parentElement.querySelector('h2').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; });
    check('lost graphics twice: pictures take over and the reader keeps the place', !(await isLive(p)) && title);
    check('no errors', p.errors.length === 0, p.errors.join(' | '));
    await close(p);
    const q = await open({}, (x) => x.route('**/*.glb', (r) => r.abort()));
    await until(q, 'stills');
    check('missing model: pictures take over', !(await isLive(q)) && (await q.locator('.still img').first().isVisible()));
    await close(q);
  },
  async touching() {
    const p = await open();
    await until(p, 'ready');
    const frames = async () => { await p.waitForTimeout(80); await settled(p); return +(await p.getAttribute('.stage canvas', 'data-frames')); };
    const press = async (x, y) => { await p.mouse.move(x, y); const a = await frames(); await p.mouse.click(x, y); return (await frames()) - a; };
    await frames();
    const floor = await press(300, 820), key = await press(894, 700);
    check('a click on a logo key moves it, a click on the floor does nothing', floor < 12 && key > 25, `${key} and ${floor} frames`);
    await jump(p, await centre(p, 4));
    await frames();
    const reel = await press(790, 400);
    check('a click on a reel turns it and it comes to rest', reel > 60, `${reel} frames`);
    await p.mouse.move(700, 20);
    await frames();
    const before = await p.screenshot();
    await p.waitForTimeout(700);
    check('the picture stands still afterwards', before.equals(await p.screenshot()));
    check('no errors', p.errors.length === 0, p.errors.join(' | '));
    await close(p);
  },
  async modes() {
    const p = await open();
    await until(p, 'ready');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForTimeout(400);
    check('reduced motion switched on: pictures', !(await isLive(p)) && (await scene(p)) === 'off');
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await until(p, 'ready');
    check('reduced motion switched off: scene returns', await isLive(p));
    await p.setViewportSize({ width: 1000, height: 800 });
    await p.waitForTimeout(400);
    check('small window: pictures', !(await isLive(p)));
    for (let i = 0; i < 6; i++) { await p.setViewportSize({ width: 1440, height: 900 }); await until(p, 'ready'); await p.setViewportSize({ width: 1000, height: 800 }); await p.waitForTimeout(150); }
    await p.setViewportSize({ width: 1440, height: 900 });
    await until(p, 'ready');
    await p.waitForTimeout(1800);
    check('eight openings and closings without an error', p.errors.length === 0 && (await isLive(p)), p.errors.join(' | '));
    await close(p);
  },
  async devices() {
    const heavy = /\.glb|lightmap|engine|floor|photo-frame|poster/;
    for (const [name, o] of Object.entries({
      phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
      'rotated phone': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
      tablet: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
      'large tablet': { viewport: { width: 1376, height: 1032 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
      'calm computer': { reducedMotion: 'reduce' },
    })) {
      const p = await open(o);
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 40)); } });
      await p.waitForTimeout(300);
      const bad = p.files.filter((f) => heavy.test(f));
      const empty = await p.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).length);
      check(`${name}: no 3D files, all pictures load`, bad.length === 0 && empty === 0 && p.errors.length === 0, [...bad, ...p.errors].join(' '));
      await close(p);
    }
    const d = await open();
    await until(d, 'ready');
    check('computer: phone pictures are not downloaded', !d.files.some((f) => /-(tall|wide)/.test(f)), d.files.filter((f) => /-(tall|wide)/.test(f)).join(' '));
    await close(d);
  },
};
await Promise.all(Object.values(jobs).map((j) => j().catch((e) => check(j.name, false, e.message.split('\n')[0]))));
await b.close();
console.log(results.every(Boolean) ? `ALL ${results.length} PASSED` : `${results.filter((r) => !r).length} OF ${results.length} FAILED`);
