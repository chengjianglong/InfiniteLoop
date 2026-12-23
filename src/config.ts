/**
 * Every tunable constant in one place. Values marked (assumed) are not
 * published by Figure; they are choices made for this simulation.
 * Distances are metres, durations are simulated seconds.
 */

export const DISH_TYPES = ['plate', 'bowl', 'glass', 'cup'] as const;
export type DishType = 0 | 1 | 2 | 3;
export const N_DISH = DISH_TYPES.length;

export const FLEET = {
  columns: 16, // (assumed)
  rows: 25, // (assumed)
  size: 400,
  dishesPerLoad: 8, // (assumed)
  /** Share of robots with a black shell. Cosmetic only. */
  blackShare: 0.06,
};

export const LAYOUT = {
  columnPitch: 2.75,
  rowPitch: 3.3,
  /** Extra gap between the two middle columns. */
  aisle: 1.6,
};

/** Fixed simulation step. */
export const STEP = 1 / 20;
export const SPEEDS = [0, 1, 10, 60] as const;
export const DEFAULT_SPEED = 10;

/** Phase durations (assumed). Rinse time is chosen by the policy. */
export const TIMING = {
  reach: 2.6,
  grasp: 1.2,
  carry: 2.0,
  turn: 2.8,
  place: 2.4,
  return: 2.0,
  drop: 2.6,
  close: 3,
  reset: 9,
  open: 3,
  /** Rinse seconds = rinseBase + rinseScale * action, clamped to the range. */
  rinseBase: 7,
  rinseScale: 3,
  rinseMin: 2,
  rinseMax: 13,
  /** Robots start at random points inside this window. */
  stagger: 34,
};

export const LOOP = {
  /** Upload, train, update every five minutes. */
  cycle: 300,
  /** After the cycle ends: upload, then train, then the update wave (assumed). */
  upload: 10,
  train: 20,
  wave: 20,
};

export const N_ACTIONS = 4;
/** Grip force, grasp offset, rinse time, placement angle. */
export const ACTION_NAMES = ['grip', 'offset', 'rinse', 'angle'] as const;

/**
 * Stand-in for contact physics (assumed). Actions live in normalised units.
 * The learner never reads these values; it only sees rewards.
 */
export const TASK = {
  //        grip  offset rinse  angle
  ideal: [
    [0.35, 0.55, 0.05, 0.7], // plate
    [0.1, -0.4, 0.45, -0.5], // bowl
    [-0.65, 0.15, -0.35, 0.25], // glass
    [-0.3, -0.5, 0.2, -0.6], // cup
  ],
  /** Success falls off with distance from the ideal over these widths. */
  width: [0.62, 0.62, 0.55, 0.62],
  /** How far a station's two quirks (water pressure, counter height) move the ideal. */
  quirk: [
    [0, 0.18],
    [0.05, 0.2],
    [-0.25, 0],
    [0, 0.15],
  ],
  /** Chance of failure at each stage that no policy can avoid. */
  noise: 0.012,
};

/** Rewards (assumed): credit for each stage passed, minus a small price for time. */
export const REWARD = { grasped: 0.2, clean: 0.2, placed: 0.6, perRinseSecond: 0.008 };

export const LEARN = {
  epochs: 4,
  minibatch: 512,
  learningRate: 0.006,
  /** PPO ratio clip. */
  clip: 0.2,
  initialStd: 0.36,
  minStd: 0.1,
  /** Largest change to any log-std per cycle. */
  maxLogStdStep: 0.05,
};
