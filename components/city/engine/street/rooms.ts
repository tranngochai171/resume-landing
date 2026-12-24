import type { Fonts } from '../textures';

/** What a shop sells decides what is seen inside and in what light. */
export const ROOMS = ['food', 'cafe', 'grocery', 'tech', 'gold', 'garage', 'lounge', 'clothes'] as const;
export type RoomKind = (typeof ROOMS)[number];

/** The light in each kind of shop, as it falls out onto the street. */
export const LIGHT: Record<RoomKind, [number, number, number]> = {
  food: [1.25, 0.86, 0.46],
  cafe: [1.15, 0.62, 0.3],
  grocery: [0.95, 1.08, 1.0],
  tech: [0.55, 0.95, 1.25],
  gold: [1.4, 0.8, 0.26],
  garage: [0.7, 0.95, 0.8],
  lounge: [1.05, 0.26, 0.85],
  clothes: [1.2, 0.72, 0.85],
};

/** Which shop hangs out which sign; whatever is not listed sells food. */
export const SELLS: Record<string, RoomKind> = {
  'CÀ PHÊ SỮA ĐÁ': 'cafe', 'TRÀ SỮA': 'cafe', KARAOKE: 'lounge', 'NHÀ NGHỈ': 'lounge', 'KHÁCH SẠN': 'lounge', 'TIỆM VÀNG': 'gold', 'ĐIỆN THOẠI': 'tech', 'SỬA XE': 'garage',
  'REACT.JS': 'tech', 'NEXT.JS': 'tech', STRIPE: 'tech', 'TOPY.DEV': 'tech',
};

type Draw = (g: CanvasRenderingContext2D, r: () => number, fonts: Fonts) => void;
/** Size of one picture on the sheet. */
export const CELL = [384, 256] as const;
const [W, H] = CELL;

const pick = <X,>(r: () => number, a: readonly X[]) => a[Math.floor(r() * a.length)];
const wash = (g: CanvasRenderingContext2D, top: string, bottom: string, at = 0.55) => {
  const f = g.createLinearGradient(0, 0, 0, H);
  f.addColorStop(0, top);
  f.addColorStop(at, top);
  f.addColorStop(at + 0.01, bottom);
  f.addColorStop(1, bottom);
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
};
const box = (g: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
/** Goods side by side on `rows` shelves between y0 and y1. */
const shelves = (g: CanvasRenderingContext2D, r: () => number, cols: string[], y0: number, y1: number, rows: number, wide: number) => {
  const h = (y1 - y0) / rows;
  for (let k = 0; k < rows; k++) {
    box(g, 'rgba(10,8,14,.5)', 6, y0 + k * h, W - 12, h);
    for (let x = 10; x < W - 16; ) {
      const w = wide * (0.5 + r()), t = h * (0.45 + 0.4 * r()), c = pick(r, cols);
      for (let n = Math.ceil(r() * 3); n && x < W - 16; n--, x += w + 1) {
        box(g, c, x, y0 + (k + 1) * h - 5 - t, w, t);
        box(g, 'rgba(255,255,255,.35)', x + w * 0.2, y0 + (k + 1) * h - 5 - t * 0.7, w * 0.6, t * 0.22);
      }
    }
    box(g, '#d8d4cc', 4, y0 + (k + 1) * h - 5, W - 8, 4);
  }
};
const text = (g: CanvasRenderingContext2D, fonts: Fonts, t: string, x: number, y: number, px: number, c: string) => {
  g.font = `700 ${px}px ${fonts.display}`;
  g.fillStyle = c;
  g.fillText(t, x, y);
};
/** Somebody sitting or standing, cut off at the height y: `s` their height in pixels. */
const body = (g: CanvasRenderingContext2D, r: () => number, x: number, y: number, s: number) => {
  const skin = pick(r, ['#b97f58', '#a56d49', '#c99069']), shirt = pick(r, ['#d9d4c8', '#a83434', '#2b5590', '#b98529', '#2c7356', '#2c2a38', '#b0607f', '#6a7d8c']), hair = pick(r, ['#14100e', '#14100e', '#2a1a12']), turn = (r() - 0.5) * 0.05 * s;
  const path = (c: string, p: number[][]) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x + p[0][0] * s, y - p[0][1] * s);
    for (const q of p.slice(1)) g.bezierCurveTo(x + q[0] * s, y - q[1] * s, x + q[2] * s, y - q[3] * s, x + q[4] * s, y - q[5] * s);
    g.fill();
  };
  if (r() < 0.4) path(hair, [[-0.09, 0.8], [-0.13, 0.6, -0.12, 0.45, -0.08, 0.42], [-0.02, 0.4, 0.04, 0.4, 0.08, 0.42], [0.12, 0.45, 0.13, 0.6, 0.09, 0.8]]);
  // Arms, trunk with rounded shoulders, neck.
  for (const d of [-1, 1]) path(skin, [[d * 0.15, 0.5], [d * 0.21, 0.4, d * 0.22, 0.25, d * 0.14, 0.18], [d * 0.1, 0.2, d * 0.14, 0.3, d * 0.11, 0.45]]);
  path(shirt, [[-0.13, 0], [-0.15, 0.2, -0.17, 0.35, -0.17, 0.5], [-0.17, 0.6, -0.1, 0.63, 0, 0.64], [0.1, 0.63, 0.17, 0.6, 0.17, 0.5], [0.17, 0.35, 0.15, 0.2, 0.13, 0]]);
  path('rgba(0,0,0,.16)', [[0.03, 0], [0.05, 0.2, 0.08, 0.4, 0.06, 0.62], [0.17, 0.6, 0.17, 0.5, 0.17, 0.4], [0.16, 0.3, 0.15, 0.1, 0.13, 0]]);
  path(skin, [[-0.035, 0.6], [-0.03, 0.66, -0.03, 0.7, -0.03, 0.72], [0, 0.73, 0.03, 0.72, 0.035, 0.6]]);
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(x + turn, y - s * 0.79, s * 0.068, s * 0.09, 0, 0, 7);
  g.fill();
  g.fillStyle = hair;
  g.beginPath();
  g.ellipse(x - turn * 0.6, y - s * 0.825, s * 0.076, s * 0.078, 0, 0, 7);
  g.fill();
};

