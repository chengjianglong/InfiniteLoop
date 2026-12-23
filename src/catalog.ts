/**
 * The robots, tasks and objects in the hall. The physical facts here are what
 * the policy is told. It never sees a robot's name or an object's name.
 */

export type RobotKind = 0 | 1 | 2 | 3 | 4;
export interface RobotSpec {
  id: string;
  name: string;
  maker: string;
  /** Standing height in metres. */
  height: number;
  /** Shoulder to grip point, in metres. */
  arm: number;
  /** Width the hand can close around, in metres (assumed). */
  hand: number;
  /** Load per arm in kg (approximate). */
  payload: number;
  /** Powered wrist joints per arm. */
  wrist: number;
}

/** The first is this project's own design. The others are real robots, with models from MuJoCo Menagerie. */
export const ROBOTS: readonly RobotSpec[] = [
  { id: 'loop', name: 'Loop', maker: 'InfiniteLoop', height: 1.72, arm: 0.69, hand: 0.1, payload: 5, wrist: 2 },
  { id: 'g1', name: 'G1', maker: 'Unitree', height: 1.32, arm: 0.5, hand: 0.08, payload: 2, wrist: 3 },
  { id: 'h1', name: 'H1', maker: 'Unitree', height: 1.8, arm: 0.63, hand: 0.09, payload: 4, wrist: 0 },
  { id: 'apollo', name: 'Apollo', maker: 'Apptronik', height: 1.73, arm: 0.72, hand: 0.11, payload: 11, wrist: 3 },
  { id: 't1', name: 'T1', maker: 'Booster', height: 1.18, arm: 0.42, hand: 0.07, payload: 1.5, wrist: 0 },
];
export const N_ROBOTS = ROBOTS.length;

export type TaskId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
export interface TaskSpec {
  id: string;
  name: string;
  /** Works with both hands on the object. */
  twoHands: boolean;
  /** Short names of the three steps every task shares. */
  steps: readonly [string, string, string];
  /** A fixed build order for the batch, by position in the task's item list. Otherwise the batch is random. */
  recipe?: readonly number[];
  /** A long job: each step needs the one before it. A failed step gets one more try, then the whole job is lost. */
  chain?: boolean;
  /** What each failure looks like in this task. */
  fail: { dropped: string; unfinished: string; misplaced: string };
  /** Status text for the phases that differ between tasks. */
  doing: { grasp?: string; carry: string; work: string; turn: string; place: string; close: string; open: string };
}

