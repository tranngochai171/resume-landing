import * as T from 'three';
import type { Uni } from './world';
import { yieldToMain } from './yield';

// PMREMGenerator internals used to allocate its targets and filter materials ahead of time, so its
// shaders can be compiled asynchronously. Guarded: if a three update renames them, we simply skip that.
type PmremInternals = {
  _setSize?: (size: number) => void;
  _allocateTargets?: () => T.WebGLRenderTarget;
  _blurMaterial?: T.Material | null;
  _ggxMaterial?: T.Material | null;
};

/**
 * The environment slot, filled with a neutral stand-in until the real one is baked: a black environment
 * of the exact size PMREM will produce (adds nothing, like having none). Rendering is identical to "not
 * loaded yet", but every shader is already the final variant, so swapping it in never recompiles mid-ride.
 */
export type AssetSlots = { pmrem: T.PMREMGenerator; envStandIn: T.WebGLRenderTarget | null; filterMaterials: T.Material[] };

const ENV_SIZE = 256;

export function reserveAssetSlots(renderer: T.WebGLRenderer, scene: T.Scene): AssetSlots {
  const pmrem = new T.PMREMGenerator(renderer);
  const p = pmrem as unknown as PmremInternals;
  let envStandIn: T.WebGLRenderTarget | null = null;
  const filterMaterials: T.Material[] = [];
  if (p._setSize && p._allocateTargets) {
    p._setSize(ENV_SIZE);
    envStandIn = p._allocateTargets(); // fresh cube-UV target: zero-initialised, i.e. black
    scene.environment = envStandIn.texture;
    for (const m of [p._blurMaterial, p._ggxMaterial]) if (m) filterMaterials.push(m);
  }
  return { pmrem, envStandIn, filterMaterials };
}

export type CityTextures = { wn: T.Texture | null; dist: T.Texture | null };

/** Start downloading the design's detail textures (road, facades). */
export function fetchTextures(maxAniso: number): Promise<CityTextures> {
  const tl = new T.TextureLoader();
  const tex = (u: string) =>
    new Promise<T.Texture | null>((res) =>
      tl.load(
        '/textures/city/' + u,
        (t) => {
          t.wrapS = t.wrapT = T.RepeatWrapping;
          t.anisotropy = maxAniso;
          res(t);
        },
        undefined,
        () => res(null),
      ),
    );
  return Promise.all([tex('waternormals.jpg'), tex('disturb.jpg')]).then(([wn, dist]) => ({ wn, dist }));
}

/**
 * Put the textures in place of the stand-ins, then bake a PMREM environment of the (now textured)
 * city for the metal surfaces, as the design does. Uploads run one per task; the swaps reuse the
 * warmed-up shaders, so nothing recompiles. Returns every texture/target created, for disposal.
 */
export async function applyAssets(renderer: T.WebGLRenderer, scene: T.Scene, uni: Uni, slots: AssetSlots, texs: CityTextures, hideDuringBake: T.Object3D, isDead: () => boolean) {
  const { wn, dist } = texs;
  const owned = [wn, dist].filter((t): t is T.Texture => !!t);
  const result: { owned: T.Texture[]; env: T.WebGLRenderTarget | null } = { owned, env: null };
  // Decode + upload one texture per task instead of all of them inside one frame.
  for (const t of owned) {
    await yieldToMain();
    if (isDead()) return result;
    renderer.initTexture(t);
  }
  if (dist) {
    uni.uDist.value = dist;
    uni.uTex.value = 1;
  }
  if (wn) uni.uWN.value = wn;
  await yieldToMain();
  if (isDead()) return result;
  try {
    const vis = hideDuringBake.visible;
    hideDuringBake.visible = false;
    result.env = slots.pmrem.fromScene(scene, 0.035, 0.5, 6000, { size: ENV_SIZE });
    hideDuringBake.visible = vis;
    scene.environment = result.env.texture;
    slots.envStandIn?.dispose();
    slots.envStandIn = null;
  } catch (e) {
    console.warn('[city] env', e);
  }
  slots.pmrem.dispose();
  return result;
}
