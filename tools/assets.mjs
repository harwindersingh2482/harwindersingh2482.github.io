// Turns the Blender output into the small files the website downloads, and reports their sizes.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import sharp from 'sharp';

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('blender/baked/set.glb');
// plain materials have no picture on them: drop their unused first UV set
const PICTURED = new Set(['foam', 'wood', 'keys', 'logos', 'console', 'paper', 'film', 'photo', 'page', 'viewer', 'meter', 'cable']);
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    if (!PICTURED.has(prim.getMaterial()?.getName())) prim.setAttribute('TEXCOORD_0', null);
    for (const target of prim.listTargets()) target.setAttribute('TEXCOORD_0', null);
  }
}
doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
await doc.transform(
  prune({ keepAttributes: true, keepLeaves: true }), dedup({ keepUniqueNames: true }), weld(),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizationVolume: 'mesh' }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write('src/assets/set.glb', doc);

const T = 'blender/textures/', B = 'blender/baked/', A = 'src/assets/';
const jobs = [
  sharp(B + 'lightmap.png').removeAlpha().median(3).blur(0.7).webp({ quality: 80, effort: 6 }).toFile(A + 'lightmap.webp'),
  sharp(B + 'floor.png').removeAlpha().blur(0.8).webp({ quality: 82, smartSubsample: true }).toFile(A + 'floor.webp'),
  sharp(T + 'photo-blazer.webp').resize(1024, 1280, { fit: 'cover' }).webp({ quality: 84, smartSubsample: true }).toFile(A + 'photo-frame.webp'),
  sharp(T + 'harvionyx-home.png').removeAlpha().resize(1280, 853, { fit: 'cover' }).webp({ quality: 80, smartSubsample: true }).toFile(A + 'page.webp'),
  sharp(T + 'viewer.png').removeAlpha().resize(768).webp({ quality: 84 }).toFile(A + 'viewer.webp'),
  sharp(T + 'paper.png').removeAlpha().webp({ quality: 74 }).toFile(A + 'paper.webp'),
  sharp(T + 'film.png').removeAlpha().webp({ quality: 84 }).toFile(A + 'film.webp'),
  sharp(T + 'keys.png').removeAlpha().resize(576).webp({ quality: 80 }).toFile(A + 'keys.webp'),
  sharp(T + 'logos.png').removeAlpha().webp({ quality: 86, smartSubsample: true, effort: 6 }).toFile(A + 'logos.webp'),
  sharp(T + 'console.png').removeAlpha().resize(1280).webp({ quality: 82 }).toFile(A + 'console.webp'),
  sharp(T + 'wood.png').removeAlpha().webp({ quality: 74 }).toFile(A + 'wood.webp'),
];
await Promise.all(jobs);
let total = 0;
for (const f of ['set.glb', 'lightmap.webp', 'floor.webp', 'photo-frame.webp', 'page.webp', 'viewer.webp', 'paper.webp', 'film.webp', 'keys.webp', 'logos.webp', 'console.webp', 'wood.webp']) {
  const s = statSync(A + f).size;
  total += s;
  console.log(f.padEnd(20), (s / 1024).toFixed(1).padStart(8), 'KB');
}
console.log('total'.padEnd(20), (total / 1024).toFixed(1).padStart(8), 'KB');
