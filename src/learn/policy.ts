import { LEARN, N_ACTIONS, N_DISH, type DishType } from '../config';
import type { Rng } from '../sim/rng';

/** One-hot dish type, plus the station's two quirks separately for each dish type. */
export const N_FEATURES = N_DISH * 3;

export function featurize(type: DishType, quirks: readonly [number, number], out = new Float64Array(N_FEATURES)): Float64Array {
  out.fill(0);
  out[type] = 1;
  out[N_DISH + type * 2] = quirks[0];
  out[N_DISH + type * 2 + 1] = quirks[1];
  return out;
}

/** Gaussian policy: a linear map from features to four action means, with learned spread. */
export class Policy {
  constructor(
    readonly version: number,
    /** Row-major [action][feature]. */
    readonly weights: Float64Array,
    readonly logStd: Float64Array,
  ) {}

  /** Knows nothing about dish types: every action mean is zero. */
  static initial(): Policy {
    return new Policy(1, new Float64Array(N_ACTIONS * N_FEATURES), new Float64Array(N_ACTIONS).fill(Math.log(LEARN.initialStd)));
  }

  mean(f: ArrayLike<number>, k: number): number {
    let m = 0;
    for (let j = 0; j < N_FEATURES; j++) m += this.weights[k * N_FEATURES + j] * f[j];
    return m;
  }

  sample(f: ArrayLike<number>, rng: Rng): Float64Array {
    const a = new Float64Array(N_ACTIONS);
    for (let k = 0; k < N_ACTIONS; k++) a[k] = this.mean(f, k) + Math.exp(this.logStd[k]) * rng.normal();
    return a;
  }

  logProb(f: ArrayLike<number>, a: ArrayLike<number>): number {
    let lp = 0;
    for (let k = 0; k < N_ACTIONS; k++) {
      const z = (a[k] - this.mean(f, k)) / Math.exp(this.logStd[k]);
      lp += -0.5 * z * z - this.logStd[k] - 0.9189385332046727;
    }
    return lp;
  }
}
