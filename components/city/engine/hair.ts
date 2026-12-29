import * as T from 'three';

export type P3 = [number, number, number];

const V = (a: P3) => new T.Vector3(a[0], a[1], a[2]);

/** Tapered tube through `pts`: whiskers. uv.x runs around it, uv.y from root (0) to tip (1). */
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
