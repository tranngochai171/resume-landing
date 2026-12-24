import * as T from 'three';
import { fetchModel, fetchPicture, type Model, type Upload } from '../models';
import type { Uni } from '../world';
import { shines } from './mirrors';
import type { RGB } from './light';
import { LIT, Row, type Copy } from './things';

/** What people.bin holds: every body as stretches of one index list, every recording as rows of one table of joints. scripts/people builds it. */
type Cast = {
  joints: number;
  clips: Record<string, [row: number, frames: number, seconds: number, stride: number]>;
  /** From close by, from further away, from afar. */
  meshes: Record<string, [from: number, count: number][]>;
  rows: number;
};
export type People = { cast: Model<Cast>; skins: ImageBitmap; guests: ImageBitmap };

/** Someone in the street: who they are and what they do, by their names in people.bin, and the colour of their clothes. */
export type Person = {
  who: string;
  does: string;
  at: [x: number, y: number, z: number];
  turn?: number;
  size?: number;
  c: RGB;
  /** A number of their own (0..1). Those who walk the same round share it, and with it their pace. */
  k: number;
  /** How far they have come on their round when the city starts. */
  start?: number;
  /** Wears a hat, or a mask on the road. */
  hat?: boolean;
};

/** Walkers go up and down the pavement: how long the way is, and how wide they turn. */
export const STROLL = 24, BEND = 0.4, ROUND = 2 * (STROLL + Math.PI * BEND);
/** Up to where each make of a body is drawn. */
const NEAR = 16, MID = 45, AFAR = 170;
const CLIPS = 20;

