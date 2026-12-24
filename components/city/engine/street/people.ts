import * as T from 'three';
import { vehicle, type Part } from '../track';
import type { Uni } from '../world';
import type { RGB } from './light';
import { COPY, THING_FS } from './things';

type V3 = [number, number, number];
/** Which joint a piece hangs on: none, left and right leg, left and right arm. */
type Limb = 0 | 1 | 2 | 3 | 4;
type Piece = Part & { on?: Limb };

const SKIN: RGB = [0.46, 0.27, 0.17], HAIR: RGB = [0.02, 0.016, 0.014], SHOE: RGB = [0.05, 0.045, 0.05], STRAW: RGB = [0.62, 0.5, 0.3];

/** A rounded limb from a to b, r0 thick at a and r1 at b. */
export function limb(a: V3, b: V3, r0: number, r1: number, sides = 7) {
  const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), len = d.length(), g = new T.CapsuleGeometry(1, len, 1, sides), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = Math.max(0, Math.min(1, y / len + 0.5)), r = r0 + (r1 - r0) * k, cap = y - Math.max(-len / 2, Math.min(len / 2, y));
    p.setXYZ(i, p.getX(i) * r, y - cap + cap * r, p.getZ(i) * r);
  }
  return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())).translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
}
const ball = (r: V3, x: number, y: number, z: number, q: number) => new T.SphereGeometry(1, q + 1, q - 1).scale(...r).translate(x, y, z);
/** The conical hat, nón lá. */
const hat = (y: number, z = 0): Part => ({ g: new T.ConeGeometry(0.25, 0.17, 12, 1, true).translate(0, y, z), c: STRAW, gloss: 0.1 });

/** Someone facing -z, 1.68 tall, in shirt and trousers or in an áo dài. `q`: how many sides their limbs have. */
function upright(dress: boolean, straw: boolean, q: number): Piece[] {
  const legs = [-1, 1].flatMap((s): Piece[] => [
    { g: limb([s * 0.085, 0.86, 0], [s * 0.09, 0.47, 0], 0.085, 0.062, q), c: dress ? [0.7, 0.68, 0.66] : [0.1, 0.11, 0.17], on: s < 0 ? 1 : 2, sign: !dress },
    { g: limb([s * 0.09, 0.47, 0], [s * 0.09, 0.1, 0.01], 0.062, 0.045, q), c: dress ? [0.7, 0.68, 0.66] : [0.1, 0.11, 0.17], on: s < 0 ? 1 : 2, sign: !dress },
    { g: ball([0.05, 0.045, 0.125], s * 0.09, 0.045, -0.04, q), c: SHOE, on: s < 0 ? 1 : 2 },
  ]);
  const arms = [-1, 1].flatMap((s): Piece[] => [
    { g: limb([s * 0.185, 1.36, 0], [s * 0.225, 1.1, 0.015], 0.055, 0.045, q), c: [1, 1, 1], paint: true, on: s < 0 ? 3 : 4 },
    { g: limb([s * 0.225, 1.1, 0.015], [s * 0.225, 0.86, -0.05], dress ? 0.042 : 0.038, 0.03, q), c: dress ? [1, 1, 1] : SKIN, paint: dress, on: s < 0 ? 3 : 4 },
  ]);
  const body: Piece[] = dress
    ? [
        { g: new T.LatheGeometry([[0.12, 0.42], [0.155, 0.7], [0.165, 0.88], [0.115, 1.08], [0.16, 1.3], [0.07, 1.44]].map(([x, y]) => new T.Vector2(x, y)), 10).scale(1.08, 1, 0.72), c: [1, 1, 1], paint: true, gloss: 0.35 },
        { g: ball([0.045, 0.3, 0.02], 0, 1.26, 0.1, q), c: HAIR, gloss: 0.4 },
      ]
    : [{ g: limb([0, 0.92, 0], [0, 1.31, 0], 0.135, 0.165, q + 2).scale(1.12, 1, 0.74), c: [1, 1, 1], paint: true }];
  return [
    ...legs,
    ...arms,
    ...body,
    { g: limb([0, 1.4, 0], [0, 1.5, 0], 0.05, 0.05, q), c: SKIN },
    { g: ball([0.085, 0.115, 0.1], 0, 1.57, -0.005, q), c: SKIN },
    ...(straw ? [hat(1.7)] : [{ g: ball([0.093, 0.1, 0.105], 0, 1.605, 0.018, q), c: HAIR, gloss: 0.4 }]),
  ];
}

