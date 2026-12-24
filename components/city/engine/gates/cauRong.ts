import * as T from 'three';
import type { Kit, V3 } from './kit';
import { specks, type GateMaterials } from './paint';

/** A point of a plate's outline, in pixels of the photo it was traced from; 1 marks a sharp corner. */
type Pt = [x: number, y: number, corner?: 1];

/** The plates of the head as they were cut for the real bridge, seen from the side, nose to the left. */
const HEAD: Pt[] = [
  // nose, brow, crest
  [147, 243], [150, 205], [172, 168], [205, 152], [240, 144], [283, 157], [305, 178, 1], [335, 157], [375, 144], [405, 132], [430, 113, 1], [441, 140, 1], [455, 110], [485, 78], [530, 61], [572, 64], [600, 84, 1], [650, 77], [700, 66], [735, 52, 1], [780, 74], [814, 108, 1], [775, 103], [735, 108, 1], [766, 128, 1], [735, 143, 1],
  // the horn with its roll
  [790, 155], [850, 158], [890, 156, 1], [896, 134], [922, 110], [965, 98], [1012, 103], [1050, 130], [1065, 170], [1048, 212], [1005, 230], [940, 238], [880, 240, 1],
  // mane
  [940, 262], [1006, 280, 1], [950, 284], [880, 290], [810, 305], [740, 300], [628, 266, 1], [700, 302], [780, 318], [860, 312], [936, 338, 1], [880, 350], [810, 384], [720, 386], [626, 360, 1], [700, 392], [790, 405], [860, 390], [915, 394], [970, 424, 1], [900, 455], [820, 486], [740, 491], [670, 478], [606, 452, 1], [660, 508], [712, 552], [765, 612], [812, 658, 1], [745, 656], [685, 640], [634, 604], [595, 568, 1],
  // beard, chin, mouth
  [545, 571], [498, 572, 1], [492, 620], [473, 656, 1], [448, 620], [415, 588], [370, 566], [320, 543], [270, 505, 1], [186, 465, 1], [150, 395, 1], [118, 414, 1], [102, 380, 1], [62, 384, 1], [76, 352, 1], [64, 338, 1], [92, 312], [125, 296], [165, 283, 1], [170, 300], [195, 310], [232, 308], [272, 297, 1], [262, 268], [238, 246], [208, 238], [186, 246], [178, 262, 1], [160, 262],
];
/** The mask in front of it with its saw teeth, the fin of the cheek, the ring of the eye. */
const FACE: Pt[] = [
  [147, 243], [150, 205], [172, 168], [205, 152], [240, 144], [283, 157], [305, 178, 1], [335, 157], [375, 144], [405, 132], [430, 113, 1], [432, 150, 1], [470, 172], [500, 200], [516, 240], [548, 278, 1], [605, 343, 1], [503, 370, 1], [486, 468, 1], [425, 435, 1], [380, 522, 1], [312, 440, 1], [262, 504, 1], [217, 430, 1], [186, 465, 1], [150, 395, 1], [118, 414, 1], [102, 380, 1], [62, 384, 1], [76, 352, 1], [64, 338, 1], [92, 312], [125, 296], [165, 283, 1], [170, 300], [195, 310], [232, 308], [272, 297, 1], [262, 268], [238, 246], [208, 238], [186, 246], [178, 262, 1], [160, 262],
];
const FIN: Pt[] = [[540, 213], [585, 192], [640, 189], [675, 204], [695, 232, 1], [650, 248], [600, 264], [545, 280, 1], [528, 248]];
const EYE: Pt[] = Array.from({ length: 17 }, (_, i): Pt => [385 + 46 * Math.cos((i / 16) * Math.PI * 2), 226 + 46 * Math.sin((i / 16) * Math.PI * 2), ...(i % 16 ? [] : [1 as const])] as Pt).slice(0, 16);
/** The tail: a fan of flames. */
const TAIL: Pt[] = [
  [45, 405, 1], [52, 320], [105, 235], [140, 170, 1], [147, 215], [118, 285], [118, 345, 1], [160, 240], [225, 160], [247, 88, 1], [270, 145], [238, 205], [240, 270, 1], [262, 215], [330, 160], [369, 67, 1], [386, 130], [365, 205], [345, 262, 1], [400, 235], [440, 180], [457, 100, 1], [480, 150], [474, 230], [462, 290, 1], [500, 240], [530, 135, 1], [548, 195], [535, 265], [505, 325, 1], [565, 280], [617, 170, 1], [634, 230], [610, 305], [550, 375, 1], [640, 335], [722, 260, 1], [716, 340], [640, 405], [580, 500, 1], [650, 480], [712, 395, 1], [695, 480], [620, 580], [555, 625, 1], [630, 610], [692, 540, 1], [670, 640], [600, 725], [510, 750, 1], [540, 820, 1], [420, 860], [330, 840, 1], [200, 830], [100, 800, 1], [45, 740, 1], [0, 640], [-35, 540], [0, 440],
];

