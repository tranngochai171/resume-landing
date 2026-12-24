import * as T from 'three';
import { drawSign, type Fonts } from '../textures';
import type { Uni } from '../world';
import { HAZE, type RGB } from './light';
import { shines } from './mirrors';

/** Pixels of one lying sign; a standing one is the same turned upright. The sheet is four of them wide. */
const W = 512, H = 128, COLS = 4;
type Sign = { key: string; w: number; h: number; x: number; y: number; z: number; ry: number };

/** The colour of a sign as light: '#FF2D95' to 0..1. */
export const lightOf = (hex: string): RGB => new T.Color().setStyle(hex).toArray() as RGB;

/** All neon signs of the avenue: light boxes sharing one sheet of pictures, so that they are drawn in one go. */
export class Signs {
  private kinds = new Map<string, { text: string; col: string; tall: boolean }>();
  private list: Sign[] = [];

  /** Whether this sign has not been hung before. */
  add(text: string, col: string, tall: boolean, w: number, h: number, x: number, y: number, z: number, ry: number) {
    const key = text + col + tall, fresh = !this.kinds.has(key);
    if (fresh) this.kinds.set(key, { text, col, tall });
    this.list.push({ key, w, h, x, y, z, ry });
    return fresh;
  }

  build(scene: T.Scene, uni: Uni, fonts: Fonts) {
    const all = Array.from(this.kinds), wide = all.filter(([, k]) => !k.tall), tall = all.filter(([, k]) => k.tall);
    const rows = Math.ceil(wide.length / COLS), sheet = document.createElement('canvas'), per = (W * COLS) / H;
    [sheet.width, sheet.height] = [W * COLS, rows * H + Math.ceil(tall.length / per) * W];
    const g = sheet.getContext('2d'), cell = new Map<string, number[]>();
    const put = ([key, k]: (typeof all)[number], x: number, y: number) => {
      const [w, h] = k.tall ? [H, W] : [W, H];
      cell.set(key, [x / sheet.width, 1 - (y + h) / sheet.height, w / sheet.width, h / sheet.height]);
      if (!g) return;
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      drawSign(g, fonts, k.text, k.col, k.tall);
      g.restore();
    };
    wide.forEach((k, i) => put(k, (i % COLS) * W, Math.floor(i / COLS) * H));
    tall.forEach((k, i) => put(k, (i % per) * H, rows * H + Math.floor(i / per) * W));
    const map = new T.CanvasTexture(sheet), geo = new T.BoxGeometry(1, 1, 0.16).translate(0, 0, -0.08);
    map.anisotropy = 8;
    const im = new T.InstancedMesh(
      geo,
      new T.ShaderMaterial({
        uniforms: { ...uni, uMap: { value: map } },
        vertexShader: `attribute vec4 aCell;varying vec2 vUv;varying vec3 vW;varying float vEdge;varying float vS;
void main(){vEdge=step(abs(normal.z),.5);vUv=aCell.xy+(.01+uv*.98)*aCell.zw;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vS=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);gl_Position=projectionMatrix*viewMatrix*w;}`,
        // One sign in fourteen has a loose contact.
        fragmentShader: `uniform sampler2D uMap;uniform float uTime;varying vec2 vUv;varying vec3 vW;varying float vEdge;varying float vS;${HAZE}
void main(){vec3 c=mix(texture2D(uMap,vUv).rgb*1.18,vec3(.03,.028,.04),vEdge);float t=uTime*9.+vS*70.;c*=1.-step(.93,vS)*step(.72,fract(sin(floor(t))*43758.5))*step(.55,fract(uTime*.13+vS*9.))*.75;gl_FragColor=vec4(haze(c,vW),1.);}`,
      }),
      this.list.length,
    );
    const at = new T.InstancedBufferAttribute(new Float32Array(this.list.length * 4), 4), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    this.list.forEach((s, i) => {
      im.setMatrixAt(i, m.compose(new T.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.ry), new T.Vector3(s.w, s.h, 1)));
      at.set(cell.get(s.key)!, i * 4);
    });
    geo.setAttribute('aCell', at);
    im.frustumCulled = false;
    scene.add(shines(im));
  }
}
