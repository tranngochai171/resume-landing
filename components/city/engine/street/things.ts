import * as T from 'three';
import { CPS } from '../../data';
import { ROW } from '../gates/stalls';
import type { Uni } from '../world';
import { HAZE, STREET, type RGB } from './light';

/** One copy of a thing: where it stands, how it is turned and sized, its paint, and a number of its own (0..1). */
export type Copy = { at: [x: number, y: number, z: number]; turn?: number; size?: [number, number, number]; c?: RGB; k?: number };

/** A rounded rod from a to b, r0 thick at a and r1 at b. */
export function limb(a: [number, number, number], b: [number, number, number], r0: number, r1: number, sides = 7) {
  const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), len = d.length(), g = new T.CapsuleGeometry(1, len, 1, sides), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = Math.max(0, Math.min(1, y / len + 0.5)), r = r0 + (r1 - r0) * k, cap = y - Math.max(-len / 2, Math.min(len / 2, y));
    p.setXYZ(i, p.getX(i) * r, y - cap + cap * r, p.getZ(i) * r);
  }
  return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())).translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
}

const STRIDE = 12;
/** Drawn this far ahead of the rider at most; what comes into view there grows out of nothing first. */
export const FAR = 330;
/** How far behind the rider things are drawn for the mirrors, as a share of how far ahead. */
const BACK = 0.4;

/** Vertex shader: puts a point (or a direction) of the thing where its copy stands. */
export const COPY = `attribute vec4 iP;attribute vec4 iS;attribute vec4 iC;
vec3 turned(vec3 v){float c=cos(iP.w),s=sin(iP.w);return vec3(c*v.x+s*v.z,v.y,c*v.z-s*v.x);}
vec3 placed(vec3 p){float far=cameraPosition.z-iP.z;return iP.xyz+turned(p*iS.xyz)*smoothstep(iC.w,iC.w*.88,far);}
`;

/**
 * Copies of one thing all along the avenue, of which only those near the rider are drawn. The places are uploaded
 * once, sorted along the avenue; moving on only changes from where in that list, and how many, the graphics card reads.
 */
export class Row {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.Material>;
  private buf: T.InstancedInterleavedBuffer;
  private zs: number[];
  private from = -1;

  /** Drawn up to `reach` ahead of the rider; with `skip` only from there on, because another make stands in for the nearest ones. */
  constructor(g: T.BufferGeometry, m: T.Material, copies: Copy[], private reach = FAR, private skip = 0, private grow = true) {
    const list = [...copies].sort((a, b) => b.at[2] - a.at[2]);
    this.zs = list.map((c) => c.at[2]);
    this.buf = new T.InstancedInterleavedBuffer(new Float32Array(Math.max(1, list.length) * STRIDE), STRIDE);
    list.forEach((c, i) => this.write(c, i));
    const geo = new T.InstancedBufferGeometry();
    geo.index = g.index;
    for (const n of Object.keys(g.attributes)) geo.setAttribute(n, g.attributes[n]);
    geo.setDrawRange(g.drawRange.start, g.drawRange.count);
    this.mesh = new T.Mesh(geo, m);
    this.mesh.frustumCulled = false;
    this.move(0, 30);
  }

  private write({ at, turn = 0, size = [1, 1, 1], c = [1, 1, 1], k = 0 }: Copy, i: number) {
    this.buf.array.set([...at, turn, ...size, k, ...c, this.grow ? this.reach : 1e6], i * STRIDE);
  }

  private draw(from: number, to: number) {
    const g = this.mesh.geometry;
    // Fresh attributes, since three only looks at their identity to tell whether anything changed.
    if (from !== this.from) ['iP', 'iS', 'iC'].forEach((n, i) => g.setAttribute(n, new T.InterleavedBufferAttribute(this.buf, 4, from * STRIDE + i * 4)));
    this.from = from;
    g.instanceCount = to - from;
    this.mesh.visible = to > from;
  }

  /** Draws what stands from `behind` the rider at `z` on, as far as they can see. */
  move(z: number, behind: number) {
    const { zs } = this, at = (z: number) => {
      let a = 0, b = zs.length;
      while (a < b) {
        const m = (a + b) >> 1;
        if (zs[m] > z) a = m + 1;
        else b = m;
      }
      return a;
    };
    this.draw(at(this.skip ? z - this.skip : z + Math.min(behind, this.reach * BACK)), at(z - this.reach));
  }

  /** For things on the move: draws these copies, no more of them than the row was made with, wherever they are. */
  show(list: Copy[]) {
    list.forEach((c, i) => this.write(c, i));
    this.buf.needsUpdate = true;
    this.draw(0, list.length);
  }
}

/** The same thing in two makes: `fine` up to `near` ahead of the rider, `plain` from there on and for what only the mirrors still see. */
export function twoMakes(fine: T.BufferGeometry, plain: T.BufferGeometry, m: T.Material, copies: Copy[], reach: number, near: number) {
  const passed = new Row(plain, m, copies, -near * BACK, -reach * BACK, false);
  passed.mesh.layers.disable(0);
  return [new Row(fine, m, copies, near, 0, false), new Row(plain, m, copies, reach, near), passed];
}

/** The lamps of the market hall, the one stretch of the avenue with a roof over it. */
const HALL = `vec3 hall(vec3 p,vec3 n){return vec3(.4,.33,.26)*smoothstep(${((ROW.n * ROW.w) / 2 + 3).toFixed(1)},${((ROW.n * ROW.w) / 2).toFixed(1)},abs(p.z-(${(CPS[4].z + ROW.z).toFixed(1)})))*step(abs(p.x),${(ROW.x + ROW.d).toFixed(1)})*(max(0.,dot(n,normalize(vec3(-p.x,5.,0.))))*.75+.25);}`;

/** Light on a surface at `w` facing `n`: `c` is its paint, `g` how much of the street it mirrors. */
export const LIT = `${HAZE}${STREET}${HALL}
vec3 lit(vec3 c,float g,vec3 w,vec3 n){vec3 v=normalize(cameraPosition-w);if(dot(n,v)<0.)n=-n;
 vec3 l=street(w,n)+hall(w,n),r=reflect(-v,n);c*=(.1+l*1.9)*mix(.42,1.,smoothstep(.25,1.1,w.y));
 // Paint and chrome mirror the bright side of the street.
 float f=mix(.04,1.,pow(1.-max(0.,dot(n,v)),4.))*g;return c+(glow(r.x<0.?0.:1.,w.z).rgb*smoothstep(-.3,.25,r.y)*smoothstep(.8,.1,r.y)+lamps(w,r)*.5+vec3(.05,.03,.08))*f*1.3;}`;

export const THING_FS = `varying vec3 vW;varying vec3 vN;varying vec4 vC;varying vec3 vE;
${LIT}
void main(){gl_FragColor=vec4(haze(lit(vC.rgb,vC.a,vW,normalize(vN))+vE,vW),1.);}`;

/** Paint for everything solid that stands or hangs in the street, built with `vehicle` (track.ts). */
export const thingMaterial = (uni: Uni) =>
  new T.ShaderMaterial({
    uniforms: uni,
    side: T.DoubleSide,
    vertexShader: `${COPY}attribute vec4 aC;attribute vec4 aE;varying vec3 vW;varying vec3 vN;varying vec4 vC;varying vec3 vE;
void main(){vC=aC;vE=aE.rgb;if(vC.a>1.5){vC.rgb*=iC.rgb;vE*=iC.rgb;vC.a-=2.;}vN=turned(normal/iS.xyz);vW=placed(position);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: THING_FS,
  });
