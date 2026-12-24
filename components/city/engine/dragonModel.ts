import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Uni } from './world';
import type { Slice } from './yield';
import { BODY, DS, SPINE } from './flight';
import { radialTex } from './textures';
import { cap, ell, hair, sculpt, smax, smin, taper, type Lock, type P3, type Sdf } from './sculpt';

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
export type DragonModel = { g: T.Group; uni: DragonUni; head: T.Group; jaw: T.Group; eyes: T.Mesh[]; legs: Leg[]; pearl: T.Group };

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
 vec3 alb=mix(vec3(.3,.12,.025),vec3(.9,.53,.1),smoothstep(.02,.36,side));alb=mix(alb,vec3(1.,.74,.3),smoothstep(.4,.68,side));
 alb*=mix((.66+.55*id)*mix(.62,1.12,dl.x),.88,lod);alb=mix(alb,alb*vec3(.55,.42,.4),lip*.55*(1.-lod));
 alb=mix(alb,vec3(.88,.7,.36)*(.93+.1*sin(vUv.x*3.7)),bel);
 float ao=mix(mix(shade,mix(.35,1.,crease),bel),.86,lod);
 gl_FragColor=vec4(fog(lit(alb,n,mix(.62,.34,bel),mix(.62,.08,bel),ao)),1.);}`;

const RIGID_VS = 'attribute vec2 aA;varying vec3 vW;varying vec3 vN;varying vec3 vO;varying vec3 vNo;varying vec2 vA;void main(){vA=aA;vO=position;vNo=normal;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';

// Pebbled reptile skin from a cellular pattern in the volume (no UV seams); bare wet flesh where aA.y says so.
const SKIN_FS = LIT + `uniform mat4 modelMatrix;uniform float uFq;varying vec3 vO;varying vec3 vNo;varying vec2 vA;
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec4 cells(vec3 p){vec3 b=floor(p-.5),o=vec3(0.);float d1=9.,d2=9.;
 for(int i=0;i<8;i++){vec3 c=b+vec3(float(i&1),float((i>>1)&1),float(i>>2));vec3 q=c+.5+(h3(c+40.)-.5)*.72-p;float d=dot(q,q);if(d<d1){d2=d1;d1=d;o=q;}else if(d<d2)d2=d;}
 return vec4(o,sqrt(d2)-sqrt(d1));}
