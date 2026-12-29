import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bareSkin, paintSkin, shapes, type Machine } from './machine';
import type { Upload } from './models';
import { shines } from './street/mirrors';
import { radialTex } from './textures';
import type { Car } from './world';

/** Meshes that are drawn once per car, all in the same places. */
type Fleet = { at: T.InstancedBufferAttribute; parts: Record<string, T.InstancedMesh> };
export type Craft = {
  /** The cars nearest the camera in full, and all the others in a light shape. */
  near: Fleet;
  far: Fleet;
  /** How much smaller than life the shapes are: 1 until they have come. */
  scale: number;
  /** All cars, the nearest first; sorted again when `st` frames are over. */
  idx: number[];
  st: number;
  wear: (car: Machine, maxAniso: number, upload: Upload) => Promise<void>;
};

const NEAR = 10;
const PAINT = [0x4a5060, 0xd4d4da, 0x2f6480, 0xe08a1c, 0xa01c34, 0x6b6f58].map((c) => new T.Color(c));
const GLOW = [new T.Color(0.35, 0.9, 1.25), new T.Color(1.2, 0.3, 0.8), new T.Color(1.2, 0.7, 0.3)];
const HEAD = new T.Color(2.2, 2.3, 2.5), RED = new T.Color(2.6, 0.15, 0.3), WHITE = new T.Color(1, 1, 1), GLASS = new T.Color(0.04, 0.05, 0.07);

/** Shapes that share their corners as one, each in its own colour. */
function tinted(list: [T.BufferGeometry, T.Color][]) {
  const { position, normal } = list[0][0].attributes, color = new T.BufferAttribute(new Float32Array(position.count * 3), 3), index: number[] = [];
  for (const [g, c] of list) {
    for (let k = 0; k < g.index!.count; k++) {
      const i = g.index!.getX(k);
      color.setXYZ(i, c.r, c.g, c.b);
      index.push(i);
    }
  }
  return new T.BufferGeometry().setIndex(index).setAttribute('position', position).setAttribute('normal', normal).setAttribute('color', color);
}
const block = (w: number, h: number, d: number, z: number, c: T.Color) => tinted([[new T.BoxGeometry(w, h, d).translate(0, 0, z), c]]);

/** The haze of light round its engines: below them, below its keel, and a plume behind each of the two big ones. */
function haze() {
  const disc = (r: number, x: number, y: number, z: number) => new T.CircleGeometry(r, 16).rotateX(Math.PI / 2).translate(x, y, z);
  const plume = (x: number, turn: number) => new T.PlaneGeometry(1.1, 4.2).rotateX(Math.PI / 2).rotateZ(turn).translate(x, -0.02, -4.1);
  const back = (r: number, x: number) => new T.CircleGeometry(r, 16).translate(x, -0.04, -3.32);
  const sides = [-1, 1].flatMap((s) => [disc(0.75, s * 1.66, -0.62, 1.42), disc(0.85, s * 1.6, -0.6, -1.75), plume(s * 1.6, 0), plume(s * 1.6, Math.PI / 2), back(0.8, s * 1.6), back(0.4, s * 0.32)]);
  return mergeGeometries([...sides, disc(1.9, 0, -0.75, -0.1)]);
}

