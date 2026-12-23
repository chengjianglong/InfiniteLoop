import { expect, it } from 'vitest';
import { rate, run } from './run';

it('control: stays flat when training is off', () => {
  const h = run({ seed: 1, learning: false });
  expect(Math.abs(rate(h.slice(-5)) - rate(h.slice(0, 5)))).toBeLessThan(0.03);
}, 120_000);
