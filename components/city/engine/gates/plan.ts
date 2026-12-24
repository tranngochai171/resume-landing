import { CPS, type SectorId } from '../../data';

/**
 * Open ground around a landmark, where no houses stand: how far it reaches in front of the gate and behind it.
 * Kept as small as the landmark allows, the street is meant to be packed; along Cầu Rồng the houses stay.
 */
const SQUARE: Partial<Record<SectorId, [number, number]>> = { about: [44, 8], work: [30, 10], ledger: [30, 12], contact: [36, 12] };

const DRAGON = CPS[3];

/** The same as avenue positions: from (nearer to the start) and to. */
export const OPEN = CPS.flatMap((c) => {
  const s = SQUARE[c.id];
  return s ? [{ from: c.z + s[0], to: c.z - s[1] }] : [];
});

/** Along Cầu Rồng the dragon takes the place of the street lamps on the left. */
export const isLamp = (side: number, z: number) => !onSquare({ x: 12.6, z, w: 1, d: 1 }) && !(side < 0 && z < DRAGON.z + 14 && z > DRAGON.z - 214);

/** Whether a building of width w and depth d at x, z would stand on a landmark's open ground. */
export const onSquare = (b: { x: number; z: number; w: number; d: number }) => OPEN.some((o) => Math.abs(b.x) - b.w / 2 < 50 && b.z - b.d / 2 < o.from && b.z + b.d / 2 > o.to);

/** Whether anything hanging along the avenue between z0 and z1 would be in the way of a landmark. */
export const nearGate = (z0: number, z1: number) => CPS.some((c) => Math.max(z0, z1) > c.z - (c.id === 'stack' ? 210 : 45) && Math.min(z0, z1) < c.z + (c.id === 'stack' ? 70 : 45));
