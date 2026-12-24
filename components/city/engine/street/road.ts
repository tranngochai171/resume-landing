import * as T from 'three';
import type { Uni } from '../world';
import { HAZE, NOISE, STREET } from './light';
import { shines, type Mirrors } from './mirrors';

/** Length and middle of the road. */
const LEN = 4600, ZC = -1650;

const VERT = 'varying vec3 vW;varying vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}';

/** What a ray from `p` along `R` meets of the house fronts, for where nothing better is at hand: shops, signs, lit windows, lamp heads. */
const FRONTS = `vec3 fronts(vec3 p,vec3 R,float soft){float s=R.x<0.?-1.:1.,r=s>0.?1.:0.;R.x=s*max(abs(R.x),.003);
 float t=(s*18.8-p.x)/R.x;vec3 h=p+R*t;float b=fwidth(h.y)*(1.+soft*3.);
 vec3 c=glow(r,h.z).rgb*smoothstep(.2,.7+b,h.y)*smoothstep(3.3+b,2.7-b,h.y)+glow(r+2.,h.z).rgb*smoothstep(3.2-b,3.8,h.y)*smoothstep(5.6+b,4.9,h.y);
 vec2 g=vec2(h.z/2.6,(h.y-4.)/3.4),i=floor(g),f=fract(g)-.5;float w=(fwidth(h.z)+b);
 c+=mix((hs(i+3.)<.7?vec3(1.,.62,.32):vec3(.4,.78,1.))*step(.66,hs(i+s*7.))*smoothstep(.5,.15,length(f*vec2(1.,1.4))),vec3(.07,.05,.05),smoothstep(.6,2.5,w))*.3*step(6.,h.y)*glow(r,h.z).a;
 c*=exp(-t*.01)*smoothstep(60.,30.,h.y);
 float l=(s*10.9-p.x)/R.x;vec3 q=p+R*l;float lb=fwidth(q.z)+fwidth(q.y),lm=abs(fract((q.z-(s>0.?19.:0.))/38.)-.5)*38.;
 return (c+vec3(1.,.72,.45)*smoothstep(.5+lb,0.,abs(q.y-9.85))*smoothstep(1.3+lb,.2,lm)*exp(-l*.01)*step(0.,l)*glow(r,q.z).a+mix(vec3(.1,.02,.09),vec3(.015,.01,.03),smoothstep(0.,.25,R.y)))*step(0.,R.y);}
`;

/**
 * Asphalt after the rain: rough and dark where it is only damp, a mirror where water stands. The reflection is the
 * real street seen from below (mirrors.ts); a rough surface smears it towards the rider.
 */
const ROAD = `uniform float uTime;uniform sampler2D uDist;uniform sampler2D uWN;uniform float uTex;uniform sampler2D uMir;uniform float uMirOn;uniform vec2 uRes;varying vec3 vW;
${NOISE}${HAZE}${STREET}${FRONTS}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.07)*.3+vn(p*4.3)*.15;}
void main(){vec3 V=normalize(vW-cameraPosition);vec2 p=vW.xz;
 float n=fbm(p*vec2(.2,.12)),n2=fbm(p*.7+7.),wet=.35+.65*smoothstep(.38,.56,n),pud=smoothstep(.53,.6,n);
 // Wheels have polished two tracks into every lane; the water stands in them first.
 float lane=abs(fract(vW.x/5.5)-.5)*5.5,track=smoothstep(.75,.2,abs(lane-1.55));wet=min(1.,wet+track*.25);
 vec2 pr=(vec2(vn(p*1.7),vn(p*1.7+5.))-.5)*.05*(1.-pud*.85);vec3 wn=texture2D(uWN,p*.06+uTime*.002).xyz*2.-1.;pr+=wn.xy*.03*uTex*(1.-pud*.7);
 vec3 R=reflect(V,normalize(vec3(pr.x,1.,pr.y)));
 float ag=mix(.6,texture2D(uDist,p*.045).r,uTex),grain=mix(.6,texture2D(uDist,p*.31).g,uTex);
 vec3 alb=vec3(.075,.07,.085)*(.55+.6*n2)*(.55+ag*.9)*(.7+grain*.6)*mix(1.,.55,wet);
 // Tar over old cracks, and the plates of the drains.
 float tar=smoothstep(.035,.0,abs(vn(p*vec2(.35,.22))-.5))*step(.55,vn(p*.05+9.));alb*=1.-tar*.45;
 vec2 dr=vec2(abs(vW.x)-8.4,mod(vW.z,76.)-38.);float plate=smoothstep(.52,.5,length(dr));alb=mix(alb,vec3(.05,.05,.06)*(.6+.8*step(.5,fract(dr.x*5.))*step(.5,fract(dr.y*5.))),plate);
 vec3 lit=street(vec3(vW.x,.02,vW.z),vec3(0.,1.,0.));
 vec3 col=alb*(.35+lit*1.9);
 float fx=fwidth(vW.x),fz=fwidth(vW.z)/48.,dash=smoothstep(.43+fz,.43-fz,fract(vW.z/48.)),line=0.;
 for(int k=-1;k<=1;k++)line=max(line,smoothstep(.09+fx,.09-fx,abs(vW.x-float(k)*5.5)));
 col=mix(col,vec3(.34,.35,.38)*(.4+lit),line*dash*smoothstep(.25,.6,n2+ag*.35)*mix(.8,.45,wet));
 col+=vec3(1.1,.18,.6)*smoothstep(.1+fx,.1-fx,abs(vW.x+10.8))*.5+vec3(.15,.85,1.1)*smoothstep(.1+fx,.1-fx,abs(vW.x-10.8))*.5;
 vec3 m=vec3(0.);
 if(uMirOn<1.)m=fronts(vW,R,1.-wet)*(1.-uMirOn);
 if(uMirOn>0.){vec2 at=gl_FragCoord.xy/uRes;at=vec2(at.x,1.-at.y)+vec2(pr.x*(.12+abs(V.y)),pr.y)*1.3;float rough=mix(.05,.006,pud);vec3 q=vec3(0.);
  for(int i=0;i<5;i++)q+=textureLod(uMir,at-vec2(0.,(float(i)-.6)*rough),mix(3.,.4,pud)).rgb*(i<3?.24:.14);m+=q*uMirOn;}
 float fres=.05+.95*pow(1.-max(0.,-V.y),4.);
 col+=m*fres*mix(.3,1.,wet)*mix(1.,1.15,pud);
 gl_FragColor=vec4(haze(col,vW),1.);}`;

