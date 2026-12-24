// Bends bodies: seats them on scooters and low stools, lets the panels of an áo dài hang, cuts loops out of long recordings.
import * as T from 'three';

/** Places in the list of joints (fbx.mjs); the right side comes 8 after the left. */
export const J = { pelvis: 0, neck: 4, head: 5, arm: 7, forearm: 8, hand: 9, thigh: 10, calf: 11, foot: 12, toe: 13 };
const RIGHT = 8, UP = [1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17];
const X = new T.Vector3(1, 0, 0), V = (a) => new T.Vector3(...a);

/** One frame that can be bent. `rest`: where the joints are before anything moves. */
class Body {
  constructor(rest, frame) {
    this.rest = rest;
    this.q = frame.map((f) => new T.Quaternion(f[0], f[1], f[2], f[3]));
    this.t = frame.map((f) => new T.Vector3(f[4], f[5], f[6]));
  }
  at(j, p = this.rest[j]) {
    return p.clone().applyQuaternion(this.q[j]).add(this.t[j]);
  }
  shift(d, joints = this.q.keys()) {
    for (const j of joints) this.t[j].add(d);
  }
  turn(joints, pivot, r) {
    for (const j of joints) {
      this.q[j].premultiply(r);
      this.t[j].sub(pivot).applyQuaternion(r).add(pivot);
    }
  }
  /** Bends an arm or a leg so that its end comes to `to`, elbow or knee towards `pole`. */
  reach([a, b, c, ...more], to, pole) {
    const A = this.at(a), d = to.clone().sub(A), up = this.at(b).distanceTo(A), low = this.at(c).distanceTo(this.at(b)), far = Math.min(d.length(), (up + low) * 0.995);
    d.normalize();
    const along = (up * up - low * low + far * far) / (2 * far), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), mid = A.clone().addScaledVector(d, along).addScaledVector(side, Math.sqrt(Math.max(0, up * up - along * along)));
    const aim = (from, now, want) => new T.Quaternion().setFromUnitVectors(now.sub(from).normalize(), want.clone().sub(from).normalize());
    this.turn([a, b, c, ...more], A, aim(A, this.at(b), mid));
    this.turn([b, c, ...more], mid, aim(mid, this.at(c), A.clone().addScaledVector(d, far)));
  }
  /** Turns a hand so that its fingers point along `along` and its thumb side along `across`; `hand` tells how they lie at rest. */
  hold(j, hand, along, across) {
    const basis = (y, x) => {
      const b = V(y).normalize(), n = V(x).cross(b).normalize();
      return new T.Matrix4().makeBasis(b, n.clone().cross(b).negate(), n);
    };
    const q = new T.Quaternion().setFromRotationMatrix(basis(along, across).multiply(basis(hand.along, hand.across).invert())), p = this.at(j);
    this.q[j].copy(q);
    this.t[j].copy(p).sub(this.rest[j].clone().applyQuaternion(q));
  }
  frame() {
    return this.q.map((q, j) => [q.x, q.y, q.z, q.w, this.t[j].x, this.t[j].y, this.t[j].z]);
  }
}
const limb = (from, s) => [0, 1, 2, 3].map((k) => from + k + (s > 0 ? RIGHT : 0));

/** On a scooter: `seat` is where the middle of the hips goes, `lean` how far the back tips forward, then the places of the right wrist and ankle. */
export function ride(rest, hands, frame, { seat, lean, wrist, ankle, knee, along, elbow = [0.55, -0.75, 0.2] }) {
  const b = new Body(rest, frame);
  b.shift(V(seat).sub(b.at(J.pelvis)));
  b.turn(UP, b.at(J.pelvis), new T.Quaternion().setFromAxisAngle(X, -lean));
  b.turn([J.head], b.at(J.head), new T.Quaternion().setFromAxisAngle(X, lean * 0.8));
  for (const s of [-1, 1]) {
    const side = ([x, y, z]) => V([s * x, y, z]);
    b.reach(limb(J.arm, s).slice(0, 3), side(wrist), side(elbow));
    b.hold(J.hand + (s > 0 ? RIGHT : 0), hands[s > 0 ? 1 : 0], side(along).toArray(), [-s, 0, 0]);
    const foot = limb(J.thigh, s);
    b.reach(foot, side(ankle), side(knee));
    // Soles flat on the floorboard.
    b.turn(foot.slice(2), b.at(foot[2]), b.q[foot[2]].clone().invert());
  }
  return b.frame();
}

/** The same frame on a seat `drop` lower, the feet where they were. */
export function lower(rest, frame, drop) {
  const b = new Body(rest, frame);
  const was = [-1, 1].map((s) => limb(J.thigh, s).slice(2).map((j) => [j, b.q[j].clone(), b.t[j].clone()])), ankles = [-1, 1].map((s) => b.at(limb(J.thigh, s)[2])), knees = [-1, 1].map((s) => b.at(limb(J.thigh, s)[1]).sub(b.at(limb(J.thigh, s)[0])));
  b.shift(new T.Vector3(0, -drop, 0));
  [-1, 1].forEach((s, i) => {
    b.reach(limb(J.thigh, s), ankles[i], knees[i].add(new T.Vector3(0, 0.25, 0)));
    for (const [j, q, t] of was[i]) {
      b.q[j].copy(q);
      b.t[j].copy(t);
    }
  });
  return b.frame();
}

