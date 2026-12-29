#!/usr/bin/env node
// Builds the people of the city from Microsoft Rocketbox: public/models/people.bin (bodies and movements), people.webp (their
// clothes and faces), guests.webp (pictures of some of them for the insides of shops) and sleeves.bin and sleeves.webp (the
// rider's jacket, rider.mjs). Run with: pnpm build:people
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import * as T from 'three';
import { corners, fbx, JOINTS, record, skeleton } from './fbx.mjs';
import { levels, weld } from './mesh.mjs';
import { i16, i8, pack, u16 } from './pack.mjs';
import { blackHair, covered, dress, N, panel as silkPanel, plain, skin, straw, tga } from './paint.mjs';
import { FINE, photo } from './photo.mjs';
import { drape, J, loop, lower, ride } from './pose.mjs';
import { rider } from './rider.mjs';
import { avatar, picture, recording } from './sources.mjs';
import { cover, cut, hat, helmet, mask, panel, PANELS, phone, under, widen } from './wear.mjs';

const OUT = path.resolve('public/models');

/**
 * What a point belongs to: head and hair (cut out where their picture is clear), body, hair that a hat hides, a hat or face
 * mask only some wear, a phone only some hold, a helmet. The city's shader (components/city/engine/street/people.ts) knows the numbers.
 */
const HEAD = 0, BODY = 1, HIDDEN = 2, WORN = 3, PHONE = 4, HELMET = 5;
/** Faces as seen in Saigon on bodies dressed for its weather. Whoever rides keeps their hands closed. */
const CAST = {
  mai: { sex: 'f', body: 'Female_Adult_17', head: 'Female_Adult_03' },
  linh: { sex: 'f', body: 'Female_Adult_01', head: 'Female_Adult_11' },
  ba: { sex: 'f', body: 'Female_Adult_01', head: 'Female_Adult_11', look: 'flowers', hat: true },
  lan: { sex: 'f', body: 'Female_Adult_17', head: 'Sports_Female_02', look: 'silk', hat: true },
  nam: { sex: 'm', body: 'Male_Adult_01', head: 'Male_Adult_10' },
  duc: { sex: 'm', body: 'Business_Male_06', head: 'Business_Male_02', arm: [0.06, 0.88, 0.2, 0.95], top: [[0, 0.42, 0.32, 0.86], [0.68, 0.42, 1, 0.86], [0.32, 0.02, 0.68, 0.9]] },
  hai: { sex: 'm', body: 'Male_Adult_09', head: 'Male_Adult_09' },
  long: { sex: 'm', body: 'Male_Adult_16', head: 'Male_Adult_10' },
  vy: { sex: 'f', body: 'Female_Adult_17', head: 'Sports_Female_02', rides: true },
  tu: { sex: 'm', body: 'Male_Adult_16', head: 'Business_Male_02', rides: true },
};
/** Triangles of body, head, hair and of everything worn on top, at each level of detail. */
const DETAIL = [[1500, 700, 400, 420], [560, 190, 150, 150], [190, 60, 70, 60]];

// ---- Recordings ----
const walk = (file, frames, fps = 30) => ({ file, frames, fps }), still = (file, seconds, more) => ({ file, seconds, fps: 8, ...more });
const CLIPS = {
  'f.walk': walk('f_walk_neutral_01', 36),
  'f.stroll': { ...walk('f_walk_stroll_01', 42), silk: true },
  'f.idle': still('f_idle_neutral_01', 5, { silk: true }),
  'f.talk': still('f_gestic_talk_neutral_02', 6, { silk: true }),
  'f.phone': still('f_cell_phone_textmessage', 5, { silk: true }),
  'f.work': still('f_work_table', 5),
  'f.eat': still('f_sit_table_idle_neutral_01', 5, { seat: 0.52 }),
  'm.walk': walk('m_walk_neutral_01', 36),
  'm.idle': still('m_idle_neutral_01', 5),
  'm.talk': still('m_gestic_talk_neutral_02', 6),
  'm.phone': still('m_cell_phone_textmessage', 5),
  'm.work': still('m_work_table', 5),
  'm.eat': still('m_sit_table_idle_neutral_01', 5, { seat: 0.52 }),
};
/** On a scooter (street/scooters.ts): the one who drives, and the one behind them. */
const DRIVE = { seat: [0, 0.92, 0.14], lean: 0.12, wrist: [0.255, 1.095, -0.255], along: [0.05, -0.35, -1], ankle: [0.13, 0.425, -0.16], knee: [0.25, 0.7, -1] };
const BEHIND = { seat: [0, 0.95, 0.56], lean: 0.06, wrist: [0.15, 1.0, 0.24], along: [-0.35, -0.1, -1], ankle: [0.22, 0.45, 0.3], knee: [0.9, 0.5, -1] };

