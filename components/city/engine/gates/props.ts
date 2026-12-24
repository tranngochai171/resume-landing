import { mkRng } from '../pure';
import type { Kit, V3 } from './kit';
import type { GateMaterials } from './paint';

/** A silk lantern with its tassel, about 1.1 high. */
export function lantern(k: Kit, m: GateMaterials, x: number, y: number, z: number, c: V3 = [1.5, 0.95, 0.24], s = 1) {
  k.light(c, () => k.turned(m.glow, x, y, z, [[0, -0.55], [0.3, -0.5], [0.5, 0], [0.3, 0.5], [0, 0.55]].map(([r, h]) => [r * s, h * s]), 6));
  k.light([1.1, 0.12, 0.06], () => k.turned(m.glow, x, y - 0.95 * s, z, [[0.09 * s, -0.35 * s], [0.05 * s, 0.4 * s]], 4));
}

/** A palm in a terracotta pot, `h` high. */
export function palm(k: Kit, m: GateMaterials, pot: ReturnType<GateMaterials['plaster']>, x: number, z: number, h: number, a0 = 0) {
  k.put(x, 0, z, a0, () => {
    k.turned(pot, 0, 0, 0, [[0.55, 0], [0.85, 1], [0.95, 1.05], [0.9, 1.2], [0, 1.15]], 9);
    k.light([0.7, 0.5, 0.35], () => k.tube(m.leaf, [[0, 1, 0], [0.12, h * 0.4, 0.05], [0, h * 0.62, 0]], 0.2, 0.12, 5, 3));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, up = i % 3 ? 0.9 : 1.7, L = h * 0.5;
      // A frond: folded along its rib, widest in the middle, bowing under its own weight.
      k.put(0, h * 0.6, 0, a, () =>
        k.sheet(m.leaf, 5, 2, (u, v) => {
          const w = (v * 2 - 1) * 0.42 * Math.sin(Math.PI * Math.min(1, u * 0.94 + 0.06)) ** 0.7;
          return [u * L, (up * u - 1.7 * u * u) * L * 0.62 - Math.abs(w) * 0.45, w, u * L, w];
        }),
      );
    }
  });
}

/** A broad-leaved tree, `h` high, its crown about as wide; `tint` turns the leaves into blossom. */
export function tree(k: Kit, m: GateMaterials, bark: ReturnType<GateMaterials['plaster']>, x: number, z: number, h: number, seed: number, tint: V3 = [1, 1, 1]) {
  const r = mkRng(seed), R = h * 0.4;
  k.put(x, 0, z, r() * 6, () => {
    k.tube(bark, [[0, 0, 0], [0.3, h * 0.25, 0.2], [-0.2, h * 0.5, 0], [0.3, h * 0.75, 0.3]], h * 0.045, h * 0.015, 7, 6);
    for (const a of [0.4, 2.4, 4.5]) k.tube(bark, [[0, h * 0.34, 0], [Math.cos(a) * R * 0.4, h * 0.5, Math.sin(a) * R * 0.4], [Math.cos(a) * R * 0.75, h * 0.62, Math.sin(a) * R * 0.75]], h * 0.024, h * 0.01, 5, 4);
    // Three rounds of leaves that grow into each other, each spray turned its own way.
    for (const [cx, cy, cz, size, n] of [[0, 0.72, 0, 0.8, 30], [0.75, 0.56, 0.3, 0.55, 18], [-0.7, 0.6, -0.4, 0.6, 18]])
      for (let i = 0; i < n; i++) {
        const up = 1 - (2 * (i + 0.5)) / n, a = i * 2.4, d = R * size * (0.66 + 0.34 * r()), w = Math.sqrt(1 - up * up), s = h * (0.2 + 0.12 * r());
        k.put(cx * R + Math.cos(a) * w * d, cy * h + up * d * 0.8, cz * R + Math.sin(a) * w * d, r() * 6.3, () => {
          const lean = (r() - 0.5) * 1.6;
          k.light(tint, () => k.sheet(m.leaves, 1, 1, (u, v) => [(u - 0.5) * s, (v - 0.5) * s * Math.cos(lean), (v - 0.5) * s * Math.sin(lean), u, v]));
        });
      }
  });
}
