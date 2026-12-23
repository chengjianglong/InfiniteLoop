import { LOOP } from '../config';
import type { Fleet, LoopStage } from '../sim/fleet';
import { el } from './dom';

const STAGES: { id: LoopStage; name: string; from: number; to: number }[] = [
  { id: 'uploading', name: 'Upload', from: 0, to: LOOP.upload },
  { id: 'training', name: 'Train', from: LOOP.upload, to: LOOP.upload + LOOP.train },
  { id: 'updating', name: 'Update', from: LOOP.upload + LOOP.train, to: LOOP.upload + LOOP.train + LOOP.wave },
  { id: 'collecting', name: 'Collect', from: LOOP.upload + LOOP.train + LOOP.wave, to: LOOP.cycle },
];

/** Where the fleet is in the five-minute learning loop. */
export class LoopPanel {
  readonly root: HTMLElement;
  private steps = new Map<LoopStage, { node: HTMLElement; fill: HTMLElement }>();
  private next = el('b');
  private note = el('p', { class: 'note' });

  constructor() {
    const list = el('ol', { class: 'steps' }, STAGES.map(({ id, name }) => {
      const fill = el('i');
      const node = el('li', {}, [el('div', { class: 'track' }, [fill]), el('span', { text: name })]);
      this.steps.set(id, { node, fill });
      return node;
    }));
    this.root = el('section', { class: 'block', 'aria-label': 'Learning loop' }, [
      el('header', {}, [el('h2', { text: 'Learning loop' }), el('p', { class: 'aside' }, [el('span', { text: 'Next upload in ' }), this.next])]),
      list, this.note,
    ]);
  }

  update(f: Fleet): void {
    const t = Math.ceil(f.countdown);
    this.next.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    // The first cycle has nothing to upload yet, so its whole length is spent collecting.
    const first = f.history.length === 0;
    const now = LOOP.cycle - f.countdown;
    for (const s of STAGES) {
      const from = first && s.id === 'collecting' ? 0 : s.from;
      const done = first && s.id !== 'collecting' ? 0 : (now - from) / (s.to - from);
      const step = this.steps.get(s.id)!;
      step.fill.style.transform = `scaleX(${Math.min(1, Math.max(0, done))})`;
      if (s.id === f.stage) step.node.setAttribute('aria-current', 'step');
      else step.node.removeAttribute('aria-current');
    }
    this.note.textContent = this.describe(f);
  }

  private describe(f: Fleet): string {
    const n = (x: number) => x.toLocaleString('en');
    const last = f.history.at(-1);
    switch (f.stage) {
      case 'uploading': return `Pooling ${n(last?.attempts ?? 0)} attempts from the fleet`;
      case 'training': return `Training one policy on ${n(last?.attempts ?? 0)} attempts`;
      case 'updating': return `${f.robots.filter((r) => r.policy.version === f.policy.version).length} of ${f.robots.length} robots on policy v${f.policy.version}`;
      case 'collecting': return `${n(f.current.attempts)} attempts recorded this cycle`;
    }
  }
}
