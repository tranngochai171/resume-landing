import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Uni } from './world';
import type { Slice } from './yield';
import { BODY, DS, SPINE } from './flight';
import { fetchModel, fetchPicture, type Model, type Upload } from './models';
import { radialTex } from './textures';
import { hair, taper, type Lock, type P3 } from './hair';

/** Uniforms every dragon material shares by reference. */
export type DragonUni = {
  uTime: { value: number };
  fogColor: { value: T.Color };
  fogDensity: { value: number };
  /** Spine samples and side vectors (flight.ts poseSpine), refreshed every frame. */
  uP: { value: Float32Array };
  uS: { value: Float32Array };
  /** Fire strength 0..1 and the mouth it lights the body from. */
  uFire: { value: number };
  uMouth: { value: T.Vector3 };
  /** How far the hair and whiskers trail behind the head's own turning, in head space. */
  uLag: { value: T.Vector3 };
};
export type Leg = { upper: T.Group; fore: T.Group; foot: T.Group; sx: number; front: boolean; d: number };
export type DragonModel = {
  g: T.Group;
  uni: DragonUni;
  head: T.Group;
  jaw: T.Group;
  legs: Leg[];
  pearl: T.Group;
  /** Gives it its sculpted head and legs. It is not seen before that. */
  wear: (s: Sculpture, maxAniso: number, upload: Upload) => Promise<void>;
};
/** Pieces of the sculpture: where their corners and triangles start in the lists, and how many there are. */
export type Piece = 'head' | 'jaw' | 'upper' | 'fore' | 'foot';
export type About = { scale: number; eye: [number, number, number, number, number]; parts: Record<Piece, [number, number, number, number]> };
/** The head and the legs, sculpted in Blender (scripts/dragon), with their colours and the directions their skin faces. */
export type Sculpture = { model: Model<About>; pictures: ImageBitmap[] };

/** The sculpture, or nothing if it does not come: then only the pearl flies, and spits the fire. */
export const fetchDragon = (): Promise<Sculpture | null> =>
  Promise.all([fetchModel<About>('dragon.bin'), ...['dragon.webp', 'dragon-bumps.webp'].map((f) => fetchPicture(f, { colorSpaceConversion: 'none' }))]).then(
    ([model, ...pictures]) => ({ model: model as Model<About>, pictures: pictures as ImageBitmap[] }),
    (e) => (console.warn('[city] dragon', e), null),
  );

/** Head units are this much larger in the world. */
export const HEAD = 1.5;

// ---- Shaders ----

// Puts a point of the straight rest body (x = side, y = up, z = -distance behind the neck) onto the live spine.
const BEND = `uniform vec3 uP[${SPINE}];uniform vec3 uS[${SPINE}];
void bend(vec3 b,vec3 n,out vec3 w,out vec3 wn,out vec3 tail){
 float q=clamp(-b.z/${DS.toFixed(2)}+1.,0.,${(SPINE - 1.001).toFixed(3)});int i=int(q);float f=q-float(i);
 vec3 a=uP[max(i-1,0)],p=uP[i],c=uP[min(i+1,${SPINE - 1})],d=uP[min(i+2,${SPINE - 1})],k2=2.*a-5.*p+4.*c-d,k3=3.*(p-c)+d-a;
 vec3 P=p+.5*f*(c-a+f*(k2+f*k3));tail=normalize(c-a+f*(2.*k2+3.*f*k3));
 vec3 s=mix(uS[i],uS[min(i+1,${SPINE - 1})],f);s=normalize(s-tail*dot(s,tail));vec3 u=cross(s,tail);
 w=P+s*b.x+u*b.y;wn=s*n.x+u*n.y-tail*n.z;}
`;

