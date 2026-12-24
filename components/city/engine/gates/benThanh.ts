import type { Kit, V3 } from './kit';
import { specks, type GateMaterials } from './paint';
import { palm, tree } from './props';
import { ROW, stalls } from './stalls';

type Piece = [number, number, number, number];

/** Pieces of the gate's own picture, [s, t, width, height] from the lower left corner. */
const FACE: Piece = [0, 0.5, 0.25, 0.5], SHOP: Piece = [0.25, 0.5, 0.25, 0.5], WAVES: Piece = [0, 0.375, 0.25, 0.125], LOUVRE: Piece = [0, 0.3125, 0.25, 0.0625], RELIEF: Piece = [0.25, 0.25, 0.125, 0.25], TILE: Piece = [0.375, 0.25, 0.125, 0.25], POSTERS: Piece[] = [[0.625, 0.25, 0.09375, 0.25], [0.71875, 0.25, 0.09375, 0.25]], FLAG: Piece = [0.8125, 0.25, 0.1875, 0.25], TET: Piece[] = [[0.5, 0, 0.0625, 0.5], [0.5625, 0, 0.0625, 0.5]];
/** The stalls in the hall: the sign over each one and the shelves at its back. */
const sign = (i: number): Piece => [0.5 + (i % 2) * 0.25, 0.8828 - ((i / 2) | 0) * 0.1172, 0.25, 0.1172], shelves = (i: number): Piece => [0.502 + i * 0.0833, 0.502, 0.079, 0.144];
/** A plain patch of pennant colour. */
const patch = (i: number): Piece => [0.008 + i * 0.03125, 0.258, 0.0156, 0.04];

