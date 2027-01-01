import {
  LinearFilter, Mesh, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
  type Object3D, type Texture,
} from 'three';
import { loadAll } from './assets.ts';
import { createMaterials, floorMaterial, MUSTARD } from './materials.ts';
import { Rig } from './rig.ts';
import { studioTexture } from './studio.ts';
import { approach, clamp, LAST, lerp, poseAt, smooth } from './timeline.ts';

export interface EngineEvents {
  ready(): void;
  lost(reason: string): void;
}
export interface Engine {
  setProgress(p: number): void;
  /** x, y: -1..1 from the left and the top; `inside` is false when the mouse has left the page */
  setPointer(x: number, y: number, inside: boolean): void;
  /** a click beside the links */
  poke(): void;
  setVisible(on: boolean): void;
  resize(): void;
  dispose(): void;
}

const FLOOR_AREA = 26;
const RAD = Math.PI / 180;
/** Width to height of a window in which a whole machine fits beside its text. Narrower windows get a smaller picture. */
const ROOMY = 1.62;

/** Resolves when the browser has had a chance to respond to input. */
const breathe = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

export async function createEngine(canvas: HTMLCanvasElement, startAt: number, events: EngineEvents, signalAbort: AbortSignal): Promise<Engine> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.setClearColor(MUSTARD, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(29, 1, 0.5, 120);
  const owned: { dispose(): void }[] = [renderer];
  let frame = 0;
  let disposed = false;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    canvas.removeEventListener('webglcontextlost', onLost);
    scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
    for (const o of owned) o.dispose();
  };
  const onLost = (e: Event): void => {
    e.preventDefault();
    if (disposed) return;
    dispose();
    events.lost('context');
  };
  canvas.addEventListener('webglcontextlost', onLost);
  const check = (): void => {
    if (signalAbort.aborted || disposed) {
      dispose();
      throw new DOMException('scene no longer needed', 'AbortError');
    }
  };

  try {
    const { root, textures } = await loadAll(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    check();
    await breathe();
    const pmrem = new PMREMGenerator(renderer);
    const sky = studioTexture();
    const env = pmrem.fromEquirectangular(sky);
    sky.dispose();
    pmrem.dispose();
    scene.environment = env.texture;
    owned.push(env);
    await breathe();
    check();

    textures.lightmap.generateMipmaps = false;
    textures.lightmap.minFilter = LinearFilter;
    const { byName, closing, live } = createMaterials(textures);
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const named = (o.material as { name: string }).name;
      let node: Object3D | null = o;
      let last = false;
      while (node) {
        last ||= node.name === 'cable_5';
        node = node.parent;
      }
      const m = last ? closing : byName.get(named);
      if (!m) throw new Error(`no material for ${named}`);
      o.material = m;
      o.frustumCulled = named !== 'cord';
    });
    owned.push(...byName.values(), closing);
    scene.add(root);

    const floor = new Mesh(new PlaneGeometry(FLOOR_AREA, FLOOR_AREA), floorMaterial(textures.floor));
    // flipY is off for every picture: turn the plane's v axis instead
    const uv = floor.geometry.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    floor.rotation.x = -Math.PI / 2;
    floor.renderOrder = -1;
    scene.add(floor);
    owned.push(floor.material);

    for (const t of Object.values(textures) as Texture[]) {
      owned.push(t);
      renderer.initTexture(t);
      await breathe();
      check();
    }
    const rig = new Rig(root, live, clamp(startAt, 0, LAST), startAt < 0.3);
    owned.push(...rig.owned);

    // ---- state
    let target = clamp(startAt, 0, LAST);
    let current = target;
    let intro = target < 0.3 ? 0 : 1;
    let px = 0, py = 0, cx = 0, cy = 0;
    let inside = false;
    let visible = true;
    let running = false;
    let then = 0;
    let quality = 1;
    let slow = 0, frames = 0;
    const eye = new Vector3(), look = new Vector3();

    const place = (): void => {
      const pose = poseAt(current);
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      // narrow windows: the opening gets smaller around the middle, exactly like its poster; later the camera steps back
      const tight = Math.max(1, ROOMY / aspect);
      const along = smooth(0.5, 1, current);
      const fit = lerp(1, tight, along);
      const heading = (pose.heading + cx * 3.2) * RAD;
      const a = pose.angle * RAD;
      look.set(Math.sin(a) * pose.ring, pose.look, -Math.cos(a) * pose.ring);
      eye.set(look.x - Math.sin(heading) * pose.dist * fit, pose.look + (pose.height - pose.look) * fit - cy * 0.34, look.z + Math.cos(heading) * pose.dist * fit);
      camera.fov = (2 / RAD) * Math.atan(Math.tan((pose.fov * RAD) / 2) * lerp(tight, 1, along));
      camera.aspect = aspect;
      camera.position.copy(eye);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] = -pose.shift;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
    };
    const draw = (): void => {
      rig.pose(current, intro);
      place();
      renderer.render(scene, camera);
      frames++;
    };
    const setSize = (q: number): void => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2) * q;
      renderer.setPixelRatio(ratio);
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    };

    const tick = (now: number): void => {
      if (disposed) return;
      const gap = then ? now - then : 16;
      const dt = Math.min(0.05, gap / 1000);
      then = now;
      current = approach(current, target, dt);
      cx = approach(cx, px, dt, 5);
      cy = approach(cy, py, dt, 5);
      if (intro < 1) intro = Math.min(1, intro + dt / 1.5);
      rig.point(camera, current, px, -py, inside);
      const busy = rig.advance(current, dt);
      draw();

      // keep movement smooth on weaker graphics: fewer pixels while moving, all of them at rest.
      // `slow` counts the late frames of the last seconds, so short stalls that keep coming back are noticed too
      if (gap < 200) {
        slow = slow * Math.exp(-dt / 2.5) + (gap > 24 ? 1 : 0);
        if (slow > 4.5 && quality > 0.5) {
          quality = Math.max(0.5, quality - 0.17);
          slow = 0;
          setSize(quality);
          draw();
        }
      }
      if (!busy && current === target && cx === px && cy === py && intro === 1) {
        if (quality < 1) {
          setSize(1);
          draw();
        }
        stop();
      } else {
        frame = requestAnimationFrame(tick);
      }
    };
    const stop = (): void => {
      running = false;
      then = 0;
      cancelAnimationFrame(frame);
      canvas.dataset.settled = current.toFixed(3);
      canvas.dataset.frames = String(frames);
    };
    const wake = (): void => {
      if (running || disposed || !visible) return;
      running = true;
      delete canvas.dataset.settled;
      if (quality < 1) setSize(quality);
      frame = requestAnimationFrame(tick);
    };

    setSize(1);
    rig.pose(current, intro);
    place();
    await renderer.compileAsync(scene, camera);
    check();
    draw();
    events.ready();
    wake();

    return {
      setProgress(p) {
        const next = clamp(p, 0, LAST);
        if (next === target) return;
        target = next;
        wake();
      },
      setPointer(x, y, now) {
        px = clamp(x, -1, 1);
        py = clamp(y, -1, 1);
        inside = now;
        wake();
      },
      poke() {
        rig.poke();
        wake();
      },
      setVisible(on) {
        if (on === visible) return;
        visible = on;
        if (on) {
          current = target; // come back to where the page is now, without a catch-up flight
          wake();
        } else if (running) {
          stop();
        }
      },
      resize() {
        setSize(running ? quality : 1);
        draw();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
