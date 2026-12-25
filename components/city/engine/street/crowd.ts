import * as T from 'three';
import { CPS } from '../../data';
import { onSquare } from '../gates/plan';
import { inHall, SELLERS } from '../gates/stalls';
import type { Upload } from '../models';
import { laneLimit, mkRng } from '../pure';
import { vehicle } from '../track';
import type { Uni } from '../world';
import type { Slice } from '../yield';
import type { House } from './houses';
import { HAZE, NOISE, type Glow, type RGB } from './light';
import { shines } from './mirrors';
import { Crowd, ROUND, STROLL, type People, type Person } from './people';
import { parked, ridden } from './scooters';
import { board, cart, fruit, parasol, rail, shrub, table, tyres } from './stalls';
import { COPY, Row, twoMakes, type Copy } from './things';

/** The part of the avenue the rider sees while riding. */
const FROM = 300, TO = -3050;

const SHIRTS: RGB[] = [[0.95, 0.93, 0.9], [0.8, 0.16, 0.18], [0.2, 0.4, 0.78], [0.95, 0.74, 0.25], [0.2, 0.62, 0.5], [0.17, 0.17, 0.21], [0.95, 0.6, 0.72], [0.52, 0.74, 0.95], [0.6, 0.45, 0.76]];
const SILK: RGB[] = [[0.97, 0.95, 0.93], [0.95, 0.5, 0.65], [0.5, 0.72, 0.97], [0.95, 0.82, 0.42], [0.72, 0.55, 0.92], [0.82, 0.14, 0.2]];
const PRINTS: RGB[] = [[0.45, 0.35, 0.75], [0.85, 0.4, 0.55], [0.25, 0.5, 0.7], [0.35, 0.6, 0.5], [0.8, 0.45, 0.3]];
const PAINTS: RGB[] = [[0.55, 0.03, 0.04], [0.04, 0.12, 0.42], [0.62, 0.62, 0.62], [0.03, 0.03, 0.04], [0.03, 0.3, 0.32], [0.55, 0.32, 0.03], [0.3, 0.3, 0.34]];
const PLASTIC: RGB[] = [[0.62, 0.05, 0.05], [0.05, 0.16, 0.5], [0.05, 0.36, 0.16], [0.62, 0.4, 0.05]];
const NEON: RGB[] = [[1.2, 0.25, 0.7], [0.2, 0.95, 1.2], [1.25, 0.8, 0.25], [0.3, 1.2, 0.6]];

/** Scooters under way along the kerbs: with the rider on the right, towards them on the left. */
export type Traffic = { move: (dt: number, z: number, on: boolean) => void };
const RIDERS = 14, AHEAD = 300, BEHIND = 70;
/** How far from the middle of the road they ride: along the kerb, out of the rider's way, and with everybody else through the narrow arches. */
export const kerbLane = (z: number) => {
  const l = laneLimit(false, z);
  return l + 0.3 + Math.max(0, l - 7) * 0.35;
};

/** Who is out tonight, as people.bin names them: women, one in the flowered suit of a street seller, one in áo dài, and men. */
export const WOMEN = ['mai', 'linh', 'ba', 'lan'], MEN = ['nam', 'duc', 'hai', 'long'];