function draw(g: CanvasRenderingContext2D, W: number, H: number, r: () => number) {
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const disc = (c: string, x: number, y: number, R: number) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, R, 0, 7);
    g.fill();
  };
  const pick = (a: string[]) => a[(r() * a.length) | 0];
  const GOODS = ['#e4572e', '#f3a712', '#29a19c', '#d7263d', '#5f4bb6', '#f5e6c8', '#3f7d4e', '#e86aa6', '#2e6fb7'];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Face of the clock tower: a square frame with notched corners, a ring in it, the clock with its blue numerals.
  rect('#c4ad80', 0, 0, 256, 256);
  const notched = (o: number, c: string, t: number) => {
    const a = o, b = 256 - o, n = 40;
    g.strokeStyle = c;
    g.lineWidth = t;
    g.beginPath();
    for (const [x, y] of [[a + n, a], [b - n, a], [b - n, a + n * 0.5], [b - n * 0.5, a + n * 0.5], [b - n * 0.5, a + n], [b, a + n], [b, b - n], [b - n * 0.5, b - n], [b - n * 0.5, b - n * 0.5], [b - n, b - n * 0.5], [b - n, b], [a + n, b], [a + n, b - n * 0.5], [a + n * 0.5, b - n * 0.5], [a + n * 0.5, b - n], [a, b - n], [a, a + n], [a + n * 0.5, a + n], [a + n * 0.5, a + n * 0.5], [a + n, a + n * 0.5]]) g.lineTo(x, y);
    g.closePath();
    g.stroke();
  };
  notched(11, 'rgba(90,76,50,.55)', 9);
  notched(9, '#e6e1d2', 6);
  for (const [R, c] of [[104, '#e6e1d2'], [97, '#bda678'], [88, '#8f7c55'], [86, '#eeebe2']] as [number, string][]) disc(c, 128, 128, R);
  g.strokeStyle = '#2d7fc4';
  g.lineWidth = 11;
  g.beginPath();
  g.arc(128, 128, 79, 0, 7);
  g.stroke();
  g.font = '700 29px "Times New Roman", serif';
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillStyle = '#1f6db4';
    g.fillText(String(i), 128 + Math.sin(a) * 58, 130 - Math.cos(a) * 58);
    disc('#eeebe2', 128 + Math.sin(a) * 79, 128 - Math.cos(a) * 79, 3.4);
  }
  // A shop in the side block: goods to the ceiling, motorbikes parked in front.
  rect('#1d1512', 256, 0, 256, 256);
  for (let j = 0; j < 6; j++) {
    rect(j % 2 ? '#c98f4a' : '#e0b06a', 260, 6 + j * 32, 248, 26);
    for (let i = 0; i < 27; i++) rect(pick(GOODS), 262 + i * 9.1, 9 + j * 32 + r() * 7, 7, 21 - r() * 7);
    rect('#4a2f1c', 256, 32 + j * 32, 256, 5);
  }
  for (const x of [256, 338, 424, 506]) rect('#8d866f', x, 0, 6, 256);
  for (let i = 0; i < 6; i++) {
    const x = 276 + i * 41;
    disc('#0b0a0c', x, 236, 13);
    disc('#0b0a0c', x + 24, 236, 13);
    g.fillStyle = pick(['#b3202a', '#2b5fa5', '#d9d4c8', '#1a1a1e', '#2f7d57']);
    g.beginPath();
    g.ellipse(x + 13, 218, 17, 9, -0.2, 0, 7);
    g.fill();
    rect('#0b0a0c', x + 4, 205, 20, 6);
    disc('#ffe9b8', x - 6, 212, 3);
  }
  // Stalls along the hall you ride through: their signs, and the shelves behind the goods.
  ([['TRÁI CÂY', '#1d6b3a', '#ffe98a'], ['GỐM SỨ', '#1f4f9c', '#f2f6ff'], ['ÁO DÀI', '#a8245f', '#ffe9f2'], ['CÀ PHÊ', '#4a2412', '#ffdf9e'], ['LỤA', '#5b2a86', '#ffd76a'], ['BÁNH MÌ', '#b3202a', '#fff0b0']] as const).forEach(([text, back, ink], i) => {
    const x = 512 + (i % 2) * 256, y = ((i / 2) | 0) * 60;
    rect(back, x, y, 256, 60);
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.strokeRect(x + 6, y + 6, 244, 48);
    g.fillStyle = ink;
    g.font = '700 38px Arial, sans-serif';
    g.fillText(text, x + 128, y + 32);
    const bx = 512 + i * 85.3, tones = [['#7a4a22', '#8c2f1c', '#4d6b2a'], ['#dfe4ee', '#6f8fce', '#c9d3e6'], ['#8a2a52', '#c9a24a', '#3a5f9c'], ['#5a3018', '#8a5a2c', '#c9a878'], ['#a02a4a', '#3f6fae', '#c78a2a'], ['#b0452a', '#d9c08a', '#3f6b4a']][i];
    rect('#1c120c', bx, 180, 86, 76);
    for (let j = 0; j < 5; j++) {
      for (let q = bx + 2; q < bx + 80; ) {
        const w = 3 + r() * 6, h = 6 + r() * 5;
        rect(tones[(r() * 3) | 0], q, 193 + j * 14 - h, w, h);
        q += w + 0.8;
      }
      rect('#4a2f1c', bx, 193 + j * 14, 86, 2);
    }
  });
  // Openwork of the blocks: white waves over dark.
  rect('#ddd8c9', 0, 256, 256, 64);
  for (let i = 0; i < 4; i++) {
    rect('#2a241b', 6 + i * 63, 263, 55, 50);
    g.strokeStyle = '#ddd8c9';
    g.lineWidth = 5;
    for (let j = 0; j < 3; j++) {
      g.beginPath();
      for (let x = 0; x <= 55; x += 5) g.lineTo(6 + i * 63 + x, 275 + j * 13 + Math.sin(x / 4.4) * 4);
      g.stroke();
    }
  }
  rect('#dcd6c6', 0, 320, 256, 32);
  rect('#231e18', 5, 325, 246, 22);
  for (let x = 8; x < 250; x += 6) rect('#5b5345', x, 325, 2.5, 22);
  ['#c5202a', '#e8b51f', '#2b73c9', '#2c9a55'].forEach((c, i) => rect(c, i * 32, 352, 32, 32));
  // Ceramic reliefs: a buffalo above rice, and a fish.
  for (const x of [256, 384]) {
    rect('#e0dacb', x, 256, 128, 128);
    rect('#4c3f24', x + 9, 265, 110, 110);
    rect('#3e5b3a', x + 13, 269, 102, 102);
  }
  for (const [c, o] of [['#1f2f1c', 3], ['#c39a52', 0]] as [string, number][]) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(312 + o, 308 + o, 30, 17, 0, 0, 7);
    g.ellipse(343 + o, 300 + o, 11, 9, 0.5, 0, 7);
    for (const x of [292, 304, 322, 332]) g.rect(x + o, 316 + o, 6, 22);
    g.fill();
    g.strokeStyle = c;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(346 + o, 288 + o, 12, 0.2, 2.9);
    for (let i = 0; i < 7; i++) {
      g.moveTo(276 + i * 13 + o, 366 + o);
      g.quadraticCurveTo(278 + i * 13 + o, 350 + o, 285 + i * 13 + o, 344 + o);
    }
    g.stroke();
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(443 + o, 320 + o, 30, 15, -0.3, 0, 7);
    g.moveTo(466 + o, 312 + o);
    g.lineTo(492 + o, 292 + o);
    g.lineTo(488 + o, 326 + o);
    g.fill();
  }
  // Tết banners.
  [['CHÚC', 'MỪNG'], ['NĂM', 'MỚI']].forEach((words, i) => {
    const x = 512 + i * 64;
    rect('#b3141c', x, 256, 64, 256);
    rect('#d42a2a', x + 4, 260, 56, 248);
    for (let k = 0; k < 26; k++) {
      const fx = x + 6 + r() * 52, fy = 262 + r() * 244;
      if (Math.abs(fy - 330) < 50 || Math.abs(fy - 440) < 50) continue;
      for (let q = 0; q < 5; q++) disc('#f6c445', fx + Math.cos(q * 1.257) * 4, fy + Math.sin(q * 1.257) * 4, 2.6);
    }
    g.fillStyle = '#ffdf7e';
    words.forEach((w, j) => {
      g.save();
      g.translate(x + 33, 330 + j * 110);
      g.rotate(Math.PI / 2);
      g.font = '700 31px "Times New Roman", serif';
      g.fillText(w, 0, 0);
      g.restore();
    });
  });
  // Posters behind the arcades.
  for (const [x, a, b, t] of [[640, '#a81f2b', '#f0c24b', 'KHUYẾN MÃI'], [736, '#1f5e9c', '#e9f2f7', 'SÀI GÒN']] as [number, string, string, string][]) {
    rect('#17120f', x, 256, 96, 128);
    rect(a, x + 6, 268, 84, 108);
    disc(b, x + 48, 312, 24);
    disc(a, x + 48, 312, 15);
    g.fillStyle = b;
    g.font = '700 13px Arial, sans-serif';
    g.fillText(t, x + 48, 356);
  }
  // The flag.
  rect('#c81f22', 832, 256, 192, 128);
  g.fillStyle = '#ffd83a';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2, R = i % 2 ? 15 : 38;
    g.lineTo(928 + Math.cos(a) * R, 322 + Math.sin(a) * R);
  }
  g.fill();
  specks(g, W, H, r, 2000);
}

