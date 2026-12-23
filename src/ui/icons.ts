import { svg } from './dom';

/** 16 px line icons, drawn in the current text colour. */
const PATHS = {
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  play: 'M5 3.2v9.6l7.6-4.8z',
  restart: 'M3 8a5 5 0 1 0 1.6-3.7M4.4 1.9v2.6H7',
  info: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 7.4v3.4M8 5.2v.1',
  panel: 'M2.5 3.5h11v9h-11zM10 3.5v9',
  prev: 'M9.8 4L5.8 8l4 4',
  next: 'M6.2 4l4 4-4 4',
  close: 'M4 4l8 8M12 4l-8 8',
  check: 'M3.5 8.4l3 3 6-6.6',
  down: 'M8 3v9M4.5 8.7L8 12.2l3.5-3.5',
  drop: 'M8 2.5c2.4 2.9 3.6 4.9 3.6 6.6a3.6 3.6 0 0 1-7.2 0c0-1.7 1.2-3.7 3.6-6.6z',
  tilt: 'M3.2 9.8l6.6-6.6 3 3-6.6 6.6z',
} as const;
export type IconName = keyof typeof PATHS;

export function icon(name: IconName): SVGElement {
  const s = svg('svg', { viewBox: '0 0 16 16', class: 'icon', 'aria-hidden': 'true' });
  s.append(svg('path', { d: PATHS[name] }));
  return s;
}
