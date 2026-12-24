import type { Kit, RoofMats, V3 } from './kit';
import { DRAGON, SCROLL, SUN } from './carvings';
import { specks, type GateMaterials } from './paint';

/** Pieces of the gate's own picture, [s, t, width, height] from the lower left corner. */
const BAY = [0, 0.5, 0.25, 0.5], WINDOW = [0.25, 0.5, 0.25, 0.5], LEAF = [0.5, 0.5, 0.125, 0.5], MEDAL = [0.625, 0.5, 0.25, 0.5], FLAG = [0.875, 0.5, 0.125, 0.25], PLAQUE = [0.876, 0.822, 0.123, 0.106], RAIL = [0, 0.25, 1, 0.25];
type Piece = [number, number, number, number];

function draw(g: CanvasRenderingContext2D, W: number, H: number, r: () => number) {
  const frame = (x: number, y: number, w: number, h: number, c: string, t: number) => {
    g.strokeStyle = c;
    g.lineWidth = t;
    g.strokeRect(x + t / 2, y + t / 2, w - t, h - t);
  };
  // Lower storey: four red door leaves, latticed above, carved boards below, light behind the lattice.
  g.fillStyle = '#4a120c';
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 4; i++) {
    const x = 6 + i * 61.5;
    g.fillStyle = '#7d2416';
    g.fillRect(x, 8, 59, 240);
    g.fillStyle = '#d99a48';
    g.fillRect(x + 7, 18, 45, 122);
    g.fillStyle = '#7d2416';
    for (let a = 0; a < 6; a++) g.fillRect(x + 7 + a * 8.6, 18, 2.6, 122);
    for (let a = 0; a < 12; a++) g.fillRect(x + 7, 18 + a * 10.6, 45, 2.6);
    for (const [y, h] of [[150, 28], [186, 52]]) {
      g.fillStyle = '#a8411f';
      g.fillRect(x + 7, y, 45, h);
      frame(x + 9, y + 2, 41, h - 4, '#d9a23c', 2);
    }
    frame(x, 8, 59, 240, '#b4761f', 2);
  }
  // Upper storey: ochre boards in red frames around a barred window.
  g.fillStyle = '#5c160f';
  g.fillRect(256, 0, 256, 256);
  for (const [x, w] of [[262, 52], [454, 52]]) {
    for (const [y, h] of [[14, 60], [84, 88], [182, 60]]) {
      g.fillStyle = '#c98a34';
      g.fillRect(x, y, w, h);
      frame(x + 4, y + 4, w - 8, h - 8, '#7d2416', 3);
    }
  }
  g.fillStyle = '#eeb055';
  g.fillRect(324, 40, 120, 128);
  g.fillStyle = '#5c160f';
  for (let a = 0; a <= 12; a++) g.fillRect(324 + a * 9.8, 40, 4, 128);
  g.fillRect(324, 98, 120, 6);
  frame(320, 36, 128, 136, '#d9a23c', 3);
  g.fillStyle = '#c98a34';
  g.fillRect(324, 184, 120, 58);
  frame(328, 188, 112, 50, '#7d2416', 3);
  // One leaf of the great door: gilded bars over solid boards.
  g.fillStyle = '#2a2a14';
  g.fillRect(512, 0, 128, 256);
  g.fillStyle = '#b8922e';
  for (let a = 0; a < 9; a++) g.fillRect(520 + a * 13, 6, 6, 244);
  for (const y of [6, 78, 128, 176, 238]) g.fillRect(514, y, 124, 10);
  // Openwork medallion of the wings, a round "long life" sign in glazed tile.
  g.fillStyle = '#55503f';
  g.fillRect(640, 0, 256, 256);
  g.translate(768, 128);
  for (const [R, c] of [[112, '#d8d2c2'], [98, '#171410'], [90, '#4f7a52'], [80, '#171410']] as [number, string][]) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.fill();
  }
  g.strokeStyle = '#d9b04a';
  g.lineWidth = 9;
  for (let q = 0; q < 4; q++) {
    g.rotate(Math.PI / 2);
    g.beginPath();
    g.moveTo(-52, -56);
    g.lineTo(52, -56);
    g.moveTo(-34, -36);
    g.lineTo(34, -36);
    g.moveTo(0, -76);
    g.lineTo(0, -8);
    g.moveTo(-14, -16);
    g.lineTo(14, -16);
    g.stroke();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  // The five-coloured flag of the old court.
  ['#d8d8e8', '#2f59c4', '#2f9a4a', '#f2c531', '#d2281c'].forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(896 + i * 11, 128 + i * 11, 128 - i * 22, 128 - i * 22);
  });
  // The name board.
  g.fillStyle = '#7a1410';
  g.fillRect(896, 0, 128, 128);
  g.fillStyle = '#c9952e';
  g.fillRect(896, 36, 128, 56);
  g.fillStyle = '#8c1812';
  g.fillRect(901, 41, 118, 46);
  g.fillStyle = '#ffd77a';
  g.font = '700 21px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('NGỌ MÔN', 960, 65);
  // The balustrade: panels of pierced glazed tile, blue hexagons, yellow lattice, green bars, each in a white frame.
  g.fillStyle = '#b9b2a2';
  g.fillRect(0, 256, W, 128);
  const pane = (x: number, w: number, c: string, kind: number) => {
    g.save();
    g.beginPath();
    g.rect(x, 278, w, 78);
    g.clip();
    g.fillStyle = '#14100c';
    g.fillRect(x, 278, w, 78);
    g.strokeStyle = g.fillStyle = c;
    g.lineWidth = 5;
    if (kind === 0)
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < w / 22 + 1; i++) {
          g.beginPath();
          for (let a = 0; a <= 6; a++) g.lineTo(x + i * 23 + (j % 2) * 11 + Math.cos((a * Math.PI) / 3) * 10, 285 + j * 21 + Math.sin((a * Math.PI) / 3) * 10);
          g.stroke();
        }
    else if (kind === 1)
      for (let i = 0; i < w / 26 + 1; i++)
        for (let j = 0; j < 3; j++) {
          g.strokeRect(x + i * 26, 278 + j * 26, 26, 26);
          g.beginPath();
          g.arc(x + i * 26 + 13, 291 + j * 26, 8, 0, 7);
          g.stroke();
        }
    else for (let i = 0; i < w / 13; i++) for (const [y, a, b] of [[278, 8, 8], [286, 4, 14], [300, 7, 34], [334, 4, 14], [348, 8, 8]]) g.fillRect(x + i * 13 + (13 - a) / 2, y, a, b);
    g.restore();
    frame(x - 5, 273, w + 10, 88, '#e4ddcd', 5);
  };
  pane(22, 300, '#3f72b8', 0);
  pane(352, 74, '#cf9a35', 1);
  pane(456, 250, '#d8a63f', 1);
  pane(736, 74, '#4c7fb5', 0);
  pane(840, 164, '#4f9a62', 2);
  specks(g, W, H, r, 2500);
}

