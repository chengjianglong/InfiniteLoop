import { describe, expect, it } from 'vitest';
import { LOOP, STEP } from '../src/config';
import { Fleet } from '../src/sim/fleet';

function curve(seed: number, learning: boolean, cycles = 40): number[] {
  const f = new Fleet({ seed, learning });
  for (let i = 0; i < Math.round((cycles * LOOP.cycle) / STEP); i++) f.step();
  return f.history.map((c) => c.successes / c.attempts);
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('fleet learning', () => {
  it.each([1, 2, 3])('improves from pooled experience (seed %i)', (seed) => {
    const c = curve(seed, true);
    expect(c[0]).toBeGreaterThan(0.15);
    expect(c[0]).toBeLessThan(0.35);
    expect(mean(c.slice(-3))).toBeGreaterThan(0.85);
  }, 60_000);

  it('control: stays flat when training is off', () => {
    const c = curve(1, false);
    expect(Math.abs(mean(c.slice(-5)) - mean(c.slice(0, 5)))).toBeLessThan(0.03);
  }, 60_000);
});
