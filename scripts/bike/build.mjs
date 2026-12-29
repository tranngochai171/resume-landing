#!/usr/bin/env node
// Builds the bike the rider sits on and the gloves on its grips: Blender puts them together and bakes their pictures (bike.py
// and glove.py, the tools are in scripts/blender/kit.py), and this packs it all into public/models/bike* and glove*.
// Run with: pnpm build:bike
// Needs Blender 5 on the PATH, or BLENDER=<path to it>. `pnpm build:bike bike.blend` keeps the bike to open in Blender.
import fs from 'node:fs';
import path from 'node:path';
import { build } from '../blender/pack.mjs';
import { hand } from './hand.mjs';

await build(
  'scripts/bike/bike.py',
  { bike: { scale: 2.4, colour: 2048, rest: 1024, glow: 1024 }, glove: { scale: 0.2, colour: 1024, rest: 512, glow: 512, bumps: 1024 } },
  async (dir) => fs.writeFileSync(path.join(dir, 'hand.json'), JSON.stringify(await hand())),
);
