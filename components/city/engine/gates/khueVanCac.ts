import * as T from 'three';
import { fetchModel, fetchPicture, type Model } from '../models';
import { HORN, SUN } from './carvings';
import type { Kit, Shape, V3 } from './kit';
import { painted, specks, type GateMaterials } from './paint';
import { lantern, tree } from './props';

type Piece = [number, number, number, number];

/** Pieces of the gate's own picture, [s, t, width, height] from the lower left corner. */
const FRIEZE: Piece = [0.125, 0.875, 0.5, 0.125], RAILING: Piece = [0.125, 0.75, 0.5, 0.125], POND: Piece = [0.125, 0.5, 0.5, 0.25], VERSE: Piece[] = [[0.625, 0.5, 0.0625, 0.5], [0.6875, 0.5, 0.0625, 0.5]], BOARDS: Piece = [0.75, 0.5, 0.25, 0.5], NAME: Piece = [0.125, 0.375, 0.25, 0.125];

function draw(g: CanvasRenderingContext2D, W: number, H: number, r: () => number) {
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  /** Carved line work: every stroke once as a shadow, once as the lit edge. */
  const carve = (dark: string, lit: string, t: number, strokes: () => void) => {
    g.lineCap = 'round';
    for (const [c, o, w] of [[dark, 2, t * 1.7], [lit, 0, t]] as [string, number, number][]) {
      g.save();
      g.translate(o, o);
      g.strokeStyle = c;
      g.lineWidth = w;
      strokes();
      g.restore();
    }
  };
  const curl = (x: number, y: number, R: number, a: number, turn: number) => {
    g.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, q = a + turn * t * 7.5, d = R * (1 - t * 0.85);
      g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d);
    }
    g.stroke();
  };
  // Carved band below the railing.
  rect('#6d2015', 128, 0, 512, 64);
  rect('#8d3020', 128, 4, 512, 5);
  rect('#4a130c', 128, 55, 512, 9);
  carve('#3a0e08', '#c9a062', 3.6, () => {
    for (let i = 0; i < 16; i++) {
      curl(144 + i * 32, 32, 13, i % 2 ? 0 : Math.PI, i % 2 ? 1 : -1);
      g.beginPath();
      g.moveTo(144 + i * 32, 46);
      g.quadraticCurveTo(160 + i * 32, 52, 176 + i * 32, 46);
      g.stroke();
    }
  });
  carve('#3a0e08', '#a8824c', 2.4, () => {
    for (let i = 0; i < 16; i++) for (const [y, R] of [[18, 7], [44, 6]]) curl(160 + i * 32, y, R, i % 2 ? Math.PI : 0, i % 2 ? -1 : 1);
  });
  // Turned balusters.
  rect('#2c0a06', 128, 64, 512, 64);
  for (let i = 0; i < 22; i++) {
    const x = 128 + (i + 0.5) * 23.3;
    for (const [c, k] of [['#7d1d12', 1], ['#c24a34', 0.4]] as [string, number][]) {
      g.fillStyle = c;
      g.beginPath();
      for (const [y, R] of [[92, 6], [100, 8.5], [106, 4], [116, 5.5]]) g.ellipse(x - (1 - k) * 2, y, R * k, 7, 0, 0, 7);
      g.fill();
    }
  }
  for (const [y, h] of [[64, 8], [78, 6], [120, 8]]) {
    rect('#a32c1c', 128, y, 512, h);
    rect('#c9503a', 128, y, 512, 2);
  }
  // Balustrade of the pond: weathered stone around green glazed lattice.
  rect('#a7a498', 128, 128, 512, 128);
  rect('#c2bfb3', 128, 128, 512, 20);
  rect('#7b786d', 128, 148, 512, 6);
  for (const [x, w] of [[146, 104], [270, 228], [518, 104]]) {
    rect('#6f6c62', x - 5, 167, w + 10, 70);
    rect('#0d1a12', x, 172, w, 60);
    if (w > 200) {
      g.strokeStyle = '#4c8f62';
      g.lineWidth = 6;
      for (let i = 0; i < 8; i++) for (const y of [187, 217]) g.strokeRect(x + 4 + i * 28.4, y - 12, 22, 24);
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        g.arc(x + 15 + i * 28.4, 202, 9, 0, 7);
        g.stroke();
      }
    } else rect('#8d8a7e', x, 172, w, 60);
  }
  // A line of the stele of 1442 on two lacquered boards: talent is the breath of the nation.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [['HIỀN', 'TÀI'], ['NGUYÊN', 'KHÍ']].forEach((words, i) => {
    const x = 640 + i * 64;
    rect('#b8862c', x, 0, 64, 256);
    rect('#5c0f0a', x + 5, 5, 54, 246);
    g.fillStyle = '#ffcf6b';
    words.forEach((w, j) => {
      g.save();
      g.translate(x + 32, 66 + j * 122);
      g.rotate(Math.PI / 2);
      g.font = '700 25px "Times New Roman", serif';
      g.fillText(w, 0, 2);
      g.restore();
    });
  });
  // Red boards of the upper room, thin gold lines.
  rect('#8c1f15', 768, 0, 256, 256);
  for (let i = 0; i < 9; i++) rect('rgba(40,6,4,.55)', 768 + i * 28.4, 0, 3, 256);
  g.strokeStyle = '#c08a34';
  g.lineWidth = 3;
  for (const [y, h] of [[8, 50], [66, 120], [194, 54]]) g.strokeRect(778, y, 236, h);
  // Name board.
  rect('#c9952e', 128, 256, 256, 64);
  rect('#6d1410', 135, 263, 242, 50);
  g.fillStyle = '#ffd77a';
  g.font = '700 31px "Times New Roman", serif';
  g.fillText('KHUÊ VĂN CÁC', 256, 290);
  specks(g, W, H, r, 2600);
}

