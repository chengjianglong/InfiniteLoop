import { ITEMS, TASKS, type TaskId } from '../catalog';
import { FLEET } from '../config';
import type { Phase } from '../sim/robot';
import type { V3 } from './ik';

/**
 * Where everything sits relative to a station, and the body pose for each
 * phase. Station space: origin on the floor under the island, robot on the +z
 * side facing -z. Objects start on its left (-x) and end on its right (+x),
 * except dishes, which start in the middle.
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

const Y = DIM.counterY;
const grid = (i: number, columns: number) => [i % columns, Math.floor(i / columns)] as const;

/** Fixed equipment for the tasks other than dishwashing. */
export const KIT = {
  bins: { x: [0.32, 0.51, 0.7], z: 0.04, w: 0.175, d: 0.32, h: 0.15 },
  camera: { x: 0.1, z: -0.24, y: 1.42 },
  shelf: { x0: -0.1, x1: 0.76, z0: -0.2, z1: 0.13, levels: [Y + 0.02, Y + 0.33] },
  scanner: { x: -0.18, z: -0.26, y: 1.3 },
  gearbox: { x: 0.34, z: 0.07, w: 0.4, d: 0.2, h: 0.09 },
  basket: { x: -0.42, z: 0.06, w: 0.36, d: 0.34 },
  mat: { x: 0, z: 0.1, w: 0.42, d: 0.34 },
  paper: { x: 0.08, z: 0.08, w: 0.3, d: 0.22 },
  torch: { x: 0.02, z: 0.0, y: Y + 0.3 },
  stirrer: { x: 0.02, z: 0.06, h: 0.07 },
  cutting: { x: 0.03, z: 0.08, w: 0.27, d: 0.24, h: 0.02 },
  bowl: { x: 0.42, z: 0.08, r: 0.14, h: 0.1 },
  pan: { x: 0.33, z: 0.08, r: 0.125, h: 0.06 },
  serving: { x: 0.6, z: 0.12 },
  /** The table reaches past the bench, towards a machine that plays the other side. */
  table: { z1: 0.37, z0: -0.78, net: -0.2, machine: -0.68 },
  piano: { x: 0.58, z0: -0.04, z1: 0.24, key: 0.0235, top: Y + 0.055, desk: -0.12 },
  circuit: { x0: 0.09, x1: 0.61, z0: -0.07, z1: 0.23, h: 0.02 },
  tray: { x0: 0.38, x1: 0.82, z0: -0.07, z1: 0.23 },
  hoop: { y: 2.02, z: -0.56, r: 0.17, board: -0.77 },
};
/** Both the chopping task and the start of cooking use the board. */
export const chops = (item: number) => ITEMS[item].task === 12 || (ITEMS[item].task === 13 && VARIANT[item] === 0);
export const SHAFT_LENGTH = 0.15;
/** Cubes are drawn larger than life so they read from a distance. */
export const CUBE_SIZE = [0.075, 0.09, 0.105];
export const BOTTLE_HEIGHT = 0.23;
/** Height of each shelved item: small box, large box, tin. */
export const BOX_HEIGHT = [0.13, 0.15, 0.15];
export const BALL_RADIUS = [0.115, 0.09, 0.105];

const kindOf = (item: number) => ITEMS.slice(0, item).filter((i) => i.task === ITEMS[item].task).length;
/** Position of an item within its own task's list. */
export const VARIANT = ITEMS.map((_, i) => kindOf(i));

/** Where object `i` of a batch starts (its base, or its centre for balls). */
export function startSlot(task: TaskId, i: number, item: number): V3 {
  switch (task) {
    case 0: {
      const k = i < 4 ? i : i + 1; // skip the middle place, leaving room for hands
      return [-0.13 + (k % 3) * 0.235, Y, -0.18 + Math.floor(k / 3) * 0.205];
    }
    case 1: {
      const [c, r] = grid(i, 4);
      return [-0.52 + c * 0.14, Y, 0 + r * 0.17];
    }
    case 2: {
      // Two layers of four; the top layer goes first.
      const [c, r] = grid(i % 4, 2);
      return [-0.58 + c * 0.23, Y + (i < 4 ? 0.155 : 0), 0.02 + r * 0.2];
    }
    case 3: {
      const [c, r] = grid(i, 4);
      return [-0.52 + c * 0.13, Y + 0.02, 0 + r * 0.16];
    }
    case 4: {
      const [c, r] = grid(i, 4);
      return [-0.62 + c * 0.125, Y, 0.01 + r * 0.16];
    }
    case 15:
      return [0.12 + (i - 3.5) * 0.05, Y + 0.12, 0.2];
    case 14: // The keys each phrase begins on.
      return [(i - 3.5) * 0.035, KIT.piano.top, 0.15];
    case 6: // A basket; the top garment goes first.
      return [KIT.basket.x + ((i % 2) - 0.5) * 0.04, Y + 0.04 + (7 - i) * 0.022, KIT.basket.z];
    case 7:
    case 8:
    case 9:
    case 10:
    case 11:
    case 12:
    case 13: {
      const [c, r] = grid(i, 4);
      return [-0.54 + c * 0.13, Y + 0.012, 0 + r * 0.16];
    }
    case 5: {
      const [c, r] = grid(i, 4);
      return [-0.39 + c * 0.26, Y + BALL_RADIUS[VARIANT[item]] + 0.01, -0.08 + r * 0.27];
    }
  }
}

