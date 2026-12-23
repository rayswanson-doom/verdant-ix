/**
 * Exploration view: painted isometric floor plates in an orthographic Three.js scene with Kaelen drawn
 * as a camera-facing sprite (walk/turn strip). Works with both THREE.WebGLRenderer and THREE.WebGPURenderer
 * because it only uses MeshBasicMaterial (no WebGPU-only imports here; see createRenderer.ts).
 * Kaelen's stacked-slice art (assets/kaelen/stack_*.png) is also layered into a pseudo-3D "sprite stack"
 * for the portrait card in the HUD, following the slice-strip idea of
 *   https://github.com/dmsimon1/AASpriteStacker   (@aastack/core, @aastack/blueprint, @aastack/bridge, loadSliceStripPixels)
 *   https://github.com/danielwh2/sprite-stacking
 *   https://github.com/loktar00/sprite-stack-animation
 *   https://github.com/Gizmo199/fauxton3D
 *   https://github.com/StanislavPetrovV/SpriteStacking
 *   https://github.com/antopilo/SpriteStacker
 *   https://github.com/aldegad/sprite-gen
 * Walk/turn frame selection: https://github.com/jbunke/tdsm  (layered sprite-model -> frame picking by facing).
 */
import * as THREE from 'three';
import type { ExploreEngine } from '../explore/engine';
import { FLOORS } from '../explore/floors';

export const PLATE_W = 756;
export const PLATE_H = 1344;
const ZOOM = 1.28;
const base = (p: string): string => `${import.meta.env.BASE_URL}assets/${p}`;

type Pose = 'idle' | 'walk-front' | 'walk-back' | 'walk-side' | 'brace';

