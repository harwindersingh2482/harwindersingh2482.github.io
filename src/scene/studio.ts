import { DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace, RGBAFormat } from 'three';

/** The softbox studio of the Blender renders (blender/studio.py), rebuilt in code: no download. Softer edges and a calmer
 *  floor colour, because the browser blurs reflections per material and does not see the real floor fall away. */
const GROUND = [0.44, 0.33, 0.17] as const;
const BOXES = [
  [141, 50, 30, 16, 5.2], [20, 32, 9, 30, 2.6], [262, 34, 34, 7, 2.2],
  [-60, 62, 20, 12, 1.6], [90, 20, 40, 5, 1.3], [200, 22, 7, 22, 2.0], [246, 58, 15, 9, 0.75], [214, 44, 9, 6, 0.5],
] as const;

const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function studioTexture(w = 256, h = 128): DataTexture {
  const data = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const el = ((y + 0.5) / h - 0.5) * 180;
    const up = step(-4, 6, el);
    const sky = 0.2 + 0.34 * step(0, 90, el);
    const squeeze = Math.cos((Math.min(80, Math.max(-80, el)) * Math.PI) / 180);
    for (let x = 0; x < w; x++) {
      const az = -((x + 0.5) / w - 0.5) * 360;
      let light = 0;
      for (const [a, e, bw, bh, b] of BOXES) {
        const da = Math.abs(((((az - a + 180) % 360) + 360) % 360) - 180) * squeeze;
        light += (1 - step(bw * 0.55, bw * 1.35, da)) * (1 - step(bh * 0.5, bh * 1.4, Math.abs(el - e))) * b;
      }
      const o = (y * w + x) * 4;
      const tint = [1, 0.97, 0.92];
      const warm = [1, 0.975, 0.94];
      for (let c = 0; c < 3; c++) {
        data[o + c] = DataUtils.toHalfFloat(GROUND[c]! * (1 - up) + sky * tint[c]! * up + light * warm[c]!);
      }
      data[o + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const t = new DataTexture(data, w, h, RGBAFormat, HalfFloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.colorSpace = LinearSRGBColorSpace;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
