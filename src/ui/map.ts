import { FLEET } from '../config';
import { robotColor, type ColorMode } from '../scene/robots';
import type { Fleet } from '../sim/fleet';
import { el } from './dom';

const { rows: ROWS, columns: COLUMNS } = FLEET;
/** Drawing units: one cell per robot, with a gap for the centre aisle. */
const CELL = 12, ROW = 9, AISLE = 7;
const SCALE = 2;
const W = ROWS * CELL, H = COLUMNS * ROW + AISLE;

/** All 400 robots from above, front of the hall on the left. Click or use the arrow keys to select one. */
export class FleetMap {
  readonly root: HTMLElement;
  private canvas = el('canvas', { class: 'map', tabindex: '0', role: 'img' });
  private g = this.canvas.getContext('2d')!;
  private selectedBox = el('i', { class: 'selected', hidden: '' });
  private hoverBox = el('i', { class: 'hovered', hidden: '' });
  private painted = new Array<number>(FLEET.size).fill(-1);
  private title = el('p', { class: 'aside' });

  constructor(private pick: (id: number) => void, private point: (id: number | null) => void) {
    this.canvas.width = W * SCALE;
    this.canvas.height = H * SCALE;
    this.root = el('section', { class: 'block fleetmap', 'aria-label': 'Fleet map' }, [
      el('header', {}, [el('h2', { text: 'Fleet map' }), this.title]),
      el('div', { class: 'cells', style: `--w:${(CELL / W) * 100}%;--h:${(ROW / H) * 100}%` }, [this.canvas, this.hoverBox, this.selectedBox]),
      el('p', { class: 'ends' }, [el('span', { text: 'Front of hall' }), el('span', { text: 'Back' })]),
    ]);
    this.canvas.onclick = (e) => {
      const id = this.at(e);
      if (id !== null) this.pick(id);
    };
    this.canvas.onpointermove = (e) => this.point(this.at(e));
    this.canvas.onpointerleave = () => this.point(null);
  }

  /** Columns run bottom to top, so left and right match the Hall view. */
  private cell(id: number): { x: number; y: number } {
    const up = COLUMNS - 1 - (id % COLUMNS);
    return { x: Math.floor(id / COLUMNS) * CELL, y: up * ROW + (up >= COLUMNS / 2 ? AISLE : 0) };
  }

  private at(e: MouseEvent): number | null {
    const box = this.canvas.getBoundingClientRect();
    const row = Math.floor(((e.clientX - box.left) / box.width) * ROWS);
    let y = ((e.clientY - box.top) / box.height) * H;
    if (y > H / 2) y -= AISLE;
    const up = Math.floor(y / ROW);
    if (row < 0 || row >= ROWS || up < 0 || up >= COLUMNS) return null;
    return row * COLUMNS + COLUMNS - 1 - up;
  }

  /** The robot next to `id` in an arrow key's direction, or null for other keys and at the edges. */
  static neighbour(id: number, key: string): number | null {
    const row = Math.floor(id / COLUMNS), col = id % COLUMNS;
    const to: Record<string, [number, number]> = { ArrowLeft: [row - 1, col], ArrowRight: [row + 1, col], ArrowUp: [row, col + 1], ArrowDown: [row, col - 1] };
    const next = to[key];
    if (!next || next[0] < 0 || next[0] >= ROWS || next[1] < 0 || next[1] >= COLUMNS) return null;
    return next[0] * COLUMNS + next[1];
  }

  onKey(handler: (key: string) => boolean): void {
    this.canvas.onkeydown = (e) => {
      if (handler(e.key)) e.preventDefault();
    };
  }

  update(fleet: Fleet, mode: ColorMode, selected: number | null, hovered: number | null): void {
    const shown = mode === 'none' ? 'success' : mode;
    const title = shown === 'success' ? 'Success, last 20 attempts' : 'Newest policy in blue';
    if (this.title.textContent !== title) this.title.textContent = title;
    const label = `Map of 400 robots coloured by ${shown === 'success' ? 'recent success' : 'policy version'}. ${selected === null ? 'Press an arrow key to select a robot.' : `Robot ${selected + 1} selected. Arrow keys move the selection.`}`;
    if (this.canvas.getAttribute('aria-label') !== label) this.canvas.setAttribute('aria-label', label);
    // Repaint only the cells that changed: painting all 400 every time costs frames.
    for (const r of fleet.robots) {
      const color = r.recent.length === 0 && shown === 'success' ? 0xdde2e8 : robotColor(r, shown, fleet.policy.version).getHex();
      if (this.painted[r.id] === color) continue;
      this.painted[r.id] = color;
      const { x, y } = this.cell(r.id);
      this.g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      this.g.fillRect((x + 0.75) * SCALE, (y + 0.75) * SCALE, (CELL - 1.5) * SCALE, (ROW - 1.5) * SCALE);
    }
    this.outline(this.selectedBox, selected);
    this.outline(this.hoverBox, hovered);
  }

  private outline(box: HTMLElement, id: number | null): void {
    box.hidden = id === null;
    if (id === null) return;
    const { x, y } = this.cell(id);
    box.style.left = `${(x / W) * 100}%`;
    box.style.top = `${(y / H) * 100}%`;
  }
}
