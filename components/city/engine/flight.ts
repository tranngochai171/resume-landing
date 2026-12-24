// How the dragon flies: math only (no three, no DOM) so it can be unit tested.
// A Path is a curve sampled at even arc length. The head sits `s` units along it and every body point
// a fixed distance behind, so the body goes exactly where the head went, like a real snake or eel.
import { CPS, type SectorId } from '../data';

export type V3 = [number, number, number];
export type Path = {
  /** Positions and "side" vectors (the body's right-hand side, banked into the turns), xyz triplets every STEP units. */
  p: Float32Array;
  side: Float32Array;
  n: number;
  /** Paths with a loop never end: from `loopAt` on, every `loopLen` units the same round starts again. */
  loopAt: number;
  loopLen: number;
};

const STEP = 1.5;
/** How strongly the body leans into its turns. */
const BANK = 26;

/** Spine samples sent to the body shader, `DS` apart. Sample 0 lies one step ahead of the neck. */
export const SPINE = 56;
export const DS = 3.2;
/** Length of the scaled body; the tail tuft reaches further back. */
export const BODY = 152;

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const catmull = (a: number, b: number, c: number, d: number, f: number) => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));

/** Smooth curve through `lead`, then round and round through `loop` (when given). */
export function makePath(lead: V3[], loop: V3[] = []): Path {
  // Two rounds of the loop: the first absorbs the way in, the second is the one that repeats.
  const c = [...lead, ...loop, ...loop, ...loop.slice(0, 3)], SUB = 16;
  const a = lead.length + loop.length, b = a + loop.length;
  const poly: V3[] = [], arc: number[] = [];
  let len = 0, loopAt = 0, loopEnd = 0;
  for (let i = 0; i < c.length - 1; i++) {
    if (i === a) loopAt = len;
    if (i === b) loopEnd = len;
    for (let k = 0; k < SUB; k++) {
      const f = k / SUB, q = [0, 1, 2].map((j) => catmull(c[Math.max(0, i - 1)][j], c[i][j], c[i + 1][j], c[Math.min(c.length - 1, i + 2)][j], f)) as V3;
      const o = poly[poly.length - 1];
      if (o) len += Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
      poly.push(q);
      arc.push(len);
    }
  }
  const n = Math.floor(len / STEP) + 1, p = new Float32Array(n * 3), side = new Float32Array(n * 3);
  for (let i = 0, j = 0; i < n; i++) {
    while (j < arc.length - 2 && arc[j + 1] < i * STEP) j++;
    const f = (i * STEP - arc[j]) / Math.max(1e-6, arc[j + 1] - arc[j]);
    for (let k = 0; k < 3; k++) p[i * 3 + k] = poly[j][k] + (poly[j + 1][k] - poly[j][k]) * f;
  }
  const dir = (i: number, w: number): V3 => {
    const lo = Math.max(0, i - w) * 3, hi = Math.min(n - 1, i + w) * 3;
    return norm([p[hi] - p[lo], p[hi + 1] - p[lo + 1], p[hi + 2] - p[lo + 2]]);
  };
  // Carry the side vector along the curve, rolling it at a limited rate towards "back up, leaning into the turn".
  let s: V3 = norm(cross([0, 1, 0], dir(0, 1)));
  for (let i = 0; i < n; i++) {
    const t = dir(i, 1), d = dot(s, t), W = 6, t0 = dir(i - W < 0 ? 0 : i - W, 2), t1 = dir(i + W > n - 1 ? n - 1 : i + W, 2), k = BANK / (2 * W * STEP);
    s = norm([s[0] - t[0] * d, s[1] - t[1] * d, s[2] - t[2] * d]);
    const want = cross([(t1[0] - t0[0]) * k, 1 + (t1[1] - t0[1]) * k, (t1[2] - t0[2]) * k], t), m = Math.hypot(...want);
    if (m > 1e-4) {
      const roll = Math.atan2(dot(cross(s, want), t), dot(s, want)), r = Math.max(-0.08, Math.min(0.08, roll * 0.2)) * Math.min(1, m * 1.5), u = cross(t, s), cr = Math.cos(r), sr = Math.sin(r);
      s = [s[0] * cr + u[0] * sr, s[1] * cr + u[1] * sr, s[2] * cr + u[2] * sr];
    }
    side.set(s, i * 3);
  }
  return { p, side, n, loopAt: loop.length ? loopAt : 0, loopLen: loop.length ? loopEnd - loopAt : 0 };
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Reads `arr` (path.p or path.side) at arc length `s` into `out[o..o+2]`. */
export function pathAt(path: Path, arr: Float32Array, s: number, out: Float32Array | number[], o = 0) {
  if (path.loopLen && s > path.loopAt + path.loopLen) s = path.loopAt + ((s - path.loopAt) % path.loopLen);
  const q = Math.max(0, Math.min(path.n - 1.001, s / STEP)), i = Math.floor(q), f = q - i;
  const a = Math.max(0, i - 1) * 3, b = i * 3, c = (i + 1) * 3, d = Math.min(path.n - 1, i + 2) * 3;
  for (let k = 0; k < 3; k++) out[o + k] = catmull(arr[a + k], arr[b + k], arr[c + k], arr[d + k], f);
}

/** Arc length at which a path that runs down the avenue first gets to `z`. */
export function pathAtZ(path: Path, z: number) {
  let i = 1;
  while (i < path.n - 1 && path.p[i * 3 + 2] > z) i++;
  const a = path.p[i * 3 - 1], b = path.p[i * 3 + 2];
  return (i - 1 + Math.max(0, Math.min(1, (a - z) / (a - b)))) * STEP;
}

const tmpP = new Float32Array(SPINE * 3);

/**
 * Fills the spine behind a head at `s`: positions into `P`, side vectors into `S`.
 * On top of following the path, a wave of height `amp` runs from the neck to the tail (`wave` is its phase).
 */
export function poseSpine(path: Path, s: number, wave: number, amp: number, P: Float32Array, S: Float32Array) {
  for (let j = 0; j < SPINE; j++) {
    pathAt(path, path.p, s - (j - 1) * DS, tmpP, j * 3);
    pathAt(path, path.side, s - (j - 1) * DS, S, j * 3);
  }
  for (let j = 0; j < SPINE; j++) {
    const a = Math.max(0, j - 1) * 3, b = Math.min(SPINE - 1, j + 1) * 3, o = j * 3, d = (j - 1) * DS;
    const t = norm([tmpP[a] - tmpP[b], tmpP[a + 1] - tmpP[b + 1], tmpP[a + 2] - tmpP[b + 2]]), sd: V3 = [S[o], S[o + 1], S[o + 2]], up = cross(t, sd);
    const env = amp * (0.12 + smooth((d - 4) / 60)), y = Math.sin(d * 0.125 - wave) * env, x = Math.cos(d * 0.094 - wave * 0.75) * env * 0.7;
    for (let k = 0; k < 3; k++) P[o + k] = tmpP[o + k] + up[k] * y + sd[k] * x;
  }
}

/** Height the dragon keeps over each gate. It passes the steel dragon of the bridge at eye level. */
const OVER: Record<SectorId, number> = { about: 44, work: 43, ledger: 60, stack: 23, contact: 65 };
/** Stretches of open avenue where it corkscrews: from, to, turns. */
const CORK: [number, number, number][] = [[-385, -625, 3], [-1385, -1625, 3]];

/** The way down the avenue: weaving above the lantern lines, up over every gate, corkscrews in between. */
export function avenue(z: number): V3 {
  let y = 23;
  for (const cp of CPS) y = Math.max(y, 23 + (OVER[cp.id] - 23) * smooth(1 - Math.max(0, Math.abs(z - cp.z) - 14) / 95));
  let x = 6 * Math.sin(z / 19);
  y += 1.8 * Math.sin(z / 23);
  for (const [a, b, turns] of CORK) {
    const f = (z - a) / (b - a);
    if (f <= 0 || f >= 1) continue;
    const w = smooth(f * 6) * smooth((1 - f) * 6), an = f * turns * Math.PI * 2;
    x += (8.5 * Math.sin(an) - x) * w;
    y += 8.5 * (1 - Math.cos(an)) * w;
  }
  return [x, y, z];
}

const avenueTo = (from: number, to: number) => Array.from({ length: Math.floor((from - to) / 12) + 1 }, (_, i) => avenue(from - i * 12));

/** Ready screen: a wide figure of eight in the open sky above the canyon, in front of the camera. */
export function skyPath(): Path {
  const N = 22;
  return makePath(
    [],
    Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      return [-2 + 40 * Math.sin(a), 303 + 22 * Math.sin(2 * a + 0.5), -2052 - 24 * Math.cos(a)] as V3;
    }),
  );
}

