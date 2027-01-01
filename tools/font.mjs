// Keeps the letters and the width/weight range this page uses.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';
mkdirSync('src/assets/fonts', { recursive: true });
const text = Array.from({ length: 0x17f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).join('') + '–—‘’“”…•€©&';
const out = await subsetFont(readFileSync('node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2'), text, {
  targetFormat: 'woff2', variationAxes: { wdth: { min: 100, max: 125, default: 100 }, wght: { min: 400, max: 800, default: 400 } },
});
writeFileSync('src/assets/fonts/mona-sans.woff2', out);
console.log('font', (out.length / 1024).toFixed(1), 'KB');
