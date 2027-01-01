import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync('index.html', 'utf8');
const query = readFileSync('src/policy.ts', 'utf8').match(/LIVE_QUERY =\s*'([^']+)'/)[1];

test('the rule for live 3D is the same in the script, the inline script and the first picture', () => {
  assert.equal(html.split(query).length - 1, 2);
});
test('private details stay off the page', () => {
  const words = html.replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, ' ');
  assert.ok(!/\d(?:[\s().+-]*\d){8,}/.test(words.replace(/\S+@\S+/g, '')) && !/tel:/.test(html), 'phone number');
  assert.ok(!/DEPRECATED/i.test(html));
});
test('one h1, every picture has a description, every new tab is safe', () => {
  assert.equal(html.match(/<h1/g).length, 1);
  for (const img of html.match(/<img[^>]+>/g)) assert.match(img, /alt="[^"]{12,}"/);
  for (const a of html.match(/<a [^>]*target="_blank"[^>]*>/g)) assert.match(a, /rel="noopener"/);
});
test('every menu link has a place to go', () => {
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
});
test('no desktop scene files are named in the page itself', () => {
  assert.ok(!/\.glb|lightmap|scene\/engine/.test(html));
});
