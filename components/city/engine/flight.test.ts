import { describe, expect, it } from 'vitest';
import { avenue, BODY, DS, homePath, pathAt, pathAtZ, poseSpine, racePath, skyPath, SPINE, type Path } from './flight';

const at = (p: Path, s: number) => {
  const o = [0, 0, 0];
  pathAt(p, p.p, s, o);
  return o;
};
const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pose = (p: Path, s: number, wave: number, amp: number) => {
  const P = new Float32Array(SPINE * 3), S = new Float32Array(SPINE * 3);
  poseSpine(p, s, wave, amp, P, S);
  return { P, S, pt: (j: number) => P.subarray(j * 3, j * 3 + 3), sd: (j: number) => S.subarray(j * 3, j * 3 + 3) };
};

describe('paths', () => {
  it('move at an even speed', () => {
    for (const p of [skyPath(), homePath(), racePath()])
      for (let s = 200; s < 1800; s += 7) {
        const d = dist(at(p, s), at(p, s + 1));
        expect(d).toBeGreaterThan(0.93);
        expect(d).toBeLessThan(1.05);
      }
  });

  it('loop without a jump', () => {
    for (const p of [skyPath(), homePath()]) {
      expect(p.loopLen).toBeGreaterThan(BODY + 60); // the head never bites the tail
      const end = p.loopAt + p.loopLen;
      expect(dist(at(p, end - 0.01), at(p, end + 0.01))).toBeLessThan(0.1);
      expect(dist(at(p, end + 40), at(p, end + 40 + 5 * p.loopLen))).toBeLessThan(0.1);
    }
  });

  it('stay above the lantern lines and inside the avenue on the way down', () => {
    for (let z = 560; z > -2260; z -= 5) {
      const [x, y] = avenue(z);
      expect(Math.abs(x)).toBeLessThan(10);
      expect(y).toBeGreaterThan(20);
    }
  });

  it('clear every gate and pass under the hero billboard', () => {
    expect(avenue(-250)[1]).toBeGreaterThan(41);
    expect(avenue(-750)[1]).toBeGreaterThan(35);
    expect(avenue(-1250)[1]).toBeGreaterThan(46);
    expect(avenue(-2250)[1]).toBeGreaterThan(60);
    expect(avenue(-40)[1]).toBeLessThan(26);
  });

  it('find the arc length for a place on the avenue', () => {
    const p = racePath();
    expect(at(p, pathAtZ(p, -900))[2]).toBeCloseTo(-900, -1);
  });
});

describe('body', () => {
  it('follows the head: every point passes where the neck was', () => {
    const p = homePath(), now = pose(p, 700, 0, 0), before = pose(p, 700 - 10 * DS, 0, 0);
    expect(dist(now.pt(11), before.pt(1))).toBeLessThan(0.01);
  });

  it('keeps its length while the wave runs through it', () => {
    const p = homePath();
    for (let w = 0; w < 6; w += 0.7) {
      const b = pose(p, p.loopAt + 60, w, 3);
      let len = 0;
      for (let j = 2; j < SPINE; j++) len += dist(b.pt(j), b.pt(j - 1));
      const rest = (SPINE - 2) * DS;
      expect(len / rest).toBeGreaterThan(0.95);
      expect(len / rest).toBeLessThan(1.12);
    }
  });

  it('never twists: neighbouring side vectors agree, even through the upright loops', () => {
    for (const p of [skyPath(), homePath(), racePath()])
      for (let s = 180; s < 2600; s += 23) {
        const b = pose(p, s, 0, 0);
        for (let j = 1; j < SPINE; j++) {
          const a = b.sd(j - 1), c = b.sd(j);
          expect(a[0] * c[0] + a[1] * c[1] + a[2] * c[2]).toBeGreaterThan(0.9);
        }
      }
  });

  it('flies back up on straight stretches', () => {
    const p = racePath(), b = pose(p, pathAtZ(p, -1000), 0, 0);
    // side x forward points up: forward is -z here, so the side points to -x.
    expect(b.sd(1)[0]).toBeLessThan(-0.8);
  });
});
