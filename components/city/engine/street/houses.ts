import * as T from 'three';
import { mkRng } from '../pure';
import type { Fonts } from '../textures';
import { box, vehicle, type Part } from '../track';
import type { Uni } from '../world';
import type { Slice } from '../yield';
import { HAZE, NOISE, STREET, type Glow, type RGB } from './light';
import { shines } from './mirrors';
import { CELL, INSIDE, LIGHT, ROOMS, WALLS, type RoomKind } from './rooms';
import { COPY, Row, thingMaterial, type Copy } from './things';

/** A tube house or, at the foot of a tower, one bay of its shopping floor. `sells` null: shutters down for the night. */
export type House = { s: number; z: number; w: number; d: number; h: number; c: RGB; sells: RoomKind | null; sign: boolean; bay?: boolean };

/** How the floors above the shop are built. */
const LOGGIA = 0, WINDOWS = 1, BLOCKS = 2, GLASS = 3, PODIUM = 4;
const FLOOR = 3.4;

const glsl = (v: number[]) => `vec3(${v.map((n) => n.toFixed(3)).join(',')})`;

const VERT = `attribute vec4 aH;varying vec3 vW;varying vec3 vN;flat varying vec3 vC;flat varying vec4 vH;flat varying vec4 vB;
void main(){vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(instanceMatrix)*normal);vC=instanceColor;vH=aH;
 vB=vec4(instanceMatrix[3].z,instanceMatrix[2][2]*.5,instanceMatrix[1][1],sign(instanceMatrix[3].x));gl_Position=projectionMatrix*viewMatrix*w;}`;

