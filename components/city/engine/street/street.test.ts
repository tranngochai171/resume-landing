import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CPS } from '../../data';
import { fetchArms } from '../arms';
import { fetchDragon } from '../dragonModel';
import { fetchCarving } from '../gates/khueVanCac';
import { isLamp, nearGate, onSquare, OPEN } from '../gates/plan';
import { inHall, SELLERS } from '../gates/stalls';
import { readModel } from '../models';
import { laneLimit } from '../pure';
import type { Uni } from '../world';
import { buildCrowd, kerbLane, MEN, WOMEN } from './crowd';
import type { House } from './houses';
import { Glow } from './light';
import { BEND, fetchPeople, STROLL, type People } from './people';
import { ROOMS } from './rooms';
import { screenSpots } from './screens';
import { Row, twoMakes, type Copy } from './things';
import { buildWires } from './wires';

const uni = {} as Uni, paint = new T.ShaderMaterial(), KERB = 11.05;
const model = <About>(name: string) => readModel<About>(new Uint8Array(gunzipSync(readFileSync(`public/models/${name}`))).buffer);
const cast = model<People['cast']['about']>('people.bin');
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

describe('the models', () => {
  it.each([['people.bin', 4], ['sleeves.bin', 4]])('%s: every triangle has its points', (name, size) => {
    const { list } = model(name), points = list(Int8Array, 'normal').length / size, index = list(Uint16Array, 'index');
    expect(index.length % 3).toBe(0);
    expect(index.reduce((a, b) => Math.max(a, b), 0)).toBe(points - 1);
    expect(list(Uint16Array, 'position').length).toBe(points * 4);
    expect(list(Uint16Array, 'uv').length).toBe(points * 2);
  });

  it('move every point by joints that exist, wholly', () => {
    const { about, list } = cast, joint = list(Uint8Array, 'joint'), weight = list(Uint8Array, 'weight');
    for (let i = 0; i < joint.length; i += 4) {
      expect(Math.max(joint[i], joint[i + 1], joint[i + 2])).toBeLessThan(about.joints);
      expect(weight[i] + weight[i + 1] + weight[i + 2]).toBe(255);
    }
    expect(list(Int16Array, 'bones').length).toBe(about.rows * about.joints * 8);
    for (const [row, frames, seconds] of Object.values(about.clips)) expect(row + frames <= about.rows && frames > 0 && seconds > 0).toBe(true);
  });

  it('come in three makes, each coarser than the one before', () => {
    const { about, list } = cast, n = list(Uint16Array, 'index').length;
    for (const makes of Object.values(about.meshes)) {
      expect(makes).toHaveLength(3);
      for (const [from, count] of makes) expect(from % 3 === 0 && from + count <= n).toBe(true);
      expect(makes[0][1] > makes[1][1] && makes[1][1] > makes[2][1]).toBe(true);
    }
  });

  describe('on their way', () => {
    const answer = (fn: (url: string) => Response) => {
      vi.stubGlobal('fetch', async (url: string) => fn(url));
      vi.stubGlobal('createImageBitmap', async () => ({}));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      return Promise.all([fetchPeople(), fetchArms(), fetchCarving(), fetchDragon()]);
    };
    afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));

    it('arrive in one piece', async () => {
      const [people, arms, carving, dragon] = await answer((url) => new Response(readFileSync(`public${url}`)));
      expect(people!.cast.about).toEqual(cast.about);
      expect(arms!.glove.model.about.hands).toHaveLength(2);
      expect(carving!.model.about.size).toHaveLength(3);
      expect(dragon!.pictures).toHaveLength(2);
    });

    it.each([['missing', '', 404], ['broken', '<html>', 200]])('are done without when %s', async (_, body, status) => {
      expect(await answer(() => new Response(body, { status }))).toEqual([null, null, null, null]);
    });
  });
});

