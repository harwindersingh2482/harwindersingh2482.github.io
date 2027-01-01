import {
  DataTexture, Group, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3, type Object3D, type PerspectiveCamera,
} from 'three';
import data from '../scene-data.json';
import type { Live } from './materials.ts';
import { advance, channel, coast, feed, keyDepth, LENGTH, phone, pop, pulse, Spring, START, tap } from './motion.ts';
import { clamp, LAST, lerp, signal, smooth, STOPS } from './timeline.ts';

/** Blender is z-up, the web is y-up. */
const TO_WEB = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
const TO_BLENDER = TO_WEB.clone().invert();
const web = (m: number[][]): Matrix4 => new Matrix4().set(...(m.flat() as Parameters<Matrix4['set']>)).premultiply(TO_WEB).multiply(TO_BLENDER);
const pivots = data.pivots as Record<string, number[][]>;
const boards = data.keys as Record<string, { prefix: string; count: number; columns: number }>;
const angles = data.stations as Record<string, { angle: number }>;

/** A moving part: `local` is the movement seen from its own pivot, identity = the pose it was modelled in. */
class Mover {
  readonly holder = new Group();
  readonly local = new Matrix4();
  readonly pivot: Matrix4;
  private readonly back: Matrix4;

  constructor(node: Object3D, name: string) {
    this.pivot = web(pivots[name]!);
    this.back = this.pivot.clone().invert();
    node.parent!.add(this.holder);
    this.holder.add(node);
    this.holder.matrixAutoUpdate = false;
  }

  apply(): void {
    this.holder.matrix.multiplyMatrices(this.pivot, this.local).multiply(this.back);
    this.holder.matrixWorldNeedsUpdate = true;
  }
}

/** Something the mouse can touch. `spring.x` is 0 at rest and about 1 under the pointer. */
interface Touch {
  kind: 'key' | 'digit' | 'fader' | 'layer' | 'reel' | 'handset';
  stop: number;
  index: number;
  centre: Vector3;
  radius: number;
  spring: Spring;
}