// Night-city light: violet sky, warm street below, pink neon on the left kerb and cyan on the right, plus its own fire.
export const LIT = `uniform vec3 fogColor;uniform float fogDensity;uniform float uFire;uniform vec3 uMouth;varying vec3 vW;varying vec3 vN;
vec3 env(vec3 r){float h=r.y;vec3 c=mix(vec3(.11,.045,.15),vec3(.02,.016,.05),smoothstep(0.,.6,h));
 float side=abs(r.x),band=exp(-abs(h-.06)*4.5);c+=(r.x<0.?vec3(1.15,.24,.66):vec3(.18,.86,1.15))*band*side*.85;
 float win=pow(abs(sin(atan(r.z,r.x)*13.)),6.)*smoothstep(-.05,.1,h)*smoothstep(.75,.2,h);c+=vec3(1.,.68,.38)*win*.34;
 return c+vec3(1.,.55,.26)*exp(-abs(h+.12)*7.)*.3;}
vec3 lit(vec3 alb,vec3 n,float gloss,float metal,float ao){
 vec3 v=normalize(cameraPosition-vW),L=vec3(.33,.78,.53);float nv=clamp(dot(n,v),0.,1.);
 vec3 dif=mix(vec3(.21,.10,.15),vec3(.20,.17,.36),n.y*.5+.5)+vec3(1.,.93,.84)*.78*max(0.,dot(n,L));
 dif+=vec3(1.,.2,.58)*.42*max(0.,-n.x)+vec3(.14,.78,1.)*.36*max(0.,n.x)+vec3(1.,.55,.27)*.34*max(0.,-n.y);
 vec3 fd=uMouth-vW;dif+=vec3(1.5,.52,.12)*uFire*(.3+.7*max(0.,dot(n,normalize(fd))))/(1.+dot(fd,fd)*.012);
 vec3 F=mix(vec3(.045),alb,metal);F+=(1.-F)*pow(1.-nv,5.)*.7;
 float sp=pow(max(0.,dot(n,normalize(v+L))),mix(10.,90.,gloss))*mix(.12,1.7,gloss);
 return (alb*dif*(1.-metal*.45)+F*(env(reflect(-v,n))*mix(.5,1.5,gloss)+vec3(1.,.92,.8)*sp))*ao;}
vec3 fog(vec3 c){float d=length(vW-cameraPosition);return mix(c,fogColor,clamp(1.-exp(-d*d*fogDensity*fogDensity),0.,1.));}
`;

const BODY_VS = BEND + 'varying vec3 vW;varying vec3 vN;varying vec3 vT;varying vec2 vUv;void main(){vUv=uv;bend(position,normal,vW,vN,vT);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}';

/** Columns of scales around the body. */
const COLS = 22;

// Roof-tile scales: each row's rounded tips lie over the next row. The belly has broad plates instead.
const BODY_FS = LIT + `varying vec3 vT;varying vec2 vUv;
void main(){vec3 N=normalize(vN),Tl=normalize(vT-N*dot(vT,N)),B=cross(N,Tl);
 vec2 q=vUv*vec2(1.,${COLS}.);vec2 fw=fwidth(vUv*vec2(1.,0.))+vec2(0.,length(fwidth(vW))*3.5);float lod=smoothstep(.3,1.,max(fw.x,fw.y));
 float side=abs(vUv.y-.5)*2.,bel=smoothstep(.665,.7,side);
 float r0=floor(q.x),cover=9.,e=1.,id=0.;vec2 dl=vec2(0.);
 for(int k=1;k>=0;k--){float row=r0-float(k),off=.5*mod(row,2.),cy=floor(q.y+off)+.5-off;vec2 d=vec2(q.x-row,q.y-cy);float wy=abs(d.y)*2.,lim=1.7-.7*wy*wy;
  if(k==1&&d.x>lim){cover=d.x-lim;continue;}
  dl=vec2(d.x/1.7,d.y*2.);e=lim-d.x;id=fract(sin(dot(vec2(row,mod(cy+off,${COLS}.)),vec2(12.9898,78.233)))*43758.5453);break;}
 float shade=mix(.22,1.,smoothstep(0.,.42,cover)),lip=smoothstep(.16,.02,e);
 vec3 n=N+(-Tl*(.34-.95*lip)+B*(dl.y*.5+.1*sign(dl.y)*smoothstep(.0,.2,abs(dl.y)))+(id-.5)*.22*B)*(1.-lod)*(1.-bel);
 float pf=fract(q.x*.5),crease=smoothstep(0.,.1,pf)*smoothstep(1.,.93,pf);
 n+=Tl*((pf-.5)*.75)*bel*(1.-lod);n=normalize(n);
 vec3 alb=mix(vec3(.3,.014,.012),vec3(.6,.035,.02),smoothstep(.02,.36,side));alb=mix(alb,vec3(.8,.11,.03),smoothstep(.4,.68,side));
 float leaf=mix(lip*.9,.16,lod)*(1.-bel);alb*=mix((.7+.5*id)*mix(.62,1.12,dl.x),.88,lod);alb=mix(alb,vec3(1.,.55,.12),leaf);
 alb=mix(alb,vec3(.9,.66,.3)*(.93+.1*sin(vUv.x*3.7)),bel);
 float ao=mix(mix(shade,mix(.35,1.,crease),bel),.86,lod);
 gl_FragColor=vec4(fog(lit(alb,n,mix(.62,.34,bel),mix(mix(.14,.62,leaf),.08,bel),ao)),1.);}`;

