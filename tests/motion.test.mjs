import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, channel, coast, DIALLED, feed, keyDepth, LENGTH, phone, pop, pulse, Spring, START, tap } from '../src/scene/motion.ts';
import { LAST } from '../src/scene/timeline.ts';

const LEVELS = [0.8, 0.46, 0.66, 0.28, 0.94, 0.56];
test('every machine is calm again in less than five seconds', () => {
  assert.equal(LENGTH.length, LAST + 1);
  assert.equal(START.length, LAST + 1);
  for (const l of LENGTH) assert.ok(l > 1 && l < 5);
});
test('a clock runs forward when on, back when off, and stops at both ends', () => {
  let c = 0;
  for (let i = 0; i < 400; i++) c = advance(c, true, 1 / 60, 1);
  assert.equal(c, LENGTH[1]);
  for (let i = 0; i < 400; i++) c = advance(c, false, 1 / 60, 1);
  assert.equal(c, 0);
});
test('at the end of its clock every part stands exactly where it belongs', () => {
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} instead of ${b}`);
  for (const [i, count, columns] of [[0, 12, 6], [1, 5, 5], [3, 5, 5], [4, 6, 6], [5, 7, 7]]) {
    for (let k = 0; k < count; k++) {
      near(keyDepth(0, k, count, columns), 1, `key ${k} at the start`);
      near(keyDepth(LENGTH[i], k, count, columns), 0, `key ${k} of ${i}`);
    }
  }
  const p = phone(LENGTH[2]);
  near(p.lift, 1, 'handset'); near(p.ring, 0, 'bell'); near(p.lamp, 1, 'lamp');
  for (let d = 0; d < 12; d++) near(p.digit(d), 0, `digit ${d}`);
  LEVELS.forEach((l, i) => { const c = channel(LENGTH[3], i, l, 0.06); near(c.slider, l, 'slider'); near(c.light, l, 'meter'); });
  near(feed(LENGTH[1]), 1, 'paper'); near(coast(LENGTH[4]), 1, 'reels'); near(pulse(LENGTH[1])[1], 0, 'pulse');
});
test('at the start of its clock every part is at rest', () => {
  const p = phone(0);
  assert.equal(p.lift, 0); assert.equal(p.ring, 0); assert.equal(p.lamp, 0);
  LEVELS.forEach((l, i) => { const c = channel(0, i, l, 0.06); assert.equal(c.slider, 0.06); assert.equal(c.light, 0); });
  assert.equal(feed(0), 0); assert.equal(coast(0), 0); assert.equal(pulse(0)[1], 0); assert.equal(pop(0), 0); assert.equal(tap(0), 0);
});
test('meters and numbers stay in range while they dance', () => {
  for (let t = 0; t < 4; t += 0.01) {
    LEVELS.forEach((l, i) => { const c = channel(t, i, l, 0.06); assert.ok(c.light >= 0 && c.light <= 1 && c.slider > -0.2 && c.slider < 1.25); });
    for (let k = 0; k < 12; k++) { const d = keyDepth(t, k, 12, 6); assert.ok(d > -0.8 && d < 1.3, `key depth ${d} at ${t}`); }
  }
});
test('the telephone finishes dialling before it rings, and rings before it is answered', () => {
  const last = 0.1 + (DIALLED.length - 1) * 0.16 + 0.2;
  assert.ok(last < 1.16);
  for (let t = 0; t < 2.1; t += 0.02) assert.equal(phone(t).lift, 0);
});
test('a spring comes to rest on its target, also after a long pause', () => {
  const s = new Spring();
  s.v = 3;
  let n = 0;
  while (s.step(0.07, 0.05) && n < 200) n++;
  assert.equal(s.x, 0.07);
  assert.ok(n < 60, `${n} steps`);
});
