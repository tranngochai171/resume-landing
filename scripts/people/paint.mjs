// The pictures on the people: recoloured sheets of the avatars and a few painted here.
// In a picture of clothes, alpha 0.8 marks cloth: the city multiplies it with the colour of whoever wears it.
import fs from 'node:fs';
import sharp from 'sharp';

/** Working size of a picture, before it is shrunk onto the sheet. */
export const N = 1024;
export const CLOTH = 204;

/** An uncompressed TGA picture as pixels, `size` x `size`, RGBA. */
export async function tga(file, size = N) {
  const b = fs.readFileSync(file), w = b.readUInt16LE(12), h = b.readUInt16LE(14), n = b[16] / 8, from = 18 + b[0];
  if (b[2] !== 2) throw new Error(`${file}: compressed`);
  const px = Buffer.alloc(w * h * 4, 255);
  for (let y = 0; y < h; y++) {
    const row = b[17] & 32 ? y : h - 1 - y;
    for (let x = 0; x < w; x++) {
      const s = from + (row * w + x) * n, d = (y * w + x) * 4;
      px[d] = b[s + 2];
      px[d + 1] = b[s + 1];
      px[d + 2] = b[s];
      if (n === 4) px[d + 3] = b[s + 3];
    }
  }
  // Colour and alpha apart, so that hair does not get a dark rim from the empty space around it.
  const raw = { raw: { width: w, height: h, channels: 4 } }, rgb = await sharp(px, raw).removeAlpha().resize(size, size).raw().toBuffer(), a = await sharp(px, raw).extractChannel(3).resize(size, size).raw().toBuffer();
  const out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) out.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], a[i]], i * 4);
  return out;
}

export const step = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const inside = ([x0, y0, x1, y1], x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
/** Mean colour of a part of a picture, given as shares of its size. */
function mean(px, [x0, y0, x1, y1]) {
  const c = [0, 0, 0];
  let n = 0;
  for (let y = Math.floor(y0 * N); y < y1 * N; y++) for (let x = Math.floor(x0 * N); x < x1 * N; x++, n++) for (let k = 0; k < 3; k++) c[k] += px[(y * N + x) * 4 + k];
  return c.map((v) => v / n);
}
/** How much a colour looks like skin, 0 to 1. */
export function skin(r, g, b) {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = (hi - lo) / (hi || 1), hue = hi === r && hi > lo ? (60 * (g - b)) / (hi - lo) : 180;
  return step(3, 9, hue) * step(42, 34, hue) * step(0.12, 0.2, sat) * step(0.75, 0.62, sat) * step(70, 100, hi);
}

/** Where the avatars wear what, the same on all sheets of a sex: shares of the picture. */
const AT = {
  f: { arm: [0.08, 0.33, 0.18, 0.45], neck: [0.42, 0.6, 0.58, 0.68], top: [[0, 0.24, 1, 0.56], [0.32, 0, 0.68, 0.97]], legs: [[0, 0.56, 0.32, 1], [0.68, 0.56, 1, 1]] },
  m: { arm: [0.06, 0.64, 0.24, 0.72], neck: [0.42, 0.54, 0.58, 0.61], top: [[0, 0.42, 0.32, 0.62], [0.68, 0.42, 1, 0.62], [0.32, 0.02, 0.68, 0.9]], legs: [] },
};

/** Marks what a list of corners covers in its picture. */
export function covered(corners) {
  const on = new Uint8Array(N * N);
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = corners.slice(i, i + 3).map((c) => c.uv.map((v) => v * N)), area = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), all = area(a, b, c);
    const [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.floor(Math.min(a[k], b[k], c[k])) - 2, Math.ceil(Math.max(a[k], b[k], c[k])) + 2]);
    // A little more than the triangle itself, since pictures are blurred when they get smaller.
    const rim = -Math.max(0.02, 3 / Math.sqrt(Math.abs(all) + 1));
    for (let y = Math.max(0, y0); y < Math.min(N, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(N, x1); x++) {
        const p = [x + 0.5, y + 0.5];
        if (area(a, b, p) / all > rim && area(b, c, p) / all > rim && area(c, a, p) / all > rim) on[y * N + x] = 1;
      }
  }
  return on;
}

/** Little five-petalled flowers and leaves, scattered so that the picture shows no pattern. */
function flowers(px, rects, every, size) {
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const kinds = [[250, 238, 240], [246, 176, 196], [250, 214, 120], [238, 120, 140]];
  for (const [x0, y0, x1, y1] of rects)
    for (let gy = y0 * N; gy < y1 * N; gy += every)
      for (let gx = x0 * N; gx < x1 * N; gx += every) {
        const cx = gx + r() * every * 0.8, cy = gy + r() * every * 0.8, s = size * (0.7 + r() * 0.6), turn = r() * 6.3, c = kinds[Math.floor(r() * kinds.length)], leaf = r() < 0.45;
        for (let y = Math.max(0, Math.floor(cy - s * 1.6)); y < Math.min(N, cy + s * 1.6); y++)
          for (let x = Math.max(0, Math.floor(cx - s * 1.6)); x < Math.min(N, cx + s * 1.6); x++) {
            const i = (y * N + x) * 4, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) / s, a = Math.atan2(dy, dx) + turn;
            if (px[i + 3] !== CLOTH) continue;
            const shade = px[i] / 200, petal = 0.62 + 0.38 * Math.abs(Math.cos(a * 2.5));
            const own = d < 0.26 ? [240, 190, 60] : d < petal ? c : leaf && d < 1.5 && Math.cos(a) > 0.9 ? [92, 140, 84] : null;
            if (own) px.set([...own.map((v) => Math.min(255, v * shade)), 255], i);
          }
      }
}

