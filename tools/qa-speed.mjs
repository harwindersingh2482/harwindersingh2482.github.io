// node tools/qa-speed.mjs desktop|mobile [runs]   Lighthouse on the finished site.
import { writeFileSync } from 'node:fs';
import { launch } from 'chrome-launcher';
import lighthouse, { desktopConfig } from 'lighthouse';
const [kind = 'desktop', runs = '3'] = process.argv.slice(2);
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const scores = [];
for (let i = 0; i < +runs; i++) {
  const chrome = await launch({ chromePath: edge, chromeFlags: ['--headless=new', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const r = await lighthouse(process.env.URL ?? 'http://localhost:4317', { port: chrome.port, output: 'json', logLevel: 'error' }, kind === 'desktop' ? desktopConfig : undefined);
  const a = r.lhr.audits;
  console.log(kind, Object.values(r.lhr.categories).map((c) => `${c.title} ${Math.round(c.score * 100)}`).join('  '), `| LCP ${a['largest-contentful-paint'].displayValue} TBT ${a['total-blocking-time'].displayValue} CLS ${a['cumulative-layout-shift'].displayValue} size ${a['total-byte-weight'].displayValue}`);
  for (const c of Object.values(r.lhr.categories)) for (const f of c.auditRefs) { const x = a[f.id]; if (i === 0 && f.weight > 0 && x.score !== null && x.score < 0.9) console.log('   below 90:', c.title, f.id, x.displayValue ?? ''); }
  scores.push(r.lhr);
  await chrome.kill();
}
writeFileSync(`review/lighthouse-${kind}.json`, JSON.stringify(scores));
