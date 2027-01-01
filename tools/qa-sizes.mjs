// Layout check on many screen sizes: sideways overflow, cut-off text, covered buttons, small touch targets. Pictures go to review/size-*.png.
import { chromium } from 'playwright-core';
const URL = process.env.URL ?? 'http://localhost:4317';
const touch = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const sizes = [
  [320, 568, touch], [360, 740, touch], [390, 844, touch], [430, 932, touch], [667, 375, touch], [844, 390, touch], [932, 430, touch],
  [600, 960, touch], [768, 1024, touch], [820, 1180, touch], [1024, 1366, touch], [1024, 768, touch], [1180, 820, touch], [1366, 1024, touch],
  [500, 800, {}], [1024, 768, {}], [1100, 700, {}], [1280, 600, {}], [1280, 720, {}], [1366, 768, {}], [1536, 864, {}], [1920, 1080, {}], [2560, 1080, {}], [2560, 1440, {}], [1200, 1000, {}],
];
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let failed = 0;
async function check([width, height, o]) {
  const name = `${width}x${height}${o.isMobile ? 't' : ''}`;
  const c = await b.newContext({ viewport: { width, height }, ...o });
  const p = await c.newPage();
  const bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForTimeout(600);
  const live = await p.evaluate(() => document.documentElement.classList.contains('live'));
  if (live) await p.waitForFunction(() => document.querySelector('.stage').dataset.scene === 'ready', null, { timeout: 30000 }).catch(() => bad.push('scene not ready'));
  bad.push(...await p.evaluate(async () => {
    const out = [];
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    if (document.documentElement.scrollWidth > innerWidth) out.push(`page is ${document.documentElement.scrollWidth - innerWidth}px too wide`);
    const live = document.documentElement.classList.contains('live');
    const menu = document.querySelector('.bar ul').getBoundingClientRect();
    for (const e of document.querySelectorAll('.bar li a')) { const r = e.getBoundingClientRect(); if (r.left < menu.left - 1 || r.right > menu.right + 1 || r.right > innerWidth) out.push(`menu word outside the menu: ${e.textContent}`); if (r.height < 40) out.push(`small menu word: ${r.height.toFixed(0)}px`); }
    const bar = [...document.querySelectorAll('.bar ul, .bar__name')];
    for (const block of document.querySelectorAll('.chapter__text, .about__text, .job, .skills > *, .contact > *')) {
      const chapter = block.closest('.chapter');
      const r0 = (chapter ?? block).getBoundingClientRect();
      scrollTo({ top: chapter && chapter.matches('.chapter--hero') ? 0 : r0.top + scrollY + r0.height / 2 - innerHeight / 2, behavior: 'instant' });
      await wait(60);
      for (const e of block.querySelectorAll('h1, h2, h3, p, a, dd, li')) {
        const r = e.getBoundingClientRect();
        if (!r.width) continue;
        if (r.left < -1 || r.right > innerWidth + 1) out.push(`cut off sideways: ${e.textContent.trim().slice(0, 30)}`);
        if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(`text wider than its box: ${e.textContent.trim().slice(0, 30)}`);
        if (live && chapter && (r.top < 0 || r.bottom > innerHeight)) out.push(`outside the screen: ${e.textContent.trim().slice(0, 30)}`);
        if (live && chapter) for (const n of bar) { const q = n.getBoundingClientRect(); if (getComputedStyle(n).visibility !== 'hidden' && q.width && r.top < q.bottom && r.bottom > q.top && r.left < q.right && r.right > q.left) out.push(`under the menu: ${e.textContent.trim().slice(0, 30)}`); }
        if (e.matches('a.key')) {
          if (r.height < 40) out.push(`small button: ${e.textContent} ${r.height.toFixed(0)}px`);
          const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (r.top > 0 && r.bottom < innerHeight && t && !e.contains(t) && !t.closest('.bar')) out.push(`covered button: ${e.textContent}`);
        }
      }
    }
    // the opening: name and buttons on the first screen, portrait clear of the menu
    scrollTo({ top: 0, behavior: 'instant' });
    await wait(60);
    const last = document.querySelector('.chapter--hero .key').getBoundingClientRect();
    if (last.bottom > innerHeight) out.push('first button below the first screen');
    if (!live && innerWidth > innerHeight) {
      const r = document.querySelector('.poster img').getBoundingClientRect(), q = document.querySelector('.bar ul').getBoundingClientRect();
      if (r.top + r.height * 0.118 < q.bottom) out.push(`menu over the portrait by ${(q.bottom - r.top - r.height * 0.118).toFixed(0)}px`);
    }
    // words and pictures must not overlap where they are stacked
    if (!live && !(innerWidth >= 640 && innerWidth > innerHeight)) for (const c of document.querySelectorAll('.chapter + .chapter')) {
      const a = c.querySelector('.still')?.getBoundingClientRect(), t = c.querySelector('.chapter__text')?.getBoundingClientRect();
      if (a && t && a.bottom > t.top + 40 && t.bottom > a.top + 40) out.push('text on top of picture');
    }
    scrollTo({ top: 0, behavior: 'instant' });
    await wait(200);
    return out;
  }));
  await p.screenshot({ path: `review/size-${name}.png` });
  if (bad.length) failed++;
  console.log(bad.length ? 'FAIL' : 'PASS', name, live ? 'live' : 'pictures', [...new Set(bad)].slice(0, 5).join(' | '));
  await c.close();
}
const queue = [...sizes];
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) { const s = queue.shift(); await check(s).catch((e) => { failed++; console.log('FAIL', s.slice(0, 2).join('x'), e.message.split('\n')[0]); }); } }));
await b.close();
console.log(failed ? `${failed} OF ${sizes.length} SIZES FAILED` : `ALL ${sizes.length} SIZES PASSED`);
