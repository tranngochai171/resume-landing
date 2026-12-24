import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeStatic } from './merge';
import { gearOf, kmh, rpmOf } from './pure';
import { cap, ell, sculpt, smin, type P3 as Point } from './sculpt';
import type { Glow } from './street/light';
import type { Mirrors } from './street/mirrors';
import type { Fonts } from './textures';
import type { Slice } from './yield';

export type Cockpit = {
  ck: T.Group;
  nP: T.MeshBasicMaterial;
  nC: T.MeshBasicMaterial;
  chevM: T.MeshBasicMaterial;
  chevTex: T.CanvasTexture;
  /** Handlebar, levers and the rider's hands: they turn with the steering. */
  bars: T.Group;
  /** Light of the street from the left and from the right. */
  lamps: T.PointLight[];
  /** Smoothed boost 0..1. */
  bz: number;
  dashG: CanvasRenderingContext2D | null;
  dashTex: T.CanvasTexture;
};

type P3 = number[];

/** A gloved left hand closed around a grip that runs along x through the origin; the wrist is at +z, the thumb at +x. */
async function hand(slice: Slice) {
  const fingers = [-0.034, -0.0115, 0.0115, 0.033].map((k, i) => {
    const out = i === 0 ? 0.92 : 1, joints: Point[] = [[k * 0.94, 0.036, -0.002], [k, 0.026, -0.036 * out], [k, -0.008, -0.045 * out], [k, -0.029, -0.022]];
    return { r: i === 0 ? 0.0095 : 0.0112, joints, knuckle: [k * 0.94, 0.038, -0.002] as Point };
  });
  const f = (x: number, y: number, z: number) => {
    // Back of the hand, the ball of the thumb, the cuff of the glove.
    let d = smin(ell(x, y, z, [0, 0.026, 0.03], [0.046, 0.019, 0.046]), ell(x, y, z, [0.012, 0.006, 0.052], [0.034, 0.024, 0.034]), 0.02);
    for (const { r, joints, knuckle } of fingers) {
      let g = ell(x, y, z, knuckle, [0.0115, 0.0095, 0.0125]);
      for (let j = 0; j < 3; j++) g = smin(g, cap(x, y, z, joints[j], joints[j + 1], r - j * 0.0006, r - j * 0.0006 - 0.0004), 0.004);
      d = smin(d, g, 0.007);
    }
    d = smin(d, smin(cap(x, y, z, [0.034, 0.004, 0.04], [0.052, -0.006, 0.004], 0.0135, 0.0118), cap(x, y, z, [0.052, -0.006, 0.004], [0.036, -0.026, -0.018], 0.0118, 0.0105), 0.006), 0.01);
    const cuff = cap(x, y, z, [0, 0.012, 0.07], [-0.012, 0.0, 0.13], 0.034, 0.043);
    return Math.min(smin(d, cuff, 0.012), cap(x, y, z, [-0.012, 0.0, 0.122], [-0.013, -0.001, 0.13], 0.0465, 0.0465));
  };
  const g = await sculpt(f, [-0.07, -0.06, -0.07], [0.08, 0.065, 0.185], 0.0062, slice), a = g.attributes.aA, c = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) c.fill(0.25 + 0.75 * a.getX(i), i * 3, i * 3 + 3);
  g.deleteAttribute('aA');
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  return g;
}