/** Someone sitting at height `h`, the hands at `hand`; `helmet` for the road, `q` as above. */
export function seated(h: number, hand: V3, foot: V3, q: number, helmet = false): Piece[] {
  const lean = helmet ? -0.06 : -0.09, chest: V3 = [0, h + 0.5, lean];
  return [
    ...[-1, 1].flatMap((s): Piece[] => [
      { g: limb([s * 0.09, h + 0.07, 0.02], [s * 0.13, h + 0.06, -0.38], 0.085, 0.065, q), c: [0.1, 0.11, 0.17], sign: true },
      { g: limb([s * 0.13, h + 0.06, -0.38], [s * foot[0], foot[1], foot[2]], 0.062, 0.045, q), c: [0.1, 0.11, 0.17], sign: true },
      { g: ball([0.05, 0.045, 0.12], s * foot[0], foot[1] - 0.03, foot[2] - 0.05, q), c: SHOE },
      { g: limb([s * 0.18, h + 0.47, lean], [s * 0.25, h + 0.26, (lean + hand[2]) / 2], 0.055, 0.045, q), c: [1, 1, 1], paint: true },
      { g: limb([s * 0.25, h + 0.26, (lean + hand[2]) / 2], [s * hand[0], hand[1], hand[2]], 0.04, 0.03, q), c: SKIN },
    ]),
    { g: limb([0, h + 0.08, 0.02], chest, 0.14, 0.165, q + 2).scale(1.1, 1, 0.8), c: [1, 1, 1], paint: true },
    { g: limb([0, h + 0.55, lean], [0, h + 0.64, lean], 0.05, 0.05, q), c: SKIN },
    { g: ball([0.085, 0.115, 0.1], 0, h + 0.72, lean - 0.01, q), c: SKIN },
    helmet ? { g: ball([0.125, 0.125, 0.145], 0, h + 0.77, lean + 0.01, q), c: [1, 1, 1], gloss: 0.9, paint: true } : { g: ball([0.093, 0.1, 0.105], 0, h + 0.755, lean + 0.015, q), c: HAIR, gloss: 0.4 },
  ];
}

/** Joins the pieces of a body; `aJ` tells the shader which limb a point belongs to. */
function figure(pieces: Piece[]) {
  const g = vehicle(pieces), j: number[] = [];
  for (const p of pieces) j.push(...new Array((p.g.index ?? p.g.attributes.position).count).fill(p.on ?? 0));
  return g.setAttribute('aJ', new T.Float32BufferAttribute(j, 1));
}

export const figures = (q: number) => ({ walker: figure(upright(false, false, q)), lady: figure(upright(true, true, q)), sitter: figure(seated(0.42, [0.12, 0.72, -0.4], [0.14, 0.09, -0.36], q)) });

/** How far a walker goes before turning round. */
export const STROLL = 24;

/** People: shirts in their own colour, trousers in one of a few, walking up and down when `walk` is set, else just breathing. */
export const peopleMaterial = (uni: Uni, walk: boolean) =>
  new T.ShaderMaterial({
    uniforms: uni,
    vertexShader: `uniform float uTime;${COPY}attribute vec4 aC;attribute vec4 aE;attribute float aJ;varying vec3 vW;varying vec3 vN;varying vec4 vC;varying vec3 vE;
void tilt(inout vec3 p,inout vec3 n,float y,float a){float c=cos(a),s=sin(a);p.y-=y;p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);p.y+=y;n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c);}
void main(){vC=aC;vE=vec3(0.);float k=iS.w;if(vC.a>1.5){vC.rgb*=iC.rgb;vC.a-=2.;}if(aE.a>.5)vC.rgb=k<.3?vec3(.07,.09,.17):k<.55?vec3(.03,.03,.04):k<.75?vec3(.3,.26,.2):k<.9?vec3(.13,.14,.16):vec3(.35,.34,.36);
 vec3 p=position,n=normal;float go=0.,way=0.;
${
  walk
    ? ` float s=mod(uTime*(.8+.55*fract(k*7.))+k*97.,${2 * STROLL}.),d=s<${STROLL}.?1.:-1.,ph=s*4.1;go=(s<${STROLL}.?s:${2 * STROLL}.-s)-${STROLL / 2}.;way=d;
 if(aJ>.5&&aJ<2.5){float o=aJ<1.5?1.:-1.;if(position.y<.47)tilt(p,n,.47,-.95*max(0.,cos(ph)*o));tilt(p,n,.86,.5*sin(ph)*o);}
 else if(aJ>2.5)tilt(p,n,1.36,(aJ<3.5?-.42:.42)*sin(ph));p.y+=.025*abs(cos(ph));p.x+=.012*sin(ph);`
    : ` float t=uTime*.9+k*40.;p.x+=.018*sin(t)*p.y;p.z+=.012*sin(t*.7)*p.y;if(aJ>2.5)tilt(p,n,1.36,.12+.16*sin(t*.8+aJ*2.)*step(.4,fract(k*5.)));`
}
 if(way>0.){p.xz=-p.xz;n.xz=-n.xz;}vN=turned(n);vW=placed(p)+vec3(0.,0.,go);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: THING_FS,
  });