const RIGID_VS = 'varying vec3 vW;varying vec3 vN;varying vec2 vUv;varying float vSide;void main(){vUv=uv;vSide=position.x;vN=vec3(0.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';

// Red lacquer and gold leaf. The pictures show the left half of each piece, the right half is its mirror image.
const SKIN_FS = LIT + `uniform mat4 modelMatrix;uniform sampler2D uSkin;uniform sampler2D uBumps;varying vec2 vUv;varying float vSide;
void main(){vec3 n=texture2D(uBumps,vUv).xyz*2.-1.,alb=texture2D(uSkin,vUv).rgb;n.x*=vSide<0.?-1.:1.;
 float gold=smoothstep(.28,.5,alb.g/(alb.r+.004))*smoothstep(.36,.2,alb.b/(alb.r+.004));
 gl_FragColor=vec4(fog(lit(alb,normalize(mat3(modelMatrix)*n),mix(.6,.66,gold),mix(.12,.62,gold),1.)),1.);}`;

const PLAIN_VS = 'varying vec3 vW;varying vec3 vN;varying vec2 vUv;void main(){vUv=uv;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';

// Slit-pupil eye, looking along the mesh's +z.
const EYE_FS = LIT + `uniform float uTime;varying vec3 vO;
void main(){vec3 n=normalize(vN),p=normalize(vO);float r=length(p.xy),a=atan(p.y,p.x);
 float slit=smoothstep(.0,.05,abs(p.x)-.13*sqrt(max(0.,1.-p.y*p.y/.42))*step(p.y*p.y,.42));
 float fib=.7+.3*sin(a*38.+sin(a*9.)*2.);vec3 iris=mix(vec3(1.9,1.15,.2),vec3(1.25,.28,.03),smoothstep(.12,.62,r))*fib;
 vec3 c=mix(iris*(.75+.5*uFire),vec3(.012,.004,.004),1.-slit);c=mix(c,vec3(.05,.015,.012),smoothstep(.62,.7,r)+step(p.z,0.));
 vec3 v=normalize(cameraPosition-vW);float f=pow(1.-max(0.,dot(n,v)),4.);
 c+=env(reflect(-v,n))*(.25+f)+vec3(1.)*pow(max(0.,dot(reflect(-v,n),vec3(.33,.78,.53))),140.)*2.5;
 gl_FragColor=vec4(fog(c),1.);}`;

// Hair flutters more towards its tips and trails behind the head's turns.
const FLOW = `attribute vec2 aF;uniform float uTime;uniform vec3 uLag;
vec3 flow(vec3 p){float t=uv.y,k=t*t*aF.y;return p+vec3(sin(uTime*2.7+aF.x+t*4.2)+.4*sin(uTime*6.1+aF.x*2.+t*7.),cos(uTime*2.2+aF.x*1.7+t*3.6)+.35*sin(uTime*5.3+aF.x*3.+t*8.),0.)*k*.085+uLag*k;}
`;
const HAIR_VARY = 'varying vec3 vW;varying vec3 vN;varying vec3 vT;varying vec2 vUv;varying float vPh;';
const HAIR_BENT_VS = BEND + FLOW + HAIR_VARY + 'void main(){vUv=uv;vPh=aF.x;bend(flow(position),normal,vW,vN,vT);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}';
const HAIR_RIGID_VS = FLOW + HAIR_VARY + 'void main(){vUv=uv;vPh=aF.x;vN=mat3(modelMatrix)*normal;vT=-modelMatrix[2].xyz;vec4 w=modelMatrix*vec4(flow(position),1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
// A lock is a bundle of strands, each round for itself, and they end one after the other.
const HAIR_FS = LIT + `uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;varying vec3 vT;varying vec2 vUv;varying float vPh;
void main(){float t=vUv.y,u=vUv.x*14.+vPh+.5*sin(t*5.+vPh*3.),g=fract(u),id=fract(sin(floor(u)*12.99+vPh*78.23)*43758.55),lod=smoothstep(.2,.8,fwidth(vUv.x)*14.);if(t>.66+.36*id)discard;
 vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-vW),t3=normalize(vT);n=normalize(n+normalize(cross(n,t3)+1e-4)*(g-.5)*1.1*(1.-lod));
 vec3 a=mix(uA,uB,smoothstep(0.,.5,t));a=mix(a,uC,smoothstep(.45,1.,t+.25*(id-.5)))*(.62+.6*fract(vPh*7.31))*mix((.62+.5*id)*(.6+.4*sin(g*3.1416)),.8,lod);
 vec3 c=lit(a,normalize(n+v*.4),.3,0.,mix(.35,1.,smoothstep(0.,.3,t)));float th=dot(t3,normalize(v+vec3(.33,.78,.53)));
 c+=a*pow(max(0.,1.-th*th),40.)*.5+a*.13*(1.+2.*uFire);gl_FragColor=vec4(fog(c),1.);}`;

