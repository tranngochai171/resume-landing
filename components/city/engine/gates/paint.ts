import * as T from 'three';
import { canvasTex } from '../textures';
import { mkRng } from '../pure';
import type { Slice } from '../yield';
import type { RoofMats } from './kit';

type Draw = (g: CanvasRenderingContext2D, W: number, H: number, r: () => number) => void;

/** Painted colours are used as they are, like everything else in the city (the lens grades them). */
const raw = (hex: number) => new T.Color().setHex(hex, T.LinearSRGBColorSpace);

/**
 * The kit works out the night lighting per corner (`vColor`); it falls on the painted surface like a lamp would.
 * Real lights (the bike's, the dragon's fire) come on top, but weakly: the headlight does not fade with distance and
 * would turn every pale wall ahead white.
 */
const nightLit = (s: { fragmentShader: string }) => {
  s.fragmentShader = s.fragmentShader
    .replace('#include <color_fragment>', '')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*vColor.rgb;')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=.3;reflectedLight.directSpecular*=.3;');
};

/** A painted surface whose picture (w x h pixels) covers `size` world units, tinted `color`. */
export function painted(map: T.Texture, size: number, color = 0xffffff, o: T.MeshStandardMaterialParameters = {}) {
  const m = new T.MeshStandardMaterial({ map, color: raw(color), vertexColors: true, roughness: 0.9, ...o });
  m.userData.size = size;
  m.onBeforeCompile = nightLit;
  return m;
}

export function picture(w: number, h: number, seed: number, draw: Draw) {
  const t = canvasTex(w, h, (g, W, H) => draw(g, W, H, mkRng(seed)));
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const grey = (v: number, a = 1) => `rgba(${(v * 255) | 0},${(v * 250) | 0},${(v * 242) | 0},${a})`;

/** Dust and chips: `n` dark and pale specks. */
export function specks(g: CanvasRenderingContext2D, W: number, H: number, r: () => number, n: number, k = 1) {
  for (const [c, share, a] of [['#0a0a08', 0.6, 0.16], ['#fffaeb', 0.4, 0.09]] as const) {
    g.fillStyle = c;
    for (let i = 0; i < n * share; i++) {
      g.globalAlpha = r() * a * k;
      g.fillRect(r() * W, r() * H, 1 + r() * 2.5, 1 + r() * 2.5);
    }
  }
  g.globalAlpha = 1;
}

/** Weather: specks and damp blotches. */
function age(g: CanvasRenderingContext2D, W: number, H: number, r: () => number, n: number, k = 1) {
  specks(g, W, H, r, n, k);
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * H, R = (0.04 + r() * 0.13) * W;
    // A blotch that runs over the edge comes back on the other side, so the picture still tiles.
    for (const dx of [-W, 0, W]) {
      if (x + dx + R < 0 || x + dx - R > W) continue;
      const c = g.createRadialGradient(x + dx, y, 0, x + dx, y, R);
      c.addColorStop(0, `rgba(16,18,12,${0.2 * k * r()})`);
      c.addColorStop(1, 'rgba(16,18,12,0)');
      g.fillStyle = c;
      g.fillRect(x + dx - R, y - R, R * 2, R * 2);
    }
  }
}

/**
 * Courses of blocks: `rows` high, `per` in each, joints `gap` pixels wide. An old wall (`runs`) is as high as its
 * picture: black water runs come down from the coping and moss climbs up from the ground.
 */
const blocks = (rows: number, per: number, gap: number, dark: number, vary: number, runs = false): Draw => (g, W, H, r) => {
  g.fillStyle = grey(dark);
  g.fillRect(0, 0, W, H);
  const h = H / rows, w = W / per;
  for (let j = 0; j < rows; j++) {
    const cuts = Array.from({ length: per }, (_, i) => (i + (j % 2 ? 0.5 : 0) + (r() - 0.5) * 0.36) * w);
    cuts.forEach((x, i) => {
      const x1 = i < per - 1 ? cuts[i + 1] : cuts[0] + W, v = 0.6 + (r() - 0.5) * vary + (r() < 0.12 ? -0.12 : 0), y = j * h + gap / 2, bw = x1 - x - gap, bh = h - gap;
      // The block that runs over the edge comes back on the other side.
      for (const dx of [0, -W]) {
        const c = g.createLinearGradient(0, y, 0, y + bh);
        c.addColorStop(0, grey(v + 0.07));
        c.addColorStop(0.25, grey(v));
        c.addColorStop(1, grey(v - 0.09));
        g.fillStyle = c;
        g.fillRect(x + dx + gap / 2, y, bw, bh);
      }
    });
  }
  age(g, W, H, r, 5200, 1.2);
  if (!runs) return;
  for (let i = 0; i < 90; i++) {
    const x = r() * W, l = H * (0.08 + 0.75 * r() ** 2.2), c = g.createLinearGradient(0, 0, 0, l), t = 2 + r() * 13;
    c.addColorStop(0, `rgba(8,9,7,${0.25 + 0.3 * r()})`);
    c.addColorStop(1, 'rgba(8,9,7,0)');
    g.fillStyle = c;
    g.fillRect(x, 0, t, l);
  }
  const moss = g.createLinearGradient(0, H * 0.8, 0, H);
  moss.addColorStop(0, 'rgba(14,20,8,0)');
  moss.addColorStop(1, 'rgba(14,20,8,.5)');
  g.fillStyle = moss;
  g.fillRect(0, H * 0.8, W, H * 0.2);
};

