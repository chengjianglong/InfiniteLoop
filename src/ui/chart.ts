import { DISH_TYPES } from '../config';
import type { CycleStats } from '../sim/fleet';
import { el, pct, svg } from './dom';

const W = 344, H = 168;
const PAD = { l: 34, r: 10, t: 8, b: 22 };

interface Series {
  name: string;
  /** CSS custom property holding the colour. */
  color: string;
  value: (c: CycleStats) => number;
}

const SERIES: Series[] = [
  ...DISH_TYPES.map((name, i) => ({
    name: name[0].toUpperCase() + name.slice(1),
    color: `var(--series-${i + 1})`,
    value: (c: CycleStats) => c.byType[i].successes / Math.max(1, c.byType[i].attempts),
  })),
  { name: 'All dishes', color: 'var(--text-primary)', value: (c) => c.successes / Math.max(1, c.attempts) },
];

/** Reading order for the legend and tooltip: the total first. */
const LISTED = [SERIES[4], ...SERIES.slice(0, 4)];

/** Measured success rate for each finished five-minute cycle. */
export class LearningChart {
  readonly root: HTMLElement;
  private plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Success rate per learning cycle' });
  private empty = el('p', { class: 'empty', text: 'The first point appears after 5 simulated minutes.' });
  private tip = el('div', { class: 'tip', hidden: '' });
  private body = el('div', { class: 'plot' }, [this.plot, this.empty, this.tip]);
  private table = el('div', { class: 'table', hidden: '', tabindex: '0' });
  private latest: HTMLElement[] = [];
  private cross = svg('line', { class: 'cross', y1: PAD.t, y2: H - PAD.b });
  private data: CycleStats[] = [];
  private hover: number | null = null;

  constructor() {
    const toggle = el('button', { class: 'link', type: 'button', text: 'Table' });
    toggle.onclick = () => {
      const show = this.table.hidden;
      this.table.hidden = !show;
      this.body.hidden = show;
      toggle.textContent = show ? 'Chart' : 'Table';
    };
    const legend = el('ul', { class: 'legend' }, LISTED.map((s) => {
      const v = el('b', { text: '–' });
      this.latest.push(v);
      return el('li', {}, [el('i', { style: `background:${s.color}` }), el('span', { text: s.name }), v]);
    }));
    this.root = el('section', { class: 'panel chart' }, [
      el('header', {}, [el('h2', { text: 'Success rate per 5-minute cycle' }), toggle]),
      this.body, this.table, legend,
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

    for (const s of SERIES) {
      const main = s === SERIES[SERIES.length - 1];
      const pts = history.map((c, i) => `${this.x(i).toFixed(1)},${this.y(s.value(c)).toFixed(1)}`);
      if (pts.length > 1) this.plot.append(svg('polyline', { points: pts.join(' '), style: `stroke:${s.color}`, class: main ? 'line main' : 'line' }));
      if (pts.length === 1) {
        this.plot.append(svg('circle', { cx: this.x(0), cy: this.y(s.value(history[0])), r: main ? 4 : 3, style: `fill:${s.color}` }));
      }
    }
    this.plot.append(this.cross);
    this.empty.hidden = history.length > 0;

    const last = history.at(-1);
    LISTED.forEach((s, i) => (this.latest[i].textContent = last ? pct(s.value(last)) : '–'));

    const row = (cells: string[], tag: 'th' | 'td') => el('tr', {}, cells.map((c) => el(tag, { text: c })));
    this.table.replaceChildren(el('table', {}, [
      el('thead', {}, [row(['Cycle', 'All', ...DISH_TYPES], 'th')]),
      el('tbody', {}, history.map((c) => row([String(c.cycle), pct(SERIES[4].value(c)), ...SERIES.slice(0, 4).map((s) => pct(s.value(c)))], 'td')).reverse()),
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
      el('div', { class: 'when', text: `Cycle ${c.cycle}, ${c.attempts.toLocaleString('en')} dishes` }),
      ...LISTED.map((s) => el('div', {}, [el('i', { style: `background:${s.color}` }), el('b', { text: pct(s.value(c)) }), el('span', { text: s.name })])),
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
