// Takes pictures of the people, for those the city only shows behind shop windows.
import * as T from 'three';

/** Drawn this many times finer than asked for and shrunk afterwards (build.mjs), for smooth edges. */
export const FINE = 3;

/**
 * Somebody seen from the front, `w` x `h` pixels with `scale` of them to the metre, standing on the bottom edge, as RGBA.
 * `list`: corners of the triangles as places in `points`; `frame`: how the joints lie; `sheet`: the picture they are painted with;
 * `turn`: how far they look to the side; `c`: the colour of their clothes. `flags` tells apart what a point belongs to.
 */
export function photo({ points, list, frame, sheet, w, h, scale, turn = 0, c = [1, 1, 1] }, { HEAD, BODY }) {
  [w, h, scale] = [w * FINE, h * FINE, scale * FINE];
  const out = Buffer.alloc(w * h * 4), depth = new Float32Array(w * h).fill(Infinity), q = new T.Quaternion(), v = new T.Vector3(), up = new T.Vector3(0, 1, 0), light = new T.Vector3(0.35, 0.7, -0.75).normalize();
  const seen = new Map(), look = (i) => {
    if (!seen.has(i)) {
      const p = new T.Vector3(), n = new T.Vector3(), { p: at, n: way, w: joints, uv, flag } = points[i];
      for (const [j, k] of joints) {
        const [a, b, e, d, x, y, z] = frame[j];
        q.set(a, b, e, d);
        p.addScaledVector(v.set(...at).applyQuaternion(q), k).addScaledVector(v.set(x, y, z), k);
        n.addScaledVector(v.set(...way).applyQuaternion(q), k);
      }
      p.applyAxisAngle(up, turn);
      n.applyAxisAngle(up, turn).normalize();
      seen.set(i, { x: w / 2 - p.x * scale, y: h - p.y * scale, z: p.z, l: 0.5 + 0.6 * Math.max(0, n.dot(light) * 0.7 + 0.3), uv, flag });
    }
    return seen.get(i);
  };
  const area = (a, b, x, y) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
  for (let i = 0; i < list.length; i += 3) {
    const [a, b, d] = [look(list[i]), look(list[i + 1]), look(list[i + 2])], all = area(a, b, d.x, d.y);
    if (a.flag !== HEAD && a.flag !== BODY || Math.abs(all) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y, d.y))); y < Math.min(h, Math.max(a.y, b.y, d.y)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x, d.x))); x < Math.min(w, Math.max(a.x, b.x, d.x)); x++) {
        const ka = area(b, d, x + 0.5, y + 0.5) / all, kb = area(d, a, x + 0.5, y + 0.5) / all, kd = 1 - ka - kb;
        if (ka < 0 || kb < 0 || kd < 0) continue;
        const mix = (f) => f(a) * ka + f(b) * kb + f(d) * kd, z = mix((o) => o.z), at = y * w + x;
        if (z >= depth[at]) continue;
        const s = (Math.min(sheet.h - 1, Math.floor(mix((o) => o.uv[1]) * sheet.h)) * sheet.w + Math.min(sheet.w - 1, Math.floor(mix((o) => o.uv[0]) * sheet.w))) * 4, cloth = a.flag === BODY && sheet.px[s + 3] < 220;
        if (a.flag === HEAD && sheet.px[s + 3] < 128) continue;
        depth[at] = z;
        const l = mix((o) => o.l);
        for (let k = 0; k < 3; k++) out[at * 4 + k] = Math.min(255, sheet.px[s + k] * l * (cloth ? c[k] : 1));
        out[at * 4 + 3] = 255;
      }
  }
  return out;
}
