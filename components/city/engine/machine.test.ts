import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCraft, placeCraft } from './craft';
import { fetchMachine, shapes, type Machine } from './machine';
import { readModel } from './models';
import type { Car } from './world';

const machine = (name: string) => ({ model: readModel(new Uint8Array(gunzipSync(readFileSync(`public/models/${name}.bin`))).buffer), pictures: {} }) as Machine<{ hands: number[][] }>;

/** Every group and the materials it is made of, as the city asks for them. */
const LIGHTS = ['cyan light', 'pink light'];
describe.each([
  ['bike', 'still', ['skin', 'glass', 'chevrons', 'cyan dim', 'pink dim', 'white light', ...LIGHTS]],
  ['bike', 'bars', ['skin', ...LIGHTS]],
  ['glove', 'glove', ['skin', 'light']],
  ['car', 'near', ['skin', 'head', 'red', 'glow']],
  ['car', 'far', ['paint', 'glass', 'dark', 'head', 'red', 'glow']],
  ['airship', 'ship', ['skin', 'window', 'white light', ...LIGHTS]],
])('%s: %s', (name, group, sets) => {
  const list = shapes(machine(name), group);

  it('comes in the materials the city has for it', () => expect(Object.keys(list).sort()).toEqual([...sets].sort()));

  it('has a corner for every triangle, and every corner has one', () => {
    const used = Object.values(list).flatMap((g) => Array.from(g.index!.array)), count = new Set(used).size;
    expect(count).toBe(list[sets[0]].attributes.position.count);
    expect(used.reduce((a, b) => Math.max(a, b), 0)).toBe(count - 1);
  });

  it('faces out: seen from where its corners point to', () => {
    const [a, b, c, n, m] = Array.from({ length: 5 }, () => new T.Vector3());
    for (const g of Object.values(list)) {
      const { position, normal } = g.attributes, at = (k: number) => g.index!.getX(k);
      let out = 0, all = 0;
      for (let i = 0; i < g.index!.count; i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, at(i + k)));
        m.set(0, 0, 0);
        for (let k = 0; k < 3; k++) m.add(n.fromBufferAttribute(normal, at(i + k)));
        const face = b.sub(a).cross(c.sub(a)), size = face.length();
        all += size;
        if (face.dot(m) > 0) out += size;
      }
      expect(out / all).toBeGreaterThan(0.99);
    }
  });
});

it('the glove lies on the left grip as it is, and mirrored on the right one', () => {
  const [left, right] = machine('glove').model.about.hands.map((m) => new T.Matrix4().fromArray(m));
  expect(left.determinant()).toBeCloseTo(1, 5);
  expect(right.determinant()).toBeCloseTo(-1, 5);
  expect(left.elements[12]).toBeLessThan(-0.3);
  expect(right.elements[12]).toBeGreaterThan(0.3);
});

describe('on its way', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));

  it('is done without when one of its files does not come', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('createImageBitmap', async () => ({}));
    vi.stubGlobal('fetch', async (url: string) => (url.endsWith('-rest.webp') ? new Response('', { status: 404 }) : new Response(readFileSync(`public${url}`))));
    expect(await fetchMachine('car', ['colour', 'rest'])).toBeNull();
    expect(Object.keys((await fetchMachine('car', ['colour']))!.pictures)).toEqual(['colour']);
  });
});

describe('the sky traffic', () => {
  const cars = Array.from({ length: 40 }, (_, i): Car => ({ x: i % 5, y: 20, z: -i * 30, v: i % 2 ? 50 : -50, ph: i, _y: 20 }));
  const at = (a: T.InstancedBufferAttribute, i: number) => new T.Matrix4().fromArray(a.array, i * 16);
  const gone = (i: number, a: T.InstancedBufferAttribute) => at(a, i).determinant() === 0;
  beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }));
  afterEach(() => vi.unstubAllGlobals());

  it('is boxes first; then those nearest the camera are drawn in full, and no car twice', async () => {
    const F = buildCraft(new T.Scene(), cars);
    placeCraft(F, cars, new T.Vector3(0, 20, 0), 1);
    expect(cars.filter((_, i) => gone(i, F.far.at))).toHaveLength(0);

    await F.wear(machine('car'), 1, async () => {});
    placeCraft(F, cars, new T.Vector3(0, 20, 0), 1);
    const hidden = cars.map((_, i) => i).filter((i) => gone(i, F.far.at));
    expect(hidden).toEqual(Array.from({ length: F.near.parts.skin.count }, (_, i) => i));
    const places = hidden.map((_, j) => new T.Vector3().setFromMatrixPosition(at(F.near.at, j)).z).sort((a, b) => b - a);
    expect(places).toEqual(hidden.map((i) => cars[i].z));
  });

  it('flies nose first', async () => {
    const F = buildCraft(new T.Scene(), cars);
    await F.wear(machine('car'), 1, async () => {});
    placeCraft(F, cars, new T.Vector3(0, 20, 0), 1);
    cars.forEach(({ v }, i) => gone(i, F.far.at) || expect(Math.sign(new T.Vector3(0, 0, 1).transformDirection(at(F.far.at, i)).z)).toBe(Math.sign(v)));
  });
});
