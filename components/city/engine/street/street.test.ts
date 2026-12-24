import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { isLamp, nearGate, onSquare, OPEN } from '../gates/plan';
import { laneLimit } from '../pure';
import type { Uni } from '../world';
import { buildCrowd, kerbLane } from './crowd';
import type { House } from './houses';
import { Glow } from './light';
import { figures, STROLL } from './people';
import { ROOMS } from './rooms';
import { screenSpots } from './screens';
import { Row, twoMakes, type Copy } from './things';
import { buildWires } from './wires';

const uni = {} as Uni, paint = new T.ShaderMaterial(), KERB = 11.05;
/** Avenue positions of what a row shows at the moment. */
const shown = ({ mesh }: Row) => (mesh.visible ? Array.from({ length: mesh.geometry.instanceCount }, (_, i) => mesh.geometry.attributes.iP.getZ(i)) : []);

/** Calls `fn` with the corners of the box around every copy of the thing drawn by `mesh`, wherever along the avenue it stands. */
function corners(mesh: Row['mesh'], fn: (at: T.Vector3) => void) {
  const g = mesh.geometry, v = (g.attributes.iP as T.InterleavedBufferAttribute).data.array, box = new T.Box3().setFromBufferAttribute(g.attributes.position as T.BufferAttribute);
  for (let i = 0; i < v.length; i += 12)
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) fn(new T.Vector3(x * v[i + 4], y * v[i + 5], z * v[i + 6]).applyAxisAngle(new T.Vector3(0, 1, 0), v[i + 3]).add(new T.Vector3(v[i], v[i + 1], v[i + 2])));
}

describe('Row', () => {
  const zs = Array.from({ length: 300 }, (_, i) => 200 - i * 7), copies = zs.map((z): Copy => ({ at: [0, 0, z] })).reverse(), g = new T.BoxGeometry();

  it.each([900, 200, 0, -333.3, -1200, -5000])('draws only what stands near a rider at %d', (z) => {
    const r = new Row(g, paint, copies, 170);
    r.move(z, 20);
    expect(shown(r)).toEqual(zs.filter((p) => p <= z + 20 && p > z - 170));
  });

  it('shows everything once when a thing comes in two makes', () => {
    const makes = twoMakes(g, g, paint, copies, 170, 30);
    for (let z = 260; z > -2100; z -= 3.7) {
      makes.forEach((m) => m.move(z, 120));
      expect(makes.flatMap(shown).sort((a, b) => b - a)).toEqual(zs.filter((p) => p <= z + 68 && p > z - 170));
    }
  });
});

describe('Glow', () => {
  it('lights the place and the side a shop is on', () => {
    const g = new Glow(), at = (s: number, z: number) => g.passing(s, z, new T.Color()).r;
    g.add('shop', -1, -100, 6, [1, 0, 0]);
    expect(at(-1, -100)).toBeGreaterThan(0.7);
    expect(at(1, -100)).toBe(0);
    expect(at(-1, -112)).toBe(0);
  });

  it('spreads a light by its width, wherever it falls between two steps of the picture', () => {
    for (const w of [0.7, 3, 6.1, 20]) {
      const g = new Glow();
      g.add('sign', 1, -321.4, w, [0, 1, 0]);
      const sum = (g as unknown as { v: Float32Array }).v.reduce((a, b) => a + b, 0);
      expect(sum * (4160 / 2048)).toBeCloseTo(w, 2);
    }
  });
});

describe('people', () => {
  it.each([4, 7])('hang every point of a leg or an arm on its own joint (%d sides)', (q) => {
    for (const g of Object.values(figures(q))) {
      const { position: p, aJ } = g.attributes;
      expect(aJ.count).toBe(p.count);
      for (let i = 0; i < p.count; i++) {
        const on = aJ.getX(i);
        if (on) expect(Math.sign(p.getX(i))).toBe(on % 2 ? -1 : 1);
        if (on === 1 || on === 2) expect(p.getY(i)).toBeLessThan(0.96);
        if (on > 2) expect(p.getY(i)).toBeGreaterThan(0.8);
      }
    }
  });
});

