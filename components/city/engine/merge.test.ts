import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStatic } from './merge';

const now = async () => {};

/** Every corner of every triangle below `root` in world space, with its normal, in a fixed order. */
function corners(root: T.Object3D) {
  const out: string[] = [], p = new T.Vector3(), n = new T.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const g = o.geometry as T.BufferGeometry, nm = new T.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < (g.index ?? g.attributes.position).count; i++) {
      const k = g.index ? g.index.getX(i) : i;
      p.fromBufferAttribute(g.attributes.position, k).applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(g.attributes.normal, k).applyMatrix3(nm).normalize();
      out.push([...p.toArray(), ...n.toArray()].map((v) => (Math.round(v * 1e3) / 1e3 + 0).toFixed(3)).join(' '));
    }
  });
  return out.sort();
}

const meshes = (s: T.Scene) => {
  const l: T.Mesh[] = [];
  s.traverse((o) => o instanceof T.Mesh && l.push(o));
  return l;
};

describe('mergeStatic', () => {
  it('draws the same triangles with one mesh per material', async () => {
    const s = new T.Scene(), g = new T.Group(), stone = new T.MeshStandardMaterial(), neon = new T.MeshBasicMaterial();
    g.position.set(4, 2, -300);
    g.rotation.y = 0.7;
    s.add(g);
    for (const [mt, geo] of [[stone, new T.BoxGeometry(1, 2, 3)], [neon, new T.PlaneGeometry(2, 1)], [stone, new T.CylinderGeometry(1, 1, 2, 6).toNonIndexed()], [neon, new T.BoxGeometry()]] as const) {
      const m = new T.Mesh(geo, mt);
      m.position.set(g.children.length * 3, 1, 0);
      m.rotation.set(0.3, 0.2, 0.1);
      m.scale.set(1, 2, 0.5);
      g.add(m);
    }
    const before = corners(s);
    await mergeStatic(s, [], now);
    expect(meshes(s).map((m) => m.material)).toEqual([stone, neon]);
    expect(corners(s)).toEqual(before);
  });

  it('leaves alone what moves or would look different', async () => {
    const s = new T.Scene(), mt = new T.MeshBasicMaterial(), glass = new T.MeshBasicMaterial({ transparent: true }), sh = new T.ShaderMaterial(), box = new T.BoxGeometry();
    const hand = new T.Group(), mirrored = new T.Mesh(box, mt);
    hand.add(new T.Mesh(box, mt), new T.Mesh(box, mt));
    mirrored.scale.x = -1;
    s.add(hand, mirrored, new T.Mesh(box, glass), new T.Mesh(box, glass), new T.Mesh(box, sh), new T.Mesh(box, sh), new T.InstancedMesh(box, mt, 2), new T.InstancedMesh(box, mt, 2), new T.Mesh(box, mt));
    const before = meshes(s);
    await mergeStatic(s, [hand], now);
    expect(meshes(s)).toEqual(before);
  });
});
