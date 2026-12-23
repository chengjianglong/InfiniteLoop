import { ITEMS, TASK_ITEMS, TASKS, type TaskId } from '../catalog';
import { FLEET } from '../config';
import type { Phase } from '../sim/robot';
import { chops, P, targetPose, VARIANT } from './pose';

/**
 * The key poses solved in advance for the robots with real joints. A robot
 * moves by blending between them. Poses are stored in this order in
 * robots.bin, so tools/solve_robots.py must be run again after any change here
 * or in pose.ts.
 */
export interface Key {
  task: TaskId;
  phase: Phase;
  /** Moment within the phase, for phases that follow a moving part. */
  u: number;
  index: number;
  item: number;
  /** Position in a small repeating motion, 0 to WORK_BEATS - 1. */
  beat: number;
}

/** Steps in one repeat of the working motion: scrubbing, aligning, and so on. */
export const WORK_BEATS = 8;
/** Samples taken while following the dishwasher door. */
export const DOOR_STEPS = 6;
const PER_ITEM: Phase[] = ['reach', 'grasp', 'carry', 'turn', 'place'];
const ONCE: Phase[] = ['drop', 'return', 'reset'];

export const KEY_POSES: Key[] = [];
const where = new Map<string, number>();
const name = (task: TaskId, phase: Phase, index: number, item: number, step: number) => `${task} ${phase} ${index} ${item} ${step}`;
const add = (step: number, k: Key) => {
  where.set(name(k.task, k.phase, k.index, k.item, step), KEY_POSES.length);
  KEY_POSES.push(k);
};
TASKS.forEach((_, t) => {
  const task = t as TaskId;
  for (const item of TASK_ITEMS[task])
    for (let index = 0; index < FLEET.batch; index++) {
      const { recipe } = TASKS[task];
      if (recipe && TASK_ITEMS[task][recipe[index]] !== item) continue;
      for (const phase of PER_ITEM) add(0, { task, phase, u: 1, index, item, beat: 0 });
      for (let beat = 0; beat < WORK_BEATS; beat++) add(beat, { task, phase: 'work', u: 1, index, item, beat });
    }
  for (const phase of ONCE) add(0, { task, phase, u: 1, index: 0, item: TASK_ITEMS[task][0], beat: 0 });
  if (task === 0) for (let s = 0; s < DOOR_STEPS; s++) add(s, { task, phase: 'close', u: s / (DOOR_STEPS - 1), index: 0, item: 0, beat: 0 });
});

/** Position of a key pose in the solved table. */
export function keyIndex(task: TaskId, phase: Phase, index: number, item: number, step = 0): number {
  const i = Math.min(index, FLEET.batch - 1);
  if (phase === 'close' || phase === 'open') {
    // Opening is closing in reverse. Other tasks have nothing to open or shut.
    if (task === 0) return where.get(name(0, 'close', 0, 0, phase === 'close' ? step : DOOR_STEPS - 1 - step))!;
    return where.get(name(task, 'return', 0, TASK_ITEMS[task][0], 0))!;
  }
  if (ONCE.includes(phase)) return where.get(name(task, phase, 0, TASK_ITEMS[task][0], 0))!;
  return where.get(name(task, phase, i, item, step))!;
}

/** Adds the small repeating motion of the work phase to a pose. `t` is in radians. */
export function workMotion(item: number, t: number, amount: number, p: Float32Array): void {
  const { task } = ITEMS[item];
  const c = Math.cos(t) * amount, s = Math.sin(t) * amount;
  if (chops(item)) {
    p[P.ly] += Math.max(0, s) * 0.09 - Math.max(0, -s) * 0.03;
    p[P.lx] += c * 0.03;
    return;
  }
  if (task === 0) {
    p[P.lx] += c * 0.045;
    p[P.lz] += s * 0.04;
    p[P.ry] += s * 0.012;
  } else if (task === 1) p[P.yaw] += s * 0.04;
  else if (task === 2) {
    p[P.rz] += s * 0.02;
    p[P.lz] -= s * 0.02;
  } else if (task === 3) {
    p[P.rx] += c * 0.012;
    p[P.rz] += s * 0.012;
  } else if (task === 6) {
    p[P.rx] -= (amount - c) * 0.045;
    p[P.lx] += (amount - c) * 0.02;
    p[P.ry] += (amount - c) * 0.03;
  } else if (task === 7) {
    p[P.ry] += s * 0.022;
    p[P.ly] -= s * 0.022;
    p[P.rz] += c * 0.012;
  } else if (task === 8) {
    // Traces the same loop that is drawn on the paper.
    p[P.rx] += c * 0.09;
    p[P.rz] += s * c * 0.09;
  } else if (task === 14) {
    // The hands take turns to press while moving along the keys.
    p[P.rx] += c * 0.05;
    p[P.lx] += c * 0.05;
    p[P.ry] += Math.max(0, s) * 0.035 - amount * 0.01;
    p[P.ly] += Math.max(0, -s) * 0.035 - amount * 0.01;
  } else if (task === 15) {
    // One swing per exchange, furthest forward as the ball is struck.
    p[P.rz] -= c * 0.06;
    p[P.rx] += s * 0.07;
  } else if (task === 9) p[P.rx] += c * 0.045;
  else if (task === 10) {
    p[P.rx] += c * 0.02;
    p[P.rz] += s * 0.02;
  } else if (task === 11) {
    p[P.rx] += c * 0.008;
    p[P.rz] += s * 0.008;
  } else if (task === 13) {
    const v = VARIANT[item];
    if (v === 2) {
      p[P.rx] += c * 0.05;
      p[P.rz] += s * 0.05;
    } else if (v === 3) p[P.ry] += s * 0.03;
    else if (v === 5) p[P.rx] += c * 0.03;
  } else if (task === 5) {
    p[P.ry] += s * 0.02;
    p[P.ly] += s * 0.02;
  }
}

export function keyTarget(k: Key): Float32Array {
  const out = new Float32Array(P.size);
  targetPose(k.task, k.phase, k.u, k.index, k.item, out);
  if (k.phase === 'work') workMotion(k.item, (k.beat / WORK_BEATS) * Math.PI * 2, 1, out);
  return out;
}
