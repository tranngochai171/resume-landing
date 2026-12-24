import * as T from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIT, type DragonUni } from './dragonModel';
import { mkRng } from './pure';
import { BURN, FINISH, FIRE_R, newRace, PAD, SIZE, WARN, type CarKind, type Race } from './race';
import { canvasTex, radialTex, type Fonts } from './textures';
import type { Slice } from './yield';
import type { Fire } from './world';
import { spray } from './animate';

type RGB = [number, number, number];
/** A piece of a vehicle. Painted pieces take the vehicle's own colour, `sign` pieces light up through the sign sheet. */
export type Part = { g: T.BufferGeometry; c?: RGB; gloss?: number; e?: RGB; paint?: boolean; sign?: boolean };

/** Everything that is only on the road during a race. */
export type Track = {
  g: T.Group;
  cars: Record<CarKind, T.InstancedMesh>;
  tails: T.InstancedMesh;
  /** Seconds since each boost gate was taken (-1: not yet), and x, z and age of the dragon fires on the road. */
  uUse: { value: number[] };
  uB: { value: T.Vector3[] };
  balls: { s: T.Sprite; from: T.Vector3 }[];
  /** Seconds since the win, for the fireworks (-1: none). */
  uWin: { value: number };
};

/** Fires on the road at the same time, at most. */
const SLOTS = 3;
const FOG = 'uniform vec3 fogColor;uniform float fogDensity;float haze(vec3 w){float d=length(w-cameraPosition);return exp(-d*d*fogDensity*fogDensity);}';
const NOISE = 'float hs(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}';

// ---- Vehicles: built from parts, front towards -z, standing on y = 0 ----

export const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);

/** A panel drawn from the side as [forward, up] points and pulled out to width `w`, with rounded edges (`round` steps) and wheel arches. */
export function side(w: number, bevel: number, pts: [number, number][], arches: [number, number][] = [], round = 3) {
  const s = new T.Shape();
  pts.forEach(([f, y], i) => (i ? s.lineTo(f, y) : s.moveTo(f, y)));
  for (const [f, r] of arches) s.lineTo(f + r, pts[0][1]).absarc(f, pts[0][1], r, 0, Math.PI, false);
  s.closePath();
  const d = w - bevel * 2, g = new T.ExtrudeGeometry(s, { depth: d, bevelThickness: bevel, bevelSize: bevel, bevelSegments: round, curveSegments: 12 });
  return toCreasedNormals(g.translate(0, 0, -d / 2).rotateY(Math.PI / 2), 0.6);
}

/** Cells of the sign sheet: left, top, width, height in pixels of its 512 x 512. */
const SIGN = { cargo: [0, 0, 512, 128], route: [0, 128, 512, 96], ad: [0, 224, 512, 128], taxi: [0, 352, 256, 64], plate: [256, 352, 256, 64], stripes: [0, 416, 512, 64] } as const;
/** A lit sign facing back (+z). */
function sign(cell: keyof typeof SIGN, w: number, h: number, x: number, y: number, z: number) {
  const g = new T.PlaneGeometry(w, h).translate(x, y, z), [l, t, cw, ch] = SIGN[cell], uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (l + uv.getX(i) * cw) / 512, 1 - (t + (1 - uv.getY(i)) * ch) / 512);
  return g;
}

const signSheet = (fonts: Fonts) =>
  canvasTex(512, 512, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 512);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cell = (k: keyof typeof SIGN, text: string, font: string, col: string, bg: string, line?: string) => {
      const [x, y, w, h] = SIGN[k];
      g.fillStyle = bg;
      g.fillRect(x, y, w, h);
      if (line) {
        g.strokeStyle = line;
        g.lineWidth = 7;
        g.strokeRect(x + 9, y + 9, w - 18, h - 18);
      }
      g.font = font;
      g.fillStyle = col;
      g.fillText(text, x + w / 2, y + h / 2 + 4, w - 44);
    };
    cell('cargo', 'GIAO HÀNG 24H', `700 62px ${fonts.display}`, '#fff', '#1a0512', '#ff2d95');
    cell('route', '19 · BẾN THÀNH', `700 58px ${fonts.mono}`, '#ffb52e', '#0a0602');
    cell('ad', 'TOPY.DEV', `700 84px ${fonts.display}`, '#dffcff', '#03141c', '#00e5ff');
    cell('taxi', 'TAXI', `700 54px ${fonts.display}`, '#111', '#ffd75e');
    cell('plate', '51F-299.04', `700 40px ${fonts.mono}`, '#111', '#d9d4c4');
    const [sx, sy, sw, sh] = SIGN.stripes;
    for (let i = -1; i < 12; i++) {
      g.fillStyle = i % 2 ? '#ffce3a' : '#d3142a';
      g.beginPath();
      g.moveTo(sx + i * 46, sy + sh);
      g.lineTo(sx + i * 46 + 46, sy + sh);
      g.lineTo(sx + i * 46 + 92, sy);
      g.lineTo(sx + i * 46 + 46, sy);
      g.fill();
    }
    g.clearRect(sw, sy, 1, sh);
  });