/** Everybody and everything the insides of the shops need of them, or nothing if some of it does not come. */
export const fetchPeople = (): Promise<People | null> =>
  Promise.all([fetchModel<Cast>('people.bin'), fetchPicture('people.webp', { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), fetchPicture('guests.webp')]).then(
    ([cast, skins, guests]) => ({ cast, skins, guests }),
    (e) => (console.warn('[city] people', e), null),
  );

/** Where a walker is on their round after `far` metres, how they are turned there (w), and how fast they go. */
const PATH = `float pace(float k){return .95+.25*fract(k*7.);}
vec4 stroll(float far){const float L=${STROLL}.,R=${BEND},H=3.14159265*R;float s=mod(far,2.*(L+H));
 if(s<L)return vec4(R,0.,L*.5-s,0.);s-=L;if(s<H){float a=s/R;return vec4(R*cos(a),0.,-L*.5-R*sin(a),a);}s-=H;
 if(s<L)return vec4(-R,0.,s-L*.5,3.14159265);s-=L;float a=s/R;return vec4(-R*cos(a),0.,L*.5+R*sin(a),3.14159265+a);}
`;

/** Everybody in the street: real bodies moved by real recordings, all worked out on the graphics card. */
export class Crowd {
  private uBones = { value: new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType) as T.Texture };
  private uSkins = { value: new T.DataTexture(new Uint8Array(4), 1, 1) as T.Texture };
  private uClips = { value: Array.from({ length: CLIPS }, () => new T.Vector4(0, 1, 1, 0)) };
  private body: T.ShaderMaterial;
  private shade: T.ShaderMaterial;
  private spot = new T.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2);

  constructor(private scene: T.Scene, uni: Uni) {
    this.body = new T.ShaderMaterial({
      uniforms: { ...uni, uBones: this.uBones, uSkins: this.uSkins, uClips: this.uClips },
      side: T.DoubleSide,
      // iS: size, what they do and have, start of a walker's round, their own number. joint.w: what a point belongs to (scripts/people/build.mjs).
      vertexShader: `uniform float uTime;uniform highp sampler2D uBones;uniform vec4 uClips[${CLIPS}];
attribute vec4 iP;attribute vec4 iS;attribute vec4 iC;attribute vec4 joint;attribute vec4 weight;varying vec3 vW;varying vec3 vN;varying vec2 vUv;varying vec4 vC;
${PATH}
vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void pose(float row,vec3 p,vec3 n,float part,inout vec3 P,inout vec3 N){for(int i=0;i<3;i++){float w=weight[i]*part;if(w<=0.)continue;int c=int(joint[i])*2,r=int(row);vec4 q=texelFetch(uBones,ivec2(c,r),0);P+=w*(turn(q,p)+texelFetch(uBones,ivec2(c+1,r),0).xyz);N+=w*turn(q,n);}}
void main(){float has=floor(iS.y/32.),of=joint.w;bool hat=mod(has,2.)>.5;vUv=uv;vC=vec4(iC.rgb,of);
 vec4 clip=uClips[int(iS.y-has*32.)],at=vec4(0.);float t=uTime/clip.z+iS.w*17.;
 // Their steps follow the ground they cover.
 if(clip.w>0.){float far=uTime*pace(iS.w)+iS.z;t=far/(clip.w*iS.x);at=stroll(far);}
 float f=fract(t)*clip.y,i=floor(f);vec3 p=position*2.-vec3(1.,0.,1.),P=vec3(0.),N=vec3(0.);
 pose(clip.x+i,p,normal,1.-f+i,P,N);pose(clip.x+mod(i+1.,clip.y),p,normal,f-i,P,N);
 // Under a hat no hair, and hats, masks and phones only for those who have one.
 if(of>1.5&&of<4.5&&(of<2.5?hat:of<3.5?!hat:has<1.5))P=vec3(0.);
 P*=iS.x*smoothstep(iC.w,iC.w*.88,cameraPosition.z-iP.z);float a=iP.w+at.w,c=cos(a),s=sin(a);
 vN=vec3(c*N.x+s*N.z,N.y,c*N.z-s*N.x);vW=iP.xyz+at.xyz+vec3(c*P.x+s*P.z,P.y,c*P.z-s*P.x);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: `uniform sampler2D uSkins;varying vec3 vW;varying vec3 vN;varying vec2 vUv;varying vec4 vC;
${LIT}
void main(){vec4 t=texture2D(uSkins,vUv);float of=vC.a;if((of<.5||of>1.5&&of<2.5)&&t.a<.5)discard;
 // Cloth takes the colour of whoever wears it, a helmet one that goes with it.
 bool shell=of>4.5;if(shell||of>.5&&of<1.5)t.rgb*=mix(shell?vC.brg:vC.rgb,vec3(1.),smoothstep(.82,.98,t.a));
 vec3 c=lit(t.rgb,shell?.9:.12,vW,normalize(vN));if(of>3.5&&of<4.5)c+=t.rgb*t.rgb;gl_FragColor=vec4(haze(c,vW),1.);}`,
    });
    this.shade = new T.ShaderMaterial({
      uniforms: uni,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float uTime;attribute vec4 iP;attribute vec4 iS;varying vec2 vUv;
${PATH}
void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+vec3(0.,.012,0.)+stroll(uTime*pace(iS.w)+iS.z).xyz+position,1.);}`,
      fragmentShader: 'varying vec2 vUv;void main(){gl_FragColor=vec4(0.,0.,.01,.62*smoothstep(1.,.2,length(vUv)));}',
    });
    // Something to try the shaders on before the people have arrived.
    const g = new T.BufferGeometry();
    for (const [n, size] of [['position', 4], ['normal', 4], ['uv', 2], ['joint', 4], ['weight', 4]] as const) g.setAttribute(n, new T.BufferAttribute(new Uint8Array(3 * size), size, true));
    g.setIndex([0, 1, 2]);
    scene.add(new Row(g, this.body, []).mesh, new Row(this.spot, this.shade, []).mesh);
  }

  /** Brings the people: `list` stay about where they are, `riders` travel. `upload` hands a picture to the graphics card, one at a time. */
  async fill({ cast: { about: cast, list: read }, skins }: People, list: Person[], riders: Person[], maxAniso: number, upload: Upload) {
    const points = {
      position: new T.BufferAttribute(read(Uint16Array, 'position'), 4, true),
      normal: new T.BufferAttribute(read(Int8Array, 'normal'), 4, true),
      uv: new T.BufferAttribute(read(Uint16Array, 'uv'), 2, true),
      joint: new T.BufferAttribute(read(Uint8Array, 'joint'), 4),
      weight: new T.BufferAttribute(read(Uint8Array, 'weight'), 4, true),
    }, index = new T.BufferAttribute(read(Uint16Array, 'index'), 1);
    // Two pixels per joint: its turn, and its shift in thirds of a metre.
    const bones = new T.DataTexture(Float32Array.from(read(Int16Array, 'bones'), (v, i) => (v / 32767) * (i % 8 < 4 ? 1 : 3)), cast.joints * 2, cast.rows, T.RGBAFormat, T.FloatType);
    bones.needsUpdate = true;
    const pictures = new T.Texture(skins);
    pictures.flipY = false;
    pictures.minFilter = T.LinearMipmapLinearFilter;
    pictures.anisotropy = maxAniso;
    pictures.needsUpdate = true;
    await upload(pictures);
    await upload(bones);
    this.uBones.value.dispose();
    this.uSkins.value.dispose();
    this.uBones.value = bones;
    this.uSkins.value = pictures;
    const clips = Object.keys(cast.clips);
    clips.forEach((n, i) => this.uClips.value[i].set(...cast.clips[n]));

    const make = (who: string, level: number) => {
      const g = new T.BufferGeometry();
      for (const [n, a] of Object.entries(points)) g.setAttribute(n, a);
      g.setIndex(index);
      g.setDrawRange(...cast.meshes[who][level]);
      return g;
    };
    const copy = ({ at, turn = 0, size = 1, c, k, does, start = 0, hat }: Person): Copy => ({ at, turn, size: [size, clips.indexOf(does) + 32 * (+!!hat + 2 * +does.endsWith('.phone')), start], c, k });
    const put = <R extends Row>(r: R) => {
      this.scene.add(shines(r.mesh, true));
      return r;
    };
    const kinds = Object.keys(cast.meshes), rows = kinds.flatMap((who) => {
      const copies = list.filter((p) => p.who === who).map(copy), row = (level: number, reach: number, skip: number, grow = false) => put(new Row(make(who, level), this.body, copies, reach, skip, grow));
      const passed = row(1, -NEAR * 0.4, -AFAR * 0.4);
      passed.mesh.layers.disable(0);
      return [row(0, NEAR, 0), row(1, MID, NEAR), row(2, AFAR, MID, true), passed];
    });
    const shades = new Row(this.spot, this.shade, list.filter((p) => cast.clips[p.does][3]).map(copy), 60, 0, false);
    this.scene.add(shades.mesh);

    const crew = riders.map(copy), teams = kinds.flatMap((who) => {
      const mine = crew.filter((_, i) => riders[i].who === who);
      return mine.length ? [{ mine, makes: [0, 1, 2].map((level) => put(new Row(make(who, level), this.body, mine, 300))) }] : [];
    });
    return {
      rows: [...rows, shades],
      /** The riders in the order they were given: move them, then have them drawn as seen from `z`. */
      crew,
      ride(z: number, on: boolean) {
        for (const { mine, makes } of teams) {
          const near = (c: Copy) => { const d = Math.abs(c.at[2] - z); return d < NEAR ? 0 : d < MID ? 1 : 2; };
          makes.forEach((r, level) => r.show(on ? mine.filter((c) => near(c) === level) : []));
        }
      },
    };
  }
}