// Dorsal fin: thin flame-shaped blades, lit through from behind.
const FIN_VS = BEND + 'uniform float uTime;varying vec3 vW;varying vec3 vN;varying vec3 vT;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float k=uv.y*uv.y;p.x+=(sin(uTime*4.1+p.z*.33)+.5*sin(uTime*7.3+p.z*.9))*.3*k;bend(p,normal,vW,vN,vT);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}';
const FIN_FS = LIT + `varying vec3 vT;varying vec2 vUv;
void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-vW);float t=vUv.y;
 vec3 a=mix(vec3(.3,.03,.02),vec3(.95,.24,.04),smoothstep(0.,.45,t));a=mix(a,vec3(1.,.74,.28),smoothstep(.45,1.,t));
 float rib=.5+.5*cos((vUv.x-.5)*30.*(1.-t*.55));a*=.62+.5*rib;
 vec3 c=lit(a,n,.3,.05,mix(.45,1.,smoothstep(0.,.25,t)))+a*pow(max(0.,dot(-v,vec3(.33,.78,.53))),2.)*.8+a*.12*(1.+2.*uFire);
 gl_FragColor=vec4(fog(c),1.);}`;

const WHISKER_FS = LIT + `varying vec3 vT;varying vec2 vUv;varying float vPh;
void main(){float t=vUv.y;vec3 a=mix(vec3(.6,.04,.02),vec3(.97,.64,.2),smoothstep(.02,.5,t));gl_FragColor=vec4(fog(lit(a,normalize(vN),.6,.3,mix(.5,1.,smoothstep(0.,.06,t)))+a*.1),1.);}`;

// The pearl the dragon chases: mother-of-pearl colours that drift with the viewing angle, lit from inside.
const PEARL_FS = LIT + `uniform float uTime;
void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW);float f=1.-max(0.,dot(n,v));
 vec3 c=mix(vec3(.62,.55,.5),.42+.4*cos(6.283*(f*1.1+n.y*.3+vec3(0.,.33,.67)+uTime*.07)),.25+.5*f)*(.87+.25*n.y);
 c+=env(reflect(-v,n))*.45+vec3(1.5)*pow(max(0.,dot(reflect(-v,n),vec3(.33,.78,.53))),50.)+vec3(1.,.62,.2)*pow(f,3.)*1.1+vec3(1.,.8,.5)*smoothstep(60.,140.,length(vW-cameraPosition));gl_FragColor=vec4(c,1.);}`;

// The dragon's glow on the wet road right below it.
const POOL_VS = BEND + 'varying vec3 vW;varying vec2 vUv;varying float vH;void main(){vUv=uv;vec3 n,t;bend(vec3(0.,0.,position.z),vec3(0.,1.,0.),vW,n,t);vH=vW.y;vW=vec3(vW.x+position.x,.07,vW.z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}';
const POOL_FS = `uniform float fogDensity;uniform float uFire;varying vec3 vW;varying vec2 vUv;varying float vH;
void main(){float x=vUv.x*2.-1.,a=exp(-x*x*3.5)*smoothstep(0.,.08,vUv.y)*smoothstep(1.,.75,vUv.y)*exp(-max(0.,vH-10.)*.035)*smoothstep(11.,10.4,abs(vW.x));
 a*=.8+.2*sin(vW.z*.9+vW.x*.7);float d=length(vW-cameraPosition);a*=exp(-d*d*fogDensity*fogDensity);
 gl_FragColor=vec4(vec3(1.,.5,.13)*a*(.17+.5*uFire),1.);}`;

// ---- Body shape ----

