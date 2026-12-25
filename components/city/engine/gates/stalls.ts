import type * as T from 'three';
import { mkRng } from '../pure';
import type { Kit, V3 } from './kit';
import type { GateMaterials } from './paint';

/** The stalls along each side of the market hall: how many, how wide and deep each is, how high their ceiling hangs; how far from the middle of the hall they begin, and where the middle of the row is. */
export const ROW = { n: 6, w: 3.5, d: 2.4, h: 6.2, x: 8, z: -7.4 };

/** Where in the gate a place in a stall on side `s` (-1 left, 1 right) is: `x` along the row, `z` back from the aisle. */
export const inHall = (s: number, stall: number, x: number, z: number) => [s * (ROW.x - z), ROW.z + s * ((stall - (ROW.n - 1) / 2) * ROW.w + x)];

/** Who sells there, by their names in people.bin, what they do meanwhile, and where they stand. */
export const SELLERS = [
  { who: 'ba', does: 'work', stall: 0, x: 1.25, z: -0.45 },
  { who: 'lan', does: 'idle', stall: 2, x: 1.2, z: -0.5 },
  { who: 'mai', does: 'phone', stall: 3, x: 1.25, z: -0.45 },
  { who: 'hai', does: 'work', stall: 5, x: 1.15, z: -1.3 },
];

const WHITE: V3 = [0.9, 0.9, 0.92], BLUE: V3 = [0.1, 0.2, 0.62], WOOD: V3 = [0.4, 0.23, 0.12], STEEL: V3 = [0.6, 0.63, 0.66], STRAW: V3 = [0.78, 0.6, 0.32], CARD: V3 = [0.6, 0.43, 0.26];
const CLOTH: V3[] = [[0.82, 0.07, 0.11], [0.94, 0.9, 0.84], [0.92, 0.36, 0.56], [0.1, 0.4, 0.74], [0.95, 0.68, 0.16], [0.46, 0.2, 0.62], [0.06, 0.5, 0.42], [0.88, 0.42, 0.1]];
/** Half profiles of vases and jars, radius and height from the foot up. */
const POTS: [number, number][][] = [
  [[0.09, 0], [0.13, 0.05], [0.21, 0.22], [0.22, 0.36], [0.16, 0.5], [0.08, 0.6], [0.07, 0.7], [0.12, 0.78], [0, 0.76]],
  [[0.11, 0], [0.18, 0.07], [0.23, 0.2], [0.21, 0.33], [0.13, 0.4], [0.14, 0.44], [0, 0.47]],
  [[0.08, 0], [0.1, 0.04], [0.11, 0.3], [0.08, 0.48], [0.06, 0.6], [0.11, 0.7], [0, 0.68]],
];

