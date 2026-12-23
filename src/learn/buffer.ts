import type { DishType } from '../config';
import type { Outcome } from '../sim/outcome';

/** One dish attempt, exactly what a robot uploads. */
export interface Experience {
  type: DishType;
  features: Float64Array;
  action: Float64Array;
  logProb: number;
  reward: number;
  outcome: Outcome;
  policyVersion: number;
}

/** The shared pool every robot writes to. */
export class ExperienceBuffer {
  private items: Experience[] = [];

  get size(): number {
    return this.items.length;
  }

  add(e: Experience): void {
    this.items.push(e);
  }

  /** Hands over everything collected so far and starts an empty pool. */
  drain(): Experience[] {
    const out = this.items;
    this.items = [];
    return out;
  }
}