const cycle = (v, sigma, late) => v.map((_, i) => {
  let sum = 0, w = 0;
  for (let k = -Math.ceil(sigma * 3); k <= sigma * 3; k++) {
    const g = Math.exp((-k * k) / (2 * sigma * sigma));
    sum += g * v[(((i - late + k) % v.length) + v.length) % v.length];
    w += g;
  }
  return sum / w;
});
/**
 * Adds the joints of an áo dài's panels. The front one is pushed ahead by whichever leg is in front and else hangs, the
 * rear one trails behind the other leg; below the knee both follow a moment later.
 */
export function drape(rest, frames, rate) {
  const pivot = { front: V([0, 1.0, -0.1]), rear: V([0, 1.0, 0.14]) }, knee = { front: V([0, 0.53, -0.118]), rear: V([0, 0.53, 0.162]) };
  const legs = frames.map((f) => {
    const b = new Body(rest, f);
    return [-1, 1].map((s) => {
      const [hip, k, a] = limb(J.thigh, s).map((j) => b.at(j)), slope = (p, q) => Math.atan2(p.z - q.z, p.y - q.y);
      return { thigh: slope(hip, k), shin: slope(k, a) };
    });
  });
  const wave = (i, k) => 0.035 * Math.sin((i / frames.length) * Math.PI * 2 * Math.max(1, Math.round(frames.length / rate / 1.2)) + k);
  const most = (what, s) => legs.map((l) => s * Math.max(0, ...l.map((x) => s * x[what])));
  const front = cycle(most('thigh', 1), 1.6, 0), rear = cycle(most('thigh', -1), 2, 1), frontLow = cycle(most('shin', 1).map((v, i) => Math.max(v, front[i] * 0.35)), 2.2, 2), rearLow = cycle(most('shin', -1).map((v, i) => Math.max(v, -0.75) * 0.8 + rear[i] * 0.2), 2.6, 1);
  const side = cycle(legs.map(([l, r]) => (r.thigh - l.thigh) * 0.16), 2, 1);
  return frames.map((f, i) => {
    const b = new Body(rest, f), q = b.q[J.pelvis], t = b.t[J.pelvis], out = [];
    for (const [k, up, low] of [['front', front[i] + 0.02, frontLow[i]], ['rear', rear[i] - 0.02, rearLow[i]]]) {
      const swing = (p, a, yaw) => new T.Matrix4().makeTranslation(...p.toArray()).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(a, yaw, 0, 'YXZ'))).multiply(new T.Matrix4().makeTranslation(...p.clone().negate().toArray()));
      const hip = new T.Matrix4().compose(t, q, new T.Vector3(1, 1, 1)), a = hip.multiply(swing(pivot[k], up, side[i])), c = a.clone().multiply(swing(knee[k], low - up + wave(i, k === 'front' ? 0 : 2), 0));
      for (const m of [a, c]) {
        const p = new T.Vector3(), r = new T.Quaternion();
        m.decompose(p, r, new T.Vector3());
        out.push([r.x, r.y, r.z, r.w, p.x, p.y, p.z]);
      }
    }
    return [...f, ...out];
  });
}

const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
const apart = (f, g) => f.reduce((s, a, j) => s + angle(a, g[j]), 0) / f.length;
/** The best stretch of `n` frames, give or take a fifth, that ends as it began and has something going on; what is left of a gap is spread over it. */
export function loop(frames, n) {
  const live = [0];
  for (let i = 1; i < frames.length; i++) live.push(live[i - 1] + apart(frames[i - 1], frames[i]));
  let best = [Infinity, 0, n];
  for (let a = 0; a + n * 0.8 < frames.length; a++)
    for (let m = Math.round(n * 0.8); m <= n * 1.2 && a + m < frames.length; m++) {
      const cost = apart(frames[a], frames[a + m]) * 14 - (live[a + m] - live[a]) / m;
      if (cost < best[0]) best = [cost, a, m];
    }
  const [, a, m] = best, first = frames[a], last = frames[a + m];
  return frames.slice(a, a + m).map((f, i) => f.map((v, j) => {
    const k = i / m, sign = Math.sign(first[j].slice(0, 4).reduce((s, x, c) => s + x * last[j][c], 0)) || 1;
    const out = v.map((x, c) => x + (first[j][c] - last[j][c] * (c < 4 ? sign : 1)) * k * (c < 4 ? Math.sign(v.slice(0, 4).reduce((s, y, e) => s + y * first[j][e], 0)) || 1 : 1));
    const len = Math.hypot(...out.slice(0, 4));
    return out.map((x, c) => (c < 4 ? x / len : x));
  }));
}