const SEX = { f: 'Female_Adult_17', m: 'Male_Adult_01' };
const bones = Object.fromEntries(await Promise.all(Object.entries(SEX).map(async ([s, n]) => [s, { ...skeleton(await avatar(n)), still: fbx(await recording(`${s}_idle_neutral_01`)) }])));
const NOWHERE = [0, 0, 0, 1, 0, 0, 0], rows = [], clips = {};
const keep = (name, frames, seconds, stride) => {
  clips[name] = [rows.length, frames.length, +seconds.toFixed(3), +stride.toFixed(3)];
  rows.push(...frames.map((f) => [...f, ...Array.from({ length: JOINTS + PANELS - f.length }, () => NOWHERE)]));
};
for (const [name, { file, frames, seconds, fps, silk, seat }] of Object.entries(CLIPS)) {
  const sex = name[0], { rest } = bones[sex], body = await avatar(SEX[sex]), move = fbx(await recording(file, !!frames)), long = move.animations[0].duration;
  const r = record(body, move, Array.from({ length: frames ?? Math.floor(long * fps) }, (_, i) => i / fps));
  let list = frames ? r.frames : loop(r.frames, Math.round(seconds * fps));
  if (!frames) {
    // They keep to the spot they are put on.
    const at = (f) => new T.Vector3(...f[J.pelvis].slice(4)).add(rest[J.pelvis].clone().applyQuaternion(new T.Quaternion(...f[J.pelvis].slice(0, 4)))), mid = list.reduce((s, f) => s.add(at(f)), new T.Vector3()).divideScalar(list.length);
    list = list.map((f) => f.map(([x, y, z, w, a, b, c]) => [x, y, z, w, a - mid.x, b, c - mid.z]));
    if (seat) list = list.map((f) => lower(rest, f, mid.y - seat));
  }
  if (silk) list = drape(rest, list, fps);
  keep(name, list, list.length / fps, frames ? r.stride : 0);
}
for (const sex of ['f', 'm']) {
  const { rest, hands } = bones[sex], [row] = clips[`${sex}.eat`];
  keep(`${sex}.drive`, [ride(rest, hands, rows[row].slice(0, JOINTS), DRIVE)], 1, 0);
  keep(`${sex}.behind`, [ride(rest, hands, rows[row].slice(0, JOINTS), BEHIND)], 1, 0);
}

// ---- Pictures, all on one sheet ----
const SHEET = [2048, 1024], tiles = new Map(), shelves = [];
/** Puts a picture on the first shelf of the sheet with room for it (the big ones have to come first) and says where. */
function tile(name, w, h, make) {
  if (!tiles.has(name)) {
    let s = shelves.find((s) => s.h >= h && s.x + w <= SHEET[0]);
    if (!s) shelves.push((s = { x: 0, y: shelves.reduce((y, s) => y + s.h, 0), h }));
    if (s.y + h > SHEET[1]) throw new Error('The sheet is full');
    tiles.set(name, { x: s.x, y: s.y, w, h, make });
    s.x += w;
  }
  return tiles.get(name);
}
/** From a place in a picture to one on the sheet, `rim` pixels clear of the picture's edge. */
const onSheet = (t, [u, v], rim = 0) => [(t.x + rim + Math.max(0, Math.min(1, u)) * (t.w - 2 * rim)) / SHEET[0], (t.y + rim + Math.max(0, Math.min(1, v)) * (t.h - 2 * rim)) / SHEET[1]];
const face = async (who) => blackHair(await tga(await picture(who, 'head')));
const big = (px) => ({ px, w: N, h: N });
const shoes = async (sex, who) => {
  const all = corners(await avatar(who), 'body', bones[sex].still), foot = ({ w: [[j]] }) => [J.foot, J.toe, J.foot + 8, J.toe + 8].includes(j);
  return covered(all.filter((_, i) => all.slice(i - (i % 3), i - (i % 3) + 3).every(foot)));
};
for (const { sex, body, head, look, arm, top } of Object.values(CAST)) tile(`${body} ${look}`, 384, 384, async () => big(dress(await tga(await picture(body, 'body')), sex, await face(head), await shoes(sex, body), { look, arm, top })));
for (const { head } of Object.values(CAST)) tile(head, 256, 256, async () => big(await face(head)));
for (const { head } of Object.values(CAST)) tile(`${head} hair`, 192, 192, async () => big(blackHair(await tga(await picture(head, 'opacity')))));
const silk = tile('panel', 96, 192, silkPanel), leaves = tile('straw', 128, 64, straw), bits = tile('bits', 64, 16, plain);
/** Paints a thing in one of the plain colours: cloth, dark, screen, mask. */
const colour = (list, k) => list.map((c) => ({ ...c, uv: onSheet(bits, [(k + 0.5) / 4, 0.5]) }));

