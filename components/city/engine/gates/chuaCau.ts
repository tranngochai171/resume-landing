import { DRAGON, SCROLL, SUN } from './carvings';
import type { Kit, V3 } from './kit';
import { specks, type GateMaterials } from './paint';
import { lantern, palm } from './props';

type Piece = [number, number, number, number];
type Mat = GateMaterials['lime'];

/** Pieces of the gate's own picture, [s, t, width, height] from the lower left corner. */
const ALTAR: Piece = [0, 0.5, 0.5, 0.5], BOARDS: Piece = [0.5, 0.5, 0.25, 0.5], SHOP: Piece = [0.75, 0.5, 0.25, 0.5], PICKETS: Piece = [0, 0.25, 0.5, 0.25], RIDGE: Piece = [0.5, 0.375, 0.5, 0.125], LATTICE: Piece = [0.5, 0.25, 0.25, 0.125], NAME: Piece = [0.75, 0.25, 0.25, 0.125], SHUTTERS: Piece = [0, 0, 0.25, 0.25], WINDOW: Piece = [0.25, 0, 0.125, 0.25];

function draw(g: CanvasRenderingContext2D, W: number, H: number, r: () => number) {
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const glow = (x: number, y: number, R: number, c: string) => {
    const f = g.createRadialGradient(x, y, 0, x, y, R);
    f.addColorStop(0, c);
    f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f;
    g.fillRect(x - R, y - R, R * 2, R * 2);
  };
  /** Somebody leaning on the railing, seen against the light. */
  const guest = (x: number, h: number, w: number) => {
    const y = (k: number) => 256 - h * k;
    g.fillStyle = ['#3a1a14', '#46303c', '#2c1a1e', '#5a3626'][(r() * 4) | 0];
    g.beginPath();
    g.moveTo(x - w, 256);
    g.quadraticCurveTo(x - w * 1.1, y(0.8), x - w * 0.4, y(0.84));
    g.lineTo(x + w * 0.4, y(0.84));
    g.quadraticCurveTo(x + w * 1.1, y(0.8), x + w, 256);
    g.ellipse(x, y(0.92), w * 0.44, h * 0.085, 0, 0, 7);
    g.fill();
  };
  // Inside the bridge: planks and pillars, in the middle the lit altar of the temple behind it.
  rect('#5a2015', 0, 0, 768, 256);
  for (let x = 0; x < 768; x += 13) rect(`rgba(20,6,4,${0.25 + r() * 0.3})`, x, 0, 2 + r() * 3, 256);
  rect('#2a0d08', 0, 0, 768, 26);
  for (const x of [96, 176, 316, 396, 560, 700]) rect('#7a3322', x, 0, 9, 256);
  rect('#8c2a17', 200, 34, 112, 222);
  rect('#d79a3a', 206, 40, 100, 8);
  for (const x of [206, 298]) rect('#d79a3a', x, 40, 8, 216);
  rect('#e8b45c', 226, 66, 60, 130);
  glow(256, 130, 90, 'rgba(255,214,130,.85)');
  rect('#6d1c10', 240, 100, 32, 96);
  for (const x of [232, 246, 260, 274]) rect('#ffe9b0', x, 176, 3, 20);
  for (const x of [182, 322]) rect('#b03a20', x, 50, 10, 130);
  for (const x of [48, 136, 356, 460, 540, 640, 728]) glow(x, 60, 58, 'rgba(255,176,84,.75)');
  for (const x of [30, 66, 128, 214, 292, 344, 432, 470]) guest(x, 112 + r() * 26, 6 + r() * 1.5);
  for (const x of [548, 590, 668, 730]) guest(x, 112 + r() * 26, 8 + r() * 2);
  // Shop front of a merchant's house: folding doors open onto lit shelves.
  rect('#2c160d', 768, 0, 256, 256);
  for (let i = 0; i < 3; i++) {
    const x = 780 + i * 80;
    rect(i === 1 ? '#f0bb6a' : '#d99848', x, 40, 68, 216);
    for (let j = 0; j < 4; j++) {
      rect('#6d3b1c', x, 76 + j * 42, 68, 5);
      for (let q = 0; q < 6; q++) rect(['#8a2f22', '#c5602c', '#3f5f6b', '#e9d6a4', '#7a4a7c'][(r() * 5) | 0], x + 4 + q * 11, 56 + j * 42 + r() * 8, 8, 20 - r() * 8);
    }
    rect('#472412', x - 5, 34, 7, 222);
    rect('#472412', x + 66, 34, 7, 222);
  }
  rect('#5e3219', 768, 26, 256, 12);
  // Picket railing, pointed like a garden fence.
  rect('#160a07', 0, 256, 512, 128);
  for (const y of [296, 352]) rect('#4a2a1c', 0, y, 512, 10);
  for (let i = 0; i < 12; i++) {
    const x = 9 + i * 42.7;
    for (const [c, a, b] of [['#3b2118', 0, 24], ['#7a4a35', 2, 15]] as [string, number, number][]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x + a, 384);
      g.lineTo(x + a, 282);
      g.lineTo(x + (a + b) / 2, 262);
      g.lineTo(x + b, 282);
      g.lineTo(x + b, 384);
      g.fill();
    }
  }
  // Panel of a ridge: red between white mouldings, set with a row of porcelain.
  rect('#d6d1c6', 512, 256, 512, 64);
  rect('#a5402a', 512, 266, 512, 44);
  rect('#ded9cd', 512, 274, 512, 28);
  for (let i = 0; i < 16; i++) {
    rect(i % 2 ? '#b8482e' : '#c9a24c', 516 + i * 32, 277, 24, 22);
    g.fillStyle = i % 2 ? '#e9e4d6' : '#3b57ad';
    g.beginPath();
    g.ellipse(528 + i * 32, 288, 8, 8, 0, 0, 7);
    g.fill();
  }
  // Red lattice in the white band.
  rect('#e0dbd0', 512, 320, 256, 64);
  rect('#3a120b', 518, 328, 244, 48);
  g.strokeStyle = '#c04c30';
  g.lineWidth = 5;
  for (let x = 480; x < 800; x += 20) {
    g.save();
    g.beginPath();
    g.rect(518, 328, 244, 48);
    g.clip();
    g.beginPath();
    g.moveTo(x, 328);
    g.lineTo(x + 48, 376);
    g.moveTo(x + 48, 328);
    g.lineTo(x, 376);
    g.stroke();
    g.restore();
  }
  // Name board.
  rect('#c9952e', 768, 320, 256, 64);
  rect('#6d1410', 775, 327, 242, 50);
  g.fillStyle = '#ffd77a';
  g.font = '700 38px "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('CHÙA CẦU', 896, 354);
  // Shuttered window of a merchant's house, and the green lattice in the back wall of the temple.
  rect('#c98f30', 0, 384, 256, 128);
  rect('#e2d6b4', 40, 392, 176, 112);
  rect('#2a1a10', 48, 400, 160, 96);
  rect('#e8ab55', 98, 404, 60, 88);
  rect('#2a1a10', 126, 404, 4, 88);
  for (const x of [48, 158]) {
    rect('#3f4a38', x, 400, 50, 96);
    for (let y = 408; y < 492; y += 9) rect('#2a3326', x + 6, y, 38, 4);
  }
  rect('#e4ded0', 256, 384, 128, 128);
  rect('#0f2018', 270, 398, 100, 100);
  g.strokeStyle = '#5d9b7c';
  g.lineWidth = 7;
  for (const q of [0, 33, 66, 100]) {
    g.beginPath();
    g.moveTo(270 + q, 398);
    g.lineTo(370, 498 - q);
    g.moveTo(270, 398 + q);
    g.lineTo(370 - q, 498);
    g.moveTo(270 + q, 498);
    g.lineTo(370, 398 + q);
    g.moveTo(270, 498 - q);
    g.lineTo(370 - q, 398);
    g.stroke();
  }
  specks(g, W, H, r, 2500);
}

