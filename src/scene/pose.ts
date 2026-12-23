import { FLEET, type DishType } from '../config';
import type { Phase } from '../sim/robot';
import type { V3 } from './ik';

/**
 * Where everything sits relative to a station, and the body pose for each
 * phase. Station space: origin on the floor under the island, robot on the +z
 * side facing -z, sink on its left (-x), dishwasher on its right (+x).
 */
export const DIM = {
  halfWidth: 0.95,
  halfDepth: 0.35,
  counterY: 0.92,
  sink: { x: -0.54, z: 0.02, w: 0.56, d: 0.42 },
  washer: { x0: 0.31, x1: 0.89, y0: 0.1, y1: 0.86, hingeZ: 0.36, doorH: 0.74 },
  rackY: 0.3,
  /** How far the lower rack slides out. */
  rackSlide: 0.6,
};

export const BODY = {
  pelvisY: 0.95,
  hip: 0.1,
  thigh: 0.42,
  shin: 0.42,
  ankle: 0.08,
  shoulderX: 0.19,
  shoulderY: 0.44,
  neckY: 0.53,
  upperArm: 0.29,
  forearm: 0.27,
  /** Wrist to grip point. */
  hand: 0.13,
  footZ: 0.72,
};

/** Pose layout: right grip xyz, left grip xyz, then body values. */
export const P = { rx: 0, ry: 1, rz: 2, lx: 3, ly: 4, lz: 5, yaw: 6, pitch: 7, crouch: 8, px: 9, head: 10, size: 11 };

/** Eight places on the counter, between the sink and the right edge. */
export function counterSlot(i: number): V3 {
  const k = i < 4 ? i : i + 1; // skip the middle place, leaving room for hands
  return [-0.13 + (k % 3) * 0.235, DIM.counterY, -0.18 + Math.floor(k / 3) * 0.205];
}

/** Eight places in the lower rack, two rows of four, before sliding out. */
export function rackSlot(i: number): V3 {
  return [0.4 + (i % 4) * 0.13, DIM.rackY + 0.02, 0.06 + (i < 4 ? -0.13 : 0.12)];
}

export function floorSpot(id: number, i: number): V3 {
  const a = (id * 7 + i * 5) % 11;
  return [-0.85 + a * 0.05 + (i % 2) * 0.08, 0.02, 0.62 + ((id + i * 3) % 7) * 0.13];
}

/** Grip height above a dish's base, on the counter and in the rack. */
export const GRIP_FLAT = [0.05, 0.08, 0.11, 0.08];
export const GRIP_RACK = [0.2, 0.15, 0.13, 0.1];

const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Dishwasher openness from 0 (shut) to 1. */
export function openness(phase: Phase, u: number): number {
  if (phase === 'close') return 1 - u;
  if (phase === 'open') return u;
  return phase === 'reset' ? 0 : 1;
}
export const rackSlide = (open: number) => smooth(0.4, 1, open) * DIM.rackSlide;
export const doorAngle = (open: number) => smooth(0, 0.65, open) * (Math.PI / 2);

const set = (o: Float32Array, r: V3, l: V3, yaw: number, pitch: number, crouch: number, px: number, head: number) => {
  o[0] = r[0]; o[1] = r[1]; o[2] = r[2];
  o[3] = l[0]; o[4] = l[1]; o[5] = l[2];
  o[6] = yaw; o[7] = pitch; o[8] = crouch; o[9] = px; o[10] = head;
};

