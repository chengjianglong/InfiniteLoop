import { ROBOTS, TASKS, type TaskId } from '../catalog';
import type { CycleStats, Tally } from '../sim/fleet';
import { el, pct, svg } from './dom';

const W = 308, H = 158;
const PAD = { l: 34, r: 10, t: 8, b: 22 };

interface Series {
  name: string;
  /** CSS colour. */
  color: string;
  value: (c: CycleStats) => number;
}
type View = 'overall' | 'robots' | 'tasks';

const share = (t: Tally) => t.successes / Math.max(1, t.attempts);
const total: Series = { name: 'All steps', color: 'var(--text-primary)', value: share };
/** Long jobs finished from the first step to the last. */
const longJobs = (c: CycleStats) => share(c.jobs.reduce((x, j) => ({ attempts: x.attempts + j.attempts, successes: x.successes + j.successes })));

/** The total comes first, and is drawn last so it stays on top. */
const VIEWS: Record<'overall' | 'robots', Series[]> = {
  overall: [total, { name: 'Long jobs finished', color: 'var(--series-1)', value: longJobs }],
  robots: [{ ...total, name: 'All' }, ...ROBOTS.map((r, k) => ({ name: r.name, color: `var(--series-${k + 1})`, value: (c: CycleStats) => share(c.byKind[k]) }))],
};

/** Measured success rate for each finished five-minute cycle. */
export class LearningChart {
  readonly root: HTMLElement;
  private plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Success rate per learning cycle' });
  private empty = el('p', { class: 'empty', text: 'The first point appears after 5 simulated minutes.' });
  private tip = el('div', { class: 'tip', hidden: '' });
  private body = el('div', { class: 'plot' }, [this.plot, this.empty, this.tip]);
  private table = el('div', { class: 'table', hidden: '', tabindex: '0' });
  private legend = el('ul', { class: 'legend' });
  private latest: HTMLElement[] = [];
  private caption = el('p', { class: 'note caption' });
  private cross = svg('line', { class: 'cross', y1: PAD.t, y2: H - PAD.b });
  private data: CycleStats[] = [];
  private hover: number | null = null;
  private view: View = 'overall';
  private asTable = false;
  private tabs = new Map<View, HTMLButtonElement>();
  private toggle = el('button', { class: 'quiet', type: 'button', text: 'Table' });
  private rows: { bar: HTMLElement; rate: HTMLElement; job: HTMLElement | null }[] = [];
  private tasks: HTMLElement;

  /** `onTask` is called when a task in the list is chosen. */
  constructor(onTask: (task: TaskId) => void) {
    this.toggle.onclick = () => {
      this.asTable = !this.asTable;
      this.show(this.view);
    };
    for (const [v, name] of [['overall', 'Overall'], ['robots', 'Robots'], ['tasks', 'Tasks']] as [View, string][]) {
      const b = el('button', { type: 'button', text: name });
      b.onclick = () => this.show(v);
      this.tabs.set(v, b);
    }
    this.tasks = el('ul', { class: 'tasks' }, TASKS.map((t, i) => {
      const bar = el('i'), rate = el('b', { text: '–' }), job = t.chain ? el('small', { text: 'long job' }) : null;
      this.rows.push({ bar, rate, job });
      const b = el('button', { type: 'button', title: 'Show a robot doing this' }, [el('span', {}, [el('span', { text: t.name }), ...(job ? [job] : [])]), el('span', { class: 'meter' }, [bar]), rate]);
      b.onclick = () => onTask(i as TaskId);
      return el('li', {}, [b]);
    }));
    this.root = el('section', { class: 'block chart' }, [
      el('header', {}, [el('h2', { text: 'Success by cycle' }), this.toggle]),
      el('div', { class: 'segmented tabs', role: 'group', 'aria-label': 'Show success for' }, [...this.tabs.values()]),
      this.body, this.table, this.tasks, this.caption, this.legend,
    ]);
    this.plot.addEventListener('pointermove', (e) => {
      const box = this.plot.getBoundingClientRect();
      const x = (((e as PointerEvent).clientX - box.left) / box.width) * W;
      this.showAt(Math.round(((x - PAD.l) / (W - PAD.l - PAD.r)) * (this.domain - 1)));
    });
    this.plot.addEventListener('pointerleave', () => this.hide());
    this.plot.addEventListener('blur', () => this.hide());
    this.plot.addEventListener('focus', () => this.showAt(this.data.length - 1));
    this.plot.addEventListener('keydown', (e) => {
      const k = (e as KeyboardEvent).key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight') return;
      e.preventDefault();
      this.showAt((this.hover ?? this.data.length - 1) + (k === 'ArrowLeft' ? -1 : 1));
    });
    this.show('overall');
  }

  private get series(): Series[] {
    return VIEWS[this.view === 'robots' ? 'robots' : 'overall'];
  }

