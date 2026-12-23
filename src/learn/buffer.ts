import type { RobotKind, TaskId } from '../catalog';
import type { Outcome } from '../sim/outcome';

/** One attempt, exactly what a robot uploads. */
export interface Experience {
  kind: RobotKind;
  task: TaskId;
  item: number;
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