/**
 * Chùa Cầu, the covered bridge of Hội An, seen from the canal: sandstone piers with a square opening in the middle
 * and arches beside it, a white band and a tiled roof that both rise in three straight pieces, dragons in blue and
 * white porcelain, a red house at each end. The temple sits on the far side. Yellow merchants' houses stand around.
 */
export function chuaCau(k: Kit, m: GateMaterials) {
  const pic = m.pieces(1024, 512, 102, draw), wood = m.plaster(0x5a2f22), red = m.plaster(0xb0452c), yellow = m.plaster(0xc98f30), pot = m.plaster(0x94482c), blue = m.mosaic(0x8ea3f0), sand = m.ashlar(11, 0xbba682), { hoiAn, lime } = m;
  // Half the level middle, half the whole bridge, height of the deck, half its depth; eaves and ridge above the deck, overhang.
  const M = 15.5, E = 29, D = 12.6, Z = 4.5, EAVE = 5.7, RISE = 4.5, OUT = Z + 1.7;
  const deck = (x: number) => D - 3 * Math.max(0, (Math.abs(x) - M) / (E - M)), warm: V3 = [0.62, 0.4, 0.2];
  const bays: [number, number][] = [[-E, -M], [-M, M], [M, E]];

  /** A wall between a and b that follows the deck, `lo` to `hi` above it, seen from the front or (s = -1) from behind. */
  const along = (mt: Mat, a: number, b: number, lo: number, hi: number, z: number, s = 1, p?: Piece, bend = (_: number) => 0) =>
    k.sheet(mt, Math.ceil((b - a) / 1.6), Math.max(1, Math.round((hi - lo) / 2)), (u, v) => {
      const x = s > 0 ? a + (b - a) * u : b - (b - a) * u;
      return [x, deck(x) + lo + (hi - lo) * v + bend(x), z, p ? p[0] + u * p[2] : x, p ? p[1] + v * p[3] : lo + (hi - lo) * v];
    });
  /** A beam along the whole bridge, `z` deep to the front and to the back. */
  const beam = (mt: Mat, lo: number, hi: number, z: number) => {
    for (const [a, b] of bays) {
      const n = Math.ceil((b - a) / 1.6), X = (u: number) => a + (b - a) * u;
      for (const s of [1, -1]) along(mt, a, b, lo, hi, s * z, s);
      k.sheet(mt, n, 3, (u, v) => [X(u), deck(X(u)) + hi, z - 2 * z * v, X(u), v * 2 * z]);
      k.sheet(mt, n, 3, (u, v) => [X(u), deck(X(u)) + lo, 2 * z * v - z, X(u), v * 2 * z]);
    }
  };

  // Night light: warm on the piers, violet from inside the arches, lamps along the bridge, a wash over the roof.
  k.both(() => {
    for (const [x, z] of [[13.7, 8.5], [21, 8.5], [27.5, 9]]) k.lamp([x, 0.7, z], [0.8, 0.56, 0.28], 13);
    for (const x of [17.5, 24.4]) k.lamp([x, 1, 0], [0.5, 0.22, 0.95], 7.5);
    for (const x of [6, 12, 20, 26]) {
      k.lamp([x, deck(x) + 4.4, 2.6], warm, 7.5);
      k.lamp([x, deck(x) + 9.5, 9], [0.3, 0.25, 0.2], 11);
    }
    k.lamp([35, 1, 13], [0.75, 0.45, 0.26], 14);
    k.lamp([36, 14, 13], [0.36, 0.3, 0.23], 11);
    // Small spots on the ridge figures.
    for (const x of [10.6, 23.4]) k.lamp([x, deck(x) + 13, 3], [0.42, 0.4, 0.38], 4.4);
  });
  k.lamp([0, 4, 0], [0.5, 0.36, 0.2], 14);
  k.lamp([0, D + 13.4, 3], [0.42, 0.4, 0.38], 4.4);

  // Piers, the temple's own behind them, timbers under the deck.
  k.wall(sand, -E, E, -Z, Z, (x) => deck(x) - 2, [[-24.4, 3.6, 4.9, 1.7], [-17.5, 4.2, 6, 2], [0, 24, 10, 0], [17.5, 4.2, 6, 2], [24.4, 3.6, 4.9, 1.7]]);
  k.wall(sand, -M, M, -Z - 4.2, -Z, () => D - 2, [[0, 24, 10, 0]]);
  for (let z = -8; z < 5; z += 2.4) k.box(wood, 24, 0.55, 0.6, 0, 9.75, z);
  // The white band with its mouldings and the red lattice in the middle.
  beam(lime, -0.35, 0, Z + 0.55);
  beam(lime, -1.75, -0.35, Z + 0.2);
  beam(lime, -2.15, -1.75, Z + 0.42);
  k.panel(pic, LATTICE, 9, 0.85, 0, D - 1.05, Z + 0.23);
  k.both(() => k.box(lime, 1.1, 2.3, 0.5, M, D - 1.05, Z + 0.35));

  // The gallery: floor to eaves, railing, posts, beams; inside it is lit, the altar in the middle.
  for (const [a, b] of bays) {
    const mid = a + b === 0;
    along(pic, a, b, 0, EAVE, -1.4, 1, mid ? ALTAR : BOARDS);
    along(red, a, b, 0, EAVE, -Z, -1);
    for (const [x0, x1] of mid ? [[a, 0], [0, b]] : [[a, b]]) for (const s of [1, -1]) if (s > 0 || !mid) along(pic, x0, x1, 0, 1.75, s * (Z - 0.1), s, PICKETS);
  }
  for (const x of [M, (M + E) / 2, E - 0.3]) for (const s of [-1, 1]) for (const z of [Z - 0.25, 1.6]) k.box(wood, 0.5, EAVE, 0.5, s * x, deck(x) + EAVE / 2, z);
  k.light([0.8, 0.8, 0.8], () => {
    beam(wood, EAVE - 0.75, EAVE - 0.3, Z);
  });
  k.box(wood, 6.6, 1.9, 0.2, 0, D + 4.35, Z + 0.35);
  k.panel(pic, NAME, 6.2, 1.55, 0, D + 4.35, Z + 0.47);
  for (const [x, c] of [[-22, [1.7, 0.5, 0.2]], [-13.6, [1.6, 1.25, 0.85]], [-6.5, [1.6, 1.25, 0.85]], [6.5, [1.6, 1.25, 0.85]], [13.6, [1.6, 1.25, 0.85]], [22, [1.7, 0.5, 0.2]]] as [number, V3][]) lantern(k, m, x, deck(x) + 4.5, Z + 0.7, c, 1.25);

  // The roof, in the same three pieces as the deck; both sides are alike.
  const slope = (x: number, v: number): V3 => [x, deck(x) + EAVE + RISE * (0.72 * v + 0.28 * v * v), OUT * (1 - v)], run = Math.hypot(OUT, RISE);
  for (const turn of [0, Math.PI])
    k.put(0, 0, 0, turn, () => {
      for (const [a, b] of bays) {
        const n = Math.ceil((b - a) / 1.6), X = (u: number) => a + (b - a) * u;
        k.sheet(hoiAn.tile, n, 5, (u, v) => [...slope(X(u), v), X(u), v * run]);
        k.sheet(hoiAn.ends, n, 1, (u, v) => [X(u), deck(X(u)) + EAVE - 0.5 * (1 - v), OUT + 0.02, X(u), v * 5.4]);
        k.sheet(hoiAn.under, n, 2, (u, v) => [X(u), deck(X(u)) + EAVE - 0.5, OUT * v, X(u), v * OUT]);
        // The ridge: a painted panel that turns up at both ends like a boat.
        const c = (a + b) / 2, up = (x: number) => 1.1 * Math.abs((x - c) / (b - c)) ** 7, top = EAVE + RISE;
        along(pic, a, b, top - 0.2, top + 1.15, 0.28, 1, RIDGE, up);
        k.sheet(lime, n * 2, 1, (u, v) => [X(u), deck(X(u)) + top + 1.15 + up(X(u)), 0.28 - 0.56 * v, X(u), v]);
      }
      // White ribs over the joints, curling up at the eaves.
      for (const x of [-E, -M, M, E]) k.tube(lime, [slope(x, 1), slope(x, 0.66), slope(x, 0.33), slope(x, 0.02), [x, slope(x, 0)[1] + 0.5, OUT + 0.7], [x, slope(x, 0)[1] + 1.2, OUT + 0.4]].map((p) => [p[0], p[1] + 0.22, p[2]]), 0.42, 0.2, 6, 10);
    });
  const top = (x: number) => deck(x) + EAVE + RISE + 1.1;
  k.carve(blue, SUN, 0, top(0), 0, 0.95);
  k.both(() => {
    // Upright white posts with a curl where the ridges meet.
    for (const [x, s] of [[M, 1], [E, 1]]) k.tube(lime, [[x, top(x) - 2, 0], [x, top(x) + 1, 0], [x + 0.5 * s, top(x) + 1.7, 0], [x + 1 * s, top(x) + 1.3, 0], [x + 0.7 * s, top(x) + 0.9, 0]], 0.4, 0.2, 6, 10);
    k.carve(blue, DRAGON, 10.6, top(10.6), 0, 0.85, -1);
    k.carve(blue, DRAGON, 23.4, top(23.4) + 0.05, 0, 0.8, -1, 0, deck(24) - deck(23));
  });

  // The temple behind: a plain red wall with three small windows, its own roof.
  k.box(red, 2 * M, 7.4, 4, 0, D + 1.6, -Z - 2.2);
  for (const x of [-9.5, 0, 9.5]) k.panel(pic, WINDOW, 1.7, 1.7, x, D + 3.2, -Z - 4.25, Math.PI);
  k.roof(hoiAn, 0, D + 5.2, -Z - 1.4, [M - 2.4, 0.2], [M + 1, 4.2], 3.2, 0.7);

  // Red houses at the ends of the bridge.
  k.both(() => {
    const w = 13, d = 13, x = E + w / 2, h = 12.4, z = 0.6;
    k.box(red, w, h, d, x, h / 2, z);
    k.box(lime, w + 0.5, 0.5, d + 0.5, x, 0.25, z);
    k.box(red, w + 0.35, 2.6, d + 0.35, x, 1.3, z);
    k.panel(pic, WINDOW, 2.2, 2.2, x - 1, 8.2, z + d / 2 + 0.03);
    k.roof(hoiAn, x, h, z, [w / 2 - 2.6, 0.2], [w / 2 + 1, d / 2 + 1], 3.4, 0.9);
    k.box(lime, w - 4.6, 0.9, 0.5, x, h + 3.6, z);
    k.carve(blue, SUN, x, h + 3.9, z, 0.62);
    for (const s of [-1, 1]) k.carve(blue, SCROLL, x + s * (w / 2 - 2.8), h + 3.8, z, 0.85, s);
  });

  // The old town around: paving, a low quay wall with potted palms, merchants' houses set back from the view.
  k.both(() => {
    k.floor(m.slabs, 19, 50, -9, 30, 0.05);
    k.box(sand, 0.8, 1.1, 20, 19.6, 0.55, 19.5);
    [12.5, 17, 21.5, 26].forEach((z, i) => palm(k, m, pot, 21.6, z, 5 + (i % 2) * 0.9, i * 1.9));
    [[13.8, 9.6, 7.6], [24, 10, 8.6]].forEach(([z, d, h]) => {
      k.put(38.5, 0, z, -Math.PI / 2, () => {
        // Local x runs along the street, z towards it.
        k.box(yellow, d, h, 11, 0, h / 2, 0);
        k.box(lime, d + 0.2, 0.3, 0.4, 0, 4.1, 5.6);
        k.panel(pic, SHOP, d - 0.8, 3.9, 0, 1.95, 5.53);
        for (const x of [-d / 4, d / 4]) k.panel(pic, SHUTTERS, d / 2 - 0.4, 2.7, x, 5.9, 5.53);
        k.gable(hoiAn, yellow, 0, h, 0, d / 2, 6.4, 3.4);
        k.sheet(hoiAn.ends, 6, 1, (u, v) => [(u - 0.5) * (d + 0.7), h - 0.5 * (1 - v), 6.42, u * d, v * 5.4]);
        k.sheet(hoiAn.under, 6, 1, (u, v) => [(u - 0.5) * (d + 0.7), h - 0.5, 5.4 + v, u * d, v]);
        [[1.7, 0.35, 0.2], [1.7, 1, 0.25], [0.35, 1.2, 0.6]].forEach((c, i) => lantern(k, m, (i - 1) * 3, 4.9, 6.2, c as V3, 0.9));
        for (const x of [-3, 3]) k.lamp([x, 4.4, 7.4], [0.36, 0.24, 0.13], 8.5);
      });
    });
  });
  return { hy: 34 };
}
