import { ITEM_FEATURES, ITEMS, N_TASKS, ROBOT_FEATURES, type RobotKind } from '../catalog';
import { LEARN, N_ACTIONS } from '../config';
import { Rng } from '../sim/rng';

const N_BODY = ROBOT_FEATURES[0].length;
const N_OBJECT = ITEM_FEATURES[0].length;
/** Body measurements, object properties, which task, and the station's two quirks. */
export const N_FEATURES = N_BODY + N_OBJECT + N_TASKS + 2;
const H = LEARN.hidden;
/** Weights and offsets into the hidden layer, then out of it. */
export const N_WEIGHTS = H * (N_FEATURES + 1) + N_ACTIONS * (H + 1);
const OUT = H * (N_FEATURES + 1);

export function featurize(kind: RobotKind, item: number, quirks: readonly [number, number]): Float64Array {
  const f = new Float64Array(N_FEATURES);
  f.set(ROBOT_FEATURES[kind], 0);
  f.set(ITEM_FEATURES[item], N_BODY);
  f[N_BODY + N_OBJECT + ITEMS[item].task] = 1;
  f.set(quirks, N_BODY + N_OBJECT + N_TASKS);
  return f;
}

/** Working space for one pass through the network. */
export interface Pass {
  hidden: Float64Array;
  mean: Float64Array;
}
export const newPass = (): Pass => ({ hidden: new Float64Array(H), mean: new Float64Array(N_ACTIONS) });
const scratch = newPass();

/**
 * One policy for every robot and task: a small neural network that turns what
 * is known about the body, object, task and station into four action means,
 * with a learned spread for exploration.
 */
export class Policy {
  constructor(
    readonly version: number,
    readonly weights: Float64Array,
    readonly logStd: Float64Array,
  ) {}

  /** Knows nothing: the output layer starts at zero, so every robot does the same thing for every task. */
  static initial(): Policy {
    const rng = new Rng(20260101);
    const w = new Float64Array(N_WEIGHTS);
    for (let i = 0; i < OUT; i++) w[i] = rng.normal() / Math.sqrt(N_FEATURES);
    return new Policy(1, w, new Float64Array(N_ACTIONS).fill(Math.log(LEARN.initialStd)));
  }

  /** Runs the network and leaves the layer values in `p`. */
  forward(f: Float64Array, p: Pass = scratch): Pass {
    const w = this.weights;
    let i = 0;
    for (let h = 0; h < H; h++) {
      let s = w[i++];
      for (let j = 0; j < N_FEATURES; j++) s += w[i++] * f[j];
      p.hidden[h] = Math.tanh(s);
    }
    for (let k = 0; k < N_ACTIONS; k++) {
      let s = w[i++];
      for (let h = 0; h < H; h++) s += w[i++] * p.hidden[h];
      p.mean[k] = s;
    }
    return p;
  }

  sample(f: Float64Array, rng: Rng): Float64Array {
    const { mean } = this.forward(f);
    return Float64Array.from(mean, (m, k) => m + Math.exp(this.logStd[k]) * rng.normal());
  }

  logProb(f: Float64Array, a: ArrayLike<number>, p: Pass = scratch): number {
    const { mean } = this.forward(f, p);
    let lp = 0;
    for (let k = 0; k < N_ACTIONS; k++) {
      const z = (a[k] - mean[k]) / Math.exp(this.logStd[k]);
      lp += -0.5 * z * z - this.logStd[k] - 0.9189385332046727;
    }
    return lp;
  }

  /** Adds `scale[k]` times the slope of each action mean to `grad`, for the pass in `p`. */
  backward(f: Float64Array, p: Pass, scale: ArrayLike<number>, grad: Float64Array): void {
    const w = this.weights;
    for (let k = 0; k < N_ACTIONS; k++) {
      const o = OUT + k * (H + 1);
      grad[o] += scale[k];
      for (let h = 0; h < H; h++) grad[o + 1 + h] += scale[k] * p.hidden[h];
    }
    for (let h = 0; h < H; h++) {
      let d = 0;
      for (let k = 0; k < N_ACTIONS; k++) d += scale[k] * w[OUT + k * (H + 1) + 1 + h];
      d *= 1 - p.hidden[h] * p.hidden[h];
      const o = h * (N_FEATURES + 1);
      grad[o] += d;
      for (let j = 0; j < N_FEATURES; j++) grad[o + 1 + j] += d * f[j];
    }
  }
}
