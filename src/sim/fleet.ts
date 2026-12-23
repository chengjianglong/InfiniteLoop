import { FLEET, LOOP, N_DISH, STEP, TIMING, type DishType } from '../config';
import { ExperienceBuffer, type Experience } from '../learn/buffer';
import { featurize, Policy } from '../learn/policy';
import { Trainer } from '../learn/trainer';
import { rewardFor, rinseSeconds, sampleOutcome, stageOdds } from './outcome';
import { Rng } from './rng';
import { phaseDuration, type Phase, type Robot } from './robot';
import { createStation, refill, type Station } from './station';

const RECENT = 20;

/** Measured results for one five-minute cycle. */
export interface CycleStats {
  cycle: number;
  attempts: number;
  successes: number;
  byType: { attempts: number; successes: number }[];
}

export type LoopStage = 'collecting' | 'uploading' | 'training' | 'updating';

export interface FleetOptions {
  seed: number;
  /** Set false to run the control experiment: same loop, but the policy never changes. */
  learning?: boolean;
}

const emptyCycle = (cycle: number): CycleStats => ({
  cycle,
  attempts: 0,
  successes: 0,
  byType: Array.from({ length: N_DISH }, () => ({ attempts: 0, successes: 0 })),
});

export class Fleet {
  readonly robots: Robot[] = [];
  readonly stations: Station[] = [];
  readonly buffer = new ExperienceBuffer();
  /** Newest trained policy. Robots pick it up as the update wave reaches them. */
  policy = Policy.initial();
  /** Finished cycles, oldest first. */
  history: CycleStats[] = [];
  current = emptyCycle(1);
  time = 0;
  totalAttempts = 0;

  private ticks = 0;
  private rng: Rng;
  private trainer: Trainer;
  private learning: boolean;
  private uploaded: Experience[] | null = null;
  /** When the latest update wave set off, or -Infinity before the first. */
  private waveStart = -Infinity;

  constructor({ seed, learning = true }: FleetOptions) {
    this.rng = new Rng(seed);
    this.trainer = new Trainer(new Rng(seed ^ 0x9e3779b9));
    this.learning = learning;
    for (let i = 0; i < FLEET.size; i++) {
      this.stations.push(createStation(i, this.rng));
      this.robots.push({
        id: i,
        policyId: 0,
        black: this.rng.next() < FLEET.blackShare,
        policy: this.policy,
        phase: 'reach',
        elapsed: -this.rng.range(0, TIMING.stagger),
        duration: TIMING.reach,
        serial: 0,
        dishIndex: 0,
        attempt: null,
        recent: [],
        attempts: 0,
        successes: 0,
      });
    }
  }

  /** Seconds until the next five-minute mark. */
  get countdown(): number {
    return LOOP.cycle - (this.time % LOOP.cycle);
  }

  get stage(): LoopStage {
    if (this.time < LOOP.cycle) return 'collecting';
    const t = this.time % LOOP.cycle;
    if (t < LOOP.upload) return 'uploading';
    if (t < LOOP.upload + LOOP.train) return 'training';
    if (t < LOOP.upload + LOOP.train + LOOP.wave) return 'updating';
    return 'collecting';
  }

  /** How far the update wave has crossed the floor: 0 to 1, or null when idle. */
  get waveProgress(): number | null {
    const p = (this.time - this.waveStart) / LOOP.wave;
    return p >= 0 && p <= 1 ? p : null;
  }

  step(): void {
    this.ticks++;
    this.time = this.ticks * STEP;
    this.runLoop();
    for (const r of this.robots) {
      r.elapsed += STEP;
      while (r.elapsed >= r.duration) this.advance(r);
    }
  }

  /** The five-minute cycle. Robots keep working throughout. */
  private runLoop(): void {
    const perCycle = Math.round(LOOP.cycle / STEP);
    if (this.ticks < perCycle) return;
    const t = this.ticks % perCycle;
    if (t === 0) {
      this.uploaded = this.buffer.drain();
      this.history.push(this.current);
      this.current = emptyCycle(this.current.cycle + 1);
    } else if (t === Math.round((LOOP.upload + LOOP.train) / STEP) && this.uploaded) {
      if (this.learning) this.policy = this.trainer.train(this.policy, this.uploaded);
      this.uploaded = null;
      this.waveStart = this.time;
    }
  }

  private advance(r: Robot): void {
    const station = this.stations[r.id];
    const dish = station.dishes[r.dishIndex];
    r.elapsed -= r.duration;

    switch (r.phase) {
      case 'reach':
        this.beginAttempt(r, station);
        return this.enter(r, 'grasp');
      case 'grasp':
        if (r.attempt!.outcome === 'dropped') {
          dish.state = 'floor';
          this.finishAttempt(r);
          return this.enter(r, 'drop');
        }
        dish.state = 'held';
        return this.enter(r, 'carry');
      case 'carry':
        return this.enter(r, 'rinse', rinseSeconds(r.attempt!.action));
      case 'rinse':
        return this.enter(r, 'turn');
      case 'turn':
        return this.enter(r, 'place');
      case 'place': {
        const o = r.attempt!.outcome;
        dish.state = o === 'dirty' ? 'dirty' : o === 'askew' ? 'askew' : 'racked';
        this.finishAttempt(r);
        return this.enter(r, 'return');
      }
      case 'drop':
        return this.enter(r, 'return');
      case 'return':
        r.dishIndex++;
        return this.enter(r, r.dishIndex < station.dishes.length ? 'reach' : 'close');
      case 'close':
        return this.enter(r, 'reset');
      case 'reset':
        refill(station, this.rng);
        r.dishIndex = 0;
        return this.enter(r, 'open');
      case 'open':
        return this.enter(r, 'reach');
    }
  }

  private enter(r: Robot, phase: Phase, duration?: number): void {
    r.phase = phase;
    r.duration = duration ?? phaseDuration(phase as Exclude<Phase, 'rinse'>);
    r.serial++;
  }

  /** Chooses the action and decides how the attempt will play out. */
  private beginAttempt(r: Robot, station: Station): void {
    if (r.policy !== this.policy && this.waveHasReached(station)) r.policy = this.policy;
    const type: DishType = station.dishes[r.dishIndex].type;
    const features = featurize(type, station.quirks);
    const action = r.policy.sample(features, this.rng);
    const outcome = sampleOutcome(stageOdds(type, station.quirks, action), this.rng);
    r.attempt = {
      type,
      features,
      action,
      logProb: r.policy.logProb(features, action),
      reward: rewardFor(outcome, action),
      outcome,
      policyVersion: r.policy.version,
    };
  }

  private waveHasReached(s: Station): boolean {
    return (this.time - this.waveStart) / LOOP.wave >= s.row / FLEET.rows;
  }

  /** Logs the finished attempt to the shared pool and the statistics. */
  private finishAttempt(r: Robot): void {
    const e = r.attempt!;
    r.attempt = null;
    this.buffer.add(e);
    const ok = e.outcome === 'success' ? 1 : 0;
    r.attempts++;
    r.successes += ok;
    r.recent.push({ type: e.type, outcome: e.outcome });
    if (r.recent.length > RECENT) r.recent.shift();
    this.totalAttempts++;
    this.current.attempts++;
    this.current.successes += ok;
    this.current.byType[e.type].attempts++;
    this.current.byType[e.type].successes += ok;
  }
}
