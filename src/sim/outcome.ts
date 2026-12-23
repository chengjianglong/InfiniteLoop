import { ITEM_FEATURES, ITEMS, ROBOT_FEATURES, type RobotKind } from '../catalog';
import { N_ACTIONS, REWARD, TIMING, WORLD } from '../config';
import type { Rng } from './rng';

export type Outcome = 'success' | 'dropped' | 'unfinished' | 'misplaced';

/** One attempt's circumstances. */
export interface Situation {
  kind: RobotKind;
  /** Index into ITEMS; it also says which task this is. */
  item: number;
  quirks: readonly [number, number];
}

const dot = (a: readonly number[], b: readonly number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

/** The hidden best action. Only the outcome model may use this. */
export function idealAction({ kind, item, quirks }: Situation, k: number): number {
  const r = ROBOT_FEATURES[kind], it = ITEM_FEATURES[item], task = ITEMS[item].task;
  const pair = [r[2] * it[1], r[3] * it[0], r[1] * it[1], r[0] * it[0]][k];
  // Fixed but patternless: the same for a given robot, task and action in every run.
  const odd = Math.sin(kind * 12.9898 + task * 78.233 + k * 37.719 + 1) * WORLD.oddity;
  return WORLD.task[task][k] + dot(WORLD.robot[k], r) + dot(WORLD.item[k], it) + WORLD.pair[k] * pair + dot(WORLD.quirk[k], quirks) + odd;
}

export interface StageOdds {
  grasp: number;
  work: number;
  place: number;
}

export function stageOdds(s: Situation, action: ArrayLike<number>): StageOdds {
  const d: number[] = [];
  for (let k = 0; k < N_ACTIONS; k++) d.push((action[k] - idealAction(s, k)) / WORLD.width[k]);
  const cap = 1 - WORLD.noise;
  const short = Math.min(0, d[2]); // working too long costs time, not quality
  return {
    grasp: cap * Math.exp(-0.5 * (d[0] * d[0] + d[1] * d[1])),
    work: cap * Math.exp(-0.5 * short * short * 4),
    place: cap * Math.exp(-0.5 * d[3] * d[3]),
  };
}

export function sampleOutcome(odds: StageOdds, rng: Rng): Outcome {
  if (rng.next() >= odds.grasp) return 'dropped';
  if (rng.next() >= odds.work) return 'unfinished';
  if (rng.next() >= odds.place) return 'misplaced';
  return 'success';
}

export function workSeconds(action: ArrayLike<number>): number {
  const t = TIMING.workBase + TIMING.workScale * action[2];
  return Math.min(TIMING.workMax, Math.max(TIMING.workMin, t));
}

export function rewardFor(outcome: Outcome, action: ArrayLike<number>): number {
  if (outcome === 'dropped') return 0;
  let r = REWARD.grasped - REWARD.perWorkSecond * workSeconds(action);
  if (outcome !== 'unfinished') r += REWARD.worked;
  if (outcome === 'success') r += REWARD.placed;
  return r;
}
