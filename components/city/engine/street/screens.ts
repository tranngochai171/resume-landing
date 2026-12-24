import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mkRng } from '../pure';
import { canvasTex, type Fonts } from '../textures';
import type { Uni } from '../world';
import type { Slice } from '../yield';
import { HAZE, NOISE, type Glow, type RGB } from './light';
import { shines } from './mirrors';

/** Size of one advert in pixels, and how the sheet holds the six of them. */
const W = 384, H = 512, COLS = 3, ROWS = 2;
type G = CanvasRenderingContext2D;

const fade = (g: G, a: string, b: string, c = b) => {
  const l = g.createLinearGradient(0, 0, 0, H);
  [a, b, c].forEach((q, i) => l.addColorStop(i / 2, q));
  g.fillStyle = l;
  g.fillRect(0, 0, W, H);
};
const oval = (g: G, c: string | CanvasGradient, x: number, y: number, a: number, b: number, t = 0) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, a, b, t, 0, 7);
  g.fill();
};
const curve = (g: G, c: string, w: number, p: number[]) => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
  g.stroke();
};
const words = (g: G, font: string, t: string, y: number, px: number, c: string, glow = c) => {
  g.font = `700 ${px}px ${font}`;
  // As big as asked for, or as fits.
  g.font = `700 ${Math.floor(px * Math.min(1, (W - 36) / g.measureText(t).width))}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = glow;
  g.shadowBlur = 18;
  g.fillStyle = c;
  g.fillText(t, W / 2, y);
  g.shadowBlur = 0;
  g.fillText(t, W / 2, y);
};

/** One koi from above, head towards -y, tail swinging by `t`. */
function koi(g: G, x: number, y: number, turn: number, k: number, body: string, spots: string) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  g.fillStyle = body;
  g.globalAlpha = 0.75;
  for (const s of [-1, 1]) oval(g, body, s * 30, -28, 24, 10, s * 0.7);
  g.beginPath();
  g.moveTo(-3, 62);
  g.bezierCurveTo(-20, 84, -44, 96, -34, 124);
  g.bezierCurveTo(-14, 112, -6, 104, 2, 88);
  g.bezierCurveTo(8, 108, 24, 118, 46, 118);
  g.bezierCurveTo(40, 92, 18, 82, 5, 62);
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(0, -78);
  g.bezierCurveTo(28, -74, 30, -20, 20, 14);
  g.bezierCurveTo(14, 40, 8, 56, 2, 68);
  g.bezierCurveTo(-8, 52, -16, 36, -21, 12);
  g.bezierCurveTo(-30, -20, -28, -74, 0, -78);
  g.save();
  g.fill();
  g.clip();
  oval(g, spots, -6, -44, 17, 20, 0.3);
  oval(g, spots, 10, 2, 15, 22, -0.2);
  oval(g, spots, -6, 42, 10, 13);
  g.strokeStyle = 'rgba(255,255,255,.28)';
  g.lineWidth = 1.2;
  for (let j = 0; j < 11; j++)
    for (let i = -3; i < 4; i++) {
      g.beginPath();
      g.arc(i * 10 + (j % 2) * 5, -44 + j * 9, 6, 0.3, 2.8);
      g.stroke();
    }
  g.restore();
  for (const s of [-1, 1]) oval(g, '#100a12', s * 13, -60, 3.4, 4.4);
  g.restore();
}

/** The adverts; all their brands are made up. The sixth points to the race of this very page. */
const ADS: ((g: G, f: Fonts) => void)[] = [
  (g, f) => {
    fade(g, '#4a0610', '#a3160f', '#2a0308');
    for (let i = 0; i < 16; i++) curve(g, 'rgba(255,170,60,.12)', 9, [192, 300, 192, 300, 192 + Math.cos(i * 0.4) * 200, 300 + Math.sin(i * 0.4) * 200, 192 + Math.cos(i * 0.4) * 420, 300 + Math.sin(i * 0.4) * 420]);
    // The bowl, then what is in it.
    g.fillStyle = '#e9e2d2';
    g.beginPath();
    g.moveTo(46, 300);
    g.bezierCurveTo(56, 400, 130, 432, 192, 432);
    g.bezierCurveTo(254, 432, 328, 400, 338, 300);
    g.fill();
    curve(g, '#23407e', 7, [60, 336, 110, 404, 274, 404, 324, 336]);
    curve(g, '#23407e', 3, [68, 352, 116, 416, 268, 416, 316, 352]);
    oval(g, '#f6f1e6', 192, 300, 147, 50);
    oval(g, '#a5611c', 192, 303, 133, 42);
    g.save();
    g.beginPath();
    g.ellipse(192, 303, 133, 42, 0, 0, 7);
    g.clip();
    for (let i = 0; i < 17; i++) curve(g, i % 3 ? '#fbf3dc' : '#e5d8b4', 5, [70 + i * 13, 340, 60 + i * 15, 310, 120 + i * 11, 300, 90 + i * 14, 268]);
    for (const [x, y, t] of [[120, 292, 0.3], [160, 316, -0.2], [214, 288, 0.2]]) {
      oval(g, '#8c3a34', x, y, 34, 13, t);
      oval(g, '#c4736a', x - 3, y - 2, 25, 7, t);
    }
    for (let i = 0; i < 26; i++) oval(g, i % 2 ? '#3fae3c' : '#8fdc5c', 90 + ((i * 47) % 206), 278 + ((i * 29) % 50), 5, 3.4, i);
    for (const [x, y] of [[262, 296], [276, 312], [248, 318]]) oval(g, '#e3261c', x, y, 12, 4, 0.5);
    g.restore();
    curve(g, '#f0b45a', 9, [372, 176, 340, 210, 270, 260, 226, 296]);
    curve(g, '#d99338', 9, [386, 206, 350, 236, 290, 276, 250, 302]);
    words(g, f.display, 'PHỞ SAO ĐÊM', 88, 74, '#ffe9a8', '#ff9d2e');
    words(g, f.mono, 'NƯỚC DÙNG 24 GIỜ', 470, 30, '#ffffff', '#ff4d2e');
  },
  (g, f) => {
    fade(g, '#052a30', '#0d6a6c', '#04161c');
    // Glass with condensed milk below and coffee above, the tin filter on top.
    oval(g, 'rgba(0,0,0,.35)', 192, 418, 96, 16);
    const glass = g.createLinearGradient(0, 270, 0, 416);
    ['#2a1008', '#4b1f0e', '#f3e2c2', '#fff6e2'].forEach((c, i) => glass.addColorStop([0, 0.6, 0.72, 1][i], c));
    g.fillStyle = glass;
    g.beginPath();
    g.moveTo(118, 262);
    g.lineTo(266, 262);
    g.lineTo(252, 416);
    g.lineTo(132, 416);
    g.fill();
    g.strokeStyle = 'rgba(220,255,255,.8)';
    g.lineWidth = 5;
    g.stroke();
    for (const [x, y] of [[150, 296], [206, 288], [178, 318]]) {
      g.fillStyle = 'rgba(190,235,240,.35)';
      g.fillRect(x, y, 34, 30);
    }
    curve(g, 'rgba(255,255,255,.55)', 6, [134, 284, 136, 320, 140, 360, 143, 400]);
    g.fillStyle = '#c9d2d6';
    g.fillRect(100, 240, 184, 13);
    const tin = g.createLinearGradient(136, 0, 248, 0);
    ['#7d898f', '#f2f7f8', '#98a4aa', '#5d686e'].forEach((c, i) => tin.addColorStop(i / 3, c));
    g.fillStyle = tin;
    g.fillRect(138, 178, 108, 63);
    oval(g, '#e4ebee', 192, 178, 58, 11);
    oval(g, '#aab4b9', 192, 170, 12, 7);
    for (const y of [270, 292]) oval(g, '#3a170a', 192, y, 4, 8);
    words(g, f.display, 'CÀ PHÊ PHIN', 74, 72, '#fff3d6', '#ffb14a');
    words(g, f.mono, 'TỈNH TỚI LÚC DEPLOY', 122, 27, '#7ff5ef', '#00e5ff');
    words(g, f.mono, 'MỞ CỬA 25/8', 468, 30, '#ffffff', '#00e5ff');
  },
  (g, f) => {
    fade(g, '#0b0418', '#3c0a4c', '#e0357f');
    // A city horizon, a grid running to it, and the name.
    oval(g, '#ff9b52', 192, 318, 104, 104);
    g.fillStyle = '#5d1059';
    for (let i = 0; i < 6; i++) g.fillRect(60, 330 + i * 16, 264, 3 + i * 1.6);
    g.fillStyle = '#12061f';
    for (let i = 0; i < 20; i++) g.fillRect(i * 20, 372 - ((i * 37) % 64), 18, 160);
    g.fillRect(0, 384, W, 140);
    g.strokeStyle = 'rgba(0,229,255,.75)';
    g.lineWidth = 2;
    for (let i = -9; i < 10; i++) {
      g.beginPath();
      g.moveTo(192 + i * 12, 384);
      g.lineTo(192 + i * 90, 512);
      g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.moveTo(0, 384 + i * i * 3.4);
      g.lineTo(W, 384 + i * i * 3.4);
      g.stroke();
    }
    words(g, f.display, 'TOPY.OS', 104, 84, '#ffffff', '#00e5ff');
    words(g, f.mono, '> SHIP IT_', 172, 36, '#ff7ac0', '#ff2d95');
  },
  (g, f) => {
    fade(g, '#03222e', '#0b5a55', '#02141b');
    const petal = (x: number, y: number, t: number, l: number, w: number, a: string, b: string) => {
      g.save();
      g.translate(x, y);
      g.rotate(t);
      const q = g.createLinearGradient(0, 0, 0, -l);
      q.addColorStop(0, a);
      q.addColorStop(1, b);
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-w, -l * 0.35, -w * 0.8, -l * 0.8, 0, -l);
      g.bezierCurveTo(w * 0.8, -l * 0.8, w, -l * 0.35, 0, 0);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 1.5;
      g.stroke();
      g.restore();
    };
    oval(g, '#0f7a58', 96, 408, 120, 28, -0.05);
    oval(g, '#13976a', 292, 424, 104, 24, 0.08);
    curve(g, '#0a4f3c', 2, [96, 408, 60, 400, 20, 404, -10, 412]);
    for (const [n, l, w, y] of [[9, 176, 38, 398], [7, 164, 40, 396], [5, 148, 38, 394]]) for (let i = 0; i < n; i++) petal(192, y, ((i / (n - 1)) * 2 - 1) * (0.52 + n * 0.085), l, w, '#fff0c9', n === 9 ? '#d42f7f' : n === 7 ? '#f0559c' : '#ff8fc0');
    oval(g, '#ffd23f', 192, 376, 26, 15);
    words(g, f.display, 'TRÀ SEN', 88, 84, '#ffe3f1', '#ff5aa8');
    words(g, f.mono, 'THƠM MÙI HỒ TÂY', 148, 28, '#9dfbe2', '#1fe0b4');
    words(g, f.mono, 'PHA CHẬM. SỐNG CHẬM.', 474, 26, '#ffffff', '#1fe0b4');
  },
  (g, f) => {
    fade(g, '#021a33', '#0a4f7a', '#01101f');
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = `rgba(140,230,255,${0.3 - i * 0.04})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(192, 270, 60 + i * 34, 52 + i * 30, 0, 0, 7);
      g.stroke();
    }
    koi(g, 118, 262, 0.35, 1.18, '#fff4ea', '#f2441d');
    koi(g, 268, 282, 3.5, 1.18, '#ff8a1e', '#fff0da');
    words(g, f.display, 'CHÉP HÓA RỒNG', 74, 66, '#ffffff', '#ff7a1e');
    words(g, f.mono, 'LÊN ĐỜI 2077', 470, 38, '#ffd98a', '#ff7a1e');
  },
  (g, f) => {
    // The eye of the dragon among its scales.
    fade(g, '#1a0308', '#5c0a10', '#160206');
    for (let j = 0; j < 17; j++)
      for (let i = -1; i < 10; i++) {
        const x = i * 44 + (j % 2) * 22, y = 20 + j * 32, l = g.createRadialGradient(x, y - 10, 2, x, y, 30);
        l.addColorStop(0, '#c4321c');
        l.addColorStop(0.7, '#6d0d12');
        l.addColorStop(1, '#2a0408');
        oval(g, l, x, y, 25, 29);
      }
    const lid = (k: number) => {
      g.beginPath();
      g.moveTo(192 - 168 * k, 292);
      g.bezierCurveTo(192 - 96 * k, 292 - 128 * k, 192 + 88 * k, 292 - 122 * k, 192 + 168 * k, 292 - 34 * k);
      g.bezierCurveTo(192 + 96 * k, 292 + 104 * k, 192 - 70 * k, 292 + 98 * k, 192 - 168 * k, 292);
    };
    g.fillStyle = '#150205';
    lid(1.12);
    g.fill();
    g.save();
    lid(1);
    g.clip();
    const iris = g.createRadialGradient(192, 276, 8, 192, 276, 150);
    ['#fff3a0', '#ffc21f', '#ff7a12', '#b51a08', '#3a0305'].forEach((c, i) => iris.addColorStop([0, 0.22, 0.45, 0.72, 1][i], c));
    g.fillStyle = iris;
    g.fillRect(0, 120, W, 300);
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * Math.PI * 2, l = 60 + ((i * 53) % 40);
      curve(g, i % 3 ? 'rgba(120,20,0,.42)' : 'rgba(255,240,150,.55)', 2.4, [192 + Math.cos(a) * 24, 276 + Math.sin(a) * 34, 192 + Math.cos(a) * 40, 276 + Math.sin(a) * 40, 192 + Math.cos(a + 0.1) * l * 0.8, 276 + Math.sin(a + 0.1) * l * 0.8, 192 + Math.cos(a) * l, 276 + Math.sin(a) * l]);
    }
    oval(g, '#0a0103', 192, 276, 15, 78);
    oval(g, 'rgba(255,255,255,.9)', 160, 238, 13, 9, -0.5);
    oval(g, 'rgba(255,255,255,.4)', 226, 312, 7, 5);
    g.restore();
    g.strokeStyle = '#ff6a1e';
    g.lineWidth = 5;
    lid(1.02);
    g.stroke();
    // The brow: horns of growing size sweeping up from the lid.
    for (let i = 0; i < 9; i++) {
      const t = i / 8, x = 44 + t * 270, y = 246 - Math.sin(t * 2.6) * 78, l = 26 + 44 * t;
      g.fillStyle = i % 2 ? '#ffb02e' : '#ff7a1a';
      g.beginPath();
      g.moveTo(x - 13, y);
      g.quadraticCurveTo(x + 4, y - l * 0.5, x + 22 + t * 18, y - l);
      g.quadraticCurveTo(x + 20, y - l * 0.35, x + 15, y + 5);
      g.fill();
    }
    words(g, f.display, 'ĐUA VỚI RỒNG', 72, 68, '#ffe9a8', '#ff3a1e');
    words(g, f.mono, 'ĐÊM NAY · 2400 M', 474, 34, '#ffffff', '#ff3a1e');
  },
];
/** What each of them throws on the street, on average. */
const CAST: RGB[] = [[0.75, 0.22, 0.12], [0.2, 0.55, 0.52], [0.6, 0.2, 0.5], [0.4, 0.45, 0.42], [0.2, 0.45, 0.62], [0.7, 0.18, 0.12]];