const GLASS: RGB = [0.012, 0.016, 0.03], RED: RGB = [3, 0.1, 0.16], DARK: RGB = [0.025, 0.025, 0.035];

function wheels(x: number, r: number, zs: number[]): Part[] {
  return zs.flatMap((z) =>
    [-x, x].flatMap((wx): Part[] => [
      { g: new T.CylinderGeometry(r, r, 0.26, 20).rotateZ(Math.PI / 2).translate(wx, r, z), c: [0.015, 0.015, 0.02], gloss: 0.2 },
      { g: new T.TorusGeometry(r * 0.62, 0.025, 6, 24).rotateY(Math.PI / 2).translate(wx + Math.sign(wx) * 0.14, r, z), e: [0.2, 1.3, 1.7] },
    ]),
  );
}
const lamps = (x: number, y: number, z: number, w: number, h: number, e: RGB): Part[] => [-x, x].map((lx) => ({ g: box(w, h, 0.06, lx, y, z), e }));

const PARTS: Record<CarKind, () => Part[]> = {
  taxi: () => [
    { g: side(2.1, 0.07, [[-2.28, 0.32], [-2.33, 0.62], [-2.27, 0.96], [-1.6, 1.03], [1, 0.99], [2.02, 0.84], [2.32, 0.66], [2.28, 0.32]], [[1.45, 0.45], [-1.45, 0.45]]), paint: true, c: [1, 1, 1], gloss: 0.9 },
    { g: side(1.76, 0.05, [[-1.72, 1], [-0.98, 1.47], [0.3, 1.49], [1.12, 1]]), c: GLASS, gloss: 1 },
    { g: side(1.68, 0.04, [[-1.04, 1.47], [-0.9, 1.54], [0.2, 1.56], [0.36, 1.48]]), paint: true, c: [1, 1, 1], gloss: 0.9 },
    { g: box(1.84, 0.07, 0.06, 0, 0.88, 2.38), e: RED },
    ...lamps(0.8, 0.8, 2.385, 0.36, 0.13, RED),
    { g: box(1.8, 0.2, 0.12, 0, 0.42, 2.34), c: DARK },
    { g: sign('plate', 0.56, 0.14, 0, 0.62, 2.42), e: [0.8, 0.8, 0.8], sign: true },
    { g: box(1, 0.3, 0.26, 0, 1.72, 0.1), c: DARK },
    { g: sign('taxi', 0.96, 0.27, 0, 1.72, 0.235), e: [1.5, 1.3, 1], sign: true },
    ...lamps(0.72, 0.7, -2.38, 0.4, 0.12, [2.2, 2.4, 2.7]),
    ...wheels(0.95, 0.37, [1.45, -1.45]),
  ],
  van: () => [
    { g: side(2.3, 0.05, [[-2.8, 0.66], [-2.8, 2.7], [0.92, 2.7], [0.92, 0.66]]), paint: true, c: [1, 1, 1], gloss: 0.55 },
    { g: box(2, 0.26, 5.4, 0, 0.52, 0), c: DARK },
    { g: side(2.16, 0.07, [[1.05, 0.5], [1.05, 2.04], [1.75, 2.04], [2.46, 1.34], [2.78, 1.2], [2.8, 0.5]]), paint: true, c: [0.8, 0.8, 0.85], gloss: 0.9 },
    { g: side(2.2, 0.02, [[1.22, 1.36], [1.22, 1.92], [1.78, 1.92], [2.34, 1.36]]), c: GLASS, gloss: 1 },
    { g: box(0.03, 1.82, 0.02, 0, 1.68, 2.86), c: DARK },
    ...[-0.14, 0.14].map((x): Part => ({ g: box(0.04, 0.9, 0.05, x, 1.35, 2.88), c: [0.4, 0.42, 0.46], gloss: 0.9 })),
    { g: sign('cargo', 1.96, 0.5, 0, 2.18, 2.89), e: [1.25, 1.25, 1.25], sign: true },
    ...[-1, 1].map((s): Part => ({ g: sign('cargo', 3.2, 0.82, 0, 0, 1.165).rotateY((s * Math.PI) / 2).translate(0, 1.75, 0.95), e: [1.1, 1.1, 1.1], sign: true })),
    { g: sign('stripes', 2.1, 0.17, 0, 0.8, 2.89), e: [0.75, 0.75, 0.75], sign: true },
    ...lamps(1.02, 1.16, 2.88, 0.13, 0.46, RED),
    ...lamps(0.95, 2.66, 2.88, 0.14, 0.05, [2.4, 0.9, 0.15]),
    { g: sign('plate', 0.56, 0.14, 0, 0.55, 2.76), e: [0.8, 0.8, 0.8], sign: true },
    ...lamps(0.8, 0.85, -2.86, 0.4, 0.16, [2.2, 2.4, 2.7]),
    ...wheels(1, 0.42, [1.75, -1.9]),
  ],
  bus: () => [
    { g: side(2.7, 0.16, [[-5.24, 0.5], [-5.24, 2.94], [5.1, 2.94], [5.24, 2.2], [5.24, 0.5]], [[3.3, 0.6], [-3.1, 0.6]]), paint: true, c: [1, 1, 1], gloss: 0.8 },
    ...Array.from({ length: 7 }, (_, i): Part[] => [-1, 1].map((s) => ({ g: box(0.05, 0.86, 1.26, s * 1.335, 2.12, 4.35 - i * 1.4), c: GLASS, gloss: 1, e: (i * 5 + (s > 0 ? 2 : 0)) % 4 ? [0.72, 0.5, 0.28] : [0.2, 0.15, 0.12] }))).flat(),
    ...[-1, 1].map((s): Part => ({ g: box(0.04, 0.07, 10.2, s * 1.35, 1.4, 0), e: s > 0 ? [0.15, 1.2, 1.6] : [1.6, 0.2, 0.9] })),
    { g: box(2.04, 0.66, 0.05, 0, 2.12, 5.4), c: GLASS, gloss: 1, e: [0.3, 0.2, 0.12] },
    { g: sign('route', 2.2, 0.4, 0, 2.74, 5.42), e: [1.5, 1.5, 1.5], sign: true },
    { g: sign('ad', 1.72, 0.43, 0, 1.45, 5.42), e: [0.95, 0.95, 0.95], sign: true },
    { g: box(1.7, 0.3, 0.05, 0, 0.86, 5.4), c: DARK },
    ...lamps(1.1, 1.06, 5.41, 0.22, 0.62, RED),
    ...lamps(1.1, 1.5, 5.41, 0.22, 0.12, [2.4, 0.9, 0.15]),
    { g: sign('plate', 0.56, 0.14, 0, 0.6, 5.42), e: [0.8, 0.8, 0.8], sign: true },
    { g: box(1.5, 0.2, 3, 0, 3.18, -0.6), c: [0.3, 0.32, 0.36], gloss: 0.5 },
    ...lamps(0.9, 0.8, -5.42, 0.45, 0.2, [2.2, 2.4, 2.7]),
    ...wheels(1.22, 0.5, [3.1, -3.3]),
  ],
};
const PAINT: Record<CarKind, RGB[]> = {
  taxi: [[0.95, 0.62, 0.04], [0.03, 0.5, 0.26], [0.8, 0.83, 0.9]],
  van: [[0.75, 0.77, 0.85], [0.16, 0.2, 0.5], [0.62, 0.1, 0.28]],
  bus: [[0.02, 0.42, 0.4], [0.6, 0.14, 0.08], [0.1, 0.2, 0.5]],
};

