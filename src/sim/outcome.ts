import { N_ACTIONS, REWARD, TASK, TIMING, type DishType } from '../config';
import type { Rng } from './rng';

export type Outcome = 'success' | 'dropped' | 'dirty' | 'askew';

/** The hidden best action for a dish at a station. Only the outcome model may use this. */
export function idealAction(type: DishType, quirks: readonly [number, number], k: number): number {
  const q = TASK.quirk[k];
  return TASK.ideal[type][k] + q[0] * quirks[0] + q[1] * quirks[1];
}

export interface StageOdds {
  grasp: number;
  clean: number;
  place: number;
}

export function stageOdds(type: DishType, quirks: readonly [number, number], action: ArrayLike<number>): StageOdds {
  const d: number[] = [];
  for (let k = 0; k < N_ACTIONS; k++) d.push((action[k] - idealAction(type, quirks, k)) / TASK.width[k]);
  const cap = 1 - TASK.noise;
  const shortRinse = Math.min(0, d[2]); // rinsing too long costs time, not cleanliness
  return {
    grasp: cap * Math.exp(-0.5 * (d[0] * d[0] + d[1] * d[1])),
    clean: cap * Math.exp(-0.5 * shortRinse * shortRinse * 4),
    place: cap * Math.exp(-0.5 * d[3] * d[3]),
  };
}

export function sampleOutcome(odds: StageOdds, rng: Rng): Outcome {
  if (rng.next() >= odds.grasp) return 'dropped';
  if (rng.next() >= odds.clean) return 'dirty';
  if (rng.next() >= odds.place) return 'askew';
  return 'success';
}

export function rinseSeconds(action: ArrayLike<number>): number {
  const t = TIMING.rinseBase + TIMING.rinseScale * action[2];
  return Math.min(TIMING.rinseMax, Math.max(TIMING.rinseMin, t));
}

export function rewardFor(outcome: Outcome, action: ArrayLike<number>): number {
  if (outcome === 'dropped') return 0;
  let r = REWARD.grasped - REWARD.perRinseSecond * rinseSeconds(action);
  if (outcome !== 'dirty') r += REWARD.clean;
  if (outcome === 'success') r += REWARD.placed;
  return r;
}