const PACKS = ['#e23b3b', '#f0b429', '#2f7fd6', '#38a860', '#f3efe6', '#e86aa6', '#7a4bc2', '#ef7d2d', '#48c0c8'];

/** The walls of the shops, in the order of ROOMS. */
export const WALLS: Draw[] = [
  // Food: tiles halfway up, menu boards and calendars above.
  (g, r, fonts) => {
    wash(g, '#e9ddbb', '#9fc0b6');
    g.strokeStyle = 'rgba(40,70,70,.35)';
    for (let x = 0; x < W; x += 16) for (let y = 142; y < H; y += 16) g.strokeRect(x, y, 16, 16);
    ['PHỞ BÒ', 'CƠM TẤM', 'BÚN CHẢ', 'HỦ TIẾU'].forEach((t, i) => {
      box(g, i % 2 ? '#b3261e' : '#f6c945', 14 + i * 92, 26, 84, 62);
      text(g, fonts, t, 18 + i * 92, 48, 15, i % 2 ? '#ffe9b0' : '#8c1713');
      for (let k = 0; k < 3; k++) box(g, i % 2 ? 'rgba(255,230,180,.8)' : 'rgba(90,20,10,.75)', 20 + i * 92, 58 + k * 9, 40 + r() * 28, 3);
    });
    shelves(g, r, ['#8c5a2c', '#c9a15a', '#5f7d3a', '#b34a2a'], 100, 140, 1, 13);
  },
  // Café: bricks, a chalkboard, bottles and plants.
  (g, r, fonts) => {
    wash(g, '#7c4430', '#3a2418', 0.72);
    for (let y = 0; y < 184; y += 11) for (let x = (y / 11) % 2 ? -14 : 0; x < W; x += 28) box(g, `hsl(${12 + r() * 10},${34 + r() * 14}%,${26 + r() * 14}%)`, x + 1, y + 1, 26, 9);
    box(g, '#15201c', 26, 22, 128, 92);
    text(g, fonts, 'CÀ PHÊ', 40, 48, 22, '#f4ead2');
    for (let k = 0; k < 5; k++) box(g, 'rgba(244,234,210,.7)', 40, 60 + k * 10, 50 + r() * 44, 3);
    shelves(g, r, ['#c98d45', '#7d3b22', '#e9dcc0', '#3f6a4b'], 26, 116, 2, 11);
    box(g, '#6d4426', 0, 186, W, 70);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `hsl(${95 + r() * 40},45%,${22 + r() * 22}%)`;
      g.beginPath();
      g.ellipse(300 + r() * 80, 150 + r() * 44, 7 + r() * 9, 4 + r() * 5, r() * 3, 0, 7);
      g.fill();
    }
  },
  // Grocery: packed to the ceiling.
  (g, r) => {
    wash(g, '#cfd8d2', '#8f9a98', 0.9);
    shelves(g, r, PACKS, 6, 236, 5, 11);
  },
  // Phones and code: a wall of screens.
  (g, r, fonts) => {
    wash(g, '#dfe9f2', '#9fb3c4', 0.78);
    for (let i = 0; i < 12; i++) {
      const x = 14 + (i % 6) * 61, y = 18 + Math.floor(i / 6) * 88, c = pick(r, ['#0b2b52', '#3a0b45', '#062f36', '#111827']);
      box(g, '#0a0c12', x - 3, y - 3, 56, 74);
      box(g, c, x, y, 50, 68);
      for (let k = 0; k < 7; k++) box(g, pick(r, ['#39e0ff', '#ff4fa3', '#f7d34a', '#7dff9b', '#ffffff']), x + 5 + (k % 3) * 4, y + 8 + k * 8, 10 + r() * 26, 3);
    }
    text(g, fonts, '</> 24/7', 142, 216, 28, '#0d3b66');
  },
  // Gold: red velvet behind lit cases.
  (g, r, fonts) => {
    wash(g, '#a4151c', '#5c0a10', 0.7);
    text(g, fonts, 'VÀNG 9999', 88, 44, 38, '#ffd75a');
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 12; i++) {
        g.strokeStyle = pick(r, ['#ffd24a', '#ffe9a0', '#f1b12c']);
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(26 + i * 30, 78 + k * 34, 9, 6 + 6 * (k % 2), 0, 0, 7);
        g.stroke();
      }
    box(g, '#ffe7a6', 0, 178, W, 5);
  },
  // Garage: tools on the wall, tyres in a row.
  (g, r) => {
    wash(g, '#8fa39a', '#39443f', 0.62);
    for (let i = 0; i < 34; i++) {
      const x = 14 + (i % 17) * 21, y = 20 + Math.floor(i / 17) * 52;
      box(g, pick(r, ['#c9ced2', '#d33b2f', '#2a2f36', '#e8a72a']), x, y, 5, 26 + r() * 18);
      box(g, '#aab2b8', x - 4, y - 3, 13, 7);
    }
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = '#0c0d10';
      g.lineWidth = 12;
      g.beginPath();
      g.arc(26 + i * 42, 214, 24, 0, 7);
      g.stroke();
    }
  },
  // Karaoke, hotels: dark panels, strips of neon, keys behind the desk.
  (g, r, fonts) => {
    wash(g, '#2a1140', '#12081f', 0.74);
    for (let i = 0; i < 8; i++) box(g, i % 2 ? '#ff4fc0' : '#49e4ff', 20 + i * 49, 0, 4, 190);
    box(g, '#1a0a28', 110, 52, 164, 84);
    text(g, fonts, '★ VIP ★', 134, 104, 34, '#ffd0f0');
    for (let i = 0; i < 20; i++) box(g, '#f3c14b', 118 + (i % 10) * 15, 146 + Math.floor(i / 10) * 17, 5, 9);
    for (let i = 0; i < 40; i++) box(g, 'rgba(255,255,255,.5)', r() * W, r() * 180, 2, 2);
  },
  // Clothes on two rails.
  (g, r) => {
    wash(g, '#efe3e6', '#b9a3ad', 0.86);
    for (const y of [24, 132]) {
      box(g, '#55505a', 0, y - 4, W, 3);
      for (let x = 6; x < W - 10; x += 13 + r() * 5) {
        const h = 62 + r() * 30, c = pick(r, [...PACKS, '#1d1b26', '#f7f4ee']);
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x + 5, y);
        g.lineTo(x + 14, y + 9);
        g.lineTo(x + 12, y + h);
        g.lineTo(x, y + h);
        g.lineTo(x - 3, y + 9);
        g.fill();
      }
    }
  },
];

