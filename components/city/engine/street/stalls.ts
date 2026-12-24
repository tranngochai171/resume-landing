import * as T from 'three';
import { mkRng } from '../pure';
import { box, vehicle, type Part } from '../track';
import type { RGB } from './light';
import { limb } from './people';

// Things in front of the shops. Their front is -z; they stand on y = 0. White parts marked `paint` take the colour of the copy.
const STEEL: RGB = [0.5, 0.52, 0.55], DARK: RGB = [0.03, 0.03, 0.035], WOOD: RGB = [0.24, 0.13, 0.07];
const ball = (r: number, x: number, y: number, z: number, c: RGB, gloss = 0.3): Part => ({ g: new T.SphereGeometry(r, 7, 5).translate(x, y, z), c, gloss });
const can = (r0: number, r1: number, h: number, x: number, y: number, z: number, sides = 10) => new T.CylinderGeometry(r0, r1, h, sides).translate(x, y, z);

/** A steel food cart with a lit glass case, a pot on the boil and a little roof. */
export function cart(): Part[] {
  const r = mkRng(41);
  return [
    { g: box(1.7, 0.62, 0.72, 0, 0.62, 0), c: STEEL, gloss: 0.8 },
    { g: box(1.6, 0.42, 0.02, 0, 0.64, -0.37), paint: true, c: [1, 1, 1], gloss: 0.5 },
    { g: box(1.82, 0.05, 0.84, 0, 0.95, 0), c: STEEL, gloss: 0.9 },
    ...[-0.62, 0.62].map((x): Part => ({ g: new T.TorusGeometry(0.26, 0.035, 5, 16).rotateY(Math.PI / 2).translate(x * 1.45, 0.29, 0.1), c: DARK })),
    // The case: a bright back, two shelves of loaves, posts, a painted roof.
    { g: box(1.02, 0.66, 0.02, -0.3, 1.31, 0.2), c: [0.8, 0.7, 0.5], e: [1.25, 0.85, 0.42] },
    ...[1.0, 1.32].map((y): Part => ({ g: box(1.02, 0.02, 0.5, -0.3, y, -0.03), c: STEEL, gloss: 0.9, e: [0.3, 0.2, 0.1] })),
    ...Array.from({ length: 14 }, (_, i): Part => ({ g: new T.SphereGeometry(1, 6, 4).scale(0.055, 0.045, 0.13).translate(-0.74 + (i % 7) * 0.146, (i < 7 ? 1.055 : 1.375) + r() * 0.02, -0.08 - r() * 0.05), c: [0.55, 0.3, 0.1], e: [0.24, 0.12, 0.03] })),
    ...[-0.82, 0.22].flatMap((x) => [-0.27, 0.21].map((z): Part => ({ g: box(0.025, 0.7, 0.025, x, 1.31, z), c: STEEL, gloss: 0.9 }))),
    { g: box(1.12, 0.07, 0.6, -0.3, 1.69, -0.03), paint: true, c: [1, 1, 1], gloss: 0.5 },
    { g: box(1.08, 0.2, 0.03, -0.3, 1.84, -0.3), paint: true, c: [1, 1, 1], e: [0.95, 0.95, 0.95] },
    { g: can(0.2, 0.18, 0.34, 0.55, 1.14, 0), c: STEEL, gloss: 0.95 },
    { g: can(0.215, 0.215, 0.03, 0.55, 1.32, 0), c: STEEL, gloss: 0.95 },
    { g: can(0.025, 0.025, 1.4, 0.8, 1.6, 0.3, 5), c: STEEL },
    { g: new T.SphereGeometry(0.055, 7, 5).translate(0.62, 2.2, 0.1), c: [1, 1, 1], e: [3, 2.3, 1.3] },
    { g: limb([0.8, 2.3, 0.3], [0.62, 2.27, 0.1], 0.012, 0.012, 4), c: DARK },
  ];
}

