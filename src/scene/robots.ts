import * as THREE from 'three';
import { FLEET, type DishType } from '../config';
import type { Fleet } from '../sim/fleet';
import { recentRate } from '../sim/robot';
import { blobTexture, box, lathe, merge, tube } from './geo';
import { solveTwoBone, type V3 } from './ik';
import { armAt, BODY, P, pelvisAt, targetPose, torsoToStation } from './pose';

const N = FLEET.size;
export type ColorMode = 'none' | 'success' | 'version';

/** Light = low, dark = high. */
export const SUCCESS_RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
export const VERSION_COLORS = { newest: '#257de0', older: '#b9bdc0' };

/** One low-poly humanoid, drawn 400 times: each body part is a single instanced mesh. */
export class Robots {
  readonly group = new THREE.Group();
  /** Right-hand grip point in station space, used to carry dishes. */
  readonly grip = new Float32Array(N * 3);
  colorMode: ColorMode = 'none';

  private pose = new Float32Array(N * P.size);
  private from = new Float32Array(N * P.size);
  private serial = new Int32Array(N).fill(-1);
  private target = new Float32Array(P.size);
  private frame = 0;
  private parts: Record<string, THREE.InstancedMesh> = {};
  private shells: THREE.InstancedMesh[] = [];

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private v = new THREE.Vector3();
  private c = new THREE.Color();
  private mid: V3 = [0, 0, 0];
  private end: V3 = [0, 0, 0];