/** First-person sport bike: bonnet with neon piping, instrument pod, smoked screen, clip-on bars with the rider's hands, mirrors that show the street behind. */
export async function buildCockpit(cam: T.PerspectiveCamera, rear: Mirrors['uni'], slice: Slice): Promise<Cockpit> {
  const ck = new T.Group();
  ck.visible = false;
  const DS = T.DoubleSide, C = (r: number, g: number, b: number) => new T.Color(r, g, b);
  const dark = new T.MeshPhysicalMaterial({ color: 0x16131f, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, flatShading: true, side: DS });
  const black = new T.MeshStandardMaterial({ color: 0x07060b, metalness: 0.3, roughness: 0.7 });
  const gold = new T.MeshStandardMaterial({ color: 0xd9a24a, metalness: 1, roughness: 0.22 });
  const chrome = new T.MeshStandardMaterial({ color: 0xb8c4d6, metalness: 1, roughness: 0.04 });
  const rubber = new T.MeshStandardMaterial({ color: 0x0b0a0e, metalness: 0.1, roughness: 0.65 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x6a4a9a, metalness: 0, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.16, side: DS, depthWrite: false });
  const nP = new T.MeshBasicMaterial({ color: C(1.1, 0.18, 0.65) }), nC = new T.MeshBasicMaterial({ color: C(0.15, 0.85, 1.1) });
  const nPd = new T.MeshBasicMaterial({ color: C(0.5, 0.08, 0.3) }), nCd = new T.MeshBasicMaterial({ color: C(0.07, 0.4, 0.52) });
  const hot = new T.MeshBasicMaterial({ color: C(2.2, 2.4, 2.6) });
  const bars = new T.Group();
  ck.add(bars);
  const V = (p: P3) => new T.Vector3(p[0], p[1], p[2]);
  const put = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, par: T.Object3D = ck) => {
    const o = new T.Mesh(geo, mat);
    o.position.set(x, y, z);
    par.add(o);
    return o;
  };
  const tube = (pts: P3[], r: number, mat: T.Material, par: T.Object3D = ck, sides = 6) => {
    const o = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(V)), Math.max(12, pts.length * 5), r, sides, false), mat);
    par.add(o);
    return o;
  };
  /** A round bar from a to b, r thick at a and r1 at b. */
  const rod = (a: P3, b: P3, r: number, mat: T.Material, par: T.Object3D = ck, r1 = r) => {
    const A = V(a), B = V(b), o = new T.Mesh(new T.CylinderGeometry(r1, r, A.distanceTo(B), 16), mat);
    o.position.copy(A).add(B).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize());
    par.add(o);
    return o;
  };
  const surf = (fn: (u: number, v: number) => P3, nu: number, nv: number, mat: T.Material, u0 = -1, u1 = 1, v0 = 0, v1 = 1) => {
    const P: number[] = [], UV: number[] = [], I: number[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv;
        P.push(...fn(u, v));
        UV.push(i / nu, j / nv);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = j * (nu + 1) + i;
        I.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const o = new T.Mesh(g, mat);
    ck.add(o);
    return o;
  };
  /** The skin of something round: `f` gives the point for u (once round) and v (along). */
  const tubeOf = (nu: number, nv: number, f: (u: number, v: number) => P3) => {
    const P: number[] = [], I: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) P.push(...f(i / nu, j / nv));
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * nu + i, b = j * nu + ((i + 1) % nu);
        I.push(a, a + nu, b, b, a + nu, b + nu);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  };
  const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

  // Hood: faceted cyber-bonnet with a central ridge.
  const W = (v: number) => 0.5 * Math.pow(Math.max(0, 1 - Math.pow(v, 2.6)), 0.6) + 0.025;
  const H = (u: number, v: number) => -0.6 - 0.2 * Math.pow(v, 1.3) + 0.075 * (1 - Math.abs(u)) * (1 - 0.5 * v) - 0.04 * u * u;
  const D = (v: number) => 0.6 + 1.5 * v;
  const hood = (u: number, v: number, lift = 0): P3 => [u * W(v), H(u, v) + lift, -D(v)];
  surf((u, v) => hood(u, v), 16, 48, dark);
  for (const s of [-1, 1]) surf((t, v) => [s * W(v) * (1 - 0.3 * t), H(s, v) - 0.24 * t, -D(v)], 4, 40, dark, 0, 1);
  // Energy spine: scrolling chevrons down the ridge.
  const cc = document.createElement('canvas');
  cc.width = 64;
  cc.height = 128;
  const cg = cc.getContext('2d');
  if (cg) {
    cg.strokeStyle = '#fff';
    cg.lineWidth = 13;
    cg.lineJoin = 'miter';
    cg.beginPath();
    cg.moveTo(6, 104);
    cg.lineTo(32, 44);
    cg.lineTo(58, 104);
    cg.stroke();
  }
  const chevTex = new T.CanvasTexture(cc);
  chevTex.wrapS = chevTex.wrapT = T.RepeatWrapping;
  chevTex.repeat.set(1, 16);
  const chevM = new T.MeshBasicMaterial({ map: chevTex, color: C(1, 0.2, 0.7), transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false });
  surf((u, v) => hood(u, v, 0.005), 2, 60, chevM, -0.05, 0.05, 0.1, 0.96);
  // Neon piping.
  for (const s of [-1, 1]) {
    tube(range(0.05, 1, 30).map((v) => hood(s, v, 0.008)), 0.009, s < 0 ? nP : nC);
    tube(range(0.3, 0.86, 14).map((v) => hood(s * 0.5, v, 0.004)), 0.004, s < 0 ? nPd : nCd);
    tube(range(0.12, 0.7, 14).map((t) => [s * W(0.97) * (1 - 0.3 * t), H(s, 0.97) - 0.24 * t, -D(0.97)]), 0.006, s < 0 ? nP : nC);
    for (let k = 0; k < 3; k++) {
      const p = hood(s * 0.64, 0.4 + k * 0.075, 0.006);
      const slot = put(new T.BoxGeometry(0.16, 0.018, 0.03), black, p[0], p[1], p[2]);
      slot.rotation.set(0, s * 0.55, -s * 0.15);
      const gl = put(new T.BoxGeometry(0.13, 0.006, 0.008), s < 0 ? nP : nC, p[0], p[1] + 0.011, p[2]);
      gl.rotation.copy(slot.rotation);
    }
  }
  // Headlamp brow.
  tube([[-0.8, 0.86], [-0.4, 0.905], [0, 0.95], [0.4, 0.905], [0.8, 0.86]].map((q) => hood(q[0], q[1], 0.01)), 0.008, hot);

  // Instrument pod.
  const pod = new T.Group();
  pod.position.set(0, -0.43, -1.22);
  pod.rotation.x = -0.8;
  ck.add(pod);
  put(new T.BoxGeometry(0.52, 0.27, 0.05), dark, 0, 0, 0, pod);
  put(new T.BoxGeometry(0.48, 0.24, 0.01), black, 0, 0, 0.026, pod);
  const dc = document.createElement('canvas');
  dc.width = 512;
  dc.height = 256;
  const dashG = dc.getContext('2d');
  const dashTex = new T.CanvasTexture(dc);
  dashTex.anisotropy = 8;
  put(new T.PlaneGeometry(0.46, 0.23), new T.MeshBasicMaterial({ map: dashTex }), 0, 0, 0.032, pod);
  put(new T.BoxGeometry(0.55, 0.018, 0.1), dark, 0, 0.142, 0.03, pod);
  put(new T.BoxGeometry(0.44, 0.007, 0.008), nC, 0, -0.139, 0.03, pod);
  for (const s of [-1, 1]) put(new T.BoxGeometry(0.014, 0.1, 0.014), nP, s * 0.262, 0, 0.02, pod);

  // Smoked screen, bent round the instruments and flipped up at its lip.
  const scr = (u: number, t: number): P3 => {
    const w = 0.4 - 0.1 * t * t, a = u * 1.12;
    return [(w * Math.sin(a)) / Math.sin(1.12), -0.6 + 0.4 * t - 0.05 * u * u * t, -1.62 + 0.34 * t - 0.07 * t * t * t + 0.42 * (1 - Math.cos(a))];
  };
  surf(scr, 28, 10, glass, -1, 1, 0, 1).renderOrder = 2;
  tube(range(-1, 1, 28).map((u) => scr(u, 1)), 0.0045, nC);
  for (const s of [-1, 1]) {
    tube(range(0, 1, 8).map((t) => scr(s, t)), 0.007, black);
    for (const t of [0.12, 0.42]) put(new T.CylinderGeometry(0.011, 0.011, 0.012, 10).rotateX(Math.PI / 2), gold, ...(scr(s * 0.94, t) as [number, number, number]));
  }

  // Handlebar: a tube rising from the yoke, rubber grips, switches, levers and, on the right, the brake fluid.
  const alu = new T.MeshStandardMaterial({ color: 0x9aa3b4, metalness: 1, roughness: 0.3 });
  const leather = new T.MeshStandardMaterial({ color: 0x211e28, metalness: 0, roughness: 0.5, vertexColors: true });
  const palm = await hand(slice), skins: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const at = (x: number, y = 0, z = 0): P3 => [s * (0.4 + x), -0.375 - x * 0.12 + y, -0.9 + x * 0.45 + z];
    tube([[0, -0.452, -0.955], [s * 0.12, -0.45, -0.957], [s * 0.21, -0.42, -0.957], [s * 0.27, -0.372, -0.952], at(-0.08), at(0.03), at(0.13)], 0.0125, black, bars, 10);
    rod(at(-0.075), at(0.105), 0.0185, rubber, bars);
    for (let k = 0; k < 9; k++) rod(at(-0.066 + k * 0.02), at(-0.061 + k * 0.02), 0.0202, rubber, bars);
    rod(at(0.105), at(0.14), 0.0195, alu, bars, 0.015);
    rod(at(0.112), at(0.118), 0.0205, s < 0 ? nP : nC, bars);
    // The switches of the thumb.
    const box = (w: number, h: number, d: number, mat: T.Material, p: P3) => (put(new T.BoxGeometry(w, h, d), mat, p[0], p[1], p[2], bars).rotation.y = -s * 0.42);
    box(0.046, 0.04, 0.044, black, at(-0.104));
    box(0.014, 0.007, 0.012, s < 0 ? nC : nP, at(-0.112, 0.022));
    box(0.014, 0.008, 0.01, gold, at(-0.092, 0.022, 0.006));
    // Lever, folded tip outwards.
    rod(at(-0.1, 0.004, -0.03), at(-0.075, 0.006, -0.062), 0.0095, black, bars);
    tube([at(-0.078, 0.006, -0.062), at(-0.03, 0.004, -0.07), at(0.04, -0.002, -0.066), at(0.1, -0.002, -0.056), at(0.112, -0.002, -0.054)], 0.0062, s < 0 ? alu : gold, bars, 8);
    const tip = at(0.113, -0.002, -0.054);
    put(new T.SphereGeometry(0.0085, 10, 8), s < 0 ? alu : gold, tip[0], tip[1], tip[2], bars);
    // The rider: hand, sleeve with a lit seam, armour over the knuckles. Drawn as a left arm, turned round for the right.
    const arm = new T.Matrix4().compose(V(at(0.018, 0.001)), new T.Quaternion().setFromEuler(new T.Euler(-0.08, -s * 0.4, s * 0.16, 'YXZ')), new T.Vector3(1, 1, 1));
    const wear = (g: T.BufferGeometry) => {
      if (s > 0) {
        g.scale(-1, 1, 1);
        const ix = g.index!;
        for (let k = 0; k < ix.count; k += 3) {
          const b = ix.getX(k + 1);
          ix.setX(k + 1, ix.getX(k + 2));
          ix.setX(k + 2, b);
        }
      }
      return g.applyMatrix4(arm);
    };
    // The sleeve hangs from the wrist down to the elbow, with a few folds in it.
    const sleeve = tubeOf(24, 14, (u, v) => {
      const a = u * Math.PI * 2, r = (0.037 + 0.03 * v) * (1 + 0.035 * Math.sin(v * 24 + Math.sin(a) * 1.5) + 0.02 * Math.sin(v * 11 + a));
      return [-0.013 - 0.05 * v + Math.cos(a) * r, -0.004 - 0.2 * v + Math.sin(a) * r, 0.118 + 0.32 * v];
    });
    sleeve.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: sleeve.attributes.position.count * 3 }, (_, i) => [0.55, 0.62, 1][i % 3]), 3));
    skins.push(wear(palm.clone().scale(1.12, 1.12, 1.12)), wear(sleeve));
    bars.add(new T.Mesh(wear(new T.TubeGeometry(new T.CatmullRomCurve3([[-0.015, 0.0385, 0.125], [-0.03, 0.02, 0.2], [-0.045, -0.035, 0.3], [-0.062, -0.12, 0.43]].map(V)), 12, 0.0022, 5)), s < 0 ? nP : nC));
    // Armour over the knuckles and the back of the hand, a strap round the wrist.
    bars.add(new T.Mesh(wear(new T.SphereGeometry(1, 16, 8).scale(0.045, 0.0085, 0.017).translate(0, 0.047, 0.002)), dark));
    for (const x of [-0.025, 0, 0.025]) bars.add(new T.Mesh(wear(new T.SphereGeometry(1, 8, 6).scale(0.0075, 0.005, 0.024).translate(x, 0.0505 - x * x * 6, 0.044)), black));
    bars.add(new T.Mesh(wear(new T.TorusGeometry(0.041, 0.0055, 6, 24).scale(1.02, 0.94, 1.6).translate(-0.004, 0.0085, 0.098)), black));
    bars.add(new T.Mesh(wear(new T.BoxGeometry(0.018, 0.004, 0.012).translate(0.006, 0.0515, 0.098)), s < 0 ? nC : nP));
  }
  bars.add(new T.Mesh(mergeGeometries(skins), leather));
  rod([0.27, -0.372, -0.952], [0.272, -0.335, -0.965], 0.006, black, bars);
  rod([0.272, -0.338, -0.965], [0.272, -0.298, -0.965], 0.0205, new T.MeshStandardMaterial({ color: 0x8f6d25, metalness: 0.1, roughness: 0.25 }), bars);
  rod([0.272, -0.298, -0.965], [0.272, -0.289, -0.965], 0.0225, black, bars);
  // Top yoke with the gold fork legs, the clamps of the bar and the nut in between.
  put(new T.BoxGeometry(0.28, 0.022, 0.085), dark, 0, -0.482, -0.965, bars);
  for (const s of [-1, 1]) {
    rod([s * 0.115, -0.53, -0.975], [s * 0.115, -0.462, -0.965], 0.027, gold, bars);
    rod([s * 0.115, -0.462, -0.965], [s * 0.115, -0.455, -0.964], 0.013, nCd, bars);
    rod([s * 0.038, -0.475, -0.957], [s * 0.038, -0.436, -0.954], 0.017, alu, bars);
  }

  // Mirrors on stalks; the glass shows what the rear camera sees, each its own half (street/mirrors.ts).
  const pane = (s: number) => {
    const sh = new T.Shape(), pts = [[-0.115, -0.05], [0.07, -0.062], [0.128, -0.012], [0.112, 0.05], [-0.075, 0.062], [-0.125, 0.015]].map(([x, y]) => new T.Vector2(s * x, y));
    // Corners cut round.
    pts.forEach((p, i) => {
      const a = pts[(i + 5) % 6], b = pts[(i + 1) % 6], from = p.clone().lerp(a, 0.3), to = p.clone().lerp(b, 0.3);
      if (i) sh.lineTo(from.x, from.y);
      else sh.moveTo(from.x, from.y);
      sh.quadraticCurveTo(p.x, p.y, to.x, to.y);
    });
    return sh;
  };
  const mirror = new T.ShaderMaterial({
    uniforms: { uRear: rear.uRear, uRearOn: rear.uRearOn },
    vertexShader: 'varying vec2 vUv;varying float vS;void main(){vUv=uv;vS=normal.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D uRear;uniform float uRearOn;varying vec2 vUv;varying float vS;
void main(){vec2 q=vUv*2.-1.;vec3 dim=mix(vec3(.05,.02,.07),vec3(.012,.01,.022),smoothstep(-.2,.7,q.y))+(vS<0.?vec3(.3,.06,.2):vec3(.04,.2,.28))*exp(-abs(q.y+.12)*9.);
 vec2 at=vec2(1.-(vS<0.?.02+vUv.x*.44:.54+vUv.x*.44),.06+vUv.y*.88);gl_FragColor=vec4(mix(dim,texture2D(uRear,at).rgb*1.05,uRearOn)*(1.-.35*dot(q,q)*.5)+vec3(.02,.03,.045),1.);}`,
  });
  for (const s of [-1, 1]) {
    tube([[s * 0.388, -0.478, -1.267], [s * 0.44, -0.4, -1.22], [s * 0.51, -0.332, -1.155], [s * 0.565, -0.302, -1.105]], 0.0105, black, ck, 8);
    const mg = new T.Group();
    mg.position.set(s * 0.6, -0.285, -1.05);
    mg.rotation.set(-0.06, -s * 0.36, s * 0.05);
    ck.add(mg);
    const hg = new T.ExtrudeGeometry(pane(s), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.013, bevelSegments: 4, curveSegments: 6 });
    mg.add(new T.Mesh(hg.translate(0, 0, -0.045), dark));
    const gg = new T.ShapeGeometry(pane(s), 6), gp = gg.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      gg.attributes.uv.setXY(i, gp.getX(i) / 0.256 + 0.5, gp.getY(i) / 0.124 + 0.5);
      gg.attributes.normal.setXYZ(i, s, 0, 0);
    }
    put(gg, mirror, 0, 0, -0.0015, mg);
    const lip = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[s * -0.062, 0.0745, -0.012], [s * 0.02, 0.0705, -0.01], [s * 0.098, 0.063, -0.012]].map(V)), 10, 0.0028, 5), s < 0 ? nP : nC);
    mg.add(lip);
  }

  const spot = new T.SpotLight(0xcff4ff, 3.2, 170, 0.5, 0.6, 0);
  spot.position.set(0, -0.6, -2);
  const tgt = new T.Object3D();
  tgt.position.set(0, -3, -40);
  cam.add(tgt);
  spot.target = tgt;
  cam.add(spot);
  // What the bike catches of the street: the light of the shops and signs on its left and on its right (animCockpit).
  const lamps = [-1, 1].map((s) => {
    const l = new T.PointLight(0xffffff, 2.2, 4, 0);
    l.position.set(s * 1.1, 0.28, -1.75);
    ck.add(l);
    return l;
  });
  // One mesh per material: once for what stands still, once for what turns with the bars.
  await mergeStatic(bars, [], slice);
  await mergeStatic(ck, [bars], slice);
  cam.add(ck);
  return { ck, nP, nC, chevM, chevTex, bars, lamps, bz: 0, dashG, dashTex };
}

const NEON = [new T.Color(0.75, 0.14, 0.44), new T.Color(0.1, 0.52, 0.66)], passing = new T.Color();
/** Turning bars, light of the street, boost glow and chevron flow. Returns whether boost is visibly on. */
export function animCockpit(A: Cockpit, dt: number, v: number, st: number, boost: boolean, glow: Glow, z: number) {
  const sp = Math.abs(v);
  // The bars turn about the steering head; the faster, the less it takes.
  const a = (-st * 0.2) / (1 + sp * 0.012), c = Math.cos(a), s = Math.sin(a), pz = -1;
  A.bars.rotation.y = a;
  A.bars.position.set(-s * pz, 0, pz - c * pz);
  A.lamps.forEach((l, i) => l.color.lerp(glow.passing(i ? 1 : -1, z - 4, passing).multiplyScalar(0.55).add(NEON[i]), Math.min(1, dt * 12)));
  A.bz += ((boost && sp > 2 ? 1 : 0) - A.bz) * Math.min(1, dt * 5);
  const k = 0.7 + Math.min(1, sp / 90) * 0.7 + A.bz * 1.3;
  A.nP.color.setRGB(1.1 * k, 0.18 * k, 0.65 * k);
  A.nC.color.setRGB(0.15 * k, 0.85 * k, 1.1 * k);
  A.chevTex.offset.y = (A.chevTex.offset.y - (0.25 + sp * 0.05 + A.bz * 2) * dt) % 1;
  A.chevM.color.setRGB(1 + A.bz, 0.2 + A.bz * 1.4, 0.7 + A.bz * 1.2);
  A.chevM.opacity = 0.5 + Math.min(1, sp / 60) * 0.5;
  return A.bz > 0.5;
}

/** Redraw the dashboard screen: rev bar, speed, drive mode, boost and gear. */
export function drawDash(A: Cockpit, fonts: Fonts, v: number, modeLabel: string, auto: boolean, boostOn: boolean) {
  const g = A.dashG;
  if (!g) return;
  const W = 512, H = 256;
  g.fillStyle = '#05040a';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,229,255,0.04)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
  g.strokeStyle = '#00E5FF';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(24, 4);
  g.lineTo(W - 4, 4);
  g.lineTo(W - 4, H - 24);
  g.lineTo(W - 24, H - 4);
  g.lineTo(4, H - 4);
  g.lineTo(4, 24);
  g.closePath();
  g.stroke();
  const gi = gearOf(v);
  const rpm = rpmOf(v, gi);
  for (let i = 0; i < 28; i++) {
    const x = 20 + i * 16.6, h = 10 + i * 1.9, on = i < rpm * 28;
    g.fillStyle = on ? (i >= 22 ? '#FF2D95' : '#00E5FF') : '#17162a';
    g.beginPath();
    g.moveTo(x, 112);
    g.lineTo(x + 11, 112);
    g.lineTo(x + 17, 112 - h);
    g.lineTo(x + 6, 112 - h);
    g.closePath();
    g.fill();
  }
  const mono = (w: number, px: number) => `${w} ${px}px ${fonts.mono}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#7c7c98';
  g.font = mono(700, 18);
  g.fillText('TOPY-01', 22, 36);
  g.fillStyle = '#00E5FF';
  g.font = mono(700, 108);
  g.fillText(kmh(v), 16, 230);
  g.fillStyle = '#FF2D95';
  g.font = mono(700, 20);
  g.fillText('KM/H', 218, 230);
  g.fillStyle = auto ? '#27e08a' : '#9a9ab4';
  g.font = mono(700, 17);
  g.fillText(modeLabel, 218, 158);
  g.fillStyle = boostOn ? '#FF2D95' : '#2a2840';
  g.fillText('BOOST', 218, 186);
  g.strokeStyle = gi === 6 && rpm > 0.9 ? '#FF2D95' : '#00E5FF';
  g.lineWidth = 2;
  g.strokeRect(384, 128, 106, 104);
  g.fillStyle = '#7c7c98';
  g.font = mono(700, 13);
  g.fillText('GEAR', 394, 148);
  g.fillStyle = '#fff';
  g.font = mono(700, 78);
  g.textAlign = 'center';
  g.fillText(gi ? String(gi) : 'N', 437, 220);
  A.dashTex.needsUpdate = true;
}
