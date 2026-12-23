import { ITEMS, ROBOTS, TASKS, type TaskSpec } from '../catalog';
import { CHAIN_TRIES } from '../config';
import type { Fleet } from '../sim/fleet';
import type { Outcome } from '../sim/outcome';
import { phaseLabel, recentRate, type Phase } from '../sim/robot';
import { el, pct } from './dom';
import { icon, type IconName } from './icons';

const OUTCOMES: { id: Outcome; icon: IconName }[] = [
  { id: 'success', icon: 'check' },
  { id: 'dropped', icon: 'down' },
  { id: 'unfinished', icon: 'drop' },
  { id: 'misplaced', icon: 'tilt' },
];
const label = (t: TaskSpec, o: Outcome) => (o === 'success' ? 'Success' : t.fail[o]);
/** Phases in each of the three steps every task shares. */
const STEPS: Phase[][] = [['reach', 'grasp', 'carry'], ['work'], ['turn', 'place']];
const BETWEEN: Phase[] = ['close', 'reset', 'open'];

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Details for the selected robot. */
export class Inspector {
  readonly root = el('section', { class: 'block inspector', hidden: '', 'aria-label': 'Selected robot' });
  private title = el('h2', { class: 'name' });
  private job = el('p', { class: 'job' });
  private now = el('p', { class: 'now' });
  private steps = STEPS.map(() => el('li'));
  private fields: Record<string, HTMLElement> = {};
  private recent = el('div', { class: 'recent', role: 'img' });
  private counts = new Map<Outcome, HTMLElement>();
  private names = new Map<Outcome, HTMLElement>();
  private lastKey = '';

  constructor(onClose: () => void, step: (by: number) => void) {
    const close = el('button', { type: 'button', class: 'quiet square', 'aria-label': 'Close robot details', title: 'Close (Esc)' }, [icon('close')]);
    close.onclick = onClose;
    const move = (by: number, name: string) => {
      const b = el('button', { type: 'button', class: 'quiet square', 'aria-label': name, title: name }, [icon(by < 0 ? 'prev' : 'next')]);
      b.onclick = () => step(by);
      return b;
    };
    const rows = ['Now', 'Long jobs', 'Policy', 'Last 20', 'All time'].map((name) => {
      const dd = el('dd');
      this.fields[name] = dd;
      return el('div', {}, [el('dt', { text: name }), dd]);
    });
    this.root.append(
      el('header', {}, [el('div', {}, [this.title, this.job, this.now]), el('div', { class: 'moves' }, [move(-1, 'Previous robot'), move(1, 'Next robot'), close])]),
      el('ol', { class: 'task' }, this.steps),
      el('dl', {}, rows),
      el('h3', { text: 'Last 20 attempts, newest last' }),
      this.recent,
      el('ul', { class: 'tally' }, OUTCOMES.map((o) => {
        const n = el('b', { text: '0' });
        const name = el('span');
        this.counts.set(o.id, n);
        this.names.set(o.id, name);
        return el('li', {}, [el('i', { class: o.id }, [icon(o.icon)]), name, n]);
      })),
    );
  }

  update(fleet: Fleet, id: number | null): void {
    this.root.hidden = id === null;
    if (id === null) return;
    const r = fleet.robots[id];
    const s = fleet.stations[id];
    const waiting = r.elapsed < 0;
    const t = TASKS[s.task], robot = ROBOTS[r.kind];
    this.title.textContent = `Robot ${id + 1}, ${robot.name}`;
    this.job.textContent = `${t.name} · made by ${robot.maker}`;
    this.now.textContent = waiting ? 'Waiting to start' : r.tries > 0 ? `${phaseLabel(r.phase, s.task)}, second try` : phaseLabel(r.phase, s.task);
    STEPS.forEach((phases, i) => {
      this.steps[i].textContent = t.steps[i];
      if (!waiting && phases.includes(r.phase)) this.steps[i].setAttribute('aria-current', 'step');
      else this.steps[i].removeAttribute('aria-current');
    });
    const f = this.fields;
    const lost = t.chain && r.tries >= CHAIN_TRIES;
    f.Now.textContent = BETWEEN.includes(r.phase) ? (lost ? 'Job lost after two tries' : 'Batch finished') : `${capital(ITEMS[s.things[r.index].item].name)}, ${r.index + 1} of ${s.things.length}`;
    f['Long jobs'].parentElement!.hidden = !t.chain;
    f['Long jobs'].textContent = `${r.jobsDone} of ${r.jobs} finished`;
    f.Policy.textContent = `v${r.policy.version}${r.policy.version < fleet.policy.version ? ` (v${fleet.policy.version} arriving)` : ''}`;
    const rate = recentRate(r);
    f['Last 20'].textContent = rate === null ? 'No attempts yet' : `${pct(rate)} success`;
    f['All time'].textContent = `${r.successes} of ${r.attempts} attempts`;
    const key = `${id}:${r.attempts}:${fleet.time < 1}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const count = (o: Outcome) => r.recent.filter((a) => a.outcome === o).length;
    for (const { id: o } of OUTCOMES) {
      this.counts.get(o)!.textContent = String(count(o));
      this.names.get(o)!.textContent = label(t, o);
    }
    this.recent.setAttribute('aria-label', OUTCOMES.map((o) => `${count(o.id)} ${label(t, o.id).toLowerCase()}`).join(', '));
    this.recent.replaceChildren(...r.recent.map((a) => {
      const o = OUTCOMES.find((x) => x.id === a.outcome)!;
      return el('i', { class: o.id, title: `${capital(ITEMS[a.item].name)}: ${label(t, o.id).toLowerCase()}` }, [icon(o.icon)]);
    }));
  }
}
