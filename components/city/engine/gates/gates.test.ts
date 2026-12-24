import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { homePath, racePath, type Path } from '../flight';
import { laneLimit } from '../pure';
import { kerbLane } from '../street/crowd';
import { benThanh } from './benThanh';
import { cauRong } from './cauRong';
import { chuaCau } from './chuaCau';
import { khueVanCac } from './khueVanCac';
import { Kit } from './kit';
import { ngoMon } from './ngoMon';
import type { GateMaterials } from './paint';

const mat = () => new T.MeshStandardMaterial();
/** The gates only need to tell materials apart here; painting the real ones takes a browser. */
const mats = () => {
  const cap = mat(), under = mat(), roof = () => ({ tile: mat(), ends: mat(), under, cap });
  return { roof, hoiAn: roof(), cap, under, lime: mat(), leaf: mat(), leaves: mat(), water: mat(), plaster: mat, mosaic: mat, ashlar: mat, brick: mat, stone: mat(), slabs: mat(), glow: new T.MeshBasicMaterial(), pieces: (_w: number, _h: number, _seed: number, _draw: unknown, o?: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial(o) } as unknown as GateMaterials;
};
const built = async (make: (k: Kit) => void) => {
  const k = new Kit(), g = new T.Group();
  make(k);
  await k.build(g, async () => {});
  return g.children as T.Mesh[];
};
/** Calls `fn` with the three corners of every triangle and their directions. */
const triangles = (meshes: T.Mesh[], fn: (p: T.Vector3[], n: T.Vector3[]) => void) => {
  for (const { geometry: g } of meshes)
    for (let i = 0; i < g.index!.count; i += 3) {
      const ix = [0, 1, 2].map((o) => g.index!.getX(i + o));
      fn(...(['position', 'normal'].map((a) => ix.map((o) => new T.Vector3().fromBufferAttribute(g.attributes[a], o))) as [T.Vector3[], T.Vector3[]]));
    }
};

describe('kit', () => {
  it('turns every side of a block outwards, mirrored or not', async () => {
    const meshes = await built((k) => k.both(() => k.box(mat(), 2, 4, 6, 10, 3, 5, 0.7)));
    let n = 0;
    triangles(meshes, (p, d) => {
      const centre = new T.Vector3(Math.sign(p[0].x) * 10, 3, 5), face = new T.Triangle(...(p as [T.Vector3, T.Vector3, T.Vector3])).getNormal(new T.Vector3());
      expect(face.dot(p[0].clone().sub(centre))).toBeGreaterThan(0);
      expect(face.dot(d[0])).toBeGreaterThan(0.99);
      n++;
    });
    expect(n).toBeGreaterThan(20);
  });

  it('sweeps the eaves up at the corners', async () => {
    const m = mat(), [roof] = await built((k) => k.roof({ tile: m, ends: m, under: m, cap: m }, 0, 10, 0, [4, 1], [8, 5], 3, 1.5));
    const p = roof.geometry.attributes.position, y = (x: number, z: number) => {
      let best = 0, d = Infinity;
      for (let i = 0; i < p.count; i++) {
        const e = Math.hypot(p.getX(i) - x, p.getZ(i) - z);
        if (e < d) [d, best] = [e, p.getY(i)];
      }
      return best;
    };
    expect(y(9, 6)).toBeGreaterThan(y(0, 5) + 1);
  });

  it('lights what faces a lamp within its reach', async () => {
    const [m] = await built((k) => {
      k.lamp([0, 1, 4], [1, 1, 1], 6);
      k.box(mat(), 2, 2, 2, 0, 1, 0);
    });
    const red = (z: number) => {
      const { normal: n, color: c } = m.geometry.attributes;
      for (let i = 0; i < n.count; i++) if (n.getZ(i) === z) return c.getX(i);
      return 0;
    };
    expect(red(1)).toBeGreaterThan(red(-1) * 3);
  });
});

/** Calls `fn` with points all over the surface of the gate, no more than `step` apart. */
const points = (meshes: T.Mesh[], step: number, fn: (at: T.Vector3) => void) => {
  const at = new T.Vector3();
  triangles(meshes, ([a, b, c]) => {
    const n = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / step);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) fn(at.set(0, 0, 0).addScaledVector(a, i / n).addScaledVector(b, j / n).addScaledVector(c, 1 - (i + j) / n));
  });
};

describe.each([
  { name: 'Ngọ Môn', z: -250, make: ngoMon },
  { name: 'Chùa Cầu', z: -750, make: chuaCau },
  { name: 'Khuê Văn Các', z: -1250, make: khueVanCac },
  { name: 'Cầu Rồng', z: -1750, make: cauRong },
  { name: 'Chợ Bến Thành', z: -2250, make: benThanh },
])('$name', ({ z, make }) => {
  let hy = 0;
  const gate = built((k) => (hy = make(k, mats()).hy));

  it('has a direction in every corner', async () => {
    for (const { geometry: g } of await gate) {
      const { position: p, normal: n } = g.attributes;
      for (let i = 0; i < n.count; i++) expect(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1), `at ${[p.getX(i), p.getY(i), p.getZ(i)]}`).toBeLessThan(0.01);
    }
  });

  it('lets the bike and the scooters along the kerb through', async () => {
    points(await gate, 0.8, (at) => {
      if (at.y > 0.3 && at.y < 4 && Math.abs(at.x) < Math.max(laneLimit(false, z + at.z) + 0.8, kerbLane(z + at.z) + 0.45)) throw new Error(`in the way at ${at.toArray()}`);
    });
  });

  it('leaves room for the dragon', async () => {
    // Its way as points in this gate's own coordinates; the body is 1.7 thick and swings about 2.5 to each side.
    const near: T.Vector3[] = [];
    const add = (p: Path) => {
      for (let i = 0; i < p.n; i++) near.push(new T.Vector3(p.p[i * 3], p.p[i * 3 + 1], p.p[i * 3 + 2] - z));
    };
    add(homePath());
    add(racePath());
    const way = near.filter((p) => p.z < 60 && p.z > -240);
    // Cut-out pictures are bigger than what they show; the steel rim around them is checked instead.
    points((await gate).filter((m) => !(m.material as T.Material).alphaTest), 2.5, (at) => {
      if (at.y > 12) for (const p of way) if (p.distanceToSquared(at) < 5.5 ** 2) throw new Error(`the dragon at ${p.toArray()} touches ${at.toArray()}`);
    });
  });

  it('stays below its floating label', async () => {
    const box = new T.Box3();
    for (const m of await gate) box.expandByObject(m);
    expect(box.max.y).toBeLessThan(hy - 3.3);
  });
});