/** What is for sale, by the order of the signs: fruit, porcelain, áo dài, coffee, silk, bánh mì. */
export function stalls(k: Kit, m: GateMaterials, pic: T.Material, sign: (i: number) => readonly [number, number, number, number], shelves: (i: number) => readonly [number, number, number, number]) {
  const r = mkRng(61), { lime, leaf, glow } = m, near = (v: number) => (r() - 0.5) * v;
  /** Colours what `fn` adds, a little warmer than it is, against the purple of the night sky. Thin things that show both sides hang on the leaf material, whose own green is taken out. */
  const dye = (c: V3, fn: () => void, thin = false) => k.light(thin ? [c[0] * 3.4, c[1] * 2.1, c[2] * 3.4] : [c[0] * 1.75, c[1] * 1.65, c[2] * 1.2], fn);
  const block = (c: V3, w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) => dye(c, () => k.box(lime, w, h, d, x, y, z, turn));
  /** Something round, from its middle `rx`, `ry` and `rz` to the outside. */
  const ball = (c: V3, x: number, y: number, z: number, rx: number, ry = rx, rz = rx) => {
    const v = 0.85 + r() * 0.3;
    dye([c[0] * v, c[1] * v, c[2] * v], () =>
      k.sheet(lime, 6, 3, (s, t) => {
        const a = -s * Math.PI * 2, o = Math.sin(t * Math.PI);
        return [x + Math.cos(a) * o * rx, y - Math.cos(t * Math.PI) * ry, z + Math.sin(a) * o * rz, s, t];
      }),
    );
  };
  /** A length of cloth hanging from y down to y - h, in folds. */
  const drape = (c: V3, x: number, y: number, z: number, w: number, h: number, turn = 0) => {
    const f = 2 + r() * 2, p = r() * 6;
    k.put(x, y, z, turn, () => dye(c, () => k.sheet(leaf, 9, 3, (s, t) => [(s - 0.5) * w * (0.86 + 0.14 * t), (t - 1) * h, Math.sin(s * f * 6.3 + p) * 0.05 * (1.2 - t), s, t]), true));
  };
  const pot = (x: number, y: number, z: number, kind: number, s: number, c: V3 = WHITE) => {
    const p = POTS[kind].map(([a, b]): [number, number] => [a * s, b * s]), q = kind === 1 ? 1 : 2;
    for (const [from, to, dyeing] of [[0, q, c], [q, q + 1, c === WHITE ? BLUE : c], [q + 1, p.length - 1, c]] as [number, number, V3][]) dye(dyeing, () => k.turned(lime, x, y, z, p.slice(from, to + 1), 9));
  };

  const goods = [
    function fruit() {
      block([0.1, 0.34, 0.2], 2.4, 0.6, 0.75, -0.4, 0.3, -0.45);
      block([0.1, 0.34, 0.2], 3.2, 1.1, 0.7, 0, 0.55, -1.15);
      const heap = (c: V3, x: number, y: number, z: number, R: number, tall = 1) => {
        dye(STRAW, () => k.turned(lime, x, y, z, [[0.3, 0], [0.37, 0.1], [0.38, 0.13], [0, 0.1]], 9));
        for (const [j, nx, nz] of [[0, 4, 3], [1, 3, 2], [2, 2, 1]]) for (let i = 0; i < nx; i++) for (let l = 0; l < nz; l++) ball(c, x + (i - (nx - 1) / 2) * R * 1.75 + near(0.02), y + 0.1 + R * tall + j * R * tall * 1.45, z + (l - (nz - 1) / 2) * R * 1.75 + near(0.02), R, R * tall);
      };
      ([[0.98, 0.42, 0.04], [0.86, 0.06, 0.3], [0.98, 0.7, 0.1]] as V3[]).forEach((c, i) => heap(c, -1.2 + i * 0.8, 0.6, -0.42, 0.1, i === 1 ? 1.3 : 1));
      ([[0.46, 0.66, 0.14], [0.78, 0.07, 0.05], [0.7, 0.48, 0.22], [0.24, 0.05, 0.14]] as V3[]).forEach((c, i) => heap(c, -1.2 + i * 0.8, 1.1, -1.12, 0.1));
      // Bananas by the bunch.
      for (let i = 0; i < 5; i++) {
        const x = -1.3 + i * 0.65, y = 2.85 - r() * 0.15, green = r() < 0.4;
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * 6.28, s = 0.13;
          dye(green ? [0.5, 0.66, 0.12] : [0.98, 0.78, 0.12], () => k.tube(lime, [[x, y, -0.3], [x + Math.cos(a) * s, y - 0.1, -0.3 + Math.sin(a) * s], [x + Math.cos(a) * s * 1.2, y - 0.34, -0.3 + Math.sin(a) * s * 1.2]], 0.045, 0.03, 4, 2));
        }
      }
    },
    function porcelain() {
      [[0.75, -0.35, 1], [1.5, -0.8, 0.95], [2.3, -1.25, 0.9]].forEach(([y, z, s], j) => {
        block(WOOD, 3.2, 0.07, 0.6, 0, y - 0.04, z);
        for (let i = 0; i < 7; i++) {
          const x = -1.38 + i * 0.46;
          if ((i + j) % 4 === 3) dye(WHITE, () => k.turned(lime, x, y, z, [[0.07, 0], [0.18, 0.07], [0.165, 0.09], [0.18, 0.13], [0.165, 0.15], [0.18, 0.19], [0.165, 0.21], [0.18, 0.25], [0, 0.2]], 9));
          else pot(x, y, z + near(0.1), (i * 2 + j) % 3, s * (0.85 + r() * 0.2), r() < 0.72 ? WHITE : r() < 0.5 ? [0.36, 0.56, 0.46] : [0.4, 0.2, 0.08]);
        }
      });
      block([0.16, 0.24, 0.44], 3.2, 0.66, 0.6, 0, 0.33, -0.35);
    },
    function aoDai() {
      const dress = (c: V3, x: number, y: number, z: number, turn: number) => {
        const W = [0.36, 0.35, 0.31, 0.26, 0.2, 0.17, 0.2, 0.2], p = r() * 6;
        k.put(x, y, z, turn, () => {
          dye([0.95, 0.93, 0.9], () => k.sheet(leaf, 2, 1, (s, t) => [(s - 0.5) * 0.4, -1.95 + t * 1.2, -0.03, s, t]), true);
          dye(c, () => {
            k.sheet(leaf, 6, 7, (s, t) => [(s * 2 - 1) * W[Math.round(t * 7)], -1.6 * (1 - t), Math.sin(s * 8 + p) * 0.05 * (1 - t) + 0.05 * Math.sin(s * Math.PI), s, t]);
            for (const o of [-1, 1]) k.tube(leaf, [[o * 0.17, -0.02, 0.02], [o * 0.29, -0.34, 0.03], [o * 0.33, -0.78, 0.06]], 0.06, 0.045, 5, 3);
            k.turned(leaf, 0, -0.02, 0.02, [[0.075, 0], [0.06, 0.09]], 6);
          }, true);
        });
      };
      dye(STEEL, () => k.tube(lime, [[-1.65, 2.72, -0.5], [0.85, 2.72, -0.5]], 0.025, 0.025, 4, 1));
      for (let i = 0; i < 6; i++) dress(CLOTH[(i * 3) % 8], -1.42 + i * 0.4, 2.62, -0.5, Math.PI / 2 + near(0.5));
      for (let i = 0; i < 4; i++) dress(CLOTH[(i * 3 + 1) % 8], -1.2 + i * 0.8, 3.1, -2.15, near(0.2));
      // Conical hats, their tips towards the aisle.
      for (let i = 0; i < 6; i++) {
        const x = -1.3 + i * 0.52, y = 3.12 + near(0.05);
        dye(STRAW, () => k.sheet(leaf, 12, 2, (s, t) => [x + Math.cos(s * 6.2832) * 0.25 * (1 - t), y + Math.sin(s * 6.2832) * 0.25 * (1 - t), -0.2 + 0.19 * t, s, t]), true);
      }
      block([0.42, 0.1, 0.16], 2.4, 0.5, 0.8, -0.4, 0.25, -0.5);
    },
    function coffee() {
      ([[0.16, 0.08, 0.04], [0.42, 0.44, 0.22], [0.09, 0.07, 0.06]] as V3[]).forEach((c, i) => {
        const x = -1.2 + i * 0.8;
        dye([0.46, 0.32, 0.17], () => k.turned(lime, x, 0, -0.4, [[0.27, 0], [0.36, 0.2], [0.37, 0.45], [0.31, 0.62], [0.35, 0.69], [0.3, 0.7]], 9));
        dye(c, () => k.turned(lime, x, 0, -0.4, [[0.31, 0.66], [0.17, 0.74], [0, 0.77]], 9));
      });
      block(WOOD, 3.2, 1.05, 0.7, 0, 0.52, -1.15);
      // Jars of beans, dried fruit and sweets, two rows deep.
      for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) {
        const x = -1.42 + i * 0.355, y = 1.05 + j * 0.42, z = -1 - j * 0.28;
        if (j) block(WOOD, 0.36, 0.42, 0.26, x, 1.26, z);
        dye([[0.3, 0.15, 0.06], [0.85, 0.55, 0.15], [0.7, 0.14, 0.08], [0.55, 0.62, 0.24], [0.88, 0.8, 0.62]][(i * 2 + j) % 5] as V3, () => k.turned(lime, x, y, z, [[0.13, 0], [0.145, 0.03], [0.145, 0.27], [0.11, 0.31]], 8));
        dye(i % 2 ? [0.75, 0.08, 0.08] : [0.1, 0.3, 0.7], () => k.turned(lime, x, y, z, [[0.115, 0.3], [0.115, 0.37], [0, 0.37]], 8));
      }
    },
    function silk() {
      // Bolts on top of each other, their ends to the aisle.
      const R = 0.125;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 12 - (j % 2); i++) {
        const x = (i - (11 - (j % 2)) / 2) * R * 2.06, y = 0.42 + R + j * R * 1.76, z = -0.12 - j * 0.05 - r() * 0.06, c = CLOTH[(r() * 8) | 0];
        dye(c, () => {
          k.tube(lime, [[x, y, z - 1], [x, y, z]], R, R, 7, 1);
          k.sheet(lime, 7, 1, (s, t) => [x + Math.cos(s * 6.2832) * R * (1 - t), y + Math.sin(s * 6.2832) * R * (1 - t), z, s, t]);
        });
      }
      block(WOOD, 3.3, 0.42, 1.1, 0, 0.21, -0.65);
      for (let i = 0; i < 6; i++) drape(CLOTH[(i * 5 + 2) % 8], -1.36 + i * 0.545, 3.2, -0.45 - (i % 2) * 0.12, 0.62, 1.35 + r() * 0.3);
      for (let i = 0; i < 4; i++) drape(CLOTH[(i * 3 + 4) % 8], -1.25 + i * 0.84, 3.2, -1.7, 0.95, 2.2);
    },
    function banhMi() {
      block([0.78, 0.1, 0.09], 3.1, 0.95, 0.8, 0, 0.475, -0.5);
      for (let i = 0; i < 6; i++) block([0.95, 0.85, 0.62], 0.26, 0.7, 0.02, -1.3 + i * 0.52, 0.5, -0.09);
      // The glass case, lit from behind; loaves on its shelves and in a basket next to it.
      k.light([0.62, 0.38, 0.14], () => k.box(glow, 1.6, 0.95, 0.03, -0.7, 1.5, -0.85));
      for (const y of [0.98, 1.36]) {
        block(STEEL, 1.7, 0.04, 0.7, -0.7, y, -0.5);
        for (let i = 0; i < 7; i++) for (const z of [-0.3, -0.52]) ball([0.86, 0.5, 0.18], -1.36 + i * 0.22, y + 0.1, z + near(0.03), 0.085, 0.075, 0.2);
      }
      for (const x of [-1.54, 0.14]) for (const z of [-0.17, -0.85]) block(STEEL, 0.05, 1.05, 0.05, x, 1.48, z);
      block([0.78, 0.1, 0.09], 1.8, 0.1, 0.8, -0.7, 2.03, -0.5);
      dye(STRAW, () => k.turned(lime, 0.52, 0.95, -0.5, [[0.22, 0], [0.31, 0.2], [0.33, 0.24], [0, 0.17]], 10));
      for (let i = 0; i < 10; i++) k.put(0.52 + near(0.26), 1.17 + (i > 6 ? 0.12 : 0), -0.5 + near(0.24), r() * 3, () => ball([0.86, 0.5, 0.18], 0, 0, 0, 0.085, 0.075, 0.2));
      // Pork rolls in banana leaves.
      for (let i = 0; i < 6; i++) dye([0.16, 0.36, 0.12], () => k.tube(lime, [[-1.2 + i * 0.3, 2.95, -0.35], [-1.2 + i * 0.3, 2.5, -0.35]], 0.07, 0.07, 6, 1));
    },
  ];

  const { n, w, d, h } = ROW, L = n * w;
  k.box(lime, L, 0.2, d, 0, h + 0.1, -d / 2 - 0.03);
  block([0.3, 0.25, 0.22], L, h - 4.4, 0.1, 0, (h + 4.4) / 2, -d);
  for (let i = 0; i <= n; i++) for (const z of [-0.08, -d + 0.1]) block(STEEL, 0.09, h, 0.09, (i - n / 2) * w, h / 2, z);
  goods.forEach((fill, i) =>
    k.put((i - (n - 1) / 2) * w, 0, 0, 0, () => {
      k.lamp([0, 2.95, -0.1], [0.85, 0.72, 0.5], 3.4);
      k.panel(pic, shelves(i), w, 4.4, 0, 2.2, -d);
      fill();
      // The sign, a strip light under it, and what is kept on top.
      block([0.1, 0.09, 0.1], w - 0.12, 0.86, 0.1, 0, 3.88, -0.05);
      k.light([2.3, 2.2, 2], () => k.panel(pic, sign(i), w - 0.22, 0.78, 0, 3.88, 0.01));
      k.light([2.3, 2.15, 1.8], () => k.box(glow, w - 0.9, 0.05, 0.06, 0, 3.4, -0.16));
      block(WOOD, w - 0.1, 0.06, d - 0.2, 0, 4.36, -d / 2);
      for (let x = -w / 2 + 0.25; x < w / 2 - 0.5; ) {
        const bw = 0.45 + r() * 0.5, bh = 0.35 + r() * 0.75;
        block(r() < 0.7 ? CARD : CLOTH[(r() * 8) | 0], bw, bh, 0.8, x + bw / 2, 4.39 + bh / 2, -0.55 - r() * 0.2, near(0.12));
        x += bw + 0.05;
      }
    }),
  );
}