// ---- Bodies ----
const points = [], index = [], meshes = {};
for (const [name, { sex, body, head, look, hat: straws, rides }] of Object.entries(CAST)) {
  const { still: pose, rest, hands, eyes } = bones[sex], part = async (who, what, t, flag) => corners(await avatar(who), what, pose, rides).map((c) => ({ ...c, uv: onSheet(tiles.get(t), c.uv), flag }));
  let [trunk, skull, hair] = [await part(body, 'body', `${body} ${look}`, BODY), await part(head, 'head', head, HEAD), await part(head, 'opacity', `${head} hair`, HEAD)];
  const worn = [], top = Math.max(...skull.map((c) => c.p[1]));
  // The base of the neck keeps well below the clothes that lie on it.
  const beside = ({ p: [x, y] }) => Math.min(1, Math.max(0, (Math.abs(x) - 0.05) / 0.025)) * Math.min(1, Math.max(0, (rest[J.neck].y + 0.02 - y) / 0.025)) * Math.min(1, Math.max(0, (y - rest[J.neck].y + 0.042) / 0.015));
  skull = skull.map((c) => ({ ...c, p: c.p.map((v, k) => v - c.n[k] * 0.007 * beside(c)) }));
  if (look === 'silk') {
    // Sleeves to the wrist as wide as the short ones they continue, wide trousers, the two panels.
    const onArm = ({ p: [x, y] }) => y > 0.9 && Math.abs(x) > 0.255;
    trunk = trunk.map((c) => widen(onArm(c) ? { ...c, p: c.p.map((v, k) => v + c.n[k] * Math.max(0.003, Math.min(0.013, 0.0265 - Math.abs(c.p[0]) * 0.052))) } : c));
    worn.push(...[true, false].flatMap((front) => panel(front, JOINTS, BODY).map((c) => ({ ...c, uv: onSheet(silk, c.uv, 2) }))));
    // Closed up to a high collar: cloth over the bare skin of neck and chest.
    const px = await face(head), t = tiles.get(head), bare = ({ uv: [u, v] }) => {
      const x = Math.round(((u * SHEET[0] - t.x) / t.w) * (N - 1)), y = Math.round(((v * SHEET[1] - t.y) / t.h) * (N - 1)), i = (y * N + x) * 4;
      return skin(px[i], px[i + 1], px[i + 2]) > 0.3;
    };
    worn.push(...colour(cover(cut(skull, ([, y, z]) => 1.488 + (z - 0.06) * 0.25 - y), (t) => t.some(bare), ({ 1: y }) => 0.011 - 0.005 * Math.max(0, Math.min(1, (y - 1.41) / 0.05)), BODY), 0));
  }
  if (straws) {
    const y = top - 0.02, below = under(y), split = (list) => [...cut(list, below), ...cut(list, (p) => -below(p)).map((c) => ({ ...c, flag: HIDDEN }))];
    [skull, hair] = [split(skull), split(hair)];
    worn.push(...hat(y, J.head, WORN).map((c) => ({ ...c, uv: onSheet(leaves, c.uv, 2) })));
  }
  if (rides) {
    const mid = [0, eyes.y + 0.036, eyes.z + 0.062], size = [0.106, top + 0.016 - mid[1], 0.125], below = ([, y, z]) => mid[1] - 0.004 - (z - mid[2]) * 0.12 - y;
    worn.push(...colour(mask(skull, eyes.toArray(), WORN), 3));
    // No hair where the shell is.
    [skull, hair] = [skull, hair].map((h) => cut(h, below));
    const shell = helmet(mid, size, J.head, HELMET, BODY);
    worn.push(...colour(shell.filter((c) => c.flag === HELMET), 0), ...colour(shell.filter((c) => c.flag === BODY), 1));
  } else {
    // In the right palm, its screen towards the face.
    const along = new T.Vector3(...hands[1].along), n = new T.Vector3(...hands[1].across).cross(along).normalize(), x = along.clone().cross(n);
    const m = new T.Matrix4().makeBasis(x, along, n).setPosition(rest[J.hand + 8].clone().addScaledVector(along, 0.1).addScaledVector(n, 0.03));
    const p = phone(m, J.hand + 8, { flag: PHONE, dark: true }, { flag: PHONE });
    worn.push(...colour(p.filter((c) => c.dark), 1), ...colour(p.filter((c) => !c.dark), 2));
  }
  const mesh = levels([trunk, skull, hair, worn].map(weld), DETAIL, 2), base = points.length;
  points.push(...mesh.points);
  meshes[name] = mesh.lists.map((list) => {
    const from = index.length;
    for (const i of list) index.push(base + i);
    return [from, list.length];
  });
  console.log(name.padEnd(6), mesh.lists.map((l) => l.length / 3).join(' / '), 'triangles,', mesh.points.length, 'points');
}
if (points.length > 65535) throw new Error('Too many points for a list of 16 bit numbers');

