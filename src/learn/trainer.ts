import { N_ROBOTS, N_TASKS } from '../catalog';
import { LEARN, N_ACTIONS } from '../config';
import type { Rng } from '../sim/rng';
import type { Experience } from './buffer';
import { N_WEIGHTS, newPass, Policy } from './policy';

const N_PARAMS = N_WEIGHTS + N_ACTIONS;

/**
 * PPO-style update: policy gradient on (reward - baseline), with the
 * probability ratio clipped so one noisy batch cannot move the fleet far.
 * It sees only uploaded experience, never the outcome model's ideal values.
 */
export class Trainer {
  private m = new Float64Array(N_PARAMS);
  private v = new Float64Array(N_PARAMS);
  private t = 0;

  constructor(private rng: Rng) {}

  train(policy: Policy, batch: Experience[]): Policy {
    const version = policy.version + 1;
    const n = batch.length;
    if (n < 2) return new Policy(version, policy.weights.slice(), policy.logStd.slice());

    const adv = advantages(batch);
    const next = new Policy(version, policy.weights.slice(), policy.logStd.slice());
    const order = Uint32Array.from({ length: n }, (_, i) => i);
    const grad = new Float64Array(N_PARAMS);

    // As exploration narrows, the same change to an action matters more, so steps shrink with it.
    const spread = Math.exp(policy.logStd.reduce((a, b) => a + b, 0) / N_ACTIONS);
    const rate = LEARN.learningRate * Math.min(1, spread / LEARN.initialStd);

    update: for (let epoch = 0; epoch < LEARN.epochs; epoch++) {
      for (let i = n - 1; i > 0; i--) {
        const j = this.rng.int(i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
      for (let start = 0; start < n; start += LEARN.minibatch) {
        const end = Math.min(n, start + LEARN.minibatch);
        grad.fill(0);
        let shift = 0;
        for (let i = start; i < end; i++) shift += accumulate(next, batch[order[i]], adv[order[i]], grad);
        if (shift / (end - start) > LEARN.maxShift) break update;
        this.step(next, grad, end - start, rate);
      }
    }

    for (let k = 0; k < N_ACTIONS; k++) {
      const lo = Math.max(Math.log(LEARN.minStd), policy.logStd[k] - LEARN.maxLogStdStep);
      const hi = policy.logStd[k] + LEARN.maxLogStdStep;
      next.logStd[k] = Math.min(hi, Math.max(lo, next.logStd[k]));
    }
    return next;
  }

  /** One Adam ascent step. */
  private step(p: Policy, grad: Float64Array, count: number, rate: number): void {
    this.t++;
    let length = 0;
    for (const g of grad) length += (g / count) ** 2;
    const shrink = Math.min(1, LEARN.maxGrad / (Math.sqrt(length) + 1e-9)) / count;
    const c1 = 1 - 0.9 ** this.t;
    const c2 = 1 - 0.999 ** this.t;
    const nW = p.weights.length;
    for (let i = 0; i < N_PARAMS; i++) {
      const g = grad[i] * shrink;
      this.m[i] = 0.9 * this.m[i] + 0.1 * g;
      this.v[i] = 0.999 * this.v[i] + 0.001 * g * g;
      const d = (rate * (this.m[i] / c1)) / (Math.sqrt(this.v[i] / c2) + 1e-8);
      if (i < nW) p.weights[i] += d;
      else p.logStd[i - nW] += d;
    }
  }
}

/** Reward minus the average for that robot type on that task, scaled to unit spread. */
function advantages(batch: Experience[]): Float64Array {
  const sum = new Float64Array(N_ROBOTS * N_TASKS);
  const cnt = new Float64Array(N_ROBOTS * N_TASKS);
  const group = (e: Experience) => e.kind * N_TASKS + e.task;
  for (const e of batch) {
    sum[group(e)] += e.reward;
    cnt[group(e)]++;
  }
  const adv = Float64Array.from(batch, (e) => e.reward - sum[group(e)] / cnt[group(e)]);
  let sq = 0;
  for (const a of adv) sq += a * a;
  const std = Math.sqrt(sq / adv.length) + 1e-6;
  return adv.map((a) => a / std);
}

const pass = newPass();
const scale = new Float64Array(N_ACTIONS);

/** Adds one attempt's gradient and returns how far the policy has shifted on it. */
function accumulate(p: Policy, e: Experience, adv: number, grad: Float64Array): number {
  const logRatio = p.logProb(e.features, e.action, pass) - e.logProb;
  const ratio = Math.exp(Math.min(5, logRatio));
  const shift = ratio - 1 - logRatio;
  if (adv > 0 ? ratio > 1 + LEARN.clip : ratio < 1 - LEARN.clip) return shift;
  const w = adv * ratio;
  for (let k = 0; k < N_ACTIONS; k++) {
    const std = Math.exp(p.logStd[k]);
    const z = (e.action[k] - pass.mean[k]) / std;
    scale[k] = (w * z) / std;
    grad[N_WEIGHTS + k] += w * (z * z - 1);
  }
  p.backward(e.features, pass, scale, grad);
  return shift;
}
