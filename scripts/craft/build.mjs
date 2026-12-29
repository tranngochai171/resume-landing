#!/usr/bin/env node
// Builds the cars of the sky traffic and the airships in Blender (craft.py, the tools are in scripts/blender/kit.py) and packs
// them into public/models/car* and airship*.
// Run with: pnpm build:craft
// Needs Blender 5 on the PATH, or BLENDER=<path to it>. `pnpm build:craft craft.blend` keeps them to open in Blender.
import { build } from '../blender/pack.mjs';

await build('scripts/craft/craft.py', { car: { scale: 4, colour: 1024, rest: 512 }, airship: { scale: 68, colour: 2048, rest: 1024, glow: 1024 } });
