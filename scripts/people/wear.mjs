// What the avatars do not bring along: áo dài, nón lá, helmet, face mask, phone. All of it is a list of corners like those
// read from the files, in the pose the bodies stand in there: metres, looking along -z, the left hand at negative x.
import * as T from 'three';
import { step } from './paint.mjs';

const between = (table, y) => {
  let i = 0;
  while (i < table.length - 2 && y < table[i + 1][0]) i++;
  const [a, b] = [table[i], table[i + 1]], t = Math.max(0, Math.min(1, (a[0] - y) / (a[0] - b[0])));
  return a.map((v, k) => v + (b[k] - v) * t);
};

/** The corners of a surface of nu x nv cells; `f` gives the point for u and v (both 0..1), `w` its joints. */
function sheet(nu, nv, f, w, flag) {
  const at = (i, j) => {
    const u = i / nu, v = j / nv, e = 1e-3, p = f(u, v), a = new T.Vector3(...f(Math.min(1, u + e), v)).sub(new T.Vector3(...f(Math.max(0, u - e), v))), b = new T.Vector3(...f(u, Math.min(1, v + e))).sub(new T.Vector3(...f(u, Math.max(0, v - e))));
    return { p, n: a.cross(b).normalize().toArray(), uv: [u, v], w: w(p), flag };
  };
  const out = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) out.push(at(i + a, j + b));
  return out;
}

/** The part of the triangles on the side of a plane where `f` is positive, cut clean along it. */
export function cut(corners, f) {
  const out = [], mix = (a, b, t) => {
    const l = (x, y) => x.map((v, i) => v + (y[i] - v) * t), w = new Map();
    for (const [c, s] of [[a, 1 - t], [b, t]]) for (const [j, x] of c.w) w.set(j, (w.get(j) ?? 0) + x * s);
    return { ...a, p: l(a.p, b.p), n: l(a.n, b.n), uv: l(a.uv, b.uv), w: [...w].sort((x, y) => y[1] - x[1]) };
  };
  for (let i = 0; i < corners.length; i += 3) {
    const tri = corners.slice(i, i + 3), d = tri.map((c) => f(c.p)), poly = [];
    for (let k = 0; k < 3; k++) {
      const n = (k + 1) % 3;
      if (d[k] >= 0) poly.push(tri[k]);
      if (d[k] >= 0 !== d[n] >= 0) poly.push(mix(tri[k], tri[n], d[k] / (d[k] - d[n])));
    }
    for (let k = 2; k < poly.length; k++) out.push(poly[0], poly[k - 1], poly[k]);
  }
  return out;
}

/** A face mask over nose and chin, cut from the face it lies on; `eyes`: the point between them. */
export function mask(face, eyes, flag) {
  const [, ey, ez] = eyes, chin = Math.min(...face.map(({ p: [x, y, z] }) => (Math.abs(x) < 0.012 && z < ez - 0.012 && y > ey - 0.14 ? y : ey))), at = (y) => ez - 0.05 + 0.028 * step(ey - 0.045, chin, y);
  let list = cut(face, ([x, y]) => ey - 0.026 - 5 * x * x - y);
  list = cut(list, ([x, y]) => y - chin - 0.002 - 8 * x * x);
  return cut(list, ([, , z]) => ez + 0.036 - z).map((c) => {
    // Stretched from the tip of the nose to the chin and round the cheeks.
    const [x, y, z] = c.p.map((v, k) => v + c.n[k] * 0.004), front = at(y) + 17 * x * x, n = new T.Vector3(34 * x, (at(y + 0.004) - at(y - 0.004)) / 0.008, -1).normalize();
    return { ...c, p: [x, y, Math.min(z, front)], n: n.toArray(), flag };
  });
}

/** Cloth lying on whatever triangles pass `test`, `lift` above them. */
export function cover(corners, test, lift, flag) {
  const out = [];
  for (let i = 0; i < corners.length; i += 3) {
    const tri = corners.slice(i, i + 3);
    if (test(tri)) out.push(...tri.map((c) => ({ ...c, p: c.p.map((v, k) => v + c.n[k] * (typeof lift === 'function' ? lift(c.p) : lift)), uv: [0.5, 0.5], flag })));
  }
  return out;
}