/** The pose a phase moves towards. `u` matters only for phases that follow a moving part. */
export function targetPose(phase: Phase, u: number, dishIndex: number, type: DishType, out: Float32Array): void {
  const i = Math.min(dishIndex, FLEET.dishesPerLoad - 1);
  switch (phase) {
    case 'reach':
    case 'grasp': {
      const s = counterSlot(i);
      const down = phase === 'grasp' ? 0 : 0.13;
      set(out, [s[0], s[1] + GRIP_FLAT[type] + down, s[2]], [-0.22, 1.0, 0.33],
        -0.2 + s[0] * 0.5, 0.64 - s[2] * 1.7, 0.05, s[0] * 0.55 - 0.08, 0.3);
      return;
    }
    case 'carry':
    case 'rinse':
      set(out, [-0.45, 1.03, 0.0], [-0.64, 1.0, 0.05], -0.45, 0.48, 0.03, -0.27, 0.4);
      return;
    case 'turn':
      set(out, [0.52, 0.9, 0.62], [0.2, 1.0, 0.4], 0.95, 0.5, 0.06, -0.06, 0.3);
      return;
    case 'place': {
      const s = rackSlot(i);
      set(out, [s[0], s[1] + GRIP_RACK[type], s[2] + DIM.rackSlide], [0.12, 0.96, 0.35], 1.05, 1.02, 0.3, -0.03 + (i % 4) * 0.03, 0.2);
      return;
    }
    case 'drop':
      set(out, [0.16, 1.06, 0.36], [-0.28, 1.04, 0.42], -0.3, 0.16, 0, -0.02, 0.75);
      return;
    case 'close':
    case 'open': {
      const a = doorAngle(openness(phase, u));
      set(out, [0.5, DIM.washer.y0 + 0.7 * Math.cos(a), DIM.washer.hingeZ + 0.05 + 0.66 * Math.sin(a)],
        [0.1, 0.96, 0.36], 0.85, 0.3 + 0.7 * Math.sin(a), 0.05 + 0.24 * Math.sin(a), -0.08, 0.3);
      return;
    }
    case 'reset':
      set(out, [0.29, 0.82, 0.62], [-0.29, 0.82, 0.62], 0, 0.02, 0, 0, 0.08);
      return;
    case 'return':
      set(out, [0.22, 1.05, 0.38], [-0.24, 1.03, 0.4], 0.08, 0.2, 0, 0, 0.3);
      return;
  }
}

/** Rotates a torso-space vector: lean forward by pitch, then turn right by yaw. */
export function torsoToStation(v: V3, yaw: number, pitch: number): V3 {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y = v[1] * cp + v[2] * sp;
  const z = -v[1] * sp + v[2] * cp;
  return [v[0] * cy - z * sy, y, v[0] * sy + z * cy];
}

/** Pelvis position. Hips move back as the torso bends forward, to keep balance. */
export function pelvisAt(p: Float32Array, o: number): V3 {
  return [p[o + P.px], BODY.pelvisY - p[o + P.crouch], BODY.footZ + 0.1 * Math.sin(p[o + P.pitch])];
}

/** Shoulder, wrist and hand direction for one arm (side 0 = right, 1 = left). */
export function armAt(p: Float32Array, o: number, side: number, pelvis: V3): { shoulder: V3; wrist: V3; hand: V3 } {
  const s = torsoToStation([side === 0 ? BODY.shoulderX : -BODY.shoulderX, BODY.shoulderY, 0], p[o + P.yaw], p[o + P.pitch]);
  const shoulder: V3 = [pelvis[0] + s[0], pelvis[1] + 0.07 + s[1], pelvis[2] + s[2]];
  const g = o + side * 3;
  // The hand points partly along the reach and partly down.
  const d: V3 = [p[g] - shoulder[0], p[g + 1] - shoulder[1], p[g + 2] - shoulder[2]];
  const l = Math.hypot(...d) || 1;
  const h: V3 = [d[0] / l, d[1] / l - 0.55, d[2] / l];
  const n = Math.hypot(...h) || 1;
  const hand: V3 = [h[0] / n, h[1] / n, h[2] / n];
  return {
    shoulder,
    hand,
    wrist: [p[g] - hand[0] * BODY.hand, p[g + 1] - hand[1] * BODY.hand, p[g + 2] - hand[2] * BODY.hand],
  };
}
