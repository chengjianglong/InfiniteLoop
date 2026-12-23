import { N_ROBOTS, N_TASKS, TASKS, type RobotKind, type TaskId } from '../catalog';
import { CHAIN_TRIES, FLEET, LOOP, STEP, TIMING } from '../config';
import { ExperienceBuffer, type Experience } from '../learn/buffer';
import { featurize, Policy } from '../learn/policy';
import { Trainer } from '../learn/trainer';
import { rewardFor, workSeconds, sampleOutcome, stageOdds } from './outcome';
import { Rng } from './rng';
import { phaseDuration, type Phase, type Robot } from './robot';
import { createStation, kindAt, refill, type Station } from './station';

const RECENT = 20;

export interface Tally {
  attempts: number;
  successes: number;
}

/** Measured results for one five-minute cycle. */
export interface CycleStats extends Tally {
  cycle: number;
  byTask: Tally[];
  byKind: Tally[];
  /** Every robot type on every task: [kind][task]. */
  pairs: Tally[][];
  /** Long jobs that ended this cycle, by task. Successes were completed from first step to last. */
  jobs: Tally[];
}

export type LoopStage = 'collecting' | 'uploading' | 'training' | 'updating';

export interface FleetOptions {
  seed: number;
  /** Set false to run the control experiment: same loop, but the policy never changes. */
  learning?: boolean;
  /** 'universal' trains one policy on everyone's data. 'separate' gives each robot type its own policy and data. */
  sharing?: 'universal' | 'separate';
  /** Attempts for which this returns true are never used for training, to test what the policy can do unpractised. */
  holdOut?: (kind: RobotKind, task: TaskId) => boolean;
}

const tallies = (n: number): Tally[] => Array.from({ length: n }, () => ({ attempts: 0, successes: 0 }));

const emptyCycle = (cycle: number): CycleStats => ({
  cycle,
  attempts: 0,
  successes: 0,
  byTask: tallies(N_TASKS),
  byKind: tallies(N_ROBOTS),
  pairs: Array.from({ length: N_ROBOTS }, () => tallies(N_TASKS)),
  jobs: tallies(N_TASKS),
});

export class Fleet {
  readonly robots: Robot[] = [];
  readonly stations: Station[] = [];
  readonly buffer = new ExperienceBuffer();
  /** Newest trained policy. Robots pick it up as the update wave reaches them. */
  policy = Policy.initial();
  /** One per robot type when sharing is 'separate'; otherwise all the same policy. */
  private policies: Policy[];
  /** Finished cycles, oldest first. */
  history: CycleStats[] = [];
  current = emptyCycle(1);
  time = 0;
  totalAttempts = 0;

  private ticks = 0;
  private rng: Rng;
  private trainers: Trainer[];
  private learning: boolean;
  private uploaded: Experience[] | null = null;
  /** When the latest update wave set off, or -Infinity before the first. */
  private waveStart = -Infinity;

  private holdOut: NonNullable<FleetOptions['holdOut']>;