/**
 * Ngọ Môn, the south gate of the citadel of Huế: a stone platform in the shape of a U that you ride into, three
 * square passages ahead (the middle one was the king's) and a vaulted one in each wing. On top the Five Phoenix
 * Pavilion: a gallery all around, a second storey, yellow tiles over the middle and green ones over the rest.
 */
export function ngoMon(k: Kit, m: GateMaterials) {
  const pic = m.pieces(1024, 512, 101, draw), Y = 11, warm: V3 = [0.5, 0.31, 0.14];
  const green = m.roof(0x5f8f62, 0x9dbf7a), gold = m.roof(0xf0a832, 0xf0bf55), lac = m.plaster(0x8a2a1a), pale = m.plaster(0xa39c8e), stone = m.ashlar(Y), brick = m.brick(Y), ochre = m.plaster(0xc4933f);
  const W = 18, IN = -6, OUT = 5, cx = 24.75, hw = 6.75, zE = 24;

  // Lamps on the ground, under the eaves, and hidden ones that wash the roofs.
  k.both(() => {
    for (const [x, z] of [[-16, 9.5], [-8, 9.5]]) k.lamp([x, 0.6, z], [0.52, 0.56, 0.62], 13);
  });
  for (const s of [-1, 1]) {
    for (const [x, z] of [[21, 28], [28.5, 28], [13.5, 11], [13.5, 19]]) k.lamp([s * x, 0.6, z], [0.78, 0.54, 0.3], 14);
    k.lamp([s * 11.7, 6, 0], [0.5, 0.36, 0.2], 9);
  }
  k.lamp([0, 7.6, 1], [0.8, 0.5, 0.24], 11);

  // The platform.
  k.wall(stone, -W, W, IN, OUT, () => Y, [[-11.7, 5, 7.2, 0], [0, 13, 8.5, 0], [11.7, 5, 7.2, 0]]);
  for (const [y, h, o] of [[0.4, 0.8, 0.25], [9.7, 0.3, 0.15], [Y + 0.2, 0.5, 0.4]]) {
    if (y > 9) k.box(m.stone, 2 * W, h, o * 2, 0, y, OUT);
    k.both(() => {
      k.box(m.stone, 2 * hw + 2 * o, h, zE - IN + 2 * o, cx, y, (zE + IN) / 2);
    });
  }
  k.both(() => {
    k.put(cx, 0, 9, Math.PI / 2, () => k.wall(brick, 9 - zE, 9 - IN, -hw, hw, () => Y, [[-1.5, 3.6, 4.4, 1.8]]));
    k.panel(pic, MEDAL as Piece, 3, 3, cx, 6.2, zE + 0.05);
    for (const z of [2.8, -2.4]) k.panel(pic, LEAF as Piece, 4, 8.3, 6.42, 4.15, z, -Math.PI / 2);
    // Stone frames around the side passages.
    for (const x of [9, 14.4]) k.box(m.stone, 0.5, 7.4, 0.4, x, 3.7, OUT);
    k.box(m.stone, 5.9, 0.6, 0.4, 11.7, 7.5, OUT);
    k.box(m.stone, 0.6, 8.7, 0.4, 6.8, 4.35, OUT);
  });
  k.box(m.stone, 14.2, 0.7, 0.4, 0, 8.85, OUT);
  k.box(lac, 4.9, 1.75, 0.3, 0, 10.2, OUT + 0.3);
  k.panel(pic, PLAQUE as Piece, 4.7, 1.6, 0, 10.2, OUT + 0.47);

  /** Pierced balustrade between two points: coping, tile panels on both sides, a post every few steps. */
  const rail = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 6.4)), turn = Math.atan2(z0 - z1, x1 - x0);
    k.put((x0 + x1) / 2, y, (z0 + z1) / 2, turn, () => {
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * L;
        for (const s of [0, Math.PI]) k.panel(pic, RAIL as Piece, L / n, 1.55, x, 0.78, s ? -0.16 : 0.16, s);
      }
      k.box(pale, L, 0.2, 0.5, 0, 1.62, 0);
      for (let i = 0; i <= n; i++) k.box(pale, 0.55, 2, 0.55, (i / n - 0.5) * L, 1, 0);
    });
  };
  rail(-W, OUT, W, OUT, Y + 0.45);
  k.both(() => {
    rail(cx - hw, OUT, cx - hw, zE, Y + 0.45);
    rail(cx - hw, zE, cx + hw, zE, Y + 0.45);
    rail(cx + hw, zE, cx + hw, IN, Y + 0.45);
    // The causeway across the lotus ponds in front of the gate.
    rail(19.4, 26, 19.4, 43, 0.3);
  });
  rail(-cx - hw, IN, cx + hw, IN, Y + 0.45);

  /** Columns, red doors behind them and lanterns between them along one side of the gallery, seen from outside. */
  const gallery = (L: number, n: number, depth: number, doors: boolean) => {
    for (let i = 0; i <= n; i++) k.turned(lac, (i / n - 0.5) * L, Y + 0.3, 0, [[0.42, 0], [0.42, 0.3], [0.28, 0.35], [0.26, 5.7]], 9);
    k.box(lac, L, 0.6, 0.3, 0, Y + 5.6, 0);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * L;
      if (doors) k.panel(pic, BAY as Piece, L / n, 4.9, x, Y + 2.8, -depth);
      if (i % 2 === 0) lantern(x, Y + 4.5, 0.3);
      bulb(x, Y + 5.75, 1.7);
      k.lamp([x, Y + 5.2, 1.3], warm, 5.5);
    }
  };
  const bulb = (x: number, y: number, z: number) => k.light([2.6, 1.8, 0.8], () => k.turned(m.glow, x, y, z, [[0, -0.14], [0.14, 0], [0, 0.14]], 5));
  const lantern = (x: number, y: number, z: number) => {
    k.light([1.5, 0.95, 0.24], () => k.turned(m.glow, x, y, z, [[0, -0.55], [0.3, -0.5], [0.5, 0], [0.3, 0.5], [0, 0.55]], 6));
    k.light([1.1, 0.12, 0.06], () => k.turned(m.glow, x, y - 0.95, z, [[0.09, -0.35], [0.05, 0.4]], 4));
  };
  /** A lean-to roof along x from the eaves (z1, y) up to the wall behind (z0). */
  const lean = (r: RoofMats, x0: number, x1: number, z0: number, z1: number, y: number, h: number) => {
    const n = Math.ceil((x1 - x0) / 2), run = Math.hypot(z1 - z0, h);
    k.sheet(r.tile, n, 4, (u, v) => [x0 + (x1 - x0) * u, y + h * (0.65 * v + 0.35 * v * v), z1 + (z0 - z1) * v, x0 + (x1 - x0) * u, v * run]);
    k.sheet(r.ends, n, 1, (u, v) => [x0 + (x1 - x0) * u, y - 0.36 * (1 - v), z1 + 0.02, x0 + (x1 - x0) * u, v * 2.6]);
    k.sheet(r.under, n, 2, (u, v) => [x0 + (x1 - x0) * u, y - 0.36, z0 + (z1 - z0) * v, x0 + (x1 - x0) * u, v * (z1 - z0)]);
  };
  /** The upper storey: painted boards and barred windows, a hipped gable roof with its dragons. */
  const upper = (r: RoofMats, x: number, z: number, a: number, b: number, y0: number, y1: number, rich: boolean) => {
    const n = Math.max(1, Math.round((2 * a) / 3.4)), eave = 1.9;
    k.put(x, 0, z, 0, () => {
      for (const s of [0, Math.PI])
        k.put(0, 0, 0, s, () => {
          for (let i = 0; i < n; i++) {
            const bx = ((i + 0.5) / n - 0.5) * 2 * a;
            k.panel(pic, WINDOW as Piece, (2 * a) / n, y1 - y0, bx, (y0 + y1) / 2, b);
            bulb(bx, y1 - 0.45, b + 1.2);
            k.lamp([bx, y1 - 0.9, b + 1.1], warm, 5);
            k.lamp([bx, y1 + 1.2, b + 5.5], [0.34, 0.23, 0.1], 8);
          }
          for (let i = 0; i <= n; i++) k.box(lac, 0.3, y1 - y0, 0.3, (i / n - 0.5) * 2 * a, (y0 + y1) / 2, b);
          k.put(0, 0, 0, Math.PI / 2, () => k.panel(pic, WINDOW as Piece, 2 * b, y1 - y0, 0, (y0 + y1) / 2, a));
        });
      const ga = a - 0.4, gb = Math.min(b - 0.2, 2.1), h1 = 1.5, h2 = 0.55 + gb * 0.62;
      k.roof(r, 0, y1, 0, [ga, gb], [a + eave, b + eave], h1, 0.95, [a, b]);
      k.gable(r, ochre, 0, y1 + h1, 0, ga, gb, h2);
      const top = y1 + h1 + h2;
      k.box(r.cap, 2 * ga + 0.9, 0.62, 0.42, 0, top + 0.25, 0);
      for (const s of [-1, 1]) {
        k.carve(r.cap, rich ? DRAGON : SCROLL, s * (ga - (rich ? 2 : 0.2)), top + 0.5, 0, rich ? 0.72 : 0.62, rich ? -s : s);
        if (rich) k.carve(r.cap, SCROLL, s * (ga + 0.3), top + 0.45, 0, 0.6, s);
        for (const sz of [-1, 1]) k.carve(r.cap, SCROLL, s * (a + eave * 0.35), y1 + 0.95, sz * (b + eave * 0.35), 0.62, 1, sz > 0 ? (s > 0 ? -Math.PI / 4 : (-3 * Math.PI) / 4) : s > 0 ? Math.PI / 4 : (3 * Math.PI) / 4);
      }
      if (rich) k.carve(r.cap, SUN, 0, top + 0.5, 0, 0.62);
      k.lamp([0, top + 1.6, 3.5], [0.6, 0.44, 0.22], 8);
    });
  };

  // The Five Phoenix Pavilion: the long hall across the back of the U.
  for (const s of [0, Math.PI]) k.put(0, 0, s ? -1 : 0, s, () => {
    k.put(0, 0, 2.6, 0, () => gallery(36, 11, 2, true));
    lean(gold, -10.4, 10.4, 2.1, 4.9, Y + 6, 2.5);
    lean(green, -W - 1, -10.4, 2.1, 4.9, Y + 6, 2.5);
    lean(green, 10.4, W + 1, 2.1, 4.9, Y + 6, 2.5);
  });
  k.box(lac, 36, 0.4, 5.6, 0, Y + 6.1, -0.5);
  upper(gold, 0, -0.5, 9.6, 2.6, Y + 8.4, Y + 12, true);
  k.both(() => {
    upper(green, 14.2, -0.5, 3.5, 2.3, Y + 8.4, Y + 10.6, false);
    // Over the bend, along the arm, and the pavilion at its end.
    upper(green, cx, -0.5, 4.3, 2.9, Y + 8.3, Y + 11, false);
    k.roof(green, cx, Y + 6, 3, [3.2, 8], [6.9, 10], 2.4, 0.5, [4.4, 8.4]);
    for (const t of [1, -1]) k.put(cx + t * 4.6, 0, 6, (t * Math.PI) / 2, () => gallery(14, 4, 1.4, true));
    const pz = 17;
    k.put(cx, 0, pz, 0, () => {
      for (let q = 0; q < 4; q++) k.put(0, 0, 0, (q * Math.PI) / 2, () => k.put(0, 0, 4.7, 0, () => gallery(9.4, 3, 3, q % 2 === 0)));
      k.roof(green, 0, Y + 6, 0, [3.7, 3.7], [6.9, 6.9], 2.5, 1, [4.7, 4.7]);
    });
    upper(green, cx, pz, 3.7, 3.7, Y + 8.4, Y + 11.8, true);
  });

  k.both(() => k.floor(m.slabs, 19, 50, -8, 44, 0.05));
  // Flags of the old court along the causeway.
  k.both(() => {
    for (const z of [31, 41]) {
      k.tube(lac, [[17.6, 0.3, z], [17.6, 10.5, z]], 0.12, 0.07, 6, 1);
      k.lamp([16, 2, z + 3], [0.8, 0.7, 0.6], 11);
      for (const s of [1, -1])
        k.sheet(pic, 8, 3, (u, v) => {
          const f = s > 0 ? u : 1 - u;
          return [17.6 - f * 3.4, 6.9 + v * 3.2 - f * f * 0.9, z + Math.sin(f * 7 + z) * 0.3 * f + s * 0.02, FLAG[0] + f * FLAG[2], FLAG[1] + v * FLAG[3]];
        });
    }
  });
  return { hy: 35 };
}