  constructor(private fleet: Fleet) {
    const shell = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const joint = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.55 });
    const gloss = new THREE.MeshStandardMaterial({ color: 0x060708, roughness: 0.12, metalness: 0.3 });

    const add = (name: string, g: THREE.BufferGeometry, m: THREE.Material, perRobot: number) => {
      const mesh = new THREE.InstancedMesh(g, m, N * perRobot);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.parts[name] = mesh;
      this.group.add(mesh);
      if (m === shell) this.shells.push(mesh);
    };

    add('torso', merge([
      lathe([[0.1, 0], [0.118, 0.07], [0.135, 0.17], [0.168, 0.29], [0.183, 0.37], [0.178, 0.43], [0.13, 0.485], [0.08, 0.515], [0.056, 0.54], [0.05, 0.6], [0, 0.6]], 18).scale(1, 1, 0.7),
      new THREE.SphereGeometry(0.06, 14, 10).translate(-BODY.shoulderX, BODY.shoulderY, 0),
      new THREE.SphereGeometry(0.06, 14, 10).translate(BODY.shoulderX, BODY.shoulderY, 0),
    ]), shell, 1);
    add('pelvis', merge([
      new THREE.SphereGeometry(0.13, 14, 9).scale(1.1, 0.72, 0.82),
      lathe([[0.1, 0], [0.108, 0.05], [0.106, 0.1]], 16).scale(1, 1, 0.74),
    ]), joint, 1);
    // Skull shell with a full glossy face.
    add('head', new THREE.SphereGeometry(0.1, 26, 20).scale(0.92, 1.3, 1.08).translate(0, 0, 0.012), shell, 1);
    add('visor', new THREE.SphereGeometry(0.1, 28, 22).scale(0.9, 1.27, 1.05).translate(0, 0.006, -0.018), gloss, 1);

    const limb = (len: number, r0: number, r1: number, r2: number) =>
      lathe([[0.0, 0], [r0, -0.02], [r1, -len * 0.4], [r2, -len + 0.03], [0.0, -len]].reverse() as [number, number][], 10);
    add('upperArm', limb(BODY.upperArm, 0.052, 0.05, 0.039), shell, 2);
    add('forearm', limb(BODY.forearm, 0.041, 0.046, 0.033), shell, 2);
    add('elbow', new THREE.SphereGeometry(0.051, 12, 9), joint, 2);
    add('hand', handGeometry(), joint, 2);
    add('thigh', limb(BODY.thigh, 0.076, 0.08, 0.05), shell, 2);
    add('shin', limb(BODY.shin, 0.046, 0.06, 0.036), shell, 2);
    add('knee', new THREE.SphereGeometry(0.064, 14, 10), joint, 2);
    add('foot', merge([
      box(0.085, 0.045, 0.2, 0, -0.045, -0.045),
      new THREE.CylinderGeometry(0.0425, 0.0425, 0.045, 10).translate(0, -0.045, -0.145),
      new THREE.SphereGeometry(0.044, 10, 7).translate(0, -0.012, 0.005),
    ]), shell, 2);

    // Power cable from the box beside the island to the robot's lower back.
    add('cable', tube([[0, 0.25, 0], [0.06, 0.03, 0.28], [0.35, 0.012, 0.75], [0.75, 0.05, 0.82], [0.93, 0.45, 0.72], [1, 0.92, 0.48]], 0.011, 22, 5), joint, 1);
    add('shadow', new THREE.PlaneGeometry(1, 0.95).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobTexture(2), transparent: true, opacity: 0.7, depthWrite: false }), 1);
    this.parts.shadow.renderOrder = 1;
    this.recolor();
  }

  setFleet(fleet: Fleet): void {
    this.fleet = fleet;
    this.serial.fill(-1);
    this.recolor();
  }

  /** Repaints shells for the chosen colour mode. */
  recolor(): void {
    const newest = this.fleet.policy.version;
    for (const r of this.fleet.robots) {
      if (this.colorMode === 'success') {
        const rate = recentRate(r);
        if (rate === null) this.c.set(0xffffff);
        else {
          const x = rate * (SUCCESS_RAMP.length - 1);
          const i = Math.min(SUCCESS_RAMP.length - 2, Math.floor(x));
          this.c.set(SUCCESS_RAMP[i]).lerp(new THREE.Color(SUCCESS_RAMP[i + 1]), x - i);
        }
      } else if (this.colorMode === 'version') {
        this.c.set(r.policy.version === newest ? VERSION_COLORS.newest : VERSION_COLORS.older);
      } else this.c.set(r.black ? 0x1b1d20 : 0xf0f1f2);
      for (const s of this.shells) {
        const per = s.count / N;
        for (let k = 0; k < per; k++) s.setColorAt(r.id * per + k, this.c);
      }
    }
    for (const s of this.shells) s.instanceColor!.needsUpdate = true;
  }

  update(remainder: number, camera: THREE.Vector3, realTime: number): void {
    this.frame++;
    for (let i = 0; i < N; i++) {
      const s = this.fleet.stations[i];
      const far = (s.x - camera.x) ** 2 + (s.z - camera.z) ** 2 > 32 * 32;
      // Distant robots refresh every other frame.
      if (far && ((i + this.frame) & 1) === 0 && this.serial[i] >= 0) continue;
      this.animate(i, remainder);
      this.build(i, s.x, s.z, realTime);
    }
    for (const k in this.parts) this.parts[k].instanceMatrix.needsUpdate = true;
  }

  /** Blends from the pose held when the phase began to the phase's target pose. */
  private animate(i: number, remainder: number): void {
    const r = this.fleet.robots[i];
    const o = i * P.size;
    const type: DishType = this.fleet.stations[i].dishes[Math.min(r.dishIndex, FLEET.dishesPerLoad - 1)].type;
    const u = Math.min(1, Math.max(0, (r.elapsed + remainder) / r.duration));
    if (this.serial[i] < 0) {
      targetPose('return', 1, 0, type, this.target);
      this.pose.set(this.target, o);
    }
    if (this.serial[i] !== r.serial) {
      this.from.set(this.pose.subarray(o, o + P.size), o);
      this.serial[i] = r.serial;
    }
    targetPose(r.phase, u, r.dishIndex, type, this.target);
    // Phases that track the moving door catch up quickly, then follow it.
    const w = r.phase === 'close' || r.phase === 'open' ? Math.min(1, u * 3) : r.phase === 'reset' ? Math.min(1, u * 6) : u;
    const k = w * w * w * (w * (w * 6 - 15) + 10);
    for (let j = 0; j < P.size; j++) this.pose[o + j] = this.from[o + j] + (this.target[j] - this.from[o + j]) * k;
    if (r.phase === 'rinse') {
      const t = (r.elapsed + remainder) * 5.2 + i;
      const env = Math.min(1, u * 6, (1 - u) * 6);
      this.pose[o + P.lx] += Math.cos(t) * 0.045 * env;
      this.pose[o + P.lz] += Math.sin(t) * 0.04 * env;
      this.pose[o + P.ry] += Math.sin(t * 0.5) * 0.012 * env;
    }
  }

  private build(i: number, sx: number, sz: number, time: number): void {
    const o = i * P.size;
    const p = this.pose;
    const sway = Math.sin(time * 0.9 + i * 1.7) * 0.006;
    const yaw = p[o + P.yaw], pitch = p[o + P.pitch];
    const pelvis = pelvisAt(p, o);
    pelvis[0] += sway;
    const [px, py, pz] = pelvis;

    this.grip[i * 3] = p[o];
    this.grip[i * 3 + 1] = p[o + 1];
    this.grip[i * 3 + 2] = p[o + 2];

    // Forward is -z, so leaning forward and turning right are both negative angles.
    this.q.setFromEuler(this.e.set(0, -yaw * 0.35, 0));
    this.put('pelvis', i, sx + px, py, sz + pz);
    this.m.makeScale(px + 1.11, (py - 0.02) / 0.93, 1).setPosition(sx - 1.11, 0, sz + pz - 0.4);
    this.parts.cable.setMatrixAt(i, this.m);
    this.parts.shadow.setMatrixAt(i, this.m.makeTranslation(sx + px * 0.6, 0.009, sz + BODY.footZ));

    this.q.setFromEuler(this.e.set(-pitch, -yaw, 0));
    const ty = py + 0.07;
    this.put('torso', i, sx + px, ty, sz + pz);

    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1; // 0 = right
      const h = i * 2 + side;
      const { shoulder, wrist, hand } = armAt(p, o, side, pelvis);
      const pole = torsoToStation([sign * 0.7, -0.75, 0.45], yaw, pitch);
      const { mid, end } = this;
      solveTwoBone(shoulder, wrist, pole, BODY.upperArm, BODY.forearm, mid, end);
      this.limb('upperArm', h, shoulder, mid, sx, sz);
      this.limb('forearm', h, mid, end, sx, sz);
      this.parts.elbow.setMatrixAt(h, this.m.makeTranslation(sx + mid[0], mid[1], sz + mid[2]));
      this.limb('hand', h, end, [end[0] + hand[0], end[1] + hand[1], end[2] + hand[2]], sx, sz);
    }

    // Legs: feet stay planted.
    const c = Math.cos(yaw * 0.35), s = Math.sin(yaw * 0.35);
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      const h = i * 2 + side;
      const hip: V3 = [px + sign * BODY.hip * c, py - 0.04, pz + sign * BODY.hip * s];
      const foot: V3 = [sign * 0.12 - 0.06, BODY.ankle, BODY.footZ + (side ? -0.05 : 0.05)];
      solveTwoBone(hip, foot, [sign * 0.15, 0, -1], BODY.thigh, BODY.shin, this.mid, this.end);
      this.limb('thigh', h, hip, this.mid, sx, sz);
      this.limb('shin', h, this.mid, this.end, sx, sz);
      this.parts.knee.setMatrixAt(h, this.m.makeTranslation(sx + this.mid[0], this.mid[1], sz + this.mid[2]));
      this.parts.foot.setMatrixAt(h, this.m.makeTranslation(sx + foot[0], foot[1], sz + foot[2]));
    }

    // The head keeps its own tilt instead of following the torso all the way.
    this.v.set(0, BODY.neckY + 0.14, -0.015).applyQuaternion(this.q);
    this.q.setFromEuler(this.e.set(-(p[o + P.head] + pitch * 0.35), -yaw * 1.05, 0));
    this.put('head', i, sx + px + this.v.x, ty + this.v.y, sz + pz + this.v.z);
    this.parts.visor.setMatrixAt(i, this.m);
  }

  private put(name: string, i: number, x: number, y: number, z: number): void {
    this.m.makeRotationFromQuaternion(this.q).setPosition(x, y, z);
    this.parts[name].setMatrixAt(i, this.m);
  }

  /** Orients a part whose geometry hangs down -y so that it points from a to b. */
  private limb(name: string, i: number, a: V3, b: V3, sx: number, sz: number): void {
    let yx = a[0] - b[0], yy = a[1] - b[1], yz = a[2] - b[2];
    const l = Math.hypot(yx, yy, yz) || 1;
    yx /= l; yy /= l; yz /= l;
    // x axis: perpendicular to the limb, as close to world x as possible.
    let xx = 1 - yx * yx, xy = -yx * yy, xz = -yx * yz;
    let xl = Math.hypot(xx, xy, xz);
    if (xl < 1e-4) { xx = 0; xy = -yz; xz = yy; xl = Math.hypot(xy, xz); }
    xx /= xl; xy /= xl; xz /= xl;
    const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
    this.m.set(xx, yx, zx, sx + a[0], xy, yy, zy, a[1], xz, yz, zz, sz + a[2], 0, 0, 0, 1);
    this.parts[name].setMatrixAt(i, this.m);
  }
}

/** Palm, four fingers and a thumb, hanging down -y from the wrist. */
function handGeometry(): THREE.BufferGeometry {
  const parts = [
    new THREE.SphereGeometry(0.034, 8, 6),
    box(0.07, 0.085, 0.03, 0, -0.055, 0),
    box(0.018, 0.06, 0.02, 0.043, -0.075, -0.018).rotateZ(0.12),
  ];
  for (let k = 0; k < 4; k++) parts.push(box(0.0145, 0.075, 0.018, -0.0265 + k * 0.0177, -0.13, -0.007));
  return merge(parts);
}