describe('the pavements', async () => {
  // Shops of every kind side by side, on the squares too: the crowd has to keep off those by itself.
  const houses = [-1, 1].flatMap((s) => Array.from({ length: 560 }, (_, i): House => ({ s, z: 330 - i * 6.2, w: 9, d: 5 + (i % 3) * 0.6, h: 17, c: [1, 1, 1], sells: [null, ...ROOMS][i % 9], sign: true })));
  const { rows } = await buildCrowd(new T.Scene(), uni, paint, new Glow(), houses, async () => {});

  it('are full', () => expect(rows.reduce((n, r) => n + (r.mesh.geometry.attributes.iP as T.InterleavedBufferAttribute).data.count, 0)).toBeGreaterThan(5000));

  it('leave the road and the squares of the landmarks free', () => {
    for (const { mesh } of rows) {
      const strolls = (mesh.material as T.ShaderMaterial).vertexShader.includes(`${2 * STROLL}.`) ? STROLL / 2 : 0;
      corners(mesh, (at) => {
        // Hidden rows of nothing hold one empty copy at the origin.
        if (!at.x) return;
        if (Math.abs(at.x) < KERB) throw new Error(`on the road at ${at.toArray()}`);
        if (OPEN.some((o) => at.z - strolls < o.from && at.z + strolls > o.to)) throw new Error(`on a square at ${at.toArray()}`);
      });
    }
  });
});

describe('scooters under way', () => {
  it('keep between the rider and the kerb', () => {
    for (let z = 300; z > -3050; z -= 0.5) {
      expect(kerbLane(z)).toBeGreaterThan(laneLimit(false, z));
      expect(kerbLane(z) + 0.45).toBeLessThan(KERB);
    }
    expect(kerbLane(-500)).toBeGreaterThan(laneLimit(false, -500) + 1);
  });
});

describe('cables', () => {
  const poles = Array.from({ length: 110 }, (_, i) => [-1, 1].map((s) => ({ s, z: 400 - i * 38 + (s > 0 ? 19 : 0) }))).flat().filter((l) => isLamp(l.s, l.z));
  const [mast, can, ropes, loose, drops] = buildWires(new T.Scene(), uni, paint, poles).map((r) => r.mesh);
  const at = (m: Row['mesh']) => {
    const v = (m.geometry.attributes.iP as T.InterleavedBufferAttribute).data.array;
    return Array.from({ length: v.length / 12 }, (_, i) => ({ x: v[i * 12], z: v[i * 12 + 2], turn: v[i * 12 + 3] }));
  };
  const masts = [...at(mast), ...at(can)];

  it('go from pole to pole as far as the rider gets', () => {
    expect(at(ropes).length).toBeGreaterThan(80);
    for (const m of [ropes, loose]) for (const c of at(m).filter((c) => c.z > -3100)) for (const z of [c.z, c.turn ? c.z + 38 : c.z - 38]) if (!masts.some((p) => p.x === c.x && Math.abs(p.z - z) < 0.01)) throw new Error(`no pole at ${c.x}, ${z}`);
    for (const c of at(drops)) expect(masts.some((p) => p.x === c.x && p.z === c.z)).toBe(true);
  });

  it('hang over the pavement, away from the landmarks', () => {
    for (const m of [mast, can, ropes, loose, drops]) corners(m, (p) => expect(Math.abs(p.x)).toBeGreaterThan(KERB));
    for (const c of [...masts, ...at(ropes)]) expect(nearGate(c.z, c.z) || onSquare({ x: c.x, z: c.z, w: 0, d: 0 })).toBe(false);
  });
});

describe('screens', () => {
  // A row of houses with a tower every 50, one of them behind a taller one.
  const front = [-1, 1].flatMap((s) => Array.from({ length: 260 }, (_, i) => ({ s, x: s * 24, z: 40 - i * 10, w: 24, d: 10, h: i % 5 ? 17 : i % 15 ? 80 : 200, tube: !!(i % 5) })));
  const spots = screenSpots(front);

  it('hang on a tower, above the houses in front of it and within sight', () => {
    expect(spots.length).toBeGreaterThan(20);
    for (const p of spots) {
      const on = front.find((b) => b.s === p.s && Math.abs(b.z + b.d / 2 + 0.3 - p.z) < 0.01)!;
      expect(!on.tube && p.y + p.h / 2 < on.h).toBe(true);
      for (const o of front) if (o.s === p.s && o.z > on.z && o.z < on.z + 35) expect(p.y - p.h / 2).toBeGreaterThan(o.h);
      expect(p.y + p.h / 2).toBeLessThan(85);
      expect(Math.abs(p.x) - p.w / 2).toBeGreaterThan(18.9);
    }
  });

  it('keep their distance', () => {
    for (const s of [-1, 1]) spots.filter((p) => p.s === s).forEach((p, i, a) => i && expect(a[i - 1].z - p.z).toBeGreaterThanOrEqual(70));
  });
});
