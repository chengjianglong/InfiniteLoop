import markUrl from '../assets/logo-mark.png';
import wordUrl from '../assets/logo-word.png';
import { DEFAULT_SPEED, SPEEDS } from '../config';
import type { Preset } from '../scene/cameras';
import { SUCCESS_RAMP, VERSION_COLORS, type ColorMode } from '../scene/robots';
import type { Fleet } from '../sim/fleet';
import { el, pct } from './dom';
import { icon } from './icons';

export interface HudActions {
  speed(s: number): void;
  camera(p: Preset): void;
  color(m: ColorMode): void;
  reset(): void;
  /** Shows or hides the side panel; returns whether it is now shown. */
  panel(): boolean;
}

/** A row of joined buttons where one is active. */
function segmented<T extends string | number>(label: string, items: [T, string][], pick: (v: T) => void) {
  const buttons = new Map<T, HTMLButtonElement>();
  for (const [v, name] of items) {
    const b = el('button', { type: 'button', text: name, 'aria-pressed': 'false' });
    b.onclick = () => pick(v);
    buttons.set(v, b);
  }
  return {
    node: el('div', { class: 'segmented', role: 'group', 'aria-label': label }, [...buttons.values()]),
    set: (active: T | null) => {
      for (const [k, b] of buttons) b.setAttribute('aria-pressed', String(k === active));
    },
  };
}

/** Top bar, headline figures and the controls over the 3D view. */
export class Hud {
  readonly top: HTMLElement;
  readonly tools: HTMLElement;
  readonly summary: HTMLElement;
  readonly about: HTMLDialogElement;
  private rate = el('b', { class: 'headline', text: '–' });
  private change = el('p', { class: 'note' });
  private version = el('dd');
  private attempts = el('dd');
  private elapsed = el('span', { class: 'elapsed', title: 'Simulated time' });
  private toggle = el('button', { type: 'button', class: 'play' });
  private panelButton = el('button', { type: 'button', class: 'quiet square' }, [icon('panel')]);
  private legend = el('div', { class: 'scale', hidden: '' });
  private speeds;
  private views;
  private speed = DEFAULT_SPEED;
  private resume = DEFAULT_SPEED;

  constructor(private act: HudActions) {
    this.about = aboutDialog();
    const about = el('button', { type: 'button', class: 'quiet', title: 'About this simulation' }, [icon('info'), el('span', { text: 'About' })]);
    about.onclick = () => this.about.showModal();
    const reset = el('button', { type: 'button', class: 'quiet', title: 'Start again with untrained robots' }, [icon('restart'), el('span', { text: 'Restart' })]);
    reset.onclick = () => act.reset();

    this.panelButton.onclick = () => this.togglePanel();
    this.labelPanel(true);
    this.toggle.onclick = () => this.togglePause();
    this.speeds = segmented<number>('Speed', SPEEDS.filter((s) => s > 0).map((s) => [s, `${s}×`]), (s) => this.setSpeed(s));
    this.top = el('header', { class: 'topbar' }, [
      el('h1', {}, [el('img', { src: markUrl, alt: '' }), el('img', { src: wordUrl, alt: 'InfiniteLoop' })]),
      el('div', { class: 'playback', role: 'group', 'aria-label': 'Playback' }, [this.toggle, this.speeds.node, this.elapsed]),
      el('div', { class: 'actions' }, [reset, about, this.panelButton]),
    ]);

    this.views = segmented<Preset>('Camera view', [['wide', 'Hall'], ['rows', 'Rows'], ['aisle', 'Aisle'], ['station', 'Station']], (p) => act.camera(p));
    const colors = segmented<ColorMode>('Colour robots by', [['none', 'None'], ['success', 'Success'], ['version', 'Policy']], (m) => {
      colors.set(m);
      this.showScale(m);
      act.color(m);
    });
    colors.set('none');
    this.tools = el('div', { class: 'tools' }, [
      el('div', { class: 'tool' }, [el('span', { text: 'View' }), this.views.node]),
      el('div', { class: 'tool' }, [el('span', { text: 'Colour by' }), colors.node, this.legend]),
    ]);

    this.summary = el('section', { class: 'block summary', 'aria-label': 'Fleet summary' }, [
      el('div', {}, [el('h2', { text: 'Success this cycle' }), this.rate, this.change]),
      el('dl', {}, [
        el('div', {}, [el('dt', { text: 'Policy' }), this.version]),
        el('div', {}, [el('dt', { text: 'Attempts' }), this.attempts]),
      ]),
    ]);
    this.setSpeed(DEFAULT_SPEED);
  }

  setSpeed(s: number): void {
    if (s > 0) this.resume = s;
    this.speed = s;
    // While paused, the speed that will resume stays marked.
    this.speeds.set(this.resume);
    this.toggle.replaceChildren(icon(s > 0 ? 'pause' : 'play'));
    this.toggle.setAttribute('aria-label', s > 0 ? 'Pause' : 'Play');
    this.toggle.title = s > 0 ? 'Pause (Space)' : 'Play (Space)';
    this.act.speed(s);
  }

