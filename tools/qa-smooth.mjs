// Frame times while scrolling through the whole scene, and memory after many trips. Needs `npm run preview`.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
for (const [width, height, deviceScaleFactor] of [[1440, 900, 1], [1920, 1080, 2]]) {
  const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor });
  const p = await c.newPage();
  await p.goto(process.env.URL ?? 'http://localhost:4317');
  await p.waitForFunction(() => document.querySelector('.stage').dataset.scene === 'ready', null, { timeout: 30000 });
  await p.waitForTimeout(1800);
  const r = await p.evaluate(async () => {
    const end = document.querySelector('.story').offsetHeight - innerHeight;
    const run = (ms) => new Promise((done) => {
      const gaps = []; const t0 = performance.now(); let last = t0;
      const f = (t) => { gaps.push(t - last); last = t; const k = (t - t0) / ms; scrollTo({ top: end * (k < 0.5 ? k * 2 : 2 - k * 2), behavior: 'instant' }); if (k < 1) requestAnimationFrame(f); else done(gaps.slice(2)); };
      requestAnimationFrame(f);
    });
    const gaps = (await run(10000)).sort((a, z) => a - z);
    gc?.(); const before = performance.memory.usedJSHeapSize;
    for (let i = 0; i < 6; i++) await run(900);
    gc?.(); const after = performance.memory.usedJSHeapSize;
    const at = (q) => gaps[Math.floor(gaps.length * q)].toFixed(1);
    return { frames: gaps.length, median: at(0.5), p95: at(0.95), p99: at(0.99), slowest: gaps.at(-1).toFixed(1), over33ms: gaps.filter((g) => g > 33).length, memoryGrowthMB: ((after - before) / 1048576).toFixed(2) };
  });
  console.log(`${width}x${height} @${deviceScaleFactor}`, JSON.stringify(r));
  await c.close();
}
await b.close();
