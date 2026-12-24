import * as T from 'three';
import { fetchModel, fetchPicture, type Model, type Upload } from './models';

export type ArmMesh = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial[]>;
type Arms = { model: Model<{ sleeves: number }>; picture: ImageBitmap };

/** The arms of whoever rides, or nothing if they do not come. */
export const fetchArms = (): Promise<Arms | null> =>
  Promise.all([fetchModel<{ sleeves: number }>('arms.bin'), fetchPicture('arms.webp', { colorSpaceConversion: 'none' })]).then(
    ([model, picture]) => ({ model, picture }),
    (e) => (console.warn('[city] arms', e), null),
  );

/** Their place on the bike, with nothing to see yet: only gloves and jacket, for their shaders to be compiled. */
export function bareArms(): ArmMesh {
  const cloth = (roughness: number) => new T.MeshStandardMaterial({ map: new T.DataTexture(new Uint8Array(4), 1, 1), normalMap: new T.DataTexture(new Uint8Array(4), 1, 1), roughness });
  return new T.Mesh(new T.PlaneGeometry(0, 0), [cloth(0.75), cloth(0.42)]);
}

/** Puts the hands on the grips (scripts/people/rider.mjs shaped them for the bars in cockpit.ts). */
export async function wearArms(mesh: ArmMesh, { model: { about, list }, picture }: Arms, maxAniso: number, upload: Upload) {
  const map = new T.Texture(picture);
  map.flipY = false;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = maxAniso;
  map.needsUpdate = true;
  // The bumps are the lower half of the same picture.
  const normalMap = map.clone();
  normalMap.offset.y = 0.5;
  normalMap.needsUpdate = true;
  await upload(map);
  for (const m of mesh.material) {
    m.map?.dispose();
    m.normalMap?.dispose();
    Object.assign(m, { map, normalMap });
  }
  const g = new T.BufferGeometry(), index = list(Uint16Array, 'index');
  g.setAttribute('position', new T.BufferAttribute(list(Int16Array, 'position'), 4, true));
  g.setAttribute('normal', new T.BufferAttribute(list(Int8Array, 'normal'), 4, true));
  g.setAttribute('uv', new T.BufferAttribute(list(Uint16Array, 'uv'), 2, true));
  g.setIndex(new T.BufferAttribute(index, 1));
  g.addGroup(0, about.sleeves, 0);
  g.addGroup(about.sleeves, index.length - about.sleeves, 1);
  mesh.geometry.dispose();
  mesh.geometry = g;
}
