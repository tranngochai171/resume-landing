import * as T from 'three';
import { fetchModel, fetchPicture, type Model, type Upload } from './models';

type Range = [first: number, count: number];
type Picture = 'colour' | 'rest' | 'glow' | 'bumps';
/** What moves together is a group; a set is the part of it that is made of one material. */
type About = { scale: number; groups: Record<string, { points: Range; sets: Record<string, Range> }> };
export type Machine<More = unknown> = { model: Model<About & More>; pictures: Partial<Record<Picture, ImageBitmap>> };

/** A machine built in Blender (scripts/blender) with these pictures, or nothing if it does not come. */
export const fetchMachine = <More = unknown>(name: string, pictures: Picture[]): Promise<Machine<More> | null> =>
  Promise.all([fetchModel<About & More>(`${name}.bin`), ...pictures.map((p) => fetchPicture(p === 'colour' ? `${name}.webp` : `${name}-${p}.webp`, { colorSpaceConversion: 'none' }))] as const).then(
    ([model, ...got]) => ({ model, pictures: Object.fromEntries(pictures.map((p, i) => [p, got[i]])) }),
    (e) => (console.warn('[city]', name, e), null),
  );

/** Which slots of the material each picture fills. */
const SLOTS = { colour: ['map'], rest: ['roughnessMap', 'metalnessMap', 'clearcoatMap'], glow: ['emissiveMap'], bumps: ['normalMap'] } as const;

/** Its lacquer, metal, rubber and carbon, all in one material. Nothing is on it yet, but its shader can be compiled. */
export function bareSkin(pictures: Picture[]) {
  const m = new T.MeshPhysicalMaterial({ roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.06, emissive: pictures.includes('glow') ? 0xffffff : 0 });
  for (const p of pictures) for (const slot of SLOTS[p]) m[slot] = new T.DataTexture(new Uint8Array(4), 1, 1);
  return m;
}

/** Puts its pictures on every material it is drawn with: colour and shade; coat, roughness and metal; the light its own lamps throw on it; bumps. */
export async function paintSkin(skins: T.MeshPhysicalMaterial[], { pictures }: Machine, maxAniso: number, upload: Upload) {
  for (const [p, picture] of Object.entries(pictures) as [Picture, ImageBitmap][]) {
    const t = new T.Texture(picture);
    t.flipY = false;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    await upload(t);
    for (const m of skins) {
      for (const slot of SLOTS[p]) {
        m[slot]?.dispose();
        m[slot] = t;
      }
    }
  }
}

/** The shapes of one group by set; they share their corners and are `scale` times smaller than life. */
export function shapes({ model: { about, list } }: Machine, group: string) {
  const { points: [first, count], sets } = about.groups[group];
  const part = (a: Int16Array<ArrayBuffer> | Uint16Array<ArrayBuffer>, n: number) => new T.BufferAttribute(a.slice(first * n, (first + count) * n), n, true);
  const position = part(list(Int16Array, 'position'), 3), normal = part(list(Int16Array, 'normal'), 3), uv = part(list(Uint16Array, 'uv'), 2), index = list(Uint16Array, 'index');
  return Object.fromEntries(
    Object.entries(sets).map(([name, [from, n]]) => {
      const g = new T.BufferGeometry().setIndex(new T.BufferAttribute(index.slice(from, from + n), 1));
      return [name, g.setAttribute('position', position).setAttribute('normal', normal).setAttribute('uv', uv)];
    }),
  );
}
