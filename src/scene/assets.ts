import { ImageBitmapLoader, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import model from '../assets/set.glb?url';
import lightmap from '../assets/lightmap.webp';
import floor from '../assets/floor.webp';
import photo from '../assets/photo-frame.webp';
import page from '../assets/page.webp';
import viewer from '../assets/viewer.webp';
import paper from '../assets/paper.webp';
import film from '../assets/film.webp';
import keys from '../assets/keys.webp';
import logos from '../assets/logos.webp';
import consoleFace from '../assets/console.webp';
import wood from '../assets/wood.webp';
import type { Textures } from './materials';

const URLS: Record<keyof Textures, string> = { lightmap, floor, photo, page, viewer, paper, film, keys, logos, console: consoleFace, wood };
const REPEATING = new Set<keyof Textures>(['film', 'wood', 'paper']);

async function texture(key: keyof Textures, anisotropy: number): Promise<Texture> {
  const loader = new ImageBitmapLoader();
  loader.setOptions({ imageOrientation: 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new Texture(await loader.loadAsync(URLS[key]));
  t.flipY = false;
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = anisotropy;
  if (REPEATING.has(key)) t.wrapS = t.wrapT = RepeatWrapping;
  if (key === 'lightmap') {
    t.channel = 1;
    t.anisotropy = 1;
  }
  t.needsUpdate = true;
  return t;
}

/** Everything or nothing: the scene is only shown once every part has arrived. */
export async function loadAll(anisotropy: number): Promise<{ root: Object3D; textures: Textures }> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const names = Object.keys(URLS) as (keyof Textures)[];
  const [gltf, ...list] = await Promise.all([loader.loadAsync(model), ...names.map((n) => texture(n, anisotropy))]);
  return { root: gltf.scene, textures: Object.fromEntries(names.map((n, i) => [n, list[i]])) as unknown as Textures };
}
