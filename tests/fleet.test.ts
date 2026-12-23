import { describe, expect, it } from 'vitest';
import { FLEET, LOOP, SPEEDS, STEP } from '../src/config';
import { Clock } from '../src/sim/clock';
import { Fleet } from '../src/sim/fleet';
import { NEXT } from '../src/sim/robot';

const run = (f: Fleet, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) f.step();
};

describe('fleet', () => {
  it('has exactly 400 robots, one per station', () => {
    const f = new Fleet({ seed: 1 });
    expect(FLEET.columns * FLEET.rows).toBe(FLEET.size);
    expect(f.robots).toHaveLength(400);
    expect(new Set(f.stations.map((s) => `${s.x},${s.z}`)).size).toBe(400);
  });

  it('only makes legal phase changes, and holds a dish only while handling one', () => {
    const f = new Fleet({ seed: 2 });
    const seen = new Set<string>();
    const last = f.robots.map((r) => ({ phase: r.phase, serial: r.serial }));
    for (let i = 0; i < 400 / STEP; i++) {
      f.step();
      for (const r of f.robots) {
        const p = last[r.id];
        if (r.serial !== p.serial) {
          if (r.serial !== p.serial + 1 || !NEXT[p.phase].includes(r.phase)) {
            throw new Error(`robot ${r.id}: ${p.phase} -> ${r.phase}`);
          }
          seen.add(`${p.phase}>${r.phase}`);
          p.phase = r.phase;
          p.serial = r.serial;
        }
        const held = f.stations[r.id].dishes.filter((d) => d.state === 'held').length;
        const handling = ['carry', 'rinse', 'turn', 'place'].includes(r.phase);
        if (held !== (handling ? 1 : 0)) throw new Error(`robot ${r.id} holds ${held} in ${r.phase}`);
      }
    }
    // Every legal transition was actually exercised.
    expect(seen.size).toBe(Object.values(NEXT).flat().length);
  });

  it('repeats exactly for the same seed and differs for another', () => {
    const digest = (seed: number) => {
      const f = new Fleet({ seed });
      run(f, LOOP.cycle * 2 + 60);
      return JSON.stringify([f.history, f.current, [...f.policy.weights]]);
    };
    expect(digest(7)).toBe(digest(7));
    expect(digest(7)).not.toBe(digest(8));
  });

  it('counts each attempt once', () => {
    const f = new Fleet({ seed: 3 });
    run(f, LOOP.cycle * 2);
    const sum = f.history.reduce((a, c) => a + c.attempts, 0) + f.current.attempts;
    expect(sum).toBe(f.totalAttempts);
    expect(f.robots.reduce((a, r) => a + r.attempts, 0)).toBe(f.totalAttempts);
  });

  it('sends the new policy to every robot', () => {
    const f = new Fleet({ seed: 4 });
    run(f, LOOP.cycle + 20);
    expect(f.robots.every((r) => r.policy.version === 1)).toBe(true);
    run(f, LOOP.cycle - 30);
    expect(f.robots.every((r) => r.policy.version === 2)).toBe(true);
  });
});

describe('clock', () => {
  it.each(SPEEDS)('advances %ix real time', (speed) => {
    const c = new Clock(speed);
    let steps = 0;
    for (let i = 0; i < 600; i++) steps += c.advance(1 / 60);
    expect(Math.abs(steps * STEP - 10 * speed)).toBeLessThanOrEqual(STEP * 1.01);
  });
});
