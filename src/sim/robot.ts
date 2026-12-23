import { TIMING, type DishType } from '../config';
import type { Experience } from '../learn/buffer';
import type { Policy } from '../learn/policy';
import type { Outcome } from './outcome';

export type Phase =
  | 'reach' | 'grasp' | 'carry' | 'rinse' | 'turn' | 'place' | 'return'
  | 'drop' | 'close' | 'reset' | 'open';

/** Every legal move between phases. */
export const NEXT: Record<Phase, readonly Phase[]> = {
  reach: ['grasp'],
  grasp: ['carry', 'drop'],
  carry: ['rinse'],
  rinse: ['turn'],
  turn: ['place'],
  place: ['return'],
  drop: ['return'],
  return: ['reach', 'close'],
  close: ['reset'],
  reset: ['open'],
  open: ['reach'],
};

export const PHASE_LABEL: Record<Phase, string> = {
  reach: 'Reaching for a dish',
  grasp: 'Grasping',
  carry: 'Carrying to the sink',
  rinse: 'Rinsing',
  turn: 'Turning to the rack',
  place: 'Placing in the rack',
  return: 'Returning to the counter',
  drop: 'Dropped the dish',
  close: 'Closing the dishwasher',
  reset: 'Station resetting',
  open: 'Opening the dishwasher',
};

export interface Robot {
  id: number;
  /** All robots share one policy today; kept so the fleet could be split into groups later. */
  policyId: number;
  black: boolean;
  policy: Policy;
  phase: Phase;
  /** Seconds spent in the current phase. Negative while waiting for a staggered start. */
  elapsed: number;
  duration: number;
  /** Increases on every phase change, so the renderer can notice changes. */
  serial: number;
  dishIndex: number;
  /** The attempt in progress. Its result is logged when it plays out. */
  attempt: Experience | null;
  recent: { type: DishType; outcome: Outcome }[];
  attempts: number;
  successes: number;
}

export function phaseDuration(phase: Exclude<Phase, 'rinse'>): number {
  return TIMING[phase];
}

/** Recent success share, or null before there is anything to report. */
export function recentRate(r: Robot): number | null {
  if (r.recent.length === 0) return null;
  let s = 0;
  for (const a of r.recent) if (a.outcome === 'success') s++;
  return s / r.recent.length;
}
