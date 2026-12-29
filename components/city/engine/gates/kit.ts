import * as T from 'three';
import type { Slice } from '../yield';

export type V3 = [number, number, number];
/** A lamp of a gate's night lighting: where it is, its colour, how far it reaches. */
export type Lamp = [at: V3, c: V3, reach: number];
/** What a tiled roof is made of: the tiles, the row of tile ends along the eaves, the boards underneath, the ridge caps. */
export type RoofMats = Record<'tile' | 'ends' | 'under' | 'cap', T.Material>;
/** Carved scrollwork, drawn flat: strokes of [thickness at the start, at the end, x, y, x, y, ...]. */
export type Art = number[][];
/** An opening in a wall: centre, width, height of its straight sides, rise of the arch on top (0 = square), how far up its sides are open too. */
export type Hole = [x: number, w: number, h: number, rise: number, open?: number];

/** A surface over u, v in 0..1: position and texture place (x, y, z, s, t). */
type Surface = (u: number, v: number) => number[];
type Sheet = { nu: number; nv: number; f: Surface; m: T.Matrix4; tint: V3 };
/** A shape made elsewhere: places, directions and texture places of its corners, and its triangles. */
export type Shape = { position: ArrayLike<number>; normal: ArrayLike<number>; uv: ArrayLike<number>; index: ArrayLike<number> };
type Ready = { shape: Shape; m: T.Matrix4; tint: V3 };

/** Texture places are given in world units; a material says how many of them one repeat of its picture covers. */
const sizeOf = (mt: T.Material) => (mt.userData.size as number | undefined) ?? 1;
const cells = (len: number, cell: number) => Math.max(1, Math.ceil(Math.abs(len) / cell));

/** Height of an arch of width `w` and rise `r` at `x` from its middle. */
const arc = (x: number, w: number, r: number) => r * Math.sqrt(Math.max(0, 1 - ((2 * x) / w) ** 2));

/**
 * Collects the parts of one gate and hands them over as one mesh per material, so that a landmark full of
 * detail still costs only a handful of draw calls. Nothing in the city lights the gates at night, so the kit
 * does: every corner gets the light of the gate's own lamps, worked out once while building.
 */
export class Kit {
  /** Light on whatever is added next (a tint, or a shade where no lamp reaches); for glowing materials, their colour. */
  tint: V3 = [1, 1, 1];
  private lamps: Lamp[] = [];
  private m = new T.Matrix4();
  private all = new Map<T.Material, (Sheet | Ready)[]>();

