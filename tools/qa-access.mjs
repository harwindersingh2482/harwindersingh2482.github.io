// Accessibility rules (axe) and keyboard use, on the live page, the phone page and the tablet page.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const URL = process.env.URL ?? 'http://localhost:4317';
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let bad = 0;
await Promise.all([
  ['live', { viewport: { width: 1440, height: 900 } }],
  ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ['tablet', { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true }],
].map(async ([name, o]) => {
  const c = await b.newContext(o);
  const p = await c.newPage();
  await p.goto(URL, { waitUntil: 'load' });
  if (name === 'live') await p.waitForFunction(() => document.querySelector('.stage').dataset.scene === 'ready', null, { timeout: 30000 });
  // keyboard: every stop is on screen and has a visible ring
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  const stops = [];
  for (let i = 0; i < 24; i++) {
    await p.keyboard.press('Tab');
    await p.evaluate(async () => { const t0 = performance.now(), here = () => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }; while (!here() && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 40)); let y = -1, same = 0; while (same < 4) { same = scrollY === y ? same + 1 : 0; y = scrollY; await new Promise((r) => setTimeout(r, 40)); } });
    const s = await p.evaluate(() => { const e = document.activeElement; if (e === document.body) return null; const r = e.getBoundingClientRect(), t = getComputedStyle(e); let o = 1; for (let n = e; n; n = n.parentElement) o = Math.min(o, +getComputedStyle(n).opacity); return { text: e.textContent.trim(), seen: r.top >= 0 && r.bottom <= innerHeight && o > 0.5 && t.visibility !== 'hidden', ring: t.outlineStyle !== 'none' && parseFloat(t.outlineWidth) >= 2 }; });
    if (!s) break;
    stops.push(s);
  }
  const wrong = stops.filter((s) => !s.seen || !s.ring);
  if (wrong.length) { bad++; console.log('FAIL', name, 'keyboard', JSON.stringify(wrong)); }
  if (stops.length !== 14) { bad++; console.log('FAIL', name, 'keyboard: expected 14 stops, got', stops.length); }
  console.log(name, 'keyboard stops:', stops.map((s) => s.text).join(' > '));
  await p.evaluate(axe);
  const at = name === 'live' ? [0, 1, 3, 6, 7, 9, 10] : [0];
  const found = new Map();
  for (const i of at) {
    await p.evaluate((n) => { const e = [...document.querySelectorAll('.chapter, main > section:not(.story)')][n]; if (!e) return scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }); const r = e.getBoundingClientRect(); scrollTo({ top: n ? r.top + scrollY + r.height / 2 - innerHeight / 2 : 0, behavior: 'instant' }); }, i);
    await p.waitForTimeout(350);
    const r = await p.evaluate(() => window.axe.run(document, { resultTypes: ['violations', 'incomplete'] }));
    for (const v of r.violations) found.set(v.id, `${v.impact}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target).join(', ')})`);
    if (i === 0) console.log(name, 'rules passed:', r.passes.length, ' to judge by eye:', r.incomplete.map((v) => `${v.id} x${v.nodes.length}`).join(', ') || 'none');
  }
  for (const [id, text] of found) { bad++; console.log('FAIL', name, id, text); }
  await c.close();
}));
await b.close();
console.log(bad ? `${bad} PROBLEMS` : 'ACCESS CHECK PASSED');