/** Free ride: in from behind the start line, down the whole avenue, then upright rounds over the dragon bridge (gate 04). */
export function homePath(): Path {
  const cz = -1792, H = 52, r = 19, cy = 37, L = 4 * H + 2 * Math.PI * r, N = 20;
  const loop = Array.from({ length: N }, (_, i) => {
    let d = (i / N) * L, y: number, z: number;
    // Kept to the right, clear of the steel dragon along the left kerb.
    const x = 1.5 - 5.5 * Math.sin((i / N) * Math.PI * 4 + 0.4);
    // High and away from the rider, down, low towards the rider, up again.
    if (d < 2 * H) return [x, cy + r, cz + H - d] as V3;
    d -= 2 * H;
    if (d < Math.PI * r) [y, z] = [cy + r * Math.cos(d / r), cz - H - r * Math.sin(d / r)];
    else if ((d -= Math.PI * r) < 2 * H) [y, z] = [cy - r, cz - H + d];
    else [y, z] = [cy - r * Math.cos((d - 2 * H) / r), cz + H + r * Math.sin((d - 2 * H) / r)];
    return [x, y, z] as V3;
  });
  return makePath([...avenueTo(560, -1592), [0, 30, -1628], [1, 42, -1672], [2, 52, -1710]], loop);
}

/** Race: down the avenue to the market, then on over the rooftops, rising slowly so that a rider at the finish can watch it go. */
export function racePath(): Path {
  return makePath([...avenueTo(560, -2260), [6, 66, -2360], [-9, 76, -2480], [8, 92, -2610], [-10, 112, -2750], [9, 138, -2900], [-8, 170, -3060], [6, 215, -3240], [0, 280, -3440], [0, 360, -3700]]);
}