/** Rows of round cover tiles seen from above, eight across, with the joint of every tile and a few darker, mossy ones. */
const tiles: Draw = (g, W, H, r) => {
  const n = 8, m = 6, w = W / n, h = H / m;
  for (let i = 0; i < n; i++) {
    const c = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    [[0, 0.14], [0.17, 0.2], [0.24, 0.55], [0.42, 1], [0.56, 0.85], [0.76, 0.42], [0.83, 0.18], [1, 0.14]].forEach(([at, v]) => c.addColorStop(at, grey(v)));
    g.fillStyle = c;
    g.fillRect(i * w, 0, w + 1, H);
    for (let j = 0; j < m; j++) {
      g.fillStyle = `rgba(20,22,14,${r() < 0.25 ? 0.42 * r() + 0.1 : 0.14 * r()})`;
      g.fillRect(i * w, j * h, w, h);
      g.fillStyle = 'rgba(0,0,0,.42)';
      g.fillRect(i * w + w * 0.2, j * h, w * 0.6, h * 0.1);
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.fillRect(i * w + w * 0.3, j * h + h * 0.1, w * 0.34, h * 0.08);
    }
  }
};

/** The tile ends along the eaves: a round disc under every cover tile, a drip tile between two of them. */
const ends: Draw = (g, W, H) => {
  g.fillStyle = '#0b0a0a';
  g.fillRect(0, 0, W, H);
  const n = 8, w = W / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * w;
    g.fillStyle = grey(0.55);
    g.beginPath();
    g.ellipse(x + w / 2, H * 0.12, w * 0.4, H * 0.5, 0, 0, Math.PI);
    g.ellipse(x - w / 2, H * 0.12, w * 0.4, H * 0.5, 0, 0, Math.PI);
    g.fill();
    for (const [R, v] of [[0.42, 0.45], [0.36, 1], [0.24, 0.6], [0.14, 0.95]]) {
      g.fillStyle = grey(v);
      g.beginPath();
      g.arc(x, H * 0.46, w * R, 0, 7);
      g.fill();
    }
  }
};

/** Boards and rafters under the eaves. */
const rafters: Draw = (g, W, H, r) => {
  g.fillStyle = grey(0.5);
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = grey(0.9);
    g.fillRect((i + 0.3) * (W / 4), 0, W / 10, H);
    g.fillStyle = grey(0.16);
    g.fillRect((i + 0.3) * (W / 4) + W / 10, 0, W / 26, H);
  }
  age(g, W, H, r, 200, 0.6);
};

const plaster: Draw = (g, W, H, r) => {
  g.fillStyle = grey(0.86);
  g.fillRect(0, 0, W, H);
  age(g, W, H, r, 1500, 0.9);
};

/** Broken porcelain set in mortar, the way the ridges and dragons of Huế and Hội An are covered. */
const mosaic: Draw = (g, W, H, r) => {
  g.fillStyle = grey(0.42);
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i++) {
    const x = r() * W, y = r() * H, s = 3 + r() * 6;
    g.fillStyle = grey(0.6 + r() * 0.4);
    g.beginPath();
    for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(k * 1.3 + i) * s * (0.6 + r() * 0.5), y + Math.sin(k * 1.3 + i) * s * (0.6 + r() * 0.5));
    g.fill();
  }
};

/** The roofs of Hội An: courses of terracotta tiles between white ribs of mortar, four ribs across. */
const ribs: Draw = (g, W, H, r) => {
  const w = W / 4, m = 8, h = H / m;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < m; j++) {
      const c = g.createLinearGradient(0, j * h, 0, (j + 1) * h), v = 0.72 + r() * 0.28, tone = (k: number) => `rgb(${(178 * v * k) | 0},${(82 * v * k) | 0},${(52 * v * k) | 0})`;
      c.addColorStop(0, tone(0.3));
      c.addColorStop(0.18, tone(0.85));
      c.addColorStop(1, tone(1.05));
      g.fillStyle = c;
      g.fillRect(i * w, j * h, w + 1, h + 1);
    }
    const c = g.createLinearGradient((i + 0.32) * w, 0, (i + 0.68) * w, 0);
    [[0, 0.12], [0.12, 0.45], [0.42, 0.95], [0.7, 0.7], [0.92, 0.3], [1, 0.1]].forEach(([at, v]) => c.addColorStop(at, grey(v)));
    g.fillStyle = c;
    g.fillRect((i + 0.32) * w, 0, 0.36 * w, H);
  }
  age(g, W, H, r, 700, 1.1);
};

