// Runs one of the Blender scripts and packs what it leaves behind for the city (components/city/engine/machine.ts reads it).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { i16, pack, u16 } from '../people/pack.mjs';

const OUT = path.resolve('public/models');

/**
 * Runs `script` in a folder that `before` may put something into. `made`: for every machine it builds, `scale`, half the size of
 * the space its corners are kept in, and how many pixels wide its pictures get (`colour`, `rest`, `glow`, `bumps`).
 */
export async function build(script, made, before = async () => {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blender-'));
  try {
    await before(tmp);
    execFileSync(process.env.BLENDER ?? 'blender', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', tmp, ...process.argv.slice(2, 3)], { stdio: 'inherit' });
    for (const [name, how] of Object.entries(made)) await machine(tmp, name, how);
  } finally {
    fs.rmSync(tmp, { recursive: true });
  }
}

async function machine(tmp, name, { scale, ...pictures }) {
  const { about, groups } = JSON.parse(fs.readFileSync(path.join(tmp, `${name}.json`), 'utf8')), all = { position: [], normal: [], uv: [], index: [] }, where = {};
  for (const [g, { sets, ...lists }] of Object.entries(groups)) {
    if (lists.position.length / 3 > 65535) throw new Error(`${g}: too many points for a list of 16 bit numbers`);
    where[g] = { points: [all.position.length / 3, lists.position.length / 3], sets: Object.fromEntries(Object.entries(sets).map(([k, [from, n]]) => [k, [all.index.length + from, n]])) };
    // One by one: spread into push, this many numbers would not fit on the stack.
    for (const [k, list] of Object.entries(lists)) for (const v of list) all[k].push(v);
  }
  pack(path.join(OUT, `${name}.bin`), { ...about, scale, groups: where }, {
    position: [Int16Array.from(all.position, (v) => i16(v / scale, 15)), 3],
    normal: [Int16Array.from(all.normal, (v) => i16(v, 11)), 3],
    uv: [Uint16Array.from(all.uv, (v) => u16(v, 13)), 2],
    index: [Uint16Array.from(all.index), 3],
  });
  const files = [`${name}.bin`];
  for (const [what, w] of Object.entries(pictures)) {
    const file = what === 'colour' ? `${name}.webp` : `${name}-${what}.webp`;
    let px = sharp(path.join(tmp, `${name}-${what}.png`)).removeAlpha().resize(w);
    // Places in the pictures are counted from the top, so what rises towards the top there falls.
    if (what === 'bumps') px = px.linear([1, -1, 1], [0, 255, 0]);
    await px.webp({ quality: 82, effort: 6, smartSubsample: true }).toFile(path.join(OUT, file));
    files.push(file);
  }
  for (const f of files) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
}