export function vehicle(parts: Part[]) {
  return mergeGeometries(
    parts.map(({ g, c = DARK, gloss = 0.4, e = [0, 0, 0], paint, sign: lit }) => {
      const q = g.index ? g.toNonIndexed() : g;
      const fill = (v: number[]) => new T.Float32BufferAttribute(Array.from({ length: q.attributes.position.count }, () => v).flat(), 4);
      return q.setAttribute('aC', fill([...c, gloss + (paint ? 2 : 0)])).setAttribute('aE', fill([...e, lit ? 1 : 0]));
    }),
  );
}

const CAR_VS = `attribute vec4 aC;attribute vec4 aE;varying vec3 vW;varying vec3 vN;varying vec4 vC;varying vec4 vE;varying vec2 vUv;
void main(){vUv=uv;vC=aC;vE=aE;if(vC.a>1.5){vC.rgb*=instanceColor;vC.a-=2.;}vN=mat3(instanceMatrix)*normal;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const CAR_FS = LIT + `uniform sampler2D uSign;varying vec4 vC;varying vec4 vE;varying vec2 vUv;
void main(){vec3 e=vE.rgb;if(vE.a>.5)e*=texture2D(uSign,vUv).rgb;
 gl_FragColor=vec4(fog(lit(vC.rgb,normalize(vN),vC.a,.3,mix(.35,1.,smoothstep(.1,.9,vW.y)))+e),1.);}`;

// ---- Boost gates: three leaning hoops and running chevrons on the road ----

const GATE_VS = `attribute vec4 aP;uniform float uUse[UN];varying vec3 vW;varying vec2 vUv;varying float vO;varying float vK;
void main(){vUv=uv;vO=aP.w;float u=uUse[int(aP.z)];vK=u<0.?0.:min(1.,u/.55);
 vec3 p=position;p.x=aP.x+(p.x-aP.x)*(1.+vK*.7);p.y*=1.+vK*.5;vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const GATE_FS = FOG + `uniform float uTime;varying vec3 vW;varying vec2 vUv;varying float vO;varying float vK;
void main(){vec3 c;if(vO<0.){vec2 q=vUv*2.-1.;float f=fract(vUv.y*4.+abs(q.x)*.9-uTime*2.6),b=smoothstep(.0,.12,f)*smoothstep(.55,.35,f);
  c=vec3(.12,1.25,.72)*(b*.9+.12)*smoothstep(1.,.8,abs(q.x))*smoothstep(1.,.7,abs(q.y));}
 else c=vec3(.3,2.1,1.25)*(.42+.75*pow(.5+.5*sin(uTime*9.-vO*1.7),3.));
 c*=mix(.22,1.,smoothstep(4.,34.,length(vW-cameraPosition)));
 gl_FragColor=vec4(c*(1.+vK*2.5)*(1.-vK)*haze(vW),1.);}`;

function gateGeo(pads: Race['pads']) {
  const s = new T.Shape(([[-2.6, 0], [-2.6, 1.5], [-1.6, 2.65], [1.6, 2.65], [2.6, 1.5], [2.6, 0], [2.48, 0], [2.48, 1.45], [1.55, 2.53], [-1.55, 2.53], [-2.48, 1.45], [-2.48, 0]] as const).map(([x, y]) => new T.Vector2(x, y)));
  const hoop = new T.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }).rotateX(-0.42);
  return mergeGeometries(
    pads.flatMap((p, i) =>
      [-1, 0, 1, 2].map((o) => {
        const g = (o < 0 ? new T.PlaneGeometry(PAD[0] * 2, PAD[1] * 2).rotateX(-Math.PI / 2).toNonIndexed() : hoop.clone()).translate(p.x, o < 0 ? 0.06 : 0, p.z + (o < 0 ? 0 : 3.4 - o * 3));
        g.deleteAttribute('normal');
        return g.setAttribute('aP', new T.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [p.x, p.z, i, o]).flat(), 4));
      }),
    ),
  );
}

