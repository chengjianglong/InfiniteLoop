import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FLEET } from '../config';
import { stationPosition } from '../sim/station';
import { HALL } from './building';

export type Preset = 'wide' | 'rows' | 'aisle' | 'station';
type View = { from: THREE.Vector3Tuple; to: THREE.Vector3Tuple };

const near = stationPosition(FLEET.rows - 1, 0).z;
const VIEWS: Record<Exclude<Preset, 'station'>, View> = {
  // From the front, robots facing us, dark wall behind.
  wide: { from: [0, 6.7, -HALL.halfZ + 1.5], to: [0, 0.2, -14] },
  // From behind, looking down on the open dishwashers.
  rows: { from: [3, 5.6, near + 5.5], to: [2.2, 0, near - 5.5] },
  aisle: { from: [0.55, 1.5, near + 1.4], to: [-1.9, 1.0, near - 9] },
};

/** Orbit camera with smooth moves to presets and to single robots. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.2, 160);
  readonly controls: OrbitControls;
  private move: { t: number; p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3 } | null = null;
  private still = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(dom: HTMLElement) {
    this.controls = new OrbitControls(this.camera, dom);
    this.controls.enableDamping = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 90;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.addEventListener('start', () => (this.move = null));
    this.camera.position.set(...VIEWS.wide.from);
    this.controls.target.set(...VIEWS.wide.to);
  }

  goTo(preset: Exclude<Preset, 'station'>): void {
    this.fly(VIEWS[preset]);
  }

  goToStation(x: number, z: number): void {
    this.fly({ from: [x - 1.5, 2.0, z + 2.0], to: [x + 0.16, 0.8, z + 0.28] });
  }

  private fly(v: View): void {
    this.move = {
      t: this.still.matches ? 1 : 0,
      p0: this.camera.position.clone(),
      t0: this.controls.target.clone(),
      p1: new THREE.Vector3(...v.from),
      t1: new THREE.Vector3(...v.to),
    };
  }

  update(dt: number): void {
    if (this.move) {
      const m = this.move;
      m.t = Math.min(1, m.t + dt / 1.6);
      const k = m.t < 0.5 ? 4 * m.t ** 3 : 1 - (-2 * m.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(m.p0, m.p1, k);
      this.controls.target.lerpVectors(m.t0, m.t1, k);
      if (m.t >= 1) this.move = null;
    }
    this.controls.update();
    // Keep the camera inside the hall.
    const p = this.camera.position;
    p.x = THREE.MathUtils.clamp(p.x, -HALL.halfX + 0.5, HALL.halfX - 0.5);
    p.y = THREE.MathUtils.clamp(p.y, 0.15, HALL.height - 0.4);
    p.z = THREE.MathUtils.clamp(p.z, -HALL.halfZ + 0.5, HALL.halfZ - 0.5);
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
