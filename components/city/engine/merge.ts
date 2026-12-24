import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Slice } from './yield';

/** The look of a mesh does not depend on being a mesh of its own: plain, solid, not mirrored, nothing hanging below it. */
const plain = (o: T.Object3D): o is T.Mesh<T.BufferGeometry, T.Material> => {
  const m = o as T.Mesh, mt = m.material as T.Material;
  return (
    m.isMesh &&
    !(o instanceof T.InstancedMesh) &&
    !Array.isArray(mt) &&
    !(mt instanceof T.ShaderMaterial) &&
    !mt.transparent &&
    !m.renderOrder &&
    !m.children.length &&
    m.matrixWorld.determinant() > 0 &&
    Object.keys(m.geometry.attributes).sort().join() === 'normal,position,uv'
  );
};

/**
 * Bakes the plain meshes that never move into one mesh per material. The city is made of hundreds of small
 * parts, and a phone or a laptop is held up by the number of draw calls, not by their few triangles.
 * List everything that moves, or is shown and hidden, in `moving`: it stays as it is, with all that hangs below it.
 */
export async function mergeStatic(scene: T.Object3D, moving: T.Object3D[], slice: Slice) {
  const sets = new Map<T.Material, T.Mesh[]>();
  const visit = (o: T.Object3D) => {
    if (moving.includes(o)) return;
    o.children.forEach(visit);
    if (plain(o)) sets.set(o.material, [...(sets.get(o.material) ?? []), o]);
  };
  scene.updateMatrixWorld();
  visit(scene);
  for (const [mt, parts] of Array.from(sets)) {
    if (parts.length < 2) continue;
    const baked = parts.map((m) => {
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      return g;
    });
    scene.add(new T.Mesh(mergeGeometries(baked), mt));
    parts.forEach((m) => m.removeFromParent());
    await slice();
  }
}
