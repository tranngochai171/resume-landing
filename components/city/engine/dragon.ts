import * as T from 'three';
import type { Uni } from './world';
import type { Slice } from './yield';
import { buildDragonModel, girth, HEAD, type DragonModel } from './dragonModel';
import { DS, homePath, pathAt, pathAtZ, poseSpine, racePath, skyPath, type Path } from './flight';

/** Where it flies: figure of eight above the ready screen, home over gate 04, or racing the rider. */
export type Flight = 'sky' | 'home' | 'race';

export type Dragon = DragonModel & {
  paths: Record<Flight, Path>;
  mode: Flight;
  /** Distance flown along the path, speed, phase of the body wave and of the leg strokes. */
  s: number;
  v: number;
  wave: number;
  step: number;
  /** The mouth and the way it points, in world space: where the fire comes from. */
  mouth: T.Vector3;
  dir: T.Vector3;
  /** How much the head is turned to the rider (0..1). */
  gaze: number;
  /** Set by the race: how far down the avenue it is, and where the rider holds the pearl once it is won. */
  z: number;
  won: T.Vector3 | null;
};

/** Distance along each path where the dragon starts; its whole body must already be on the path. */
const START: Record<Flight, number> = { sky: 260, home: 190, race: 190 };
/** The pearl keeps this far ahead of the neck. */
const CHASE = 20;

export async function buildDragon(scene: T.Scene, uni: Uni, slice: Slice): Promise<Dragon> {
  const m = await buildDragonModel(scene, uni, slice);
  const paths = { sky: skyPath(), home: homePath(), race: racePath() };
  await slice();
  return { ...m, paths, mode: 'sky', s: START.sky, v: 28, wave: 0, step: 0, mouth: new T.Vector3(), dir: new T.Vector3(0, 0, 1), gaze: 0, z: 0, won: null };
}

/** Puts the dragon on another path (hidden by a full-screen flash, or far from the rider). */
export function sendDragon(D: Dragon, mode: Flight) {
  D.mode = mode;
  D.s = mode === 'race' ? pathAtZ(D.paths.race, D.z) : START[mode];
  D.v = mode === 'home' ? 95 : 28;
  D.gaze = 0;
}

const F = new T.Vector3(), X = new T.Vector3(), Y = new T.Vector3(), Pn = new T.Vector3(), A = new T.Vector3(), prevF = new T.Vector3(0, 0, 1), M = new T.Matrix4(), Q = new T.Quaternion(), QL = new T.Quaternion(), Eu = new T.Euler(0, 0, 0, 'ZXY');
const ahead = [0, 0, 0];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Body frame `d` units behind the neck: position into Pn, axes into X (side), Y (up), F (forward). */
function frameAt(D: Dragon, d: number) {
  const P = D.uni.uP.value, S = D.uni.uS.value, q = d / DS + 1, i = Math.floor(q), f = q - i, a = (i - 1) * 3, b = i * 3, c = (i + 1) * 3, e = (i + 2) * 3;
  Pn.set(mix(P[b], P[c], f), mix(P[b + 1], P[c + 1], f), mix(P[b + 2], P[c + 2], f));
  F.set(mix(P[a] - P[c], P[b] - P[e], f), mix(P[a + 1] - P[c + 1], P[b + 1] - P[e + 1], f), mix(P[a + 2] - P[c + 2], P[b + 2] - P[e + 2], f)).normalize();
  X.set(mix(S[b], S[c], f), mix(S[b + 1], S[c + 1], f), mix(S[b + 2], S[c + 2], f));
  X.addScaledVector(F, -X.dot(F)).normalize();
  Y.crossVectors(F, X);
}