  togglePause(): void {
    this.setSpeed(this.speed > 0 ? 0 : this.resume);
  }

  togglePanel(): void {
    this.labelPanel(this.act.panel());
  }

  private labelPanel(shown: boolean): void {
    this.panelButton.setAttribute('aria-label', 'Data panel');
    this.panelButton.setAttribute('aria-pressed', String(shown));
    this.panelButton.title = shown ? 'Hide data panel (H)' : 'Show data panel (H)';
  }

  /** Marks the current camera preset, or none once the camera has been moved by hand. */
  setView(p: Preset | null): void {
    this.views.set(p);
  }

  update(f: Fleet): void {
    // Drops finish sooner than full attempts, so early figures read low until enough are in. Show the last full cycle until then.
    const c = f.current.attempts >= 1000 || f.history.length === 0 ? f.current : f.history[f.history.length - 1];
    const rate = c.attempts < 1000 ? null : c.successes / c.attempts;
    this.rate.textContent = rate === null ? '–' : pct(rate);
    const first = f.history[0];
    if (rate === null) this.change.textContent = 'Measuring the first attempts';
    else if (!first) this.change.textContent = 'Untrained robots';
    else {
      const points = Math.round(rate * 100) - Math.round((first.successes / first.attempts) * 100);
      this.change.textContent = `${points < 0 ? '−' : '+'}${Math.abs(points)} points since cycle 1`;
    }
    this.version.textContent = `v${f.policy.version}`;
    this.attempts.textContent = f.totalAttempts.toLocaleString('en');
    const t = Math.floor(f.time);
    const two = (x: number) => String(x).padStart(2, '0');
    this.elapsed.textContent = `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
  }

  private showScale(m: ColorMode): void {
    this.legend.hidden = m === 'none';
    if (m === 'success') {
      this.legend.replaceChildren(el('span', { text: '0%' }), el('i', { class: 'ramp', style: `background:linear-gradient(90deg,${SUCCESS_RAMP.join()})` }), el('span', { text: '100% of last 20' }));
    } else if (m === 'version') {
      this.legend.replaceChildren(
        el('i', { style: `background:${VERSION_COLORS.newest}` }), el('span', { text: 'Newest' }),
        el('i', { style: `background:${VERSION_COLORS.older}` }), el('span', { text: 'Waiting for update' }));
    }
  }
}

function aboutDialog(): HTMLDialogElement {
  const close = el('button', { type: 'button', class: 'primary', text: 'Close' });
  const p = (text: string) => el('p', { text });
  const d = el('dialog', { class: 'about', 'aria-label': 'About this simulation' }, [
    el('h2', { text: 'About this simulation' }),
    p('400 simulated humanoids of five types do 16 kinds of task, from washing dishes and folding clothes to welding, lab work, cooking, piano and ping pong. Every 5 simulated minutes their successes and failures are pooled, one shared policy is retrained on them, and the update spreads back across the floor. It is inspired by Figure’s The Loop and is not affiliated with Figure.'),
    el('h3', { text: 'One policy for all of them' }),
    p('Every robot runs the same small neural network. It is told the robot’s measurements, the object’s physical properties and which task it is, never a robot’s name. What one robot learns helps the others.'),
    el('h3', { text: 'Long jobs' }),
    p('Gearbox assembly and cooking a meal have eight steps that must succeed in order. A failed step gets one more try, then the whole job is lost. The order of the steps is given. The policy learns how to do each step well enough to reach the end.'),
    el('h3', { text: 'What is real' }),
    p('The learning. The policy starts out treating everything the same and improves only from the rewards robots report. The success curves are measured, not scripted, so they differ slightly from run to run.'),
    el('h3', { text: 'What is simplified' }),
    p('Contact physics. Each combination of robot, task and object has a hidden best grip force, grasp offset, working time and placement angle. The closer a robot gets, the likelier it succeeds. The movement you see is animation that acts out the result, solved on each robot’s real joints and limits.'),
    el('h3', { text: 'What is assumed' }),
    p('Figure has published the 400 robots, the dishwashing task and the 5-minute cycle. Everything else is a choice made here: the other robots and tasks, the floor plan, timings, rewards, failure types, and robot hand widths and loads. These results say nothing about how the real robots perform.'),
    el('h3', { text: 'Robot models' }),
    p('G1 and H1 (Unitree Robotics), Apollo (Apptronik) and T1 (Booster Robotics) use simplified meshes from MuJoCo Menagerie under their own licences, which are included with the source. None of these makers is affiliated with this project. The Loop robot is original.'),
    close,
  ]);
  close.onclick = () => d.close();
  d.addEventListener('click', (e) => e.target === d && d.close());
  return d;
}