/** Their eaves: a blue and white porcelain plate closes every rib. */
const plates: Draw = (g, W, H) => {
  g.fillStyle = grey(0.74);
  g.fillRect(0, 0, W, H);
  g.fillStyle = grey(0.4);
  g.fillRect(0, H * 0.82, W, H * 0.18);
  for (let i = 0; i < 4; i++)
    for (const [R, c] of [[0.47, '#5b5a58'], [0.42, '#e8e8ea'], [0.32, '#3b57ad'], [0.24, '#e8e8ea'], [0.11, '#3b57ad']] as [number, string][]) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse((i + 0.5) * (W / 4), H * 0.45, H * R, H * R, 0, 0, 7);
      g.fill();
    }
};

/** A spray of leaves on nothing; crowns of trees are put together from many of them. */
const leaves: Draw = (g, W, H, r) => {
  for (let i = 0; i < 620; i++) {
    const a = r() * Math.PI * 2, d = r() ** 0.6 * 0.42, x = (0.5 + Math.cos(a) * d) * W, y = (0.5 + Math.sin(a) * d) * H, v = 0.35 + 0.65 * r(), s = 5 + r() * 6;
    g.fillStyle = `rgb(${(96 * v) | 0},${(142 * v) | 0},${(58 * v) | 0})`;
    g.beginPath();
    g.ellipse(x, y, s, s * 0.45, r() * 3.2, 0, 7);
    g.fill();
  }
};

const SHARED = {
  tiles: () => picture(256, 192, 11, tiles),
  ends: () => picture(256, 32, 12, ends),
  rafters: () => picture(64, 64, 13, rafters),
  plaster: () => picture(256, 256, 14, plaster),
  mosaic: () => picture(128, 128, 15, mosaic),
  ashlar: () => picture(512, 512, 21, blocks(12, 5, 2.6, 0.26, 0.16, true)),
  brick: () => picture(512, 512, 22, blocks(30, 9, 2, 0.3, 0.2, true)),
  slabs: () => picture(256, 256, 23, blocks(5, 3, 2.4, 0.2, 0.2)),
  ribs: () => picture(256, 192, 24, ribs),
  plates: () => picture(256, 32, 25, plates),
  leaves: () => picture(256, 256, 26, leaves),
};

/** Everything the gates share. */
export async function gateMaterials(slice: Slice) {
  const T_ = {} as Record<keyof typeof SHARED, T.Texture>;
  for (const k of Object.keys(SHARED) as (keyof typeof SHARED)[]) {
    T_[k] = SHARED[k]();
    await slice();
  }
  const cap = painted(T_.mosaic, 2.2, 0xb9b4a8, { roughness: 0.6 }), under = painted(T_.rafters, 1.6, 0x7a3520);
  const roof = (tile: number, end: number, c = cap): RoofMats => ({
    tile: painted(T_.tiles, 3.2, tile, { roughness: 0.38, metalness: 0.1 }),
    ends: painted(T_.ends, 2.6, end, { roughness: 0.4 }),
    under,
    cap: c,
  });
  const lime = painted(T_.plaster, 7, 0xa3a097);
  return {
    roof,
    /** Terracotta tiles between white ribs, with porcelain plates along the eaves. */
    hoiAn: { tile: painted(T_.ribs, 5.4, 0xffffff, { roughness: 0.75 }), ends: painted(T_.plates, 5.4, 0xffffff, { roughness: 0.3 }), under, cap: lime } as RoofMats,
    /** Whitewash. */
    lime,
    leaf: painted(T_.plaster, 7, 0x4f7a38, { side: T.DoubleSide }),
    leaves: painted(T_.leaves, 1, 0xffffff, { side: T.DoubleSide, alphaTest: 0.5 }),
    /** Still, dark water that mirrors the city. */
    water: painted(T_.plaster, 7, 0x1c2a24, { roughness: 0.12, metalness: 0.85 }),
    cap,
    under,
    /** Glazed or plastered surface in any colour. */
    plaster: (c: number, size = 7) => painted(T_.plaster, size, c),
    mosaic: (c: number) => painted(T_.mosaic, 2.2, c, { roughness: 0.45 }),
    /** Large grey ashlar and thin old bricks, for walls `h` high. */
    ashlar: (h: number, c = 0xb4b3ae) => painted(T_.ashlar, h, c),
    brick: (h: number, c = 0xb09170) => painted(T_.brick, h, c),
    /** Smooth stone for copings, frames and steps; slabs for the ground. */
    stone: painted(T_.plaster, 7, 0x74736d),
    slabs: painted(T_.slabs, 7, 0x8d8a86, { roughness: 0.55 }),
    /** Lamps, lanterns and whatever else shines by itself: takes its colour from the kit's `tint`. */
    glow: new T.MeshBasicMaterial({ vertexColors: true }),
    /** A picture of a gate's own, used in pieces (`panel`). */
    pieces: (w: number, h: number, seed: number, draw: Draw, o?: T.MeshStandardMaterialParameters) => painted(picture(w, h, seed, draw), 1, 0xffffff, o),
  };
}
export type GateMaterials = Awaited<ReturnType<typeof gateMaterials>>;