/** Flying cars over the avenue and between the towers. They are plain boxes until their shape comes from Blender (scripts/craft). */
export function buildCraft(scene: T.Scene, cars: Car[]): Craft {
  const none = new T.PlaneGeometry(0, 0);
  const fleet = (count: number, parts: Record<string, [T.BufferGeometry, T.Material, T.Color[]?]>): Fleet => {
    const at = new T.InstancedBufferAttribute(new Float32Array(count * 16), 16);
    return {
      at,
      parts: Object.fromEntries(
        Object.entries(parts).map(([name, [geometry, material, colours]]) => {
          const m = new T.InstancedMesh(geometry, material, count);
          m.instanceMatrix = at;
          m.frustumCulled = false;
          if (colours) for (let i = 0; i < count; i++) m.setColorAt(i, colours[i % colours.length]);
          scene.add(m);
          return [name, m];
        }),
      ),
    };
  };
  const skin = bareSkin(['colour', 'rest']), light = () => new T.MeshBasicMaterial();
  const near = fleet(NEAR, {
    skin: [none, skin, PAINT],
    head: [none, new T.MeshBasicMaterial({ color: HEAD })],
    red: [none, new T.MeshBasicMaterial({ color: RED })],
    glow: [none, light(), GLOW],
    haze: [none, new T.MeshBasicMaterial({ map: radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]), opacity: 0.7, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), GLOW],
  });
  const far = fleet(cars.length, {
    body: [block(4.4, 0.5, 5.8, 0, WHITE), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }), PAINT],
    lamps: [mergeGeometries([block(2.4, 0.22, 0.14, 3.3, HEAD), block(2.4, 0.22, 0.14, -3.3, RED)]), new T.MeshBasicMaterial({ vertexColors: true })],
    glow: [none, light(), GLOW],
  });
  shines(far.parts.lamps);
  const F: Craft = {
    near, far, scale: 1, st: 0,
    idx: cars.map((_, i) => i),
    async wear(car, maxAniso, upload) {
      await paintSkin([skin], car, maxAniso, upload);
      const { scale } = car.model.about, full = shapes(car, 'near'), { paint, glass, dark, head, red, glow } = shapes(car, 'far');
      const put = (m: T.InstancedMesh, g: T.BufferGeometry) => {
        m.geometry.dispose();
        m.geometry = g;
      };
      for (const k of ['skin', 'head', 'red', 'glow']) put(near.parts[k], full[k]);
      put(near.parts.haze, haze().scale(1 / scale, 1 / scale, 1 / scale));
      put(far.parts.body, tinted([[paint, WHITE], [glass, GLASS], [dark, GLASS]]));
      put(far.parts.lamps, tinted([[head, HEAD], [red, RED]]));
      put(far.parts.glow, glow);
      F.scale = scale;
    },
  };
  return F;
}

const m = new T.Matrix4(), e = new T.Euler(), size = new T.Vector3();
/** Takes every car to where it is, those nearest `cp` in full. */
export function placeCraft(F: Craft, sp: Car[], cp: T.Vector3, t: number) {
  const { near, far, scale: k, idx } = F;
  sp.forEach((s, i) => {
    const d = s.v > 0 ? k : -k;
    m.set(d, 0, 0, s.x, 0, k, 0, s._y, 0, 0, d, s.z, 0, 0, 0, 1).toArray(far.at.array, i * 16);
  });
  far.at.needsUpdate = true;
  if (k === 1) return;
  if (--F.st <= 0) {
    const d2 = (i: number) => (sp[i].x - cp.x) ** 2 + (sp[i]._y - cp.y) ** 2 + (sp[i].z - cp.z) ** 2;
    idx.sort((a, b) => d2(a) - d2(b));
    F.st = 12;
  }
  size.setScalar(k);
  for (let j = 0; j < NEAR; j++) {
    const i = idx[j], s = sp[i];
    e.set(0.05, s.v > 0 ? 0 : Math.PI, Math.sin(t * 0.7 + s.ph) * 0.05, 'YXZ');
    m.makeRotationFromEuler(e).scale(size).setPosition(s.x, s._y, s.z).toArray(near.at.array, j * 16);
    // Its light shape shrinks to nothing.
    far.at.array.fill(0, i * 16, i * 16 + 15);
    near.parts.skin.setColorAt(j, PAINT[i % PAINT.length]);
    near.parts.glow.setColorAt(j, GLOW[i % GLOW.length]);
    near.parts.haze.setColorAt(j, GLOW[i % GLOW.length]);
  }
  near.at.needsUpdate = true;
  for (const p of ['skin', 'glow', 'haze']) near.parts[p].instanceColor!.needsUpdate = true;
}