  constructor({ seed, learning = true, sharing = 'universal', holdOut = () => false }: FleetOptions) {
    this.rng = new Rng(seed);
    this.trainers = Array.from({ length: sharing === 'universal' ? 1 : N_ROBOTS }, (_, k) => new Trainer(new Rng((seed ^ 0x9e3779b9) + k)));
    this.policies = this.trainers.map(() => this.policy);
    this.holdOut = holdOut;
    this.learning = learning;
    for (let i = 0; i < FLEET.size; i++) {
      this.stations.push(createStation(i, this.rng));
      this.robots.push({
        id: i,
        kind: kindAt(this.stations[i].row, this.stations[i].col),
        policy: this.policy,
        phase: 'reach',
        elapsed: -this.rng.range(0, TIMING.stagger),
        duration: TIMING.reach,
        serial: 0,
        index: 0,
        tries: 0,
        jobs: 0,
        jobsDone: 0,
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
      if (this.learning) this.train(this.uploaded.filter((e) => !this.holdOut(e.kind, e.task)));
      this.uploaded = null;
      this.waveStart = this.time;
    }
  }

  private train(pool: Experience[]): void {
    this.policies = this.trainers.map((t, k) => t.train(this.policies[k], this.trainers.length === 1 ? pool : pool.filter((e) => e.kind === k)));
    this.policy = this.policies[0];
  }

  /** The newest policy for a robot type. */
  private newest(kind: RobotKind): Policy {
    return this.policies[this.policies.length === 1 ? 0 : kind];
  }

  private advance(r: Robot): void {
    const station = this.stations[r.id];
    const thing = station.things[r.index];
    r.elapsed -= r.duration;

    switch (r.phase) {
      case 'reach':
        this.beginAttempt(r, station);
        return this.enter(r, 'grasp');
      case 'grasp':
        if (r.attempt!.outcome === 'dropped') {
          thing.state = 'floor';
          this.finishAttempt(r);
          return this.enter(r, 'drop');
        }
        thing.state = 'held';
        return this.enter(r, 'carry');
      case 'carry':
        return this.enter(r, 'work', workSeconds(r.attempt!.action));
      case 'work':
        return this.enter(r, 'turn');
      case 'turn':
        return this.enter(r, 'place');
      case 'place': {
        const o = r.attempt!.outcome;
        thing.state = o === 'success' || o === 'dropped' ? 'done' : o;
        this.finishAttempt(r);
        return this.enter(r, 'return');
      }
      case 'drop':
        return this.enter(r, 'return');
      case 'return':
        if (TASKS[station.task].chain && r.recent.at(-1)!.outcome !== 'success') {
          if (++r.tries >= CHAIN_TRIES) {
            this.finishJob(r, station.task, false);
            return this.enter(r, 'close');
          }
          thing.state = 'waiting'; // a fresh one, for the second try
          return this.enter(r, 'reach');
        }
        r.tries = 0;
        r.index++;
        if (r.index < station.things.length) return this.enter(r, 'reach');
        if (TASKS[station.task].chain) this.finishJob(r, station.task, true);
        return this.enter(r, 'close');
      case 'close':
        return this.enter(r, 'reset');
      case 'reset':
        refill(station, this.rng);
        r.index = 0;
        r.tries = 0;
        return this.enter(r, 'open');
      case 'open':
        return this.enter(r, 'reach');
    }
  }

  private enter(r: Robot, phase: Phase, duration?: number): void {
    r.phase = phase;
    r.duration = duration ?? phaseDuration(phase as Exclude<Phase, 'work'>);
    r.serial++;
  }

  /** Chooses the action and decides how the attempt will play out. */
  private beginAttempt(r: Robot, station: Station): void {
    if (r.policy !== this.newest(r.kind) && this.waveHasReached(station)) r.policy = this.newest(r.kind);
    const { item } = station.things[r.index];
    const situation = { kind: r.kind, item, quirks: station.quirks };
    const features = featurize(r.kind, item, station.quirks);
    const action = r.policy.sample(features, this.rng);
    const outcome = sampleOutcome(stageOdds(situation, action), this.rng);
    r.attempt = {
      kind: r.kind,
      task: station.task,
      item,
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

  private finishJob(r: Robot, task: TaskId, done: boolean): void {
    const t = this.current.jobs[task];
    t.attempts++;
    r.jobs++;
    if (!done) return;
    t.successes++;
    r.jobsDone++;
  }

  /** Logs the finished attempt to the shared pool and the statistics. */
  private finishAttempt(r: Robot): void {
    const e = r.attempt!;
    r.attempt = null;
    this.buffer.add(e);
    const ok = e.outcome === 'success' ? 1 : 0;
    r.attempts++;
    r.successes += ok;
    r.recent.push({ item: e.item, outcome: e.outcome });
    if (r.recent.length > RECENT) r.recent.shift();
    this.totalAttempts++;
    for (const t of [this.current, this.current.byTask[e.task], this.current.byKind[e.kind], this.current.pairs[e.kind][e.task]]) {
      t.attempts++;
      t.successes += ok;
    }
  }
}
