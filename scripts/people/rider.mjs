// The rider's arms as they see them from the saddle: the sleeves of a black jacket, which end in the cuffs of the gloves
// (scripts/bike/glove.py). The jacket is from Microsoft Rocketbox (MIT): public/models/LICENSES.md.
import path from 'node:path';
import sharp from 'sharp';
import * as T from 'three';
import { grasp, SIDES, turn } from '../bike/hand.mjs';
import { corners, skeleton } from './fbx.mjs';
import { weld } from './mesh.mjs';
import { i16, i8, pack, u16 } from './pack.mjs';
import { tga } from './paint.mjs';
import { J } from './pose.mjs';
import { avatar, picture } from './sources.mjs';

const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);

/** How much wider the sleeves are than on the avatar. */
const WIDE = 1.12, JACKET = 'Security_Female_01';

/** Rounds the edges off a coarse mesh: every triangle becomes four that bulge as its corners' directions ask. */
function round(list) {
  const mid = (a, b) => {
    const p = a.p.clone().lerp(b.p, 0.5), flat = [a, b].map((c) => p.clone().addScaledVector(c.n, -p.clone().sub(c.p).dot(c.n)));
    return { p: p.lerp(flat[0].lerp(flat[1], 0.5), 0.75), n: a.n.clone().add(b.n).normalize(), uv: a.uv.map((v, k) => (v + b.uv[k]) / 2) };
  };
  const out = [];
  for (let i = 0; i < list.length; i += 3) {
    const [a, b, c] = list.slice(i, i + 3), [d, e, f] = [mid(a, b), mid(b, c), mid(c, a)];
    out.push(a, d, f, d, b, e, f, e, c, d, e, f);
  }
  return out;
}

/** One direction for all corners in the same place, so that nothing tears when it gets rounded. */
function soften(list) {
  const all = new Map(), key = ({ p }) => p.toArray().map((v) => Math.round(v * 1e4)).join();
  for (const c of list) all.set(key(c), (all.get(key(c)) ?? new T.Vector3()).add(c.n));
  return list.map((c) => ({ ...c, n: all.get(key(c)).clone().normalize() }));
}

/** The left sleeve of the jacket: its corners from the cuff to the elbow. */
const sleeve = (jacket, still, { rest }) => {
  const bone = rest[J.forearm].clone().sub(rest[J.hand]), along = ({ p }) => new T.Vector3(...p).sub(rest[J.hand]).dot(bone) / bone.lengthSq();
  const all = corners(jacket, 'body', still), out = [];
  for (let i = 0; i < all.length; i += 3) {
    const t = all.slice(i, i + 3);
    // The picture of the hand begins right below that of the cuff.
    if (t.every(({ w: [[j]], uv: [, v] }) => [J.arm, J.forearm, J.hand].includes(j) && v < 0.828) && t.some((c) => along(c) < 0.95)) out.push(...t);
  }
  return out.map(({ p, n, uv }) => ({ p: new T.Vector3(...p), n: new T.Vector3(...n), uv }));
};

/** What the rider can ever see of it: the bars turn a little with the steering. */
const seen = (list) => {
  const out = [], head = new T.Vector3(0, 0, -1);
  for (let i = 0; i < list.length; i += 3) {
    const t = list.slice(i, i + 3);
    if ([-0.25, 0, 0.25].some((a) => t.some(({ p, n }) => p.clone().sub(head).applyAxisAngle(Y, a).add(head).normalize().dot(n.clone().applyAxisAngle(Y, a)) < 0.12))) out.push(...t);
  }
  return out;
};

/** Both sleeves in the space of the camera, for as much of them as can be seen. Each corner still knows its place in the picture it comes with. */
function sleeves(cloth, { rest, hands }) {
  const bone = rest[J.forearm].clone().sub(rest[J.hand]), flip = new T.Vector3(-1, 1, 1);
  return SIDES.flatMap((s) => {
    // From how it hangs on the avatar to between this wrist and this elbow, a little wider. The right one is mirrored.
    const { hold, wrist, thumb, fore } = grasp(s);
    const m = new T.Matrix4().makeTranslation(wrist).multiply(turn(X, Y, fore, thumb)).multiply(new T.Matrix4().makeScale(fore.length() / bone.length(), WIDE, WIDE)).multiply(turn(bone, new T.Vector3(...hands[0].across), X, Y)).multiply(new T.Matrix4().makeTranslation(rest[J.hand].clone().negate()));
    // It ends inside the cuff of the glove (`cuff` in glove.py), which begins at `root` and is 82 mm long.
    const root = new T.Vector3(0, 0, 0.0152).applyMatrix4(hold), along = fore.clone().normalize();
    const tuck = (p) => {
      const far = p.clone().sub(root).dot(along), axis = root.clone().addScaledVector(along, far), out = p.clone().sub(axis);
      return { far, p: axis.add(out.clampLength(0, 0.036 + Math.max(0, far - 0.085) * 0.8)) };
    };
    const whole = round(round(soften(cloth))).map(({ p, n, uv }) => ({ ...tuck(p.clone().applyMatrix4(m)), n: n.clone().transformDirection(m), uv }));
    const placed = whole.filter((_, i) => whole.slice(i - (i % 3), i - (i % 3) + 3).some(({ far }) => far > 0.055));
    return seen(s.side < 0 ? placed : placed.map((_, i) => placed[i - (i % 3) + [0, 2, 1][i % 3]]).map((c) => ({ ...c, p: c.p.clone().multiply(flip), n: c.n.clone().multiply(flip) })));
  });
}

