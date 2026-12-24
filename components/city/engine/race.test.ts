import { describe, expect, it } from 'vitest';
import { CPS } from '../data';
import { drive, laneLimit, mkRng, type Bike } from './pure';
import { boosting, clock, FINISH, lead, newRace, SIZE, START, stepRace, type Race, type RaceEvent } from './race';

type Hands = { turn: number; boost: boolean };
const DT = 1 / 60;

/** Plays one race with `think` at the controls and returns how it went. */
function play(think: (r: Race, b: Bike) => Hands) {
  const r = newRace(), b: Bike = { x: -2.75, y: 1.35, z: START, v: 0, st: 0 };
  /** How far down the course (0..1) the rider first led after the start. */
  let ledAt = 1;
  for (let i = 0; i < 90 / DT && r.phase !== 'won' && r.phase !== 'lost'; i++) {
    const h = r.phase === 'run' ? think(r, b) : { turn: 0, boost: false }, boost = boosting(r, h.boost), z0 = b.z;
    drive(b, DT, { thr: r.phase === 'run' ? 1 : 0, brk: 0, turn: h.turn, boost });
    stepRace(r, b, z0, DT, boost);
    if (ledAt === 1 && r.phase === 'run' && lead(r, b) > 0) ledAt = (START - b.z) / (START - FINISH);
  }
  return { r, margin: lead(r, b), ledAt };
}

type Skill = { ahead: number; lag: number; pads: number; graze: number; shaky: number; seed: number };
/** A driver who looks `ahead` seconds down the road, reacts `lag` seconds late and is a bit shaky. */
function driver({ ahead, lag, pads, graze, shaky, seed }: Skill) {
  const rnd = mkRng(seed), queue: number[] = [];
  let next = 0, aim = 0;
  return (r: Race, b: Bike): Hands => {
    if (r.t >= next) {
      next = r.t + 0.1;
      let score = -1e9, best = 0;
      const lim = laneLimit(false, b.z - b.v * 0.3) - 0.3;
      for (let x = -lim; x <= lim; x += 0.5) {
        let s = -Math.abs(x - b.x) * 0.35;
        for (const c of r.cars) {
          const d = b.z - c.z, t = d / Math.max(20, b.v - 22);
          if (c.done || d < -SIZE[c.kind][1] - 2 || t > ahead) continue;
          const gap = Math.abs(x - c.x) - SIZE[c.kind][0] - 0.5;
          if (gap < 0.5) s -= 60 * (1.2 - t / ahead);
          else if (gap < 1.1) s += graze;
        }
        for (const f of r.fires) {
          const d = b.z - f.z;
          if (d > -4 && d < b.v * ahead && Math.abs(x - f.x) < 4.1) s -= 40;
        }
        for (const p of r.pads) if (!p.used && b.z > p.z && b.z - p.z < b.v * ahead * 1.2 && Math.abs(x - p.x) < 1.8) s += pads;
        if (s > score) [best, score] = [x, s];
      }
      queue.push(best + (rnd() - 0.5) * 2 * shaky);
      if (queue.length > lag / 0.1) aim = queue.shift()!;
    }
    const e = aim - b.x - b.st * 1.1;
    return { turn: Math.abs(e) < 0.4 ? 0 : Math.sign(e), boost: true };
  };
}
const NOVICE = { ahead: 0.7, lag: 0.3, pads: 0, graze: 0, shaky: 1.2 }, AVERAGE = { ahead: 1.1, lag: 0.2, pads: 4, graze: 0, shaky: 0.8 }, EXPERT = { ahead: 1.4, lag: 0.1, pads: 14, graze: 1, shaky: 0.2 };
const many = (s: Omit<Skill, 'seed'>) => Array.from({ length: 24 }, (_, seed) => play(driver({ ...s, seed: seed + 1 })));

const wins = (ps: ReturnType<typeof play>[]) => ps.filter((p) => p.r.phase === 'won').length;
const mean = (ps: ReturnType<typeof play>[]) => ps.reduce((a, p) => a + p.r.t, 0) / ps.length;

describe('the course', () => {
  it('is the same every time, so it can be learned', () => {
    expect(newRace()).toEqual(newRace());
  });

  it('always leaves a way through the traffic, wide enough for the bike', () => {
    const { cars } = newRace();
    for (const c of cars) {
      const row = cars.filter((o) => Math.abs(o.z0 - c.z0) < 26);
      const free = [-8.25, -2.75, 2.75, 8.25].filter((x) => row.every((o) => Math.abs(o.x - x) - SIZE[o.kind][0] > 1.4));
      expect(free.length).toBeGreaterThan(0);
    }
  });

  it('keeps rolling traffic out of the gates', () => {
    for (const c of newRace().cars) for (const cp of CPS) expect(c.z0 > cp.z ? c.z0 - 120 - cp.z : cp.z - c.z0).toBeGreaterThan(20);
  });
});