/** Where each plate lies in the gate's picture: the photo's x, y and scale, then the place in the picture. */
const AT = { head: [60, 46, 0.9, 2, 2], face: [60, 108, 0.9, 2, 566], eye: [335, 176, 0.9, 920, 10], tail: [-45, 60, 0.53, 600, 566] } as const;
const SIZE = 1024;
const HEART = [924, 120, 78, 70] as const, COLLAR = [912, 210, 108, 108] as const;

/** Runs along a closed outline: a smooth curve from corner to corner. */
function trace(pts: Pt[]) {
  const out: [number, number][] = [], first = pts.findIndex((p) => p[2]);
  let run = [pts[first]];
  for (let i = 1; i <= pts.length; i++) {
    const p = pts[(first + i) % pts.length];
    run.push(p);
    if (!p[2]) continue;
    const c = new T.SplineCurve(run.map(([x, y]) => new T.Vector2(x, y))), n = run.length > 2 ? (run.length - 1) * 3 : 1;
    for (let j = 0; j < n; j++) out.push(c.getPoint(j / n).toArray() as [number, number]);
    run = [p];
  }
  return out;
}

function draw(g: CanvasRenderingContext2D, W: number, H: number, r: () => number) {
  /** Fills a plate with paint, a little darker towards the ground and along its edge. */
  const plate = (part: keyof typeof AT, pts: Pt[], light: string, dark: string, detail: () => void = () => {}) => {
    const [x, y, s, u, v] = AT[part], ys = pts.map((p) => p[1]);
    g.save();
    g.translate(u, v);
    g.scale(s, s);
    g.translate(-x, -y);
    g.beginPath();
    for (const p of trace(pts)) g.lineTo(...p);
    g.closePath();
    g.clip();
    const c = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    c.addColorStop(0, light);
    c.addColorStop(1, dark);
    g.fillStyle = c;
    g.fillRect(x - 60, y - 60, 1200, 1000);
    g.lineJoin = g.lineCap = 'round';
    detail();
    g.beginPath();
    for (const p of trace(pts)) g.lineTo(...p);
    g.closePath();
    g.strokeStyle = 'rgba(70,38,0,.55)';
    g.lineWidth = 9;
    g.stroke();
    g.restore();
  };
  const line = (w: number, c: string, ...p: number[]) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(p[0], p[1]);
    if (p.length > 6) g.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]);
    else g.quadraticCurveTo(p[2], p[3], p[4], p[5]);
    g.stroke();
  };
  const dot = (c: string, x: number, y: number, a: number, b: number, turn = -0.25) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, a, b, turn, 0, 7);
    g.fill();
  };
  const SEAM = 'rgba(80,45,0,.6)', SHADE = 'rgba(58,28,0,.62)', SHINE = 'rgba(255,236,150,.75)';

  plate('head', HEAD, '#e3a927', '#a5640f', () => {
    // The mask and the fin throw their shadow on it.
    g.fillStyle = SHADE;
    for (const pts of [FACE, FIN]) {
      g.beginPath();
      for (const [x, y] of trace(pts)) g.lineTo(x + 13, y + 17);
      g.fill();
    }
    // Seams between the steel sheets, a groove down the middle of every lock.
    for (const [y, a, b] of [[148, 460, 720], [205, 560, 900], [380, 500, 640], [470, 480, 600], [540, 330, 560]]) line(2.5, SEAM, a, y, (a + b) / 2, y - 7, b, y - 12);
    for (const p of [[700, 255, 820, 280, 985, 278], [700, 330, 810, 352, 915, 338], [700, 425, 820, 448, 945, 424], [640, 540, 720, 610, 790, 648], [450, 110, 590, 90, 790, 98], [930, 215, 1010, 205, 1030, 160]]) line(4, SEAM, ...p);
    dot('#f0be41', 975, 168, 62, 58);
    line(6, SEAM, 1020, 205, 1062, 150, 1000, 118);
    line(6, SEAM, 1000, 118, 940, 105, 925, 160, 960, 190);
  });
  plate('face', FACE, '#f3bf3c', '#c47f18', () => {
    // Brow and lid sweep up from the corner of the mouth.
    g.fillStyle = SHADE;
    g.beginPath();
    g.moveTo(312, 292);
    g.quadraticCurveTo(330, 235, 440, 165);
    g.lineTo(436, 128);
    g.quadraticCurveTo(300, 180, 286, 262);
    g.fill();
    g.fillStyle = '#f7c94c';
    g.beginPath();
    g.moveTo(303, 288);
    g.quadraticCurveTo(318, 226, 430, 152);
    g.lineTo(430, 113);
    g.quadraticCurveTo(292, 168, 279, 256);
    g.fill();
    line(3, SEAM, 303, 288, 318, 226, 430, 152);
    // Scallops of the nose.
    line(8, SEAM, 160, 232, 205, 262, 200, 205);
    line(8, SEAM, 200, 205, 225, 212, 262, 184, 300, 205);
    line(4, SHINE, 166, 196, 190, 160, 240, 158);
    for (const [y, a, b] of [[290, 330, 540], [345, 180, 420], [415, 240, 480]]) line(2.5, SEAM, a, y, (a + b) / 2, y - 9, b, y - 16);
    // Rivets along lip and cheek, holes above the teeth.
    for (const [x, y] of [[429, 160], [467, 170], [495, 190], [508, 222], [508, 252], [288, 301], [258, 333], [221, 338], [179, 346], [152, 332], [135, 307]]) {
      dot(SHADE, x + 4, y + 6, 17, 12);
      dot('#fbd25c', x, y, 16, 11);
    }
    for (const [x, y] of [[143, 363], [207, 380], [274, 407], [362, 412], [432, 382], [501, 306]]) {
      dot(SHINE, x + 1, y + 3, 19, 17);
      dot('#3b1e04', x, y, 18, 16);
    }
  });
  plate('face', FIN, '#f4c244', '#d2911f', () => {
    line(4, SEAM, 545, 262, 610, 240, 680, 226);
    line(4, SEAM, 560, 220, 610, 205, 660, 212);
  });
  plate('eye', EYE, '#f7ca4e', '#d9981f', () => {
    dot('#7a4508', 385, 226, 37, 37);
    dot('#e9b233', 385, 226, 33, 33);
  });
  plate('tail', TAIL, '#efb634', '#a8640f', () => {
    // Every flame starts deep in the plate, at the scroll in its middle.
    for (const [c, w, o] of [[SHADE, 16, 5], ['#ffd766', 5, -4]] as [string, number, number][])
      for (const p of [[70, 470, 50, 380, 95, 300], [150, 430, 110, 330, 175, 240], [240, 400, 200, 310, 285, 215], [330, 400, 330, 310, 400, 235], [400, 420, 430, 330, 480, 280], [440, 470, 500, 400, 550, 350], [440, 540, 540, 480, 610, 440], [420, 620, 510, 600, 590, 590], [360, 700, 440, 700, 530, 740], [230, 720, 300, 770, 330, 830]]) line(w, c, ...p.map((q) => q + o));
    // Openings cut into it: an eye shaped like an almond, leaves around its lower corner.
    const cut = (c: string, ...p: number[]) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
      g.fill();
    };
    cut('#ffd766', 90, 445, 100, 330, 240, 290, 352, 262, 345, 360, 300, 480, 215, 550, 130, 560, 85, 500, 90, 445);
    cut('#5e3204', 104, 445, 114, 345, 240, 305, 336, 280, 330, 362, 288, 468, 212, 532, 140, 540, 100, 495, 104, 445);
    cut('#eab137', 138, 450, 146, 372, 238, 336, 305, 318, 296, 380, 262, 440, 226, 452, 196, 460, 186, 432, 208, 414, 170, 412, 158, 470, 200, 508, 160, 508, 136, 484, 138, 450);
    for (const [x, y, a, l] of [[70, 600, 2.9, 78], [118, 618, 1.75, 92], [168, 600, 0.7, 84]]) {
      const [c, s] = [Math.cos(a) * l, Math.sin(a) * l], [n, q] = [-s * 0.42, c * 0.42];
      cut('#ffd766', x - 3, y - 3, x + c * 0.3 + n, y + s * 0.3 + q, x + c * 0.7 + n, y + s * 0.7 + q, x + c, y + s, x + c * 0.7 - n, y + s * 0.7 - q, x + c * 0.3 - n, y + s * 0.3 - q, x - 3, y - 3);
      cut('#5e3204', x, y, x + c * 0.3 + n * 0.8, y + s * 0.3 + q * 0.8, x + c * 0.7 + n * 0.8, y + s * 0.7 + q * 0.8, x + c * 0.95, y + s * 0.95, x + c * 0.7 - n * 0.8, y + s * 0.7 - q * 0.8, x + c * 0.3 - n * 0.8, y + s * 0.3 - q * 0.8, x, y);
    }
  });
  // Half a collar of the back, a triangle: ridge on the left, front edge below, rim on the slant.
  {
    const [x, y, w, h] = COLLAR, c = g.createLinearGradient(0, y, 0, y + h);
    c.addColorStop(0, '#ffd45a');
    c.addColorStop(0.55, '#dd9f24');
    c.addColorStop(1, '#8f560c');
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
    for (const [ink, t, o] of [['#ffe28a', 5, 11], ['#6d3d06', 9, 3]] as [string, number, number][]) {
      g.strokeStyle = ink;
      g.lineWidth = t;
      g.beginPath();
      g.moveTo(x - o, y - o * 0.4);
      g.lineTo(x + w - o * 2.4, y + h - o);
      g.lineTo(x, y + h - o);
      g.stroke();
    }
    g.fillStyle = '#ffe28a';
    g.fillRect(x, y, 6, h);
    for (let i = 0; i < 3; i++) dot('#7d490a', x + w * (0.18 + i * 0.18), y + h * 0.78, 4, 4);
  }
  const [x, y, w, h] = HEART;
  g.fillStyle = '#eef6ff';
  g.beginPath();
  g.moveTo(x + w * 0.44, y + h * 0.96);
  g.bezierCurveTo(x - w * 0.12, y + h * 0.62, x + w * 0.02, y - h * 0.02, x + w * 0.42, y + h * 0.24);
  g.bezierCurveTo(x + w * 0.7, y - h * 0.2, x + w * 1.12, y + h * 0.34, x + w * 0.44, y + h * 0.96);
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  specks(g, W, H, r, 2200);
  g.globalCompositeOperation = 'source-over';
}

