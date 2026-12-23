import * as THREE from 'three';
import { FLEET, N_DISH } from '../config';
import type { Fleet } from '../sim/fleet';
import { lathe, merge } from './geo';
import { counterSlot, floorSpot, GRIP_FLAT, GRIP_RACK, openness, rackSlide, rackSlot } from './pose';

const N = FLEET.size;
const CAP = N * FLEET.dishesPerLoad;

const FLAT = new THREE.Quaternion();
const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
/** Plates and bowls stand on edge in the rack; glasses and cups go upside down. */
const RACKED = [euler(0, 0, Math.PI / 2 - 0.16), euler(0, 0, Math.PI / 2 + 0.35), euler(Math.PI, 0, 0.08), euler(Math.PI, 0, 0.1)];
/** Lift from the slot so a rotated dish rests on the wires instead of passing through them. */
const RACK_LIFT = [0.105, 0.08, 0.13, 0.085];
const RINSE = euler(0.55, 0, -0.35);
const TIPPED = euler(0.5, 0.4, 0.55);

const CLEAN = ['#f4f3ef', '#8fa0b3', '#e8f1f5', '#ece4d6'].map((c) => new THREE.Color(c));
const SOILED = new THREE.Color('#8a6f50');

/** Draws every dish. Each of the four types is one instanced mesh, repacked every frame. */
export class Dishes {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[];
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  constructor(private fleet: Fleet) {
    const china = new THREE.MeshStandardMaterial({ roughness: 0.3, side: THREE.DoubleSide });
    const glass = new THREE.MeshStandardMaterial({ roughness: 0.08, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    const shapes = [
      lathe([[0, 0.004], [0.06, 0.004], [0.072, 0.012], [0.104, 0.02], [0.105, 0.024], [0.07, 0.017], [0, 0.009]], 24),
      lathe([[0, 0.003], [0.035, 0.003], [0.062, 0.03], [0.077, 0.07], [0.073, 0.07], [0.057, 0.033], [0, 0.01]], 20),
      lathe([[0, 0.004], [0.028, 0.004], [0.036, 0.125], [0.033, 0.125], [0.026, 0.012], [0, 0.012]], 14),
      merge([
        lathe([[0, 0.003], [0.026, 0.003], [0.038, 0.03], [0.041, 0.075], [0.038, 0.075], [0.033, 0.03], [0, 0.01]], 16),
        new THREE.TorusGeometry(0.02, 0.005, 5, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.039, 0.042, 0),
      ]),
    ];
    this.meshes = shapes.map((g, t) => {
      const mesh = new THREE.InstancedMesh(g, t === 2 ? glass : china, CAP);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, CLEAN[t]);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
  }

  setFleet(fleet: Fleet): void {
    this.fleet = fleet;
  }

  update(remainder: number, grip: Float32Array): void {
    const count = new Array<number>(N_DISH).fill(0);
    for (let i = 0; i < N; i++) {
      const r = this.fleet.robots[i];
      const st = this.fleet.stations[i];
      const u = Math.min(1, Math.max(0, (r.elapsed + remainder) / r.duration));
      const open = openness(r.phase, u);
      const slide = rackSlide(open);

      for (let d = 0; d < st.dishes.length; d++) {
        const dish = st.dishes[d];
        const t = dish.type;
        const { p, q } = this;
        let scale = 1;
        let soil = 0;
        switch (dish.state) {
          case 'counter': {
            p.fromArray(counterSlot(d));
            q.copy(FLAT);
            soil = 0.12 + 0.22 * dish.jitter;
            // A fresh load appears while the door opens.
            if (r.phase === 'open') scale = Math.min(1, Math.max(0, u * 2.5 - dish.jitter));
            break;
          }
          case 'held': {
            const turned = r.phase === 'turn' ? u : r.phase === 'place' ? 1 : 0;
            const washed = r.phase === 'carry' ? 0 : r.phase === 'rinse' ? u : 1;
            const g = GRIP_FLAT[t] + (GRIP_RACK[t] - RACK_LIFT[t] - GRIP_FLAT[t]) * turned;
            p.set(grip[i * 3], grip[i * 3 + 1] - g, grip[i * 3 + 2]);
            if (turned > 0) q.slerpQuaternions(RINSE, RACKED[t], turned);
            else q.slerpQuaternions(FLAT, RINSE, r.phase === 'carry' ? u : 1);
            soil = 0.25 * (1 - washed);
            if (r.attempt?.outcome === 'dirty') soil = 0.25 + 0.55 * washed;
            break;
          }
          case 'racked':
          case 'dirty':
          case 'askew':
            if (open === 0) continue; // out of sight behind the door
            p.fromArray(rackSlot(d));
            p.y += RACK_LIFT[t];
            p.z += slide;
            q.copy(RACKED[t]);
            if (dish.state === 'dirty') soil = 0.8;
            if (dish.state === 'askew') {
              q.premultiply(TIPPED);
              p.y += 0.05;
            }
            break;
          case 'floor': {
            p.fromArray(floorSpot(i, d));
            q.copy(TIPPED);
            q.slerp(FLAT, t === 0 ? 0.8 : 0);
            if (t !== 0) p.y += 0.035;
            soil = 0.4;
            if (r.phase === 'drop' && d === r.dishIndex && u < 0.35) {
              const f = u / 0.35;
              const a = counterSlot(d);
              p.set(a[0] + (p.x - a[0]) * f, a[1] + 0.15 * Math.sin(f * Math.PI) + (p.y - a[1]) * f * f, a[2] + (p.z - a[2]) * f);
              q.setFromEuler(new THREE.Euler(f * 5, 0, f * 3));
            }
            if (r.phase === 'reset') scale = Math.min(1, (1 - u) * 4);
            break;
          }
        }
        if (scale <= 0) continue;
        p.x += st.x;
        p.z += st.z;
        const mesh = this.meshes[t];
        const n = count[t]++;
        mesh.setMatrixAt(n, this.m.compose(p, q, this.s.setScalar(scale)));
        mesh.setColorAt(n, this.c.copy(CLEAN[t]).lerp(SOILED, soil));
      }
    }
    this.meshes.forEach((mesh, t) => {
      mesh.count = count[t];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    });
  }
}