describe('the race', () => {
  it('cannot be won by holding throttle and boost: you have to steer', () => {
    for (const boost of [false, true]) expect(play(() => ({ turn: 0, boost })).r.phase).toBe('lost');
  });

  it('rewards skill: beginners lose more than they win, good riders win, better riders are faster', () => {
    const [n, a, e] = [NOVICE, AVERAGE, EXPERT].map(many);
    expect(wins(n)).toBeGreaterThan(0);
    expect(wins(n)).toBeLessThan(12);
    expect(wins(a)).toBeGreaterThan(18);
    expect(wins(e)).toBe(24);
    expect(mean(e)).toBeLessThan(mean(a));
    expect(mean(a)).toBeLessThan(mean(n) - 1.5);
  }, 20_000);

  it('stays close: the dragon leads most of the way and is caught near the end', () => {
    for (const p of [...many(AVERAGE), ...many(EXPERT)]) {
      expect(p.ledAt).toBeGreaterThan(0.45);
      expect(Math.abs(p.margin)).toBeLessThan(110);
    }
  }, 20_000);

  it('counts down 3, 2, 1, go, with the dragon waiting ahead', () => {
    const r = newRace(), b: Bike = { x: -2.75, y: 1.35, z: START, v: 0, st: 0 }, log: RaceEvent[] = [];
    while (r.phase === 'count') log.push(...stepRace(r, b, b.z, DT, false));
    expect(log).toEqual(['count', 'count', 'count', 'go']);
    expect([r.t, r.dz]).toEqual([0, newRace().dz]);
    expect(lead(r, b)).toBeLessThan(-40);
  });

  it('times every gate, ends at the last one, and gives the same time at any frame rate', () => {
    const ride = (dt: number) => {
      const r: Race = { ...newRace(), phase: 'run', cars: [], pads: [], fireIn: 1e9 }, b: Bike = { x: 0, y: 1.35, z: START, v: 0, st: 0 };
      while (r.phase === 'run') {
        const z0 = b.z;
        drive(b, dt, { thr: 1, brk: 0, turn: 0, boost: false });
        stepRace(r, b, z0, dt, false);
      }
      return r;
    };
    const r = ride(1 / 144);
    expect(r.splits).toHaveLength(CPS.length);
    expect([...r.splits].sort((x, y) => x - y)).toEqual(r.splits);
    expect(r.t).toBe(r.splits[4]);
    for (const dt of [1 / 60, 1 / 30, 1 / 20]) expect(ride(dt).t).toBeCloseTo(r.t, 0);
  });
});

describe('on the road', () => {
  /** A running race with only the given things on the road, and a bike at z=0. */
  const setup = (p: Partial<Race>, v = 140): [Race, Bike] => [{ ...newRace(), phase: 'run', cars: [], pads: [], fires: [], fireIn: 1e9, energy: 50, ...p }, { x: 2.75, y: 1.35, z: 0, v, st: 0 }];
  const car = (x: number, z: number): Race['cars'][number] => ({ kind: 'taxi', x, z, z0: z, on: false, done: false });
  const step = (r: Race, b: Bike, dt: number, boost = false) => {
    const z0 = b.z;
    b.z -= b.v * dt;
    return stepRace(r, b, z0, dt, boost);
  };

  it('a hit costs speed, energy and a moment of safety, even when one slow frame jumps past the car', () => {
    const [r, b] = setup({ cars: [car(2.75, -4)] });
    expect(step(r, b, 0.05)).toEqual(['hit']);
    expect(b.v).toBeLessThan(65);
    expect(Math.abs(b.x - 2.75)).toBeGreaterThan(SIZE.taxi[0]);
    expect(r.energy).toBeLessThan(45);
    r.cars.push(car(b.x, b.z - 3));
    expect(step(r, b, 0.05)).toEqual([]);
  });

  it('never knocks the bike off the road', () => {
    for (const x of [-8.7, 8.7]) {
      const [r, b] = setup({ cars: [car(x, -4)] });
      b.x = x * 1.02;
      expect(step(r, b, 0.05)).toEqual(['hit']);
      expect(Math.abs(b.x)).toBeLessThan(9.3);
    }
  });

  it('getting past a car with a hair to spare fills the tank, a wide berth does not', () => {
    for (const [x, ev] of [[4.9, ['near']], [8, []]] as [number, RaceEvent[]][]) {
      const [r, b] = setup({ cars: [car(x, -3)] });
      expect(step(r, b, 0.05).concat(step(r, b, 0.05))).toEqual(ev);
      expect(r.energy > 55).toBe(ev.length > 0);
    }
  });

  it('a boost gate works once: speed and energy', () => {
    const [r, b] = setup({ pads: [{ x: 2.75, z: -3, used: false }] }, 90);
    expect(step(r, b, 0.05)).toEqual(['pad']);
    expect(b.v).toBe(124);
    expect(r.energy).toBeGreaterThan(70);
    expect(step(r, b, 0.05)).toEqual([]);
  });

  it('dragon fire warns first, burns whoever rides into it, and rewards a close dodge', () => {
    const fire = (x: number, t: number) => ({ n: 0, x, z: -4, t, done: false });
    const run = (x: number, t: number) => {
      const [r, b] = setup({ fires: [fire(x, t)] });
      return step(r, b, 0.05).concat(step(r, b, 0.05));
    };
    expect(run(2.75, 0.5)).toEqual(['burn']);
    expect(run(-2.5, 0.5)).toEqual(['dodge']);
    expect(run(-9, 0.5)).toEqual([]);
    expect(run(2.75, -0.5)).toEqual([]);
  });

  it('an empty tank cuts the boost until some energy is back', () => {
    const [r, b] = setup({ energy: 2 }, 0);
    let on = 0, cuts = 0;
    for (let i = 0; i < 240; i++) {
      const was = boosting(r, true);
      step(r, b, DT, was);
      if (was) on++;
      if (was && !boosting(r, true)) cuts++;
    }
    expect(on).toBeGreaterThan(20);
    expect(on).toBeLessThan(60);
    expect(cuts).toBe(2);
  });
});

describe('clock', () => {
  it('reads m:ss.cc', () => {
    expect([0, 9.5, 21.957, 60, 83.999].map(clock)).toEqual(['0:00.00', '0:09.50', '0:21.95', '1:00.00', '1:23.99']);
  });
});
