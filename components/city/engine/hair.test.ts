import { describe, expect, it } from 'vitest';
import { taper } from './hair';

/** Share of triangles whose winding agrees with the vertex normals (what back-face culling needs). */
function outward(g: ReturnType<typeof taper>) {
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

describe('hair', () => {
  it('tapers tubes that face out', () => {
    expect(outward(taper([[0, 0, 0], [0.3, 1, 0], [1, 2, 0.4]], (t) => 0.3 * (1 - t) + 0.01))).toBeGreaterThan(0.99);
  });
});