/**
 * The clothes of an avatar. Its skin is matched to `head`, the sheet of the face it gets, and its shirt becomes cloth
 * in a colour of choice; `shoes` (see `covered`) stay as they are. `look` 'flowers' prints shirt and trousers with blossoms, as worn at home and at
 * market stalls; 'silk' makes it the plain silk of an áo dài: long sleeves, white trousers.
 */
export function dress(px, sex, head, shoes, { look, top = AT[sex].top, arm = AT[sex].arm } = {}) {
  const from = mean(px, arm), to = mean(head, AT[sex].neck), gain = to.map((v, k) => Math.max(0.6, Math.min(1.5, v / from[k])));
  const cloth = look ? [...top, ...AT[sex].legs] : top;
  // Cloth is brought to the same light grey, whatever its colour was; its folds stay.
  const level = cloth.map((rect) => {
    let sum = 0, n = 0;
    for (let y = Math.floor(rect[1] * N); y < rect[3] * N; y += 3)
      for (let x = Math.floor(rect[0] * N); x < rect[2] * N; x += 3) {
        const [r, g, b] = px.subarray((y * N + x) * 4), l = r * 0.3 + g * 0.55 + b * 0.15;
        if (l > 14 && skin(r, g, b) < 0.5) [sum, n] = [sum + l, n + 1];
      }
    return sum / n;
  });
  const calm = look === 'silk' ? 0.3 : look ? 0.6 : 0.95;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, [r, g, b] = px.subarray(i), s = skin(r, g, b), on = cloth.findIndex((rect) => inside(rect, x / N, y / N)), k = shoes[y * N + x] && on < top.length ? -1 : on;
      const sleeve = look === 'silk' && k === 0;
      if (k >= 0 && (sleeve || s < 0.5)) {
        const l = sleeve && s >= 0.5 ? 1 : (r * 0.3 + g * 0.55 + b * 0.15) / level[k];
        const white = look === 'silk' && k >= top.length;
        px.fill(Math.max(0, Math.min(255, (white ? 214 : 200) * (1 + (l - 1) * calm))), i, i + 3);
        px[i + 3] = white ? 255 : CLOTH;
      } else for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, px[i + c] * (1 + (gain[c] - 1) * s));
    }
  if (look === 'flowers') flowers(px, cloth, 46, 17);
  return px;
}

/** Hair as black as it is in Vietnam: whatever is dark on the sheet of a head loses its brown. */
export function blackHair(px) {
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = px.subarray(i), l = (r + g + b) / 3, k = 1 - step(48, 96, l);
    for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * (1 - k) + (l * 0.62 + (px[i + c] - l) * 0.25) * k;
  }
  return px;
}

/** A picture drawn pixel by pixel: `f` gives [red, green, blue, alpha] for u and v (both 0..1). */
export function draw(w, h, f) {
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(f((x + 0.5) / w, (y + 0.5) / h).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 4);
  return { px, w, h };
}
const noise = (x) => {
  const s = Math.sin(x * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
/** Palm leaves on bamboo hoops: a nón lá, u round it, v from the tip to the rim. */
export const straw = () => draw(256, 64, (u, v) => {
  const leaf = noise(Math.floor(u * 64)) * 0.16, rib = Math.abs(((u * 64) % 1) - 0.5), hoop = Math.abs(((v * 15) % 1) - 0.5) < 0.1 ? 0.86 : 1, l = (0.84 + leaf - (rib > 0.42 ? 0.12 : 0)) * hoop * (v > 0.95 ? 0.75 : 1);
  return [226 * l, 200 * l, 146 * l, 255];
});
/** The hanging panel of an áo dài: silk with soft folds, a branch of blossoms climbing from the hem. */
export const panel = () => draw(192, 384, (u, v) => {
  const fold = 1 + 0.07 * Math.sin(u * 19 + Math.sin(v * 3) * 1.4) * (0.3 + v) + 0.03 * Math.sin(u * 47 + v * 5);
  const stem = 0.5 + 0.2 * Math.sin(v * 7 + 0.6), on = v > 0.52;
  for (let k = 0; on && k < 15; k++) {
    const y = 0.56 + k * 0.0285, side = k % 2 ? 1 : -1, x = 0.5 + 0.2 * Math.sin(y * 7 + 0.6) + side * (0.09 + 0.1 * noise(k + 3)), dx = (u - x) * 192, dy = (v - y) * 384, d = Math.hypot(dx, dy) / (8 + 5 * noise(k)), a = Math.atan2(dy, dx) + k;
    if (d < 0.27) return [246, 206, 84, 255];
    if (d < 0.6 + 0.4 * Math.abs(Math.cos(a * 2.5))) return [246 * fold, (128 + 60 * noise(k * 5)) * fold, 160 * fold, 255];
  }
  if (on && Math.abs(u - stem) * 192 < 1.5) return [110, 128, 90, 255];
  const hem = v > 0.985 || u < 0.012 || u > 0.988 ? 0.85 : 1;
  return [...[1, 1, 1].map(() => 205 * fold * hem), CLOTH];
});
/** Plain cloth, dark stuff, a lit screen and the pale blue of a face mask, a quarter each. */
export const plain = () => draw(64, 16, (u) => (u < 0.25 ? [205, 205, 205, CLOTH] : u < 0.5 ? [26, 26, 30, 255] : u < 0.75 ? [150, 205, 255, 255] : [176, 200, 212, 255]));
