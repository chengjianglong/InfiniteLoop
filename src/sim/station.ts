import { N_ROBOTS, TASK_ITEMS, TASKS, type RobotKind, type TaskId } from '../catalog';
import { FLEET, LAYOUT } from '../config';
import type { Rng } from './rng';

/** 'done' is finished well; the rest are where failures end up. */
export type ThingState = 'waiting' | 'held' | 'done' | 'unfinished' | 'misplaced' | 'floor';

/** One object in a station's batch. */
export interface Thing {
  /** Index into ITEMS. */
  item: number;
  state: ThingState;
  /** Fixed random value for small visual variation. */
  jitter: number;
}

export interface Station {
  task: TaskId;
  row: number;
  col: number;
  x: number;
  z: number;
  /** Two fixed quirks in [-1, 1]: equipment and bench height. */
  quirks: [number, number];
  things: Thing[];
}

/** Robots face -z. The last row is nearest the dark end wall, which is behind them. */
export function stationPosition(row: number, col: number): { x: number; z: number } {
  const half = FLEET.columns / 2;
  const x = (col - half + 0.5) * LAYOUT.columnPitch + (col < half ? -0.5 : 0.5) * LAYOUT.aisle;
  const z = (row - (FLEET.rows - 1) / 2) * LAYOUT.rowPitch;
  return { x, z };
}

/** Tasks on the right and left of the hall, from the front to the back, as seen in the Hall view. */
export const ZONES: readonly (readonly TaskId[])[] = [
  [6, 12, 14, 8, 3, 10, 1, 2],
  [0, 13, 7, 15, 9, 11, 4, 5],
];

/** Sixteen zones, eight on each side of the centre aisle. Each has 24 or 32 robots. */
export function taskAt(row: number, col: number): TaskId {
  const side = ZONES[col < FLEET.columns / 2 ? 0 : 1];
  return side[Math.floor((row * side.length) / FLEET.rows)];
}

/** Robot types are mixed evenly, so every type works on every task. */
export function kindAt(row: number, col: number): RobotKind {
  return ((col + row * 2) % N_ROBOTS) as RobotKind;
}

export function createStation(index: number, rng: Rng): Station {
  const row = Math.floor(index / FLEET.columns);
  const col = index % FLEET.columns;
  const station: Station = {
    task: taskAt(row, col),
    row,
    col,
    ...stationPosition(row, col),
    quirks: [rng.range(-1, 1), rng.range(-1, 1)],
    things: [],
  };
  refill(station, rng);
  return station;
}

/** Puts a fresh batch on the bench. */
export function refill(station: Station, rng: Rng): void {
  const items = TASK_ITEMS[station.task];
  const { recipe } = TASKS[station.task];
  station.things = Array.from({ length: FLEET.batch }, (_, i) => ({
    item: items[recipe ? recipe[i] : rng.int(items.length)],
    state: 'waiting' as const,
    jitter: rng.next(),
  }));
}
