import * as T from 'three';
import { onSquare } from '../gates/plan';
import { laneLimit, mkRng } from '../pure';
import { vehicle } from '../track';
import type { Uni } from '../world';
import type { Slice } from '../yield';
import type { House } from './houses';
import { HAZE, NOISE, type Glow, type RGB } from './light';
import { shines } from './mirrors';
import { figures, peopleMaterial, STROLL } from './people';
import { parked, riding } from './scooters';
import { board, cart, fruit, parasol, rail, shrub, table, tyres } from './stalls';
import { COPY, Row, twoMakes, type Copy } from './things';

/** The part of the avenue the rider sees while riding. */
const FROM = 300, TO = -3050;

const SHIRTS: RGB[] = [[0.7, 0.68, 0.64], [0.55, 0.08, 0.09], [0.06, 0.18, 0.42], [0.62, 0.42, 0.06], [0.05, 0.32, 0.24], [0.06, 0.06, 0.08], [0.6, 0.3, 0.42], [0.2, 0.34, 0.5]];
const SILK: RGB[] = [[0.78, 0.76, 0.74], [0.75, 0.3, 0.42], [0.3, 0.5, 0.72], [0.72, 0.62, 0.25], [0.5, 0.32, 0.66]];
const PAINTS: RGB[] = [[0.55, 0.03, 0.04], [0.04, 0.12, 0.42], [0.62, 0.62, 0.62], [0.03, 0.03, 0.04], [0.03, 0.3, 0.32], [0.55, 0.32, 0.03], [0.3, 0.3, 0.34]];
const PLASTIC: RGB[] = [[0.62, 0.05, 0.05], [0.05, 0.16, 0.5], [0.05, 0.36, 0.16], [0.62, 0.4, 0.05]];
const NEON: RGB[] = [[1.2, 0.25, 0.7], [0.2, 0.95, 1.2], [1.25, 0.8, 0.25], [0.3, 1.2, 0.6]];

/** Scooters under way along the kerbs: with the rider on the right, towards them on the left. */
export type Traffic = { move: (dt: number, z: number, on: boolean) => void };
const RIDERS = 7, AHEAD = 300, BEHIND = 70;
/** How far from the middle of the road they ride: along the kerb, out of the rider's way, and with everybody else through the narrow arches. */
export const kerbLane = (z: number) => {
  const l = laneLimit(false, z);
  return l + 0.3 + Math.max(0, l - 7) * 0.35;
};

