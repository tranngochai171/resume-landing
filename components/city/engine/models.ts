import type * as T from 'three';

/** Hands a picture to the graphics card in a task of its own. */
export type Upload = (t: T.Texture) => Promise<void>;
type Numbers = Uint8Array<ArrayBuffer> | Int8Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Int16Array<ArrayBuffer>;
/** A description, and the lists of numbers that belong to it, by name. */
export type Model<About> = { about: About; list: <A extends Numbers>(C: new (n: number) => A, name: string) => A };

// Everything in public/models is made by scripts/people, scripts/pillar, scripts/dragon, scripts/bike and scripts/craft.
const get = (name: string) => fetch(`/models/${name}`).then((r) => (r.ok ? r : Promise.reject(new Error(`${name} ${r.status}`))));
export const fetchPicture = (name: string, how: ImageBitmapOptions = {}) => get(name).then((r) => r.blob()).then((b) => createImageBitmap(b, how));
export const fetchModel = <About>(name: string) => get(name).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then((bin) => readModel<About>(bin));

/** Reads what scripts/people/pack.mjs wrote, once unzipped. */
export function readModel<About>(bin: ArrayBuffer): Model<About> {
  const n = new Uint32Array(bin, 0, 1)[0], { lists, ...about } = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n)));
  return {
    about,
    list(C, name) {
      // Kept byte by byte, column by column, as steps from row to row.
      const [at, size, width] = lists[name], from = new Uint8Array(bin, 4 + n + at), out = new C(size), raw = new Uint8Array(out.buffer), B = out.BYTES_PER_ELEMENT, rows = size / width;
      for (let c = 0, k = 0; c < width; c++) for (let b = 0; b < B; b++) for (let i = 0; i < rows; i++) raw[(i * width + c) * B + b] = from[k++];
      for (let i = width; i < size; i++) out[i] += out[i - width];
      return out;
    },
  };
}