/** The name in letters that stand free on the parapet. */
function letters(g: CanvasRenderingContext2D, W: number, H: number) {
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = '700 45px "Times New Roman", serif';
  g.lineJoin = 'round';
  g.lineWidth = 7;
  g.strokeStyle = '#38200b';
  g.strokeText('CHỢ BẾN THÀNH', W / 2, H * 0.78, W - 16);
  g.fillStyle = '#ffd076';
  g.fillText('CHỢ BẾN THÀNH', W / 2, H * 0.78, W - 16);
}

/**
 * Chợ Bến Thành, the market of Sài Gòn: a stepped front of cream walls and white fins with a tall round arch, Tết
 * banners, the name in free-standing letters; above it the clock tower with its flat red roof. You ride in through
 * the arch, past the stalls. Lower blocks and arcades on both sides, the red roofs of the halls behind them.
 */
export function benThanh(k: Kit, m: GateMaterials) {
  const pic = m.pieces(1024, 512, 105, draw), name = m.pieces(512, 64, 106, letters, { alphaTest: 0.5 });
  const cream = m.plaster(0xb8a26c, 19), ochre = m.plaster(0xb98a35), bronze = m.plaster(0x6b5230), pot = m.plaster(0x94482c), bark = m.plaster(0x5a4636), { lime } = m;
  const roof = { ...m.roof(0xd0603a, 0xc96a45), under: lime, cap: m.plaster(0x9a4a2c) }, halls = m.roof(0x9c3a30, 0x8a4038, m.plaster(0x7a3028));
  // Front and back of the middle block, its half width and height; half the arch and its straight sides; the side blocks and the arcades.
  const F = 5, B = -19, X = 15.3, H = 22.4, A = ROW.x, S = 8.2, XS = 35.6, HS = 17, FS = 3.4, HA = 11.6;
  // The tower: half its width, its middle and half its depth, cornice, eaves.
  const TX = 10.9, TZ = -9.5, TD = 9.4, CORNICE = 36.4, EAVE = 40.2, CLOCK = 30.4;

  k.both(() => {
    k.lamp([11, 0.6, 14], [0.6, 0.52, 0.27], 26);
    for (const x of [20, 30.5]) k.lamp([x, 0.6, 12.5], [0.5, 0.43, 0.22], 21);
    for (const x of [39.4, 46.6]) k.lamp([x, 4.6, 6.4], [0.6, 0.5, 0.27], 10);
    k.lamp([9, H + 1.5, 7.5], [0.56, 0.49, 0.28], 21);
    k.lamp([TX + 7, H + 3, TZ], [0.6, 0.52, 0.3], 21);
    k.lamp([8, CORNICE + 0.6, 4.4], [0.5, 0.42, 0.26], 10);
    k.lamp([12, EAVE + 10, 6], [0.5, 0.42, 0.3], 19);
    k.lamp([25, HS + 9, 4], [0.34, 0.3, 0.24], 15);
    k.lamp([14, 0.6, B - 9], [0.5, 0.42, 0.24], 22);
  });
  k.lamp([0, CLOCK + 3, 11], [0.24, 0.22, 0.18], 14);
  k.lamp([0, H + 3, B - 6], [0.42, 0.35, 0.27], 20);
  for (const z of [1, -7, -15]) k.lamp([0, 9.5, z], [0.62, 0.48, 0.3], 11.5);

  // The middle block with the arch, open to the stalls along the hall behind it, ribs and lamps under its vault.
  k.wall(cream, -X, X, B, F, () => H, [[0, 2 * A, S, A, ROW.h]]);
  const bow = (R: number, z: number): V3[] => Array.from({ length: 13 }, (_, i): V3 => [-Math.cos((i / 12) * Math.PI) * R, S + Math.sin((i / 12) * Math.PI) * R, z]);
  k.tube(lime, [[-A - 0.3, 0, F + 0.05], [-A - 0.3, 4, F + 0.05], ...bow(A + 0.3, F + 0.05), [A + 0.3, 4, F + 0.05], [A + 0.3, 0, F + 0.05]], 0.3, 0.3, 5, 34);
  for (const z of [2, -3, -8, -13, -18]) k.tube(ochre, bow(A - 0.15, z), 0.34, 0.34, 4, 14);
  for (const z of [-0.5, -5.5, -10.5, -15.5]) {
    k.light([2.2, 1.7, 0.95], () => k.turned(m.glow, 0, S + 5.6, z, [[0, -0.3], [0.55, -0.1], [0.5, 0.15], [0, 0.4]], 7));
    k.tube(bronze, [[0, S + 5.9, z], [0, S + A, z]], 0.06, 0.06, 4, 1);
  }
  const near = ROW.z + (ROW.n * ROW.w) / 2, far = near - ROW.n * ROW.w;
  for (const s of [-1, 1]) {
    k.put(s * A, 0, ROW.z, (-s * Math.PI) / 2, () => stalls(k, m, pic, sign, shelves));
    for (const [z0, z1] of [[B, far], [near, F - 0.05]]) k.box(cream, ROW.d, ROW.h, z1 - z0, s * (A + ROW.d / 2), ROW.h / 2, (z0 + z1) / 2);
  }
  k.box(lime, 3.5, 4.8, 0.3, 0, 19.4, F);
  k.panel(pic, RELIEF, 3.1, 4.4, 0, 19.4, F + 0.17);
  k.box(lime, 2 * X + 0.6, 0.45, 1.1, 0, H + 0.1, F - 0.3);
  k.light([2.6, 2.4, 2.2], () => k.panel(name, [0, 0, 1, 1], 26, 3.25, 0, H + 1.9, F + 0.2));
  k.both(() => {
    for (const x of [14.8, 10.2]) k.box(lime, 1, H + 0.9, 0.7, x, (H + 0.9) / 2, F + 0.1);
    k.box(lime, 0.6, 0.45, F - B, X, H + 0.1, (F + B) / 2);
  });
  for (const s of [-1, 1]) k.panel(pic, TET[s < 0 ? 0 : 1], 3.4, 16.8, s * 12.5, 13, F + 0.3);

  // The tower.
  const th = CORNICE - H;
  k.box(cream, 2 * TX, EAVE - H, 2 * TD, 0, (EAVE + H) / 2, TZ);
  const faces = [[0, TZ + TD, 0, TX], [TX, TZ, Math.PI / 2, TD], [0, TZ - TD, Math.PI, TX], [-TX, TZ, -Math.PI / 2, TD]].map(([x, z, turn, w]) => {
    k.put(x, 0, z, turn, () => {
      k.panel(pic, FACE, 10, 10, 0, CLOCK, 0.04);
      k.panel(pic, LOUVRE, 8.6, 1.5, 0, EAVE - 1.9, 0.04);
      for (const s of [-1, 1]) {
        // Pilasters: two stages with fluted heads, a bracket under the eaves.
        const p = s * (w - 1.5);
        k.box(lime, 1.8, th * 0.5, 0.4, p, H + th * 0.25, 0.1);
        k.box(lime, 1.5, th * 0.42, 0.3, p, H + th * 0.76, 0.1);
        for (const y of [H + th * 0.52, CORNICE - 0.9]) {
          k.box(lime, 2.1, 0.9, 0.6, p, y, 0.15);
          for (const q of [-0.55, 0, 0.55]) k.box(cream, 0.2, 1.3, 0.2, p + q, y - 1.1, 0.32);
        }
        k.box(lime, 1.3, EAVE - CORNICE, 0.8, p, (EAVE + CORNICE) / 2, 0.3);
        k.box(lime, 1.1, 0.8, 2.4, p, EAVE - 0.6, 1.2);
      }
    });
    return [x, CLOCK, z, turn] as [number, number, number, number];
  });
  for (const [y, h, o] of [[CORNICE - 0.35, 0.5, 0.75], [CORNICE + 0.15, 0.55, 1.25], [H + 1.1, 0.5, 0.35]]) k.box(lime, 2 * (TX + o), h, 2 * (TD + o), 0, y, TZ);
  k.roof(roof, 0, EAVE, TZ, [0.4, 0.4], [TX + 3.7, TD + 3.7], 4.4, 0.08, [TX, TD], 0.5);
  k.turned(bronze, 0, EAVE + 4.2, TZ, [[0.7, 0], [1.05, 0.35], [0.5, 0.8], [0.4, 1.3], [0.9, 1.7], [0.35, 2.1], [0.6, 2.6], [0.2, 3], [0.1, 3.4], [0.05, 6]], 9);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.turned(bronze, x * (TX + 3.5), EAVE + 0.4, TZ + z * (TD + 3.5), [[0.14, 0], [0.1, 0.8], [0.26, 1], [0.05, 1.5]], 6);

  // Two flags on the parapet.
  k.both(() => k.tube(lime, [[14.8, H, F - 0.6], [14.8, H + 10.5, F - 0.6]], 0.13, 0.08, 5, 1));
  const cloth = (p: Piece, x: number, y: number, z: number, w: number, h: number) => {
    for (const s of [1, -1])
      k.sheet(pic, 7, 3, (u, v) => {
        const f = s > 0 ? u : 1 - u;
        return [x + f * w, y + v * h - f * f * h * 0.32, z + Math.sin(f * 6 + x) * 0.09 * w * f + s * 0.02, p[0] + f * p[2], p[1] + v * p[3]];
      });
  };
  for (const x of [-14.8, 14.8]) cloth(FLAG, x, H + 6.6, F - 0.6, 5.4, 3.6);

  k.both(() => {
    // Side block: a shop, the wave grille, a small relief, two fins.
    const w = XS - X, c = X + w / 2;
    k.box(cream, w, HS, 11, c, HS / 2, FS - 5.5);
    k.box(lime, w + 0.3, 0.45, 11.4, c, HS + 0.1, FS - 5.5);
    k.panel(pic, SHOP, 12, 6.3, 23.6, 3.2, FS + 0.03);
    k.panel(pic, WAVES, 12, 2.4, 23.6, 8, FS + 0.03);
    k.box(lime, 13, 0.4, 0.5, 23.6, 6.6, FS);
    k.box(lime, 13, 0.4, 0.5, 23.6, 9.4, FS);
    for (const x of [17.3, 29.9]) k.box(lime, 0.5, 9.4, 0.5, x, 4.7, FS);
    k.panel(pic, TILE, 2.5, 2.5, 23.6, 13.6, FS + 0.05);
    for (const x of [31.4, 35.1]) k.box(lime, 1, HS + 0.9, 0.7, x, (HS + 0.9) / 2, FS + 0.1);
    // Pennants along the parapet.
    for (let i = 0; i < 4; i++) {
      const x = 17.5 + i * 4.6;
      k.tube(lime, [[x, HS, FS - 0.6], [x, HS + 4.4, FS - 0.6]], 0.07, 0.05, 4, 1);
      cloth(patch(i), x, HS + 2.9, FS - 0.6, 2, 1.4);
    }
    // Arcades with posters behind their arches, potted plants in front.
    k.wall(cream, XS, 50, -1.4, 2.4, () => HA, [[39.3, 6, 4, 2.6], [46.3, 6, 4, 2.6]]);
    k.box(lime, 50 - XS, 0.4, 4.3, (50 + XS) / 2, HA + 0.1, 0.5);
    [39.3, 46.3].forEach((x, i) => k.panel(pic, POSTERS[i], 5.4, 5.2, x, 3, 0.1));
    k.box(cream, 50 - XS, HA - 0.5, 0.4, (50 + XS) / 2, HA / 2 - 0.2, -0.15);
    for (const x of [36, 42.8, 49]) palm(k, m, pot, x, 4.6, 3.6, x);
    k.roof(halls, 27, 15.5, -13, [9, 0.3], [12.5, 8.5], 7, 0.3);
    k.floor(m.slabs, 19, 50, -11, 36, 0.05);
    // Apricot trees in blossom, as every Tết, and shade trees on the square.
    tree(k, m, bark, 17.4, 12.5, 9.5, 21, [3.9, 2.05, 0.55]);
    k.lamp([18.6, 2, 17], [0.4, 0.36, 0.26], 10);
    tree(k, m, bark, 38, 23, 18, 22);
    k.lamp([34, 1, 26], [0.5, 0.56, 0.32], 16);
  });
  return { hy: 54, faces };
}