/** Where object `i` belongs when it is done, before any moving rack slides out. */
export function endSlot(task: TaskId, i: number, item: number): V3 {
  const v = VARIANT[item];
  switch (task) {
    case 0:
      return [0.4 + (i % 4) * 0.13, DIM.rackY + 0.02, 0.06 + (i < 4 ? -0.13 : 0.12)];
    case 1:
      return [KIT.bins.x[v] + ((i % 2) - 0.5) * 0.07, Y + 0.02 + Math.floor(i / 6) * 0.05, KIT.bins.z + ((Math.floor(i / 2) % 3) - 1) * 0.09];
    case 2:
      return [0.02 + (i % 4) * 0.205, KIT.shelf.levels[i < 4 ? 0 : 1], -0.02];
    case 3: {
      // Three shafts, a gear on each, the cover, and the nut that holds it.
      const { x, z, h } = KIT.gearbox;
      if (i < 6) return [x + ((i % 3) - 1) * 0.11, Y + (i < 3 ? 0.03 : h + 0.01), z];
      return [x, Y + h + (i === 6 ? 0.05 : 0.09), z];
    }
    case 12: {
      const a = i * 2.4;
      return [KIT.bowl.x + Math.cos(a) * 0.06, Y + 0.03 + i * 0.006, KIT.bowl.z + Math.sin(a) * 0.06];
    }
    case 13: {
      const { pan, serving } = KIT;
      if (i < 3) return [pan.x + (i - 1) * 0.05, Y + 0.05, pan.z + (i === 1 ? 0.04 : -0.03)];
      if (i < 6) return [0.44 + (i - 3) * 0.11, Y + 0.012, -0.1];
      return [serving.x, Y + (i === 6 ? 0.01 : 0.045), serving.z];
    }
    case 15:
      return [0.12 - (i - 3.5) * 0.05, Y + 0.12, 0.08];
    case 14:
      return [(3.5 - i) * 0.03, KIT.piano.top, 0.15];
    case 6:
      return [0.36 + (i % 2) * 0.24, Y + 0.01 + Math.floor(i / 2) * 0.045, 0.06];
    case 7:
    case 8:
    case 9:
    case 10:
    case 11: {
      const [c, r] = grid(i, 4);
      return [0.18 + c * 0.125, Y + 0.02, 0 + r * 0.16];
    }
    case 4: {
      const [c, r] = grid(i, 4);
      return [0.44 + c * 0.105, Y + 0.012, 0 + r * 0.15];
    }
    case 5:
      return [((i % 3) - 1) * 0.2, 0.13 + Math.floor(i / 3) * 0.17, KIT.hoop.z - 0.02];
  }
}

/** The glass filled on attempt `i` at the pouring station. */
export function glassSlot(i: number): V3 {
  const [c, r] = grid(i, 4);
  return [-0.09 + c * 0.12, Y, -0.04 + r * 0.16];
}

export function floorSpot(id: number, i: number): V3 {
  const a = (id * 7 + i * 5) % 11;
  return [-0.85 + a * 0.05 + (i % 2) * 0.08, 0.02, 0.62 + ((id + i * 3) % 7) * 0.13];
}

