import * as T from 'three';
import { bareArms, type Arms } from './arms';
import { bareSkin, paintSkin, shapes, type Machine } from './machine';
import type { Upload } from './models';
import { gearOf, kmh, rpmOf } from './pure';
import type { Glow } from './street/light';
import type { Mirrors } from './street/mirrors';
import type { Fonts } from './textures';

export type Cockpit = {
  ck: T.Group;
  nP: T.MeshBasicMaterial;
  nC: T.MeshBasicMaterial;
  chevM: T.MeshBasicMaterial;
  chevTex: T.CanvasTexture;
  /** Handlebar, levers and the rider's arms: they turn with the steering. */
  bars: T.Group;
  arms: Arms;
  /** Everything the neon of the bike shines on: the bike and both gloves, and in which colour. */
  shone: [skin: T.MeshPhysicalMaterial, by: T.Color][];
  /** Light of the street from the left and from the right. */
  lamps: T.PointLight[];
  /** Whether the bike has come; until then the rider has nothing to sit on. */
  ready: boolean;
  wear: (bike: Machine, maxAniso: number, upload: Upload) => Promise<void>;
  /** Smoothed boost 0..1. */
  bz: number;
  dashG: CanvasRenderingContext2D | null;
  dashTex: T.CanvasTexture;
};

/** The neon on the left and on the right of the bike. */
const PINK = new T.Color(1.1, 0.18, 0.65), CYAN = new T.Color(0.15, 0.85, 1.1);

/**
 * First-person sport bike. Everything solid comes from Blender (scripts/bike) and arrives after the start (`wear`); the
 * screen, the chevrons on the ridge and the mirrors that show the street behind are drawn here, into the places it leaves.
 */