/** A big parasol, every other field in the colour of the copy. */
export function parasol(): Part[] {
  const n = 8, out: Part[] = [{ g: can(0.028, 0.028, 2.5, 0, 1.25, 0, 5), c: STEEL }, { g: can(0.24, 0.28, 0.1, 0, 0.05, 0), c: DARK }];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, g = new T.BufferGeometry(), R = 1.45, y0 = 2.62, y1 = 2.1;
    const P = [0, y0, 0, Math.cos(b) * R, y1, Math.sin(b) * R, Math.cos(a) * R, y1, Math.sin(a) * R, Math.cos(b) * R, y1 - 0.18, Math.sin(b) * R, Math.cos(a) * R, y1 - 0.18, Math.sin(a) * R];
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Array(10).fill(0), 2));
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    g.computeVertexNormals();
    out.push(i % 2 ? { g, c: [0.75, 0.73, 0.7], gloss: 0.1 } : { g, c: [1, 1, 1], paint: true, gloss: 0.1 });
  }
  return out;
}

const stool = (x: number, z: number): Part[] => [
  { g: new T.CylinderGeometry(0.15, 0.2, 0.36, 4, 1, true).rotateY(Math.PI / 4).translate(x, 0.19, z), paint: true, c: [0.8, 0.8, 0.8], gloss: 0.45 },
  { g: box(0.25, 0.04, 0.25, x, 0.39, z), paint: true, c: [1, 1, 1], gloss: 0.45 },
];
/** A low folding table with four plastic stools, bowls and a tube of chopsticks. */
export const table = (): Part[] => [
  { g: box(0.86, 0.035, 0.56, 0, 0.62, 0), c: [0.52, 0.54, 0.57], gloss: 0.9 },
  ...[-0.36, 0.36].flatMap((x) => [-0.2, 0.2].map((z): Part => ({ g: box(0.025, 0.6, 0.025, x, 0.3, z), c: STEEL }))),
  ...stool(-0.24, -0.62),
  ...stool(0.24, -0.62),
  ...stool(-0.24, 0.62),
  ...stool(0.24, 0.62),
  ...([[-0.24, -0.14], [0.24, -0.13], [-0.2, 0.15], [0.25, 0.14]] as const).map(([x, z]): Part => ({ g: can(0.085, 0.045, 0.065, x, 0.67, z, 8), c: [0.72, 0.7, 0.66], gloss: 0.5 })),
  { g: can(0.035, 0.035, 0.14, 0.02, 0.7, 0, 6), c: [0.5, 0.08, 0.06] },
  { g: can(0.028, 0.028, 0.2, -0.06, 0.73, 0.03, 6), c: [0.12, 0.3, 0.08], gloss: 0.8 },
];

/** Crates of fruit on a slope. */
export function fruit(): Part[] {
  const r = mkRng(43), kinds: RGB[] = [[0.75, 0.3, 0.03], [0.2, 0.42, 0.05], [0.6, 0.05, 0.06], [0.72, 0.55, 0.08], [0.45, 0.07, 0.25], [0.3, 0.16, 0.05]], out: Part[] = [{ g: box(2, 0.4, 0.8, 0, 0.2, 0.05), c: WOOD }];
  for (let i = 0; i < 6; i++) {
    const x = (i % 3) * 0.66 - 0.66, back = i > 2, y = back ? 0.72 : 0.46, z = back ? 0.2 : -0.26;
    out.push({ g: box(0.62, 0.16, 0.42, x, y, z), c: [0.36, 0.22, 0.12] });
    for (let k = 0; k < 9; k++) out.push({ ...ball(0.082, x - 0.2 + (k % 3) * 0.2 + (r() - 0.5) * 0.04, y + 0.11 + r() * 0.03, z - 0.12 + Math.floor(k / 3) * 0.12, kinds[i], 0.5), g: new T.IcosahedronGeometry(0.085, 0).translate(x - 0.2 + (k % 3) * 0.2 + (r() - 0.5) * 0.04, y + 0.11 + r() * 0.03, z - 0.12 + Math.floor(k / 3) * 0.12) });
  }
  return out;
}