/** Grip height above a dish's base, on the counter and in the rack. */
export const GRIP_FLAT = [0.05, 0.08, 0.11, 0.08];
export const GRIP_RACK = [0.2, 0.15, 0.13, 0.1];
/** Grip height above the base for each item (balls: above the centre). */
export const GRIP = ITEMS.map(({ task }, i) => {
  const v = VARIANT[i];
  return [GRIP_FLAT[v], [0.05, 0.065, 0.03][v], BOX_HEIGHT[v] / 2, [0.12, 0.02, 0.03, 0.015][v], 0.12, 0,
    0.025, CUBE_SIZE[v] / 2, 0.09, [0.05, 0.06, 0.03][v], [0.06, 0.12, 0.1][v], [0.02, 0.03, 0.03][v],
    [0.02, 0.025, 0.04, 0.04][v], [0.04, 0.14, 0.17, 0.05, 0.015, 0.02][v], 0.025, 0.08][task];
});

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
export function targetPose(task: TaskId, phase: Phase, u: number, index: number, item: number, out: Float32Array): void {
  if (task === 0) dishPose(phase, u, index, VARIANT[item], out);
  else benchPose(task, phase, Math.min(index, FLEET.batch - 1), item, out);
}

/** Half the distance between the hands when holding an item from both sides. */
const holdHalf = (item: number) => (ITEMS[item].task === 14 ? 0.17 : ITEMS[item].task === 5 ? BALL_RADIUS[VARIANT[item]] * 0.94 : ITEMS[item].task === 7 ? CUBE_SIZE[VARIANT[item]] / 2 + 0.02 : ITEMS[item].width / 2 + 0.005);

/** Where the held object's grip point goes in each phase, for the bench tasks. */
export function gripTarget(task: TaskId, phase: Phase, i: number, item: number): V3 | null {
  const a = startSlot(task, i, item), b = endSlot(task, i, item), g = GRIP[item];
  switch (phase) {
    case 'reach': return [a[0], a[1] + g + (TASKS[task].twoHands ? 0.05 : 0.12), a[2]];
    case 'grasp': return [a[0], a[1] + g, a[2]];
    case 'carry':
    case 'work':
      if (task === 1) return [KIT.camera.x, 1.17, 0.1];
      if (task === 2) return [KIT.scanner.x, 1.2, 0.2];
      if (task === 3) return [b[0], b[1] + g + 0.12, b[2]];
      if (task === 14) return [a[0], a[1] + g + 0.01, a[2]];
      if (task === 15) return [a[0], a[1] + g, a[2]];
      if (task === 6) return [KIT.mat.x, Y + 0.07, KIT.mat.z];
      if (task === 7) return [0, 1.24, 0.28];
      if (task === 8) return [KIT.paper.x, Y + 0.01 + g, KIT.paper.z];
      if (task === 9) return [KIT.torch.x, Y + 0.17, KIT.torch.z + 0.06];
      if (task === 10) return [KIT.stirrer.x, Y + KIT.stirrer.h + g + 0.02, KIT.stirrer.z];
      if (task === 11) return [b[0], b[1] + g + 0.06, b[2]];
      if (chops(item)) return [KIT.cutting.x + 0.05, Y + KIT.cutting.h + g, KIT.cutting.z];
      if (task === 13) {
        const v = VARIANT[item], { pan, serving } = KIT;
        if (v === 1) return [pan.x + 0.13, Y + 0.24, pan.z];
        if (v === 2) return [pan.x, Y + 0.02 + g, pan.z];
        if (v === 3) return [pan.x, Y + 0.24, pan.z];
        if (v === 4) return [pan.x + 0.02, Y + 0.16, pan.z + 0.1];
        return [serving.x, Y + 0.17, serving.z];
      }
      if (task === 4) {
        const c = glassSlot(i);
        return [c[0] + 0.115, Y + 0.225, c[2]];
      }
      return [0, 1.3, 0.24];
    case 'turn':
      if (task === 1) return [KIT.bins.x[VARIANT[item]], 1.24, 0.06];
      if (task === 2) return [b[0], b[1] + g + 0.03, 0.24];
      if (task === 3) return [b[0], b[1] + g + 0.07, b[2]];
      if (task === 11) return [b[0], b[1] + g + 0.03, b[2]];
      if (task === 15) return [b[0] + 0.08, b[1] + g - 0.02, 0.32];
      if (task === 14) return [b[0], b[1] + g + 0.08, b[2] + 0.03];
      if (task > 5) return [b[0], b[1] + g + 0.13, b[2] + 0.02];
      if (task === 4) return [b[0], b[1] + g + 0.13, b[2] + 0.02];
      return [0, 1.2, 0.33];
    case 'place':
      if (task === 1) return [KIT.bins.x[VARIANT[item]], 1.13, 0];
      if (task === 2) return [b[0], b[1] + g, b[2] + 0.02];
      if (task === 5) return [0, 1.68, 0.2];
      return [b[0], b[1] + g, b[2]];
    default: return null;
  }
}

