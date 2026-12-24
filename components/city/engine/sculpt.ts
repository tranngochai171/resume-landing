import * as T from 'three';
import type { Slice } from './yield';

/** Signed distance to a shape: negative inside. */
export type Sdf = (x: number, y: number, z: number) => number;

/** Smooth union / smooth intersection: `k` is how far the two shapes melt into each other. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

export type P3 = [number, number, number];

/** Ellipsoid at `c` with radii `r`. */
export const ell = (x: number, y: number, z: number, c: P3, r: P3) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2];
  const k0 = Math.sqrt(a * a + b * b + d * d), e = a / r[0], f = b / r[1], g = d / r[2], k1 = Math.sqrt(e * e + f * f + g * g);
  return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
};

/** Capsule from `a` (radius ra) to `b` (radius rb). */
export const cap = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
};

/**
 * Turns a distance function into a mesh (naive surface nets) inside the box lo..hi with cells of size `h`.
 * Besides position and normal, each vertex gets `aA`: x = ambient occlusion measured in the volume
 * (dark in creases and sockets), y = `flesh(position, normal)`, 1 where the skin is bare flesh.
 */
export async function sculpt(f: Sdf, lo: P3, hi: P3, h: number, slice: Slice, flesh?: (x: number, y: number, z: number, ny: number) => number): Promise<T.BufferGeometry> {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const v = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Away from the surface only the sign counts, so one look at its middle settles a whole block of points.
  // The 1.3 is slack: the distance to an ellipsoid is only approximate.
  const B = 4, mid = (B - 1) / 2, far = h * (Math.sqrt(3) * mid + 1) * 1.3;
  for (let k0 = 0; k0 < nz; k0 += B)
    for (let j0 = 0; j0 < ny; j0 += B) {
      for (let i0 = 0; i0 < nx; i0 += B) {
        const d = f(lo[0] + (i0 + mid) * h, lo[1] + (j0 + mid) * h, lo[2] + (k0 + mid) * h), near = Math.abs(d) < far;
        for (let k = k0; k < Math.min(k0 + B, nz); k++)
          for (let j = j0; j < Math.min(j0 + B, ny); j++) for (let i = i0; i < Math.min(i0 + B, nx); i++) v[id(i, j, k)] = near ? f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h) : d;
      }
      await slice();
    }
  const pos: number[] = [], idx: number[] = [], cell = new Int32Array(nx * ny * nz).fill(-1);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let neg = 0;
        for (let q = 0; q < 8; q++) {
          c[q] = v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
          if (c[q] < 0) neg++;
        }
        if (!neg || neg === 8) continue;
        // One vertex per cell the surface runs through: the mean of its edge crossings.
        let x = 0, y = 0, z = 0, n = 0;
        for (const [a, b] of E) {
          if (c[a] < 0 === c[b] < 0) continue;
          const t = c[a] / (c[a] - c[b]);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        cell[id(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
      }
    await slice();
  }
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || d < 0 || e < 0) return;
    if (flip) idx.push(a, d, b, a, e, d);
    else idx.push(a, b, d, a, d, e);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = v[id(i, j, k)] < 0;
        if (o !== v[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !o);
        if (o !== v[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !o);
        if (o !== v[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !o);
      }
  await slice();
  const N = pos.length / 3, nor = new Float32Array(N * 3), aA = new Float32Array(N * 2), e = h * 0.5;
  for (let i = 0; i < N; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    gx /= l;
    gy /= l;
    gz /= l;
    nor.set([gx, gy, gz], i * 3);
    let ao = 1;
    for (const d of [0.12, 0.3, 0.6]) ao -= Math.max(0, d - f(x + gx * d, y + gy * d, z + gz * d)) * (0.5 / d);
    aA[i * 2] = Math.max(0.12, Math.min(1, ao));
    aA[i * 2 + 1] = flesh ? flesh(x, y, z, gy) : 0;
    if (i % 400 === 0) await slice();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('aA', new T.BufferAttribute(aA, 2));
  g.setIndex(idx);
  return g;
}

const V = (a: P3) => new T.Vector3(a[0], a[1], a[2]);

/** Tapered tube through `pts`: horns, claws, teeth, whiskers. uv.x runs around it, uv.y from root (0) to tip (1). */
export function taper(pts: P3[], r: (t: number) => number, seg = 12, rad = 7): T.BufferGeometry {
  const cv = new T.CatmullRomCurve3(pts.map(V)), fr = cv.computeFrenetFrames(seg, false), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], n = new T.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = cv.getPointAt(t), q = r(t);
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      n.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
      pos.push(c.x + n.x * q, c.y + n.y * q, c.z + n.z * q);
      nor.push(n.x, n.y, n.z);
      uv.push(j / rad, t);
      if (i < seg && j < rad) {
        const o = i * (rad + 1) + j;
        idx.push(o, o + 1, o + rad + 1, o + 1, o + rad + 2, o + rad + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Lock of hair: root, control points of its rest shape, half width at the root. */
export type Lock = { pts: P3[]; w: number };

/** Many flat tapered locks in one mesh. `aF` = (random phase, length) drives their flutter in the shader. */
export function hair(locks: Lock[], seg = 9): T.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], aF: number[] = [], idx: number[] = [], R = 4, n = new T.Vector3();
  locks.forEach((l, li) => {
    const cv = new T.CatmullRomCurve3(l.pts.map(V)), fr = cv.computeFrenetFrames(seg, false), len = cv.getLength(), ph = (li * 2.399) % 6.283, b = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, c = cv.getPointAt(t), w = l.w * (0.55 + 1.3 * t * (1 - t)) * (1 - t * t * t) + 0.012;
      for (let j = 0; j <= R; j++) {
        const a = (j / R) * Math.PI * 2 + ph, ca = Math.cos(a), sa = Math.sin(a);
        n.copy(fr.normals[i]).multiplyScalar(ca).addScaledVector(fr.binormals[i], sa * 0.45);
        pos.push(c.x + n.x * w, c.y + n.y * w, c.z + n.z * w);
        n.copy(fr.normals[i]).multiplyScalar(ca * 0.45).addScaledVector(fr.binormals[i], sa).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push(j / R, t);
        aF.push(ph, len);
        if (i < seg && j < R) {
          const o = b + i * (R + 1) + j;
          idx.push(o, o + 1, o + R + 1, o + 1, o + R + 2, o + R + 1);
        }
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('aF', new T.Float32BufferAttribute(aF, 2));
  g.setIndex(idx);
  return g;
}