/** What stands in the middle of a room, cut out: a kitchen counter, guests at tables, a glass counter, dummies. */
export const INSIDE: Draw[] = [
  (g, r) => {
    for (let i = 0; i < 3; i++) body(g, r, 60 + i * 92 + r() * 24, 178, 168);
    // A tiled counter with a lit case of roast meat, a pot on the boil and stools before it.
    box(g, '#5f8f8a', 20, 164, 262, 80);
    g.strokeStyle = 'rgba(235,245,240,.5)';
    for (let x = 20; x < 280; x += 13) for (let y = 168; y < 240; y += 13) g.strokeRect(x, y, 13, 13);
    box(g, '#c3ccd0', 14, 156, 274, 9);
    box(g, 'rgba(255,206,128,.95)', 34, 92, 128, 64);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = pick(r, ['#94401a', '#6f2a10', '#b0662a']);
      g.beginPath();
      g.ellipse(46 + i * 17, 122, 6, 17, 0, 0, 7);
      g.fill();
    }
    box(g, '#5d676d', 30, 88, 136, 5);
    box(g, '#9aa5ab', 196, 116, 52, 40);
    box(g, '#c3ccd0', 192, 112, 60, 6);
    for (const x of [60, 118, 176, 234, 326, 356]) {
      box(g, '#c22f2a', x - 13, 206, 26, 7);
      box(g, '#8f1f1c', x - 11, 213, 22, 36);
    }
  },
  (g, r) => {
    for (let i = 0; i < 6; i++) body(g, r, 34 + i * 62 + r() * 14, 224, 138 + r() * 26);
    for (let i = 0; i < 3; i++) {
      box(g, '#b7bec4', 22 + i * 126, 184, 92, 6);
      box(g, '#5d646b', 64 + i * 126, 190, 6, 58);
      for (let k = 0; k < 4; k++) box(g, k % 2 ? '#e9e4d8' : pick(r, ['#c9772c', '#6b3a1c', '#d8b98a']), 30 + i * 126 + k * 21, 173, 11, 11);
    }
    for (let i = 0; i < 6; i++) {
      box(g, '#234f96', 20 + i * 62, 212, 28, 6);
      box(g, '#183a70', 22 + i * 62, 218, 24, 34);
    }
  },
  (g, r) => {
    body(g, r, 96, 180, 172);
    body(g, r, 276, 180, 166);
    box(g, 'rgba(225,245,255,.95)', 0, 146, W, 8);
    box(g, 'rgba(170,215,240,.75)', 0, 154, W, 50);
    for (let i = 0; i < 22; i++) box(g, pick(r, ['#fff6cf', '#ffffff', '#ffe08a', '#bff1ff']), 8 + i * 17, 172 + r() * 22, 9, 6);
    box(g, '#46505a', 0, 204, W, 52);
  },
  (g, r) => {
    for (let i = 0; i < 4; i++) {
      const x = 48 + i * 96, c = pick(r, PACKS);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - 18, 92);
      g.lineTo(x + 18, 92);
      g.lineTo(x + 12, 146);
      g.lineTo(x + 26, 214);
      g.lineTo(x - 26, 214);
      g.lineTo(x - 12, 146);
      g.fill();
      g.fillStyle = '#e8d9cc';
      g.beginPath();
      g.ellipse(x, 76, 9, 13, 0, 0, 7);
      g.fill();
      box(g, '#7b7480', x - 2, 214, 4, 40);
    }
  },
];