// ---- Dragon fire on the road: a column of light marks the spot, then it burns ----

const BLAZE = `attribute vec4 aB;uniform vec3 uB[${SLOTS}];varying vec3 vW;varying vec2 vUv;varying float vT;varying float vS;`;
const MARK_VS = BLAZE + `void main(){vec3 b=uB[int(aB.x)];vUv=uv;vT=b.z;vS=aB.y;vW=vec3(b.x+position.x,position.y,b.y+position.z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const MARK_FS = FOG + NOISE + `uniform float uTime;varying vec3 vW;varying vec2 vUv;varying float vT;varying float vS;
void main(){float warn=smoothstep(-${WARN.toFixed(2)},-${(WARN - 0.12).toFixed(2)},vT)*smoothstep(.12,0.,vT),burn=smoothstep(0.,.1,vT)*smoothstep(${BURN.toFixed(2)},${(BURN - 0.6).toFixed(2)},vT),blink=.55+.45*sin(uTime*30.);vec3 c;
 if(vS<.5){float up=1.-vUv.y;c=vec3(2.2,.55,.08)*up*up*(.35+.65*vn(vec2(vUv.x*42.,vUv.y*3.-uTime*7.)))*warn*blink*.62;}
 else{vec2 q=vUv*2.-1.;float r=length(q),a=atan(q.y,q.x);float ring=smoothstep(.07,.0,abs(r-.9))+smoothstep(.05,.0,abs(r-.62))*step(.4,fract(a*1.91+uTime*1.4));
  c=vec3(2.4,.6,.1)*ring*warn*blink+vec3(1.7,.5,.08)*burn*smoothstep(1.,.1,r)*(.45+.55*vn(q*3.+uTime*2.));}
 gl_FragColor=vec4(c*haze(vW),1.);}`;
const FLAME_VS = BLAZE + `uniform float uTime;void main(){vec3 b=uB[int(aB.x)];vUv=uv;vT=b.z;vS=aB.y;float k=smoothstep(0.,.16,b.z)*smoothstep(${BURN.toFixed(2)},${(BURN - 0.55).toFixed(2)},b.z);
 float h=(2.6+2.4*vS)*k*(.85+.15*sin(uTime*11.+vS*40.));vW=vec3(b.x+aB.z+position.x*(1.9+vS)*k+sin(uTime*5.+vS*30.+position.y*2.)*.25*position.y,position.y*h,b.y+aB.w);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const FLAME_FS = FOG + NOISE + `uniform float uTime;varying vec3 vW;varying vec2 vUv;varying float vT;varying float vS;
void main(){float x=abs(vUv.x*2.-1.),y=vUv.y,n=vn(vec2(vUv.x*3.+vS*37.,y*2.4-uTime*3.6))*.62+vn(vec2(vUv.x*8.+vS*11.,y*5.5-uTime*6.))*.38;
 float s=smoothstep(.0,.42,(1.-y)*(1.05-x*x)-(1.-n)*(.28+y*.55));
 gl_FragColor=vec4(mix(vec3(1.5,.2,.02),vec3(2.1,1.25,.4),s*(1.-y*.8))*s*.6*haze(vW),1.);}`;

function perSlot(build: (i: number) => [T.BufferGeometry, number, number, number][]) {
  return mergeGeometries(
    Array.from({ length: SLOTS }, (_, i) => build(i).map(([g, seed, x, z]) => g.setAttribute('aB', new T.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [i, seed, x, z]).flat(), 4)))).flat(),
  );
}

