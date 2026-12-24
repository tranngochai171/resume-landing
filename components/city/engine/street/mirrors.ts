import * as T from 'three';

/** Layer of what the wet road and the bike's mirrors show, and of what only the bike's mirrors show besides. */
const SHINE = 1, REAR = 2;
/** Lets `o` and all that belongs to it show up in the reflections (or no longer); with `rear` only in the mirrors of the bike. */
export const shines = <O extends T.Object3D>(o: O, rear = false, on = true) => {
  o.traverse((c) => (on ? c.layers.enable(rear ? REAR : SHINE) : c.layers.disable(rear ? REAR : SHINE)));
  return o;
};

const target = (mip: boolean) => {
  const t = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: mip, minFilter: mip ? T.LinearMipmapLinearFilter : T.LinearFilter });
  t.texture.wrapS = T.ClampToEdgeWrapping;
  return t;
};

/**
 * The street upside down for the wet road, and the street behind for the mirrors of the bike. Both cost another look
 * at the city, so they only fade in once the frame rate has shown that there is room for them (engine.ts).
 */
export class Mirrors {
  /** Whether they are wanted, and how much of them shows. */
  on = false;
  private k = 0;
  private odd = false;
  private road = target(true);
  private rear = target(false);
  private down = new T.PerspectiveCamera();
  private back = new T.PerspectiveCamera(30, 3, 0.5, 900);
  /** For the road: its reflection, how much of it to use, size of the screen in pixels. For the mirrors: theirs. */
  readonly uni = { uMir: { value: this.road.texture }, uMirOn: { value: 0 }, uRes: { value: new T.Vector2(1, 1) }, uRear: { value: this.rear.texture }, uRearOn: { value: 0 } };

  constructor() {
    this.down.matrixAutoUpdate = this.down.matrixWorldAutoUpdate = false;
    this.down.layers.set(SHINE);
    this.back.layers.set(SHINE);
    this.back.layers.enable(REAR);
  }

  /** Call once every lamp hangs: each camera has to see the same ones, or three would switch the shaders of all lit things back and forth. */
  lights(scene: T.Scene) {
    scene.traverse((o) => (o as T.Light).isLight && o.layers.enableAll());
  }

  resize(w: number, h: number) {
    this.uni.uRes.value.set(w, h);
    this.road.setSize(Math.max(4, Math.round(w / 2)), Math.max(4, Math.round(h / 2)));
    this.rear.setSize(640, 214);
  }

  /** Call right before the frame itself is drawn; `riding`: the mirrors of the bike are in view. */
  render(r: T.WebGLRenderer, scene: T.Scene, cam: T.PerspectiveCamera, dt: number, riding: boolean) {
    this.k = Math.max(0, Math.min(1, this.k + (this.on ? dt : -dt)));
    this.uni.uMirOn.value = 0; // the road itself is no mirror while the mirrors are drawn
    if (this.k > 0) {
      scene.updateMatrixWorld();
      scene.matrixWorldAutoUpdate = false;
      // The same view from as far below the road. Turning it upside down as well keeps left and right in order.
      const d = this.down, flip = d.matrix.makeScale(1, -1, 1);
      d.matrixWorld.copy(flip).multiply(cam.matrixWorld).multiply(flip);
      d.matrixWorldInverse.copy(d.matrixWorld).invert();
      d.projectionMatrix.copy(cam.projectionMatrix);
      d.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      r.setRenderTarget(this.road);
      r.render(scene, d);
      this.odd = !this.odd;
      if (riding && this.odd) {
        this.back.position.setFromMatrixPosition(cam.matrixWorld);
        this.back.rotation.set(0, Math.PI, 0);
        r.setRenderTarget(this.rear);
        r.render(scene, this.back);
      }
      r.setRenderTarget(null);
      scene.matrixWorldAutoUpdate = true;
    }
    this.uni.uMirOn.value = this.uni.uRearOn.value = this.k * this.k * (3 - 2 * this.k);
  }

  dispose() {
    this.road.dispose();
    this.rear.dispose();
  }
}