type Block = { x: number; z: number; w: number; d: number; h: number; s: number; tube?: boolean };

/** Which towers carry a screen on the wall that looks towards the rider: those that stand clear above the houses in front of them, not above other towers, where nobody looks up to. */
export function screenSpots(front: Block[]) {
  const out: { s: number; x: number; y: number; z: number; w: number; h: number }[] = [];
  for (const s of [-1, 1]) {
    const row = front.filter((b) => b.s === s).sort((a, b) => b.z - a.z);
    let last = Infinity;
    row.forEach((b, i) => {
      if (b.tube || b.z > 60 || b.z < -2660) return;
      // The highest of whatever the next 34 units towards the rider hold.
      const hides = Math.max(9, ...row.slice(0, i).filter((o) => o.z - o.d / 2 < b.z + b.d / 2 + 34).map((o) => o.h));
      const h = Math.min(20, b.h - hides - 4), w = Math.min(h * (W / H), b.w - 1.6);
      if (w < 8.5 || hides > 60 || last - b.z < 70) return;
      last = b.z;
      out.push({ s, x: s * (19.6 + w / 2), y: hides + 1.6 + (w * H) / W / 2, z: b.z + b.d / 2 + 0.3, w, h: (w * H) / W });
    });
  }
  return out;
}

/** Big LED walls with moving adverts. */
export async function buildScreens(scene: T.Scene, uni: Uni, fonts: Fonts, glow: Glow, front: Block[], slice: Slice) {
  const r = mkRng(61), spots = screenSpots(front);
  if (!spots.length) return;
  const c = document.createElement('canvas');
  [c.width, c.height] = [W * COLS, H * ROWS];
  const g = c.getContext('2d');
  for (let i = 0; g && i < ADS.length; i++) {
    g.save();
    g.translate((i % COLS) * W, Math.floor(i / COLS) * H);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    ADS[i](g, fonts);
    g.restore();
    await slice();
  }
  const map = new T.CanvasTexture(c);
  map.anisotropy = 8;
  const walls = spots.map((p, i) => {
    const first = (i * 5 + Math.floor(r() * 2)) % ADS.length, b = new T.BoxGeometry(p.w + 0.5, p.h + 0.5, 0.6), n = b.attributes.position.count, k = new Float32Array(n * 3), lit = CAST[first];
    for (let q = 0; q < n; q++) k.set([first, r() * 0.001 + i * 0.37, b.attributes.normal.getZ(q) > 0.5 ? 1 : 0], q * 3);
    b.setAttribute('aK', new T.BufferAttribute(k, 3));
    glow.add('sign', p.s, p.z + 9, 16, [lit[0] * 0.5, lit[1] * 0.5, lit[2] * 0.5]);
    return b.translate(p.x, p.y, p.z);
  });
  const wall = new T.Mesh(
    mergeGeometries(walls),
    new T.ShaderMaterial({
      uniforms: { ...uni, uAds: { value: map } },
      vertexShader: 'attribute vec3 aK;varying vec3 vK;varying vec2 vUv;varying vec3 vW;void main(){vK=aK;vUv=uv;vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D uAds;uniform float uTime;varying vec3 vK;varying vec2 vUv;varying vec3 vW;${NOISE}${HAZE}
vec3 ad(float k,vec2 u){k=mod(k,${ADS.length}.);u=clamp(u,.004,.996);return texture2D(uAds,vec2((mod(k,${COLS}.)+u.x)/${COLS}.,1.-(floor(k/${COLS}.)+1.-u.y)/${ROWS}.)).rgb;}
void main(){vec2 u=(vUv-.5)*1.03+.5,o=max(-u,u-1.);if(vK.z<.5||max(o.x,o.y)>0.){gl_FragColor=vec4(haze(vec3(.02,.018,.028),vW),1.);return;}
 // Every nine seconds the next one, turned over cell by cell from the top.
 float T=uTime/9.+vK.y,n=floor(T),f=fract(T),k=floor(vK.x+.5)+n;vec2 cell=floor(u*vec2(9.,12.));
 float over=smoothstep(0.,.02,f*9./1.1-(1.-u.y)*.6-hs(cell+n)*.35),edge=over*(1.-over)*4.;
 vec2 z=(u-.5)*(.965+.03*sin(uTime*.5+vK.y*9.))+.5,rip=vec2(sin(u.y*17.+uTime*1.7),cos(u.x*14.+uTime*1.3))*.0045;
 vec3 c=mix(ad(k-1.,z+rip),ad(k,z+rip),over)+vec3(.5,.9,1.)*edge*.6;
 // A gleam wandering across, a slow bar rolling down, and the lamps it is made of once you are close.
 c*=1.+.35*smoothstep(.12,0.,abs(fract(uTime*.11+vK.y)*2.4-.7-(u.x+u.y*.35)));c*=.93+.07*smoothstep(.0,.3,abs(fract(u.y+uTime*.13)-.5));
 vec2 p=u*vec2(120.,160.),q=abs(fract(p)-.5);float px=max(fwidth(p.x),fwidth(p.y)),dot_=smoothstep(.5,.3,max(q.x,q.y))*1.5+.12;c*=mix(dot_,1.,smoothstep(.25,.6,px));
 gl_FragColor=vec4(haze(c*c*.38+c*.56,vW),1.);}`,
    }),
  );
  scene.add(shines(wall));
}
