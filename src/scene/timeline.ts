/** Pure scroll-to-pose maths. No DOM and no three.js, so that it can be tested on its own. */
import poses from '../poses.json' with { type: 'json' };

export const clamp = (v: number, lo = 0, hi = 1): number => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const STOPS = ['portrait', 'mic', 'phone', 'console', 'film', 'web', 'all'] as const;
export const LAST = STOPS.length - 1;

/** centres: page position of the middle of every chapter. Returns 0..LAST, where n means "chapter n is centred". */
export function progressAt(viewCentre: number, centres: readonly number[]): number {
  if (!Number.isFinite(viewCentre) || centres.length < 2) return 0;
  if (viewCentre <= centres[0]!) return 0;
  for (let i = 1; i < centres.length; i++) {
    const a = centres[i - 1]!;
    const b = centres[i]!;
    if (viewCentre < b) return b > a ? i - 1 + (viewCentre - a) / (b - a) : i - 1;
  }
  return centres.length - 1;
}

/** The camera rests while a chapter is being read and travels in between. */
export function travel(p: number): number {
  const c = clamp(p, 0, LAST);
  const i = Math.min(LAST - 1, Math.floor(c));
  return i + smooth(0.2, 0.8, c - i);
}

export interface Pose {
  /** where the camera looks: distance from the centre of the ring, and the angle on it (degrees) */
  ring: number;
  angle: number;
  /** compass direction of the view (degrees) */
  heading: number;
  dist: number;
  height: number;
  look: number;
  fov: number;
  /** moves the picture sideways so that the text has its own half (-1..1) */
  shift: number;
}

/** Shared with blender/stills.py, so that the still pictures and the live scene are framed alike. */
export const POSES: readonly Pose[] = poses;

export function poseAt(p: number): Pose {
  const c = travel(p);
  const i = Math.min(LAST - 1, Math.floor(c));
  const t = c - i;
  const a = POSES[i]!;
  const b = POSES[i + 1]!;
  const out = {} as Pose;
  for (const k of Object.keys(a) as (keyof Pose)[]) out[k] = lerp(a[k], b[k], t);
  if (i < LAST - 1) {
    // step back a little on the way so that the cable between two machines is seen
    const lift = Math.sin(Math.PI * t);
    out.dist += lift * 1.5;
    out.height += lift * 0.9;
  }
  return out;
}

/** 0 = at rest, 1 = switched on. A machine wakes up while the camera arrives and stays on afterwards. */
export const active = (p: number, stop: number): number => smooth(stop - 0.52, stop - 0.06, p);

/** How far the signal has run along the cable, 0..1 for the whole ring. */
export const signal = (p: number): number => {
  const c = clamp(p, 0, LAST);
  // already on its way to the microphone at the start; a short lead later; exactly at the last socket for chapter 5
  const at = c < 1 ? lerp(0.9, 1.1, c) : c + 0.1 * (1 - smooth(4.4, 4.9, c)) * (c < 4.9 ? 1 : 0);
  return clamp(at / LAST);
};

/** Opacity of a chapter's text: gone before the next machine crosses it. The last one waits until the ring is in view. */
export const reading = (p: number, stop: number): number =>
  stop === LAST ? 1 - smooth(0.1, 0.3, Math.abs(p - stop)) : 1 - smooth(0.22, 0.42, Math.abs(p - stop));

/** Frame-rate independent approach with a limited step, so that waking from idle never jumps past the target. */
export function approach(current: number, target: number, dt: number, rate = 7.5): number {
  const next = current + (target - current) * (1 - Math.exp(-rate * clamp(dt, 0, 0.05)));
  return Math.abs(target - next) < 0.0004 ? target : next;
}

/** One clean restart after a lost graphics context, then the still pictures take over. */
export function afterFailure(attempts: number): 'retry' | 'stills' {
  return attempts < 1 ? 'retry' : 'stills';
}
