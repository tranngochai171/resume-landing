import * as T from 'three';
import { CPS, type SectorId } from '../data';
import { benThanh } from './gates/benThanh';
import { cauRong } from './gates/cauRong';
import { chuaCau } from './gates/chuaCau';
import { carvedStone, carvePillars, khueVanCac, type Carving } from './gates/khueVanCac';
import { Kit } from './gates/kit';
import { ngoMon } from './gates/ngoMon';
import { gateMaterials, type GateMaterials } from './gates/paint';
import type { Upload } from './models';
import { shines } from './street/mirrors';
import { canvasTex, type Fonts } from './textures';
import type { Slice } from './yield';

export type Gate = { g: T.Group; holo: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; hy: number; /** Close enough to show in the wet road and in the mirrors. */ near: boolean };
export type ClockHands = { h: T.Object3D; m: T.Object3D };
export type GateBits = {
  gates: Gate[];
  clocks: ClockHands[];
  /** Puts the carved faces on the pillars of Khuê Văn Các once they have arrived. */
  carve: (c: Carving, maxAniso: number, upload: Upload) => Promise<void>;
};

/** Hands its parts to the kit. Says how high the label floats and where clock faces are: x, y, z, turn. */
type Landmark = (k: Kit, m: GateMaterials) => { hy: number; faces?: [number, number, number, number][] };
const LANDMARKS: Record<SectorId, Landmark> = { about: ngoMon, work: chuaCau, ledger: khueVanCac, stack: cauRong, contact: benThanh };

/**
 * The five sector gates, each a Vietnamese landmark built after photos of the real one: Ngọ Môn (Huế), Chùa Cầu
 * (Hội An), Khuê Văn Các (Hà Nội), Cầu Rồng (Đà Nẵng) where the dragon lives (dragon.ts), Chợ Bến Thành (Sài Gòn).
 */
export async function buildGates(scene: T.Scene, fonts: Fonts, slice: Slice): Promise<GateBits> {
  const gates: Gate[] = [], clocks: ClockHands[] = [], ink = new T.MeshBasicMaterial({ color: 0x0b2f63 });
  const mats = await gateMaterials(slice);
  for (const cp of CPS) {
    await slice();
    const g = new T.Group();
    g.position.z = cp.z;
    const k = new Kit(), { hy, faces = [] } = LANDMARKS[cp.id](k, mats);
    await k.build(g, slice);
    for (const [x, y, z, turn] of faces) {
      const face = new T.Group();
      face.position.set(x, y, z);
      face.rotation.y = turn;
      g.add(face);
      // A hand hangs from the middle of the clock, so that turning its holder turns it (animate.ts).
      const hand = (len: number, w: number, out: number) => {
        const holder = new T.Group(), blade = new T.Mesh(new T.BoxGeometry(w, len, 0.06), ink);
        blade.position.y = len * 0.38;
        holder.position.z = out;
        holder.add(blade);
        face.add(holder);
        return holder;
      };
      clocks.push({ h: hand(2.1, 0.42, 0.12), m: hand(3.2, 0.26, 0.2) });
    }

    // Floating holo label.
    const ht = canvasTex(1024, 256, (c) => {
      c.fillStyle = 'rgba(6,4,16,.55)';
      c.fillRect(0, 0, 1024, 256);
      c.strokeStyle = cp.c;
      c.lineWidth = 5;
      c.shadowColor = cp.c;
      c.shadowBlur = 22;
      c.strokeRect(10, 10, 1004, 236);
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.font = `700 120px ${fonts.display}`;
      c.fillStyle = cp.c;
      c.shadowBlur = 36;
      c.fillText(cp.n, 50, 112);
      c.fillStyle = '#fff';
      c.shadowBlur = 20;
      c.fillText('// ' + cp.t, 230, 112);
      c.font = `700 32px ${fonts.mono}`;
      c.fillStyle = '#ffc53d';
      c.shadowColor = '#ffc53d';
      c.shadowBlur = 10;
      c.fillText(cp.loc, 54, 204);
      const lw = c.measureText(cp.loc).width;
      c.font = `500 26px ${fonts.mono}`;
      c.fillStyle = '#c7c7da';
      c.shadowBlur = 4;
      c.fillText('  -  ' + cp.sub, 54 + lw, 205);
    });
    const holo = new T.Mesh(new T.PlaneGeometry(26, 6.5), new T.MeshBasicMaterial({ map: ht, transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    holo.position.set(0, hy, 0);
    g.add(holo);
    scene.add(g);
    gates.push({ g, holo, hy, near: false });
  }
  const carve: GateBits['carve'] = async ({ model, picture }, maxAniso, upload) => {
    const gate = gates[CPS.findIndex((c) => c.id === 'ledger')], skin = carvedStone(picture, maxAniso), k = new Kit();
    await upload(skin.map!);
    carvePillars(k, skin, model);
    await k.build(gate.g, slice);
    shines(gate.g, false, gate.near);
  };
  return { gates, clocks, carve };
}
