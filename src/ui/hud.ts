import markUrl from '../assets/logo-mark.png';
import wordUrl from '../assets/logo-word.png';
import { DEFAULT_SPEED, LOOP, SPEEDS } from '../config';
import type { Preset } from '../scene/cameras';
import { SUCCESS_RAMP, VERSION_COLORS, type ColorMode } from '../scene/robots';
import type { Fleet, LoopStage } from '../sim/fleet';
import { el, pct } from './dom';

export interface HudActions {
  speed(s: number): void;
  camera(p: Preset): void;
  color(m: ColorMode): void;
  reset(): void;
}

const STAGE: Record<LoopStage, string> = {
  collecting: 'Collecting experience',
  uploading: 'Uploading experience',
  training: 'Training new policy',
  updating: 'Updating robots',
};

/** Top figures and the control bar. */
export class Hud {
  readonly top: HTMLElement;
  readonly bar: HTMLElement;
  readonly about: HTMLDialogElement;
  private stats: Record<string, HTMLElement> = {};
  private stage = el('span', { class: 'stage' });
  private fill = el('i');
  private speedButtons = new Map<number, HTMLButtonElement>();
  private legend = el('div', { class: 'scale', hidden: '' });

  constructor(private act: HudActions) {
    const stat = (key: string, label: string) => {
      const v = el('b', { text: '–' });
      this.stats[key] = v;
      return el('div', { class: 'stat' }, [v, el('span', { text: label })]);
    };
    this.about = aboutDialog();
    const about = el('button', { class: 'link', type: 'button', text: 'About' });
    about.onclick = () => this.about.showModal();

    this.top = el('header', { class: 'panel top' }, [
      el('div', { class: 'brand' }, [el('h1', {}, [el('img', { src: markUrl, alt: '' }), el('img', { src: wordUrl, alt: 'InfiniteLoop' })]), about]),
      stat('rate', 'success this cycle'),
      stat('version', 'newest policy'),
      stat('dishes', 'dishes attempted'),
      el('div', { class: 'stat loop' }, [(this.stats.next = el('b', { text: '5:00' })), this.stage, el('div', { class: 'progress' }, [this.fill])]),
    ]);

    const group = <T extends string | number>(label: string, items: [T, string][], pick: (v: T) => void, active?: T) => {
      const buttons = new Map<T, HTMLButtonElement>();
      const press = (v: T) => {
        for (const [k, b] of buttons) b.setAttribute('aria-pressed', String(k === v));
      };
      for (const [v, name] of items) {
        const b = el('button', { type: 'button', text: name, 'aria-pressed': String(v === active) });
        b.onclick = () => {
          if (active !== undefined) press(v);
          pick(v);
        };
        buttons.set(v, b);
      }
      return { node: el('div', { class: 'group', role: 'group', 'aria-label': label }, [el('span', { text: label }), ...buttons.values()]), buttons };
    };

    const speed = group<number>('Speed', SPEEDS.map((s) => [s, s === 0 ? 'Pause' : `${s}×`]), (s) => act.speed(s), DEFAULT_SPEED);
    this.speedButtons = speed.buttons;
    const camera = group<Preset>('View', [['wide', 'Hall'], ['rows', 'Rows'], ['aisle', 'Aisle'], ['station', 'Station']], (p) => act.camera(p));
    const color = group<ColorMode>('Colour by', [['none', 'None'], ['success', 'Success'], ['version', 'Policy']], (m) => {
      this.showScale(m);
      act.color(m);
    }, 'none');
    const reset = el('button', { type: 'button', text: 'Restart' });
    reset.onclick = () => act.reset();
    this.bar = el('div', { class: 'dock' }, [this.legend, el('nav', { class: 'panel bar', 'aria-label': 'Controls' }, [speed.node, camera.node, color.node, reset])]);
  }

  setSpeed(s: number): void {
    for (const [k, b] of this.speedButtons) b.setAttribute('aria-pressed', String(k === s));
    this.act.speed(s);
  }

  update(f: Fleet): void {
    // Drops finish sooner than full washes, so early figures read low until enough dishes are in. Show the last full cycle until then.
    const c = f.current.attempts >= 1000 || f.history.length === 0 ? f.current : f.history[f.history.length - 1];
    this.stats.rate.textContent = c.attempts < 1000 ? '–' : pct(c.successes / c.attempts);
    this.stats.version.textContent = `v${f.policy.version}`;
    this.stats.dishes.textContent = f.totalAttempts.toLocaleString('en');
    const t = Math.ceil(f.countdown);
    this.stats.next.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    this.stage.textContent = STAGE[f.stage];
    this.fill.style.width = `${(1 - f.countdown / LOOP.cycle) * 100}%`;
  }

  private showScale(m: ColorMode): void {
    this.legend.hidden = m === 'none';
    if (m === 'success') {
      this.legend.replaceChildren(el('span', { text: 'Last 20 dishes: 0%' }), el('i', { class: 'ramp', style: `background:linear-gradient(90deg,${SUCCESS_RAMP.join()})` }), el('span', { text: '100% success' }));
    } else if (m === 'version') {
      this.legend.replaceChildren(
        el('i', { style: `background:${VERSION_COLORS.newest}` }), el('span', { text: 'Newest policy' }),
        el('i', { style: `background:${VERSION_COLORS.older}` }), el('span', { text: 'Waiting for update' }));
    }
  }
}

function aboutDialog(): HTMLDialogElement {
  const close = el('button', { type: 'button', text: 'Close' });
  const p = (text: string) => el('p', { text });
  const d = el('dialog', { class: 'panel about', 'aria-label': 'About this simulation' }, [
    el('h2', { text: 'About this simulation' }),
    p('400 simulated robots wash dishes and load dishwashers. Every 5 simulated minutes their successes and failures are pooled, one shared policy is retrained on them, and the update spreads back across the floor. It is inspired by Figure’s The Loop and is not affiliated with Figure.'),
    el('h3', { text: 'What is real' }),
    p('The learning. The policy starts out treating every dish the same and improves only from the rewards robots report. The success curve is measured, not scripted, so it differs slightly from run to run.'),
    el('h3', { text: 'What is simplified' }),
    p('Contact physics. Each dish type has a hidden best grip force, grasp offset, rinse time and placement angle. The closer a robot gets, the likelier it succeeds. The body movement you see is animation that acts out the result.'),
    el('h3', { text: 'What is assumed' }),
    p('Figure has published the 400 robots, the dishwashing task and the 5-minute cycle. The floor grid, dish mix, step timings, rewards, failure types, upload and training times, and how a station resets are choices made here. These learning speeds say nothing about the real robots.'),
    close,
  ]);
  close.onclick = () => d.close();
  d.addEventListener('click', (e) => e.target === d && d.close());
  return d;
}