/** A rail of clothes on the pavement. */
export function rail(): Part[] {
  const r = mkRng(44), cols: RGB[] = [[0.6, 0.08, 0.1], [0.62, 0.6, 0.56], [0.06, 0.2, 0.42], [0.62, 0.42, 0.08], [0.05, 0.3, 0.24], [0.42, 0.1, 0.32], [0.05, 0.05, 0.07]];
  return [
    { g: box(1.7, 0.03, 0.03, 0, 1.62, 0), c: STEEL, gloss: 0.9 },
    ...[-0.82, 0.82].flatMap((x): Part[] => [{ g: box(0.03, 1.6, 0.03, x, 0.82, 0), c: STEEL, gloss: 0.9 }, { g: box(0.03, 0.03, 0.55, x, 0.04, 0), c: STEEL }]),
    ...Array.from({ length: 13 }, (_, i): Part => {
      const h = 0.7 + r() * 0.35;
      return { g: box(0.05, h, 0.42, -0.72 + i * 0.12, 1.56 - h / 2, 0).rotateY((r() - 0.5) * 0.14), c: cols[Math.floor(r() * cols.length)] };
    }),
  ];
}

/** A glowing board on two legs, lit in the colour of the copy. */
export const board = (): Part[] => [
  { g: box(0.62, 1, 0.14, 0, 0.62, 0), c: DARK },
  ...[-0.075, 0.075].map((z): Part => ({ g: box(0.54, 0.92, 0.01, 0, 0.62, z), paint: true, c: [0.5, 0.5, 0.5], e: [1.05, 1.05, 1.05] })),
  ...[0.84, 0.7, 0.42].flatMap((y, i) => [-0.082, 0.082].map((z): Part => ({ g: box(i ? 0.34 : 0.42, i ? 0.05 : 0.12, 0.01, 0, y, z), c: DARK }))),
];

/** Tyres for the garage. */
export const tyres = (): Part[] => Array.from({ length: 5 }, (_, i): Part => ({ g: new T.TorusGeometry(0.25, 0.075, 6, 14).rotateX(Math.PI / 2).translate((i % 2) * 0.04, 0.075 + i * 0.145, 0), c: [0.022, 0.022, 0.025], gloss: 0.2 }));

/** A shrub in a glazed pot. */
export function shrub(): Part[] {
  const r = mkRng(45), out: Part[] = [{ g: can(0.26, 0.18, 0.44, 0, 0.22, 0, 10), c: [0.05, 0.16, 0.3], gloss: 0.8 }];
  for (let k = 0; k < 46; k++) {
    const l = 0.35 + r() * 0.35, g = new T.PlaneGeometry(0.12, l).translate(0, l / 2, 0).rotateX(0.15 + r() * 1.15).rotateY(r() * 6.3).translate((r() - 0.5) * 0.2, 0.42 + r() * 0.65, (r() - 0.5) * 0.2);
    out.push({ g, c: [0.04 + r() * 0.05, 0.13 + r() * 0.13, 0.04] });
  }
  return out;
}

/** A silk lantern, lit from inside. Its cord ends 0.8 above its middle, for the wires across the street; with `arm` at a bracket on the wall behind it (-z). */
export function lantern(arm: boolean) {
  const lathe = (pts: [number, number][], n: number) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n), belly = lathe([[0.14, -0.5], [0.35, -0.32], [0.45, 0], [0.35, 0.32], [0.14, 0.5]], 16);
  const g = vehicle([
    { g: belly, c: [0.3, 0.3, 0.3], e: [1, 1, 1], paint: true, gloss: 0 },
    ...[-0.53, 0.53].map((y): Part => ({ g: new T.CylinderGeometry(0.15, 0.15, 0.07, 8).translate(0, y, 0), c: [0.5, 0.3, 0.06], e: [0.16, 0.08, 0.01], gloss: 0.6 })),
    { g: new T.CylinderGeometry(0.03, 0.06, 0.42, 6).translate(0, -0.78, 0), c: [0.6, 0.05, 0.03], e: [0.4, 0.03, 0.02], gloss: 0 },
    { g: box(0.02, 0.26, 0.02, 0, 0.68, 0), c: [0.05, 0.04, 0.05] },
    ...(arm ? [{ g: box(0.05, 0.05, 1.2, 0, 0.8, -0.55), c: [0.05, 0.05, 0.06] } as Part] : []),
  ]);
  // The silk is brightest round the middle, and darker along the ribs that hold it.
  const { position: p, aE: e } = g.attributes;
  for (let i = 0; i < belly.index!.count; i++) {
    const rib = Math.round((Math.atan2(p.getX(i), p.getZ(i)) / Math.PI) * 8) % 2 === 0, k = (1.2 - 3 * p.getY(i) ** 2) * (rib ? 0.55 : 1);
    e.setXYZ(i, k, k, k);
  }
  return g;
}
