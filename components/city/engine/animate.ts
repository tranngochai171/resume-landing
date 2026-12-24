import type { Engine } from './engine';
import { animShards } from './shards';
import { placeCraft } from './craft';
import { animAirships } from './airships';
import { animDragon, sendDragon } from './dragon';
import { animTrack } from './track';
import { shines } from './street/mirrors';
import type { Fire } from './world';

/** Throws `n` sparks of the shared fire pool from `p` with velocity `v`, each a bit off by up to `spread`. */
export function spray(F: Fire, n: number, p: T3, v: T3, spread: number, size: number, life: number) {
  while (n-- > 0) {
    const i = F.next, k = i * 3;
    F.next = (F.next + 1) % F.n;
    for (let a = 0; a < 3; a++) {
      F.pos[k + a] = p[a] + (Math.random() - 0.5) * 0.6;
      F.vel[k + a] = v[a] + (Math.random() - 0.5) * spread;
    }
    F.life[i] = 0;
    F.max[i] = life * (0.7 + Math.random() * 0.6);
    F.sz[i] = size * (0.6 + Math.random() * 0.8);
  }
}
type T3 = [number, number, number];

/** Per-frame life of the city: lens, rain, searchlights and airships, sky traffic, gate holograms, the dragon's fire, Bến Thành clocks. */
export function animateWorld(e: Engine, dt: number, t: number) {
  const c = e.cam, W = e.w, ride = e.S.phase === 'ride';
  W.sky.position.copy(c.position);
  for (const r of W.rows) r.move(c.position.z, W.mirrors.on ? 120 : 20);
  // A race brings its own traffic.
  W.traffic.move(dt, c.position.z, !e.race);
  animAirships(e.airships, t);
  animShards(e.shards, dt, t);
  if (e.post) {
    const L = e.post.lens.uniforms, tg = ride ? Math.max(0, Math.min(1, (Math.abs(e.bike.v) - 45) / 100)) : 0;
    L.uSpeed.value += (tg - L.uSpeed.value) * Math.min(1, dt * 3);
    L.uTime.value = t;
  }
  const ru = W.rain.material.uniforms;
  ru.uTime.value = t;
  ru.uCam.value.copy(c.position);
  ru.uSp.value = ride ? e.bike.v : 30;
  const su = W.streaks.material.uniforms, rush = ride ? Math.max(0, Math.min(1, (e.bike.v - 70) / 65)) : 0;
  su.uCam.value.copy(c.position);
  su.uLen.value = 2 + rush * 9;
  su.uA.value += (rush * 0.5 - su.uA.value) * Math.min(1, dt * 5);
  W.streaks.visible = su.uA.value > 0.01;

  // Sky traffic wraps around the camera and climbs over the gates.
  const m = e.m4, cz = c.position.z;
  W.sp.forEach((s, i) => {
    s.z += s.v * dt;
    if (s.z < cz - 1900) s.z += 2300;
    if (s.z > cz + 400) s.z -= 2300;
    let y = s.y + Math.sin(t * 0.8 + s.ph) * 0.4;
    const d = Math.sign(s.v);
    if (Math.abs(s.x) < 36)
      for (const zc of W.clearZ) {
        if (y >= zc.y) continue;
        const ds = Math.max(0, s.z - zc.z0, zc.z1 - s.z);
        if (ds < 70) {
          const k = 1 - ds / 70;
          y += (zc.y - y) * k * k * (3 - 2 * k);
        }
      }
    s._y = y;
    m.makeTranslation(s.x, y, s.z);
    W.spBody.setMatrixAt(i, m);
    m.makeTranslation(s.x, y, s.z + d * 3.3);
    W.spLight.setMatrixAt(i * 2, m);
    m.makeTranslation(s.x, y + 0.1, s.z - d * 3.3);
    W.spLight.setMatrixAt(i * 2 + 1, m);
  });
  placeCraft(e.craft, W.sp, W.spBody, W.spLight, c.position, t);
  W.spBody.instanceMatrix.needsUpdate = true;
  W.spLight.instanceMatrix.needsUpdate = true;

  W.gates.forEach((g, i) => {
    // Further away the fog swallows it.
    const ahead = cz - g.g.position.z, near = ahead < 260 && ahead > -240;
    g.g.visible = Math.abs(ahead) < 1200;
    if (near !== g.near) shines(g.g, false, (g.near = near));
    g.holo.material.opacity = 0.85 + 0.08 * Math.sin(t * 1.2 + i);
    g.holo.position.y = g.hy + Math.sin(t * 1.2 + i) * 0.35;
    g.scan.material.opacity = 0.3 + 0.12 * Math.sin(t * 1.2 + i);
  });

  // The dragon breathes fire for 3.2s whenever it faces a camera within range (7s cooldown). In a race it spits fireballs instead.
  const D = W.dragon, F = W.fire, hp = D.mouth, R = e.race, DUR = R ? 0.9 : 3.2, want = ride ? 'home' : 'sky';
  if (!R && D.mode !== want) sendDragon(D, want);
  const to = e.v3.copy(c.position).sub(hp), dist = to.length();
  F.cd -= dt;
  if (!R && dist > 14 && dist < 150 && to.dot(D.dir) > dist * 0.6 && F.cd <= 0) {
    F.t = 0;
    F.cd = 7;
    e.audio.sfx('fire');
  }
  F.t += dt;
  const on = F.t < DUR ? Math.sin(Math.min(1, F.t / DUR) * Math.PI) : 0;
  animDragon(D, dt, t, c.position, on, ride ? 0 : Math.max(0, c.position.y - 190));
  if (F.t < DUR) {
    let n = Math.floor(dt * 560 * (0.4 + on) + Math.random());
    while (n-- > 0) {
      const sp = D.v + 34 + Math.random() * 20;
      spray(F, 1, [hp.x, hp.y, hp.z], [D.dir.x * sp, D.dir.y * sp, D.dir.z * sp], 7, 1.35, 1.3);
    }
  }
  if (R) animTrack(W.track, R, dt, t, hp, F);
  let alive = false;
  for (let i = 0; i < F.n; i++) {
    if (F.life[i] >= 1) continue;
    alive = true;
    const k = i * 3;
    F.life[i] = Math.min(1, F.life[i] + dt / F.max[i]);
    F.vel[k] = F.vel[k] * (1 - dt * 0.9) + Math.sin(t * 9 + i) * dt * 7;
    F.vel[k + 1] = F.vel[k + 1] * (1 - dt * 0.9) + 3.5 * dt;
    F.vel[k + 2] *= 1 - dt * 0.6;
    F.pos[k] += F.vel[k] * dt;
    F.pos[k + 1] += F.vel[k + 1] * dt;
    F.pos[k + 2] += F.vel[k + 2] * dt;
  }
  F.pts.visible = alive;
  if (alive) {
    const ga = F.pts.geometry.attributes;
    ga.position.needsUpdate = true;
    ga.aLife.needsUpdate = true;
    ga.aSize.needsUpdate = true;
  }
  F.light.intensity = on * (2.2 + Math.sin(t * 11) * 0.3);
  F.light.position.copy(hp);
  const fe = e.el('fx-fire');
  if (fe) fe.style.opacity = String(on * Math.max(0, 1 - Math.abs(dist - 50) / 150));

  // Bến Thành clock faces show Saigon time (UTC+7).
  const now = new Date(), hr = (now.getUTCHours() + 7) % 12, mn = now.getUTCMinutes() + now.getUTCSeconds() / 60;
  W.clocks.forEach((ck) => {
    ck.h.rotation.z = (-(hr + mn / 60) / 12) * Math.PI * 2;
    ck.m.rotation.z = (-mn / 60) * Math.PI * 2;
  });
}
