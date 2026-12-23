import * as THREE from 'three';
import binUrl from '../assets/robots/robots.bin?url';
import specs from '../assets/robots/robots.json';
import { ROBOTS } from '../catalog';
import { FLEET } from '../config';
import type { Robot } from '../sim/robot';
import type { Station } from '../sim/station';
import { DOOR_STEPS, keyIndex, WORK_BEATS } from './keys';

interface Part { link: number; vertices: number; indices: number; position: number; normal: number; color: number; index: number }
interface Link { name: string; parent: number; pos: number[]; quat: number[]; joint: number; axis: number[] | null }
interface Spec {
  name: string;
  columns: number;
  footZ: number;
  links: Link[];
  hands: { link: number; grip: number[] }[];
  poses: number;
  rows: number;
  levels: Part[][];
}

/** Closest robots of each type drawn in full detail. */
const NEAR = 10;
const NEAR_DISTANCE = 9;
/** MuJoCo is x forward, y left, z up. Stations are x right, y up, robot facing -z. */
const TO_STATION = new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export type RobotData = ArrayBuffer;
export const loadRobots = async (): Promise<RobotData> => {
  const res = await fetch(binUrl);
  if (!res.ok) throw new Error(`Could not load the robot models (${res.status})`);
  return res.arrayBuffer();
};

const smooth = (w: number) => w * w * w * (w * (w * 6 - 15) + 10);

/** One real robot type: joint poses solved in advance, blended here, and drawn link by link. */
export class Model {
  readonly group = new THREE.Group();
  /** Forward, left and up offset of each robot's platform, by slot. */
  readonly platform: Float32Array;
  readonly footZ: number;

