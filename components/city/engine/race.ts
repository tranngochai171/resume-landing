// Rules of "race the dragon": a sprint from the start line to Chợ Bến Thành. No three, no DOM, so bots can play it in unit tests.
import { CPS } from '../data';
import { laneLimit, mkRng, type Bike } from './pure';

export const START = 150;
export const FINISH = CPS[4].z;
const LANES = [-8.25, -2.75, 2.75, 8.25];

export type CarKind = 'taxi' | 'van' | 'bus';
/** Half width and half length of each vehicle. */
export const SIZE: Record<CarKind, [number, number]> = { taxi: [1.05, 2.4], van: [1.15, 2.9], bus: [1.35, 5.4] };
export type RoadCar = { kind: CarKind; x: number; z: number; z0: number; on: boolean; done: boolean };
export type Pad = { x: number; z: number; used: boolean };
/** The dragon's n-th fire on the road: `t` runs from -WARN (marked) through 0 (lit) to BURN (out). */
export type Blaze = { n: number; x: number; z: number; t: number; done: boolean };

const HALF = 0.5, HALF_LEN = 1.1;
const CAR_V = 22, CAR_ROLL = 120, CAR_SEE = 240;
export const PAD: [number, number] = [2.4, 5];
export const WARN = 0.8, BURN = 2, FIRE_R = 3.3;
/** Boost energy: full tank, use per second, trickle per second, and what pads, near misses and dodged fire give. */
export const TANK = 100;
const USE = 34, TRICKLE = 5;
export const GAIN = { pad: 24, near: 10, dodge: 10 };
/** An empty tank cuts the boost until this much is back. */
const RELIGHT = 14;
/** The dragon's own speed, and the lead it plays for: long at the start so it flies in full view, gone at the finish. */
const DRAGON_V = 105, LEAD = 120;
/** The countdown reads 3 once the start flash has cleared. */
const COUNT = 3.7;
/** Head start of the dragon, so that it takes off in full view. */
const HEAD_START = 62;

export type RaceEvent = 'count' | 'go' | 'pad' | 'near' | 'dodge' | 'hit' | 'burn' | 'split' | 'beaten' | 'win' | 'lose';
export type Race = {
  phase: 'count' | 'run' | 'won' | 'lost';
  /** Seconds left on the countdown, then the race clock. */
  count: number;
  t: number;
  energy: number;
  dry: boolean;
  cars: RoadCar[];
  pads: Pad[];
  fires: Blaze[];
  shots: number;
  fireIn: number;
  /** The dragon's place on the avenue and its speed. */
  dz: number;
  dv: number;
  /** Seconds the bike cannot be hit again. */
  safe: number;
  near: number;
  hits: number;
  /** Clock at each gate passed so far. */
  splits: number[];
};

/** The same course every time, so it can be learned: rows of slow traffic that always leave a way through, and boost pads. */
function course() {
  const rnd = mkRng(2077), cars: RoadCar[] = [], pads: Pad[] = [], kinds: CarKind[] = ['taxi', 'van', 'taxi', 'bus'];
  let free = 1, n = 0;
  CPS.forEach((cp, g) => {
    // Rows start well before a gate: the traffic rolls on by up to CAR_ROLL and must not reach the arches.
    for (let z = (g ? CPS[g - 1].z - 45 : 25); z > cp.z + CAR_ROLL + 32; z -= 66) {
      free = Math.max(0, Math.min(3, free + (rnd() < 0.5 ? -1 : 1) * (rnd() < 0.75 ? 1 : 2)));
      LANES.forEach((x, lane) => {
        if (lane === free || rnd() > 0.34 + 0.05 * g) return;
        const kind = kinds[(rnd() * kinds.length) | 0], z0 = z + (rnd() - 0.5) * 18;
        cars.push({ kind, x: x + (rnd() - 0.5) * 0.9, z: z0, z0, on: false, done: false });
      });
      // Pads sit where the traffic will be by then: now in the open lane, now tucked in behind a car.
      if (n++ % 3 !== 2) pads.push({ x: LANES[rnd() < 0.55 ? free : (rnd() * 4) | 0], z: z - 92, used: false });
    }
  });
  return { cars, pads };
}

export const newRace = (): Race => ({ phase: 'count', count: COUNT, t: 0, energy: 45, dry: false, ...course(), fires: [], shots: 0, fireIn: 3.2, dz: START - HEAD_START, dv: 0, safe: 0, near: 0, hits: 0, splits: [] });

/** Whether the bike boosts this step: key held, throttle open, energy in the tank. */
export const boosting = (r: Race, key: boolean) => key && r.phase === 'run' && !r.dry;

/** Metres the rider is ahead of the dragon (negative: behind). */
export const lead = (r: Race, b: Bike) => r.dz - b.z;

/**
 * One step of the race, after the bike has moved from `z0` to `b.z`. Sweeps the whole way, so nothing is skipped at speed.
 * Changes the bike on hits, burns and pads; returns what happened.
 */