export class PlateView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  /** camera centre in plate px */
  cx = PLATE_W / 2;
  cy = PLATE_H / 2;
  zoom = ZOOM;
  private loader = new THREE.TextureLoader();
  private cache = new Map<string, THREE.Texture>();
  private plateA = new THREE.Mesh(new THREE.PlaneGeometry(PLATE_W, PLATE_H), new THREE.MeshBasicMaterial({ transparent: true }));
  private plateB = new THREE.Mesh(new THREE.PlaneGeometry(PLATE_W, PLATE_H), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }));
  private shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
  private sprite: THREE.Mesh;
  private spriteMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05 });
  private frames: THREE.Texture[] = [];
  private brace?: THREE.Texture;
  private floor = -1;
  private mix = 0; // restored cross-fade 0..1
  private t = 0;
  private fadeBlack = 0;
  private surveyT = -1;
  private surveyDur = 0;
  private surveyDone: (() => void) | null = null;
  private black: THREE.Mesh;
  /** uv-aspect (width/height) of the stage */
  private aspect = 9 / 16;

  constructor() {
    this.scene.background = new THREE.Color(0x05080c);
    this.plateA.position.z = 0;
    this.plateB.position.z = 0.1;
    this.shadow.position.z = 0.5;
    this.scene.add(this.plateA, this.plateB, this.shadow);
    this.sprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.spriteMat);
    this.sprite.position.z = 1;
    this.scene.add(this.sprite);
    this.black = new THREE.Mesh(new THREE.PlaneGeometry(PLATE_W * 3, PLATE_H * 3), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false }));
    this.black.position.z = 5;
    this.scene.add(this.black);
    for (let i = 0; i < 6; i++) this.frames.push(this.tex(`kaelen/walk_${i}.png`));
    this.brace = this.tex('kaelen/pose_3.png');
    this.updateCamera();
  }

  private tex(path: string): THREE.Texture {
    let t = this.cache.get(path);
    if (!t) {
      t = this.loader.load(base(path));
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.LinearFilter;
      this.cache.set(path, t);
    }
    return t;
  }

  resize(aspect: number): void {
    this.aspect = aspect;
    this.updateCamera();
  }

  private viewSize(): { w: number; h: number } {
    // plate is exactly 9:16; letterbox to the stage aspect by fitting the plate width
    const w = PLATE_W / this.zoom;
    return { w, h: w / this.aspect };
  }

  private updateCamera(): void {
    const { w, h } = this.viewSize();
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.position.set(this.cx - PLATE_W / 2, -(this.cy - PLATE_H / 2), 5);
    this.camera.updateProjectionMatrix();
  }

  /** Stage uv (0..1, y down) -> plate px */
  screenToPlate(u: number, v: number): { x: number; y: number } {
    const { w, h } = this.viewSize();
    return { x: this.cx + (u - 0.5) * w, y: this.cy + (v - 0.5) * h };
  }
  plateToScreen(x: number, y: number): { u: number; v: number } {
    const { w, h } = this.viewSize();
    return { u: (x - this.cx) / w + 0.5, v: (y - this.cy) / h + 0.5 };
  }

  setFloor(i: number): void {
    if (i === this.floor) return;
    this.floor = i;
    const f = FLOORS[i]!;
    (this.plateA.material as THREE.MeshBasicMaterial).map = this.tex(f.plate);
    (this.plateB.material as THREE.MeshBasicMaterial).map = this.tex(f.plateRestored);
    (this.plateA.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (this.plateB.material as THREE.MeshBasicMaterial).needsUpdate = true;
    this.mix = 0;
  }

  setBlack(a: number): void {
    this.fadeBlack = a;
  }

  /** Slow scripted pan from the foot of the plate to the top and back (intro survey). */
  survey(ms: number): Promise<void> {
    this.surveyT = 0;
    this.surveyDur = Math.max(1, ms) / 1000;
    return new Promise((res) => (this.surveyDone = res));
  }
  endSurvey(): void {
    if (this.surveyT >= 0) {
      this.surveyT = -1;
      this.surveyDone?.();
      this.surveyDone = null;
    }
  }

  private pickFrame(e: ExploreEngine): { tex: THREE.Texture; flip: boolean; bob: number; pose: Pose } {
    const w = e.walker;
    if (e.resting > 0 || e.ex.energy <= 6) return { tex: this.brace!, flip: false, bob: 0, pose: 'brace' };
    if (!w.moving) return { tex: this.frames[0]!, flip: false, bob: 0, pose: 'idle' };
    const step = Math.floor(this.t * (e.running ? 11 : 7));
    if (Math.abs(w.vy) > Math.abs(w.vx) * 0.8) {
      if (w.vy < 0) return { tex: this.frames[4 + (step % 2)]!, flip: false, bob: Math.abs(Math.sin(this.t * 9)) * 3, pose: 'walk-back' };
      return { tex: this.frames[[0, 1, 2, 3, 2, 1][step % 6]!]!, flip: false, bob: Math.abs(Math.sin(this.t * 9)) * 3, pose: 'walk-front' };
    }
    return { tex: this.frames[[1, 2, 3, 2][step % 4]!]!, flip: w.vx < 0, bob: Math.abs(Math.sin(this.t * 9)) * 3, pose: 'walk-side' };
  }

  /** Per-render-frame update. `follow` = camera follows Kaelen (false during the survey). */
  frame(dt: number, e: ExploreEngine): void {
    this.t += dt;
    this.setFloor(e.floor);
    const f = FLOORS[e.floor]!;
    const restored = !!e.ex.restored[f.id];
    this.mix += ((restored ? 1 : 0) - this.mix) * (1 - Math.exp(-2.2 * dt));
    const lit = 0.66 + 0.34 * this.mix;
    const am = this.plateA.material as THREE.MeshBasicMaterial;
    const bm = this.plateB.material as THREE.MeshBasicMaterial;
    am.color.setRGB(lit * 0.92, lit * 0.97, lit * 1.02);
    bm.color.copy(am.color);
    bm.opacity = f.plateRestored === f.plate ? 0 : this.mix;
    // restored floors without a second plate warm up instead
    if (f.plateRestored === f.plate) am.color.setRGB(lit * (0.92 + 0.12 * this.mix), lit * (0.97 + 0.02 * this.mix), lit * (1.02 - 0.12 * this.mix));

    // Kaelen
    const w = e.walker;
    const { tex, flip, bob, pose } = this.pickFrame(e);
    this.spriteMat.map = tex;
    this.spriteMat.needsUpdate = true;
    const img = tex.image as { width: number; height: number } | undefined;
    const iw = img?.width || 106;
    const ih = img?.height || 215;
    const s = (0.5 + 0.2 * (w.y / PLATE_H)) * (pose === 'brace' ? 0.78 : 1);
    this.sprite.scale.set(iw * s * (flip ? -1 : 1), ih * s, 1);
    this.sprite.position.set(w.x - PLATE_W / 2, -(w.y - PLATE_H / 2) + (ih * s) / 2 + bob, 1);
    this.shadow.scale.set(26 * s * 2, 9 * s * 2, 1);
    this.shadow.position.set(w.x - PLATE_W / 2, -(w.y - PLATE_H / 2), 0.5);

    // Camera
    const { w: vw, h: vh } = this.viewSize();
    if (this.surveyT >= 0) {
      this.surveyT += dt;
      const p = Math.min(1, this.surveyT / this.surveyDur);
      const ease = Math.sin(p * Math.PI); // up then back
      const lo = PLATE_H - vh / 2;
      const hi = vh / 2;
      this.cy = lo + (hi - lo) * ease;
      this.cx = PLATE_W / 2 + Math.sin(p * Math.PI * 2) * 40;
      if (p >= 1) this.endSurvey();
    } else {
      const tx = Math.min(PLATE_W - vw / 2, Math.max(vw / 2, w.x));
      const ty = Math.min(PLATE_H - vh / 2, Math.max(vh / 2, w.y - vh * 0.08));
      const k = 1 - Math.exp(-5 * dt);
      this.cx += (tx - this.cx) * k;
      this.cy += (ty - this.cy) * k;
    }
    this.updateCamera();
    (this.black.material as THREE.MeshBasicMaterial).opacity = this.fadeBlack;
    this.black.position.set(this.cx - PLATE_W / 2, -(this.cy - PLATE_H / 2), 5);
  }
}