export function buildCockpit(cam: T.PerspectiveCamera, rear: Mirrors['uni']): Cockpit {
  const ck = new T.Group(), bars = new T.Group();
  ck.visible = false;
  ck.add(bars);
  const C = (r: number, g: number, b: number) => new T.Color(r, g, b), skin = bareSkin(['colour', 'rest', 'glow']);
  const nP = new T.MeshBasicMaterial({ color: PINK }), nC = new T.MeshBasicMaterial({ color: CYAN });
  // Energy spine: scrolling chevrons down the ridge.
  const cc = document.createElement('canvas');
  cc.width = 64;
  cc.height = 128;
  const cg = cc.getContext('2d');
  if (cg) {
    cg.strokeStyle = '#fff';
    cg.lineWidth = 13;
    cg.lineJoin = 'miter';
    cg.beginPath();
    cg.moveTo(6, 104);
    cg.lineTo(32, 44);
    cg.lineTo(58, 104);
    cg.stroke();
  }
  const chevTex = new T.CanvasTexture(cc);
  chevTex.wrapS = chevTex.wrapT = T.RepeatWrapping;
  chevTex.repeat.set(1, 16);
  const chevM = new T.MeshBasicMaterial({ map: chevTex, color: C(1, 0.2, 0.7), transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false });
  const made: Record<string, T.Material> = {
    skin,
    glass: new T.MeshPhysicalMaterial({ color: 0x6a4a9a, metalness: 0, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false }),
    chevrons: chevM,
    'pink light': nP,
    'cyan light': nC,
    'pink dim': new T.MeshBasicMaterial({ color: C(0.5, 0.08, 0.3) }),
    'cyan dim': new T.MeshBasicMaterial({ color: C(0.07, 0.4, 0.52) }),
    'white light': new T.MeshBasicMaterial({ color: C(2.2, 2.4, 2.6) }),
  };
  const part = (par: T.Object3D, name: string) => {
    const o = new T.Mesh<T.BufferGeometry, T.Material>(new T.PlaneGeometry(0, 0), made[name]);
    if (name === 'glass') o.renderOrder = 2;
    par.add(o);
    return [name, o] as const;
  };
  const parts = { still: Object.keys(made).map((n) => part(ck, n)), bars: ['skin', 'pink light', 'cyan light'].map((n) => part(bars, n)) };
  const arms = bareArms([nP, nC]);
  bars.add(arms.all);

  // The screen of the instruments.
  const dc = document.createElement('canvas');
  dc.width = 512;
  dc.height = 256;
  const dashG = dc.getContext('2d'), dashTex = new T.CanvasTexture(dc);
  dashTex.anisotropy = 8;
  const pod = new T.Group(), screen = new T.Mesh(new T.PlaneGeometry(0.46, 0.23), new T.MeshBasicMaterial({ map: dashTex }));
  pod.position.set(0, -0.43, -1.22);
  pod.rotation.x = -0.8;
  screen.position.z = 0.032;
  ck.add(pod.add(screen));

  // The glass of the mirrors shows what the rear camera sees, each its own half (street/mirrors.ts).
  const pane = (s: number) => {
    const sh = new T.Shape(), pts = [[-0.115, -0.05], [0.07, -0.062], [0.128, -0.012], [0.112, 0.05], [-0.075, 0.062], [-0.125, 0.015]].map(([x, y]) => new T.Vector2(s * x, y));
    // Corners cut round.
    pts.forEach((p, i) => {
      const a = pts[(i + 5) % 6], b = pts[(i + 1) % 6], from = p.clone().lerp(a, 0.3), to = p.clone().lerp(b, 0.3);
      if (i) sh.lineTo(from.x, from.y);
      else sh.moveTo(from.x, from.y);
      sh.quadraticCurveTo(p.x, p.y, to.x, to.y);
    });
    return sh;
  };
  const mirror = new T.ShaderMaterial({
    uniforms: { uRear: rear.uRear, uRearOn: rear.uRearOn },
    vertexShader: 'varying vec2 vUv;varying float vS;void main(){vUv=uv;vS=normal.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D uRear;uniform float uRearOn;varying vec2 vUv;varying float vS;
void main(){vec2 q=vUv*2.-1.;vec3 dim=mix(vec3(.05,.02,.07),vec3(.012,.01,.022),smoothstep(-.2,.7,q.y))+(vS<0.?vec3(.3,.06,.2):vec3(.04,.2,.28))*exp(-abs(q.y+.12)*9.);
 vec2 at=vec2(1.-(vS<0.?.02+vUv.x*.44:.54+vUv.x*.44),.06+vUv.y*.88);gl_FragColor=vec4(mix(dim,texture2D(uRear,at).rgb*1.05,uRearOn)*(1.-.35*dot(q,q)*.5)+vec3(.02,.03,.045),1.);}`,
  });
  for (const s of [-1, 1]) {
    const gg = new T.ShapeGeometry(pane(s), 6), gp = gg.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      gg.attributes.uv.setXY(i, gp.getX(i) / 0.256 + 0.5, gp.getY(i) / 0.124 + 0.5);
      gg.attributes.normal.setXYZ(i, s, 0, 0);
    }
    const glass = new T.Mesh(gg, mirror);
    glass.position.set(s * 0.6, -0.285, -1.05);
    glass.rotation.set(-0.06, -s * 0.36, s * 0.05);
    glass.translateZ(-0.0015);
    ck.add(glass);
  }

  const spot = new T.SpotLight(0xcff4ff, 3.2, 170, 0.5, 0.6, 0);
  spot.position.set(0, -0.6, -2);
  const tgt = new T.Object3D();
  tgt.position.set(0, -3, -40);
  cam.add(tgt);
  spot.target = tgt;
  cam.add(spot);
  // What the bike catches of the street: the light of the shops and signs on its left and on its right (animCockpit).
  const lamps = [-1, 1].map((s) => {
    const l = new T.PointLight(0xffffff, 2.2, 4, 0);
    l.position.set(s * 1.1, 0.28, -1.75);
    ck.add(l);
    return l;
  });
  cam.add(ck);
  const A: Cockpit = {
    ck, nP, nC, chevM, chevTex, bars, arms, lamps, bz: 0, dashG, dashTex,
    // The pictures of the glow have the colours of the bike in them already; that of the gloves serves both hands.
    shone: [[skin, C(1, 1, 1)], ...arms.hands.map((h, i): [T.MeshPhysicalMaterial, T.Color] => [h.skin.material, i ? CYAN : PINK])],
    ready: false,
    async wear(bike, maxAniso, upload) {
      await paintSkin([skin], bike, maxAniso, upload);
      for (const group of ['still', 'bars'] as const) {
        const list = shapes(bike, group);
        for (const [name, o] of parts[group]) {
          o.geometry.dispose();
          o.geometry = list[name];
          o.scale.setScalar(bike.model.about.scale);
        }
      }
      A.ready = true;
    },
  };
  return A;
}

const NEON = [new T.Color(0.75, 0.14, 0.44), new T.Color(0.1, 0.52, 0.66)], passing = new T.Color();
/** Turning bars, light of the street, boost glow and chevron flow. Returns whether boost is visibly on. */
export function animCockpit(A: Cockpit, dt: number, v: number, st: number, boost: boolean, glow: Glow, z: number) {
  const sp = Math.abs(v);
  // The bars turn about the steering head; the faster, the less it takes.
  const a = (-st * 0.2) / (1 + sp * 0.012), c = Math.cos(a), s = Math.sin(a), pz = -1;
  A.bars.rotation.y = a;
  A.bars.position.set(-s * pz, 0, pz - c * pz);
  A.lamps.forEach((l, i) => l.color.lerp(glow.passing(i ? 1 : -1, z - 4, passing).multiplyScalar(0.55).add(NEON[i]), Math.min(1, dt * 12)));
  A.bz += ((boost && sp > 2 ? 1 : 0) - A.bz) * Math.min(1, dt * 5);
  const k = 0.7 + Math.min(1, sp / 90) * 0.7 + A.bz * 1.3;
  A.nP.color.copy(PINK).multiplyScalar(k);
  A.nC.color.copy(CYAN).multiplyScalar(k);
  for (const [skin, by] of A.shone) skin.emissive.copy(by).multiplyScalar(k);
  A.chevTex.offset.y = (A.chevTex.offset.y - (0.25 + sp * 0.05 + A.bz * 2) * dt) % 1;
  A.chevM.color.setRGB(1 + A.bz, 0.2 + A.bz * 1.4, 0.7 + A.bz * 1.2);
  A.chevM.opacity = 0.5 + Math.min(1, sp / 60) * 0.5;
  return A.bz > 0.5;
}

/** Redraw the dashboard screen: rev bar, speed, drive mode, boost and gear. */
export function drawDash(A: Cockpit, fonts: Fonts, v: number, modeLabel: string, auto: boolean, boostOn: boolean) {
  const g = A.dashG;
  if (!g) return;
  const W = 512, H = 256;
  g.fillStyle = '#05040a';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,229,255,0.04)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
  g.strokeStyle = '#00E5FF';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(24, 4);
  g.lineTo(W - 4, 4);
  g.lineTo(W - 4, H - 24);
  g.lineTo(W - 24, H - 4);
  g.lineTo(4, H - 4);
  g.lineTo(4, 24);
  g.closePath();
  g.stroke();
  const gi = gearOf(v);
  const rpm = rpmOf(v, gi);
  for (let i = 0; i < 28; i++) {
    const x = 20 + i * 16.6, h = 10 + i * 1.9, on = i < rpm * 28;
    g.fillStyle = on ? (i >= 22 ? '#FF2D95' : '#00E5FF') : '#17162a';
    g.beginPath();
    g.moveTo(x, 112);
    g.lineTo(x + 11, 112);
    g.lineTo(x + 17, 112 - h);
    g.lineTo(x + 6, 112 - h);
    g.closePath();
    g.fill();
  }
  const mono = (w: number, px: number) => `${w} ${px}px ${fonts.mono}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#7c7c98';
  g.font = mono(700, 18);
  g.fillText('TOPY-01', 22, 36);
  g.fillStyle = '#00E5FF';
  g.font = mono(700, 108);
  g.fillText(kmh(v), 16, 230);
  g.fillStyle = '#FF2D95';
  g.font = mono(700, 20);
  g.fillText('KM/H', 218, 230);
  g.fillStyle = auto ? '#27e08a' : '#9a9ab4';
  g.font = mono(700, 17);
  g.fillText(modeLabel, 218, 158);
  g.fillStyle = boostOn ? '#FF2D95' : '#2a2840';
  g.fillText('BOOST', 218, 186);
  g.strokeStyle = gi === 6 && rpm > 0.9 ? '#FF2D95' : '#00E5FF';
  g.lineWidth = 2;
  g.strokeRect(384, 128, 106, 104);
  g.fillStyle = '#7c7c98';
  g.font = mono(700, 13);
  g.fillText('GEAR', 394, 148);
  g.fillStyle = '#fff';
  g.font = mono(700, 78);
  g.textAlign = 'center';
  g.fillText(gi ? String(gi) : 'N', 437, 220);
  A.dashTex.needsUpdate = true;
}
