import { test } from 'node:test';
import assert from 'node:assert/strict';
import { active, afterFailure, approach, clamp, LAST, poseAt, POSES, progressAt, reading, signal, STOPS, travel } from '../src/scene/timeline.ts';

const centres = [500, 1900, 3400, 4900, 6400, 7900, 9400];

test('progress: start, chapter centres, halfway, past the end', () => {
  assert.equal(progressAt(0, centres), 0);
  centres.forEach((c, i) => assert.equal(progressAt(c, centres), i));
  assert.equal(progressAt(1200, centres), 0.5);
  assert.equal(progressAt(99999, centres), LAST);
});
test('progress survives empty, equal and invalid measurements', () => {
  assert.equal(progressAt(100, []), 0);
  assert.equal(progressAt(NaN, centres), 0);
  assert.ok(Number.isFinite(progressAt(100, [100, 100, 100])));
});
test('the camera rests at every chapter and never moves backwards', () => {
  for (let i = 0; i <= LAST; i++) {
    assert.equal(travel(i), i);
    if (i < LAST) assert.equal(travel(i + 0.18), i);
  }
  let last = -1;
  for (let p = 0; p <= LAST; p += 0.01) { assert.ok(travel(p) >= last); last = travel(p); }
});
test('there is one pose per chapter and poses are hit exactly', () => {
  assert.equal(POSES.length, STOPS.length);
  POSES.forEach((pose, i) => { for (const k of Object.keys(pose)) assert.ok(Math.abs(poseAt(i)[k] - pose[k]) < 1e-9, `${i} ${k}`); });
});
test('poses are continuous: no jump anywhere on the page', () => {
  let prev = poseAt(0);
  for (let p = 0.002; p <= LAST; p += 0.002) {
    const now = poseAt(p);
    assert.ok(Math.abs(now.angle - prev.angle) < 1, `angle jump at ${p}`);
    assert.ok(Math.abs(now.height - prev.height) < 0.5, `height jump at ${p}`);
    prev = now;
  }
});
test('the signal only moves forward with the page, and closes the ring at the end', () => {
  let last = -1;
  for (let p = 0; p <= LAST; p += 0.005) { const s = signal(p); assert.ok(s >= last - 1e-9, `back at ${p}`); last = s; }
  assert.equal(signal(LAST), 1);
  assert.ok(signal(5) <= 5 / LAST + 1e-9, 'the last stretch must not show before chapter 5 is over');
});
test('machines are off before their chapter and on when it is centred', () => {
  for (let i = 1; i <= 5; i++) { assert.equal(active(i - 0.6, i), 0); assert.equal(active(i, i), 1); assert.equal(active(LAST, i), 1); }
});
test('only one chapter can be read at a time', () => {
  for (let p = 0; p <= LAST; p += 0.01) {
    const shown = STOPS.map((_, i) => reading(p, i)).filter((o) => o > 0.5);
    assert.ok(shown.length <= 1);
  }
});
test('movement ends exactly at the target, in both directions, and a long pause cannot overshoot', () => {
  for (const [from, to] of [[0, 6], [6, 0], [2.3, 2.9]]) {
    let v = from;
    for (let i = 0; i < 400 && v !== to; i++) v = approach(v, to, 1 / 60);
    assert.equal(v, to);
  }
  assert.equal(approach(0, 1, 300), approach(0, 1, 0.05));
});
test('clamp rejects invalid numbers', () => { assert.equal(clamp(NaN), 0); assert.equal(clamp(Infinity), 0); assert.equal(clamp(3), 1); });
test('a lost graphics context is retried once, then the pictures take over', () => {
  assert.equal(afterFailure(0), 'retry');
  assert.equal(afterFailure(1), 'stills');
});