const GIRTH: [number, number][] = [[0, 1.95], [0.05, 1.9], [0.1, 2.25], [0.165, 2.95], [0.25, 2.8], [0.37, 3.05], [0.49, 2.75], [0.59, 3.0], [0.69, 2.4], [0.79, 1.72], [0.9, 0.95], [1, 0.3]];
/** Body radius `d` units behind the neck. */
function girth(d: number) {
  const u = Math.max(0, Math.min(1, d / BODY));
  let i = 0;
  while (i < GIRTH.length - 2 && GIRTH[i + 1][0] < u) i++;
  const [a, b] = [GIRTH[i], GIRTH[i + 1]], f = (u - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * f * f * (3 - 2 * f);
}

function bodyGeo() {
  const SEG = 236, RAD = 30, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let row = 0;
  for (let i = 0; i <= SEG; i++) {
    const d = (i / SEG) * BODY, r = girth(d), dr = (girth(d + 0.4) - girth(d - 0.4)) / 0.8;
    if (i) row += BODY / SEG / (r * 0.3);
    for (let j = 0; j <= RAD; j++) {
      // The angle starts under the belly, so the texture seam hides in the plain belly plates.
      const a = (j / RAD) * Math.PI * 2, sx = Math.sin(a), cy = -Math.cos(a), ridge = 0.09 * Math.exp(-(((a - Math.PI) / 0.2) ** 2));
      pos.push(sx * r, cy * r * (cy > 0 ? 1.06 + ridge : 0.92), -d);
      const l = Math.hypot(sx, cy, dr);
      nor.push(sx / l, cy / l, dr / l);
      uv.push(row, j / RAD);
      if (i < SEG && j < RAD) {
        const o = i * (RAD + 1) + j;
        idx.push(o, o + RAD + 1, o + 1, o + 1, o + RAD + 1, o + RAD + 2);
      }
    }
  }
  return geo(pos, nor, uv, idx);
}

function geo(pos: number[], nor: number[], uv: number[], idx: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function finGeo() {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], NV = 8;
  for (let d = 9, i = 0; d < BODY - 3; i++) {
    const r = girth(d), h = (0.75 + r * 0.72) * (i % 3 === 1 ? 1.22 : 0.92), w = 0.75 + r * 0.42, b = pos.length / 3;
    for (let k = 0; k <= NV; k++) {
      const t = k / NV, half = (w / 2) * Math.pow(1 - t, 0.75) * (1 + 0.7 * t), y = r * 0.98 + h * (t - 0.16 * t * t), z = -d - h * 0.85 * Math.pow(t, 1.5);
      for (const s of [1, -1]) {
        pos.push(0, y, z + s * half);
        nor.push(1, 0, 0);
        uv.push(s > 0 ? 0 : 1, t);
      }
      if (k < NV) idx.push(b + k * 2, b + k * 2 + 1, b + k * 2 + 2, b + k * 2 + 1, b + k * 2 + 3, b + k * 2 + 2);
    }
    d += w * 0.72;
  }
  return geo(pos, nor, uv, idx);
}

/** Small deterministic noise, so the city's own seeded sequence is left alone. */
const rand = (i: number) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A lock like a flame: from `at` along `way`, waving to `side` and back. */
const flame = (at: P3, way: P3, side: P3, L: number, wave: number, w: number, i: number): Lock => ({
  pts: Array.from({ length: 6 }, (_, k) => {
    const t = k / 5, s = wave * L * Math.sin(t * 6.6 + rand(i + 211) * 1.6) * t;
    return [at[0] + way[0] * L * t + side[0] * s, at[1] + way[1] * L * t + side[1] * s, at[2] + way[2] * L * t + side[2] * s];
  }),
  w,
});

/** Mane: long locks rooted all over the back and sides of the neck, flowing along the body. */
function maneLocks(): Lock[] {
  return Array.from({ length: 300 }, (_, i) => {
    const a = (rand(i) * 2 - 1) * 2.0, d = -1.5 + rand(i + 500) * 14, r = girth(d), L = (8 + 6.5 * rand(i + 900)) * (1 - 0.4 * Math.abs(a / 2)), sw = (rand(i + 300) - 0.5) * 2.4, ox = Math.sin(a), oy = Math.cos(a), lift = 1.1 + rand(i + 700) * 1.7;
    const q = (o: number, b: number, s: number): P3 => [ox * (r * 0.86 + o) + oy * s, oy * (r * 0.9 + o) - ox * s, -d - b];
    return { pts: [q(0, 0, 0), q(lift * 0.8, L * 0.2, sw * 0.4), q(lift, L * 0.42, -sw * 0.2), q(lift * 0.95, L * 0.68, sw * 0.6), q(lift * 0.75 + 0.5, L, -sw * 0.5)], w: 0.36 + rand(i + 40) * 0.26 };
  });
}

/** Flame-shaped tuft at the end of the tail. */
function tailLocks(): Lock[] {
  return Array.from({ length: 72 }, (_, i) => {
    const a = i * 2.399, d = BODY - 9 + rand(i) * 8.5, L = 9 + rand(i + 60) * 8, o = (0.6 + 1.7 * rand(i + 20)) * (1 + Math.abs(Math.cos(a)) * 0.9), ox = Math.sin(a) * 0.55, oy = Math.cos(a), r = girth(d) * 0.8;
    return { pts: [[ox * r, oy * r, -d], [ox * (r + o), oy * (r + o), -d - L * 0.3], [ox * (r + o * 0.9), oy * (r + o * 0.85), -d - L * 0.55], [ox * (r + o * 1.2), oy * (r + o * 1.25), -d - L * 0.78], [ox * o * 0.7, oy * o * 0.75, -d - L]] as P3[], w: 0.5 + rand(i + 9) * 0.28 };
  });
}

/** One piece of the sculpture, which holds the left half only: with its mirror image it is whole. */
export function both({ about: { scale, parts }, list }: Sculpture['model'], piece: Piece) {
  const [from, n, start, count] = parts[piece], at = list(Int16Array, 'position'), spot = list(Uint16Array, 'uv'), tri = list(Uint16Array, 'index');
  const pos = new Float32Array(n * 6), uv = new Uint16Array(n * 4), index = new Uint16Array(count * 2);
  for (let i = 0; i < n * 3; i++) {
    pos[i] = (at[from * 3 + i] / 32767) * scale;
    pos[n * 3 + i] = i % 3 ? pos[i] : -pos[i];
  }
  uv.set(spot.subarray(from * 2, (from + n) * 2));
  uv.copyWithin(n * 2, 0, n * 2);
  // Seen in a mirror, a triangle goes round the other way.
  for (let i = 0; i < count; i++) {
    index[i] = tri[start + i];
    index[count + i] = n + tri[start + i - (i % 3) + ((3 - (i % 3)) % 3)];
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2, true));
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}