// ---- The file ----
const weights = (w) => {
  const three = w.slice(0, 3), sum = three.reduce((s, [, x]) => s + x, 0), out = three.map(([, x]) => Math.round((x / sum) * 255));
  while (out.length < 3) out.push(0);
  out[0] += 255 - out[0] - out[1] - out[2];
  return out;
};
fs.mkdirSync(OUT, { recursive: true });
pack(path.join(OUT, 'people.bin'), { joints: JOINTS + PANELS, rows: rows.length, clips, meshes }, {
  position: [new Uint16Array(points.flatMap(({ p }) => [u16((p[0] + 1) / 2, 12), u16(p[1] / 2, 12), u16((p[2] + 1) / 2, 12), 0])), 4],
  normal: [new Int8Array(points.flatMap(({ n }) => [...n.map(i8), 0])), 4],
  uv: [new Uint16Array(points.flatMap(({ uv }) => uv.map((v) => u16(v, 13)))), 2],
  joint: [new Uint8Array(points.flatMap(({ w, flag }) => [w[0][0], w[1]?.[0] ?? 0, w[2]?.[0] ?? 0, flag])), 4],
  weight: [new Uint8Array(points.flatMap(({ w }) => [...weights(w), 0])), 4],
  index: [new Uint16Array(index), 1],
  bones: [new Int16Array(rows.flatMap((r) => r.flatMap(([x, y, z, w, a, b, c]) => [x, y, z, w, a / 3, b / 3, c / 3, 0].map((v) => i16(v, 13))))), (JOINTS + PANELS) * 8],
});

const sheet = Buffer.alloc(SHEET[0] * SHEET[1] * 4);
await Promise.all([...tiles.values()].map(async ({ x, y, w, h, make }) => {
  const { px, w: pw, h: ph } = await make(), raw = { raw: { width: pw, height: ph, channels: 4 } };
  // Colour and alpha apart: what is clear keeps its colour, or edges would turn dark.
  const [rgb, a] = await Promise.all([sharp(px, raw).removeAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer(), sharp(px, raw).extractChannel(3).resize(w, h, { fit: 'fill' }).raw().toBuffer()]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) sheet.set([rgb[(j * w + i) * 3], rgb[(j * w + i) * 3 + 1], rgb[(j * w + i) * 3 + 2], a[j * w + i]], ((y + j) * SHEET[0] + x + i) * 4);
}));
await sharp(sheet, { raw: { width: SHEET[0], height: SHEET[1], channels: 4 } }).webp({ quality: 80, alphaQuality: 60, exact: true, effort: 6 }).toFile(path.join(OUT, 'people.webp'));

// ---- Behind the shop windows: two cooks, two assistants, four guests (components/city/engine/street/rooms.ts) ----
const GUEST = [112, 240], GUESTS = [
  { who: 'ba', does: 'f.work', c: [0.95, 0.75, 0.8] },
  { who: 'hai', does: 'm.work', c: [0.95, 0.93, 0.9] },
  { who: 'linh', does: 'f.idle', c: [0.6, 0.8, 0.95] },
  { who: 'duc', does: 'm.idle', c: [0.95, 0.95, 0.95] },
  { who: 'mai', does: 'f.eat', c: [0.95, 0.6, 0.55], turn: 0.9 },
  { who: 'nam', does: 'm.eat', c: [0.55, 0.75, 0.95], turn: -0.9 },
  { who: 'long', does: 'm.eat', c: [0.95, 0.75, 0.35], turn: 2.6 },
  { who: 'linh', does: 'f.eat', c: [0.75, 0.6, 0.9], turn: -2.4 },
];
const shots = await Promise.all(GUESTS.map(async ({ who, does, c, turn }, i) => {
  const [from, count] = meshes[who][0], px = photo({ points, list: index.slice(from, from + count), frame: rows[clips[does][0] + 5], sheet: { px: sheet, w: SHEET[0], h: SHEET[1] }, w: GUEST[0], h: GUEST[1], scale: 126, turn, c }, { HEAD, BODY });
  return { input: await sharp(px, { raw: { width: GUEST[0] * FINE, height: GUEST[1] * FINE, channels: 4 } }).resize(...GUEST).png().toBuffer(), left: i * GUEST[0], top: 0 };
}));
await sharp({ create: { width: GUEST[0] * GUESTS.length, height: GUEST[1], channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(shots).webp({ quality: 82, alphaQuality: 85, effort: 6 }).toFile(path.join(OUT, 'guests.webp'));

// ---- The rider themselves ----
await rider(OUT, bones.f.still);
for (const f of ['people.bin', 'people.webp', 'guests.webp', 'sleeves.bin', 'sleeves.webp']) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