  /** Runs `fn` with everything it adds moved to x, y, z, turned about the upright axis and, if asked, mirrored left to right. */
  put(x: number, y: number, z: number, turn: number, fn: () => void, mirror = false) {
    const was = this.m;
    this.m = was.clone().multiply(new T.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    if (mirror) this.m.scale(new T.Vector3(-1, 1, 1));
    fn();
    this.m = was;
  }

  /** The same thing on the left and, mirrored, on the right. */
  both(fn: () => void) {
    this.put(0, 0, 0, 0, fn);
    this.put(0, 0, 0, 0, fn, true);
  }

  /** Hangs a lamp; it lights every part of the gate that faces it. */
  lamp(at: V3, c: V3, reach: number) {
    const p = new T.Vector3(...at).applyMatrix4(this.m);
    this.lamps.push([[p.x, p.y, p.z], c, reach]);
  }

  /** Runs `fn` with the light on what it adds multiplied by `c`. */
  light(c: V3, fn: () => void) {
    const was = this.tint;
    this.tint = [was[0] * c[0], was[1] * c[1], was[2] * c[2]];
    fn();
    this.tint = was;
  }

  /** A curved surface of nu x nv cells, facing along du x dv. It is only worked out in `build`, once every lamp hangs. */
  sheet(mt: T.Material, nu: number, nv: number, f: Surface) {
    this.add(mt, { nu, nv, f, m: this.m, tint: this.tint });
  }

  /** A shape made elsewhere, standing where the kit is. */
  model(mt: T.Material, shape: Shape) {
    this.add(mt, { shape, m: this.m, tint: this.tint });
  }

  private add(mt: T.Material, one: Sheet | Ready) {
    const s = this.all.get(mt);
    if (s) s.push(one);
    else this.all.set(mt, [one]);
  }

  /** A block centred at x, y, z. Its picture lines up with that of the blocks next to it. */
  box(mt: T.Material, w: number, h: number, d: number, x: number, y: number, z: number, turn = 0, cell = 2.5) {
    const X = w / 2, Y = h / 2, Z = d / 2, nx = cells(w, cell), ny = cells(h, cell), nz = cells(d, cell);
    this.put(x, y, z, turn, () => {
      for (const s of [1, -1]) {
        this.sheet(mt, nx, ny, (u, v) => [s * (u * 2 - 1) * X, (v * 2 - 1) * Y, s * Z, x + s * (u * 2 - 1) * X, y + (v * 2 - 1) * Y]);
        this.sheet(mt, nz, ny, (u, v) => [s * X, (v * 2 - 1) * Y, -s * (u * 2 - 1) * Z, z - s * (u * 2 - 1) * Z, y + (v * 2 - 1) * Y]);
        this.sheet(mt, nx, nz, (u, v) => [(u * 2 - 1) * X, s * Y, -s * (v * 2 - 1) * Z, x + (u * 2 - 1) * X, z - s * (v * 2 - 1) * Z]);
      }
    });
  }

  /** A flat panel w x h showing the part [s, t, width, height] of a picture, facing the rider when `turn` is 0. */
  panel(mt: T.Material, pic: readonly [number, number, number, number], w: number, h: number, x: number, y: number, z: number, turn = 0) {
    this.put(x, y, z, turn, () => this.sheet(mt, cells(w, 2.5), cells(h, 2.5), (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0, pic[0] + u * pic[2], pic[1] + v * pic[3]]));
  }

  /** Level ground from x0, z0 to x1, z1. */
  floor(mt: T.Material, x0: number, x1: number, z0: number, z1: number, y: number) {
    this.sheet(mt, cells(x1 - x0, 3), cells(z1 - z0, 3), (u, v) => [x0 + (x1 - x0) * u, y, z1 + (z0 - z1) * v, x0 + (x1 - x0) * u, z1 + (z0 - z1) * v]);
  }

  /** Something turned on a lathe: `prof` lists radius and height from the bottom up. */
  turned(mt: T.Material, x: number, y: number, z: number, prof: [r: number, y: number][], sides = 10) {
    const n = prof.length - 1;
    this.put(x, y, z, 0, () =>
      this.sheet(mt, sides, n, (u, v) => {
        const [r, h] = prof[Math.round(v * n)], a = -u * Math.PI * 2;
        return [Math.cos(a) * r, h, Math.sin(a) * r, u * 2 * Math.PI * prof[0][0], h];
      }),
    );
  }

  /** A round bar along `pts`, smoothed, `r0` thick at the start and `r1` at the end. */
  tube(mt: T.Material, pts: V3[], r0: number, r1 = r0, sides = 6, segs = (pts.length - 1) * 3) {
    const bend = () => {
      const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
      c.arcLengthDivisions = segs * 2;
      return { P: c.getPoints(segs), F: c.computeFrenetFrames(segs), len: c.getLength() };
    };
    let bar: ReturnType<typeof bend> | undefined;
    this.sheet(mt, sides, segs, (u, v) => {
      const { P, F, len } = (bar ??= bend());
      const k = Math.round(v * segs), a = u * Math.PI * 2, r = r0 + (r1 - r0) * v, c = Math.cos(a) * r, s = Math.sin(a) * r, N = F.normals[k], B = F.binormals[k];
      return [P[k].x + N.x * c + B.x * s, P[k].y + N.y * c + B.y * s, P[k].z + N.z * c + B.z * s, u * 2 * Math.PI * r0, v * len];
    });
  }

  /** Scrollwork `s` times its drawn size standing at x, y, z; `turn` 0 shows its face to the rider, `flip` -1 mirrors it, `slope` is that of the ridge below. */
  carve(mt: T.Material, art: Art, x: number, y: number, z: number, s = 1, flip = 1, turn = 0, slope = 0) {
    this.put(x, y, z, turn, () => {
      for (const [r0, r1, ...xy] of art) {
        const pts: V3[] = [];
        for (let k = 0; k < xy.length; k += 2) pts.push([xy[k] * s * flip, (xy[k + 1] + xy[k] * flip * slope) * s, 0]);
        this.tube(mt, pts, r0 * s, r1 * s, 5, (pts.length - 1) * 2);
      }
    });
  }

  /** A wall across the avenue from x0 to x1, z0 (back) to z1 (front), as high as `top(x)`, with openings through it lined in `lining`. */
  wall(mt: T.Material, x0: number, x1: number, z0: number, z1: number, top: (x: number) => number, holes: Hole[] = [], lining = mt, cell = 2) {
    const D = z1 - z0;
    const face = (a: number, b: number, low: (x: number) => number) => {
      const nx = cells(b - a, cell), ny = cells(top(a) - low(a), cell);
      for (const s of [1, -1])
        this.sheet(mt, nx, ny, (u, v) => {
          const x = s > 0 ? a + (b - a) * u : b - (b - a) * u, y = low(x) + (top(x) - low(x)) * v;
          return [x, y, s > 0 ? z1 : z0, x, y];
        });
    };
    let at = x0;
    for (const [cx, w, h, rise, open = 0] of holes) {
      const a = cx - w / 2, b = cx + w / 2, nx = rise ? 16 : cells(w, cell), nz = cells(D, cell), hy = top(cx) - h - rise;
      /** Across the opening from left to right, closer together where the arch is steep. */
      const over = (u: number) => (rise ? -Math.cos(u * Math.PI) : u * 2 - 1) * (w / 2);
      if (a > at) face(at, a, () => 0);
      for (const s of [1, -1])
        this.sheet(mt, nx, cells(hy, cell), (u, v) => {
          const x = over(s > 0 ? u : 1 - u), y0 = h + arc(x, w, rise), y = y0 + (top(cx + x) - y0) * v;
          return [cx + x, y, s > 0 ? z1 : z0, cx + x, y];
        });
      this.sheet(lining, nx, nz, (u, v) => [cx + over(u), h + arc(over(u), w, rise), z0 + v * D, cx + over(u), v * D]);
      for (const s of [1, -1]) this.sheet(lining, nz, cells(h - open, cell), (u, v) => [s > 0 ? a : b, open + v * (h - open), s > 0 ? z1 - u * D : z0 + u * D, u * D, open + v * (h - open)]);
      at = b;
    }
    if (x1 > at) face(at, x1, () => 0);
    this.sheet(mt, cells(x1 - x0, cell), 1, (u, v) => [x0 + (x1 - x0) * u, top(x0 + (x1 - x0) * u), z1 - v * D, x0 + (x1 - x0) * u, v * D]);
    for (const s of [1, -1]) this.sheet(mt, cells(D, cell), cells(top(x0), cell), (u, v) => [s > 0 ? x1 : x0, v * top(s > 0 ? x1 : x0), s > 0 ? z1 - u * D : z0 + u * D, u * D, v * top(x0)]);
  }

  /**
   * A tiled roof that sags like the old ones and sweeps up at its corners. Four slopes run from an inner edge
   * 2a x 2b (a ridge when b is 0, the wall of the storey above when it is a skirt) down to the eaves 2A x 2B at
   * height y; the inner edge lies `h` higher. The boards underneath reach back to a wall of 2wa x 2wb.
   */
  roof(m: RoofMats, x: number, y: number, z: number, [a, b]: [number, number], [A, B]: [number, number], h: number, lift: number, [wa, wb]: [number, number] = [a, b], t = 0.36) {
    const reach = lift * 0.55, sag = 0.4;
    this.put(x, y, z, 0, () => {
      for (let k = 0; k < 4; k++) {
        const [la, da, lA, dA, lw, dw] = k % 2 ? [b, a, B, A, wb, wa] : [a, b, A, B, wa, wb];
        /** Point of the slope: s from corner to corner (-1..1), v from the inner edge (0) to the eaves (1). */
        const at = (s: number, v: number): V3 => {
          const c = s ** 6 * v * v;
          return [s * (la + (lA - la) * v) + Math.sign(s) * reach * c, h * ((1 - sag) * (1 - v) + sag * (1 - v) ** 2) + lift * Math.abs(s) ** 5 * v * v, da + (dA - da) * v + reach * c];
        };
        const nu = Math.max(8, cells(2 * lA, 1.6)), run = Math.hypot(dA - da, h);
        this.put(0, 0, 0, (k * Math.PI) / 2, () => {
          this.sheet(m.tile, nu, 6, (u, v) => {
            const p = at(u * 2 - 1, 1 - v);
            return [...p, p[0], v * run];
          });
          this.sheet(m.ends, nu, 1, (u, v) => {
            const p = at(u * 2 - 1, 1);
            return [p[0], p[1] - t * (1 - v), p[2] + 0.02, p[0], v * sizeOf(m.ends)];
          });
          this.sheet(m.under, nu, 2, (u, v) => {
            const s = u * 2 - 1, p = at(s, 1), w = 1 - v;
            return [p[0] + (s * lw - p[0]) * w, p[1] - t - p[1] * w, p[2] - 0.02 + (dw - p[2]) * w, p[0], v * (dA - dw)];
          });
          // The cap over the hip, ending in a curl above the corner.
          const n = 5, hip = Array.from({ length: n + 1 }, (_, j): V3 => {
            const p = at(1, j / n);
            return [p[0], p[1] + 0.1, p[2]];
          }), e = hip[n], c = 0.3 + lift * 0.3;
          this.tube(m.cap, [...hip, [e[0] + c * 0.6, e[1] + c * 0.7, e[2] + c * 0.6], [e[0] + c * 0.5, e[1] + c * 1.5, e[2] + c * 0.5]], 0.26, 0.12, 5, 14);
        });
      }
    });
  }

  /** The two steep slopes on top of a skirt roof, ridge along x, with an upright gable at each end. */
  gable(m: RoofMats, wall: T.Material, x: number, y: number, z: number, a: number, b: number, h: number) {
    this.put(x, y, z, 0, () => {
      const run = Math.hypot(b, h), at = (v: number): [number, number] => [b * v, h * (0.8 * (1 - v) + 0.2 * (1 - v) ** 2)];
      for (const turn of [0, Math.PI])
        this.put(0, 0, 0, turn, () => {
          this.sheet(m.tile, cells(2 * a, 2), 4, (u, v) => [(u * 2 - 1) * (a + 0.35), at(1 - v)[1], at(1 - v)[0], (u * 2 - 1) * a, v * run]);
          for (const s of [-1, 1]) this.tube(m.cap, [0, 0.33, 0.67, 1].map((v): V3 => [s * (a + 0.35), at(v)[1] + 0.12, at(v)[0]]), 0.2, 0.2, 4, 4);
          this.sheet(wall, 8, 1, (u, v) => {
            const s = u * 2 - 1;
            return [a, v * at(Math.abs(s))[1], -s * b, s * b, v * h];
          });
        });
    });
  }

  /** Works out every surface, lights it and hangs the finished meshes below `parent`. */
  async build(parent: T.Object3D, slice: Slice) {
    for (const [mt, sheets] of Array.from(this.all)) {
      let corners = 0, sides = 0;
      for (const s of sheets) {
        corners += 'shape' in s ? s.shape.position.length / 3 : (s.nu + 1) * (s.nv + 1);
        sides += 'shape' in s ? s.shape.index.length : s.nu * s.nv * 6;
      }
      const g = new T.BufferGeometry(), p = new Float32Array(corners * 3), n = new Float32Array(corners * 3), c = new Float32Array(corners * 3), uv = new Float32Array(corners * 2), ix = corners > 65535 ? new Uint32Array(sides) : new Uint16Array(sides);
      const lit = !(mt instanceof T.MeshBasicMaterial), size = sizeOf(mt);
      let k = 0, i = 0;
      for (const s of sheets) {
        const end = k + ('shape' in s ? s.shape.position.length / 3 : (s.nu + 1) * (s.nv + 1)), turned = s.m.determinant() < 0;
        if ('shape' in s) this.stand(s, p, n, uv, k);
        else this.lay(s, size, p, n, uv, k);
        for (let o = k * 3; o < end * 3; o += 3) c.set(s.tint, o);
        if (lit) this.shine(p, n, c, k * 3, end * 3);
        if ('shape' in s) {
          // Seen in a mirror, a triangle goes round the other way.
          const { index } = s.shape, [b, d] = turned ? [2, 1] : [1, 2];
          for (let j = 0; j < index.length; j += 3, i += 3) [ix[i], ix[i + 1], ix[i + 2]] = [k + index[j], k + index[j + b], k + index[j + d]];
        } else {
          const W = s.nu + 1, [b, d] = turned ? [W, 1] : [1, W];
          for (let y = 0; y < s.nv; y++)
            for (let x = 0; x < s.nu; x++, i += 6) {
              const o = k + y * W + x;
              ix[i] = ix[i + 3] = o;
              ix[i + 1] = o + b;
              ix[i + 2] = ix[i + 4] = o + W + 1;
              ix[i + 5] = o + d;
            }
        }
        k = end;
        await slice();
      }
      g.setAttribute('position', new T.BufferAttribute(p, 3));
      g.setAttribute('normal', new T.BufferAttribute(n, 3));
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.setAttribute('color', new T.BufferAttribute(c, 3));
      g.setIndex(new T.BufferAttribute(ix, 1));
      parent.add(new T.Mesh(g, mt));
    }
    this.all.clear();
  }

  /** Writes the corners of a shape made elsewhere, from corner `at` on. */
  private stand({ shape, m: { elements: e } }: Ready, p: Float32Array, n: Float32Array, uv: Float32Array, at: number) {
    const { position: q, normal: d } = shape;
    for (let i = 0, o = at * 3; i < q.length; i += 3, o += 3)
      for (let c = 0; c < 3; c++) {
        p[o + c] = e[c] * q[i] + e[4 + c] * q[i + 1] + e[8 + c] * q[i + 2] + e[12 + c];
        n[o + c] = e[c] * d[i] + e[4 + c] * d[i + 1] + e[8 + c] * d[i + 2];
      }
    uv.set(shape.uv, at * 2);
  }

  /** Writes the corners of one surface, from corner `at` on: place, direction, texture place. */
  private lay({ nu, nv, f, m }: Sheet, size: number, p: Float32Array, n: Float32Array, uv: Float32Array, at: number) {
    const W = nu + 1, q: number[][] = [], e = m.elements, U: V3 = [0, 0, 0], V: V3 = [0, 0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) q.push(f(i / nu, j / nv));
    /** The way from corner a to corner b; false when both are the same place. */
    const way = (a: number, b: number, o: V3) => {
      for (let c = 0; c < 3; c++) o[c] = q[b][c] - q[a][c];
      return Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) > 1e-6;
    };
    for (let j = 0, k = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++, k++) {
        const a = q[k], l = i ? 1 : 0, r = i < nu ? 1 : 0, lo = j ? W : 0, hi = j < nv ? W : 0, o = (at + k) * 3;
        // Where a side shrinks to a point (the tip of a hip, the foot of a gable) the next row or column tells.
        const row = hi || -W, col = r || -1;
        if (!way(k - l, k + r, U)) way(k + row - l, k + row + r, U);
        if (!way(k - lo, k + hi, V)) way(k + col - lo, k + col + hi, V);
        const nx = U[1] * V[2] - U[2] * V[1], ny = U[2] * V[0] - U[0] * V[2], nz = U[0] * V[1] - U[1] * V[0], L = Math.hypot(nx, ny, nz) || 1;
        for (let c = 0; c < 3; c++) {
          p[o + c] = e[c] * a[0] + e[4 + c] * a[1] + e[8 + c] * a[2] + e[12 + c];
          n[o + c] = (e[c] * nx + e[4 + c] * ny + e[8 + c] * nz) / L;
        }
        uv[(at + k) * 2] = a[3] / size;
        uv[(at + k) * 2 + 1] = a[4] / size;
      }
  }

