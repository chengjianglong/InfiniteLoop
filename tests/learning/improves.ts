import { expect } from 'vitest';
import type { CycleStats } from '../../src/sim/fleet';
import { rate, run } from './run';

export function improves(seed: number): void {
  const h = run({ seed });
  const last = h.slice(-5);
  expect(rate([h[0]])).toBeLessThan(0.3);
  expect(rate(last)).toBeGreaterThan(0.85);
  h[0].byTask.forEach((_, t) => expect(rate(last.map((c) => c.byTask[t]))).toBeGreaterThan(0.8));
  h[0].byKind.forEach((_, k) => expect(rate(last.map((c) => c.byKind[k]))).toBeGreaterThan(0.8));
  // Long jobs go from almost never finished to mostly finished.
  const jobs = (c: CycleStats[]) => rate(c.flatMap((x) => x.jobs));
  expect(jobs(h.slice(0, 1))).toBeLessThan(0.05);
  expect(jobs(last)).toBeGreaterThan(0.75);
}
