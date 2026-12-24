import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, vehicle, type Part } from '../track';
import type { RGB } from './light';
import { limb, seated } from './people';

type V3 = [number, number, number];
const BLACK: RGB = [0.018, 0.018, 0.022], STEEL: RGB = [0.42, 0.44, 0.48];

/** A curved panel of nu x nv cells; `f` gives the point for u and v (both 0..1). */
function skin(nu: number, nv: number, f: (u: number, v: number) => V3) {
  const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(g.attributes.uv.getX(i), g.attributes.uv.getY(i)));
  g.computeVertexNormals();
  return g;
}
/** A body along z through rings of [z, middle height, half width, half height]. */
const hull = (rings: [z: number, y: number, w: number, h: number][], sides = 9) =>
  skin(sides, rings.length - 1, (u, v) => {
    const [z, y, w, h] = rings[Math.round(v * (rings.length - 1))], a = u * Math.PI * 2;
    return [Math.sin(a) * w, y - Math.cos(a) * h, z];
  });

/** A small motorbike of the kind that fills Saigon, front towards -z, standing on y = 0. Its lamps burn when it is `ridden`; `fine` is the one seen from close by. */
function scooter(ridden: boolean, fine: boolean): Part[] {
  const n = fine ? 16 : 9;
  const wheel = (z: number): Part[] => [
    { g: new T.CylinderGeometry(0.27, 0.27, 0.08, n, 1, !fine).rotateZ(Math.PI / 2).translate(0, 0.27, z), c: BLACK, gloss: 0.15 },
    ...(fine
      ? [
          ...[-1, 1].map((s): Part => ({ g: new T.RingGeometry(0.175, 0.2, n).rotateY((s * Math.PI) / 2).translate(s * 0.042, 0.27, z), c: STEEL, gloss: 0.9 })),
          ...[0, 1, 2].map((k): Part => ({ g: box(0.088, 0.36, 0.028, 0, 0, 0).rotateX((k * Math.PI) / 3).translate(0, 0.27, z), c: [0.2, 0.2, 0.22], gloss: 0.7 })),
        ]
      : []),
  ];
  const lens: RGB = ridden ? [2.6, 2.5, 2.1] : [0.05, 0.05, 0.05], tail: RGB = ridden ? [2.6, 0.12, 0.16] : [0.12, 0, 0];
  const parts: Part[] = [
    ...wheel(-0.63),
    ...wheel(0.6),
    // The shield before the knees: narrow at the foot, bent round the front fork.
    { g: skin(fine ? 8 : 3, fine ? 6 : 2, (u, v) => {
        const a = (u - 0.5) * 2, w = 0.11 + 0.12 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62) - 0.05 * v ** 4;
        return [a * w, 0.3 + v * 0.66, -0.36 - 0.13 * v + 0.13 * a * a];
      }), paint: true, c: [1, 1, 1], gloss: 0.9 },
    { g: hull([[-0.6, 0.98, 0.05, 0.03], [-0.55, 1.0, 0.13, 0.07], [-0.42, 1.02, 0.15, 0.075], [-0.3, 1.02, 0.1, 0.05]], fine ? 9 : 5), paint: true, c: [1, 1, 1], gloss: 0.9 },
    // Tail and seat.
    { g: hull([[-0.02, 0.5, 0.06, 0.1], [0.12, 0.56, 0.13, 0.17], [0.42, 0.62, 0.155, 0.13], [0.72, 0.68, 0.12, 0.085], [0.9, 0.72, 0.03, 0.03]], fine ? 10 : 5), paint: true, c: [1, 1, 1], gloss: 0.9 },
    { g: hull([[-0.03, 0.74, 0.07, 0.03], [0.1, 0.765, 0.125, 0.055], [0.42, 0.79, 0.135, 0.055], [0.72, 0.83, 0.115, 0.05], [0.84, 0.83, 0.04, 0.02]], fine ? 9 : 5), c: BLACK, gloss: 0.4 },
    { g: box(0.24, 0.05, 0.42, 0, 0.33, -0.14), c: [0.06, 0.06, 0.07] },
    { g: box(0.17, 0.2, 0.42, 0, 0.35, 0.24), c: [0.1, 0.1, 0.11], gloss: 0.5 },
    { g: box(0.18, 0.06, 0.03, 0, 0.74, 0.885), c: [0.3, 0.02, 0.03], gloss: 0.6, e: tail },
    { g: skin(4, 1, (u, v) => {
        const a = (u - 0.5) * 2;
        return [a * 0.115, 0.755 + v * 0.075 + Math.abs(a) * 0.035, -0.475 - 0.02 * v + 0.12 * a * a * 0.4];
      }), c: [0.5, 0.52, 0.56], gloss: 1, e: lens },
  ];
  if (fine)
    parts.push(
      { g: skin(8, 3, (u, v) => {
          const a = -0.5 + u * 2.1;
          return [(v - 0.5) * 0.13, 0.27 + Math.cos(a) * (0.31 - Math.abs(v - 0.5) * 0.05), -0.63 - Math.sin(a) * 0.31];
        }), paint: true, c: [0.85, 0.85, 0.85], gloss: 0.9 },
      { g: limb([0.13, 0.28, 0.12], [0.15, 0.35, 0.74], 0.035, 0.05, 7), c: STEEL, gloss: 0.9 },
      ...[-1, 1].flatMap((s): Part[] => [
        { g: limb([s * 0.055, 0.62, -0.5], [s * 0.055, 0.28, -0.63], 0.02, 0.02, 5), c: STEEL, gloss: 0.9 },
        { g: limb([s * 0.12, 1.03, -0.4], [s * 0.33, 1.05, -0.33], 0.024, 0.024, 6), c: BLACK, gloss: 0.3 },
        { g: limb([s * 0.2, 1.05, -0.4], [s * 0.27, 1.2, -0.42], 0.007, 0.007, 4), c: BLACK },
        { g: new T.SphereGeometry(1, 7, 5).scale(0.062, 0.042, 0.02).translate(s * 0.29, 1.225, -0.42), c: [0.1, 0.1, 0.12], gloss: 0.9 },
      ]),
      { g: box(0.19, 0.13, 0.012, 0, 0.52, 0.86), c: [0.5, 0.5, 0.47] },
      { g: limb([-0.08, 0.3, 0.1], [-0.2, 0.02, 0.16], 0.012, 0.012, 4), c: STEEL },
    );
  // Parked, it leans on its stand.
  if (!ridden) parts.forEach((p) => p.g.rotateZ(0.09));
  return parts;
}

export const parked = (fine: boolean) => vehicle(scooter(false, fine));

/** Riders on the move: alone, or with somebody on the back seat. */
export function riding(two: boolean) {
  const at = (z: number, hand: V3, foot: V3) => vehicle(seated(0.79, hand, foot, 7, true)).translate(0, 0, z);
  return mergeGeometries([vehicle(scooter(true, true)), at(0.16, [0.27, 1.05, -0.49], [0.15, 0.38, -0.2]), ...(two ? [at(0.52, [0.12, 1.0, -0.3], [0.2, 0.42, -0.1])] : [])]);
}
