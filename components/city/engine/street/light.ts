import * as T from 'three';
import { isLamp } from '../gates/plan';

export type RGB = [number, number, number];

/** Where along the avenue the picture starts, how much of it it covers, and in how many steps. */
const FROM = 440, LEN = 4160, N = 2048;
/** Its rows: the shops on the left and on the right, the signs on the left and on the right. */
const ROWS = 4;

/**
 * What lights the street at night, as a picture along the avenue. Every shader of the street looks up what shines at
 * its place, so a red sign reddens the awning below it and a bright shop the pavement in front. Alpha: street lamps.
 */
export class Glow {
  private v = new Float32Array(N * ROWS * 4);
  readonly tex = new T.DataTexture(new Uint16Array(N * ROWS * 4), N, ROWS, T.RGBAFormat, T.HalfFloatType);

  constructor() {
    this.tex.minFilter = this.tex.magFilter = T.LinearFilter;
  }

  /** A light on side `s` (-1 left, 1 right), `w` wide, its middle at avenue position `z`. */
  add(what: 'shop' | 'sign', s: number, z: number, w: number, c: RGB) {
    const row = (what === 'sign' ? 2 : 0) + (s > 0 ? 1 : 0), a = ((FROM - z - w / 2) / LEN) * N, b = a + (w / LEN) * N;
    for (let i = Math.max(0, Math.floor(a)); i < Math.min(N, b); i++) {
      const share = Math.min(b, i + 1) - Math.max(a, i);
      for (let k = 0; k < 3; k++) this.v[(row * N + i) * 4 + k] += c[k] * share;
    }
  }

  /** The light of the shops and signs on side `s` that somebody at `z` rides through. */
  passing(s: number, z: number, out: T.Color) {
    const at = Math.max(1, Math.min(N - 2, Math.floor(((FROM - z) / LEN) * N))), sum = [0, 0, 0];
    for (const row of s > 0 ? [1, 3] : [0, 2]) for (let i = at - 1; i <= at + 1; i++) for (let k = 0; k < 3; k++) sum[k] += this.v[(row * N + i) * 4 + k] / 3;
    return out.setRGB(sum[0], sum[1], sum[2]);
  }

  /** Hands the finished picture to the shaders. */
  finish() {
    const to = this.tex.image.data as unknown as Uint16Array;
    for (let i = 0; i < this.v.length; i++) {
      const at = i >> 2, lamp = isLamp(Math.floor(at / N) % 2 ? 1 : -1, FROM - (((at % N) + 0.5) / N) * LEN);
      to[i] = T.DataUtils.toHalfFloat(i % 4 === 3 ? (lamp ? 1 : 0) : this.v[i]);
    }
    this.tex.needsUpdate = true;
  }
}

/** Random numbers and smooth noise. */
export const NOISE = 'float hs(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}';

/** Fades `c` seen at `w` into the haze. */
export const HAZE = 'uniform vec3 fogColor;uniform float fogDensity;vec3 haze(vec3 c,vec3 w){float d=length(w-cameraPosition);return mix(c,fogColor,clamp(1.-exp(-d*d*fogDensity*fogDensity),0.,1.));}';

/**
 * The light of the street on a point `p` of a surface facing `n`: the night sky, shop fronts and signs of both sides,
 * the neon kerbs and the street lamps (the same heads world.ts hangs: every 38, staggered, in three colours).
 */
export const STREET = `uniform sampler2D uGlow;
vec4 glow(float row,float z){return texture2D(uGlow,vec2((${FROM}.-z)/${LEN}.,(row+.5)/${ROWS}.));}
vec3 lamps(vec3 p,vec3 n){vec3 c=vec3(0.);for(int i=0;i<2;i++){float s=float(i)*2.-1.,z0=400.+19.*float(i),k=floor((z0-p.z)/38.+.5),z=z0-38.*k,m=mod(2.*k+float(i),3.);
 vec3 col=m<.5?vec3(2.2,.4,1.3):m<1.5?vec3(.35,1.9,2.3):vec3(2.,1.4,.8),d=vec3(s*10.9,9.8,z)-p;float q=dot(d,d);
 c+=col*glow(float(i),z).a*max(0.,dot(n,d)*inversesqrt(q)*.85+.15)*exp(-q*.0075);}return c;}
vec3 street(vec3 p,vec3 n){vec3 c=mix(vec3(.055,.03,.06),vec3(.06,.05,.115),n.y*.5+.5)+lamps(p,n)*.42;
 for(int i=0;i<2;i++){float s=float(i)*2.-1.,d=max(.2,abs(19.-s*p.x)),h=max(0.,p.y-2.8);
  c+=glow(float(i),p.z).rgb*exp(min(0.,19.-s*p.x)*.5)*max(0.,dot(n,normalize(vec3(s*d,1.6-p.y,0.)))*.9+.1)*2.2/(1.+d+h*h*.6);
  vec3 g=vec3(s*max(.5,18.6-s*p.x),4.4-p.y,0.);c+=glow(float(i)+2.,p.z).rgb*max(0.,dot(n,normalize(g))*.88+.12)*1.5/(1.+dot(g,g)*.35);
  float k=abs(p.x-s*11.05);c+=(i==0?vec3(1.1,.16,.62):vec3(.14,.85,1.1))*max(0.,dot(n,normalize(vec3(s*11.05-p.x,.35-p.y,0.)))*.7+.3)*.3/(1.+k*k*1.4+p.y*p.y);}
 return c;}
`;
