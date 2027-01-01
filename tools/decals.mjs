// Renders the printed graphics that are applied to the Blender models (labels, paper, film, screens).
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const font = readFileSync('node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2').toString('base64');
const head = `<style>@font-face{font-family:Mona;src:url(data:font/woff2;base64,${font});font-weight:200 900;font-stretch:75% 125%}
*{box-sizing:border-box;margin:0}body{font-family:Mona;background:transparent;color:#17130e}</style>`;
const out = 'blender/textures/';
const browser = await chromium.launch({ channel: 'msedge' });
const shot = async (name, w, h, html, transparent = false) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(head + html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out + name + '.png', omitBackground: transparent });
  await page.close();
};
// Paper: what the microphone hears, written down.
const lines = ['Okay, notes from today.', 'The call with the client', 'moved to Thursday at ten.', 'Send the summary to', 'everyone before lunch.', '', 'Second thing. The old', 'spreadsheet can go. The', 'numbers now arrive on', 'their own every morning.', '', 'Last one. Record the demo', 'again, and this time keep', 'it under two minutes.', '', 'That is everything.'];
const para = lines.map((l) => `<p style="height:78px">${l || '&nbsp;'}</p>`).join('');
await shot('paper', 720, 2880, `<div style="background:#f5f0e6;width:720px;height:2880px;padding:60px 46px;font-size:48px;font-weight:560;letter-spacing:-.01em;line-height:78px">${para}${para}</div>`);
// Film: eight frames that tile.
const frame = (i) => {
  const bars = Array.from({ length: 15 }, (_, k) => `<i style="width:6px;height:${18 + 62 * Math.abs(Math.sin(k * 0.9 + i * 1.7) * Math.cos(k * 0.31 + i))}px;background:#f5f0e6;border-radius:3px"></i>`).join('');
  const art = [
    `<div style="display:flex;gap:5px;align-items:center">${bars}</div>`,
    `<div style="width:74px;height:74px;border-radius:50%;background:#e0391b"></div>`,
    `<div style="width:120px;display:grid;gap:12px"><b style="height:14px;background:#f5f0e6"></b><b style="height:14px;width:70%;background:#f5f0e6"></b><b style="height:14px;width:86%;background:#e5a91f"></b></div>`,
    `<div style="width:0;height:0;border-left:66px solid #f5f0e6;border-top:40px solid transparent;border-bottom:40px solid transparent"></div>`,
  ][i % 4];
  return `<div style="position:absolute;left:${i * 256 + 14}px;top:44px;width:228px;height:168px;border-radius:12px;background:${['#3a2c20', '#e5a91f', '#26221d', '#a93317'][i % 4]};display:grid;place-items:center">${art}</div>`;
};
const holes = Array.from({ length: 32 }, (_, i) => `<i style="position:absolute;left:${i * 64 + 20}px;width:24px;height:16px;border-radius:4px;background:#f5f0e6;top:14px"></i><i style="position:absolute;left:${i * 64 + 20}px;width:24px;height:16px;border-radius:4px;background:#f5f0e6;top:226px"></i>`).join('');
await shot('film', 2048, 256, `<div style="position:relative;background:#14110d;width:2048px;height:256px">${Array.from({ length: 8 }, (_, i) => frame(i)).join('')}${holes}</div>`);
// Viewer screen on the editing table: a cut in progress.
const wave = Array.from({ length: 64 }, (_, k) => `<i style="flex:1;height:${10 + 84 * Math.abs(Math.sin(k * 0.55) * Math.cos(k * 0.17 + 1))}%;background:#e5a91f;border-radius:4px"></i>`).join('');
await shot('viewer', 1024, 640, `<div style="background:#1b1712;width:1024px;height:640px;padding:44px;color:#f5f0e6;display:grid;grid-template-rows:1fr 120px 44px;gap:28px"><div style="background:#e0391b;border-radius:18px;display:flex;align-items:flex-end;padding:34px 40px;font-size:72px;font-weight:760;font-stretch:112%;letter-spacing:-.03em;line-height:1">and cut.</div><div style="display:flex;gap:6px;align-items:center">${wave}</div><div style="display:grid;grid-template-columns:3fr 2fr 4fr;gap:10px"><b style="background:#f5f0e6;border-radius:8px"></b><b style="background:#8b6a4b;border-radius:8px"></b><b style="background:#f5f0e6;border-radius:8px"></b></div></div>`);
// Telephone keys, 3 x 4 atlas.
await shot('keys', 768, 1024, `<div style="width:768px;height:1024px;background:#f2ecdf;display:grid;grid-template-columns:repeat(3,256px);grid-template-rows:repeat(4,256px)">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((k) => `<div style="display:grid;place-items:center;font-size:138px;font-weight:640;font-stretch:112%;${k === '*' ? 'padding-top:46px;' : ''}">${k}</div>`).join('')}</div>`);
// Console face: channel numbers and scale, 6 channels.
const ch = (i) => `<div style="position:relative;border-left:${i ? 3 : 0}px solid #4a4238"><span style="position:absolute;left:0;right:0;bottom:22px;text-align:center;font-size:58px;font-weight:700;color:#f2ecdf;font-stretch:112%">${i + 1}</span>${Array.from({ length: 11 }, (_, t) => `<i style="position:absolute;left:24px;width:${t % 5 === 0 ? 30 : 18}px;height:4px;top:${43 + t * 4.4}%;background:#a79c8a"></i>`).join('')}</div>`;
await shot('console', 1536, 1152, `<div style="width:1536px;height:1152px;background:#1a1713;display:grid;grid-template-columns:repeat(6,1fr)">${[0, 1, 2, 3, 4, 5].map(ch).join('')}</div>`);
// The real homepage of harvionyx.com for the web model.
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto('https://harvionyx.com', { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(7000);
  await page.screenshot({ path: out + 'harvionyx-home.png' });
  await page.close();
} catch (e) { console.log('live site capture failed:', e.message); }
await browser.close();
console.log('decals done');
