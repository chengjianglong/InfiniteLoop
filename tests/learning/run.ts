import type { RobotKind, TaskId } from '../../src/catalog';
import { LOOP, STEP } from '../../src/config';
import { Fleet, type CycleStats, type FleetOptions } from '../../src/sim/fleet';

export function run(options: FleetOptions, cycles = 45): CycleStats[] {
  const f = new Fleet(options);
  for (let i = 0; i < Math.round((cycles * LOOP.cycle) / STEP); i++) f.step();
  return f.history;
}
export const rate = (t: { attempts: number; successes: number }[]) => t.reduce((a, x) => a + x.successes, 0) / t.reduce((a, x) => a + x.attempts, 0);
/** Two tasks for each robot type that it never gets to practise. */
export const held = (k: RobotKind, t: TaskId) => t === (k * 3 + 1) % 16 || t === (k * 3 + 8) % 16;