export const TASKS: readonly TaskSpec[] = [
  {
    id: 'dishes', name: 'Dishwashing', twoHands: false, steps: ['Pick up', 'Rinse', 'Load'],
    fail: { dropped: 'Dropped', unfinished: 'Still dirty', misplaced: 'Badly placed' },
    doing: { carry: 'Carrying to the sink', work: 'Rinsing', turn: 'Turning to the rack', place: 'Placing in the rack', close: 'Closing the dishwasher', open: 'Opening the dishwasher' },
  },
  {
    id: 'toys', name: 'Toy sorting', twoHands: false, steps: ['Pick up', 'Identify', 'Sort'],
    fail: { dropped: 'Dropped', unfinished: 'Not identified', misplaced: 'Missed the bin' },
    doing: { carry: 'Lifting to the camera', work: 'Identifying the toy', turn: 'Turning to the bins', place: 'Dropping in its bin', close: 'Finishing the batch', open: 'Starting a new batch' },
  },
  {
    id: 'shelf', name: 'Shelf restocking', twoHands: true, steps: ['Pick up', 'Scan', 'Shelve'],
    fail: { dropped: 'Dropped', unfinished: 'Not scanned', misplaced: 'Left crooked' },
    doing: { carry: 'Lifting to the scanner', work: 'Scanning the label', turn: 'Turning to the shelf', place: 'Setting on the shelf', close: 'Finishing the shelf', open: 'Starting a new shelf' },
  },
  {
    id: 'gearbox', name: 'Gearbox assembly', twoHands: false, steps: ['Pick up', 'Align', 'Fit'],
    // Three shafts, a gear on each, then the cover and its nut.
    recipe: [0, 0, 0, 1, 1, 1, 2, 3],
    chain: true,
    fail: { dropped: 'Dropped', unfinished: 'Not aligned', misplaced: 'Jammed' },
    doing: { carry: 'Carrying to the gearbox', work: 'Aligning the part', turn: 'Lowering into place', place: 'Fitting the part', close: 'Finishing the gearbox', open: 'Starting a new gearbox' },
  },
  {
    id: 'pour', name: 'Drink pouring', twoHands: false, steps: ['Pick up', 'Pour', 'Put away'],
    fail: { dropped: 'Dropped', unfinished: 'Under-filled', misplaced: 'Tipped over' },
    doing: { carry: 'Carrying to the glass', work: 'Pouring', turn: 'Turning to the tray', place: 'Putting the bottle away', close: 'Finishing the round', open: 'Starting a new round' },
  },
  {
    id: 'hoops', name: 'Basketball', twoHands: true, steps: ['Pick up', 'Aim', 'Shoot'],
    fail: { dropped: 'Dropped', unfinished: 'Fell short', misplaced: 'Hit the rim' },
    doing: { carry: 'Bringing the ball up', work: 'Aiming', turn: 'Winding up', place: 'Shooting', close: 'Finishing the rack', open: 'Starting a new rack' },
  },
  {
    id: 'clothes', name: 'Clothes folding', twoHands: true, steps: ['Pick up', 'Fold', 'Stack'],
    fail: { dropped: 'Dropped', unfinished: 'Still creased', misplaced: 'Slid off the pile' },
    doing: { carry: 'Spreading it out', work: 'Folding', turn: 'Lifting the folded pile', place: 'Stacking', close: 'Finishing the basket', open: 'Starting a new basket' },
  },
  {
    id: 'cube', name: 'Cube solving', twoHands: true, steps: ['Pick up', 'Solve', 'Put down'],
    fail: { dropped: 'Dropped', unfinished: 'Not solved', misplaced: 'Knocked over' },
    doing: { carry: 'Lifting the cube', work: 'Turning the faces', turn: 'Turning to the rack', place: 'Setting it down', close: 'Finishing the set', open: 'Starting a new set' },
  },
  {
    id: 'writing', name: 'Writing and drawing', twoHands: false, steps: ['Pick up', 'Draw', 'Put away'],
    fail: { dropped: 'Dropped', unfinished: 'Left unfinished', misplaced: 'Off the line' },
    doing: { carry: 'Moving to the paper', work: 'Drawing', turn: 'Lifting off the paper', place: 'Putting it back', close: 'Finishing the page', open: 'Starting a new page' },
  },
  {
    id: 'welding', name: 'Welding', twoHands: false, steps: ['Pick up', 'Weld', 'Set down'],
    fail: { dropped: 'Dropped', unfinished: 'Weak weld', misplaced: 'Set down crooked' },
    doing: { carry: 'Carrying to the torch', work: 'Welding the seam', turn: 'Turning to the tray', place: 'Setting on the tray', close: 'Finishing the tray', open: 'Starting a new tray' },
  },
  {
    id: 'chemistry', name: 'Chemistry lab work', twoHands: false, steps: ['Pick up', 'Mix', 'Rack'],
    fail: { dropped: 'Dropped', unfinished: 'Not mixed', misplaced: 'Spilled' },
    doing: { carry: 'Moving to the stirrer', work: 'Mixing the sample', turn: 'Turning to the rack', place: 'Racking the sample', close: 'Finishing the set', open: 'Starting a new set' },
  },
  {
    id: 'circuits', name: 'Circuit board assembly', twoHands: false, steps: ['Pick up', 'Align', 'Seat'],
    fail: { dropped: 'Dropped', unfinished: 'Not aligned', misplaced: 'Bent pins' },
    doing: { carry: 'Moving to the board', work: 'Aligning the pins', turn: 'Lowering onto the board', place: 'Seating the part', close: 'Finishing the board', open: 'Starting a new board' },
  },
  {
    id: 'chopping', name: 'Fruit and vegetable chopping', twoHands: false, steps: ['Pick up', 'Chop', 'Tip in'],
    fail: { dropped: 'Dropped', unfinished: 'Half chopped', misplaced: 'Missed the bowl' },
    doing: { carry: 'Moving to the board', work: 'Chopping', turn: 'Lifting off the board', place: 'Tipping into the bowl', close: 'Finishing the bowl', open: 'Starting a new bowl' },
  },
  {
    id: 'cooking', name: 'Cooking a meal', twoHands: false, steps: ['Pick up', 'Prepare', 'Put down'],
    // Chop three vegetables, add oil, stir, season, plate up, garnish.
    recipe: [0, 0, 0, 1, 2, 3, 4, 5],
    chain: true,
    fail: { dropped: 'Dropped', unfinished: 'Not ready', misplaced: 'Spilled' },
    doing: { carry: 'Moving into place', work: 'Preparing', turn: 'Lifting away', place: 'Putting down', close: 'Ending the meal', open: 'Starting a new meal' },
  },
  {
    id: 'piano', name: 'Piano playing', twoHands: true, steps: ['Find the keys', 'Play', 'Last chord'],
    fail: { dropped: 'Missed the first note', unfinished: 'Broke off', misplaced: 'Wrong last chord' },
    doing: { grasp: 'Playing the first note', carry: 'Settling into the phrase', work: 'Playing', turn: 'Lifting the hands', place: 'Playing the last chord', close: 'Finishing the piece', open: 'Starting a new piece' },
  },
  {
    id: 'pingpong', name: 'Ping pong', twoHands: false, steps: ['Return serve', 'Rally', 'Final shot'],
    fail: { dropped: 'Missed the serve', unfinished: 'Lost the rally', misplaced: 'Hit the net' },
    doing: { grasp: 'Returning the serve', carry: 'Getting into position', work: 'Rallying', turn: 'Setting up the shot', place: 'Playing the final shot', close: 'Finishing the game', open: 'Starting a new game' },
  },
];
export const N_TASKS = TASKS.length;

