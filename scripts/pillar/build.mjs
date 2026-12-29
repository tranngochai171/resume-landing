#!/usr/bin/env node
// Builds the carved pillars of Khuê Văn Các: Blender models and lights one face of a pillar (pillar.py, the carving itself is
// in carving.py), and this packs it into public/models/pillar.bin and pillar.webp. Run with: pnpm build:pillar
// Needs Blender 5 on the PATH, or BLENDER=<path to it>. `pnpm build:pillar face.blend` keeps the model to open in Blender.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { i16, i8, pack, u16 } from '../people/pack.mjs';

const OUT = path.resolve('public/models'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pillar-'));
try {
  execFileSync(process.env.BLENDER ?? 'blender', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'scripts/pillar/pillar.py', '--', tmp, ...process.argv.slice(2, 3)], { stdio: 'inherit' });
  const { size, position, normal, uv, index } = JSON.parse(fs.readFileSync(path.join(tmp, 'face.json'), 'utf8'));
  pack(path.join(OUT, 'pillar.bin'), { size }, {
    position: [Int16Array.from(position, (v) => i16(v, 13)), 3],
    normal: [Int8Array.from(normal, i8), 3],
    uv: [Uint16Array.from(uv, (v) => u16(v, 12)), 2],
    index: [Uint16Array.from(index), 3],
  });
  await sharp(path.join(tmp, 'face.png')).removeAlpha().webp({ quality: 80, effort: 6 }).toFile(path.join(OUT, 'pillar.webp'));
  for (const f of ['pillar.bin', 'pillar.webp']) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
} finally {
  fs.rmSync(tmp, { recursive: true });
}