const sides = <V>(f: (sx: number) => V[]) => [-1, 1].flatMap(f);

/**
 * Builds the dragon: a scaled body skinned to a live spine in its vertex shader, mane, whiskers, dorsal fin and tail
 * tuft, and places for the sculpted head with its hinged jaw and the four jointed legs, which arrive later (`wear`).
 * Uses none of the city's seeded random numbers. Poses itself in dragon.ts.
 */
export async function buildDragonModel(scene: T.Scene, uni: Uni, slice: Slice): Promise<DragonModel> {
  const du: DragonUni = {
    uTime: uni.uTime,
    fogColor: uni.fogColor,
    fogDensity: uni.fogDensity,
    uP: { value: new Float32Array(SPINE * 3) },
    uS: { value: new Float32Array(SPINE * 3) },
    uFire: { value: 0 },
    uMouth: { value: new T.Vector3() },
    uLag: { value: new T.Vector3() },
  };
  const mat = (vertexShader: string, fragmentShader: string, extra: Record<string, unknown> = {}, opts: T.ShaderMaterialParameters = {}) => {
    const more = Object.fromEntries(Object.entries(extra).map(([k, value]) => [k, { value }]));
    return new T.ShaderMaterial({ uniforms: { ...du, ...more }, vertexShader, fragmentShader, ...opts });
  };
  const C = (r: number, g: number, b: number) => new T.Color(r, g, b), DS2 = { side: T.DoubleSide };
  const blank = () => new T.DataTexture(new Uint8Array(4), 1, 1);
  const bodyM = mat(BODY_VS, BODY_FS), skinM = mat(RIGID_VS, SKIN_FS, { uSkin: blank(), uBumps: blank() });
  const fire = { uA: C(0.34, 0.03, 0.02), uB: C(0.95, 0.25, 0.04), uC: C(1, 0.72, 0.26) };
  const maneM = mat(HAIR_BENT_VS, HAIR_FS, fire, DS2), tuftM = mat(HAIR_RIGID_VS, HAIR_FS, fire, DS2), beardM = mat(HAIR_RIGID_VS, HAIR_FS, { uA: C(0.55, 0.3, 0.1), uB: C(0.9, 0.6, 0.22), uC: C(1, 0.9, 0.66) }, DS2);
  const eyeM = mat('varying vec3 vW;varying vec3 vN;varying vec3 vO;void main(){vO=position;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', EYE_FS);

  const g = new T.Group();
  g.visible = false;
  scene.add(g);
  /** Meshes on the live spine have no meaningful bounding sphere, so they are never culled. */
  const bent = (geometry: T.BufferGeometry, m: T.Material) => {
    const o = new T.Mesh(geometry, m);
    o.frustumCulled = false;
    g.add(o);
  };
  const put = (par: T.Object3D, geometry: T.BufferGeometry, m: T.Material) => {
    const o = new T.Mesh(geometry, m);
    par.add(o);
    return o;
  };
  // The pieces of the sculpture, with nothing to see yet: only their skin, for its shader to be compiled.
  const bare = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(9, 3)).setAttribute('uv', new T.Float32BufferAttribute(6, 2));
  const worn: Record<Piece, T.Mesh[]> = { head: [], jaw: [], upper: [], fore: [], foot: [] };
  const place = (par: T.Object3D, piece: Piece) => worn[piece].push(put(par, bare, skinM));
  bent(bodyGeo(), bodyM);
  bent(finGeo(), mat(FIN_VS, FIN_FS, {}, DS2));
  await slice();
  bent(hair(maneLocks(), 16), maneM);
  await slice();
  bent(hair(tailLocks(), 16), maneM);
  const pool = new T.PlaneGeometry(17, BODY, 1, 70);
  pool.rotateX(-Math.PI / 2);
  pool.translate(0, 0, -BODY / 2);
  bent(pool, mat(POOL_VS, POOL_FS, {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
  await slice();

  const head = new T.Group(), jaw = new T.Group();
  head.scale.setScalar(HEAD);
  g.add(head);
  place(head, 'head');
  jaw.position.set(0, -0.5, -0.2);
  head.add(jaw);
  place(jaw, 'jaw');
  const eyes = [-1, 1].map(() => put(head, new T.SphereGeometry(1, 24, 18), eyeM));

  // Whiskers that grow out of the nose and the lip.
  const whiskers = sides((s) =>
    ([[0.13, 13, [[0.62, 0.84, 3.3], [1.3, 0.84, 4.1], [2.5, 0.7, 4.25], [3.8, 0.35, 3.0], [4.8, -0.25, 0.5], [5.4, -0.6, -2.9], [5.4, -0.1, -6.6], [4.9, 0.8, -9.4]]], [0.1, 7, [[0.7, 0.16, 3.3], [1.35, -0.06, 3.9], [2.1, -0.5, 3.5], [2.8, -0.95, 1.9], [3.2, -1.1, -0.4], [3.2, -0.8, -2.8]]]] as [number, number, P3[]][]).map(([r, L, pts], k) => {
      const w = taper(pts.map(([x, y, z]) => [x * s, y, z]), (t) => r * (1 - t) ** 0.8 + 0.015, 40, 8);
      w.setAttribute('aF', new T.Float32BufferAttribute(Array.from({ length: w.attributes.position.count }, () => [s + k * 2 + 2, L]).flat(), 2));
      return w;
    }),
  );
  put(head, mergeGeometries(whiskers), mat(HAIR_RIGID_VS, WHISKER_FS));
  // Flames all around the back of the cheeks, short ones over long ones.
  const cheeks = sides((s) =>
    Array.from({ length: 44 }, (_, i) => {
      const a = -1.45 + ((i % 22) / 21) * 2.6, long = i < 22, c = Math.cos(a), h = Math.sin(a), L = (long ? 4 : 2.2) + rand(i + 5) * 1.9;
      return flame([s * (0.72 + 0.56 * c), 0.05 + 1.12 * h, (long ? -1.5 : -0.95) - rand(i + 80) * 0.5], [s * (0.3 + 0.36 * c), 0.42 * h - 0.05, -0.86], [s * h * 0.6, c, 0.3], L, 0.075, 0.27 + rand(i + 33) * 0.12, i);
    }),
  );
  put(head, hair(cheeks, 14), tuftM);
  // The beard: tufts all along the jaw, and a long one at the chin.
  const beard = sides((s) => [
    ...Array.from({ length: 24 }, (_, i) => {
      const z = 3.55 - (i / 23) * 3.5, x = 0.4 + 0.62 * Math.min(1, (3.6 - z) / 2.4) - rand(i + 20) * 0.18;
      return flame([s * x, -0.86 + rand(i + 3) * 0.12, z], [s * 0.34, -0.62, -0.7], [s * 0.8, 0.5, 0], 1.25 + rand(i) * 1.1 + (3.5 - z) * 0.22, 0.09, 0.17 + rand(i + 3) * 0.08, i);
    }),
    ...Array.from({ length: 9 }, (_, i) => flame([s * rand(i + 60) * 0.34, -1.08, 3.75 - rand(i + 50) * 0.7], [s * 0.1, -0.66, -0.74], [s, 0.2, 0], 2.4 + rand(i + 9) * 1.9, 0.08, 0.17 + rand(i + 13) * 0.08, i + 40)),
  ]);
  put(jaw, hair(beard, 12), beardM);
  await slice();

  // Four legs, all cut from the same pieces, with flames at the elbows.
  const elbow = hair(Array.from({ length: 18 }, (_, i) => {
    const a = (i / 17 - 0.5) * 2.2, x = Math.sin(a);
    return flame([x * 0.62, -3.5 + rand(i + 7) * 1.7, -0.5], [x * 0.3, 0.32, -0.9], [0.5, 0.8, 0.2], 2.6 + rand(i) * 2.6, 0.08, 0.26, i);
  }), 12);
  const legs: Leg[] = [];
  for (const front of [true, false])
    for (const sx of [-1, 1]) {
      const upper = new T.Group(), fore = new T.Group(), foot = new T.Group();
      g.add(upper);
      place(upper, 'upper');
      put(upper, elbow, tuftM);
      fore.position.y = -3.7;
      upper.add(fore);
      place(fore, 'fore');
      foot.position.y = -3.35;
      fore.add(foot);
      place(foot, 'foot');
      upper.scale.setScalar(front ? 0.98 : 1.08);
      legs.push({ upper, fore, foot, sx, front, d: front ? BODY * 0.165 : BODY * 0.59 });
    }

  // The flaming pearl it chases: flames stream back from it towards the dragon.
  const pearl = new T.Group();
  scene.add(pearl);
  put(pearl, new T.SphereGeometry(1.15, 32, 24), mat(PLAIN_VS, PEARL_FS));
  put(
    pearl,
    hair(
      Array.from({ length: 46 }, (_, i): Lock => {
        const a = i * 2.399, o = 0.35 + 0.75 * rand(i + 11), x = Math.cos(a), y = Math.sin(a), L = 2.6 + rand(i + 3) * 3.4;
        return { pts: [[x * o, y * o, 0.45 - o * 0.5], [x * (o + 0.5), y * (o + 0.5), -L * 0.3], [x * (o + 0.45), y * (o + 0.5) + 0.2, -L * 0.65], [x * o * 0.4, y * o * 0.4 + 0.3, -L]], w: 0.2 + rand(i + 60) * 0.16 };
      }),
      8,
    ),
    mat(HAIR_RIGID_VS, HAIR_FS.replace('a*.13*(1.+2.*uFire)', 'a*1.15'), fire, DS2),
  );
  const halo = new T.Sprite(new T.SpriteMaterial({ map: radialTex(128, [[0, 'rgba(255,240,200,.85)'], [0.2, 'rgba(255,200,110,.4)'], [1, 'rgba(255,150,40,0)']]), color: new T.Color(0.6, 0.52, 0.42), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  halo.scale.set(10, 10, 1);
  pearl.add(halo);
  const wear: DragonModel['wear'] = async ({ model, pictures }, maxAniso, upload) => {
    for (const i of [0, 1]) {
      const map = new T.Texture(pictures[i]), u = skinM.uniforms[i ? 'uBumps' : 'uSkin'];
      map.flipY = false;
      map.anisotropy = maxAniso;
      map.needsUpdate = true;
      await upload(map);
      u.value.dispose();
      u.value = map;
    }
    for (const piece of Object.keys(worn) as Piece[]) {
      const geometry = both(model, piece);
      worn[piece].forEach((o) => (o.geometry = geometry));
    }
    bare.dispose();
    const [x, y, z, r, turn] = model.about.eye;
    eyes.forEach((e, i) => {
      const s = i ? 1 : -1;
      e.position.set(s * x, y, z);
      e.rotation.y = s * turn;
      e.scale.setScalar(r);
    });
    g.visible = true;
  };
  return { g, uni: du, head, jaw, legs, pearl, wear };
}

export { girth };