void main(){vec3 No=normalize(vNo);float fl=smoothstep(.3,.7,vA.y);
 vec4 c=cells(vO*uFq);vec3 tg=c.xyz-No*dot(c.xyz,No);float lod=smoothstep(.3,.9,length(fwidth(vO))*uFq);
 float k=(1.-lod)*(1.-fl),groove=smoothstep(0.,.2,c.w);
 vec3 n=normalize(mat3(modelMatrix)*normalize(No-tg*1.15*k));
 float down=smoothstep(.75,-.75,No.y);
 vec3 alb=mix(vec3(.42,.18,.035),vec3(.92,.55,.12),smoothstep(0.,.42,down));alb=mix(alb,vec3(.95,.72,.34),smoothstep(.5,1.,down));
 alb*=mix(1.,(.45+.55*groove)*(1.12-.5*dot(c.xyz,c.xyz)),k);
 alb=mix(alb,vec3(.4,.035,.04),fl);
 gl_FragColor=vec4(fog(lit(alb,n,mix(.5,.95,fl),mix(.5,0.,fl),pow(vA.x,1.4))),1.);}`;

const PLAIN_VS = 'varying vec3 vW;varying vec3 vN;varying vec2 vUv;void main(){vUv=uv;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
// Horn, teeth and claws: root to tip colour, growth rings on the horns.
const BONE_FS = LIT + `uniform vec3 uA;uniform vec3 uB;uniform float uRing;varying vec2 vUv;
void main(){vec3 n=normalize(vN);float r=sin(vUv.y*uRing+sin(vUv.x*12.566)*.8);vec3 a=mix(uA,uB,smoothstep(.05,.85,vUv.y))*(1.+.16*r*step(1.,uRing))*(.92+.08*sin(vUv.x*75.));
 gl_FragColor=vec4(fog(lit(a,n,.72,.05,mix(.5,1.,smoothstep(0.,.12,vUv.y)))),1.);}`;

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
const HAIR_FS = LIT + `uniform vec3 uA;uniform vec3 uB;uniform vec3 uC;varying vec3 vT;varying vec2 vUv;varying float vPh;
void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-vW),t3=normalize(vT);float t=vUv.y;
 vec3 a=mix(uA,uB,smoothstep(0.,.5,t));a=mix(a,uC,smoothstep(.5,1.,t))*(.62+.6*fract(vPh*7.31));a*=.8+.2*sin(vUv.x*31.+vPh*9.)+.14*sin(vUv.x*83.+vPh*5.+t*3.);
 vec3 c=lit(a,normalize(n+v*.5),.25,0.,mix(.4,1.,smoothstep(0.,.3,t)));float th=dot(t3,normalize(v+vec3(.33,.78,.53)));
 c+=a*pow(max(0.,1.-th*th),40.)*.55+a*.13*(1.+2.*uFire);gl_FragColor=vec4(fog(c),1.);}`;

// Dorsal fin: thin flame-shaped blades, lit through from behind.
const FIN_VS = BEND + 'uniform float uTime;varying vec3 vW;varying vec3 vN;varying vec3 vT;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float k=uv.y*uv.y;p.x+=(sin(uTime*4.1+p.z*.33)+.5*sin(uTime*7.3+p.z*.9))*.3*k;bend(p,normal,vW,vN,vT);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}';
const FIN_FS = LIT + `varying vec3 vT;varying vec2 vUv;
void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-vW);float t=vUv.y;
 vec3 a=mix(vec3(.3,.03,.02),vec3(.95,.24,.04),smoothstep(0.,.45,t));a=mix(a,vec3(1.,.74,.28),smoothstep(.45,1.,t));
 float rib=.5+.5*cos((vUv.x-.5)*30.*(1.-t*.55));a*=.62+.5*rib;
 vec3 c=lit(a,n,.3,.05,mix(.45,1.,smoothstep(0.,.25,t)))+a*pow(max(0.,dot(-v,vec3(.33,.78,.53))),2.)*.8+a*.12*(1.+2.*uFire);
 gl_FragColor=vec4(fog(c),1.);}`;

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

/** Mane: long locks rooted all over the back and sides of the neck, flowing along the body. */
function maneLocks(): Lock[] {
  return Array.from({ length: 270 }, (_, i) => {
    const a = (rand(i) * 2 - 1) * 2.0, d = -1.5 + rand(i + 500) * 14, r = girth(d), L = (8 + 6.5 * rand(i + 900)) * (1 - 0.4 * Math.abs(a / 2)), sw = (rand(i + 300) - 0.5) * 2.2, ox = Math.sin(a), oy = Math.cos(a), lift = 1.1 + rand(i + 700) * 1.5;
    const q = (o: number, b: number, s: number): P3 => [ox * (r * 0.86 + o) + oy * s, oy * (r * 0.9 + o) - ox * s, -d - b];
    return { pts: [q(0, 0, 0), q(lift * 0.8, L * 0.22, sw * 0.2), q(lift, L * 0.55, sw), q(lift * 0.75 + 0.5, L, -sw * 0.5)], w: 0.24 + rand(i + 40) * 0.17 };
  });
}

/** Flame-shaped tuft at the end of the tail. */
function tailLocks(): Lock[] {
  return Array.from({ length: 64 }, (_, i) => {
    const a = i * 2.399, d = BODY - 9 + rand(i) * 8.5, L = 9 + rand(i + 60) * 8, o = (0.6 + 1.7 * rand(i + 20)) * (1 + Math.abs(Math.cos(a)) * 0.9), ox = Math.sin(a) * 0.55, oy = Math.cos(a), r = girth(d) * 0.8;
    return { pts: [[ox * r, oy * r, -d], [ox * (r + o), oy * (r + o), -d - L * 0.3], [ox * (r + o * 1.25), oy * (r + o * 1.25), -d - L * 0.62], [ox * o * 0.7, oy * o * 0.75, -d - L]] as P3[], w: 0.42 + rand(i + 9) * 0.25 };
  });
}

// ---- Head, legs ----

const EYE: P3 = [1.02, 0.98, 1.42], EYE_R = 0.45, GAZE = 0.98;
const GS = Math.sin(GAZE), GC = Math.cos(GAZE);

/** Skull with the upper jaw: brow ridges sweeping back, eye sockets, snarling muzzle, flared nostrils, lips, ears. */
const skull: Sdf = (x0, y, z) => {
  const x = Math.abs(x0);
  let d = ell(x, y, z, [0, 0.5, -0.9], [1.5, 1.25, 1.85]);
  d = smin(d, cap(x, y, z, [0, 0.1, -1.4], [0, -0.1, -3.4], 1.28, 1.12), 0.8);
  d = smin(d, cap(x * 0.86, y * 1.16, z, [0, 0.14, 0.4], [0, 0.12, 4.6], 1.1, 0.76), 0.7);
  d = smin(d, ell(x, y, z, [0, 0.72, 1.3], [0.95, 0.72, 1.5]), 0.5);
  d = smin(d, ell(x, y, z, [0, 0.34, 5.0], [0.96, 0.52, 0.7]), 0.35);
  d = smin(d, ell(x, y, z, [0.54, 0.7, 5.0], [0.42, 0.36, 0.62]), 0.22);
  d = smin(d, cap(x, y, z, [0, 1.16, 0.9], [0, 0.74, 4.4], 0.3, 0.15), 0.35);
  // Brow: heavy ridge from the bridge of the nose over the eye, ending in a swept-back point.
  d = smin(d, cap(x, y, z, [0.5, 1.22, 2.7], [1.3, 1.72, 1.0], 0.24, 0.4), 0.26);
  d = smin(d, cap(x, y, z, [1.3, 1.72, 1.0], [1.95, 2.3, -1.2], 0.4, 0.07), 0.24);
  // Cheek bone, jaw muscle and a pointed ear.
  d = smin(d, ell(x, y, z, [1.3, 0.02, 0.0], [0.8, 0.72, 1.3]), 0.5);
  d = smin(d, cap(x, y, z, [1.75, 0.25, -0.5], [2.5, 0.35, -2.1], 0.34, 0.05), 0.35);
  d = smin(d, cap(x, y, z, [1.45, 1.15, -1.0], [2.55, 1.6, -2.7], 0.32, 0.05), 0.3);
  // Lips curling over the fangs.
  d = smin(d, cap(x, y, z, [1.12, -0.36, 0.2], [0.98, -0.4, 3.0], 0.27, 0.2), 0.22);
  d = smin(d, cap(x, y, z, [0.98, -0.4, 3.0], [0.84, -0.2, 4.8], 0.2, 0.24), 0.2);
  d = smin(d, cap(x, y, z, [0.84, -0.2, 4.8], [0, -0.16, 5.52], 0.24, 0.2), 0.2);
  d = smin(d, ell(x, y, z, [0.84, -0.1, 4.3], [0.3, 0.42, 0.42]), 0.2);
  // Eyelids: a ball around the eye with an almond-shaped opening along its gaze, slanted into a scowl.
  const ex = x - EYE[0], ey = y - EYE[1], ez = z - EYE[2], out = ex * GS + ez * GC, across = ex * GC - ez * GS;
  d = smin(d, Math.sqrt(ex * ex + ey * ey + ez * ez) - EYE_R - 0.1, 0.16);
  d = smax(d, -ell(across, ey + across * 0.3 + 0.02, out, [0, 0, 0.55], [0.44, 0.25, 0.6]), 0.05);
  // Nostrils and palate are carved out.
  d = smax(d, -cap(x, y, z, [0.7, 0.74, 5.42], [0.5, 0.62, 4.8], 0.15, 0.08), 0.1);
  d = smax(d, -ell(x, y, z, [0, -0.86, 2.7], [0.76, 0.72, 2.75]), 0.16);
  // Snarl wrinkles along the side of the muzzle.
  const wr = Math.max(0, 1 - Math.abs(y - 0.42) / 0.5) * Math.max(0, 1 - Math.abs(z - 3.55) / 1.35) * Math.min(1, x * 1.6);
  return d + 0.05 * wr * Math.sin(z * 9.5 + y * 3);
};

/** Lower jaw around its hinge. */
const lowerJaw: Sdf = (x0, y, z) => {
  const x = Math.abs(x0);
  let d = cap(x, y, z, [1.18, -0.12, -0.1], [0.98, -0.42, 2.2], 0.44, 0.32);
  d = smin(d, cap(x, y, z, [0.98, -0.42, 2.2], [0.7, -0.36, 4.1], 0.32, 0.28), 0.2);
  d = smin(d, cap(x, y, z, [0.7, -0.36, 4.1], [0, -0.34, 4.75], 0.28, 0.32), 0.2);
  d = smin(d, ell(x, y, z, [0, -0.7, 2.1], [0.88, 0.26, 2.35]), 0.3);
  d = smin(d, ell(x, y, z, [0, -0.7, 4.4], [0.42, 0.4, 0.55]), 0.25);
  d = smin(d, ell(x, y, z, [0, -0.45, -0.5], [1.15, 0.6, 1.2]), 0.4);
  return smax(d, -ell(x, y, z, [0, 0.12, 2.35], [0.62, 0.6, 2.3]), 0.12);
};

// Limbs hang from their joint along -y; +z is forward.
const upperArm: Sdf = (x, y, z) => {
  let d = cap(x, y, z, [0, 0.2, 0], [0, -3.6, 0], 1.25, 0.76);
  d = smin(d, ell(x, y, z, [0, -1.1, 0.4], [1.12, 1.75, 1.12]), 0.5);
  d = smin(d, ell(x, y, z, [0, -2.1, -0.55], [0.7, 1.2, 0.62]), 0.4);
  return smin(d, ell(x, y, z, [0, -3.7, -0.12], [0.82, 0.8, 0.92]), 0.4);
};
const foreArm: Sdf = (x, y, z) => {
  let d = cap(x, y, z, [0, 0.1, 0], [0, -3.3, 0], 0.76, 0.48);
  d = smin(d, ell(x, y, z, [0, -0.95, 0.24], [0.8, 1.3, 0.84]), 0.4);
  return smin(d, cap(x, y, z, [0, -0.6, -0.5], [0, -3.0, -0.3], 0.3, 0.2), 0.25);
};
const TOES: { k0: P3; k1: P3; k2: P3; dir: P3; r: number }[] = [-1.5, -0.5, 0.5, 1.5].map((i) => {
  const a = i * 0.46, s = Math.sin(a), c = Math.cos(a), l = 1.12 - Math.abs(i) * 0.08;
  return { k0: [s * 0.6, -0.76, 0.35 + c * 0.55], k1: [s * (0.6 + l), -0.5, 0.35 + c * (0.55 + l)], k2: [s * (1.35 + l), -0.98, 0.35 + c * (1.3 + l)], dir: [s, -0.55, c], r: 0.33 };
});
TOES.push({ k0: [0, -0.6, -0.2], k1: [0, -0.5, -0.95], k2: [0, -0.95, -1.5], dir: [0, -0.8, -0.7], r: 0.28 });
const foot: Sdf = (x, y, z) => {
  let d = cap(x, y, z, [0, 0.1, 0], [0, -0.55, 0.25], 0.5, 0.56);
  d = smin(d, ell(x, y, z, [0, -0.72, 0.5], [0.88, 0.42, 0.86]), 0.3);
  for (const t of TOES) {
    let q = cap(x, y, z, t.k0, t.k1, t.r, t.r * 0.8);
    q = smin(q, ell(x, y, z, t.k1, [t.r * 1.05, t.r, t.r * 1.05]), 0.1);
    q = smin(q, cap(x, y, z, t.k1, t.k2, t.r * 0.8, t.r * 0.68), 0.1);
    d = smin(d, q, 0.14);
  }
  return d;
};

const add3 = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const claw = (at: P3, dir: P3, L: number, r: number) => taper([add3(at, dir, -0.1), [at[0] + dir[0] * L * 0.5, at[1] + dir[1] * L * 0.35, at[2] + dir[2] * L * 0.5], [at[0] + dir[0] * L * 0.8, at[1] + dir[1] * L * 0.85, at[2] + dir[2] * L * 0.8], [at[0] + dir[0] * L * 0.78, at[1] + dir[1] * L * 1.5, at[2] + dir[2] * L * 0.78]], (t) => r * Math.pow(1 - t, 0.8) + 0.008, 8, 7);
/** Slightly curved tooth: `up` = +1 for the lower jaw, -1 for the upper one. */
const toothGeo = (x: number, y: number, z: number, L: number, r: number, up: number) => taper([[x, y - up * 0.12, z], [x * 1.03, y + up * L * 0.5, z + L * 0.1], [x * 1.0, y + up * L, z - L * 0.12]], (t) => r * Math.pow(1 - t, 0.7) + 0.006, 6, 6);
const both = (f: (sx: number) => T.BufferGeometry[]) => [-1, 1].flatMap(f);

/**
 * Builds the dragon: a scaled body skinned to a live spine in its vertex shader, a sculpted head with a
 * hinged jaw, four jointed five-clawed legs, mane, whiskers, dorsal fin and tail tuft. Uses none of the
 * city's seeded random numbers. Poses itself in dragon.ts.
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
  const bodyM = mat(BODY_VS, BODY_FS), headM = mat(RIGID_VS, SKIN_FS, { uFq: 4.4 }), legM = mat(RIGID_VS, SKIN_FS, { uFq: 3 });
  const toothM = mat(PLAIN_VS, BONE_FS, { uA: C(0.62, 0.46, 0.24), uB: C(0.95, 0.9, 0.78), uRing: 0 }), clawM = mat(PLAIN_VS, BONE_FS, { uA: C(0.34, 0.2, 0.09), uB: C(0.07, 0.045, 0.04), uRing: 0 }), hornM = mat(PLAIN_VS, BONE_FS, { uA: C(0.2, 0.1, 0.05), uB: C(0.86, 0.72, 0.5), uRing: 70 });
  const fire = { uA: C(0.34, 0.03, 0.02), uB: C(0.95, 0.25, 0.04), uC: C(1, 0.72, 0.26) };
  const maneM = mat(HAIR_BENT_VS, HAIR_FS, fire, DS2), tuftM = mat(HAIR_RIGID_VS, HAIR_FS, fire, DS2), beardM = mat(HAIR_RIGID_VS, HAIR_FS, { uA: C(0.55, 0.3, 0.1), uB: C(0.9, 0.6, 0.22), uC: C(1, 0.9, 0.66) }, DS2);
  const eyeM = mat('varying vec3 vW;varying vec3 vN;varying vec3 vO;void main(){vO=position;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', EYE_FS);

  const g = new T.Group();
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
  bent(bodyGeo(), bodyM);
  bent(finGeo(), mat(FIN_VS, FIN_FS, {}, DS2));
  await slice();
  bent(hair(maneLocks()), maneM);
  await slice();
  bent(hair(tailLocks()), maneM);
  const pool = new T.PlaneGeometry(17, BODY, 1, 70);
  pool.rotateX(-Math.PI / 2);
  pool.translate(0, 0, -BODY / 2);
  bent(pool, mat(POOL_VS, POOL_FS, {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
  await slice();

  const head = new T.Group(), jaw = new T.Group();
  head.scale.setScalar(HEAD);
  g.add(head);
  put(head, await sculpt(skull, [-2.85, -1.5, -4.7], [2.85, 2.6, 5.95], 0.115, slice, (x, y, z, ny) => (ny < -0.25 && Math.abs(x) < 0.76 && z > -0.2 && z < 5.0 && y > -0.75 && y < 0.2 ? 1 : 0)), headM);
  jaw.position.set(0, -0.5, -0.2);
  head.add(jaw);
  put(jaw, await sculpt(lowerJaw, [-1.8, -1.35, -1.95], [1.8, 0.5, 5.25], 0.12, slice, (x, y, z, ny) => (ny > 0.15 && Math.abs(x) < 0.72 && z > 0 && z < 4.4 ? 1 : 0)), headM);

  // Teeth: small ones along the lips, big canines near the front.
  const upperTeeth = both((s) => {
    const t = [toothGeo(s * 0.8, -0.4, 4.32, 1.2, 0.2, -1), toothGeo(s * 0.52, -0.28, 5.05, 0.42, 0.11, -1), toothGeo(s * 0.2, -0.27, 5.28, 0.36, 0.1, -1)];
    for (let z = 0.9, i = 0; z < 4.0; z += 0.36, i++) t.push(toothGeo(s * (0.99 - 0.03 * z), -0.5, z, i % 3 === 1 ? 0.62 : 0.4, 0.12, -1));
    return t;
  });
  put(head, mergeGeometries(upperTeeth), toothM);
  const lowerTeeth = both((s) => {
    const t = [toothGeo(s * 0.62, -0.16, 4.12, 1.0, 0.18, 1), toothGeo(s * 0.32, -0.12, 4.52, 0.36, 0.1, 1)];
    for (let z = 0.7, i = 0; z < 3.7; z += 0.36, i++) t.push(toothGeo(s * (0.99 - 0.06 * z), -0.14 - 0.02 * z, z, i % 3 === 0 ? 0.52 : 0.34, 0.11, 1));
    return t;
  });
  put(jaw, mergeGeometries(lowerTeeth), toothM);
  const tongue = taper([[0, -0.35, 0.2], [0, -0.12, 1.6], [0, -0.02, 2.9], [0, 0.22, 3.9], [0, 0.12, 4.7]], (t) => 0.42 * Math.pow(1 - t, 0.45) + 0.02, 14, 10);
  tongue.scale(1, 0.55, 1);
  tongue.setAttribute('aA', new T.BufferAttribute(new Float32Array(tongue.attributes.position.count * 2).fill(1), 2));
  put(jaw, tongue, headM);
  // Antlers: a main beam a side with three tines, sculpted so they grow out of it without a seam.
  const curve = (pts: P3[]) => new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), limbs: [P3, P3, number, number][][] = [];
  const limb = (c: T.CatmullRomCurve3, n: number, r: (t: number) => number) =>
    limbs.push(Array.from({ length: n }, (_, i) => [c.getPointAt(i / n).toArray() as P3, c.getPointAt((i + 1) / n).toArray() as P3, r(i / n), r((i + 1) / n)]));
  const root: P3 = [0.72, 1.45, -0.8], beam = curve([root, [1.1, 2.5, -2.0], [1.65, 3.5, -3.6], [1.95, 4.8, -5.2], [1.6, 5.9, -6.9]]);
  limb(beam, 10, (t) => 0.39 - 0.31 * t);
  for (const [t, mid, tip] of [[0.2, [0.2, 0.9, 0.5], [0.25, 1.9, 0.3]], [0.38, [0.75, 0.8, -0.1], [1.25, 2.0, -0.9]], [0.62, [0.75, 0.5, -0.8], [1.15, 1.5, -2.0]]] as [number, P3, P3][]) {
    const at = beam.getPointAt(t).toArray() as P3;
    limb(curve([at, add3(at, mid, 1), add3(at, tip, 1)]), 6, (q) => (0.23 - 0.15 * t) * (1 - q) + 0.075);
  }
  const antler = await sculpt((x, y, z) => limbs.reduce((d, l) => smin(d, Math.min(...l.map((c) => cap(x, y, z, ...c))), 0.3), 9), [0.1, 0.9, -7.4], [3.4, 6.4, 0], 0.09, slice);
  const ap = antler.attributes.position, auv = new Float32Array(ap.count * 2);
  for (let i = 0; i < ap.count; i++) auv.set([ap.getX(i) * 0.15, Math.hypot(ap.getX(i) - root[0], ap.getY(i) - root[1], ap.getZ(i) - root[2]) / 8], i * 2);
  antler.setAttribute('uv', new T.BufferAttribute(auv, 2));
  // Mirrored for the left side; three flips the winding for negative scales.
  for (const s of [-1, 1]) put(head, antler, hornM).scale.x = s;
  const eyes = [-1, 1].map((s) => {
    const e = put(head, new T.SphereGeometry(EYE_R, 24, 18), eyeM);
    e.position.set(s * EYE[0], EYE[1], EYE[2]);
    e.rotation.y = s * GAZE;
    return e;
  });
  await slice();

  // Whiskers, cheek fringe and eyebrows on the head; beard on the jaw.
  const headHair = both((s) => [
    ...[0, 1].map((k) => {
      const w = taper(([[0.45, 0.3, 4.6], [1.9, 0.5, 5.05], [3.3, 0.3, 4.0], [4.5, -0.4, 1.6], [5.2, -1.0, -1.8], [5.5, -1.1, -5.4], [5.2, -0.6, -9]] as P3[]).slice(0, k ? 5 : 7).map((p) => [p[0] * s * (k ? 0.72 : 1), p[1] - (k ? 0.55 : 0), p[2] - (k ? 0.5 : 0)] as P3), (t) => (k ? 0.09 : 0.14) * (1 - t) + 0.02, 30, 6);
      w.setAttribute('aF', new T.Float32BufferAttribute(Array.from({ length: w.attributes.position.count }, () => [s + k * 2 + 2, k ? 7 : 13]).flat(), 2));
      return w;
    }),
    hair(
      Array.from({ length: 6 }, (_, i): Lock => {
        const z = 1.9 - i * 0.55, L = 1.5 + i * 0.32;
        return { pts: [[s * (0.95 + i * 0.13), 1.75 + i * 0.08, z], [s * (1.2 + i * 0.16), 2.3 + i * 0.08, z - L * 0.35], [s * (1.5 + i * 0.17), 2.5 + i * 0.1, z - L]], w: 0.2 };
      }),
      6,
    ),
  ]);
  put(head, mergeGeometries(headHair), beardM);
  put(
    head,
    hair(
      [-1, 1].flatMap((s) =>
        Array.from({ length: 34 }, (_, i): Lock => {
          const a = -1.15 + (i / 33) * 2.5, L = 3.2 + rand(i + 5) * 3.2, o = 0.9 + rand(i) * 1.1, y = 0.3 + Math.sin(a) * 1.25, x = 1.15 + Math.cos(a) * 0.5;
          return { pts: [[s * x, y, -0.9 - rand(i + 80) * 0.8], [s * (x + o), y + Math.sin(a) * 0.7, -1.6 - L * 0.25], [s * (x + o * 1.2), y + Math.sin(a) * 1.3, -1.6 - L * 0.6], [s * (x + o * 0.8), y + Math.sin(a) * 1.2, -1.6 - L]], w: 0.24 + rand(i + 33) * 0.1 };
        }),
      ),
    ),
    tuftM,
  );
  put(
    jaw,
    hair(
      Array.from({ length: 46 }, (_, i): Lock => {
        const s = i % 2 ? 1 : -1, z = 4.45 - rand(i + 50) * 2.7, x = s * (0.08 + rand(i + 20) * Math.min(0.75, 0.2 + (4.6 - z) * 0.3)), L = 1.8 + rand(i) * 3.4, sw = (rand(i + 70) - 0.5) * 0.9;
        return { pts: [[x, -0.72, z], [x * 1.1 + sw * 0.3, -1.05 - L * 0.2, z - L * 0.18], [x * 1.2 + sw, -1.1 - L * 0.36, z - L * 0.6], [x + sw * 0.4, -1.1 - L * 0.4, z - L]], w: 0.13 + rand(i + 3) * 0.1 };
      }),
      7,
    ),
    beardM,
  );
  await slice();

  // Four legs sharing the same sculpted pieces.
  const upG = await sculpt(upperArm, [-1.6, -4.75, -1.6], [1.6, 1.75, 1.85], 0.16, slice), foG = await sculpt(foreArm, [-1.15, -3.95, -1.15], [1.15, 1.05, 1.35], 0.13, slice), ftG = await sculpt(foot, [-2.2, -1.5, -2.1], [2.2, 0.75, 3.4], 0.11, slice);
  const clG = mergeGeometries(TOES.map((t) => claw(t.k2, t.dir, t.r > 0.3 ? 1.05 : 0.8, t.r * 0.62)));
  const tfG = hair(
    Array.from({ length: 16 }, (_, i): Lock => {
      const a = (i / 15 - 0.5) * 2.2, L = 2.4 + rand(i) * 2.6, x = Math.sin(a), y0 = -3.4 + rand(i + 7) * 1.6;
      return { pts: [[x * 0.7, y0, -0.5], [x * 1.2, y0 + 0.2, -0.9 - L * 0.35], [x * 1.4, y0 + 0.7, -0.9 - L * 0.7], [x * 1.2, y0 + 1.5, -0.9 - L]], w: 0.24 };
    }),
    7,
  );
  const legs: Leg[] = [];
  for (const front of [true, false])
    for (const sx of [-1, 1]) {
      const upper = new T.Group(), fore = new T.Group(), ft = new T.Group();
      g.add(upper);
      put(upper, upG, legM);
      put(upper, tfG, tuftM);
      fore.position.y = -3.7;
      upper.add(fore);
      put(fore, foG, legM);
      ft.position.y = -3.35;
      fore.add(ft);
      put(ft, ftG, legM);
      put(ft, clG, clawM);
      upper.scale.setScalar(front ? 0.98 : 1.08);
      legs.push({ upper, fore, foot: ft, sx, front, d: front ? BODY * 0.165 : BODY * 0.59 });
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
  return { g, uni: du, head, jaw, eyes, legs, pearl };
}

export { girth };
