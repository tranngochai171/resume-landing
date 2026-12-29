import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { both, type About, type Piece } from './dragonModel';
import { readModel } from './models';

const model = readModel<About>(new Uint8Array(gunzipSync(readFileSync('public/models/dragon.bin'))).buffer);

describe.each(Object.keys(model.about.parts) as Piece[])('the sculpted %s of the dragon', (piece) => {
  const g = both(model, piece), at = g.attributes.position, index = Array.from(g.index!.array), half = index.length / 2;
  const [a, b, c] = [0, 1, 2].map(() => new T.Vector3());
  /** Space inside some of the triangles, seen from the middle: more than nothing when they face out. */
  const inside = (list: number[]) => {
    let v = 0;
    for (let i = 0; i < list.length; i += 3) v += a.fromBufferAttribute(at, list[i]).dot(b.fromBufferAttribute(at, list[i + 1]).cross(c.fromBufferAttribute(at, list[i + 2]))) / 6;
    return v;
  };

  it('has a corner for every triangle', () => {
    expect(index.length % 6).toBe(0);
    expect(Math.max(...index)).toBe(at.count - 1);
    expect(g.attributes.uv.count).toBe(at.count);
  });

  it('is the same on both sides, and faces out on both', () => {
    const [left, right] = [index.slice(0, half), index.slice(half)].map(inside);
    expect(left).toBeGreaterThan(0.1);
    expect(right).toBeCloseTo(left, 4);
  });

  it('closes in the middle', () => {
    g.computeBoundingBox();
    const seam = index.slice(0, half).map((i) => at.getX(i));
    expect(Math.abs(Math.min(...seam))).toBeLessThan(0.02);
    expect(g.boundingBox!.min.x).toBeCloseTo(-g.boundingBox!.max.x, 5);
  });
});
