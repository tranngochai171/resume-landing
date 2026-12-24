import * as T from 'three';
import type { Uni } from '../world';
import { HAZE, STREET, type RGB } from './light';

/** One copy of a thing: where it stands, how it is turned and sized, its paint, and a number of its own (0..1). */
export type Copy = { at: [x: number, y: number, z: number]; turn?: number; size?: [number, number, number]; c?: RGB; k?: number };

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
  private to = -1;

  /** Drawn up to `reach` ahead of the rider; with `skip` only from there on, because another make stands in for the nearest ones. */
  constructor(g: T.BufferGeometry, m: T.Material, copies: Copy[], private reach = FAR, private skip = 0, grow = true) {
    const list = [...copies].sort((a, b) => b.at[2] - a.at[2]), v = new Float32Array(Math.max(1, list.length) * STRIDE);
    list.forEach(({ at, turn = 0, size = [1, 1, 1], c = [1, 1, 1], k = 0 }, i) => v.set([...at, turn, ...size, k, ...c, grow ? reach : 1e6], i * STRIDE));
    this.zs = list.map((c) => c.at[2]);
    this.buf = new T.InstancedInterleavedBuffer(v, STRIDE);
    const geo = new T.InstancedBufferGeometry();
    geo.index = g.index;
    for (const n of Object.keys(g.attributes)) geo.setAttribute(n, g.attributes[n]);
    this.mesh = new T.Mesh(geo, m);
    this.mesh.frustumCulled = false;
    this.move(0, 30);
  }

  /** Draws what stands from `behind` the rider at `z` on, as far as they can see. */
  move(z: number, behind: number) {
    const { zs, buf } = this, at = (z: number) => {
      let a = 0, b = zs.length;
      while (a < b) {
        const m = (a + b) >> 1;
        if (zs[m] > z) a = m + 1;
        else b = m;
      }
      return a;
    };
    const from = at(this.skip ? z - this.skip : z + Math.min(behind, this.reach * BACK)), to = at(z - this.reach), g = this.mesh.geometry;
    if (from === this.from && to === this.to) return;
    [this.from, this.to] = [from, to];
    // Fresh attributes, since three only looks at their identity to tell whether anything changed.
    ['iP', 'iS', 'iC'].forEach((n, i) => g.setAttribute(n, new T.InterleavedBufferAttribute(buf, 4, from * STRIDE + i * 4)));
    g.instanceCount = to - from;
    this.mesh.visible = to > from;
  }

  // ---- For the few copies that travel: all of them are drawn, wherever they are ----

  all() {
    this.move(Infinity, 0);
    ['iP', 'iS', 'iC'].forEach((n, i) => this.mesh.geometry.setAttribute(n, new T.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh.geometry.instanceCount = this.zs.length;
    this.mesh.visible = true;
  }

  put(i: number, at: [number, number, number], turn: number) {
    this.buf.array.set([...at, turn], i * STRIDE);
  }

  flush() {
    this.buf.needsUpdate = true;
  }
}

/** The same thing in two makes: `fine` up to `near` ahead of the rider, `plain` from there on and for what only the mirrors still see. */
export function twoMakes(fine: T.BufferGeometry, plain: T.BufferGeometry, m: T.Material, copies: Copy[], reach: number, near: number) {
  const passed = new Row(plain, m, copies, -near * BACK, -reach * BACK, false);
  passed.mesh.layers.disable(0);
  return [new Row(fine, m, copies, near, 0, false), new Row(plain, m, copies, reach, near), passed];
}

export const THING_FS = `uniform float uTime;varying vec3 vW;varying vec3 vN;varying vec4 vC;varying vec3 vE;
${HAZE}${STREET}
void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW);if(dot(n,v)<0.)n=-n;
 vec3 l=street(vW,n),r=reflect(-v,n),c=vC.rgb*(.1+l*1.9)*mix(.42,1.,smoothstep(.25,1.1,vW.y));
 // Paint and chrome mirror the bright side of the street.
 float g=vC.a,f=mix(.04,1.,pow(1.-max(0.,dot(n,v)),4.))*g;c+=(glow(r.x<0.?0.:1.,vW.z).rgb*smoothstep(-.3,.25,r.y)*smoothstep(.8,.1,r.y)+lamps(vW,r)*.5+vec3(.05,.03,.08))*f*1.3;
 gl_FragColor=vec4(haze(c+vE,vW),1.);}`;

/** Paint for everything solid that stands or hangs in the street, built with `vehicle` (track.ts). */
export const thingMaterial = (uni: Uni) =>
  new T.ShaderMaterial({
    uniforms: uni,
    side: T.DoubleSide,
    vertexShader: `${COPY}attribute vec4 aC;attribute vec4 aE;varying vec3 vW;varying vec3 vN;varying vec4 vC;varying vec3 vE;
void main(){vC=aC;vE=aE.rgb;if(vC.a>1.5){vC.rgb*=iC.rgb;vE*=iC.rgb;vC.a-=2.;}vN=turned(normal/iS.xyz);vW=placed(position);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: THING_FS,
  });