/** The pavement: granite kerb stones, then laid tiles in two colours, damp, with the light of the shops on them. */
const WALK = `uniform sampler2D uDist;uniform float uTex;varying vec3 vW;varying vec3 vN;
${NOISE}${HAZE}${STREET}${FRONTS}
void main(){vec3 V=normalize(vW-cameraPosition),n=normalize(vN);float x=abs(vW.x)-11.,dirt=mix(.55,texture2D(uDist,vW.xz*.07).r,uTex);vec3 alb;float gap;
 vec2 px=vec2(fwidth(vW.x),fwidth(vW.z));
 if(x<.38){float j=abs(fract(vW.z/1.2)-.5)*1.2;gap=smoothstep(.575,.6-px.y*.2,j)*(1.-smoothstep(.05,.3,px.y));alb=vec3(.2,.195,.21)*(.8+.4*hs(vec2(floor(vW.z/1.2),1.)));}
 else{vec2 q=vec2(x-.38,vW.z)/.4,i=floor(q),f=abs(fract(q)-.5);float far=smoothstep(.08,.4,max(px.x,px.y));
  gap=smoothstep(.45,.5,max(f.x,f.y))*(1.-far);float star=step(mod(i.x+i.y,4.),.5)+step(mod(i.x-i.y,4.),.5);
  alb=mix(mix(vec3(.15,.14,.15),vec3(.19,.1,.085),step(.5,star)),vec3(.16,.125,.13),far)*(.8+.4*hs(i));
  float guide=step(3.6,x)*step(x,4.);alb=mix(alb,vec3(.24,.185,.06)*(.7+.5*step(.3,fract(x*7.5)))*(1.-.3*far),guide);}
 alb*=(.45+dirt*.9)*(1.-gap*.6);
 vec3 lit=street(vW,n),col=alb*(.3+lit*2.1);
 if(n.y>.5){float wet=smoothstep(.35,.7,vn(vW.xz*vec2(.6,.35)));vec2 b=(vec2(vn(vW.xz*2.3),vn(vW.xz*2.3+7.))-.5)*.06;vec3 R=reflect(V,normalize(vec3(b.x,1.,b.y)));
  col+=fronts(vW,R,1.)*(.04+.96*pow(1.-max(0.,-V.y),5.))*mix(.16,.6,wet)*(1.-gap*.7);}
 gl_FragColor=vec4(haze(col,vW),1.);}`;

export function buildRoad(scene: T.Scene, uni: Uni, mirrors: Mirrors['uni']) {
  const road = new T.Mesh(new T.PlaneGeometry(22, LEN), new T.ShaderMaterial({ uniforms: { ...uni, uMir: mirrors.uMir, uMirOn: mirrors.uMirOn, uRes: mirrors.uRes }, vertexShader: VERT, fragmentShader: ROAD }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, ZC);
  const walkM = new T.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: WALK });
  const walks = [-1, 1].map((s) => {
    const w = new T.Mesh(new T.BoxGeometry(8, 0.3, LEN), walkM);
    w.position.set(s * 15, 0.15, ZC);
    return w;
  });
  // The road mirrors the street, but not itself: of the two mirror pictures it belongs into the one behind the bike only.
  [road, ...walks].forEach((o) => scene.add(shines(o, true)));
}