/** Phases in which the left hand holds the knife. */
export const usesKnife = (phase: Phase, item: number) => chops(item) && (phase === 'carry' || phase === 'work');

function benchPose(task: TaskId, phase: Phase, i: number, item: number, out: Float32Array): void {
  const c = gripTarget(task, phase, i, item);
  if (!c) {
    if (phase === 'drop') set(out, [0.16, 1.06, 0.36], [-0.28, 1.04, 0.42], -0.3, 0.16, 0, -0.02, 0.75);
    else if (phase === 'return') set(out, [0.22, 1.05, 0.38], [-0.24, 1.03, 0.4], 0.02, 0.18, 0, 0, 0.3);
    else set(out, [0.29, 0.82, 0.62], [-0.29, 0.82, 0.62], 0, 0.02, 0, 0, 0.08);
    return;
  }
  let two = TASKS[task].twoHands;
  // Lean and turn towards the hands: further for objects that are low, far back or off to one side.
  const px = Math.max(-0.3, Math.min(0.3, c[0] * 0.62 - (two ? 0 : 0.07)));
  const yaw = Math.atan2(c[0] - px - (two ? 0 : 0.14), 0.85 - c[2]) * 0.75;
  const pitch = Math.max(0, Math.min(0.85, 0.12 + (1.3 - c[1]) * 0.85 + (0.2 - c[2]) * 0.85));
  const head = Math.max(-0.25, 0.45 - (c[1] - 1) * 1.1);
  if (two) {
    const w = holdHalf(item) + (phase === 'reach' ? 0.06 : 0);
    set(out, [c[0] + w, c[1], c[2]], [c[0] - w, c[1], c[2]], yaw, pitch, 0.02, px, head);
  } else {
    // The left hand rests by the robot, or works the knife.
    const knife = usesKnife(phase, item);
    set(out, c, knife ? [KIT.cutting.x - 0.05, Y + 0.12, KIT.cutting.z] : [px - 0.26, 1.02, 0.42], yaw, pitch, 0.03, px, head);
    if (knife) two = true;
  }
  // Lean, shift and turn a little more until the hands get there.
  const known = lean.get(`${task} ${phase} ${i} ${item}`);
  if (known) return out.set(known, P.yaw);
  for (let n = 0; n < 40 && short(out, two); n++) {
    const far = shortest(out, two);
    out[P.pitch] = Math.min(1.05, out[P.pitch] + far * 0.8 + 0.005);
    out[P.px] = Math.max(-0.27, Math.min(0.27, out[P.px] + Math.sign(c[0]) * (far * 0.6 + 0.004)));
    out[P.yaw] = Math.max(-1, Math.min(1, out[P.yaw] + (two ? -out[P.yaw] * 0.12 : -0.02)));
  }
  lean.set(`${task} ${phase} ${i} ${item}`, out.slice(P.yaw));
}

const lean = new Map<string, Float32Array>();
/** How much further than an outstretched arm the hands would have to go. */
function shortest(p: Float32Array, two: boolean): number {
  const pelvis = pelvisAt(p, 0);
  let worst = -Infinity;
  for (let side = 0; side < (two ? 2 : 1); side++) {
    const { shoulder: a, wrist: b } = armAt(p, 0, side, pelvis);
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - (BODY.upperArm + BODY.forearm) * 0.985);
  }
  return worst;
}
const short = (p: Float32Array, two: boolean) => shortest(p, two) > 0;

function dishPose(phase: Phase, u: number, index: number, type: number, out: Float32Array): void {
  const i = Math.min(index, FLEET.batch - 1);
  switch (phase) {
    case 'reach':
    case 'grasp': {
      const s = startSlot(0, i, type);
      const down = phase === 'grasp' ? 0 : 0.13;
      set(out, [s[0], s[1] + GRIP_FLAT[type] + down, s[2]], [-0.22, 1.0, 0.42],
        -0.2 + s[0] * 0.5, 0.64 - s[2] * 1.7, 0.05, s[0] * 0.55 - 0.08, 0.3);
      return;
    }
    case 'carry':
    case 'work':
      set(out, [-0.45, 1.03, 0.0], [-0.64, 1.0, 0.05], -0.45, 0.48, 0.03, -0.27, 0.4);
      return;
    case 'turn':
      set(out, [0.52, 0.9, 0.62], [0.2, 1.0, 0.4], 0.95, 0.5, 0.06, -0.06, 0.3);
      return;
    case 'place': {
      const s = endSlot(0, i, type);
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