/** Lays the pieces of a picture `size` wide that a list of corners uses side by side on a sheet `w` wide: `{ h, pieces }`. */
function sheet(list, size, w) {
  // Corners that share a place in the picture belong to one piece.
  const up = new Map(), key = ({ uv }) => uv.map((v) => Math.round(v * 8192)).join(), top = (k) => {
    while (up.get(k) !== k) up.set(k, (k = up.get(up.get(k))));
    return k;
  };
  list.forEach((c) => up.set(key(c), key(c)));
  for (let i = 0; i < list.length; i += 3) for (const k of [1, 2]) up.set(top(key(list[i + k])), top(key(list[i])));
  const mine = new Map();
  for (const c of list) {
    const k = top(key(c)), [x, y] = c.uv.map((v) => v * size), p = mine.get(k) ?? { list: [], x0: x, y0: y, x1: x, y1: y };
    mine.set(k, Object.assign(p, { x0: Math.min(p.x0, x), y0: Math.min(p.y0, y), x1: Math.max(p.x1, x), y1: Math.max(p.y1, y) }));
    p.list.push(c);
  }
  const pieces = [...mine.values()];
  const RIM = 4, shelves = [];
  for (const p of pieces) Object.assign(p, { x0: Math.max(0, Math.floor(p.x0) - RIM), y0: Math.max(0, Math.floor(p.y0) - RIM), x1: Math.min(size, Math.ceil(p.x1) + RIM), y1: Math.min(size, Math.ceil(p.y1) + RIM) });
  pieces.sort((a, b) => b.y1 - b.y0 - (a.y1 - a.y0));
  for (const p of pieces) {
    const [pw, ph] = [p.x1 - p.x0, p.y1 - p.y0];
    let s = shelves.find((s) => s.x + pw <= w);
    if (!s) shelves.push((s = { x: 0, y: shelves.reduce((y, s) => y + s.h, 0), h: ph }));
    Object.assign(p, { x: s.x, y: s.y });
    s.x += pw;
  }
  return { h: shelves.reduce((y, s) => y + s.h, 0), pieces };
}

const jacketColour = async (size) => {
  const px = await tga(await picture(JACKET, 'body'), size), out = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.min(255, px[i * 4 + k] * [0.85, 0.85, 1][k]);
  return out;
};
/** Bumps for places in a picture counted from its top, not from its bottom. */
const bumps = (px) => {
  const out = Buffer.alloc((px.length / 4) * 3);
  for (let i = 0; i < out.length / 3; i++) out.set([px[i * 4], 255 - px[i * 4 + 1], px[i * 4 + 2]], i * 3);
  return out;
};

/** Writes sleeves.bin and sleeves.webp (their colours, below them their bumps). */
export async function rider(dir, still) {
  const jacket = await avatar(JACKET), body = skeleton(jacket), list = sleeves(sleeve(jacket, still, body), body), size = 2048, w = 1024;
  const { h, pieces } = sheet(list, size, w), from = [await jacketColour(size), bumps(await tga(await picture(JACKET, 'body', 'normal'), size))];
  const px = Buffer.alloc(w * h * 2 * 3);
  for (const p of pieces) {
    from.forEach((src, half) => {
      for (let y = p.y0; y < p.y1; y++) src.copy(px, ((half * h + p.y + y - p.y0) * w + p.x) * 3, (y * size + p.x0) * 3, (y * size + p.x1) * 3);
    });
    for (const c of p.list) c.at = [(p.x + c.uv[0] * size - p.x0) / w, (p.y + c.uv[1] * size - p.y0) / (h * 2)];
  }
  await sharp(px, { raw: { width: w, height: h * 2, channels: 3 } }).webp({ quality: 84, smartSubsample: true, effort: 6 }).toFile(path.join(dir, 'sleeves.webp'));
  const { points, index } = weld(list.map(({ p, n, at }) => ({ p: p.toArray(), n: n.toArray(), uv: at })));
  pack(path.join(dir, 'sleeves.bin'), {}, {
    position: [new Int16Array(points.flatMap(({ p }) => [...p.map((v) => i16(v, 14)), 0])), 4],
    normal: [new Int8Array(points.flatMap(({ n }) => [...n.map(i8), 0])), 4],
    uv: [new Uint16Array(points.flatMap(({ uv }) => uv.map((v) => u16(v, 14)))), 2],
    index: [new Uint16Array(index), 1],
  });
  console.log('sleeves', index.length / 3, 'triangles,', points.length, 'points, picture', w, 'x', h * 2);
}
