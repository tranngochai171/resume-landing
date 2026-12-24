// Turns the corners of triangles into small indexed meshes of several levels of detail.
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await MeshoptSimplifier.ready;

/** One point for all corners that are the same in every way. */
export function weld(corners) {
  const seen = new Map(), points = [], index = [];
  for (const c of corners) {
    const key = [...c.p.map((v) => Math.round(v * 2e4)), ...c.n.map((v) => Math.round(v * 60)), ...c.uv.map((v) => Math.round(v * 8192)), c.flag ?? 0].join();
    if (!seen.has(key)) {
      seen.set(key, points.length);
      points.push(c);
    }
    index.push(seen.get(key));
  }
  // Corners that fell together leave triangles without a surface.
  const tris = [];
  for (let i = 0; i < index.length; i += 3) if (index[i] !== index[i + 1] && index[i + 1] !== index[i + 2] && index[i] !== index[i + 2]) tris.push(index[i], index[i + 1], index[i + 2]);
  return { points, index: tris };
}

/** The same mesh with about `count` triangles, keeping its outline, the edges of its picture and its shading. */
export function shrink({ points, index }, count, flags = []) {
  if (index.length / 3 <= count) return { points, index };
  const P = new Float32Array(points.flatMap((c) => c.p)), A = new Float32Array(points.flatMap((c) => [...c.n, ...c.uv]));
  const [out] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), P, 3, A, 5, [0.35, 0.35, 0.35, 0.8, 0.8], null, count * 3, 1, flags);
  return { points, index: [...out] };
}

/**
 * Parts as one mesh in several levels of detail that share their points; `detail` holds the triangles of every part at every
 * level. The open edges of the first `closed` parts stay as they are from close by, so that head and body still meet.
 */
export function levels(parts, detail, closed) {
  const points = [], lists = detail.map(() => []);
  parts.forEach((part, i) => {
    const at = new Map();
    let m = part;
    detail.forEach((want, l) => {
      // Each level is made from the one before, so the first holds every point the others need.
      m = shrink(m, want[i], l || i >= closed ? [] : ['LockBorder']);
      for (const p of m.index) {
        if (!at.has(p)) {
          at.set(p, points.length);
          points.push(part.points[p]);
        }
        lists[l].push(at.get(p));
      }
    });
  });
  return { points, lists };
}
