import { TASKS, type RobotKind, type TaskId } from '../catalog';
import { TIMING } from '../config';
import type { Experience } from '../learn/buffer';
import type { Policy } from '../learn/policy';
import type { Outcome } from './outcome';

export type Phase =
  | 'reach' | 'grasp' | 'carry' | 'work' | 'turn' | 'place' | 'return'
  | 'drop' | 'close' | 'reset' | 'open';

/** Every legal move between phases. */
export const NEXT: Record<Phase, readonly Phase[]> = {
  reach: ['grasp'],
  grasp: ['carry', 'drop'],
  carry: ['work'],
  work: ['turn'],
  turn: ['place'],
  place: ['return'],
  drop: ['return'],
  return: ['reach', 'close'],
  close: ['reset'],
  reset: ['open'],
  open: ['reach'],
};

/** What a robot is doing, in words. */
export function phaseLabel(phase: Phase, task: TaskId): string {
  const { doing } = TASKS[task];
  switch (phase) {
    case 'reach': return 'Reaching';
    case 'grasp': return doing.grasp ?? 'Grasping';
    case 'return': return 'Returning';
    case 'drop': return TASKS[task].fail.dropped;
    case 'reset': return 'Station resetting';
    default: return doing[phase];
  }
}

export interface Robot {
  id: number;
  kind: RobotKind;
  policy: Policy;
  phase: Phase;
  /** Seconds spent in the current phase. Negative while waiting for a staggered start. */
  elapsed: number;
  duration: number;
  /** Increases on every phase change, so the renderer can notice changes. */
  serial: number;
  /** Position in the current batch. */
  index: number;
  /** Failed tries at the current step of a long job. */
  tries: number;
  /** Long jobs ended, and how many were completed. */
  jobs: number;
  jobsDone: number;
  /** The attempt in progress. Its result is logged when it plays out. */
  attempt: Experience | null;
  recent: { item: number; outcome: Outcome }[];
  attempts: number;
  successes: number;
}

export function phaseDuration(phase: Exclude<Phase, 'work'>): number {
  return TIMING[phase];
}

/** Recent success share, or null before there is anything to report. */
export function recentRate(r: Robot): number | null {
  if (r.recent.length === 0) return null;
  let s = 0;
  for (const a of r.recent) if (a.outcome === 'success') s++;
  return s / r.recent.length;
}
