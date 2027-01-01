import {
  Color, DataTexture, DoubleSide, FrontSide, LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, MeshStandardMaterial,
  RedFormat, RepeatWrapping, type IUniform, type Material, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three';

/** Brightness that 255 stands for in the baked lightmap (LM_MAX in blender/bake.py). */
const LIGHT_RANGE = 1.5;
export const MUSTARD = '#e5a91f';

export interface Textures {
  lightmap: Texture; floor: Texture; photo: Texture; page: Texture; viewer: Texture;
  paper: Texture; film: Texture; keys: Texture; logos: Texture; console: Texture; wood: Texture;
}

export interface Live {
  head: IUniform<number>;
  /** a bright spot that runs along the lit cable: place, strength */
  pulse: IUniform<number[]>;
  paper: IUniform<number>;
  film: IUniform<number>;
  levels: IUniform<number[]>;
  lamp: Color;
}

type Patch = (shader: WebGLProgramParametersWithUniforms) => void;
const swap = (s: WebGLProgramParametersWithUniforms, from: string, to: string): void => {
  if (!s.fragmentShader.includes(from)) throw new Error(`shader part missing: ${from}`);
  s.fragmentShader = s.fragmentShader.replace(from, to);
};

/** Diffuse light comes from the bake only; reflections fade where the bake is dark, as they do in reality. */
const bakedLight: Patch = (s) => {
  swap(s, '#include <lights_fragment_maps>', `
    vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
    irradiance += lightMapTexel.rgb * lightMapIntensity;
    radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);
  swap(s, '#include <aomap_fragment>', `
    float bakedLevel = dot( lightMapTexel.rgb, vec3( 0.3333 ) ) * ${LIGHT_RANGE.toFixed(2)};
    reflectedLight.indirectSpecular *= mix( 0.18, 1.0, smoothstep( 0.02, 0.62, bakedLevel ) );`);
};

/** Cables, cord and film move or change, so they get a simple sky and floor light instead of a bake. */
const openLight: Patch = (s) => {
  swap(s, '#include <lights_fragment_maps>', `
    vec3 worldN = inverseTransformDirection( geometryNormal, viewMatrix );
    irradiance += PI * mix( vec3( 0.40, 0.25, 0.11 ), vec3( 0.98, 0.96, 0.93 ), 0.5 + 0.5 * worldN.y );
    radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);
};

function foamRelief(): DataTexture {
  const n = 128;
  const data = new Uint8Array(n * n);
  let seed = 11;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = seed & 255;
  }
  const t = new DataTexture(data, n, n, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(3, 2);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createMaterials(tex: Textures): { byName: Map<string, Material>; closing: Material; live: Live } {
  const live: Live = {
    head: { value: 0 }, pulse: { value: [0, 0] }, paper: { value: 0 }, film: { value: 0 }, levels: { value: [0, 0, 0, 0, 0, 0] }, lamp: new Color('#3b0f08'),
  };
  const byName = new Map<string, Material>();

  const solid = (name: string, color: string, roughness: number, extra: Partial<MeshStandardMaterial> = {}, patch?: Patch): MeshStandardMaterial => {
    const m = new MeshStandardMaterial({ color, roughness, metalness: 0, lightMap: tex.lightmap, lightMapIntensity: Math.PI * LIGHT_RANGE, side: FrontSide });
    Object.assign(m, extra);
    m.onBeforeCompile = (s) => { bakedLight(s); patch?.(s); };
    m.customProgramCacheKey = () => `baked-${patch ? name : 'plain'}`;
    byName.set(name, m);
    return m;
  };
  solid('black', '#1a1713', 0.46);
  solid('rubber', '#15120f', 0.82);
  solid('foam', '#1b1815', 0.92, { bumpMap: foamRelief(), bumpScale: 2.4 });
  solid('bone', '#f2ecdf', 0.42);
  solid('red', '#e0391b', 0.36);
  solid('steel', '#cfcbc3', 0.26, { metalness: 1 });
  solid('wood', '#ffffff', 0.42, { map: tex.wood });
  solid('keys', '#ffffff', 0.42, { map: tex.keys });
  solid('logos', '#ffffff', 0.4, { map: tex.logos });
  solid('console', '#ffffff', 0.5, { map: tex.console });
  const film = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, map: tex.film, side: DoubleSide });
  film.customProgramCacheKey = () => 'film';
  film.onBeforeCompile = (s) => {
    openLight(s);
    s.uniforms.uFilm = live.film;
    s.fragmentShader = `uniform float uFilm;\n${s.fragmentShader}`;
    swap(s, '#include <map_fragment>', 'diffuseColor *= texture2D( map, vMapUv + vec2( uFilm, 0.0 ) );');
  };
  byName.set('film', film);
  solid('paper', '#ffffff', 0.8, { map: tex.paper, side: DoubleSide }, (s) => {
    s.uniforms.uPaper = live.paper;
    s.fragmentShader = `uniform float uPaper;\n${s.fragmentShader}`;
    swap(s, '#include <map_fragment>', `
      vec2 sheet = vMapUv - vec2( 0.0, uPaper );
      if ( sheet.y < 0.0 ) discard;
      diffuseColor *= gl_FrontFacing ? texture2D( map, sheet ) : vec4( 0.91, 0.87, 0.79, 1.0 );`);
  });

  const picture = (name: string, map: Texture): void => {
    byName.set(name, new MeshBasicMaterial({ map, toneMapped: false }));
  };
  picture('photo', tex.photo);
  picture('page', tex.page);
  picture('viewer', tex.viewer);

  const meter = new MeshBasicMaterial({ toneMapped: false });
  meter.defines = { USE_UV: '' };
  meter.onBeforeCompile = (s) => {
    s.uniforms.uLevels = live.levels;
    s.fragmentShader = `uniform float uLevels[6];\n${s.fragmentShader}`;
    swap(s, '#include <map_fragment>', `
      int channel = int( clamp( floor( vUv.x * 6.0 ), 0.0, 5.0 ) );
      float segment = floor( ( 1.0 - vUv.y ) * 10.0 ) + 0.5;
      float on = step( segment, uLevels[ channel ] * 10.0 );
      diffuseColor.rgb = mix( vec3( 0.033, 0.008, 0.004 ), vec3( 1.0, 0.107, 0.024 ), on );`);
  };
  byName.set('meter', meter);
  const lamp = new MeshBasicMaterial({ toneMapped: false });
  lamp.color = live.lamp;
  byName.set('led', lamp);

  const cable = (closing: boolean): MeshStandardMaterial => {
    const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.38 });
    m.defines = { ...m.defines, USE_UV: '' };
    m.onBeforeCompile = (s) => {
      openLight(s);
      s.uniforms.uHead = live.head;
      s.uniforms.uPulse = live.pulse;
      s.fragmentShader = `uniform float uHead;\nuniform float uPulse[2];\n${s.fragmentShader}`;
      swap(s, '#include <map_fragment>', `
        ${closing ? 'if ( vUv.x > uHead ) discard;' : ''}
        float lit = 1.0 - smoothstep( uHead - 0.0006, uHead + 0.0006, vUv.x );
        diffuseColor.rgb = mix( vec3( 0.0103, 0.0086, 0.0065 ), vec3( 0.745, 0.041, 0.011 ), lit );`);
      swap(s, '#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vec3( 1.0, 0.28, 0.10 ) * lit * exp( - max( 0.0, uHead - vUv.x ) * 210.0 ) * 1.1;
        totalEmissiveRadiance += vec3( 1.0, 0.46, 0.20 ) * lit * uPulse[1] * exp( - abs( uPulse[0] - vUv.x ) * 230.0 ) * 1.5;`);
    };
    m.customProgramCacheKey = () => `cable-${closing}`;
    return m;
  };
  byName.set('cable', cable(false));
  const cord = new MeshStandardMaterial({ color: '#1a1713', roughness: 0.42 });
  cord.onBeforeCompile = openLight;
  cord.customProgramCacheKey = () => 'cord';
  byName.set('cord', cord);
  return { byName, closing: cable(true), live };
}

export function floorMaterial(map: Texture): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: MUSTARD, map, toneMapped: false });
  m.dithering = true;
  return m;
}
