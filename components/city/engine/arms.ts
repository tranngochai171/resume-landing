import * as T from 'three';
import { bareSkin, fetchMachine, paintSkin, shapes, type Machine } from './machine';
import { fetchModel, fetchPicture, type Model, type Upload } from './models';

type Hand = { skin: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>; light: T.Mesh };
export type Arms = { all: T.Group; hands: Hand[]; sleeves: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> };
/** `hands`: how the glove, which is made for the left hand, lies on the left grip and, mirrored, on the right one. */
type Clothes = { glove: Machine<{ hands: number[][] }>; sleeves: Model<unknown>; picture: ImageBitmap };

/** The gloves and the jacket of whoever rides, or nothing if they do not come. */
export const fetchArms = (): Promise<Clothes | null> =>
  Promise.all([fetchMachine<{ hands: number[][] }>('glove', ['colour', 'rest', 'glow', 'bumps']), fetchModel('sleeves.bin'), fetchPicture('sleeves.webp', { colorSpaceConversion: 'none' })]).then(
    ([glove, sleeves, picture]) => glove && { glove, sleeves, picture },
    (e) => (console.warn('[city] arms', e), null),
  );

/** Their place on the bike, with nothing to see yet: only gloves and jacket, for their shaders to be compiled. `lights`: of the left and of the right hand. */
export function bareArms(lights: T.Material[]): Arms {
  const none = () => new T.PlaneGeometry(0, 0), blank = () => new T.DataTexture(new Uint8Array(4), 1, 1), all = new T.Group();
  const hands = lights.map((l) => ({ skin: new T.Mesh(none(), bareSkin(['colour', 'rest', 'glow', 'bumps'])), light: new T.Mesh(none(), l) }));
  const sleeves = new T.Mesh(none(), new T.MeshStandardMaterial({ map: blank(), normalMap: blank(), roughness: 0.42 }));
  all.add(sleeves, ...hands.flatMap((h) => [h.skin, h.light]));
  return { all, hands, sleeves };
}

/** Puts the hands on the grips (scripts/bike/glove.py) and the arms into their sleeves (scripts/people/rider.mjs). */
export async function wearArms({ hands, sleeves }: Arms, { glove, sleeves: { list }, picture }: Clothes, maxAniso: number, upload: Upload) {
  await paintSkin(hands.map((h) => h.skin.material), glove, maxAniso, upload);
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
  sleeves.material.map?.dispose();
  sleeves.material.normalMap?.dispose();
  Object.assign(sleeves.material, { map, normalMap });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(list(Int16Array, 'position'), 4, true));
  g.setAttribute('normal', new T.BufferAttribute(list(Int8Array, 'normal'), 4, true));
  g.setAttribute('uv', new T.BufferAttribute(list(Uint16Array, 'uv'), 2, true));
  g.setIndex(new T.BufferAttribute(list(Uint16Array, 'index'), 1));
  sleeves.geometry.dispose();
  sleeves.geometry = g;
  const { about } = glove.model, made = shapes(glove, 'glove');
  hands.forEach((h, i) => {
    for (const k of ['skin', 'light'] as const) {
      h[k].geometry.dispose();
      h[k].geometry = made[k];
      h[k].matrixAutoUpdate = false;
      h[k].matrix.fromArray(about.hands[i]).scale(new T.Vector3().setScalar(about.scale));
    }
  });
}
