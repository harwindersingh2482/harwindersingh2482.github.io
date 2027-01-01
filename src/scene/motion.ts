/** What the machines do by themselves once they are switched on. Pure maths, tested without a browser.
 *
 *  Every machine has a clock. It runs from 0 to the end while the machine is on, rewinds quickly when it is switched off,
 *  and every pose is a function of that clock. So the same place on the page always ends in the same picture,
 *  and nothing keeps moving for longer than a few seconds. */
import { clamp, lerp, smooth } from './timeline.ts';

/** Seconds each machine is busy after it was switched on. Index = chapter. */
export const LENGTH = [3.1, 3.3, 3.6, 3.5, 3.6, 2.8, 3.4] as const;
/** Page position at which the signal reaches the machine. */
export const START = [0, 0.66, 1.76, 2.72, 3.7, 4.66, 5.72] as const;

export function advance(clock: number, on: boolean, dt: number, i: number): number {
  return clamp(clock + (on ? dt : -dt * 3.2), 0, LENGTH[i]!);
}

/** 0 to 1 like a spring that swings past its goal and comes to rest. */
export function pop(t: number, damping = 7, speed = 21): number {
  if (t <= 0) return 0;
  if (t > 1.4) return 1;
  const swing = 1 - Math.exp(-damping * t) * (Math.cos(speed * t) + (damping / speed) * Math.sin(speed * t));
  return lerp(swing, 1, smooth(0.9, 1.4, t));
}

/** One finger press: down, up, and a small bounce. 0..1 */
export function tap(t: number): number {
  if (t <= 0 || t >= 0.42) return 0;
  return t < 0.2 ? Math.sin((Math.PI * t) / 0.2) : -0.16 * Math.sin((Math.PI * (t - 0.2)) / 0.22);
}

/** How far a logo key stands below its top position, in units of its full travel (negative: it jumps). */
export function keyDepth(t: number, i: number, count: number, columns: number): number {
  const two = count > columns;
  const rank = two ? (i % columns) + Math.floor(i / columns) * 0.5 : i;
  let d = 1 - pop(t - 0.1 - rank * 0.075);
  // then somebody types on it
  const notes = two ? 9 : 5;
  for (let n = 0; n < notes; n++) if ((n * 5 + 2) % count === i) d += 0.72 * tap(t - 1.15 - n * 0.15);
  return d;
}

export const DIALLED = [3, 7, 1, 5, 10, 8] as const;
/** The telephone: dials, rings twice, then the handset goes up. */
export function phone(t: number): { digit(i: number): number; ring: number; lift: number; lamp: number } {
  const bell = (from: number): number => smooth(from, from + 0.05, t) * (1 - smooth(from + 0.34, from + 0.42, t));
  const ring = Math.max(bell(1.16), bell(1.72));
  const lift = pop(t - 2.14, 6.5, 9);
  return {
    digit: (i) => DIALLED.reduce((sum, k, n) => sum + (k === i ? tap(t - 0.1 - n * 0.16) : 0), 0),
    ring, lift, lamp: Math.max(ring, smooth(2.14, 2.3, t)),
  };
}

/** Meter and slider of one channel: the slider swings to its place, the light dances and calms down. */
export function channel(t: number, i: number, level: number, rest: number): { slider: number; light: number } {
  const slider = lerp(rest, level, pop(t - 0.15 - i * 0.09, 6, 12));
  const lively = smooth(0.3, 0.7, t) * (1 - smooth(2.1, 3.3, t));
  const beat = 0.5 + 0.5 * Math.sin(t * (9.5 + i * 1.3) + i * 1.9) * Math.cos(t * (4.1 + i * 0.7) + i);
  return { slider, light: t <= 0 ? 0 : clamp(lerp(slider, lerp(0.12, 1, beat), lively * 0.85)) };
}

/** Paper out of the printer, line by line. 0..1 */
export function feed(t: number, lines = 20): number {
  const done = clamp((t - 0.1) / 2.9) * lines;
  const line = Math.floor(done);
  return Math.min(1, (line + smooth(0.15, 0.75, done - line)) / lines);
}

/** Reels: start, run, coast to a stop. 0..1 */
export function coast(t: number, length = 3.5): number {
  const x = clamp(t / length);
  return smooth(0, 0.16, x) * (1 - (1 - x) ** 2.6);
}

/** Bright spots running along the cable into the machine: [distance still to go 1..0, strength]. */
export function pulse(t: number): [number, number] {
  const k = Math.floor(t / 0.8);
  if (t <= 0 || k > 2) return [0, 0];
  const x = (t - k * 0.8) / 0.8;
  return [1 - x * x * (3 - 2 * x), smooth(0, 0.15, x) * (1 - smooth(0.85, 1, x))];
}

/** A damped spring for everything the mouse touches. Comes to rest exactly on its target. */
export class Spring {
  x = 0;
  v = 0;
  private readonly stiffness: number;
  private readonly damping: number;
  constructor(stiffness = 420, damping = 17) {
    this.stiffness = stiffness;
    this.damping = damping;
  }
  /** true while it is still moving */
  step(target: number, dt: number): boolean {
    if (this.x === target && this.v === 0) return false;
    const n = Math.max(1, Math.ceil(dt * 240));
    for (let i = 0, h = dt / n; i < n; i++) {
      this.v += (this.stiffness * (target - this.x) - this.damping * this.v) * h;
      this.x += this.v * h;
    }
    if (Math.abs(target - this.x) < 0.001 && Math.abs(this.v) < 0.02) {
      this.x = target;
      this.v = 0;
      return false;
    }
    return true;
  }
}
