// Where the people come from: Microsoft Rocketbox (MIT) and, for the rider's hands, Godot XR Tools (CC0), always the same
// state of them. Their licences are in public/models/LICENSES.md.
import fs from 'node:fs';
import path from 'node:path';

const ROCKETBOX = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets';
const HANDS = 'https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6c6189bdfcdf855052ef1aeb9f3e0ec4c7a7eb60/addons/godot-xr-tools/hands';
const CACHE = path.resolve('node_modules/.cache/people');

/** A file of one of the libraries, fetched once. */
async function get(from, at) {
  const file = path.join(CACHE, path.basename(at));
  if (!fs.existsSync(file)) {
    const r = await fetch(`${from}/${at}`);
    if (!r.ok) throw new Error(`${at}: ${r.status}`);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(`${file}.part`, Buffer.from(await r.arrayBuffer()));
    fs.renameSync(`${file}.part`, file);
  }
  return file;
}

const IDS = {
  Female_Adult_01: 'f001', Female_Adult_03: 'f003', Female_Adult_11: 'f011', Female_Adult_17: 'f006', Sports_Female_02: 'f013',
  Male_Adult_01: 'm002', Male_Adult_09: 'm017', Male_Adult_10: 'm024', Male_Adult_16: 'm019', Business_Male_02: 'm008', Business_Male_06: 'm025',
  Security_Female_01: 'f170',
};
const home = (name) => `Avatars/${name.includes('Adult') ? 'Adults' : 'Professions'}/${name}`;

export const avatar = (name) => get(ROCKETBOX, `${home(name)}/Export/${name}.fbx`);
export const picture = (name, part, of = 'color') => get(ROCKETBOX, `${home(name)}/Textures/${IDS[name]}_${part}_${of}.tga`);
/** `moving`: a recording that covers ground. */
export const recording = (name, moving) => get(ROCKETBOX, `Animations/all_animations_max_motextr_${moving ? 'xy' : 'static'}/${name}.max.fbx`);
export const glove = (file) => get(HANDS, file);
