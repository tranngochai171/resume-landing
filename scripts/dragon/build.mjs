#!/usr/bin/env node
// Builds the head and the legs of the dragon: Blender sculpts them (dragon.py, their shape is in shape.py) and bakes the
// sculpture into two pictures for a light mesh, and this packs it all into public/models/dragon*. Run with: pnpm build:dragon
// Needs Blender 5 on the PATH, or BLENDER=<path to it>. `pnpm build:dragon dragon.blend` keeps the sculpture to open in Blender.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { i16, pack, u16 } from '../people/pack.mjs';

/** Half the size of the space the mesh is kept in: the antlers reach furthest. */
const SCALE = 8;
const OUT = path.resolve('public/models'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dragon-'));
try {
  execFileSync(process.env.BLENDER ?? 'blender', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'scripts/dragon/dragon.py', '--', tmp, ...process.argv.slice(2, 3)], { stdio: 'inherit' });
  const { parts, eye } = JSON.parse(fs.readFileSync(path.join(tmp, 'dragon.json'), 'utf8'));
  const position = [], uv = [], index = [], about = { scale: SCALE, eye, parts: {} };
  for (const [name, p] of Object.entries(parts)) {
    about.parts[name] = [position.length / 3, p.position.length / 3, index.length, p.index.length];
    // One by one: spread into push, this many numbers would not fit on the stack.
    for (const v of p.position) position.push(v);
    for (const v of p.uv) uv.push(v);
    for (const v of p.index) index.push(v);
  }
  pack(path.join(OUT, 'dragon.bin'), about, {
    position: [Int16Array.from(position, (v) => i16(v / SCALE, 15)), 3],
    uv: [Uint16Array.from(uv, (v) => u16(v, 13)), 2],
    index: [Uint16Array.from(index), 3],
  });
  for (const [from, to, quality] of [['colour', 'dragon', 78], ['normal', 'dragon-bumps', 74]]) await sharp(path.join(tmp, `${from}.png`)).removeAlpha().resize(1024).webp({ quality, effort: 6, smartSubsample: true }).toFile(path.join(OUT, `${to}.webp`));
  for (const f of ['dragon.bin', 'dragon.webp', 'dragon-bumps.webp']) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
} finally {
  fs.rmSync(tmp, { recursive: true });
}
