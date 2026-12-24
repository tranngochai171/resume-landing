import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { nearGate } from '../gates/plan';
import { mkRng } from '../pure';
import { box, vehicle, type Part } from '../track';
import type { Uni } from '../world';
import { HAZE, STREET, type RGB } from './light';
import { shines } from './mirrors';
import { limb } from './people';
import { COPY, Row, type Copy } from './things';

/** From one pole to the next. */
const SPAN = 38;
type P = [number, number, number];

/** A cable of radius r hanging `sag` low between two points; `twist` winds it round its neighbours. */
function cable(a: P, b: P, sag: number, r: number, twist = 0, turn = 0) {
  const at = (t: number) => {
    const w = Math.sin(Math.PI * t) ** 0.5 * twist, q = turn + t * 19;
    return new T.Vector3(a[0] + (b[0] - a[0]) * t + Math.cos(q) * w, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) + Math.sin(q) * w, a[2] + (b[2] - a[2]) * t);
  };
  const g = new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: twist ? 25 : 9 }, (_, i) => at(i / (twist ? 24 : 8)))), twist ? 24 : 12, r, 3);
  g.deleteAttribute('uv');
  g.setAttribute('aR', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(r), 1));
  return g;
}

/** One span of the street's cables: some thick ones wound into a rope, telephone and television lines hanging loose below it. */
function span(loose: boolean) {
  const r = mkRng(51), out: T.BufferGeometry[] = [];
  if (!loose) {
    for (let i = 0; i < 5; i++) out.push(cable([0.12, 8.35, 0], [0.12, 8.35, -SPAN], 1.15, 0.045 + r() * 0.02, 0.085, i * 1.26));
    for (const x of [-0.6, -0.2, 0.25, 0.6]) out.push(cable([x, 9.25, 0], [x, 9.25, -SPAN], 0.7 + r() * 0.2, 0.02));
  } else for (let i = 0; i < 11; i++) out.push(cable([(r() - 0.3) * 0.5, 7.4 + r() * 1.1, 0], [(r() - 0.3) * 0.5, 7.4 + r() * 1.1, -SPAN], 0.7 + r() * 1.7, 0.012 + r() * 0.012));
  return mergeGeometries(out);
}

/** The lines from the pole into the houses (+x). */
function drops() {
  const r = mkRng(52), out: T.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) out.push(cable([0.1, 7.5 + r() * 0.9, 0], [6.35, 5.9 + r() * 3.6, (r() - 0.5) * 13], 0.25 + r() * 0.5, 0.012 + r() * 0.008));
  return mergeGeometries(out);
}

/** The pole they hang on, round the post of the street lamp: concrete, cross arms, boxes, and coils nobody ever takes down. The houses are at +x. */
function mast(can: boolean): Part[] {
  const r = mkRng(can ? 53 : 54), CONCRETE: RGB = [0.3, 0.29, 0.28], STEEL: RGB = [0.24, 0.25, 0.27], BLACK: RGB = [0.02, 0.02, 0.022], CLAY: RGB = [0.32, 0.12, 0.05];
  const out: Part[] = [
    { g: new T.CylinderGeometry(0.13, 0.2, 9.75, 10).translate(0, 5.17, 0), c: CONCRETE },
    { g: box(1.5, 0.09, 0.09, 0, 9.12, 0), c: STEEL, gloss: 0.4 },
    { g: box(0.9, 0.08, 0.08, 0.1, 8.3, 0), c: STEEL, gloss: 0.4 },
    ...[-0.6, -0.2, 0.25, 0.6].map((x): Part => ({ g: new T.CylinderGeometry(0.035, 0.055, 0.16, 7).translate(x, 9.22, 0), c: CLAY, gloss: 0.8 })),
    { g: box(0.42, 0.62, 0.24, 0.02, 5.3, 0.28), c: [0.4, 0.42, 0.42], gloss: 0.3 },
    { g: box(0.3, 0.4, 0.2, -0.05, 6.35, -0.26), c: BLACK, gloss: 0.4 },
    { g: box(0.34, 0.26, 0.18, 0.05, 7.0, 0.25), c: [0.12, 0.13, 0.15], gloss: 0.5 },
    ...[-0.09, 0.02, 0.11].map((x): Part => ({ g: limb([x, 0.3, 0.2], [x * 0.7, 5.1, 0.17], 0.02, 0.02, 4), c: BLACK })),
  ];
  // Coils of spare cable, hung up any old way.
  for (let i = 0; i < 9; i++) {
    const R = 0.24 + r() * 0.2;
    out.push({ g: new T.TorusGeometry(R, 0.016, 4, 14).rotateY((r() - 0.5) * 0.7 + (i % 2 ? 0 : Math.PI / 2)).translate((r() - 0.5) * 0.4, 8.15 - R - r() * 0.7, (r() - 0.5) * 0.5), c: BLACK, gloss: 0.3 });
  }
  if (can)
    out.push(
      { g: new T.CylinderGeometry(0.4, 0.4, 1.15, 14).translate(0.62, 7.35, 0), c: [0.36, 0.38, 0.4], gloss: 0.5 },
      ...[-0.36, -0.12, 0.12, 0.36].map((y): Part => ({ g: new T.CylinderGeometry(0.43, 0.43, 0.03, 14).translate(0.62, 7.35 + y, 0), c: [0.3, 0.32, 0.34], gloss: 0.5 })),
      ...[-0.18, 0, 0.18].map((z): Part => ({ g: new T.CylinderGeometry(0.03, 0.06, 0.26, 7).translate(0.62, 8.05, z), c: CLAY, gloss: 0.8 })),
    );
  return out;
}

/** Saigon's power lines, on `poles` along the avenue (side, position) wherever there is no landmark. */
export function buildWires(scene: T.Scene, uni: Uni, thing: T.ShaderMaterial, poles: { s: number; z: number }[]) {
  // Never thinner than a pixel: further off a cable gets see-through instead, or it would sparkle.
  const wire = new T.ShaderMaterial({
    uniforms: uni,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float aR;${COPY}varying vec3 vW;varying vec3 vN;varying float vA;
void main(){vN=turned(normal);vW=placed(position);float r=max(aR,length(vW-cameraPosition)*.0008);vW+=vN*(r-aR);vA=aR/r;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: `varying vec3 vW;varying vec3 vN;varying float vA;${HAZE}${STREET}
void main(){gl_FragColor=vec4(haze(vec3(.012,.011,.016)+street(vW,normalize(vN))*.1,vW),vA);}`,
  });
  const copy = (l: { s: number; z: number }): Copy => ({ at: [l.s * 12.6, 0, l.z], turn: l.s > 0 ? 0 : Math.PI });
  const spans = poles.filter((l) => !nearGate(l.z, l.z - SPAN)), masts = poles.filter((l) => !nearGate(l.z, l.z));
  const make = (g: T.BufferGeometry, m: T.Material, at: Copy[], reach: number, rear = true) => {
    const w = new Row(g, m, at, reach);
    scene.add(shines(w.mesh, rear));
    return w;
  };
  // On the left the span is turned round, so it starts from the pole at its far end.
  const hang = spans.map((l) => (l.s > 0 ? copy(l) : copy({ s: l.s, z: l.z - SPAN })));
  return [
    make(vehicle(mast(false)), thing, masts.filter((_, i) => i % 5 !== 2).map(copy), 330),
    make(vehicle(mast(true)), thing, masts.filter((_, i) => i % 5 === 2).map(copy), 330),
    make(span(false), wire, hang, 330),
    make(span(true), wire, hang, 120),
    make(drops(), wire, masts.map(copy), 120),
  ];
}
