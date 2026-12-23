import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TaskId } from '../catalog';
import { FLEET } from '../config';
import { stationPosition } from '../sim/station';
import { HALL } from './building';

export type Preset = 'wide' | 'rows' | 'aisle' | 'station';
type V3 = THREE.Vector3Tuple;
type View = { from: V3; to: V3 };

const near = stationPosition(FLEET.rows - 1, 0).z;
const VIEWS: Record<Exclude<Preset, 'station'>, View> = {
  // From the front, robots facing us, dark wall behind.
  wide: { from: [0, 6.7, -HALL.halfZ + 1.5], to: [0, 0.2, -14] },
  // From behind, looking down on the open dishwashers.
  rows: { from: [3, 5.6, near + 5.5], to: [2.2, 0, near - 5.5] },
  aisle: { from: [0.55, 1.5, near + 1.4], to: [-1.9, 1.0, near - 9] },
};

/** Distance on the floor plan from an upright to the line of sight. */
function clearance([x, z]: readonly [number, number], a: V3, b: V3): number {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z);
}

/** Orbit camera with smooth moves to presets and to single robots. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.2, 160);
  readonly controls: OrbitControls;
  private move: { t: number; p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3 } | null = null;
  private still = matchMedia('(prefers-reduced-motion: reduce)');

  /** Called when the viewer moves the camera by hand. */
  onManual: () => void = () => {};

  constructor(dom: HTMLElement, private uprights: (readonly [number, number])[]) {
    this.controls = new OrbitControls(this.camera, dom);
    this.controls.enableDamping = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 90;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.addEventListener('start', () => (this.move = null));
    // A plain click also starts the controls, so wait until the camera really moves.
    let held = false;
    this.controls.addEventListener('start', () => (held = true));
    this.controls.addEventListener('end', () => (held = false));
    this.controls.addEventListener('change', () => held && this.onManual());
    this.camera.position.set(...VIEWS.wide.from);
    this.controls.target.set(...VIEWS.wide.to);
  }

  goTo(preset: Exclude<Preset, 'station'>): void {
    this.fly(VIEWS[preset]);
  }

  /** Looks across the bench at the robot's hands and face, from whichever corner has the clearest view. */
  goToStation(x: number, z: number, task: TaskId): void {
    // Basketball is seen from behind the shooter, to take in the hoop.
    const shooting = task === 5;
    const to: V3 = shooting ? [x, 1.45, z - 0.1] : [x + 0.06, 0.98, z + 0.28];
    let best: V3 = to, widest = -1;
    for (const [dx, dz] of shooting ? [[-2.2, 2.1], [2.2, 2.1], [-2.6, 1.4], [2.6, 1.4]] : [[-1.55, -1.25], [1.55, -1.25], [-1.0, -1.6], [1.0, -1.6], [-1.9, -0.6], [1.9, -0.6]]) {
      const from: V3 = [x + dx, shooting ? 2.1 : 1.95, z + dz];
      const gap = Math.min(0.5, ...this.uprights.map((u) => clearance(u, from, to)));
      if (gap > widest + 0.02) [best, widest] = [from, gap];
    }
    this.fly({ from: best, to });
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