/** Pillars (centre, half their thickness, height), the floor on them, the room (half its width and depth), its eaves. */
const PX = 13.4, PZ = 11.4, T2 = 2.1, H = 16, F = H + 2.1, RX = 10.6, RZ = 9.2, EAVE = 29.4;

function lamps(k: Kit) {
  const warm: V3 = [1.05, 0.66, 0.34];
  k.both(() => {
    for (const [x, z] of [[18.6, 19.5], [9.8, 19.5]]) k.lamp([x, 0.6, z], [0.38, 0.31, 0.22], 19);
    k.lamp([19, 0.6, 0], [0.36, 0.3, 0.22], 14);
    for (const x of [27, 38]) k.lamp([x, 0.7, 4.5], [0.75, 0.5, 0.27], 11);
    for (const x of [8, 16]) k.lamp([x, EAVE + 9, 17], [0.5, 0.44, 0.36], 16);
    for (const s of [-1, 1]) k.lamp([RX + 4.2, F + 3.4, s * 5], warm, 10);
  });
  for (const s of [-1, 1]) for (const x of [-9, 0, 9]) k.lamp([x, F + 3.4, s * (RZ + 4.4)], warm, 10);
  k.lamp([0, 8, 0], [0.42, 0.28, 0.16], 17);
  k.lamp([0, F + 5.4, 0], [1.1, 0.72, 0.34], 13);
  k.lamp([0, EAVE + 11, 13], [0.5, 0.44, 0.36], 14);
}

/** Runs `fn` once for every pillar, standing at its foot. */
const pillars = (k: Kit, fn: () => void) => {
  for (const s of [-1, 1]) k.both(() => k.put(PX, 0, s * PZ, 0, fn));
};

/** One face of a pillar, modelled in Blender (scripts/pillar): its width, its height and how far it stands out. */
export type Carving = { model: Model<{ size: V3 }>; picture: ImageBitmap };

/** The carved face, or nothing if it does not come: the pillars are plain then. */
export const fetchCarving = (): Promise<Carving | null> =>
  Promise.all([fetchModel<{ size: V3 }>('pillar.bin'), fetchPicture('pillar.webp', { colorSpaceConversion: 'none' })]).then(
    ([model, picture]) => ({ model, picture }),
    (e) => (console.warn('[city] pillars', e), null),
  );

/** Puts the carved face on every side of the four pillars; on both sides of the road the dragons look to its middle. */
export function carvePillars(k: Kit, skin: T.Material, { about: { size: [w, h, out] }, list }: Carving['model']) {
  const part = (a: Int8Array | Int16Array | Uint16Array, by: number[]) => Float32Array.from(a, (v, i) => v * by[i % by.length]);
  const face: Shape = {
    position: part(list(Int16Array, 'position'), [w / 2 / 32767, h / 32767, out / 32767]),
    normal: part(list(Int8Array, 'normal'), [1 / 127]),
    uv: part(list(Uint16Array, 'uv'), [1 / 65535]),
    index: list(Uint16Array, 'index'),
  };
  lamps(k);
  pillars(k, () => {
    for (let q = 0; q < 4; q++) k.put(0, 0, 0, (q * Math.PI) / 2, () => k.put(0, H - h, T2, 0, () => k.model(skin, face)));
  });
}

/** What the carved faces are covered with. */
export function carvedStone(picture: ImageBitmap, maxAniso: number) {
  const map = new T.Texture(picture);
  map.flipY = false;
  map.anisotropy = maxAniso;
  map.needsUpdate = true;
  return painted(map, 1);
}