  /** Lights the corners between two places in the arrays. */
  private shine(p: Float32Array, n: Float32Array, c: Float32Array, from: number, to: number) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = from; k < to; k += 3)
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], p[k + a]);
        hi[a] = Math.max(hi[a], p[k + a]);
      }
    const near = this.lamps.filter((l) => {
      const at = l[0], x = Math.max(0, lo[0] - at[0], at[0] - hi[0]), y = Math.max(0, lo[1] - at[1], at[1] - hi[1]), z = Math.max(0, lo[2] - at[2], at[2] - hi[2]);
      return x * x + y * y + z * z < l[2] * l[2];
    });
    for (let k = from; k < to; k += 3) {
      const nx = n[k], ny = n[k + 1], nz = n[k + 2], up = 0.5 + 0.5 * ny;
      // Night sky from above, wet street from below, the pink kerb on the left and the cyan one on the right.
      let r = 0.07 + 0.05 * up + 0.1 * Math.max(0, -nx), g = 0.05 + 0.05 * up + 0.08 * Math.max(0, nx) + 0.01 * Math.max(0, -nx), b = 0.07 + 0.11 * up + 0.1 * Math.max(0, nx) + 0.07 * Math.max(0, -nx);
      for (const l of near) {
        const at = l[0], col = l[1], R2 = l[2] * l[2], x = at[0] - p[k], y = at[1] - p[k + 1], z = at[2] - p[k + 2], d2 = x * x + y * y + z * z;
        if (d2 >= R2) continue;
        const f = Math.max(0, 0.15 + (0.85 * (x * nx + y * ny + z * nz)) / Math.sqrt(d2 + 1e-6)) * (1 - d2 / R2) ** 2;
        r += col[0] * f;
        g += col[1] * f;
        b += col[2] * f;
      }
      c[k] *= r;
      c[k + 1] *= g;
      c[k + 2] *= b;
    }
  }
}