// ---- Fireworks over the avenue when the rider wins, in the gap of sky seen from where the bike rolls out ----

const BURSTS = 14, SPARKS = 170, ROLLOUT = FINISH - 146;
const WORK_VS = `attribute vec2 aF;uniform float uWin;uniform float uScale;varying vec3 vC;float h(float n){return fract(sin(n*91.7)*43758.55);}
void main(){float t=uWin-aF.x*.32-h(aF.x)*.3,cy=floor(max(t,0.)/4.5),id=aF.x+cy*31.;t=t<0.?-1.:mod(t,4.5);
 float d=48.+h(id+.7)*95.,k=1.-exp(-t*2.4);vec3 o=vec3((h(id)-.5)*21.,d*(.3+.42*h(id+.3)),${ROLLOUT.toFixed(1)}-d);
 vec3 p=o+position*(9.+.055*d)*k-vec3(0.,.8*t*t,0.);float f=t<0.?0.:min(1.,1.5*exp(-t*.95))*smoothstep(4.4,3.,t)*(t>1.3?.35+.65*step(.45,h(aF.y+floor(uWin*22.))):1.);
 float q=h(id+.5);vC=(q<.28?vec3(2.2,.25,1.1):q<.55?vec3(.2,1.6,2.1):q<.8?vec3(2.3,1.5,.35):vec3(.35,2.1,1.1))*f+vec3(.5)*exp(-t*9.)*step(0.,t);
 vec4 mv=viewMatrix*vec4(p,1.);gl_PointSize=f*(.2+.8*k)*uScale*(.9+h(aF.y)*.8)/max(1.,-mv.z);gl_Position=projectionMatrix*mv;}`;
