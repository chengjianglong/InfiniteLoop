import { STEP } from '../config';

/** Turns real frame time into whole fixed steps. */
export class Clock {
  speed: number;
  /** Simulated seconds left over after the last whole step; used to smooth rendering. */
  remainder = 0;

  constructor(speed: number) {
    this.speed = speed;
  }

  /** Returns how many steps to run for this frame. Long stalls are dropped, not replayed. */
  advance(realSeconds: number): number {
    this.remainder += Math.min(realSeconds, 0.1) * this.speed;
    const steps = Math.floor(this.remainder / STEP + 1e-9);
    this.remainder = Math.max(0, this.remainder - steps * STEP);
    return steps;
  }
}