/** Joints of the áo dài's hanging panels, after those of the body: front above and below the knee, back likewise (pose.mjs moves them). */
export const PANELS = 4;
// Height, half width, where the middle and where the edges are. They come out of the waist and lie on the hips.
const FRONT = [[1.1, 0.124, -0.076, 0.012], [1.06, 0.14, -0.09, 0.014], [1.02, 0.158, -0.104, 0.014], [0.96, 0.172, -0.113, 0.006], [0.84, 0.176, -0.117, -0.022], [0.7, 0.179, -0.118, -0.042], [0.5, 0.183, -0.12, -0.062], [0.18, 0.192, -0.124, -0.082]];
const REAR = [[1.1, 0.124, 0.098, 0.018], [1.06, 0.14, 0.118, 0.02], [1.02, 0.158, 0.149, 0.026], [0.96, 0.174, 0.167, 0.038], [0.84, 0.18, 0.172, 0.066], [0.7, 0.18, 0.168, 0.086], [0.5, 0.183, 0.162, 0.104], [0.18, 0.192, 0.166, 0.122]];
/** One of the two panels of an áo dài, open at both sides from the hip down. */
export function panel(front, joints, flag) {
  const table = front ? FRONT : REAR, first = joints + (front ? 0 : 2);
  return sheet(10, 14, (u, v) => {
    const y = table[0][0] + (table.at(-1)[0] - table[0][0]) * v ** 0.9, [, half, mid, edge] = between(table, y), a = (u - 0.5) * Math.PI * (front ? 1 : -1), fold = 0.006 * step(0.9, 0.4, y) * Math.sin(a * 6 + y * 5);
    return [Math.sin(a) * half, y, mid + (edge - mid) * (1 - Math.cos(a)) + fold];
  }, ([, y]) => {
    const hip = step(0.86, 0.99, y), low = step(0.62, 0.42, y) * (1 - hip);
    return [[0, hip], [first, 1 - hip - low], [first + 1, low]].filter(([, x]) => x > 0.004).sort((a, b) => b[1] - a[1]);
  }, flag);
}
/** Trouser legs falling wide over the shoes. */
export const widen = (c) => {
  const s = 1 + 0.42 * step(0.62, 0.12, c.p[1]), x = Math.sign(c.p[0]) * 0.107;
  return { ...c, p: [x + (c.p[0] - x) * s, c.p[1] - 0.02 * step(0.3, 0.08, c.p[1]), 0.055 + (c.p[2] - 0.055) * s] };
};

const TIP = 0.082, SLOPE = 0.835, BRIM = 0.21, tilted = (y) => new T.Matrix4().makeTranslation(0, y, 0.03).multiply(new T.Matrix4().makeRotationX(0.13));
/** The conical hat, nón lá, on a head whose top is at y. */
export function hat(y, head, flag) {
  const m = tilted(y);
  return sheet(20, 3, (u, v) => {
    const a = u * Math.PI * 2, r = 0.004 + v * (BRIM - 0.004);
    return new T.Vector3(Math.sin(a) * r, TIP - r * SLOPE - 0.008 * Math.sin(v * Math.PI), Math.cos(a) * r).applyMatrix4(m).toArray();
  }, () => [[head, 1]], flag);
}
/** How far below that hat a point is. */
export const under = (y) => {
  const m = tilted(y).invert(), q = new T.Vector3();
  return (p) => {
    q.set(...p).applyMatrix4(m);
    return TIP - 0.014 - Math.hypot(q.x, q.z) * SLOPE - q.y;
  };
};

/** The half shell most people ride with, with its peak and straps. `at`: middle of its rim; `r`: its half sizes. */
export function helmet(at, r, head, shell, dark) {
  const on = () => [[head, 1]], a = (u) => u * Math.PI * 2;
  /** How far down the rim is, further at the back. */
  const rim = (t) => 1.6 + 0.14 * Math.cos(t);
  const cap = sheet(18, 6, (u, v) => {
    const t = a(u), b = 0.02 + v * rim(t);
    return [at[0] + Math.sin(b) * Math.sin(t) * r[0], at[1] + Math.cos(b) * r[1], at[2] + Math.sin(b) * Math.cos(t) * r[2]];
  }, on, shell);
  const peak = sheet(10, 2, (u, v) => {
    const t = Math.PI + (u - 0.5) * 1.9, b = rim(t) - 0.04, out = 1 + v * 0.36 * Math.cos((u - 0.5) * 2.6);
    return [at[0] + Math.sin(b) * Math.sin(t) * r[0] * (1 + (out - 1) * 0.3), at[1] + Math.cos(b) * r[1] - v * 0.01, at[2] + Math.sin(b) * Math.cos(t) * r[2] * out];
  }, on, shell);
  const straps = [-1, 1].flatMap((s) => sheet(1, 6, (u, v) => {
    const t = v * 1.35;
    return [s * Math.cos(t) * r[0] * 0.86, at[1] - 0.012 - Math.sin(t) * 0.135, at[2] - 0.012 - v * 0.035 + (u - 0.5) * 0.017];
  }, on, dark));
  return [...cap, ...peak, ...straps];
}

/** A flat box as corners; `m` puts it where the hand holds it. The big face towards +z is the screen. */
export function phone(m, joint, body, screen) {
  const out = [], place = new T.Vector3(), turn = new T.Matrix3().getNormalMatrix(m);
  const box = (w, h, d, flag, z = 0, faces = 6) => {
    const g = new T.BoxGeometry(w, h, d).translate(0, 0, z).toNonIndexed(), { position: P, normal: N } = g.attributes;
    for (let i = 0; i < P.count; i++) if (faces === 6 || N.getZ(i) > 0.5) out.push({ p: place.fromBufferAttribute(P, i).applyMatrix4(m).toArray(), n: new T.Vector3().fromBufferAttribute(N, i).applyMatrix3(turn).normalize().toArray(), uv: [0.5, 0.5], w: [[joint, 1]], ...flag });
  };
  box(0.074, 0.152, 0.009, body);
  box(0.066, 0.142, 0.001, screen, 0.0055, 1);
  return out;
}