export function stepRace(r: Race, b: Bike, z0: number, dt: number, boost: boolean): RaceEvent[] {
  const ev: RaceEvent[] = [];
  if (r.phase === 'count') {
    const was = Math.ceil(r.count);
    r.count -= dt;
    if (r.count <= 0) {
      r.phase = 'run';
      ev.push('go');
    } else if (Math.ceil(r.count) < was) ev.push('count');
    return ev;
  }
  if (r.phase !== 'run') {
    r.dz -= r.dv * dt;
    return ev;
  }
  r.t += dt;
  r.safe -= dt;
  r.energy = Math.max(0, Math.min(TANK, r.energy + (boost ? -USE : TRICKLE) * dt));
  r.dry = r.energy <= 0 || (r.dry && r.energy < RELIGHT);
  const gain = (k: keyof typeof GAIN) => {
    r.energy = Math.min(TANK, r.energy + GAIN[k]);
    ev.push(k);
  };
  /** Overlap of the stretch just ridden with [z - half, z + half]. */
  const over = (z: number, half: number) => b.z <= z + half && z0 >= z - half;

  for (const c of r.cars) {
    if (c.done) continue;
    if (b.z - c.z < CAR_SEE) c.on = true;
    if (!c.on) continue;
    if (c.z0 - c.z < CAR_ROLL) c.z -= CAR_V * dt;
    const [hw, hl] = SIZE[c.kind], gap = Math.abs(b.x - c.x) - hw - HALF;
    if (gap < 0 && r.safe <= 0 && over(c.z, hl + HALF_LEN)) {
      c.done = true;
      r.hits++;
      r.safe = 1.1;
      r.energy = Math.max(0, r.energy - 10);
      b.v = Math.min(b.v, CAR_V + (b.v - CAR_V) * 0.3);
      // Knocked to the side the bike was already on, or to the other one when that leaves the road.
      const room = hw + HALF + 0.25, lim = laneLimit(false, b.z);
      let side = b.x < c.x ? -1 : 1;
      if (Math.abs(c.x + side * room) > lim) side = -side;
      b.x = c.x + side * room;
      b.st = side * 0.6;
      ev.push('hit');
    } else if (b.z < c.z - hl - HALF_LEN) {
      c.done = true;
      if (gap < 1.5 && r.safe <= 0 && b.v > 60) {
        r.near++;
        gain('near');
      }
    }
  }

  for (const p of r.pads)
    if (!p.used && Math.abs(b.x - p.x) < PAD[0] && over(p.z, PAD[1])) {
      p.used = true;
      b.v = Math.max(b.v, Math.min(152, b.v + 34));
      gain('pad');
    }

  // The dragon marks the spot the rider is heading for, and sets it alight a moment later.
  const gap = lead(r, b);
  r.fireIn -= dt;
  if (r.fireIn <= 0) {
    const z = b.z - Math.max(75, b.v * 1.6);
    const clear = z > FINISH + 70 && Math.abs(gap) < 190 && CPS.every((cp) => z > cp.z + 60 || z < cp.z - 35);
    r.fireIn = clear ? 3.5 - r.t * 0.04 : 0.3;
    if (clear) r.fires.push({ n: r.shots++, x: Math.max(-7.5, Math.min(7.5, b.x)), z, t: -WARN, done: false });
  }
  for (const f of r.fires) {
    f.t += dt;
    if (f.done || f.t < 0 || f.t > BURN) continue;
    const dx = Math.abs(b.x - f.x);
    if (dx < FIRE_R && r.safe <= 0 && over(f.z, FIRE_R * 0.8)) {
      f.done = true;
      r.hits++;
      r.safe = 1;
      r.energy = Math.max(0, r.energy - 14);
      b.v *= 0.55;
      ev.push('burn');
    } else if (b.z < f.z - FIRE_R) {
      f.done = true;
      if (dx < FIRE_R + 3.5 && r.safe <= 0) gain('dodge');
    }
  }
  r.fires = r.fires.filter((f) => f.t < BURN);

  // The dragon: a strong start, then a chase that stays close either way.
  const want = DRAGON_V + Math.max(-24, Math.min(34, (gap + (LEAD * (b.z - FINISH)) / (START - FINISH)) * 0.4));
  r.dv += (want - r.dv) * Math.min(1, dt * 1.1);
  const before = r.dz;
  r.dz -= r.dv * dt;
  const g = r.splits.length;
  if (g < CPS.length && b.z <= CPS[g].z) {
    // Exact to the frame's fraction, so times do not depend on the frame rate.
    r.splits.push(r.t - (dt * (CPS[g].z - b.z)) / Math.max(1e-6, z0 - b.z));
    ev.push('split');
  }
  if (b.z <= FINISH) {
    r.t = r.splits[CPS.length - 1];
    r.phase = before > FINISH ? 'won' : 'lost';
    ev.push(r.phase === 'won' ? 'win' : 'lose');
  } else if (before > FINISH && r.dz <= FINISH) ev.push('beaten');
  return ev;
}

/** Race clock as m:ss.cc */
export function clock(t: number) {
  const c = Math.floor(t * 100 + 1e-6);
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}