const FRAG = `uniform float uTime;uniform sampler2D uDist;uniform float uTex;uniform sampler2D uShop;varying vec3 vW;varying vec3 vN;flat varying vec3 vC;flat varying vec4 vH;flat varying vec4 vB;
${NOISE}${HAZE}${STREET}
const vec3 LI[8]=vec3[8](${ROOMS.map((k) => glsl(LIGHT[k])).join(',')});
const float IN[8]=float[8](0.,1.,2.,2.,2.,0.,1.,3.);
/** Looks from p on the front into a room behind it, w half its width, between the heights y0 and y1, e deep. Where the look ends on
    that wall (0..1), which wall (0 back, 1 side, 2 floor, 3 ceiling), how far along the ray. */
vec4 look(vec2 p,vec3 d,float w,float y0,float y1,float e){vec3 t=vec3(((d.x>0.?w:-w)-p.x)/d.x,((d.y>0.?y1:y0)-p.y)/d.y,e/d.z);float k=min(t.x,min(t.y,t.z));vec3 h=vec3(p,0.)+d*k;
 vec2 at=vec2(h.x/w*.5+.5,(h.y-y0)/(y1-y0));return k==t.z?vec4(at,0.,k):k==t.x?vec4(d.x>0.?1.-h.z/e:h.z/e,at.y,1.,k):vec4(at.x,h.z/e,d.y>0.?3.:2.,k);}
vec4 pic(float x,float y,vec2 q,float lod){return textureLod(uShop,vec2((x+clamp(q.x,.02,.98))/4.,1.-(y+1.-clamp(q.y,.03,.97))/3.),lod);}
float bar(float x,float r,float px){return smoothstep(r+px,r-px*.2,abs(x));}
vec3 shop(vec2 p,vec3 d,float w,float kind,float sd,vec2 px){
 vec4 r=look(p,d,w,.3,3.12,4.4);float lod=min(5.,log2(max(1.,62.*(r.z>.5?px.y:max(px.x,px.y)))));vec3 c;
 if(r.z<1.5)c=pic(mod(kind,4.),floor(kind/4.),r.xy,lod).rgb*(r.z>.5?.85:1.)*(.5+.75*r.y);
 else if(r.z<2.5){vec2 t=fract(vec2(r.x*w*2.,r.y*4.4)/1.1);c=mix(vec3(.42,.38,.34),vec3(.27,.23,.22),step(.5,t.x)+step(.5,t.y)-2.*step(.5,t.x)*step(.5,t.y));}
 else c=vec3(.42)+vec3(2.6)*bar(abs(r.x-.5)-.24,.03,.01)*step(.1,r.y)*step(r.y,.86);
 for(int i=0;i<2;i++){float a=i<1?2.9:1.25+sd*.5;vec3 h=vec3(p,0.)+d*(a/d.z);if(a/d.z<r.w&&(i<1||sd>.35)){vec4 s=pic(i<1?1.:IN[int(kind)],2.,vec2(h.x/w*.5+.5,(h.y-.3)/2.5),lod);if(h.y<2.75)c=mix(c,s.rgb*(i<1?.62:.8),s.a);}}
 return c*LI[int(kind)]*(kind>5.5&&kind<6.5?.9+.1*sin(uTime*2.+sd*40.):1.);}
void main(){vec3 n=normalize(vN),V=normalize(vW-cameraPosition),col;float sd=vH.z,side=vB.w,y=vW.y;vec4 di=texture2D(uDist,vec2(vW.z+vW.x,y*.8)*.05+sd);float grime=mix(1.,.45+di.r*1.15,uTex);
 if(n.y>.5){vec3 b=vec3(.055,.05,.075)*grime;float e=min(vB.y-abs(vW.z-vB.x),abs(vW.x)-19.);b=mix(b,vC*.13,smoothstep(.34,.26,e));col=b;}
 else if(n.x*side>-.5){
  // A bare side wall: plaster or bricks, streaked by years of rain.
  vec2 q=vec2(n.x*side>.5?vW.z:abs(vW.x)-19.,y),px=fwidth(q)+1e-4;float run=vn(vec2(q.x*2.3,q.y*.16)+sd*31.)*.6+vn(vec2(q.x*7.,q.y*.4)+sd*7.)*.4;
  vec3 a=mix(vec3(.3,.28,.29),vC*.42,.25+.5*step(.5,sd));
  if(sd>.62){vec2 b=vec2(q.x/.5+.5*mod(floor(q.y/.17),2.),q.y/.17),f=abs(fract(b)-.5);float far=smoothstep(.06,.22,max(px.x*.4,px.y));a=mix(vec3(.27,.12,.085)*(.75+.5*hs(floor(b))),vec3(.25,.22,.21),max(smoothstep(.44,.48,f.x),smoothstep(.36,.42,f.y))*(1.-far))*mix(1.,.95,far);}
  a*=grime*(.45+.75*run)*(1.-.5*smoothstep(1.4,0.,vB.z-y)*run);
  // Little bathroom windows and a drain pipe.
  vec2 w=vec2(q.x-4.2-2.*sd,mod(q.y,3.4)-2.2);float win=bar(w.x,.32,px.x)*bar(w.y,.26,px.y)*step(3.4,q.y);float on=step(.55,hs(vec2(floor(q.y/3.4),sd*9.)));
  a*=1.-.45*bar(q.x-1.1-sd,.06,px.x);col=a*(.16+street(vW,n)*2.4);col=mix(col,mix(vec3(.02,.02,.03),vec3(1.,.8,.5)*.55,on),win*.9);
 }else{
  // Along the front from left to right as seen from the street, and the look in the same terms.
  vec2 p=vec2((vW.z-vB.x)*side,y),px=fwidth(p)+1e-4;float hw=vB.y,fl=floor(y/${FLOOR}),fy=y-fl*${FLOOR},over=vW.z+V.z/max(V.x*side,.02)*37.;vec3 d=vec3(V.z*side,V.y,max(V.x*side,.02));d.xy=mix(d.xy,vec2(1e-3),step(abs(d.xy),vec2(1e-3)));
  vec3 L=street(vW,n),wall=vC*.36*grime*(.8+.3*vn(p*vec2(1.6,.35)+sd*9.)),gl=vec3(0.);float kind=vH.x,style=vH.y,far=smoothstep(.45,1.5,px.x);
  float up=1.-smoothstep(6.,24.,y)*.35;
  if(fl<1.||style>3.5){
   // The shop: open to the street between two pillars, or behind its shutter.
   float w=hw-.24,in_=bar(p.x,w,px.x)*step(.3,y)*smoothstep(3.12+px.y,3.12-px.y,y);vec3 s;
   if(kind<0.){float rib=.5+.5*sin(y*34.),f=smoothstep(.02,.1,px.y);s=mix(vec3(.2,.22,.25),vC*.24,.5)*mix(.6+.6*rib,.9,f)*grime*(.16+L*2.4);}
   else{s=mix(shop(p,d,w,kind,sd,px)*.92,LI[int(kind)]*.42,far);
    // Glass doors for those who cool their rooms.
    if(kind>.5&&kind<4.5&&kind!=2.||kind>5.5){float f=max(bar(mod(p.x+w,w*.6667)-.03,.045,px.x),max(bar(y-2.5,.05,px.y),bar(abs(p.x)-w,.07,px.x)));s=mix(s*.9+glow(side>0.?2.:3.,over).rgb*.1,vec3(.03,.03,.04),f*(1.-far*.7));}}
   col=mix(wall*(.16+L*2.4),s,in_);
   if(style>3.5&&y>3.12){float m=bar(y-3.42,.05,px.y)+bar(y-vB.z+.25,.06,px.y);col=vec3(.09,.085,.11)*(.2+L*2.)*(1.+.4*step(.5,fract(p.x*1.5)));col+=(sd>.5?vec3(1.2,.2,.75):vec3(.16,.95,1.25))*m*.8;}
  }else{
   float id=hs(vec2(fl,sd*57.)),lit=step(.66,id)*step(y,vB.z-.6),x=p.x,seed=hs(vec2(fl*3.1,sd*11.));vec3 lamp=mix(vec3(1.05,.66,.34),seed>.75?vec3(.45,.75,1.1):seed>.6?vec3(1.05,.35,.75):vec3(1.,.8,.52),.8);
   vec3 sky=(glow(side>0.?2.:3.,over).rgb*.35+vec3(.05,.03,.075))*(.35+.65*pow(1.-d.z,2.));
   col=wall;float hole=0.;vec3 in_=vec3(0.);
   if(style<.5){
    // A deep balcony: folding doors at the back, a lamp under the ceiling.
    float w=hw-.3;hole=bar(x,w,px.x)*step(.1,fy)*smoothstep(2.95+px.y,2.95-px.y,fy);vec4 r=look(vec2(x,clamp(fy,.12,2.94)),d,w,.1,2.95,1.15);vec3 on=lamp*lit;
    if(r.z<.5){float u=(r.x-.5)*2.*w,leaf=abs(fract(u/.78)-.5)*.78,f=max(step(.33,leaf),max(step(.8,r.y),step(r.y,.05)));vec3 pane=on*(.35+.65*vn(vec2(floor(u/.78)*3.,sd*9.)))*(.6+.5*r.y)+sky*.6;in_=mix(pane,vec3(.12,.08,.06)*(.2+on*.35),f)*step(abs(u),w*.86)+wall*.6*(.15+on*.5)*step(w*.86,abs(u));}
    else in_=(r.z>2.5?vec3(.42):wall)*(.12+on*(r.z>2.5?.9:.6)+L*.7)+(r.z>2.5?on*2.5*smoothstep(.12,.05,length((r.xy-.5)*vec2(w*2.,1.15))):vec3(0.));
   }else if(style<1.5){
    // Windows with frames and louvred shutters.
    float k=hw>3.?3.:2.,c=2.*hw/k,i=floor((x+hw)/c),u=x+hw-(i+.5)*c,ww=.5,h2=fy-1.72;hole=bar(u,ww,px.x)*bar(h2,.78,px.y);float o=hs(vec2(i+fl*7.,sd*23.)),li=step(.6,o)*step(y,vB.z-.6);
    vec4 r=look(vec2(u,fy),d,1.6,.2,3.1,3.2);float cur=smoothstep(.12,.2,abs(u)-.12*step(.5,fract(o*7.)))*(.75+.25*sin(u*46.));
    in_=mix((r.z>2.5?vec3(1.1):vec3(.55,.5,.45)*(.45+.7*r.y))*lamp,lamp*mix(vec3(.9,.55,.4),vec3(.6,.8,.7),fract(o*13.))*.8,cur)*li*.85+sky;
    float fr=max(max(bar(abs(u)-ww,.05,px.x)*bar(h2,.83,px.y),bar(abs(h2)-.78,.05,px.y)*bar(u,ww,px.x)),max(bar(u,.025,px.x),bar(h2-.32,.025,px.y))*hole);
    float sh=bar(abs(u)-ww-.3,.23,px.x)*bar(h2,.8,px.y)*step(.25,sd);vec3 leaf=(sd>.6?vec3(.05,.17,.14):sd>.4?vec3(.06,.12,.22):vec3(.2,.1,.05))*(.75+.5*step(.5,fract(fy*9.))*(1.-smoothstep(.02,.08,px.y)));
    col=mix(col,leaf,sh);col=mix(col,wall*1.5+.03,bar(abs(h2)-.92,.06,px.y)*bar(u,ww+.14,px.x));in_=mix(in_,vec3(.16,.13,.11)*(.2+L*2.4),fr);hole=max(hole,fr);
   }else if(style<2.5){
    // Pierced blocks that let the air in and the light out.
    vec2 g=vec2(x,fy)/.42,f=abs(fract(g)-.5);float a=max(px.x,px.y)/.42,sh=sd>.8?length(f)-.33:f.x+f.y-.4,o=mix(smoothstep(a,-a,sh),.45,smoothstep(.3,.9,a));hole=o*bar(x,hw-.4,px.x)*bar(fy-1.55,1.25,px.y);in_=lamp*(.25+.75*vn(vec2(x*.7,fl)+sd*5.))*max(lit,.2)*.85;
   }else{
    // Glass from wall to wall.
    float w=hw-.14;hole=bar(x,w,px.x)*step(.24,fy);vec4 r=look(vec2(x,clamp(fy,.25,3.2)),d,w,.2,3.25,4.);float mu=max(bar(mod(x+w,1.25)-.03,.03,px.x),bar(fy-2.5,.03,px.y));
    in_=lit*lamp*(r.z>2.5?vec3(.5)+2.2*bar(fract(r.y*3.)-.5,.12,.05)*bar(fract(r.x*2.)-.5,.3,.05):r.z>1.5?vec3(.2):vec3(.5,.45,.42)*(.4+.6*vn(r.xy*vec2(9.,5.)+sd*20.)))*.7+sky*1.5;in_=mix(in_,vec3(.03,.03,.04),mu*(1.-far*.6));
    gl=(sd>.5?vec3(1.15,.18,.7):vec3(.14,.9,1.2))*bar(fy-.12,.05,px.y)*step(.5,seed);
   }
   // Every storey sits on a ledge.
   float led=bar(fy-.02,.13,px.y);col=mix(col,wall*1.35,led);col*=1.-.4*smoothstep(.5,.13,fy)*(1.-led)*0.-.35*smoothstep(.55,.0,${FLOOR}-fy);
   col=col*(.16+L*2.4*up);col=mix(col,mix(in_,lamp*lit*.3+sky*.5+wall*.05,far*.8),hole);col+=gl;
   // The parapet closes the front off.
   if(y>vB.z-.75)col=wall*(1.1+.5*bar(y-vB.z+.06,.08,px.y))*(.16+L*2.4);
  }
 }
 gl_FragColor=vec4(haze(col,vW),1.);}`;

