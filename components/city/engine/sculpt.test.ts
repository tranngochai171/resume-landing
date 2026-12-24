import { describe, expect, it } from 'vitest';
import { cap, ell, sculpt, smin, taper } from './sculpt';

const now = async () => {};

/** Share of triangles whose winding agrees with the vertex normals (what back-face culling needs). */
function outward(g: Awaited<ReturnType<typeof sculpt>>) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index!.array;
  let ok = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], u = [0, 0, 0], v = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      u[k] = p.array[b * 3 + k] - p.array[a * 3 + k];
      v[k] = p.array[c * 3 + k] - p.array[a * 3 + k];
    }
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (f[0] * n.array[a * 3] + f[1] * n.array[a * 3 + 1] + f[2] * n.array[a * 3 + 2] >= -1e-9) ok++;
  }
  return ok / (ix.length / 3);
}

describe('sculpt', () => {
  it('puts the surface where the distance is zero, closed and facing out', async () => {
    const f = (x: number, y: number, z: number) => smin(ell(x, y, z, [0, 0, 0], [1, 0.8, 1.2]), cap(x, y, z, [0, 0, 0], [0, 1.6, 0], 0.5, 0.3), 0.3);
    const g = await sculpt(f, [-1.6, -1.4, -1.8], [1.6, 2.4, 1.8], 0.12, now);
    const p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) expect(Math.abs(f(p[i], p[i + 1], p[i + 2]))).toBeLessThan(0.03);
    expect(outward(g)).toBeGreaterThan(0.995);
    // Closed: every edge is shared by exactly two triangles.
    const edges = new Map<string, number>(), ix = g.index!.array;
    for (let i = 0; i < ix.length; i += 3)
      for (const [a, b] of [[ix[i], ix[i + 1]], [ix[i + 1], ix[i + 2]], [ix[i + 2], ix[i]]]) {
        const k = a < b ? `${a}_${b}` : `${b}_${a}`;
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    expect(Array.from(edges.values()).filter((n) => n !== 2)).toEqual([]);
  });

  it('skips empty space without losing a thin part', async () => {
    let looks = 0;
    const f = (x: number, y: number, z: number) => (looks++, Math.min(ell(x, y, z, [0, 0, 0], [1, 0.8, 1.2]), cap(x, y, z, [0, 0, 0], [1.1, 3.1, 1.3], 0.1, 0.1)));
    const g = await sculpt(f, [-1.6, -1.4, -1.8], [1.6, 3.6, 1.8], 0.12, now);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(3.2, 1);
    // Nine looks per vertex are for its normal and shading, the rest went into finding the surface.
    expect(looks - 9 * g.attributes.position.count).toBeLessThan(0.6 * 28 * 43 * 31);
  });

  it('tapers tubes that face out', () => {
    expect(outward(taper([[0, 0, 0], [0.3, 1, 0], [1, 2, 0.4]], (t) => 0.3 * (1 - t) + 0.01))).toBeGreaterThan(0.99);
  });
});
