import { expect, it } from 'vitest';
import { rate, run } from './run';

it('beats a separate policy for each robot type', () => {
  expect(rate(run({ seed: 1 }).slice(-5))).toBeGreaterThan(rate(run({ seed: 1, sharing: 'separate' }).slice(-5)) + 0.02);
}, 120_000);