const WORK_FS = 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(vC*smoothstep(.5,.0,r),1.);}';

/**
 * Builds the race course on the avenue: traffic, boost gates, fires, the finish line and the fireworks. Hidden outside a race.
 * Uses none of the city's seeded random numbers.
 */
export async function buildTrack(scene: T.Scene, du: DragonUni, fonts: Fonts, slice: Slice): Promise<Track> {
  const g = new T.Group(), { cars: list, pads } = newRace(), rnd = mkRng(5);
  g.visible = false;
  scene.add(g);
  const add = <M extends T.Object3D>(o: M) => {
    o.frustumCulled = false;
    g.add(o);
    return o;
  };
  const glow = (vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>, opts: T.ShaderMaterialParameters = {}) =>
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uTime: du.uTime, fogColor: du.fogColor, fogDensity: du.fogDensity, ...uniforms }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, ...opts });

  const carM = new T.ShaderMaterial({ vertexShader: CAR_VS, fragmentShader: CAR_FS, uniforms: { ...du, uSign: { value: signSheet(fonts) } } });
  const cars = {} as Track['cars'];
  for (const k of Object.keys(PARTS) as CarKind[]) {
    const mine = list.filter((c) => c.kind === k);
    cars[k] = add(new T.InstancedMesh(vehicle(PARTS[k]()), carM, mine.length));
    mine.forEach((_, i) => cars[k].setColorAt(i, new T.Color(...PAINT[k][i % 3])));
    await slice();
  }
  // Tail lights smeared over the wet road behind each vehicle.
  const smear = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.05, 0.42);
  const soft = radialTex(128, [[0, 'rgba(255,255,255,.95)'], [0.35, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]);
  const tails = add(new T.InstancedMesh(smear, new T.MeshBasicMaterial({ map: soft, color: new T.Color(0.45, 0.03, 0.05), transparent: true, depthWrite: false, blending: T.AdditiveBlending }), list.length));

  const uUse = { value: pads.map(() => -1) };
  add(new T.Mesh(gateGeo(pads), glow(GATE_VS.replace('UN', String(pads.length)), GATE_FS, { uUse })));
  await slice();

  const uB = { value: Array.from({ length: SLOTS }, () => new T.Vector3(0, 0, BURN)) };
  add(new T.Mesh(perSlot(() => [[new T.CylinderGeometry(FIRE_R, FIRE_R, 9, 40, 1, true).translate(0, 4.5, 0), 0, 0, 0], [new T.PlaneGeometry(FIRE_R * 2.1, FIRE_R * 2.1).rotateX(-Math.PI / 2).translate(0, 0.08, 0), 1, 0, 0]]), glow(MARK_VS, MARK_FS, { uB })));
  add(
    new T.Mesh(
      perSlot((s) =>
        Array.from({ length: 11 }, (_, i) => {
          const a = i * 2.4, r = FIRE_R * 0.82 * Math.sqrt((i + 0.4) / 11);
          return [new T.PlaneGeometry(1, 1, 1, 5).translate(0, 0.5, 0), (i * 0.37 + s * 0.21) % 1, Math.cos(a) * r, Math.sin(a) * r];
        }),
      ),
      glow(FLAME_VS, FLAME_FS, { uB }),
    ),
  );
  const ballM = new T.SpriteMaterial({ map: radialTex(128, [[0, 'rgba(255,255,235,1)'], [0.18, 'rgba(255,214,120,1)'], [0.42, 'rgba(255,120,24,.55)'], [1, 'rgba(255,60,0,0)']]), color: new T.Color(1.7, 1.5, 1.3), transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const balls = uB.value.map(() => {
    const s = add(new T.Sprite(ballM));
    s.scale.set(7, 7, 1);
    s.visible = false;
    return { s, from: new T.Vector3() };
  });
  await slice();

  // The finish: a curtain of light across the market's arch.
  const curtain = canvasTex(1024, 512, (c, W, H) => {
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 32; x++)
        if ((x + y) % 2) {
          c.fillStyle = `rgba(255,255,255,${0.75 - y * 0.2})`;
          c.fillRect(x * 32, y * 32, 32, 32);
          c.fillRect(x * 32, H - (y + 1) * 32, 32, 32);
        }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 210px ${fonts.display}`;
    c.shadowColor = '#ffc53d';
    c.shadowBlur = 40;
    c.fillStyle = '#ffe9b0';
    c.fillText('ĐÍCH', W / 2, H / 2 + 8);
  });
  add(new T.Mesh(new T.PlaneGeometry(16, 8), new T.MeshBasicMaterial({ map: curtain, color: new T.Color(1.1, 0.85, 0.45), transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }))).position.set(0, 4.1, FINISH);

  const uWin = { value: -1 }, dirs: number[] = [], ids: number[] = [];
  for (let i = 0; i < BURSTS * SPARKS; i++) {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u) * (0.86 + rnd() * 0.14);
    dirs.push(Math.cos(a) * r, u, Math.sin(a) * r);
    ids.push(Math.floor(i / SPARKS), rnd());
  }
  const work = new T.BufferGeometry();
  work.setAttribute('position', new T.Float32BufferAttribute(dirs, 3));
  work.setAttribute('aF', new T.Float32BufferAttribute(ids, 2));
  add(new T.Points(work, glow(WORK_VS, WORK_FS, { uWin, uScale: { value: 1500 } })));
  await slice();
  return { g, cars, tails, uUse, uB, balls, uWin };
}

const M = new T.Matrix4(), Z = new T.Vector3();

/** Puts everything where the race says it is. New fireballs leave from `mouth`. */
export function animTrack(K: Track, R: Race, dt: number, t: number, mouth: T.Vector3, F: Fire) {
  const at = { taxi: 0, van: 0, bus: 0 };
  R.cars.forEach((c, i) => {
    const sway = Math.sin(t * 1.3 + i * 2.1);
    M.makeRotationY(sway * 0.012).setPosition(c.x + sway * 0.06, 0, c.z);
    K.cars[c.kind].setMatrixAt(at[c.kind]++, M);
    M.makeScale(SIZE[c.kind][0] * 2.3, 1, 9).setPosition(c.x, 0, c.z + SIZE[c.kind][1]);
    K.tails.setMatrixAt(i, M);
  });
  for (const o of [...Object.values(K.cars), K.tails]) o.instanceMatrix.needsUpdate = true;
  R.pads.forEach((p, i) => (K.uUse.value[i] = p.used ? Math.max(0, K.uUse.value[i] + dt) : -1));
  if (K.uWin.value >= 0) K.uWin.value += dt;
  K.uB.value.forEach((u, i) => {
    const f = R.fires.find((o) => o.n % SLOTS === i), { s, from } = K.balls[i], flying = !!f && f.t < 0;
    if (f) u.set(f.x, f.z, f.t);
    else u.z = BURN;
    if (flying && !s.visible) from.copy(mouth);
    s.visible = flying;
    if (!f) return;
    if (!flying) {
      // Embers over the flames.
      const a = Math.random() * 6.3, r = FIRE_R * Math.sqrt(Math.random());
      if (Math.random() < dt * 45) spray(F, 1, [f.x + Math.cos(a) * r, 0.6, f.z + Math.sin(a) * r], [0, 7, 0], 5, 0.5, 0.8);
      return;
    }
    const k = 1 + f.t / WARN;
    s.position.lerpVectors(from, Z.set(f.x, 0.6, f.z), k);
    s.position.y += Math.sin(k * Math.PI) * 5;
    spray(F, 3, [s.position.x, s.position.y, s.position.z], [0, 0, 0], 3, 1.5, 0.45);
  });
}