  private spec: Spec;
  private table: Int16Array;
  private pose: Float32Array;
  private from: Float32Array;
  private target: Float32Array;
  private serial: Int32Array;
  private isNear: Uint8Array;
  private far: { link: number; mesh: THREE.InstancedMesh }[] = [];
  private near: { link: number; mesh: THREE.InstancedMesh }[] = [];
  private rest: THREE.Matrix4[];
  private world: THREE.Matrix4[];
  private axes: (THREE.Vector3 | null)[];
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
  private colors: Float32Array;
  private farColor: THREE.InstancedBufferAttribute;
  private nearColor: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  constructor(kind: number, readonly ids: number[], data: RobotData) {
    const spec = (specs as unknown as Spec[]).find((s) => s.name === ROBOTS[kind].id)!;
    this.spec = spec;
    this.footZ = spec.footZ;
    const n = ids.length, c = spec.columns;
    this.table = new Int16Array(data, spec.poses, spec.rows * c);
    this.pose = new Float32Array(n * c);
    this.from = new Float32Array(n * c);
    this.target = new Float32Array(c);
    this.serial = new Int32Array(n).fill(-1);
    this.isNear = new Uint8Array(n);
    this.platform = new Float32Array(n * 3);
    this.colors = new Float32Array(n * 3).fill(1);
    this.farColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    this.nearColor = new THREE.InstancedBufferAttribute(new Float32Array(NEAR * 3).fill(1), 3);
    this.rest = spec.links.map((l) => new THREE.Matrix4().compose(
      new THREE.Vector3(...l.pos), new THREE.Quaternion(l.quat[1], l.quat[2], l.quat[3], l.quat[0]), this.one));
    this.world = spec.links.map(() => new THREE.Matrix4());
    this.axes = spec.links.map((l) => (l.axis ? new THREE.Vector3(...l.axis) : null));
    spec.levels.forEach((parts, level) => {
      for (const p of parts) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(data, p.position, p.vertices * 3), (v) => v / 20000), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(data, p.normal, p.vertices * 3), (v) => v / 127), 3));
        // Pure black and white look flat, so the makers' colours are pulled in slightly.
        g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(data, p.color, p.vertices * 3), (v) => 0.03 + (v / 255) ** 2 * 0.85), 3));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, p.index, p.indices), 1));
        const mesh = new THREE.InstancedMesh(g, this.material, level === 0 ? n : NEAR);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = level === 0 ? this.farColor : this.nearColor;
        mesh.frustumCulled = false;
        this.group.add(mesh);
        (level === 0 ? this.far : this.near).push({ link: p.link, mesh });
      }
    });
  }

  reset(): void {
    this.serial.fill(-1);
  }

  /** Whole-robot colours for the colour-by modes, or the makers' own colours. */
  paint(own: boolean, color: (id: number) => THREE.Color): void {
    if (this.material.vertexColors !== own) {
      this.material.vertexColors = own;
      this.material.needsUpdate = true;
    }
    this.ids.forEach((id, k) => {
      if (own) this.colors.fill(1, k * 3, k * 3 + 3);
      else color(id).toArray(this.colors, k * 3);
    });
    this.farColor.array.set(this.colors);
    this.farColor.needsUpdate = true;
  }

  update(robots: Robot[], stations: Station[], remainder: number, camera: THREE.Vector3, frame: number, grip: Float32Array, left: Float32Array): void {
    const distance = (k: number) => {
      const s = stations[this.ids[k]];
      return Math.hypot(s.x - camera.x, camera.y - 1, s.z + 0.7 - camera.z);
    };
    const close = this.ids.map((_, k) => k).filter((k) => distance(k) < NEAR_DISTANCE).sort((a, b) => distance(a) - distance(b)).slice(0, NEAR);
    for (let k = 0; k < this.ids.length; k++) {
      const id = this.ids[k], slot = close.indexOf(k), s = stations[id];
      const same = this.isNear[k] === (slot >= 0 ? 1 : 0);
      if (same && slot < 0 && this.serial[k] >= 0 && ((k + frame) & 1) === 0 && distance(k) > 32) continue;
      this.isNear[k] = slot >= 0 ? 1 : 0;
      this.animate(k, robots[id], s, remainder);
      this.solve(k, s);
      for (const { link, mesh } of this.far) mesh.setMatrixAt(k, slot >= 0 ? HIDDEN : this.world[link]);
      if (slot >= 0) {
        for (const { link, mesh } of this.near) mesh.setMatrixAt(slot, this.world[link]);
        this.nearColor.array.set(this.colors.subarray(k * 3, k * 3 + 3), slot * 3);
      }
      this.spec.hands.forEach((h, side) => {
        this.v.fromArray(h.grip).applyMatrix4(this.world[h.link]);
        const o = side === 0 ? grip : left;
        o[id * 3] = this.v.x - s.x;
        o[id * 3 + 1] = this.v.y;
        o[id * 3 + 2] = this.v.z - s.z;
      });
    }
    for (const { mesh } of this.far) mesh.instanceMatrix.needsUpdate = true;
    for (const { mesh } of this.near) {
      mesh.count = close.length;
      mesh.visible = close.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.nearColor.needsUpdate = true;
  }

  /** Blends two solved poses into the target. */
  private read(a: number, b: number, t: number): void {
    const c = this.spec.columns;
    for (let j = 0; j < c; j++) {
      const x = this.table[a * c + j];
      this.target[j] = (x + (this.table[b * c + j] - x) * t) / 8000;
    }
  }

  private animate(k: number, r: Robot, s: Station, remainder: number): void {
    const c = this.spec.columns, o = k * c;
    const index = Math.min(r.index, FLEET.batch - 1);
    const { item } = s.things[index];
    const u = Math.min(1, Math.max(0, (r.elapsed + remainder) / r.duration));
    if (this.serial[k] < 0) {
      const a = keyIndex(s.task, 'return', 0, item);
      this.read(a, a, 0);
      this.pose.set(this.target, o);
    }
    if (this.serial[k] !== r.serial) {
      this.from.set(this.pose.subarray(o, o + c), o);
      this.serial[k] = r.serial;
    }
    let w = u;
    if (r.phase === 'work') {
      const beat = (((r.elapsed + remainder) * 5.2 + r.id) / (Math.PI * 2)) * WORK_BEATS;
      const at = Math.floor(beat);
      this.read(keyIndex(s.task, 'work', index, item, at % WORK_BEATS), keyIndex(s.task, 'work', index, item, (at + 1) % WORK_BEATS), beat - at);
      w = Math.min(1, u * 5);
    } else if (r.phase === 'close' || r.phase === 'open') {
      const x = u * (DOOR_STEPS - 1), at = Math.min(DOOR_STEPS - 2, Math.floor(x));
      this.read(keyIndex(s.task, r.phase, 0, item, at), keyIndex(s.task, r.phase, 0, item, at + 1), x - at);
      w = Math.min(1, u * 3);
    } else {
      const a = keyIndex(s.task, r.phase, index, item);
      this.read(a, a, 0);
      if (r.phase === 'reset') w = Math.min(1, u * 6);
    }
    const f = smooth(w);
    for (let j = 0; j < c; j++) this.pose[o + j] = this.from[o + j] + (this.target[j] - this.from[o + j]) * f;
    this.platform.set(this.pose.subarray(o + c - 3, o + c), k * 3);
  }

  /** Works out where every link is from the joint angles. */
  private solve(k: number, s: Station): void {
    const p = this.pose, o = k * this.spec.columns;
    this.spec.links.forEach((l, i) => {
      const w = this.world[i];
      if (l.parent < 0) {
        this.q.set(p[o + 4], p[o + 5], p[o + 6], p[o + 3]).normalize();
        this.m.compose(this.v.set(p[o], p[o + 1], p[o + 2]), this.q, this.one);
        w.makeTranslation(s.x, 0, s.z).multiply(TO_STATION).multiply(this.m);
        return;
      }
      w.multiplyMatrices(this.world[l.parent], this.rest[i]);
      if (l.joint >= 0) w.multiply(this.m.makeRotationAxis(this.axes[i]!, p[o + l.joint]));
    });
  }
}