/** A soft patch of shadow that travels with a slider. */
function shadowPatch(): { mesh: Mesh; material: MeshBasicMaterial; texture: DataTexture } {
  const n = 48;
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = Math.max(0, Math.abs((x + 0.5) / n - 0.5) * 0.52 - 0.1);
      const dy = Math.max(0, Math.abs((y + 0.5) / n - 0.5) * 0.56 - 0.12);
      px[(y * n + x) * 4 + 3] = 205 * (1 - smooth(0, 0.155, Math.hypot(dx, dy)));
    }
  }
  const texture = new DataTexture(px, n, n);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  const material = new MeshBasicMaterial({ color: 0x000000, map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new Mesh(new PlaneGeometry(0.52, 0.56).rotateX(-Math.PI / 2).translate(0.025, 0, 0.01), material);
  mesh.matrixAutoUpdate = false;
  return { mesh, material, texture };
}

export class Rig {
  readonly owned: { dispose(): void }[] = [];
  private readonly live: Live;
  private readonly clocks: number[];
  private readonly keys: { mover: Mover; stop: number; index: number; count: number; columns: number; turn: number; touch: Touch }[] = [];
  private readonly digits: Mover[];
  private readonly faders: Mover[];
  private readonly layers: Mover[];
  private readonly reels: Mover[];
  private readonly handset: Mover;
  private readonly cord: Mesh[] = [];
  private readonly closing: Object3D[] = [];
  private readonly touches: Touch[] = [];
  private under: Touch | null = null;
  /** turns that the mouse has given the reels, and their speed */
  private spun = 0;
  private spin = 0;
  private readonly restPos = new Vector3();
  private readonly restRot = new Quaternion();
  private readonly pos = new Vector3();
  private readonly rot = new Quaternion();
  private readonly shake = new Quaternion();
  private readonly one = new Vector3(1, 1, 1);
  private readonly axis = new Vector3(0, 0, 1);
  private readonly seen = new Vector3();
  /** direction of the rails that the website layers slide on */
  private readonly rail = new Vector3();

  constructor(root: Object3D, live: Live, p: number, opening: boolean) {
    this.live = live;
    this.clocks = LENGTH.map((l, i) => (p >= START[i]! && !(i === 0 && opening) ? l : 0));
    root.updateMatrixWorld(true);
    const find = (name: string): Object3D => {
      const o = root.getObjectByName(name);
      if (!o) throw new Error(`model part missing: ${name}`);
      return o;
    };
    const mover = (name: string): Mover => new Mover(find(name), name);
    const touch = (m: Mover, kind: Touch['kind'], stop: number, index: number, radius: number, spring = new Spring()): Touch => {
      const centre = new Vector3().setFromMatrixPosition(m.pivot).applyMatrix4(m.holder.parent!.matrixWorld);
      const t = { kind, stop, index, centre, radius, spring };
      this.touches.push(t);
      return t;
    };

    for (const [station, board] of Object.entries(boards)) {
      const stop = STOPS.indexOf(station as (typeof STOPS)[number]);
      for (let index = 0; index < board.count; index++) {
        const m = mover(`mv_${board.prefix}_${index}`);
        this.keys.push({ mover: m, stop, index, count: board.count, columns: board.columns, turn: angles[station]!.angle / 360, touch: touch(m, 'key', stop, index, 0.33) });
      }
    }
    this.digits = Array.from({ length: 12 }, (_, i) => mover(`mv_dial_${i}`));
    this.digits.forEach((d, i) => touch(d, 'digit', 2, i, 0.19));

    this.faders = data.movers.faders.levels.map((_, i) => mover(`mv_fader_${i}`));
    const patch = shadowPatch();
    this.owned.push(patch.material, patch.texture);
    this.faders.forEach((f, i) => {
      const m = i ? patch.mesh.clone() : patch.mesh;
      m.matrix.copy(web(pivots[`mv_fader_${i}`]!));
      f.holder.add(m);
      touch(f, 'fader', 3, i, 0.26, new Spring(160, 9));
    });
    this.reels = [mover('mv_reel_l'), mover('mv_reel_r')];
    this.reels.forEach((r, i) => touch(r, 'reel', 4, i, 0.85));
    this.layers = [0, 1, 2, 3].map((i) => mover(`mv_layer_${i}`));
    this.layers.forEach((l, i) => touch(l, 'layer', 5, i, 0.95, new Spring(190, 13)));

    this.handset = mover('mv_handset');
    touch(this.handset, 'handset', 2, 0, 0.6, new Spring(900, 11));
    web(pivots.mv_handset!).invert().multiply(web(data.movers.handset.rest)).decompose(this.restPos, this.restRot, new Vector3());
    find('cord').traverse((o) => { if (o instanceof Mesh) this.cord.push(o); });
    this.closing.push(find('last_plugs'));
    const first = new Vector3().setFromMatrixPosition(web(pivots.mv_layer_0!));
    this.rail.setFromMatrixPosition(web(pivots.mv_layer_3!)).sub(first).setY(0).normalize();
  }

  private spring(kind: Touch['kind'], index: number): number {
    return this.touches.find((t) => t.kind === kind && t.index === index)!.spring.x;
  }

  /** Lets time pass. True while anything still moves. */
  advance(p: number, dt: number): boolean {
    let moving = false;
    this.clocks.forEach((c, i) => {
      const on = p >= START[i]!;
      const end = on ? LENGTH[i]! : 0;
      // a machine that nobody can see needs no performance
      this.clocks[i] = Math.abs(p - i) > 0.9 ? end : advance(c, on, dt, i);
      moving ||= this.clocks[i] !== end;
    });
    for (const t of this.touches) {
      const goal = t === this.under ? { key: 0.55, digit: 0.8, fader: 1, layer: 1, reel: 0, handset: 0 }[t.kind] : 0;
      if (t.spring.step(goal, dt)) moving = true;
    }
    if (this.spin !== 0) {
      this.spun += this.spin * dt;
      this.spin *= Math.exp(-1.7 * dt);
      if (Math.abs(this.spin) < 0.02) this.spin = 0;
      moving = true;
    }
    return moving;
  }

  /** Finds the part under the pointer (x, y: -1..1, y up), or none. */
  point(camera: PerspectiveCamera, p: number, x: number, y: number, inside: boolean): void {
    let best: Touch | null = null;
    let closest = 1;
    const scale = camera.projectionMatrix.elements[5]!;
    for (const t of this.touches) {
      if (!inside || Math.abs(p - t.stop) > 0.4) continue;
      const depth = this.seen.copy(t.centre).applyMatrix4(camera.matrixWorldInverse).z;
      if (depth > -0.5) continue;
      this.seen.applyMatrix4(camera.projectionMatrix);
      const d = (Math.hypot((this.seen.x - x) * camera.aspect, this.seen.y - y) * -depth) / (scale * t.radius);
      if (d < closest) [best, closest] = [t, d];
    }
    if (best === this.under) return;
    this.under = best;
    if (best?.kind === 'reel') this.spin = Math.max(this.spin, 2.6);
    if (best?.kind === 'handset') best.spring.v += 9;
  }

  /** A click on whatever is under the pointer. */
  poke(): void {
    const t = this.under;
    if (!t) return;
    if (t.kind === 'reel') this.spin += 6;
    else if (t.kind === 'handset') this.clocks[2] = Math.min(this.clocks[2]!, 1.1);
    else if (t.kind === 'key' || t.kind === 'digit') {
      // the press runs on through the neighbours
      for (const o of this.touches) {
        if (o.kind !== t.kind || o.stop !== t.stop) continue;
        o.spring.v += 32 * Math.exp(-o.centre.distanceTo(t.centre) * 1.3);
      }
    } else t.spring.v += 14;
  }

  pose(p: number, intro: number): void {
    const { movers } = data;
    const c = this.clocks;
    const ring = c[LAST]!;

    for (const k of this.keys) {
      let down = keyDepth(c[k.stop]!, k.index, k.count, k.columns);
      // once the ring is closed, one wave runs through every board
      down += 0.9 * tap(ring - 0.3 - k.turn * 1.7 - (k.index % k.columns) * 0.045);
      k.mover.local.makeTranslation(0, -movers.key.drop * Math.min(1.25, down + k.touch.spring.x), 0);
      k.mover.apply();
    }

    const page = 1 - lerp(0.16, 1, feed(c[1]!));
    this.live.paper.value = page * movers.paper.shift;

    const call = phone(c[2]!);
    this.digits.forEach((d, i) => {
      d.local.makeTranslation(0, -0.062 * Math.min(1.1, call.digit(i) + this.spring('digit', i)), 0);
      d.apply();
    });
    const down = 1 - call.lift;
    const rattle = call.ring * Math.sin(c[2]! * 74) + this.spring('handset', 0) * 0.9;
    this.pos.copy(this.restPos).multiplyScalar(down);
    this.pos.y += Math.abs(call.ring * Math.sin(c[2]! * 37)) * 0.05;
    this.rot.identity().slerp(this.restRot, clamp(down)).multiply(this.shake.setFromAxisAngle(this.axis, rattle * 0.06));
    this.handset.local.compose(this.pos, this.rot, this.one);
    this.handset.apply();
    for (const m of this.cord) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = down;
    this.live.lamp.setRGB(lerp(0.05, 1, call.lamp), lerp(0.008, 0.62, call.lamp), lerp(0.004, 0.2, call.lamp));

    const { levels, rest, travel } = movers.faders;
    levels.forEach((level, i) => {
      const { slider, light } = channel(c[3]!, i, level, rest);
      const push = this.spring('fader', i) * (level > 0.7 ? -0.2 : 0.2);
      this.faders[i]!.local.makeTranslation(0, 0, (level - clamp(slider + push, -0.02, 1.03)) * travel);
      this.faders[i]!.apply();
      this.live.levels.value[i] = c[3]! > 0 ? clamp(light + push) : 0;
    });

    const run = (clamp(p, 3.2, 4.9) - 4) * 0.5 + coast(c[4]!) * 1.5 + this.spun * 0.24;
    this.live.film.value = -run * 0.72;
    this.reels.forEach((r, i) => {
      r.local.makeRotationY(run * (i ? 4.6 : 3.8));
      r.apply();
    });

    const { gap, rest: closed } = movers.layers;
    this.layers.forEach((l, i) => {
      const open = pop(c[5]! - 0.1 - (3 - i) * 0.13, 5.5, 10);
      // the plates push each other apart, the last one first
      const d = (i - 1.5) * (lerp(closed, gap, open) - gap);
      l.holder.matrix.makeTranslation(this.rail.x * d, this.spring('layer', i) * 0.16, this.rail.z * d);
      l.holder.matrixWorldNeedsUpdate = true;
    });

    const head = signal(p) * Math.max(intro, smooth(0.1, 0.6, p));
    this.live.head.value = head;
    for (const o of this.closing) o.visible = head > 5 / LAST + 0.004;

    // light runs along the cable into the machine that has just been switched on; at the end once around the ring
    const spot = this.live.pulse.value;
    if (ring > 0) {
      spot[0] = smooth(0.1, 2.3, ring) * 1.02;
      spot[1] = smooth(0.1, 0.3, ring) * (1 - smooth(2.1, 2.3, ring));
    } else {
      const now = clamp(Math.round(p), 1, LAST - 1);
      const [left, strength] = pulse(c[now]!);
      spot[0] = head - left * 0.14;
      spot[1] = strength;
    }
  }
}