/** Fills the pavements in front of the houses: parked scooters by the kerb, a lane for walkers, stalls and tables by the shops. */
export async function buildCrowd(scene: T.Scene, uni: Uni, thing: T.ShaderMaterial, glow: Glow, houses: House[], slice: Slice) {
  const r = mkRng(23), pick = <X,>(a: X[]) => a[Math.floor(r() * a.length)];
  const bikes: Copy[] = [], walkers: Copy[] = [], ladies: Copy[] = [], idle: Copy[] = [], sitters: Copy[] = [], carts: Copy[] = [], shades: Copy[] = [], tables: Copy[] = [], crates: Copy[] = [], rails: Copy[] = [], boards: Copy[] = [], stacks: Copy[] = [], shrubs: Copy[] = [], steam: Copy[] = [];
  const free = (x: number, z: number, w = 1) => z < FROM && z > TO && !onSquare({ x, z, w, d: w + 1 });
  for (const b of houses) {
    const { s, z, d } = b, face = (s * Math.PI) / 2, stand = (x: number, off = 0): [number, number, number] => [s * x, 0.3, z + off];
    if (!free(s * 16, z, 6)) continue;
    // Somebody sits at each table, two or three to a table.
    const eat = (off: number, x: number) => {
      const c = pick(PLASTIC);
      tables.push({ at: stand(x, off), turn: 0, c });
      for (const [dx, dz] of [[-0.24, -0.62], [0.24, -0.62], [-0.24, 0.62], [0.24, 0.62]]) if (r() < 0.62) sitters.push({ at: [s * x + dx, 0.3, z + off + dz], turn: dz < 0 ? Math.PI : 0, c: pick(SHIRTS), k: r(), size: [1, 0.96 + r() * 0.08, 1] });
    };
    if (b.sells === 'food' || b.sells === 'cafe') {
      if (r() < 0.75) eat(-d * 0.24, 17.6);
      if (d > 5 && r() < 0.7) eat(d * 0.24, 17.4);
      if (r() < 0.25) eat(r() - 0.5, 15.9);
    }
    if (b.sells === 'food' ? r() < 0.34 : !b.sells && r() < 0.3) {
      const off = (r() - 0.5) * (d - 2), c = pick(PLASTIC);
      carts.push({ at: stand(15.7, off), turn: face, c });
      shades.push({ at: stand(16.1, off + 0.5), c: pick(PLASTIC) });
      steam.push({ at: [s * 15.7, 1.75, z + off + s * -0.55], k: r() });
      idle.push({ at: stand(16.6, off), turn: face, c: pick(SHIRTS), k: r() });
      if (r() < 0.7) idle.push({ at: stand(14.6, off + 0.4), turn: -face, c: pick(SHIRTS), k: r() });
      glow.add('shop', s, z + off, 2, [0.5, 0.33, 0.15]);
    }
    if (b.sells === 'grocery') crates.push({ at: stand(18.1, -d * 0.18), turn: face });
    if (b.sells === 'clothes') rails.push({ at: stand(17.9, d * 0.16), turn: face });
    if (b.sells === 'garage') stacks.push({ at: stand(18.2, d * 0.3), k: r() });
    if (b.sells && r() < 0.3) boards.push({ at: stand(13.9 + r() * 0.3, d * 0.3), turn: 0.15 * s, c: pick(NEON) });
    if (b.sells && r() < 0.35) shrubs.push({ at: stand(18.4, d * 0.42), size: [1, 0.9 + r() * 0.6, 1], turn: r() * 6 });
    if (b.sells && r() < 0.4) idle.push({ at: stand(16.4 + r() * 1.8, (r() - 0.5) * d * 0.7), turn: r() * 6.3, c: pick(SHIRTS), k: r() });
    // A row of scooters by the kerb, clear of the lamp posts.
    if (r() < (b.sells ? 0.62 : 0.35)) {
      const c = 0.45 + r() * 0.35;
      for (let off = -d / 2 + 0.5; off < d / 2 - 0.4; off += 0.72 + r() * 0.2) {
        const post = (((z + off - (s > 0 ? 419 : 400)) % 38) + 38) % 38;
        if (post > 0.8 && post < 37.2 && r() < 0.86) bikes.push({ at: stand(12.55 + r() * 0.12, off), turn: face + c * s + (r() - 0.5) * 0.12, c: pick(PAINTS), k: r() });
      }
    }
  }
  for (const s of [-1, 1])
    for (let z = FROM; z > TO; z -= 5 + r() * 9) {
      const x = s * (13.9 + r() * 1.3);
      if (!free(x, z, STROLL + 4)) continue;
      if (r() < 0.16) ladies.push({ at: [x, 0.3, z], c: pick(SILK), k: r(), size: [0.94, 0.95, 0.94] });
      else walkers.push({ at: [x, 0.3, z], c: pick(SHIRTS), k: r(), size: [1, 0.93 + r() * 0.12, 1] });
    }
  await slice();
  const walk = peopleMaterial(uni, true), still = peopleMaterial(uni, false);
  const rows: Row[] = [];
  const put = (...w: Row[]) => {
    w.forEach((r) => scene.add(shines(r.mesh, true)));
    rows.push(...w);
  };
  const near = (g: T.BufferGeometry, m: T.Material, c: Copy[], reach: number) => put(new Row(g, m, c, reach));
  const fine = figures(7);
  await slice();
  const plain = figures(4);
  put(
    ...twoMakes(fine.walker, plain.walker, walk, walkers, 170, 30),
    ...twoMakes(fine.lady, plain.lady, walk, ladies, 170, 30),
    ...twoMakes(fine.walker, plain.walker, still, idle, 150, 30),
    ...twoMakes(fine.sitter, plain.sitter, still, sitters, 130, 30),
  );
  await slice();
  put(...twoMakes(parked(true), parked(false), thing, bikes, 170, 34));
  await slice();
  // Soft shadows under whatever keeps its place.
  const under = (list: Copy[], w: number, l: number): Copy[] => list.map((c) => ({ at: [c.at[0], 0.312, c.at[2]], turn: c.turn, size: [w, 1, l] }));
  const shadeM = new T.ShaderMaterial({
    uniforms: uni,
    transparent: true,
    depthWrite: false,
    vertexShader: `${COPY}varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*vec4(placed(position),1.);}`,
    fragmentShader: 'varying vec2 vUv;void main(){float r=length(vUv);gl_FragColor=vec4(0.,0.,.01,.72*smoothstep(1.,.25,r));}',
  });
  near(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadeM, [...under(bikes, 0.85, 2.3), ...under(tables, 2, 2.5), ...under(carts, 2.6, 1.6), ...under([...idle, ...sitters], 0.8, 0.8), ...under(crates, 2.6, 1.4), ...under(rails, 2.1, 1), ...under([...boards, ...shrubs, ...stacks], 1, 0.9)], 120);
  for (const [make, list, reach] of [[cart, carts, 190], [parasol, shades, 240], [table, tables, 130], [fruit, crates, 130], [rail, rails, 130], [board, boards, 200], [tyres, stacks, 110], [shrub, shrubs, 130]] as const) {
    near(vehicle(make()), thing, list, reach);
    await slice();
  }
  const steamM = new T.ShaderMaterial({
    uniforms: uni,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float uTime;${COPY}varying vec2 vUv;varying vec3 vW;varying float vK;void main(){vUv=uv;vK=iS.w;vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));vW=placed(vec3(0.))+r*(uv.x-.5)*(.4+uv.y*.9)+vec3(0.,uv.y*1.9,0.);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: `uniform float uTime;varying vec2 vUv;varying vec3 vW;varying float vK;${NOISE}${HAZE}
void main(){vec2 q=vUv;q.x+=(vn(vec2(q.y*2.-uTime*.7,vK*50.))-.5)*.5*q.y;float n=vn(vec2(q.x*4.+vK*30.,q.y*3.-uTime*1.1))*.65+vn(vec2(q.x*9.,q.y*7.-uTime*2.))*.35;
 float a=smoothstep(.5,.1,abs(q.x-.5))*smoothstep(0.,.12,q.y)*smoothstep(1.,.25,q.y)*smoothstep(.3,.8,n)*.34;gl_FragColor=vec4(haze(vec3(.85,.7,.55),vW),a*smoothstep(1.,4.,length(vW-cameraPosition)));}`,
  });
  near(new T.PlaneGeometry(1, 1), steamM, steam, 110);

  // Riders under way: few enough to move by hand every frame.
  const kinds = [riding(false), riding(true)].map((g) => {
    const list: Copy[] = Array.from({ length: RIDERS }, () => ({ at: [0, -50, 0], c: pick(PAINTS) }));
    const w = new Row(g, thing, list, AHEAD);
    scene.add(shines(w.mesh));
    w.all();
    return w;
  });
  const cars = kinds.flatMap((row) => Array.from({ length: RIDERS }, (_, i) => ({ row, i, s: r() < 0.5 ? -1 : 1, z: r() * -(AHEAD + BEHIND), v: 11 + r() * 8, ph: r() * 6 })));
  let t = 0;
  const traffic: Traffic = {
    move(dt, z, on) {
      t += dt;
      kinds.forEach((k) => (k.mesh.visible = on));
      if (!on) return;
      for (const c of cars) {
        c.z -= c.s * c.v * dt;
        // Whoever drops out of sight comes back at the other end of what the rider sees.
        const span = AHEAD + BEHIND, off = (((c.z - z - BEHIND) % span) + span) % span;
        c.z = z + BEHIND - span + off;
        c.row.put(c.i, [c.s * (kerbLane(c.z) + Math.sin(t * 0.9 + c.ph) * 0.06), 0, c.z], c.s > 0 ? 0 : Math.PI);
      }
      kinds.forEach((k) => k.flush());
    },
  };
  return { rows, traffic };
}
