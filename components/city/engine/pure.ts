// Math-only helpers of the Neon City engine (no three, no DOM) so they can be unit tested.
import { CPS, INTRO_LOG, type Sector } from '../data';

/** mulberry32: the design's seeded RNG. Same seed, same city. */
export function mkRng(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mouse-look dead zone: ignore the middle quarter of the screen, rescale the rest to 0..1. */
export const deadzone = (v: number) => (Math.abs(v) < 0.25 ? 0 : (v - Math.sign(v) * 0.25) / 0.75);

/** Loader percent for flyover progress `u` (reads 100 at 90% of the path). */
export const introPct = (u: number) => Math.min(100, Math.floor((u / 0.9) * 100));

export const introStatus = (pct: number) =>
  pct < 50 ? 'RENDERING NEON CITY' : pct < 90 ? 'DECRYPTING IDENTITY' : 'READY TO RIDE';

/** How many boot-log lines are visible at `pct`. */
export const introLogCount = (pct: number) => INTRO_LOG.filter((l) => pct >= l[0]).length;

/** Dashboard gear 0 (N) to 6 for speed `v`. */
export const gearOf = (v: number) => (v < 0.5 ? 0 : Math.min(6, 1 + Math.floor(v / 18)));

/** Dashboard rev bar 0..1 for speed `v` in gear `gi`. */
export const rpmOf = (v: number, gi: number) =>
  gi === 0 ? 0.08 : gi < 6 ? 0.3 + 0.68 * ((v % 18) / 18) : Math.min(1, 0.55 + (v - 90) / 100);

/** Speed readout: world units per second to the HUD's three-digit km/h. */
export const kmh = (v: number) => String(Math.round(v * 3.1)).padStart(3, '0');

/** Sector whose file is open at avenue position `z` (70 before its gate to 400 past it). */
export const sectorAt = (z: number): Sector | null => CPS.find((cp) => z <= cp.z + 70 && z >= cp.z - 400) ?? null;

/** Arches that narrow the road: where they stand, how far from the centre line a bike still fits, how far behind they end. */
const ARCHES = [[CPS[0].z, 5.4, 7], [CPS[4].z, 6.9, 21]];

/** How far the bike may steer from the centre line at avenue position `z`; the road closes in ahead of Ngọ Môn and Chợ Bến Thành. */
export function laneLimit(air: boolean, z: number) {
  if (air) return 15;
  for (const [at, half, back] of ARCHES) {
    const dz = z - at;
    if (dz > -back && dz < 45) return half + (9.3 - half) * Math.min(1, Math.max(0, (dz - 7) / 38));
  }
  return 9.3;
}

export type Bike = { x: number; y: number; z: number; v: number; st: number };

/** One step of the bike along the road: throttle, brake, drag, steering (`turn` -1..1). `top` is its speed limit without boost. */
export function drive(b: Bike, dt: number, c: { thr: number; brk: number; turn: number; boost: boolean }, top = 90, air = false) {
  const max = top * (c.boost ? 1.55 : 1);
  b.v += c.thr * (c.boost ? 62 : 34) * dt;
  b.v -= c.brk * 72 * dt;
  b.v -= b.v * 0.16 * dt * (c.thr ? 0.35 : 1);
  // Above the limit (boost just ended) speed bleeds off instead of dropping at once.
  b.v = Math.max(-8, b.v > max ? Math.max(max, b.v - 90 * dt) : b.v);
  if (!c.thr && !c.brk && Math.abs(b.v) < 0.3) b.v = 0;
  b.st += (c.turn - b.st) * Math.min(1, dt * (air ? 5 : 8));
  // Steering stops at the edge of the road; a bike outside it (touchdown, an arch closing in) slides back.
  const dx = b.st * (5 + Math.abs(b.v) * 0.2) * dt, lim = laneLimit(air, b.z), r = Math.max(Math.abs(dx), 40 * dt);
  b.x += Math.max(-r, Math.min(r, Math.max(-lim, Math.min(lim, b.x + dx)) - b.x));
  b.z -= b.v * dt;
}

/** How good the picture is: its sharpness (pixel ratio), whether the street is mirrored, and how often that may still be tried. */
export type Quality = { pr: number; shine: boolean; tries: number };

/**
 * One step towards what the frame rate allows. Reflections cost a second look at the street: they come last, once a
 * fully sharp picture leaves frames to spare, they are the first to go, and they stay away after being too much twice.
 */
export function tune(q: Quality, fps: number, prMax: number): Quality {
  if (q.shine && fps < 54) return { ...q, shine: false, tries: q.tries - 1 };
  if (fps < 42) return { ...q, pr: Math.max(0.55, q.pr - 0.15) };
  if (fps <= 57) return q;
  if (q.pr < prMax - 0.01) return { ...q, pr: Math.min(prMax, q.pr + 0.08) };
  return { ...q, shine: q.tries > 0 };
}

/** Rail progress dot position (percent) for avenue position `z`. */
export const railTop = (z: number) => Math.max(0, Math.min(100, ((150 - z) / (150 + 2450)) * 100));
