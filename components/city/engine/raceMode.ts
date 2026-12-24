import { Vector3 } from 'three';
import { CPS, type RaceResult } from '../data';
import type { Engine } from './engine';
import { sendDragon } from './dragon';
import { boosting, clock, FINISH, GAIN, lead, newRace, START, stepRace, TANK, type Race } from './race';
import { railTop, type Bike } from './pure';
import { showShards } from './shards';
import { spray } from './animate';

const STORE = 'topy3d_race';
export type Best = { t: number; splits: number[] };

export function readBest(): Best | null {
  try {
    const b = JSON.parse(localStorage.getItem(STORE) || 'null') as Best | null;
    return b && Number.isFinite(b.t) && Array.isArray(b.splits) && b.splits.length === CPS.length && b.splits.every(Number.isFinite) ? b : null;
  } catch {
    return null;
  }
}

/** Seconds with sign, two decimals: how far ahead (-) or behind (+) of the best run. */
const delta = (d: number) => (d < 0 ? '-' : '+') + Math.abs(d).toFixed(2);

/** Lines the bike and the dragon up on the start line; called again for every new attempt. */
export function startRace(e: Engine) {
  const R = newRace(), D = e.w.dragon, K = e.w.track;
  e.race = R;
  Object.assign(e.bike, { x: -2.75, y: 1.35, z: START, v: 0, st: 0 });
  e.landing = false;
  e.slow = 1;
  e.look = 0;
  e.ckT = 0;
  e.ckOut = 9;
  e.visited.clear();
  D.z = R.dz;
  D.won = null;
  sendDragon(D, 'race');
  D.v = 0;
  K.uWin.value = -1;
  K.g.visible = true;
  showShards(e.shards, false);
  e.audio.setEngine(true);
  e.flash('RACE THE DRAGON // ĐUA VỚI RỒNG');
  e.set({ race: 'count', res: null, mode: 'bike', hold: false, cruise: false, auto: e.S.mobile, section: null, dismissed: null, hints: false });
}

/** Back to the free ride, right where the bike is. */
export function endRace(e: Engine) {
  e.race = null;
  e.slow = 1;
  e.w.track.g.visible = false;
  showShards(e.shards, true);
  e.w.dragon.won = null;
  e.audio.setEngine(e.S.eng);
  e.set({ race: null, res: null });
}

/** What the rider's keys mean in a race: the throttle is always open, so it is all steering, boost and brakes. */
export function raceInput(R: Race, k: Record<string, boolean>, b: Bike) {
  if (R.phase === 'count') return { thr: 0, brk: 0, turn: 0, boost: false };
  const turn = (k.d ? 1 : 0) - (k.a ? 1 : 0);
  if (R.phase === 'run') return { thr: k.s ? 0 : 1, brk: k.s ? 0.8 : 0, turn, boost: boosting(R, !!k.boost) };
  // Past the line: roll out and stop to watch the dragon leave.
  return { thr: 0, brk: b.z < FINISH - 25 && b.v > 0.5 ? Math.min(0.7, 0.1 + b.v / 150) : 0, turn, boost: false };
}

const POP = { good: '#3dffb0', cool: '#00e5ff', gold: '#ffc53d', bad: '#ff4d5e' };

/** Score text that jumps up over the handlebars. */
function pop(e: Engine, text: string, col: string) {
  const el = e.el('race-pop');
  if (!el) return;
  el.textContent = text;
  el.style.color = col;
  el.animate([{ opacity: 0, transform: 'translate(-50%,14px) scale(.8)' }, { opacity: 1, transform: 'translate(-50%,0) scale(1.08)', offset: 0.16 }, { opacity: 1, transform: 'translate(-50%,-4px) scale(1)', offset: 0.6 }, { opacity: 0, transform: 'translate(-50%,-26px) scale(1)' }], { duration: 950, easing: 'ease-out' });
}

