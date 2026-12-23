import { expect, it } from 'vitest';
import type { RobotKind, TaskId } from '../../src/catalog';
import { held, rate, run } from './run';

it('works on robot and task pairs it never practised', () => {
  const pairs = run({ seed: 1, holdOut: held }).slice(-5).flatMap((c) => c.pairs.flatMap((row, k) => row.filter((_, t) => held(k as RobotKind, t as TaskId))));
  expect(rate(pairs)).toBeGreaterThan(0.8);
}, 120_000);
