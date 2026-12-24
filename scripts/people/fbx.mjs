// Reads the people and recordings of Microsoft Rocketbox with three's own loader, outside a browser.
import fs from 'node:fs';
import * as T from 'three';

const element = () => ({ addEventListener() {}, removeEventListener() {}, style: {} });
globalThis.document ??= { createElementNS: element, createElement: element };
globalThis.window ??= globalThis;
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');

export function fbx(file) {
  const b = fs.readFileSync(file), warn = console.warn;
  console.warn = () => {}; // it cannot find the original artists' texture files, which are not needed here
  const o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  console.warn = warn;
  // A helper of the recording studio's that no body has.
  for (const a of o.animations) a.tracks = a.tracks.filter((t) => !t.name.startsWith('MotionExtractionHelper'));
  o.updateMatrixWorld(true);
  return o;
}

/** The joints that are kept; everything below them (fingers, face) is frozen in the pose of `still`. */
const KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap((s) => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'].map((b) => `${s}_${b}`))].map((b) => `Bip01_${b}`);
export const JOINTS = KEEP.length;

/** Centimetres looking along +z become metres looking along -z, like everything else that rides or walks in the city. */
const HOME = new T.Matrix4().makeRotationY(Math.PI).scale(new T.Vector3(0.01, 0.01, 0.01));
const BACK = HOME.clone().invert();

/** Plays a recording on a skeleton: calls `at` for every frame asked for. */
function play(o, clip, times, at) {
  const mx = new T.AnimationMixer(o);
  mx.clipAction(clip).play();
  for (const t of times) {
    mx.setTime(Math.min(clip.duration - 1e-5, t));
    o.updateMatrixWorld(true);
    at(t);
  }
}
const bone = (o, name) => o.getObjectByName(name);

/** The frames of a recording as turn and shift of every joint, relative to how the body stands in its file. `stride`: how far it walks meanwhile. */
export function record(body, recording, times) {
  const o = fbx(body), inv = new Map(), clip = recording.animations[0];
  o.traverse((m) => m.isSkinnedMesh && m.skeleton.bones.forEach((b, i) => inv.set(b.name, m.skeleton.boneInverses[i])));
  const frames = [], root = [], m = new T.Matrix4(), q = new T.Quaternion(), t = new T.Vector3(), s = new T.Vector3();
  play(o, clip, [0, clip.duration], () => root.push(bone(o, 'Bip01_Pelvis').getWorldPosition(new T.Vector3()).z));
  const stride = root[1] - root[0];
  play(o, clip, times, (time) => {
    const drift = new T.Matrix4().makeTranslation(0, 0, -(stride * time) / clip.duration);
    frames.push(KEEP.map((name) => {
      m.copy(HOME).multiply(drift).multiply(bone(o, name).matrixWorld).multiply(inv.get(name)).multiply(BACK).decompose(t, q, s);
      if (Math.abs(s.x - 1) + Math.abs(s.y - 1) + Math.abs(s.z - 1) > 0.02) throw new Error(`${name} is scaled by ${s.toArray()}`);
      return [q.x, q.y, q.z, q.w, t.x, t.y, t.z];
    }));
  });
  return { frames, stride: Math.abs(stride) / 100, seconds: clip.duration };
}

/** Where the joints and the eyes are before anything moves, and how the hands lie there: which way the fingers point, which side the thumb is on. Left hand first. */
export function skeleton(file) {
  const o = fbx(file), at = new Map(), p = (name) => at.get(`Bip01_${name}`);
  o.traverse((m) => m.isSkinnedMesh && m.skeleton.bones.forEach((b, i) => at.set(b.name, new T.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()).applyMatrix4(HOME))));
  const way = (a, b) => p(b).clone().sub(p(a)).normalize().toArray();
  return { rest: KEEP.map((n) => at.get(n)), eyes: p('LEye').clone().add(p('REye')).divideScalar(2), hands: ['L', 'R'].map((s) => ({ along: way(`${s}_Hand`, `${s}_Finger2`), across: way(`${s}_Finger4`, `${s}_Finger1`) })) };
}

/** Closes the hands round a grip as thick as a handlebar's. */
function grasp(bones) {
  const y = new T.Vector3();
  for (const b of bones) {
    const [, finger, part] = b.name.match(/_Finger([0-4])([12]?)$/) ?? [];
    if (!finger) continue;
    // The palm looks at the body: whichever way round a finger turns, it bends towards that side.
    const side = Math.sign(-y.setFromMatrixColumn(b.matrixWorld, 1).x * b.matrixWorld.elements[12]);
    b.rotateZ(side * (finger === '0' ? [0.1, 0.35, 0.5] : [0.75, 1.15, 0.8])[+part]);
  }
}

/** The corners of all triangles painted with a material whose name ends in `part`: place, direction, picture place and up to four joints. Fingers and face as in `still`; hands closed if `fists` is set. */
export function corners(file, part, still, fists) {
  const o = fbx(file), out = [];
  o.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const { bones, boneInverses } = mesh.skeleton, rest = boneInverses.map((i) => i.clone().invert());
    const owner = bones.map((b) => {
      while (b && !KEEP.includes(b.name)) b = b.parent;
      return b ? bones.indexOf(b) : bones.findIndex((x) => x.name === KEEP[0]);
    });
    const home = [];
    play(o, still.animations[0], [0.5], () => {
      if (fists) {
        grasp(bones);
        o.updateMatrixWorld(true);
      }
      bones.forEach((b, i) => {
        const own = bones[owner[i]];
        home.push(new T.Matrix4().copy(HOME).multiply(rest[owner[i]]).multiply(own.matrixWorld.clone().invert()).multiply(b.matrixWorld).multiply(boneInverses[i]).multiply(mesh.bindMatrix));
      });
    });
    const { position: P, normal: N, uv: U, skinIndex: J, skinWeight: W } = mesh.geometry.attributes;
    const mats = [].concat(mesh.material), turn = home.map((h) => new T.Matrix3().getNormalMatrix(h)), p = new T.Vector3(), n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
    for (const g of mesh.geometry.groups) {
      if (!mats[g.materialIndex].name.toLowerCase().endsWith(part)) continue;
      for (let i = g.start; i < g.start + g.count; i++) {
        p.set(0, 0, 0);
        n.set(0, 0, 0);
        const w = new Map();
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += W.getComponent(i, k);
        for (let k = 0; k < 4; k++) {
          const j = J.getComponent(i, k), x = W.getComponent(i, k) / sum;
          if (!x) continue;
          p.addScaledVector(a.fromBufferAttribute(P, i).applyMatrix4(home[j]), x);
          n.addScaledVector(b.fromBufferAttribute(N, i).applyMatrix3(turn[j]).normalize(), x);
          const at = KEEP.indexOf(bones[owner[j]].name);
          w.set(at, (w.get(at) ?? 0) + x);
        }
        out.push({ p: p.toArray(), n: n.normalize().toArray(), uv: [U.getX(i), 1 - U.getY(i)], w: [...w].sort((x, y) => y[1] - x[1]) });
      }
    }
  });
  return out;
}
