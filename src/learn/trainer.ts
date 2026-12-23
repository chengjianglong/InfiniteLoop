import { LEARN, N_ACTIONS, N_DISH } from '../config';
import type { Rng } from '../sim/rng';
import type { Experience } from './buffer';
import { N_FEATURES, Policy } from './policy';

const N_PARAMS = N_ACTIONS * N_FEATURES + N_ACTIONS;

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

    for (let epoch = 0; epoch < LEARN.epochs; epoch++) {
      for (let i = n - 1; i > 0; i--) {
        const j = this.rng.int(i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
      for (let start = 0; start < n; start += LEARN.minibatch) {
        const end = Math.min(n, start + LEARN.minibatch);
        grad.fill(0);
        for (let i = start; i < end; i++) accumulate(next, batch[order[i]], adv[order[i]], grad);
        this.step(next, grad, end - start);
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
  private step(p: Policy, grad: Float64Array, count: number): void {
    this.t++;
    const c1 = 1 - 0.9 ** this.t;
    const c2 = 1 - 0.999 ** this.t;
    const nW = p.weights.length;
    for (let i = 0; i < N_PARAMS; i++) {
      const g = grad[i] / count;
      this.m[i] = 0.9 * this.m[i] + 0.1 * g;
      this.v[i] = 0.999 * this.v[i] + 0.001 * g * g;
      const d = (LEARN.learningRate * (this.m[i] / c1)) / (Math.sqrt(this.v[i] / c2) + 1e-8);
      if (i < nW) p.weights[i] += d;
      else p.logStd[i - nW] += d;
    }
  }
}

/** Reward minus the average for that dish type, scaled to unit spread. */
function advantages(batch: Experience[]): Float64Array {
  const sum = new Float64Array(N_DISH);
  const cnt = new Float64Array(N_DISH);
  for (const e of batch) {
    sum[e.type] += e.reward;
    cnt[e.type]++;
  }
  const adv = Float64Array.from(batch, (e) => e.reward - sum[e.type] / cnt[e.type]);
  let sq = 0;
  for (const a of adv) sq += a * a;
  const std = Math.sqrt(sq / adv.length) + 1e-6;
  return adv.map((a) => a / std);
}

function accumulate(p: Policy, e: Experience, adv: number, grad: Float64Array): void {
  const ratio = Math.exp(p.logProb(e.features, e.action) - e.logProb);
  if (adv > 0 ? ratio > 1 + LEARN.clip : ratio < 1 - LEARN.clip) return;
  const w = adv * ratio;
  for (let k = 0; k < N_ACTIONS; k++) {
    const std = Math.exp(p.logStd[k]);
    const z = (e.action[k] - p.mean(e.features, k)) / std;
    for (let j = 0; j < N_FEATURES; j++) grad[k * N_FEATURES + j] += (w * z * e.features[j]) / std;
    grad[p.weights.length + k] += w * (z * z - 1);
  }
}