/** Painted steel: a weld round the tube every few metres, a faint line along it. */
function sheetSteel(g: CanvasRenderingContext2D, W: number, H: number, r: () => number) {
  g.fillStyle = '#f1f1ef';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(70,40,0,.5)';
  g.fillRect(0, 0, 3, H);
  g.fillStyle = 'rgba(255,255,255,.8)';
  g.fillRect(3, 0, 3, H);
  g.fillStyle = 'rgba(70,40,0,.18)';
  g.fillRect(0, H * 0.4, W, 2);
  specks(g, W, H, r, 260, 0.8);
}

/**
 * Cầu Rồng, the Dragon Bridge of Đà Nẵng: five yellow steel tubes leap along the median in three arches, spiked
 * collars on their back, the deck hung from them on rods. The head is a stack of flat steel plates, as on the
 * bridge; here it turns its cheek to the riders. Behind the last arch the tail opens like a fan of flames.
 */
export function cauRong(k: Kit, m: GateMaterials) {
  const pic = m.pieces(SIZE, SIZE, 104, draw, { alphaTest: 0.5, roughness: 0.42 });
  const steel = m.pieces(256, 128, 107, sheetSteel, { color: new T.Color(0.89, 0.63, 0.14), roughness: 0.4 }), { lime, slabs } = m;
  steel.userData.size = 7;
  const X = -14.9, R = 0.62, X_ = new T.Vector3(1, 0, 0);

  /** A flat piece between four corners. */
  const quad = (mt: T.Material, a: V3, b: V3, c: V3, d: V3, nu = 1, nv = 1) => {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    k.sheet(mt, nu, nv, (u, v) => [...[0, 1, 2].map((i) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v), u * w, v * h]);
  };
  /** The body along a line that runs from front to back: tubes, clamps, lights; on its back `n` collars between `from` and `to`. */
  const body = (line: V3[], segs: number, [from, to, n]: [number, number, number], splay = (t: number) => 1 + 0.45 * Math.abs(2 * t - 1) ** 5) => {
    const curve = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(...p)));
    curve.arcLengthDivisions = 60;
    /** Place of a point next to the middle line: to the side, out from the back, further on. */
    const at = (t: number, side: number, out: number, on = 0): V3 => {
      const c = curve.getPointAt(t), along = curve.getTangentAt(t), s = X_.clone().addScaledVector(along, -along.x).normalize();
      return c.addScaledVector(s, side).addScaledVector(s.cross(along), out).addScaledVector(along, on).toArray() as V3;
    };
    const len = curve.getLength(), TUBES = [[0, 1.35], [1.3, 0.35], [-1.3, 0.35], [0.95, -1.15], [-0.95, -1.15]];
    for (const [s, o] of TUBES) {
      const p = Array.from({ length: segs + 1 }, (_, i) => at(i / segs, s * splay(i / segs), o * splay(i / segs)));
      k.tube(steel, p, R, R, 8, segs);
      for (let t = 0.08; t < 0.95; t += 4.4 / len) k.tube(steel, [at(t, s * splay(t), o * splay(t), -0.22), at(t, s * splay(t), o * splay(t), 0.22)], R + 0.12, R + 0.12, 8, 1);
    }
    for (let i = 0; i < n; i++) {
      // A folded plate over the upper tubes, its ridge rising to a point at the back; a dark rim shows its edge.
      const t = from + ((to - from) * i) / (n - 1), F = at(t, 0, 2.15, -1.5), P = at(t, 0, 3.5, 2.1), rim = (side: number, d = 0) => at(t, side * (2.55 - d), 0.5 - d, 1.1 - d);
      for (const s of [1, -1]) {
        const E = rim(s), [px, py, w, h] = COLLAR;
        k.sheet(pic, 2, 3, (u, v) => {
          const o = s > 0 ? u : 1 - u;
          return [...[0, 1, 2].map((i) => (F[i] + (E[i] - F[i]) * o) * (1 - v) + P[i] * v), (px + 2 + o * (1 - v) * (w - 4)) / SIZE, 1 - (py + 2 + (1 - v) * (h - 4)) / SIZE];
        });
      }
      k.light([0.5, 0.36, 0.25], () => {
        quad(steel, rim(1, 0.02), F, P, P);
        quad(steel, F, rim(-1, 0.02), P, P);
      });
    }
    // A string of lights on the side of the road.
    k.light([2.3, 1.6, 0.5], () => {
      for (let t = 0.05; t < 0.96; t += 2.2 / len) k.turned(m.glow, ...at(t, 1.3 * splay(t) + R + 0.1, 0.35), [[0, -0.15], [0.15, 0], [0, 0.15]], 4);
    });
    return at;
  };
  const plinth = (z: number, l: number) => {
    const [w, W, h] = [2.5, 2.95, 2.5], b: V3[] = [[X - W, 0.3, z + l + 0.9], [X + W, 0.3, z + l + 0.9], [X + W, 0.3, z - l - 0.9], [X - W, 0.3, z - l - 0.9]], t: V3[] = [[X - w, h, z + l], [X + w, h, z + l], [X + w, h, z - l], [X - w, h, z - l]];
    for (let i = 0; i < 4; i++) quad(lime, b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], 3, 2);
    quad(lime, t[0], t[1], t[2], t[3], 2, 2);
  };

  // Three arches: where they stand, how high they rise, how many collars they carry.
  for (const [a, b, rise, spikes] of [[-22, -66, 14, 10], [-72, -141, 23, 16], [-147, -191, 14, 10]]) {
    const n = Math.round((a - b) / 2.6), top = (t: number) => 1.9 + rise * 4 * t * (1 - t);
    body(Array.from({ length: 9 }, (_, i): V3 => [X, top(i / 8), a + (b - a) * (i / 8)]), n, [0.13, 0.87, spikes]);
    plinth(a, 1.5);
    plinth(b, 1.5);
    // Rods in crossed pairs carry the deck.
    for (let z = a - 6; z > b + 5; z -= 4.6)
      for (const s of [-0.9, 0.9])
        for (const d of [-1.7, 1.7]) k.tube(lime, [[X + s, 0.9, z], [X + s, top((z + d - a) / (b - a)) - 1.3, z + d]], 0.09, 0.09, 4, 1);
    for (let z = a - 2; z > b; z -= 11) {
      const y = top((z - a) / (b - a));
      k.lamp([X + 5.6, 1.2, z], [0.8, 0.66, 0.42], 14);
      k.lamp([X + 6.5, y + 3, z], [0.62, 0.52, 0.34], 12);
    }
  }

  // Neck and head.
  plinth(-15.2, 1.7);
  body([[-7.8, 19, -1.6], [-8.8, 17.2, -7], [-11.8, 13.4, -12], [-14.3, 7.8, -14.9], [X, 1.9, -15.4]], 14, [0.42, 0.8, 3], (t) => 1.1 + 0.25 * t);
  /** Puts a plate up at `x` across its stack: both painted faces and the rim that joins them. */
  const plate = (part: keyof typeof AT, cuts: Pt[][], x: number, thick: number, [jx, jy, s, pitch]: number[], tint: V3 = [1, 1, 1]) => {
    const [px, py, q, u0, v0] = AT[part], all = cuts.flat(), c = Math.cos(pitch), n = Math.sin(pitch);
    const [l, r, t, b] = [Math.min(...all.map((p) => p[0])) - 2, Math.max(...all.map((p) => p[0])) + 2, Math.min(...all.map((p) => p[1])) - 4, Math.max(...all.map((p) => p[1])) + 2];
    const spot = (a: number, h: number, x_: number): V3 => {
      const f = (jx - a) * s, up = (jy - h) * s;
      return [x_, up * c + f * n, f * c - up * n];
    };
    k.light(tint, () => {
      for (const side of [1, -1])
        k.sheet(pic, 8, 5, (u, v) => {
          const a = side > 0 ? l + (r - l) * u : r + (l - r) * u, h = b + (t - b) * v;
          return [...spot(a, h, x + (side * thick) / 2), (u0 + (a - px) * q) / SIZE, 1 - (v0 + (h - py) * q) / SIZE];
        });
      for (const cut of cuts) {
        const edge = trace(cut);
        k.sheet(steel, edge.length, 1, (u, v) => {
          const [a, h] = edge[Math.round(u * edge.length) % edge.length];
          return [...spot(a, h, x + (0.5 - v) * thick), u * edge.length * 0.4, v * thick];
        });
      }
    });
  };
  k.put(-7.4, 18.4, -2.6, -0.48, () => {
    const J = [780, 470, 0.025, 0.33], roll = (px: number, py: number, r: number) => {
      const f = (J[0] - px) * J[2], up = (J[1] - py) * J[2], c = Math.cos(J[3]), n = Math.sin(J[3]);
      k.tube(steel, [[-3, up * c + f * n, f * c - up * n], [3, up * c + f * n, f * c - up * n]], r, r, 12, 1);
    };
    for (const x of [-3.1, 3.1]) plate('head', [HEAD], x, 0.45, J);
    for (const x of [-1.6, 0, 1.6]) plate('head', [HEAD], x, 0.38, [765, 436, 0.0256, 0.33], [0.62, 0.38, 0.2]);
    for (const s of [-1, 1]) {
      plate('face', [FACE, FIN], s * 3.6, 0.42, J);
      plate('eye', [EYE], s * 4, 0.6, J);
    }
    // Rolls that run right through the stack: nose, brow, horn.
    roll(205, 198, 1.05);
    roll(540, 108, 0.85);
    roll(980, 168, 1.5);
    // The eyes shine.
    const [x, y, w, h] = HEART;
    k.light([3.2, 3.2, 3.6], () => {
      for (const s of [-1, 1])
        k.sheet(pic, 1, 1, (u, v) => {
          const a = 385 + (s > 0 ? u - 0.5 : 0.5 - u) * 62, b = 226 - (v - 0.5) * 56, f = (J[0] - a) * J[2], up = (J[1] - b) * J[2], c = Math.cos(J[3]), n = Math.sin(J[3]);
          return [s * 4.33, up * c + f * n, f * c - up * n, (x + (s > 0 ? u : 1 - u) * w) / SIZE, 1 - (y + (1 - v) * h) / SIZE];
        });
    });
  });
  k.lamp([1, 11, 14], [0.86, 0.72, 0.48], 23);
  k.lamp([0, 26, 7], [0.4, 0.34, 0.27], 18);
  k.lamp([-14, 8, 12], [0.55, 0.4, 0.22], 16);
  k.lamp([-8.5, 5, -13], [0.8, 0.66, 0.42], 14);

  // The tail.
  plinth(-196.5, 1.5);
  body([[X, 1.9, -196.5], [X + 0.1, 6, -197.4], [-14.7, 9.4, -200], [-14.2, 11.4, -203.5]], 8, [0.35, 0.7, 2], (t) => 1.35 - 0.35 * t);
  k.put(-14.2, 11.8, -203.4, -0.4, () => {
    for (const x of [-2.2, 0, 2.2]) plate('tail', [TAIL], x, 0.38, [40, 640, 0.0175, -0.12], x > 2 ? [1, 1, 1] : [0.62, 0.38, 0.2]);
  });
  k.lamp([-5, 9, -194], [0.86, 0.7, 0.44], 19);
  k.lamp([-6, 23, -199], [0.4, 0.34, 0.24], 15);

  // The median: a white kerb wall, red tiles between the plinths.
  k.box(lime, 0.4, 0.85, 214, -11.75, 0.6, -95);
  k.light([1.25, 0.5, 0.36], () => {
    k.floor(slabs, -18.95, -11.95, -202, 12, 0.34);
  });
  return { hy: 44 };
}