  private show(view: View): void {
    this.view = view;
    for (const [v, b] of this.tabs) b.setAttribute('aria-pressed', String(v === view));
    const list = view === 'tasks';
    this.tasks.hidden = !list;
    this.body.hidden = list || this.asTable;
    this.table.hidden = list || !this.asTable;
    this.legend.hidden = this.toggle.hidden = list;
    this.toggle.textContent = this.asTable ? 'Chart' : 'Table';
    this.latest = this.series.map(() => el('b', { text: '–' }));
    this.legend.className = view === 'robots' ? 'legend robots' : 'legend';
    this.legend.replaceChildren(...this.series.map((x, i) => el('li', {}, [el('i', { style: `background:${x.color}` }), el('span', { text: x.name }), this.latest[i]])));
    this.update(this.data);
  }

  /** Cycles shown on the x axis; leaves room to grow at the start. */
  private get domain(): number {
    return Math.max(20, this.data.length);
  }
  private x(i: number): number {
    return PAD.l + (i / (this.domain - 1)) * (W - PAD.l - PAD.r);
  }
  private y(v: number): number {
    return PAD.t + (1 - v) * (H - PAD.t - PAD.b);
  }

  update(history: CycleStats[]): void {
    this.data = history.slice();
    this.plot.replaceChildren();
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      this.plot.append(svg('line', { class: 'grid', x1: PAD.l, x2: W - PAD.r, y1: this.y(v), y2: this.y(v) }));
      if (v * 2 === Math.round(v * 2)) this.label(PAD.l - 6, this.y(v) + 3.5, pct(v), 'end');
    }
    const step = [5, 10, 25, 50, 100, 250, 500, 1000].find((s) => this.domain / s <= 5) ?? 2500;
    this.label(this.x(0), H - 6, 'Cycle 1', 'start');
    for (let c = step; c <= this.domain; c += step) {
      if (this.x(c - 1) > PAD.l + 52) this.label(this.x(c - 1), H - 6, String(c), c === this.domain ? 'end' : 'middle');
    }

    for (const s of [...this.series].reverse()) {
      const main = s === this.series[0];
      const pts = history.map((c, i) => `${this.x(i).toFixed(1)},${this.y(s.value(c)).toFixed(1)}`);
      if (pts.length > 1) this.plot.append(svg('polyline', { points: pts.join(' '), style: `stroke:${s.color}`, class: main ? 'line main' : 'line' }));
      if (pts.length === 1) {
        this.plot.append(svg('circle', { cx: this.x(0), cy: this.y(s.value(history[0])), r: main ? 4 : 3, style: `fill:${s.color}` }));
      }
    }
    this.plot.append(this.cross);
    this.empty.hidden = history.length > 0;

    const last = history.at(-1);
    this.caption.textContent = last ? `Last finished cycle (${last.cycle})` : 'Last finished cycle';
    this.series.forEach((x, i) => (this.latest[i].textContent = last ? pct(x.value(last)) : '–'));
    this.rows.forEach(({ bar, rate, job }, t) => {
      const v = last ? share(last.byTask[t]) : 0;
      bar.style.width = `${v * 100}%`;
      rate.textContent = last ? pct(v) : '–';
      if (job) job.textContent = last?.jobs[t].attempts ? `long job, ${pct(share(last.jobs[t]))} finished` : 'long job';
    });

    const row = (cells: string[], tag: 'th' | 'td') => el('tr', {}, cells.map((c) => el(tag, { text: c })));
    this.table.replaceChildren(el('table', {}, [
      el('thead', {}, [row(['Cycle', ...this.series.map((x) => x.name)], 'th')]),
      el('tbody', {}, history.map((c) => row([String(c.cycle), ...this.series.map((x) => pct(x.value(c)))], 'td')).reverse()),
    ]));
    if (this.hover !== null) this.showAt(this.hover);
    else this.hide();
  }

  private label(x: number, y: number, text: string, anchor: string): void {
    const t = svg('text', { x, y, 'text-anchor': anchor });
    t.textContent = text;
    this.plot.append(t);
  }

  private showAt(i: number): void {
    if (this.data.length === 0) return;
    i = Math.min(this.data.length - 1, Math.max(0, i));
    this.hover = i;
    const c = this.data[i];
    this.cross.setAttribute('x1', String(this.x(i)));
    this.cross.setAttribute('x2', String(this.x(i)));
    this.cross.style.display = '';
    this.tip.replaceChildren(
      el('div', { class: 'when', text: `Cycle ${c.cycle}, ${c.attempts.toLocaleString('en')} attempts` }),
      ...this.series.map((s) => el('div', {}, [el('i', { style: `background:${s.color}` }), el('b', { text: pct(s.value(c)) }), el('span', { text: s.name })])),
    );
    this.tip.hidden = false;
    const left = (this.x(i) / W) * 100;
    this.tip.style.left = `${left}%`;
    this.tip.style.transform = `translateX(${left > 50 ? 'calc(-100% - 10px)' : '10px'})`;
  }

  private hide(): void {
    this.hover = null;
    this.tip.hidden = true;
    this.cross.style.display = 'none';
  }
}