/** Fills the pavements in front of the houses: parked scooters by the kerb, a lane for walkers, stalls and tables by the shops. */
export async function buildCrowd(scene: T.Scene, uni: Uni, thing: T.ShaderMaterial, glow: Glow, houses: House[], slice: Slice) {
  const r = mkRng(23), pick = <X,>(a: X[]) => a[Math.floor(r() * a.length)];
  const bikes: Copy[] = [], carts: Copy[] = [], shades: Copy[] = [], tables: Copy[] = [], crates: Copy[] = [], rails: Copy[] = [], boards: Copy[] = [], stacks: Copy[] = [], shrubs: Copy[] = [], steam: Copy[] = [];
  /** Those who walk, and those who stand or sit. */
  const walkers: Person[] = [], others: Person[] = [];
  const free = (x: number, z: number, w = 1) => z < FROM && z > TO && !onSquare({ x, z, w, d: w + 1 });
  const someone = (who: string, does: string, at: Person['at'], turn = 0): Person => ({
    who,
    does: `${WOMEN.includes(who) ? 'f' : 'm'}.${does}`,
    at,
    turn,
    size: 0.92 + r() * 0.06,
    c: pick(who === 'lan' ? SILK : who === 'ba' ? PRINTS : SHIRTS),
    k: r(),
    hat: who === 'ba' ? r() < 0.8 : who === 'lan' && r() < 0.4,
  });
  const anyone = () => pick([...WOMEN, ...MEN, 'mai', 'linh', 'nam', 'long']), casual = () => pick(['mai', 'linh', ...MEN]);
  for (const b of houses) {
    const { s, z, d } = b, face = (s * Math.PI) / 2, stand = (x: number, off = 0): [number, number, number] => [s * x, 0.3, z + off];
    if (!free(s * 16, z, 6)) continue;
    /** What already stands in front of this house, and how much room it needs. */
    const taken: [x: number, off: number, r: number][] = [];
    // Somebody sits at each table, two or three to a table.
    const eat = (off: number, x: number) => {
      tables.push({ at: stand(x, off), turn: 0, c: pick(PLASTIC) });
      taken.push([x, off, 1.15]);
      for (const [dx, dz] of [[-0.24, -0.62], [0.24, -0.62], [-0.24, 0.62], [0.24, 0.62]]) if (r() < 0.62) others.push(someone(casual(), 'eat', [s * x + dx, 0.3, z + off + dz], dz < 0 ? Math.PI : 0));
    };
    if (b.sells === 'food' || b.sells === 'cafe') {
      if (r() < 0.75) eat(-d * 0.24, 17.6);
      if (d > 5 && r() < 0.7) eat(d * 0.24, 17.4);
    }
    if (b.sells === 'food' ? r() < 0.34 : !b.sells && r() < 0.3) {
      const off = (r() - 0.5) * (d - 2), c = pick(PLASTIC);
      carts.push({ at: stand(15.9, off), turn: face, c });
      shades.push({ at: stand(16.2, off + 0.5), c: pick(PLASTIC) });
      steam.push({ at: [s * 15.9, 1.75, z + off + s * -0.55], k: r() });
      others.push(someone(pick(['ba', 'ba', 'hai', 'long']), 'work', stand(16.72, off), face));
      if (r() < 0.7) others.push(someone(anyone(), pick(['idle', 'talk']), stand(15.12, off + 0.4), -face));
      taken.push([15.9, off, 1.2]);
      glow.add('shop', s, z + off, 2, [0.5, 0.33, 0.15]);
    } else if ((b.sells === 'food' || b.sells === 'cafe') && r() < 0.3) eat(r() - 0.5, 15.9);
    if (b.sells === 'grocery') {
      crates.push({ at: stand(18.1, -d * 0.18), turn: face });
      taken.push([18.1, -d * 0.18, 1.2]);
    }
    if (b.sells === 'clothes') {
      rails.push({ at: stand(17.9, d * 0.16), turn: face });
      taken.push([17.9, d * 0.16, 1]);
    }
    if (b.sells === 'garage') {
      stacks.push({ at: stand(18.2, d * 0.3), k: r() });
      taken.push([18.2, d * 0.3, 0.6]);
    }
    if (b.sells && r() < 0.3) {
      boards.push({ at: stand(15.5 + r() * 0.2, d * 0.46), turn: 0.15 * s, c: pick(NEON) });
      taken.push([15.6, d * 0.46, 0.5]);
    }
    if (b.sells && r() < 0.35) shrubs.push({ at: stand(18.4, d * 0.42), size: [1, 0.9 + r() * 0.6, 1], turn: r() * 6 });
    // Others chat, wait or look at their phones, wherever there is room.
    for (let tries = b.sells ? 3 : 1, x, off; tries--; ) {
      [x, off] = [15.6 + r() * 2.6, (r() - 0.5) * (d - 1)];
      if (taken.some(([tx, to, w]) => Math.hypot(x - tx, off - to) < w + 0.55)) continue;
      const a = r() * 6.3, does = pick(['talk', 'talk', 'phone', 'idle']);
      taken.push([x, off, 0.6]);
      if (does === 'talk') for (const [side, act] of [[1, 'talk'], [-1, 'idle']] as const) others.push(someone(anyone(), act, stand(x + side * 0.42 * Math.sin(a) * s, off + side * 0.42 * Math.cos(a)), side > 0 ? a : a + Math.PI));
      else others.push(someone(anyone(), does, stand(x, off), face + (r() - 0.5) * 2.4));
    }
    // A row of scooters by the kerb, clear of the lamp posts.
    if (r() < (b.sells ? 0.62 : 0.35)) {
      const c = 0.45 + r() * 0.35;
      for (let off = -d / 2 + 0.5; off < d / 2 - 0.4; off += 0.72 + r() * 0.2) {
        const post = (((z + off - (s > 0 ? 419 : 400)) % 38) + 38) % 38;
        if (post > 0.8 && post < 37.2 && r() < 0.86) bikes.push({ at: stand(12.55 + r() * 0.12, off), turn: face + c * s + (r() - 0.5) * 0.12, c: pick(PAINTS), k: r() });
      }
    }
  }
  // Walkers go round and round between the scooters and the stalls, a few to each round and all at one pace, so nobody walks through anybody.
  for (const s of [-1, 1])
    for (let z = FROM - STROLL; z > TO; z -= STROLL + 3) {
      const x = s * 14.2, k = r();
      if (!free(x, z, STROLL + 3)) continue;
      for (let start = r() * 5; start < ROUND - 3; start += 4 + r() * 11) {
        const two = r() < 0.3 ? 0.26 : 0;
        for (const side of two ? [1, -1] : [1]) {
          const who = anyone();
          walkers.push({ ...someone(who, who === 'lan' || who === 'ba' ? 'stroll' : 'walk', [x + (two ? side * two : (r() - 0.5) * 0.3), 0.3, z]), k, start: start + r() * 0.3 });
        }
      }
    }
  // Those who sell in the market hall.
  const sellers = [-1, 1].flatMap((s) =>
    SELLERS.map(({ who, does, stall, x, z }) => {
      const [across, along] = inHall(s, stall, x, z);
      return someone(who, does, [across, 0, CPS[4].z + along], (s * Math.PI) / 2);
    }),
  );
  await slice();
  const rows: Row[] = [];
  const put = (...w: Row[]) => {
    w.forEach((r) => scene.add(shines(r.mesh, true)));
    rows.push(...w);
  };
  const near = (g: T.BufferGeometry, m: T.Material, c: Copy[], reach: number) => put(new Row(g, m, c, reach));
  put(...twoMakes(parked(true), parked(false), thing, bikes, 170, 34));
  await slice();
  // Soft shadows under whatever keeps its place.
  const under = (list: Pick<Copy, 'at' | 'turn'>[], w: number, l: number): Copy[] => list.map((c) => ({ at: [c.at[0], 0.312, c.at[2]], turn: c.turn, size: [w, 1, l] }));
  const shadeM = new T.ShaderMaterial({
    uniforms: uni,
    transparent: true,
    depthWrite: false,
    vertexShader: `${COPY}varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*vec4(placed(position),1.);}`,
    fragmentShader: 'varying vec2 vUv;void main(){float r=length(vUv);gl_FragColor=vec4(0.,0.,.01,.72*smoothstep(1.,.25,r));}',
  });
  near(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadeM, [...under(bikes, 0.85, 2.3), ...under(tables, 2, 2.5), ...under(carts, 2.6, 1.6), ...under(others, 0.8, 0.8), ...under(crates, 2.6, 1.4), ...under(rails, 2.1, 1), ...under([...boards, ...shrubs, ...stacks], 1, 0.9)], 120);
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

  // Scooters under way and whoever sits on them, few enough to move by hand every frame.
  const riders: Person[] = [], sit = (does: string) => {
    const who = riders.length % 2 ? 'vy' : 'tu';
    return riders.push({ who, does: `${who === 'vy' ? 'f' : 'm'}.${does}`, at: [0, 0, 0], c: pick(SHIRTS), k: r(), hat: r() < 0.5 }) - 1;
  };
  const cars = Array.from({ length: RIDERS }, (_, i) => ({
    bike: { at: [0, 0, 0], turn: 0, c: pick(PAINTS) } as Copy,
    on: i % 2 ? [sit('drive')] : [sit('drive'), sit('behind')],
    s: r() < 0.5 ? -1 : 1,
    z: r() * -(AHEAD + BEHIND),
    v: 11 + r() * 8,
    ph: r() * 6,
  }));
  const bikesOut = new Row(ridden(), thing, cars.map((c) => c.bike), AHEAD), crowd = new Crowd(scene, uni);
  scene.add(shines(bikesOut.mesh));
  bikesOut.show([]);
  let t = 0, people: Awaited<ReturnType<Crowd['fill']>> | undefined;
  const traffic: Traffic = {
    move(dt, z, on) {
      t += dt;
      // No scooter without somebody on it.
      if (!people) return;
      for (const c of cars) {
        c.z -= c.s * c.v * dt;
        // Whoever drops out of sight comes back at the other end of what the rider sees.
        const span = AHEAD + BEHIND, off = (((c.z - z - BEHIND) % span) + span) % span;
        c.z = z + BEHIND - span + off;
        const at: Copy['at'] = [c.s * (kerbLane(c.z) + Math.sin(t * 0.9 + c.ph) * 0.06), 0, c.z], turn = c.s > 0 ? 0 : Math.PI;
        for (const o of [c.bike, ...c.on.map((i) => people!.crew[i])]) Object.assign(o, { at, turn });
      }
      bikesOut.show(on ? cars.map((c) => c.bike) : []);
      people.ride(z, on);
    },
  };
  /** Lets everybody out once they have arrived. */
  const fill = async (p: People, maxAniso: number, upload: Upload) => {
    people = await crowd.fill(p, [...walkers, ...others, ...sellers], riders, maxAniso, upload);
    return people.rows;
  };
  return { rows, traffic, fill };
}