/** One frame of flight: move along the path, ripple the body, turn the head, swim with the legs. `fire` is 0..1, `lift` raises it all. */
export function animDragon(D: Dragon, dt: number, t: number, cam: T.Vector3, fire: number, lift: number) {
  const path = D.paths[D.mode], onLoop = path.loopLen > 0 && D.s > path.loopAt - path.loopLen;
  // Glide and surge: nothing alive flies at one constant speed.
  const cruise = D.mode === 'home' && !onLoop ? 95 : 31 + 7 * Math.sin(t * 0.55) + 3 * Math.sin(t * 1.3);
  if (D.mode === 'race') {
    const s = pathAtZ(path, D.z);
    if (dt > 0) D.v += ((s - D.s) / dt - D.v) * Math.min(1, dt * 6);
    D.s = s;
  } else {
    D.v += (cruise - D.v) * Math.min(1, dt * 1.2);
    D.s += D.v * dt;
  }
  D.wave += (1.5 + D.v * 0.045) * dt;
  D.step += (1.7 + D.v * 0.03) * dt;
  const fast = Math.min(1, Math.max(0, (D.v - 45) / 45));
  const P = D.uni.uP.value;
  poseSpine(path, D.s, D.wave, mix(3.3, 2.3, fast), P, D.uni.uS.value);
  if (lift) for (let i = 1; i < P.length; i += 3) P[i] += lift;

  // Head: faces where it is going, and turns to the rider when they are close and in front of it.
  frameAt(D, 0);
  const head = D.head;
  head.position.copy(Pn).addScaledVector(F, 2.15 * HEAD - 0.6).addScaledVector(Y, 0.15);
  pathAt(path, path.p, D.s + 12, ahead);
  A.set(ahead[0], ahead[1] + lift, ahead[2]).sub(Pn).normalize();
  F.lerp(A, 0.45).normalize();
  A.copy(cam).sub(head.position);
  const far = A.length();
  A.divideScalar(far || 1);
  const see = far < 130 && A.dot(F) > 0.3 ? 0.5 : 0;
  D.gaze += (see - D.gaze) * Math.min(1, dt * 1.6);
  F.lerp(A, D.gaze).normalize();
  X.addScaledVector(F, -X.dot(F)).normalize();
  Y.crossVectors(F, X);
  head.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, F));
  head.rotateX(0.1 + 0.04 * Math.sin(D.wave * 0.9));
  head.rotateZ(0.05 * Math.sin(D.wave * 0.5));
  // Hair and whiskers lag behind the turn.
  if (dt > 0) {
    A.copy(prevF).sub(F).divideScalar(dt);
    const L = D.uni.uLag.value, k = Math.min(1, dt * 4), cl = (v: number) => Math.max(-0.05, Math.min(0.05, v * 0.03));
    L.x += (cl(A.dot(X)) - L.x) * k;
    L.y += (cl(A.dot(Y)) - L.y) * k;
  }
  prevF.copy(F);
  const open = 0.15 + 0.05 * Math.sin(t * 1.4) + 0.6 * Math.min(1, fire * 1.6);
  D.jaw.rotation.x += (open - D.jaw.rotation.x) * Math.min(1, dt * 9);
  head.updateMatrixWorld(true);
  D.mouth.set(0, -0.55, 4.6).applyMatrix4(head.matrixWorld);
  D.dir.set(0, -0.1, 1).transformDirection(head.matrixWorld);
  D.uni.uMouth.value.copy(D.mouth).addScaledVector(D.dir, 3);
  D.uni.uFire.value = fire;

  // The pearl darts ahead of its snout, just out of reach, until the rider wins it.
  const pearl = D.pearl;
  if (D.won) {
    pearl.position.lerp(D.won, Math.min(1, dt * 2.6));
    pearl.rotation.set(1.45, 0, t * 0.6);
  } else {
    pathAt(path, path.p, D.s + CHASE + 1.6 * Math.sin(t * 1.9), ahead);
    A.set(ahead[0], ahead[1] + lift + 0.7 * Math.sin(t * 2.6), ahead[2]);
    pearl.position.copy(A);
    pathAt(path, path.p, D.s + CHASE + 6, ahead);
    pearl.lookAt(ahead[0], ahead[1] + lift, ahead[2]);
  }

  // Legs swim in turn; at speed they fold back against the body.
  for (const l of D.legs) {
    frameAt(D, l.d);
    const r = girth(l.d), a = D.step + (l.sx > 0 ? 0 : 2.7) + (l.front ? 0 : 1.5), s = Math.sin(a), s2 = Math.sin(a + 1.2), k = 1 - fast * 0.6;
    l.upper.position.copy(Pn).addScaledVector(X, l.sx * r * 0.68).addScaledVector(Y, -r * 0.4);
    const [hip, knee, ankle] = l.front ? [mix(0.45, 0.95, fast) + 0.5 * s * k, -(mix(1.15, 0.75, fast) + 0.45 * s2 * k), mix(0.5, 0.95, fast) + 0.3 * s * k] : [mix(-0.1, 0.8, fast) + 0.45 * s * k, mix(0.85, 0.5, fast) + 0.35 * s2 * k, mix(-0.35, 0.55, fast) + 0.3 * s * k];
    Q.setFromRotationMatrix(M.makeBasis(X, Y, F));
    QL.setFromEuler(Eu.set(hip, 0, l.sx * mix(0.62, 0.42, fast)));
    l.upper.quaternion.copy(Q).multiply(QL);
    l.fore.rotation.x = knee;
    l.foot.rotation.x = ankle;
  }
}