const IRON: RGB = [0.05, 0.05, 0.06];

/** Railings, drawn see-through on three flat sides so that thin bars never flicker: iron bars, scrolls, or glass. */
const RAIL_VS = `${COPY}varying vec3 vW;varying vec3 vN;varying vec3 vC;varying vec3 vQ;void main(){vQ=vec3((uv.x-.5)*(abs(normal.z)>.5?iS.x:iS.z),uv.y,iS.w);vC=iC.rgb;vN=turned(normal);vW=placed(position);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const RAIL_FS = `varying vec3 vW;varying vec3 vN;varying vec3 vC;varying vec3 vQ;
${HAZE}${STREET}
void main(){vec3 n=normalize(vN);if(dot(n,cameraPosition-vW)<0.)n=-n;vec2 q=vQ.xy,px=fwidth(q)+1e-4;float a,top=smoothstep(.05+px.y,.05,abs(q.y-.96)),k=vQ.z;vec3 c=vec3(.05,.05,.06);
 float s=k<.45?.13:.36,f=abs(fract(q.x/s)-.5)*s,b=smoothstep(.016+px.x,.012,s*.5-f);a=mix(b,.2,smoothstep(.04,.14,px.x));
 if(k>=.45&&k<.8){float r=abs(length(vec2(f,q.y-.5)*vec2(1.,.62))-.13);a=max(a,smoothstep(.018+px.y,.01,r)*.9*(1.-smoothstep(.05,.2,px.x)));a=max(a,smoothstep(.02+px.y,.01,abs(q.y-.08)));c=vC*.5;}
 if(k>=.8){a=.16;c=vec3(.3,.5,.55);}
 a=max(a,top);gl_FragColor=vec4(haze(c*(.2+street(vW,n)*2.6)+(k>=.8?vec3(.03,.05,.07):vec3(0.)),vW),a);}`;

function railGeometry() {
  const g = new T.BufferGeometry(), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  const face = (a: number[], b: number[], n: number[]) => {
    const o = P.length / 3;
    P.push(a[0], 0, a[1], b[0], 0, b[1], b[0], 1, b[1], a[0], 1, a[1]);
    for (let i = 0; i < 4; i++) N.push(...n);
    U.push(0, 0, 1, 0, 1, 1, 0, 1);
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  face([-0.5, 1], [0.5, 1], [0, 0, 1]);
  face([-0.5, 0], [-0.5, 1], [-1, 0, 0]);
  face([0.5, 1], [0.5, 0], [1, 0, 0]);
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

/** A cloth or tin roof over the pavement, 1 wide, 1.9 deep, in stripes, with a scalloped edge. */
function awning(): Part[] {
  const out: Part[] = [], n = 12;
  for (let i = 0; i < n; i++) {
    const a = i / n - 0.5, b = (i + 1) / n - 0.5, m = (a + b) / 2, stripe = i % 2 ? { c: [0.72, 0.7, 0.66] as RGB, gloss: 0.1 } : { c: [1, 1, 1] as RGB, paint: true, gloss: 0.1 };
    const g = new T.BufferGeometry();
    // Top, then the hanging edge.
    const P = [a, 0, 0, b, 0, 0, b, -0.62, 1.9, a, -0.62, 1.9, b, -0.86, 1.92, m, -0.95, 1.92, a, -0.86, 1.92];
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([0, 0.95, 0.31, 0, 0.95, 0.31, 0, 0.95, 0.31, 0, 0.95, 0.31, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Array(14).fill(0), 2));
    g.setIndex([0, 3, 1, 1, 3, 2, 3, 6, 2, 2, 6, 4, 6, 5, 4]);
    out.push({ g, ...stripe });
  }
  return out;
}

const slab = (): Part[] => [
  { g: box(1, 0.14, 1, 0, -0.07, 0.5), paint: true, c: [0.42, 0.42, 0.42], gloss: 0 },
  { g: box(1.01, 0.05, 1.03, 0, 0.02, 0.5), paint: true, c: [0.6, 0.6, 0.6], gloss: 0 },
];
/** An air conditioner on its bracket, its fan facing the street. */
const cooler = (): Part[] => [
  { g: box(0.92, 0.62, 0.34, 0, 0, 0.3), c: [0.52, 0.52, 0.5], gloss: 0.2 },
  { g: new T.CylinderGeometry(0.24, 0.24, 0.03, 14).rotateX(Math.PI / 2).translate(-0.14, 0, 0.48), c: [0.07, 0.07, 0.08] },
  { g: new T.TorusGeometry(0.16, 0.012, 3, 12).translate(-0.14, 0, 0.5), c: [0.4, 0.4, 0.4] },
  { g: box(0.05, 0.05, 0.5, -0.32, -0.34, 0.24), c: IRON },
  { g: box(0.05, 0.05, 0.5, 0.32, -0.34, 0.24), c: IRON },
  { g: box(0.04, 1.3, 0.04, 0.4, -0.9, 0.04), c: [0.6, 0.6, 0.58] },
];
/** The steel water tank every Saigon roof carries, on its stand. */
const tank = (): Part[] => [
  { g: new T.CylinderGeometry(0.62, 0.62, 1.9, 14).rotateZ(Math.PI / 2).translate(0, 1.5, 0), c: [0.62, 0.65, 0.7], gloss: 0.95 },
  ...[-0.55, 0, 0.55].map((x): Part => ({ g: new T.TorusGeometry(0.63, 0.02, 4, 14).rotateY(Math.PI / 2).translate(x, 1.5, 0), c: [0.4, 0.42, 0.46], gloss: 0.8 })),
  ...[-0.7, 0.7].flatMap((x) => [-0.45, 0.45].map((z): Part => ({ g: box(0.07, 0.95, 0.07, x, 0.45, z), c: IRON }))),
  { g: box(1.6, 0.07, 1.1, 0, 0.88, 0), c: IRON },
];
/** The little house on the roof where the stairs come up, under corrugated iron. */
const stairs = (): Part[] => [
  { g: box(1, 1, 1, 0, 0.5, 0), paint: true, c: [0.4, 0.4, 0.4] },
  { g: box(0.34, 0.72, 0.02, -0.2, 0.36, 0.51), c: [0.16, 0.12, 0.1] },
  { g: box(1.16, 0.05, 1.2, 0, 1.03, 0.02).rotateX(0.07), c: [0.3, 0.13, 0.1], gloss: 0.3 },
];
/** Leaves spilling out of pots along a railing. */
function plants(): Part[] {
  const r = mkRng(31), out: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.24;
    out.push({ g: new T.CylinderGeometry(0.1, 0.075, 0.18, 7).translate(x, 0.09, 0), c: [0.4, 0.17, 0.09] });
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.3, l = 0.16 + r() * 0.22, g = new T.PlaneGeometry(0.13, l, 1, 1).translate(0, l / 2, 0).rotateX(0.25 + r() * 1.1).rotateY(a).translate(x, 0.16, 0);
      out.push({ g, c: k > 6 ? [0.62, 0.1, 0.3] : [0.05 + r() * 0.06, 0.17 + r() * 0.12, 0.05] });
    }
  }
  return out;
}
/** Shirts drying on a line. */
function laundry(): Part[] {
  const r = mkRng(33), cols: RGB[] = [[0.6, 0.58, 0.55], [0.12, 0.25, 0.5], [0.6, 0.12, 0.14], [0.6, 0.45, 0.12], [0.1, 0.1, 0.13]];
  return [
    { g: box(1, 0.02, 0.02, 0, 0, 0), c: [0.5, 0.5, 0.5] },
    ...Array.from({ length: 6 }, (_, i): Part => {
      const h = 0.45 + r() * 0.3;
      return { g: new T.PlaneGeometry(0.11, h).translate(-0.4 + i * 0.16, -h / 2, 0).rotateX((r() - 0.5) * 0.2), c: cols[Math.floor(r() * cols.length)] };
    }),
  ];
}

const CLOTH: RGB[] = [[0.75, 0.07, 0.08], [0.05, 0.22, 0.55], [0.04, 0.38, 0.2], [0.8, 0.36, 0.05], [0.5, 0.06, 0.3], [0.03, 0.4, 0.45]];

/** The two rows of houses, with everything that hangs on their fronts and stands on their roofs. Lights the street through `glow`. */
export async function buildHouses(scene: T.Scene, uni: Uni, fonts: Fonts, glow: Glow, list: House[], slice: Slice) {
  const r = mkRng(21), [CW, CH] = CELL, sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [CW * 4, CH * 3];
  const g = sheet.getContext('2d'), pictures = [...WALLS, ...INSIDE];
  const paint = (i: number, people?: ImageBitmap) => {
    if (!g) return;
    g.save();
    g.translate((i % 4) * CW, Math.floor(i / 4) * CH);
    g.beginPath();
    g.rect(0, 0, CW, CH);
    g.clip();
    g.clearRect(0, 0, CW, CH);
    pictures[i](g, mkRng(70 + i), fonts, people);
    g.restore();
  };
  for (let i = 0; i < pictures.length; i++) {
    paint(i);
    await slice();
  }
  const uShop = new T.CanvasTexture(sheet), mat = new T.ShaderMaterial({ uniforms: { ...uni, uShop: { value: uShop } }, vertexShader: VERT, fragmentShader: FRAG });
  uShop.anisotropy = 4;
  const geo = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), im = new T.InstancedMesh(geo, mat, list.length), aH = new Float32Array(list.length * 4), m = new T.Matrix4();
  const slabs: Copy[] = [], rails: Copy[] = [], cloth: Copy[] = [], cool: Copy[] = [], tanks: Copy[] = [], heads: Copy[] = [], green: Copy[] = [], wash: Copy[] = [];
  list.forEach((b, i) => {
    const k = r(), q = r(), front = b.bay ? 18.9 : 19, style = b.bay ? PODIUM : q < 0.42 ? LOGGIA : q < 0.74 ? WINDOWS : q < 0.84 ? BLOCKS : GLASS;
    m.makeScale(b.w, b.h, b.d).setPosition(b.s * (front + b.w / 2), 0, b.z);
    im.setMatrixAt(i, m);
    im.setColorAt(i, new T.Color(...b.c));
    aH.set([b.sells ? ROOMS.indexOf(b.sells) : -1, style, k, 0], i * 4);
    if (b.sells) glow.add('shop', b.s, b.z, b.d * 0.9, LIGHT[b.sells]);
    if (b.bay) return;
    // Only parts that cannot be painted on: what sticks out catches the light and hides what is behind it.
    const turn = (-b.s * Math.PI) / 2, on = (off: number, y: number, out: number): [number, number, number] => [b.s * (19 - out), y, b.z + off], floors = Math.floor(b.h / FLOOR), wide = b.d - 0.12;
    if (b.sells && r() < 0.62) cloth.push({ at: on(0, 3.42, 0), turn, size: [wide * 0.96, 1, 0.8 + r() * 0.3], c: CLOTH[Math.floor(r() * CLOTH.length)], k });
    for (let f = b.sign ? 2 : 1; f < floors; f++) {
      const y = f * FLOOR + 0.1, deep = style === LOGGIA ? 0.8 : 0.55;
      if (style === LOGGIA || (style === WINDOWS && r() < 0.35) || (style === GLASS && r() < 0.5)) {
        slabs.push({ at: on(0, y, 0), turn, size: [wide, 1, deep], c: b.c });
        rails.push({ at: on(0, y + 0.03, 0), turn, size: [wide - 0.06, 1, deep - 0.05], c: b.c, k: style === GLASS ? 0.9 : (k * 7) % 0.79 });
        if (r() < 0.4) green.push({ at: on((r() - 0.5) * (wide - 1.4), y + 0.06, deep - 0.2), turn, size: [1 + r() * 0.6, 1 + r() * 0.5, 1], k: r() });
        if (r() < 0.16) wash.push({ at: on(0, y + 2, deep - 0.15), turn, size: [wide * 0.7, 1, 1], k: r() });
        if (r() < 0.3) cool.push({ at: on((r() < 0.5 ? -1 : 1) * (wide / 2 - 0.7), y + 0.36, 0), turn });
      } else if (r() < 0.5) cool.push({ at: on((r() - 0.5) * (wide - 1.4), y + 0.42, 0), turn });
    }
    if (r() < 0.55) tanks.push({ at: on((r() - 0.5) * (b.d - 2.4), b.h, -1.2 - r() * 2), turn: r() < 0.5 ? turn : 0, k });
    if (r() < 0.5) heads.push({ at: on(0, b.h, -4.5 - r() * 3), turn, size: [b.d * 0.62, 2.5, 3.2], c: b.c });
  });
  im.geometry.setAttribute('aH', new T.InstancedBufferAttribute(aH, 4));
  im.frustumCulled = false;
  scene.add(shines(im));
  await slice();
  const thing = thingMaterial(uni), railM = new T.ShaderMaterial({ uniforms: uni, vertexShader: RAIL_VS, fragmentShader: RAIL_FS, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true });
  const rows = [new Row(vehicle(slab()), thing, slabs), new Row(vehicle(awning()), thing, cloth), new Row(vehicle(cooler()), thing, cool, 200), new Row(vehicle(tank()), thing, tanks), new Row(vehicle(stairs()), thing, heads), new Row(vehicle(plants()), thing, green, 170), new Row(vehicle(laundry()), thing, wash, 170), new Row(railGeometry(), railM, rails, 240)];
  rows.forEach((w) => scene.add(shines(w.mesh)));
  /** Lets cooks, shop assistants and guests in; gives back the picture that changed. */
  const invite = (people: ImageBitmap) => {
    INSIDE.forEach((_, i) => paint(WALLS.length + i, people));
    uShop.needsUpdate = true;
    return uShop;
  };
  return { thing, rows, invite };
}
