// The rider's arms as they see them from the saddle: hands in gloves without fingers round the grips, in the sleeves of a
// black jacket. The hands are from Godot XR Tools (CC0), the jacket from Microsoft Rocketbox (MIT): public/models/LICENSES.md.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import * as T from 'three';
import { corners, skeleton } from './fbx.mjs';
import { weld } from './mesh.mjs';
import { i16, i8, pack, u16 } from './pack.mjs';
import { skin, step, tga } from './paint.mjs';
import { J } from './pose.mjs';
import { avatar, glove, picture } from './sources.mjs';

const RAD = Math.PI / 180, X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);

/** The hand as it comes: a left one, fingers to -z, thumb to +y, palm to +x. Gives its corners once its joints are bent, by degrees about their own axes. */
function hand(file) {
  const g = JSON.parse(fs.readFileSync(file, 'utf8')), all = Buffer.from(g.buffers[0].uri.split(',')[1], 'base64');
  const TYPE = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const list = (i) => {
    const a = g.accessors[i], from = (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * SIZE[a.type], C = TYPE[a.componentType];
    return new C(new Uint8Array(all.subarray(from, from + n * C.BYTES_PER_ELEMENT)).buffer);
  };
  const { attributes: A, indices } = g.meshes[0].primitives[0], [P, N, U, B, W, index] = [A.POSITION, A.NORMAL, A.TEXCOORD_0, A.JOINTS_0, A.WEIGHTS_0, indices].map(list);
  const nodes = g.nodes.map(({ name, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) => {
    const o = new T.Object3D();
    o.name = name;
    o.position.fromArray(translation);
    o.quaternion.fromArray(rotation);
    o.scale.fromArray(scale);
    return o;
  });
  g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => nodes[i].add(nodes[c])));
  const { joints, inverseBindMatrices } = g.skins[0], inv = list(inverseBindMatrices), rest = nodes.map((o) => o.quaternion.clone());
  return (bend) => {
    nodes.forEach((o, i) => o.quaternion.copy(rest[i]));
    for (const [name, a] of Object.entries(bend)) nodes.find((o) => o.name === `${name}_L`).quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...a.map((v) => v * RAD), 'ZXY')));
    nodes[g.scenes[0].nodes[0]].updateMatrixWorld(true);
    const M = joints.map((n, i) => nodes[n].matrixWorld.clone().multiply(new T.Matrix4().fromArray(inv, i * 16))), v = new T.Vector3();
    return [...index].map((i) => {
      const p = new T.Vector3(), n = new T.Vector3();
      for (let k = 0; k < 4; k++) {
        const w = W[i * 4 + k], m = M[B[i * 4 + k]];
        if (!w) continue;
        p.addScaledVector(v.fromArray(P, i * 3).applyMatrix4(m), w);
        n.addScaledVector(v.fromArray(N, i * 3).transformDirection(m), w);
      }
      return { p, n: n.normalize(), uv: [U[i * 2], U[i * 2 + 1]] };
    });
  };
}

/** The grip in that hand: a point on its middle line and which way it runs. The bends below close the hand round it with 16.8 mm of radius. */
const GRIP = { c: new T.Vector3(0.0247, 0, -0.082), a: new T.Vector3(0, 0.9806, -0.1961) };
const CLOSED = {
  Index_Proximal: [0, 0, -40.3], Index_Intermediate: [0, 0, -27.8], Index_Distal: [0, 0, -55.5],
  Middle_Proximal: [0, 0, -45], Middle_Intermediate: [0, 0, -46], Middle_Distal: [0, 0, -47.5],
  Ring_Proximal: [0, 0, -40.5], Ring_Intermediate: [0, 0, -35.5], Ring_Distal: [0, 0, -56.5],
  Little_Proximal: [0, 0, -16.8], Little_Intermediate: [0, 0, -42], Little_Distal: [0, 0, -21.5],
  Thumb_Metacarpal: [-12, 25.5, -12], Thumb_Proximal: [0, 0, -17.3],
};
/** Two fingers rest on the lever. */
const COVERS = {
  ...CLOSED,
  Index_Proximal: [-3, 0, -18.5], Index_Intermediate: [0, 0, -12], Index_Distal: [0, 0, -7],
  Middle_Proximal: [0, 0, -4], Middle_Intermediate: [0, 0, -32], Middle_Distal: [0, 0, -25.5],
};

/** Puts one set of three directions onto another: along, across (made square to it) and the third. */
const turn = (a, b, c, d) => {
  const basis = (x, y) => {
    const X = x.clone().normalize(), Y = y.clone().addScaledVector(X, -y.dot(X)).normalize();
    return new T.Matrix4().makeBasis(X, Y, X.clone().cross(Y));
  };
  return basis(c, d).multiply(basis(a, b).transpose());
};

