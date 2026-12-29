// The rider's left hand, closed round the left grip of the bike with two fingers on the lever, as glove.py dresses it.
// The bare hand is from Godot XR Tools (CC0): public/models/LICENSES.md.
import fs from 'node:fs';
import * as T from 'three';
import { glove } from '../people/sources.mjs';

const RAD = Math.PI / 180, X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);

/** The grip in that hand: a point on its middle line and which way it runs. */
const GRIP = { c: new T.Vector3(0.0247, 0, -0.082), a: new T.Vector3(0, 0.9806, -0.1961) };
/** Where the hands sit along the grips. */
const SEAT = 0.022;
/** How far each wrist hangs, and where the elbow is seen from there. Always a left arm; the right one is its mirror image. */
export const SIDES = [
  { side: -1, pitch: 17, elbow: [0.045, -0.13, 0.24] },
  { side: 1, pitch: 21, elbow: [0.06, -0.125, 0.24] },
];

/** A point beside the left grip of the bike (`hold` in bike.py): `x` outwards along it. */
const beside = (x) => new T.Vector3(-0.4 - x, -0.375 - x * 0.12, -0.9 + x * 0.45);

/** Puts one set of three directions onto another: along, across (made square to it) and the third. */
export const turn = (a, b, c, d) => {
  const basis = (x, y) => {
    const X = x.clone().normalize(), Y = y.clone().addScaledVector(X, -y.dot(X)).normalize();
    return new T.Matrix4().makeBasis(X, Y, X.clone().cross(Y));
  };
  return basis(c, d).multiply(basis(a, b).transpose());
};

/** Takes the hand to the left grip: how it lies there, and where that leaves the wrist, the thumb and the forearm. */
export function grasp({ pitch, elbow }) {
  const inwards = beside(0).sub(beside(1)).normalize(), down = new T.Vector3(0, -1, 0).addScaledVector(inwards, inwards.y).normalize(), ahead = inwards.clone().cross(down);
  const palm = down.multiplyScalar(Math.cos(pitch * RAD)).addScaledVector(ahead, Math.sin(pitch * RAD));
  const hold = new T.Matrix4().makeTranslation(beside(SEAT)).multiply(turn(GRIP.a, X, inwards, palm)).multiply(new T.Matrix4().makeTranslation(GRIP.c.clone().negate()));
  return { hold, wrist: new T.Vector3().applyMatrix4(hold), thumb: Y.clone().transformDirection(hold), fore: new T.Vector3(...elbow) };
}

/** How far each joint is bent, in degrees about its own axes: round a grip with 16.8 mm of radius, the first two fingers resting on the lever. */
const BENT = {
  Index_Proximal: [-3, 0, -18.5], Index_Intermediate: [0, 0, -12], Index_Distal: [0, 0, -7],
  Middle_Proximal: [0, 0, -4], Middle_Intermediate: [0, 0, -32], Middle_Distal: [0, 0, -25.5],
  Ring_Proximal: [0, 0, -40.5], Ring_Intermediate: [0, 0, -35.5], Ring_Distal: [0, 0, -56.5],
  Little_Proximal: [0, 0, -16.8], Little_Intermediate: [0, 0, -42], Little_Distal: [0, 0, -21.5],
  Thumb_Metacarpal: [-12, 25.5, -12], Thumb_Proximal: [0, 0, -17.3],
};

/**
 * Fingers point to -z, the thumb to +y, the palm to +x. Gives its points, its triangles, where every joint is and how it is
 * turned, how the hand lies on either grip and where the forearm goes from there.
 */
export async function hand() {
  const g = JSON.parse(fs.readFileSync(await glove('model/hand_l.gltf'), 'utf8')), all = Buffer.from(g.buffers[0].uri.split(',')[1], 'base64');
  const TYPE = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const list = (i) => {
    const a = g.accessors[i], from = (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * SIZE[a.type], C = TYPE[a.componentType];
    return new C(new Uint8Array(all.subarray(from, from + n * C.BYTES_PER_ELEMENT)).buffer);
  };
  const { attributes: A, indices } = g.meshes[0].primitives[0], [P, B, W, index] = [A.POSITION, A.JOINTS_0, A.WEIGHTS_0, indices].map(list);
  const nodes = g.nodes.map(({ name, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) => {
    const o = new T.Object3D();
    o.name = name;
    o.position.fromArray(translation);
    o.quaternion.fromArray(rotation);
    o.scale.fromArray(scale);
    return o;
  });
  g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => nodes[i].add(nodes[c])));
  for (const [name, a] of Object.entries(BENT)) nodes.find((o) => o.name === `${name}_L`).quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...a.map((v) => v * RAD), 'ZXY')));
  nodes[g.scenes[0].nodes[0]].updateMatrixWorld(true);
  const { joints, inverseBindMatrices } = g.skins[0], inv = list(inverseBindMatrices);
  const M = joints.map((n, i) => nodes[n].matrixWorld.clone().multiply(new T.Matrix4().fromArray(inv, i * 16))), v = new T.Vector3(), points = [];
  for (let i = 0; i < P.length / 3; i++) {
    const p = new T.Vector3();
    for (let k = 0; k < 4; k++) if (W[i * 4 + k]) p.addScaledVector(v.fromArray(P, i * 3).applyMatrix4(M[B[i * 4 + k]]), W[i * 4 + k]);
    points.push(...p.toArray());
  }
  const sides = SIDES.map((s) => {
    const { hold, fore } = grasp(s), flip = new T.Matrix4().makeScale(-s.side, 1, 1);
    return { hold: flip.multiply(hold).toArray(), fore: fore.transformDirection(hold.clone().invert()) };
  });
  const fore = sides[0].fore.clone().add(sides[1].fore).normalize().toArray();
  return { sides: sides.map(({ hold }) => hold), fore, points, index: [...index], joints: Object.fromEntries(joints.map((n) => [nodes[n].name.replace(/_L$/, ''), nodes[n].matrixWorld.toArray()])) };
}