describe('the pavements', async () => {
  // Shops of every kind side by side, on the squares too: the crowd has to keep off those by itself.
  const houses = [-1, 1].flatMap((s) => Array.from({ length: 560 }, (_, i): House => ({ s, z: 330 - i * 6.2, w: 9, d: 5 + (i % 3) * 0.6, h: 17, c: [1, 1, 1], sells: [null, ...ROOMS][i % 9], sign: true })));
  const scene = new T.Scene(), { rows, traffic, fill } = await buildCrowd(scene, uni, paint, new Glow(), houses, async () => {});
  const scooters = scene.children.find((o) => (o as Row['mesh']).material === paint && !rows.some((r) => r.mesh === o)) as Row['mesh'];
  traffic.move(1, 0, true);
  const waiting = scooters.visible;
  const people = await fill({ cast, skins: {} as ImageBitmap, guests: {} as ImageBitmap }, 4, async () => {});
  /** Everybody drawn by some rows, each once: where they are, and the recording they move by. */
  const everybody = (from: Row['mesh'][]) => {
    const all = new Map<string, { x: number; z: number; does: string }>(), clips = Object.keys(cast.about.clips);
    for (const { geometry: g } of from) {
      const { data: { array: v }, offset } = g.attributes.iP as T.InterleavedBufferAttribute;
      for (let i = offset; i < offset + g.instanceCount * 12; i += 12) if (v[i]) all.set([v[i], v[i + 2], v[i + 6], v[i + 7]].join(), { x: v[i], z: v[i + 2], does: clips[v[i + 5] % 32] });
    }
    return Array.from(all.values());
  };
  const count = (r: Row[]) => r.reduce((n, { mesh }) => n + (mesh.geometry.attributes.iP as T.InterleavedBufferAttribute).data.count, 0);

  it('are full', () => {
    expect(count(rows)).toBeGreaterThan(5000);
    expect(count(people)).toBeGreaterThan(3000);
  });

  it('leave the road and the squares of the landmarks free', () => {
    for (const { mesh } of rows)
      corners(mesh, (at) => {
        // Hidden rows of nothing hold one empty copy at the origin.
        if (!at.x) return;
        if (Math.abs(at.x) < KERB) throw new Error(`on the road at ${at.toArray()}`);
        if (OPEN.some((o) => at.z < o.from && at.z > o.to)) throw new Error(`on a square at ${at.toArray()}`);
      });
  });

  it('keep everybody off the road and the squares, whatever they do, except those who sell in the market hall', () => {
    const seen = new Set<string>(), selling = new Set<string>(), place = (x: number, z: number) => `${x.toFixed(2)}, ${z.toFixed(2)}`;
    const stalls = [-1, 1].flatMap((s) => SELLERS.map(({ stall, x, z }) => { const [across, along] = inHall(s, stall, x, z); return place(across, CPS[4].z + along); }));
    for (let z = 300; z > -3050; z -= 100) {
      people.forEach((r) => r.move(z, 60));
      for (const { x, z: at, does } of everybody(people.map((r) => r.mesh))) {
        if (!does) throw new Error(`nothing to do at ${x}, ${at}`);
        seen.add(does);
        if (stalls.includes(place(x, at))) {
          selling.add(place(x, at));
          continue;
        }
        const [far, wide] = cast.about.clips[does][3] ? [STROLL / 2 + BEND, BEND] : [0, 0];
        if (Math.abs(x) - wide - 0.3 < KERB) throw new Error(`on the road at ${x}, ${at}`);
        if (OPEN.some((o) => at - far < o.from && at + far > o.to)) throw new Error(`on a square at ${x}, ${at}`);
      }
    }
    expect([...WOMEN, ...MEN].filter((who) => !cast.about.meshes[who])).toEqual([]);
    expect(seen.size).toBeGreaterThan(9);
    expect(selling.size).toBe(stalls.length);
  });

  it('put somebody on every scooter under way, once people are there', () => {
    expect(waiting).toBe(false);
    traffic.move(1, 0, true);
    const at = Array.from({ length: scooters.geometry.instanceCount }, (_, i) => scooters.geometry.attributes.iP.getZ(i)), teams = scene.children.filter((o) => o instanceof T.Mesh && !rows.some((r) => r.mesh === o) && !people.some((r) => r.mesh === o) && o !== scooters && o.visible) as Row['mesh'][];
    const on = everybody(teams).filter(({ does }) => does.endsWith('.drive')).map(({ z }) => z);
    expect(on.length).toBeGreaterThan(9);
    expect(on.sort()).toEqual(at.sort());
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
