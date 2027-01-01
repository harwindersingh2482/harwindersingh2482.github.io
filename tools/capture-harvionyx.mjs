// Captures the public Harvionyx homepage for the web model. Declines analytics cookies first.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
await p.goto('https://harvionyx.com', { waitUntil: 'load', timeout: 30000 });
await p.getByRole('button', { name: 'No thanks' }).click({ timeout: 8000 }).catch(() => console.log('no cookie question'));
await p.waitForTimeout(6000);
await p.screenshot({ path: 'blender/textures/harvionyx-home.png' });
await b.close();
