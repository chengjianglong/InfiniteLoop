import { FLEET, LAYOUT, N_DISH, type DishType } from '../config';
import type { Rng } from './rng';

export type DishState = 'counter' | 'held' | 'racked' | 'dirty' | 'askew' | 'floor';

export interface Dish {
  type: DishType;
  state: DishState;
  /** Fixed random value for small visual variation. */
  jitter: number;
}

export interface Station {
  row: number;
  col: number;
  x: number;
  z: number;
  /** Two fixed quirks in [-1, 1]: water pressure and counter height. */
  quirks: [number, number];
  dishes: Dish[];
}

/** Robots face -z. The last row is nearest the dark end wall, which is behind them. */
export function stationPosition(row: number, col: number): { x: number; z: number } {
  const half = FLEET.columns / 2;
  const x = (col - half + 0.5) * LAYOUT.columnPitch + (col < half ? -0.5 : 0.5) * LAYOUT.aisle;
  const z = (row - (FLEET.rows - 1) / 2) * LAYOUT.rowPitch;
  return { x, z };
}

export function createStation(index: number, rng: Rng): Station {
  const row = Math.floor(index / FLEET.columns);
  const col = index % FLEET.columns;
  const station: Station = {
    row,
    col,
    ...stationPosition(row, col),
    quirks: [rng.range(-1, 1), rng.range(-1, 1)],
    dishes: [],
  };
  refill(station, rng);
  return station;
}

/** Puts a fresh random load of dirty dishes on the counter. */
export function refill(station: Station, rng: Rng): void {
  station.dishes = Array.from({ length: FLEET.dishesPerLoad }, () => ({
    type: rng.int(N_DISH) as DishType,
    state: 'counter' as const,
    jitter: rng.next(),
  }));
}