function big(e: Engine, text: string, ms: number) {
  const el = e.el('race-count');
  if (!el) return;
  el.textContent = text;
  el.animate([{ opacity: 0, transform: 'scale(2.1)' }, { opacity: 1, transform: 'scale(1)', offset: 0.22 }, { opacity: 1, transform: 'scale(.97)', offset: 0.7 }, { opacity: 0, transform: 'scale(.82)' }], { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
}

function hurt(e: Engine, col: string, shake: number) {
  e.shake = shake;
  const el = e.el('fx-hit');
  if (!el) return;
  el.style.color = col;
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
}

function finish(e: Engine, R: Race, won: boolean) {
  const best = e.best, record = !best || R.t < best.t, D = e.w.dragon;
  if (record) {
    e.best = { t: R.t, splits: R.splits };
    try {
      localStorage.setItem(STORE, JSON.stringify(e.best));
    } catch {}
  }
  e.slow = 0.22;
  if (won) {
    // The pearl leaves the dragon and floats down to the rider.
    e.w.track.uWin.value = 0;
    D.won = new Vector3();
    D.pearl.position.set(e.bike.x, 46, e.bike.z - 120);
  }
  // The gap at the line, as time at the speed of whoever came second.
  const gap = Math.abs(lead(R, e.bike)) / Math.max(40, won ? R.dv : e.bike.v);
  const res: RaceResult = { won, time: clock(R.t), best: clock(record ? R.t : best.t), record, delta: best ? delta(R.t - best.t) : null, gap: gap.toFixed(2), near: R.near, hits: R.hits };
  e.audio.sfx(won ? 'win' : 'lose');
  // The card waits a moment so the finish itself can be seen.
  e.later(() => e.race === R && e.set({ race: won ? 'won' : 'lost', res }), 1500);
}

/** One frame of the race after the bike has moved from `z0`: rules, then what each event looks and sounds like. */
export function raceStep(e: Engine, R: Race, z0: number, dt: number, boost: boolean) {
  const b = e.bike, D = e.w.dragon, F = e.w.fire, sfx = e.audio.sfx.bind(e.audio), shots = R.shots;
  for (const k of stepRace(R, b, z0, dt, boost)) {
    if (k === 'count') {
      big(e, String(Math.ceil(R.count)), 950);
      sfx('count');
    } else if (k === 'go') {
      big(e, 'GO!', 900);
      sfx('go');
      e.set({ race: 'run' });
    } else if (k === 'pad') {
      pop(e, `BOOST +${GAIN.pad}`, POP.good);
      e.kick = 1;
      sfx('pad');
    } else if (k === 'near') {
      pop(e, `NEAR MISS +${GAIN.near}`, POP.cool);
      sfx('near');
    } else if (k === 'dodge') {
      pop(e, `FIRE DODGED +${GAIN.dodge}`, POP.gold);
      sfx('near');
    } else if (k === 'hit') {
      pop(e, 'CRASH', POP.bad);
      hurt(e, 'rgba(255,45,80,.55)', 1);
      spray(F, 46, [b.x, 0.9, b.z - 2.2], [0, 5, -b.v * 0.8], 15, 0.1, 0.55);
      sfx('hit');
    } else if (k === 'burn') {
      pop(e, 'BURNED', POP.bad);
      hurt(e, 'rgba(255,120,20,.6)', 0.7);
      sfx('burn');
    } else if (k === 'split') {
      const i = R.splits.length - 1, el = e.el('race-split'), d = e.best ? R.splits[i] - e.best.splits[i] : null;
      if (el && i < CPS.length - 1) {
        el.textContent = `GATE ${CPS[i].n}  ${clock(R.splits[i])}${d === null ? '' : '  ' + delta(d)}`;
        el.style.color = d === null ? '#fff' : d < 0 ? POP.good : POP.bad;
        el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2400 });
        sfx('split');
      }
    } else if (k === 'beaten') pop(e, 'THE DRAGON IS HOME', POP.gold);
    else finish(e, R, k === 'win');
  }
  // A new fireball: the dragon throws its head at the mark and roars.
  if (R.shots > shots) {
    F.t = 0;
    sfx('fire');
  }
  D.z = R.dz;
  if (D.won) D.won.set(b.x, 7.2, b.z - 21);
  // Once it is lost in the haze it goes home to gate 04.
  if (D.mode === 'race' && R.dz < -3600) sendDragon(D, 'home');
}

/** Race readouts. */
export function raceHud(e: Engine, R: Race) {
  const put = (name: string, text: string) => {
    const el = e.el(name);
    if (el && el.textContent !== text) el.textContent = text;
    return el;
  };
  put('race-clock', clock(R.t));
  const d = Math.round(lead(R, e.bike)), gap = put('race-gap', R.phase === 'count' ? 'DRAGON ON THE LINE' : d < 0 ? `DRAGON ${-d} M AHEAD` : `YOU LEAD BY ${d} M`);
  if (gap) gap.style.color = d < 0 ? POP.gold : POP.good;
  const en = e.el('race-energy');
  if (en) {
    en.style.transform = `scaleX(${(R.energy / TANK).toFixed(3)})`;
    en.dataset.dry = R.dry ? '1' : '';
  }
  const rd = e.el('rail-dragon');
  if (rd) rd.style.top = railTop(R.dz) + '%';
}
