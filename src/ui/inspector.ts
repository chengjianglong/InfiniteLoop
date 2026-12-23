import { DISH_TYPES } from '../config';
import type { Fleet } from '../sim/fleet';
import type { Outcome } from '../sim/outcome';
import { PHASE_LABEL, recentRate } from '../sim/robot';
import { el, pct } from './dom';

const MARK: Record<Outcome, { glyph: string; label: string }> = {
  success: { glyph: '✓', label: 'Loaded clean' },
  dropped: { glyph: '↓', label: 'Dropped' },
  dirty: { glyph: '~', label: 'Still dirty' },
  askew: { glyph: '/', label: 'Badly placed' },
};

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Details for the selected robot. */
export class Inspector {
  readonly root = el('section', { class: 'panel inspector', hidden: '', 'aria-label': 'Selected robot' });
  private title = el('h2');
  private fields: Record<string, HTMLElement> = {};
  private recent = el('div', { class: 'recent' });
  private lastKey = '';

  constructor(onClose: () => void) {
    const close = el('button', { class: 'link', type: 'button', text: 'Close' });
    close.onclick = onClose;
    const rows = ['Now', 'Dish', 'Policy', 'Last 20', 'All time'].map((name) => {
      const dd = el('dd');
      this.fields[name] = dd;
      return el('div', {}, [el('dt', { text: name }), dd]);
    });
    this.root.append(
      el('header', {}, [this.title, close]),
      el('dl', {}, rows),
      this.recent,
      el('p', { class: 'key' }, Object.values(MARK).map((m) => el('span', { text: `${m.glyph} ${m.label.toLowerCase()}` }))),
    );
  }

  update(fleet: Fleet, id: number | null): void {
    this.root.hidden = id === null;
    if (id === null) return;
    const r = fleet.robots[id];
    const s = fleet.stations[id];
    this.title.textContent = `Robot ${id + 1}`;
    const f = this.fields;
    f.Now.textContent = r.elapsed < 0 ? 'Waiting to start' : PHASE_LABEL[r.phase];
    const between = ['close', 'reset', 'open'].includes(r.phase);
    f.Dish.textContent = between ? 'Load finished' : `${capital(DISH_TYPES[s.dishes[r.dishIndex].type])}, ${r.dishIndex + 1} of ${s.dishes.length}`;
    f.Policy.textContent = `v${r.policy.version}${r.policy.version < fleet.policy.version ? ` (v${fleet.policy.version} arriving)` : ''}`;
    const rate = recentRate(r);
    f['Last 20'].textContent = rate === null ? 'No dishes yet' : `${pct(rate)} success`;
    f['All time'].textContent = `${r.successes} of ${r.attempts} dishes`;
    const key = `${id}:${r.attempts}:${fleet.time < 1}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.recent.replaceChildren(...r.recent.map((a) =>
      el('span', { class: a.outcome, text: MARK[a.outcome].glyph, title: `${DISH_TYPES[a.type]}: ${MARK[a.outcome].label.toLowerCase()}` })));
  }
}