/** The wrist, narrow enough for the cuff that goes over it, and only as much of it as that leaves open. */
const slim = (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += 3) {
    const t = list.slice(i, i + 3).map((c) => {
      const k = 1 - 0.22 * step(-0.045, 0, c.p.z);
      return { ...c, p: new T.Vector3(c.p.x * k, c.p.y * k, c.p.z) };
    });
    if (t.some(({ p }) => p.z < 0.012)) out.push(...t);
  }
  return out;
};

/** A point beside the left grip of the bike (components/city/engine/cockpit.ts): `x` outwards along it. */
const beside = (x) => new T.Vector3(-0.4 - x, -0.375 - x * 0.12, -0.9 + x * 0.45);

/** Where the hands sit along the grips, and how much wider the sleeves are than on the avatar. */
const SEAT = 0.022, WIDE = 1.12, JACKET = 'Security_Female_01';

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

/** How far each wrist hangs, and where the elbow is seen from there. */
const SIDES = [
  { side: -1, pitch: 17, elbow: [0.045, -0.13, 0.24] },
  { side: 1, pitch: 21, elbow: [0.06, -0.125, 0.24] },
];

/** Both arms in the space of the camera, for as much of them as can be seen. Each corner still knows its place in the picture it comes with. */
function arms(palms, cloth, { rest, hands }) {
  const out = { hands: [], sleeves: [] };
  for (const { side, pitch, elbow } of SIDES) {
    // Always a left arm; the right one is its mirror image.
    const inwards = beside(0).sub(beside(1)).normalize(), down = new T.Vector3(0, -1, 0).addScaledVector(inwards, inwards.y).normalize(), ahead = inwards.clone().cross(down);
    const palm = down.multiplyScalar(Math.cos(pitch * RAD)).addScaledVector(ahead, Math.sin(pitch * RAD));
    const hold = new T.Matrix4().makeTranslation(beside(SEAT)).multiply(turn(GRIP.a, X, inwards, palm)).multiply(new T.Matrix4().makeTranslation(GRIP.c.clone().negate()));
    // The sleeve: from how it hangs on the avatar to between this wrist and this elbow, a little wider.
    const wrist = new T.Vector3().applyMatrix4(hold), thumb = Y.clone().transformDirection(hold), fore = new T.Vector3(...elbow), bone = rest[J.forearm].clone().sub(rest[J.hand]);
    const dress = new T.Matrix4().makeTranslation(wrist).multiply(turn(X, Y, fore, thumb)).multiply(new T.Matrix4().makeScale(fore.length() / bone.length(), WIDE, WIDE)).multiply(turn(bone, new T.Vector3(...hands[0].across), X, Y)).multiply(new T.Matrix4().makeTranslation(rest[J.hand].clone().negate()));
    const put = (list, m) => {
      const placed = list.map(({ p, n, uv }) => ({ p: p.clone().applyMatrix4(m), n: n.clone().transformDirection(m), uv })), flip = new T.Vector3(-1, 1, 1);
      return seen(side < 0 ? placed : placed.map((_, i) => placed[i - (i % 3) + [0, 2, 1][i % 3]]).map((c) => ({ ...c, p: c.p.clone().multiply(flip), n: c.n.clone().multiply(flip) })));
    };
    out.hands.push(...put(slim(palms), hold));
    out.sleeves.push(...put(round(round(soften(cloth))), dress));
  }
  return out;
}

/** Lays the pieces of their pictures that some lists of corners use side by side on one sheet: `{ w, h, pieces }`. Corners get their place on it. */
function sheet(parts, w) {
  const pieces = [];
  for (const { list, size } of parts) {
    // Corners that share a place in the picture belong to one piece.
    const up = new Map(), key = ({ uv }) => uv.map((v) => Math.round(v * 8192)).join(), top = (k) => {
      while (up.get(k) !== k) up.set(k, (k = up.get(up.get(k))));
      return k;
    };
    list.forEach((c) => up.set(key(c), key(c)));
    for (let i = 0; i < list.length; i += 3) for (const k of [1, 2]) up.set(top(key(list[i + k])), top(key(list[i])));
    const mine = new Map();
    for (const c of list) {
      const k = top(key(c)), [x, y] = c.uv.map((v) => v * size), p = mine.get(k) ?? { size, list: [], x0: x, y0: y, x1: x, y1: y };
      mine.set(k, Object.assign(p, { x0: Math.min(p.x0, x), y0: Math.min(p.y0, y), x1: Math.max(p.x1, x), y1: Math.max(p.y1, y) }));
      p.list.push(c);
    }
    pieces.push(...mine.values());
  }
  const RIM = 4, shelves = [];
  for (const p of pieces) Object.assign(p, { x0: Math.max(0, Math.floor(p.x0) - RIM), y0: Math.max(0, Math.floor(p.y0) - RIM), x1: Math.min(p.size, Math.ceil(p.x1) + RIM), y1: Math.min(p.size, Math.ceil(p.y1) + RIM) });
  pieces.sort((a, b) => b.y1 - b.y0 - (a.y1 - a.y0));
  for (const p of pieces) {
    const [pw, ph] = [p.x1 - p.x0, p.y1 - p.y0];
    let s = shelves.find((s) => s.x + pw <= w);
    if (!s) shelves.push((s = { x: 0, y: shelves.reduce((y, s) => y + s.h, 0), h: ph }));
    Object.assign(p, { x: s.x, y: s.y });
    s.x += pw;
  }
  return { w, h: shelves.reduce((y, s) => y + s.h, 0), pieces };
}