/**
 * Khuê Văn Các, the pavilion of the Khuê star in the Temple of Literature, Hà Nội: four whitewashed pillars with
 * carved panels, on them a red wooden room with a round window in every wall, short rays running from its ring to
 * the frame, and two tiers of old tiles under rearing scrolls. Brick walls, ponds and big trees around it.
 */
export function khueVanCac(k: Kit, m: GateMaterials) {
  const pic = m.pieces(1024, 512, 103, draw), red = m.plaster(0x9a2416), dark = m.plaster(0x541409), grey = m.mosaic(0x8d8a80), bark = m.plaster(0x5a4636), brick = m.brick(8, 0xc58a62);
  const tiles = m.roof(0x8d7360, 0xa08a74, grey);
  lamps(k);

  // The core of the pillars, thin enough for the sunk panels of the carved faces, which arrive later (`carvePillars`).
  pillars(k, () => {
    k.box(m.lime, 2 * T2 - 0.4, H, 2 * T2 - 0.4, 0, H / 2, 0);
    k.box(m.stone, 2 * T2 + 0.7, 0.9, 2 * T2 + 0.7, 0, 0.45, 0);
    k.box(m.lime, 2 * T2 + 0.3, 0.35, 2 * T2 + 0.3, 0, 1.05, 0);
  });
  // Beams and boards overhead, the carved band around the floor.
  const FX = PX + T2 + 0.5, FZ = PZ + T2 + 0.5;
  k.box(m.under, 2 * FX - 0.4, 0.4, 2 * FZ - 0.4, 0, H + 0.4, 0);
  k.box(dark, 2 * FX, F - H - 0.2, 2 * FZ, 0, (F + H) / 2 + 0.1, 0);
  for (const z of [-PZ, PZ]) k.box(red, 2 * (PX - T2), 0.7, 0.9, 0, H - 0.35, z);
  k.both(() => k.box(red, 0.9, 0.7, 2 * (PZ - T2), PX, H - 0.35, 0));
  for (const z of [-5.6, 0, 5.6]) k.box(red, 2 * PX - 1, 0.7, 0.8, 0, H, z);

  /** One side of the upper floor, seen from outside: `a` half its length, `z` how far out, `b` half the room's. */
  const side = (a: number, z: number, b: number, c: number) => {
    const n = a > 15 ? 2 : 2, Q = 4.55, mid = F + 0.35 + Q, top = EAVE + 0.6;
    for (let i = 0; i < n; i++) k.panel(pic, FRIEZE, (2 * a) / n, F - H, ((i + 0.5) / n - 0.5) * 2 * a, (F + H) / 2, z + 0.03);
    // Railing, open in front of the window.
    for (const s of [-1, 1]) {
      const w = a - 5.4, x = s * (5.4 + w / 2);
      for (const t of [0, Math.PI]) k.panel(pic, RAILING, w, 2, x, F + 1.05, z - 0.45 + (t ? -0.12 : 0.12), t);
      k.box(red, w, 0.24, 0.4, x, F + 2.1, z - 0.45);
      for (const p of [5.4, a - 0.45]) k.turned(red, s * p, F, z - 0.45, [[0.32, 0], [0.32, 2.5], [0.2, 2.6], [0.36, 2.85], [0.2, 3.15], [0, 3.2]], 7);
    }
    // The wall: boards beside a square frame, in it the ring and its rays.
    k.put(0, 0, c, 0, () => {
      const w = b - Q;
      for (const s of [-1, 1]) {
        k.box(red, w, top - F, 0.3, s * (Q + w / 2), (top + F) / 2, -0.17);
        k.panel(pic, BOARDS, w, top - F, s * (Q + w / 2), (top + F) / 2, 0);
        k.panel(pic, VERSE[s < 0 ? 0 : 1], 1.75, 7, s * (Q + 1.35), mid - 0.2, 0.12);
        k.box(dark, 0.5, 2 * Q + 0.4, 0.6, s * Q, mid, 0);
        k.turned(red, s * b, F, 0, [[0.62, 0], [0.62, 0.4], [0.46, 0.5], [0.46, top - F]], 9);
      }
      for (const y of [mid - Q, mid + Q]) k.box(dark, 2 * Q + 0.5, 0.5, 0.6, 0, y, 0);
      k.box(red, 2 * Q, top - mid - Q, 0.3, 0, (top + mid + Q) / 2, -0.1);
      const R = 3.55, dot = (q: number, d: number): V3 => [Math.cos(q) * d, mid + Math.sin(q) * d, 0.05];
      k.tube(red, Array.from({ length: 25 }, (_, i) => dot((i / 24) * Math.PI * 2, R)), 0.36, 0.36, 6, 48);
      for (let i = 0; i < 16; i++) {
        const q = ((i + 0.5) / 16) * Math.PI * 2, d = Math.min((Q - 0.2) / Math.max(Math.abs(Math.cos(q)), Math.abs(Math.sin(q))), 5.6);
        k.tube(red, [dot(q, R), dot(q, (R + d) / 2), dot(q, d)], 0.2, 0.26, 5, 2);
      }
      // Carved brackets reaching out below the eaves.
      for (const s of [-1, 1]) for (const x of [s * b, s * (Q + 0.1)]) {
        for (const [y, l] of [[4.5, 1], [3.5, 2.1], [2.5, 3.4], [1.5, 4.8]]) {
          k.box(red, 0.5, 0.45, l, x, EAVE - y, l / 2);
          k.box(dark, 0.62, 0.55, 0.62, x, EAVE - y + 0.5, l - 0.4);
        }
        k.box(red, 0.6, 0.55, 6.2, x, EAVE - 0.72, 3.1);
      }
    });
  };
  for (const t of [0, Math.PI]) k.put(0, 0, 0, t, () => side(FX, FZ, RX, RZ));
  for (const t of [-1, 1]) k.put(0, 0, 0, (t * Math.PI) / 2, () => side(FZ, FX, RZ, RX));
  k.box(red, 7.4, 1.7, 0.3, 0, EAVE - 1.5, RZ + 0.7);
  k.panel(pic, NAME, 7, 1.5, 0, EAVE - 1.5, RZ + 0.87);
  lantern(k, m, 0, F + 6, 0, [1.8, 1.15, 0.4], 2);
  k.tube(dark, [[0, F + 7, 0], [0, EAVE, 0]], 0.08, 0.08, 4, 1);

  // Two tiers of roof; scrolls rear up at every corner and at both ends of the ridge, the sun between them.
  k.roof(tiles, 0, EAVE, 0, [8.7, 7.3], [17.4, 16], 4.1, 2.7, [RX, RZ], 0.45);
  k.box(dark, 17.2, 1.5, 14.4, 0, EAVE + 4.4, 0);
  const U = EAVE + 5, RIDGE = U + 5.5;
  k.roof(tiles, 0, U, 0, [8, 4.3], [13.2, 11.4], 2, 1.7, [8.6, 7.2], 0.42);
  k.gable(tiles, red, 0, U + 2, 0, 8, 4.3, 3.5);
  k.box(grey, 17.4, 0.8, 0.55, 0, RIDGE + 0.3, 0);
  k.carve(grey, SUN, 0, RIDGE + 0.6, 0, 1.15);
  k.both(() => {
    k.carve(grey, HORN, 6.9, RIDGE + 0.6, 0, 1.25);
    for (const s of [-1, 1]) {
      k.carve(grey, HORN, 16.8, EAVE + 1.9, s * 15.4, 0.95, 1, (-s * Math.PI) / 4);
      k.carve(grey, HORN, 12.7, U + 1.2, s * 10.9, 0.75, 1, (-s * Math.PI) / 4);
    }
  });

  // Old brick walls with a small gate on either side, ponds in front, trees all around.
  k.both(() => {
    k.wall(brick, 15.4, 50, -2.6, -1.2, () => 8, [[31, 3.8, 4.2, 1.9]]);
    k.box(m.stone, 34.8, 0.5, 2.2, 32.6, 8.2, -1.9);
    k.box(brick, 7.4, 2.6, 2.4, 31, 9.3, -1.9);
    k.roof(tiles, 31, 10.6, -1.9, [2.6, 0.15], [4.8, 2.7], 2, 0.8);
    k.floor(m.slabs, 19, 50, -11, 30, 0.05);
    k.light([0.2, 0.2, 0.2], () => k.floor(m.water, 21.4, 50, 7, 29, 0.12));
    for (const [x0, z0, x1, z1] of [[21, 7, 21, 29], [21, 7, 49, 7], [21, 29, 49, 29]]) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 7.5);
      k.put((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0), () => {
        for (let i = 0; i < n; i++) for (const t of [0, Math.PI]) k.panel(pic, POND, L / n, 1.9, ((i + 0.5) / n - 0.5) * L, 0.95, t ? -0.3 : 0.3, t);
        k.box(m.stone, L, 0.25, 0.9, 0, 1.95, 0);
        for (let i = 0; i <= n; i++) k.box(m.stone, 0.9, 2.5, 0.9, (i / n - 0.5) * L, 1.25, 0);
      });
    }
    for (const x of [23.5, 45]) k.lamp([x, 1.2, 18], [0.3, 0.42, 0.3], 14);
    [[25, -9, 23, 5], [42, -9, 27, 6], [44, 17, 21, 7]].forEach(([x, z, h, seed]) => {
      tree(k, m, bark, x, z, h, seed);
      k.lamp([x - 3, 1, z + 4], [0.55, 0.62, 0.34], h * 0.95);
    });
  });
  return { hy: 51 };
}
