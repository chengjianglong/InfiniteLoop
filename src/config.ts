/**
 * Every tunable constant in one place. Values marked (assumed) are not
 * published by any robot maker; they are choices made for this simulation.
 * Distances are metres, durations are simulated seconds.
 */

export const FLEET = {
  columns: 16, // (assumed)
  rows: 25, // (assumed)
  size: 400,
  /** Objects in one batch at a station (assumed). */
  batch: 8,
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

/** Tries allowed for each step of a long job. */
export const CHAIN_TRIES = 2;

/** Phase durations (assumed). Every task runs through the same phases. Work time is chosen by the policy. */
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
  /** Work seconds = workBase + workScale * action, clamped to the range. */
  workBase: 7,
  workScale: 3,
  workMin: 2,
  workMax: 13,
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
/** What the policy decides for each attempt. */
export const ACTION_NAMES = ['grip force', 'grasp offset', 'work time', 'placement angle'] as const;

/**
 * Stand-in for contact physics (assumed). Actions live in normalised units.
 * The best action depends on the robot's body, the object and the task. The
 * learner never reads these values; it only sees rewards.
 */
export const WORLD = {
  /** Best action for each task before the body and object are considered. */
  task: [
    [0.05, 0.25, 0.3, 0.35], // dishes
    [-0.2, -0.3, -0.3, -0.35], // toys
    [0.3, 0.2, -0.2, 0.15], // shelf
    [0.1, -0.35, 0.45, -0.1], // gearbox
    [0.05, 0.1, 0.2, -0.45], // pouring
    [-0.1, 0.35, 0.05, 0.45], // basketball
    [-0.25, 0.3, 0.35, -0.2], // clothes
    [0.15, -0.1, 0.5, 0.2], // cube
    [-0.3, -0.25, 0.25, -0.4], // writing
    [0.35, 0.15, 0.4, 0.3], // welding
    [-0.2, 0.1, 0.3, 0.45], // chemistry
    [-0.35, 0.2, 0.15, -0.45], // circuits
    [0.25, -0.3, 0.4, 0.1], // chopping
    [-0.05, 0.25, 0.5, -0.3], // cooking
    [-0.4, 0.15, 0.3, -0.15], // piano
    [0.1, 0.3, 0.25, -0.4], // ping pong
  ],
  /** How height, arm, hand, payload and wrist move the best action. */
  robot: [
    [0, 0.06, -0.26, -0.14, 0],
    [0.08, -0.3, 0.1, 0, 0.1],
    [0, 0.05, 0, 0, -0.18],
    [0.3, 0, 0, 0, 0.16],
  ],
  /** How weight, width, fragility and slipperiness move it. */
  item: [
    [0.3, 0.05, -0.28, 0.2],
    [0, 0.3, 0, -0.1],
    [0.08, 0.1, 0.12, 0],
    [0.12, -0.2, 0, 0.08],
  ],
  /** Body and object together: hand x width, payload x weight, arm x width, height x weight. */
  pair: [0.16, 0.16, 0.18, 0.16],
  /** Something about each robot in each task that its measurements do not explain. */
  oddity: 0.07,
  /** How far a station's two quirks (equipment and bench height) move the best action. */
  quirk: [
    [0, 0.12],
    [0.05, 0.16],
    [-0.2, 0],
    [0, 0.14],
  ],
  /** Success falls off with distance from the best action over these widths. */
  width: [0.6, 0.6, 0.52, 0.6],
  /** Chance of failure at each stage that no policy can avoid. */
  noise: 0.012,
};

/** Rewards (assumed): credit for each stage passed, minus a small price for time. */
export const REWARD = { grasped: 0.2, worked: 0.2, placed: 0.6, perWorkSecond: 0.008 };

export const LEARN = {
  /** Units in the policy network's hidden layer. */
  hidden: 32,
  epochs: 4,
  minibatch: 512,
  learningRate: 0.004,
  /** Longest gradient step allowed for one minibatch. */
  maxGrad: 0.5,
  /** An update ends early once the policy has moved this far from the one that gathered the data (KL divergence). */
  maxShift: 0.03,
  /** PPO ratio clip. */
  clip: 0.2,
  initialStd: 0.36,
  minStd: 0.1,
  /** Largest change to any log-std per cycle. */
  maxLogStdStep: 0.05,
};