const raw = (file) => sharp(file).removeAlpha().raw().toBuffer();
/** The colours of the glove: the shadows between its folds, and skin less orange than it comes. */
const gloveColour = async () => {
  const [px, shade] = await Promise.all(['glove_caucasian_dark_camo', 'glove_fingerless_occlusionRoughnessMetallic'].map(async (f) => raw(await glove(`textures/${f}.png`))));
  for (let i = 0; i < px.length; i += 3) {
    const [r, g, b] = px.subarray(i, i + 3), bare = skin(r, g, b), grey = r * 0.3 + g * 0.59 + b * 0.11, dim = Math.pow(shade[i] / 255, 0.7);
    [r, g, b].forEach((v, k) => (px[i + k] = Math.min(255, dim * (v * 0.62 * (1 - bare) + (v * 0.85 + grey * 0.15) * [0.7, 0.6, 0.5][k] * bare))));
  }
  return px;
};
const jacketColour = async (size) => {
  const px = await tga(await picture(JACKET, 'body'), size), out = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.min(255, px[i * 4 + k] * [0.85, 0.85, 1][k]);
  return out;
};
/** Bumps for places in a picture counted from its top, not from its bottom. */
const bumps = (px, n) => {
  const out = Buffer.alloc((px.length / n) * 3);
  for (let i = 0; i < out.length / 3; i++) out.set([px[i * n], 255 - px[i * n + 1], px[i * n + 2]], i * 3);
  return out;
};

/** Writes arms.bin (hands, then sleeves) and arms.webp (their colours, below them their bumps). */
export async function rider(dir, still) {
  const jacket = await avatar(JACKET), body = skeleton(jacket), parts = arms(hand(await glove('model/Hand_Glove_L.gltf'))(COVERS), sleeve(jacket, still, body), body), GLOVE = 1024, CLOTH = 2048;
  const { w, h, pieces } = sheet([{ list: parts.hands, size: GLOVE }, { list: parts.sleeves, size: CLOTH }], 1024);
  const from = {
    [GLOVE]: [await gloveColour(), bumps(await raw(await glove('textures/glove_fingerless_normal.png')), 3)],
    [CLOTH]: [await jacketColour(CLOTH), bumps(await tga(await picture(JACKET, 'body', 'normal'), CLOTH), 4)],
  };
  const px = Buffer.alloc(w * h * 2 * 3);
  for (const p of pieces) {
    from[p.size].forEach((src, half) => {
      for (let y = p.y0; y < p.y1; y++) src.copy(px, ((half * h + p.y + y - p.y0) * w + p.x) * 3, (y * p.size + p.x0) * 3, (y * p.size + p.x1) * 3);
    });
    for (const c of p.list) c.at = [(p.x + c.uv[0] * p.size - p.x0) / w, (p.y + c.uv[1] * p.size - p.y0) / (h * 2)];
  }
  await sharp(px, { raw: { width: w, height: h * 2, channels: 3 } }).webp({ quality: 84, smartSubsample: true, effort: 6 }).toFile(path.join(dir, 'arms.webp'));
  const { points, index } = weld([...parts.hands, ...parts.sleeves].map(({ p, n, at }) => ({ p: p.toArray(), n: n.toArray(), uv: at })));
  // Corners that fell together left the list: the sleeves begin where their first point is used.
  const first = points.findIndex((c) => c.uv === parts.sleeves[0].at), sleeves = index.findIndex((_, i) => i % 3 === 0 && index.slice(i, i + 3).some((k) => k >= first));
  pack(path.join(dir, 'arms.bin'), { sleeves }, {
    position: [new Int16Array(points.flatMap(({ p }) => [...p.map((v) => i16(v, 14)), 0])), 4],
    normal: [new Int8Array(points.flatMap(({ n }) => [...n.map(i8), 0])), 4],
    uv: [new Uint16Array(points.flatMap(({ uv }) => uv.map((v) => u16(v, 14)))), 2],
    index: [new Uint16Array(index), 1],
  });
  console.log('arms  ', sleeves / 3, '+', (index.length - sleeves) / 3, 'triangles,', points.length, 'points, pictures', w, 'x', h * 2);
}