export interface ItemSpec {
  task: TaskId;
  name: string;
  /** kg */
  weight: number;
  /** Width where it is gripped, in metres. */
  width: number;
  /** 0 = tough, 1 = breaks easily. */
  fragile: number;
  /** 0 = grippy, 1 = slippery. */
  slippery: number;
}

export const ITEMS: readonly ItemSpec[] = [
  { task: 0, name: 'plate', weight: 0.5, width: 0.02, fragile: 0.6, slippery: 0.8 },
  { task: 0, name: 'bowl', weight: 0.35, width: 0.06, fragile: 0.6, slippery: 0.7 },
  { task: 0, name: 'glass', weight: 0.2, width: 0.07, fragile: 1, slippery: 0.8 },
  { task: 0, name: 'cup', weight: 0.3, width: 0.08, fragile: 0.7, slippery: 0.5 },
  { task: 1, name: 'block', weight: 0.1, width: 0.05, fragile: 0, slippery: 0.2 },
  { task: 1, name: 'ball', weight: 0.06, width: 0.07, fragile: 0.1, slippery: 0.3 },
  { task: 1, name: 'ring', weight: 0.08, width: 0.03, fragile: 0.1, slippery: 0.4 },
  { task: 2, name: 'small box', weight: 0.8, width: 0.16, fragile: 0.2, slippery: 0.3 },
  { task: 2, name: 'large box', weight: 1.8, width: 0.19, fragile: 0.1, slippery: 0.3 },
  { task: 2, name: 'tin', weight: 1.2, width: 0.15, fragile: 0, slippery: 0.7 },
  { task: 3, name: 'shaft', weight: 0.3, width: 0.025, fragile: 0.1, slippery: 0.7 },
  { task: 3, name: 'gear', weight: 0.45, width: 0.09, fragile: 0.2, slippery: 0.5 },
  { task: 3, name: 'cover', weight: 0.9, width: 0.13, fragile: 0.1, slippery: 0.4 },
  { task: 3, name: 'nut', weight: 0.08, width: 0.04, fragile: 0, slippery: 0.6 },
  { task: 4, name: 'water bottle', weight: 0.8, width: 0.065, fragile: 0.3, slippery: 0.6 },
  { task: 4, name: 'juice bottle', weight: 1.1, width: 0.08, fragile: 0.8, slippery: 0.5 },
  { task: 4, name: 'milk carton', weight: 1, width: 0.07, fragile: 0.4, slippery: 0.3 },
  { task: 5, name: 'basketball', weight: 0.6, width: 0.2, fragile: 0, slippery: 0.2 },
  { task: 5, name: 'mini ball', weight: 0.3, width: 0.15, fragile: 0, slippery: 0.3 },
  { task: 5, name: 'foam ball', weight: 0.1, width: 0.18, fragile: 0.3, slippery: 0.1 },
  { task: 6, name: 'shirt', weight: 0.2, width: 0.12, fragile: 0.3, slippery: 0.4 },
  { task: 6, name: 'towel', weight: 0.45, width: 0.15, fragile: 0, slippery: 0.1 },
  { task: 6, name: 'jumper', weight: 0.6, width: 0.17, fragile: 0.5, slippery: 0.2 },
  { task: 7, name: 'pocket cube', weight: 0.07, width: 0.05, fragile: 0.2, slippery: 0.4 },
  { task: 7, name: 'classic cube', weight: 0.1, width: 0.062, fragile: 0.2, slippery: 0.4 },
  { task: 7, name: 'large cube', weight: 0.16, width: 0.074, fragile: 0.5, slippery: 0.5 },
  { task: 8, name: 'pencil', weight: 0.06, width: 0.02, fragile: 0.7, slippery: 0.2 },
  { task: 8, name: 'marker', weight: 0.07, width: 0.028, fragile: 0.2, slippery: 0.5 },
  { task: 8, name: 'brush', weight: 0.08, width: 0.022, fragile: 1, slippery: 0.4 },
  { task: 9, name: 'bracket', weight: 0.7, width: 0.05, fragile: 0, slippery: 0.4 },
  { task: 9, name: 'pipe joint', weight: 0.9, width: 0.06, fragile: 0, slippery: 0.7 },
  { task: 9, name: 'steel plate', weight: 1.4, width: 0.03, fragile: 0, slippery: 0.6 },
  { task: 10, name: 'beaker', weight: 0.25, width: 0.07, fragile: 0.9, slippery: 0.6 },
  { task: 10, name: 'flask', weight: 0.3, width: 0.04, fragile: 1, slippery: 0.7 },
  { task: 10, name: 'test tube', weight: 0.05, width: 0.02, fragile: 1, slippery: 0.6 },
  { task: 11, name: 'chip', weight: 0.02, width: 0.04, fragile: 0.8, slippery: 0.3 },
  { task: 11, name: 'capacitor', weight: 0.03, width: 0.025, fragile: 0.4, slippery: 0.5 },
  { task: 11, name: 'heat sink', weight: 0.2, width: 0.06, fragile: 0.3, slippery: 0.4 },
  { task: 12, name: 'carrot', weight: 0.1, width: 0.03, fragile: 0.1, slippery: 0.4 },
  { task: 12, name: 'cucumber', weight: 0.3, width: 0.045, fragile: 0.2, slippery: 0.7 },
  { task: 12, name: 'apple', weight: 0.18, width: 0.075, fragile: 0.4, slippery: 0.5 },
  { task: 12, name: 'orange', weight: 0.2, width: 0.08, fragile: 0.5, slippery: 0.3 },
  { task: 13, name: 'pepper', weight: 0.16, width: 0.075, fragile: 0.4, slippery: 0.6 },
  { task: 13, name: 'oil bottle', weight: 0.6, width: 0.06, fragile: 0.6, slippery: 0.9 },
  { task: 13, name: 'wooden spoon', weight: 0.07, width: 0.02, fragile: 0, slippery: 0.2 },
  { task: 13, name: 'salt pot', weight: 0.12, width: 0.045, fragile: 0.4, slippery: 0.3 },
  { task: 13, name: 'dinner plate', weight: 0.55, width: 0.03, fragile: 0.8, slippery: 0.4 },
  { task: 13, name: 'herbs', weight: 0.02, width: 0.03, fragile: 0.9, slippery: 0.1 },
  // Phrases of music. Weight is the force to press the keys, and width is how far the hand must stretch.
  { task: 14, name: 'melody', weight: 0.05, width: 0.05, fragile: 0.8, slippery: 0.1 },
  { task: 14, name: 'chords', weight: 0.15, width: 0.16, fragile: 0.4, slippery: 0.1 },
  { task: 14, name: 'scale', weight: 0.05, width: 0.11, fragile: 0.6, slippery: 0.3 },
  // Serves. The weight and width are the paddle's; fragile stands for speed and slippery for spin.
  { task: 15, name: 'slow serve', weight: 0.17, width: 0.03, fragile: 0.2, slippery: 0.1 },
  { task: 15, name: 'fast serve', weight: 0.17, width: 0.03, fragile: 0.9, slippery: 0.3 },
  { task: 15, name: 'spin serve', weight: 0.17, width: 0.03, fragile: 0.4, slippery: 0.9 },
];
export const N_ITEMS = ITEMS.length;
/** Item numbers belonging to each task. */
export const TASK_ITEMS: readonly (readonly number[])[] = TASKS.map((_, t) => ITEMS.flatMap((it, i) => (it.task === t ? [i] : [])));

/** Rescales a value so that lo..hi becomes -1..1. */
const unit = (v: number, lo: number, hi: number) => ((v - lo) / (hi - lo)) * 2 - 1;

/** What the policy is told about a robot's body: height, arm, hand, payload, wrist. */
export const ROBOT_FEATURES: readonly (readonly number[])[] = ROBOTS.map((r) => [
  unit(r.height, 1.18, 1.8), unit(r.arm, 0.42, 0.72), unit(r.hand, 0.07, 0.11), unit(Math.log(r.payload), Math.log(1.5), Math.log(11)), unit(r.wrist, 0, 3),
]);
/** What the policy is told about an object: weight, width, fragility, slipperiness. */
export const ITEM_FEATURES: readonly (readonly number[])[] = ITEMS.map((i) => [
  unit(Math.log(i.weight), Math.log(0.06), Math.log(1.8)), unit(i.width, 0.02, 0.22), unit(i.fragile, 0, 1), unit(i.slippery, 0, 1),
]);
