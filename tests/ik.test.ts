import { describe, expect, it } from 'vitest';
import { N_TASKS, TASK_ITEMS, TASKS, type TaskId } from '../src/catalog';
import { FLEET } from '../src/config';
import { solveTwoBone, type V3 } from '../src/scene/ik';
import { armAt, BODY, endSlot, P, pelvisAt, startSlot, targetPose, usesKnife } from '../src/scene/pose';
import { Rng } from '../src/sim/rng';
import { NEXT, type Phase } from '../src/sim/robot';

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('two-bone IK', () => {
  it('reaches any target in range and always keeps bone lengths', () => {
    const rng = new Rng(5);
    const v = (r: number): V3 => [rng.range(-r, r), rng.range(-r, r), rng.range(-r, r)];
    for (let i = 0; i < 20000; i++) {
      const root = v(1), target = v(1.5), mid: V3 = [0, 0, 0], end: V3 = [0, 0, 0];
      solveTwoBone(root, target, v(1), 0.29, 0.27, mid, end);
      expect([...mid, ...end].every(Number.isFinite)).toBe(true);
      expect(dist(root, mid)).toBeCloseTo(0.29, 5);
      expect(dist(mid, end)).toBeCloseTo(0.27, 5);
      const d = dist(root, target);
      if (d > 0.03 && d < 0.559) expect(dist(end, target)).toBeLessThan(1e-5);
    }
  });

  it('survives degenerate input', () => {
    const cases: [V3, V3, V3][] = [
      [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
      [[0, 0, 0], [0, -0.4, 0], [0, 1, 0]],
      [[0, 0, 0], [0.4, 0, 0], [1, 0, 0]],
    ];
    for (const [r, t, p] of cases) {
      const mid: V3 = [0, 0, 0], end: V3 = [0, 0, 0];
      solveTwoBone(r, t, p, 0.29, 0.27, mid, end);
      expect([...mid, ...end].every(Number.isFinite)).toBe(true);
      expect(dist(r, mid)).toBeCloseTo(0.29, 5);
    }
  });
});

const tasks = TASKS.map((_, t) => t as TaskId);

describe('poses', () => {
  it('are finite for every task, phase, object and moment', () => {
    const out = new Float32Array(P.size);
    for (const task of tasks)
      for (const phase of Object.keys(NEXT) as Phase[])
        for (let i = 0; i <= FLEET.batch; i++)
          for (const item of TASK_ITEMS[task])
            for (const u of [0, 0.5, 1]) {
              targetPose(task, phase, u, i, item, out);
              expect(out.every(Number.isFinite)).toBe(true);
            }
  });

  it("let the Loop robot's hands actually reach every target", () => {
    const p = new Float32Array(P.size);
    const misses: string[] = [];
    for (const task of tasks)
      for (const phase of ['reach', 'grasp', 'carry', 'turn', 'place'] as Phase[])
        for (let i = 0; i < FLEET.batch; i++)
          for (const item of TASK_ITEMS[task])
            for (const side of TASKS[task].twoHands || usesKnife(phase, item) ? [0, 1] : [0]) {
              targetPose(task, phase, 1, i, item, p);
              const { shoulder, wrist } = armAt(p, 0, side, pelvisAt(p, 0));
              const over = dist(shoulder, wrist) - (BODY.upperArm + BODY.forearm);
              if (over > 0) misses.push(`${TASKS[task].id} ${phase} ${i} item ${item} side ${side}: ${over.toFixed(3)} m short`);
            }
    expect(misses).toEqual([]);
  });

  it('use eight distinct start and end places', () => {
    expect(tasks).toHaveLength(N_TASKS);
    for (const task of tasks)
      for (const slot of [startSlot, endSlot])
        expect(new Set(Array.from({ length: 8 }, (_, i) => slot(task, i, TASK_ITEMS[task][0]).join())).size).toBe(8);
  });
});
