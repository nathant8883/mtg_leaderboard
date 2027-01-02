/**
 * The PodPal v2 icon set (from docs/design/v2/icons.js) as data that react-dom and
 * react-native-svg both draw: each icon is a list of [element, attributes].
 * Drawn on a 24 grid with a 1.75 stroke, square caps and mitred joins; the stroke is
 * currentColor. Filled dots (and the Google mark) carry their own fill and no stroke.
 */

export type IconNode = [tag: 'path' | 'circle' | 'rect', attrs: Record<string, string | number>];

/** viewBox is `0 0 ${iconGrid} ${iconGrid}`. */
export const iconGrid = 24;

/** Root attributes of every icon. */
export const iconStroke = { width: 1.75, linecap: 'square', linejoin: 'miter' } as const;

const set = {
  home: [
    ['circle', { cx: 12, cy: 12, r: 4.75 }],
    ['circle', { cx: 12, cy: 3.75, r: 1.6 }],
    ['circle', { cx: 12, cy: 20.25, r: 1.6 }],
    ['circle', { cx: 3.75, cy: 12, r: 1.6 }],
    ['circle', { cx: 20.25, cy: 12, r: 1.6 }],
  ],
  stats: [
    ['path', { d: 'M3.5 20.5h17M6.5 20.5v-6M11.5 20.5V8M16.5 20.5v-9.5' }],
  ],
  play: [
    ['rect', { x: 3.5, y: 7.5, width: 9.5, height: 13, rx: 1.25 }],
    ['path', { d: 'M15 4.5c3.2.6 5.4 3.1 5.5 6.5' }],
    ['path', { d: 'M18 9.5l2.5 2 2-2.6' }],
  ],
  events: [
    ['path', { d: 'M3 4h5v5H3M3 15h5v5H3M8 6.5h5.5v11H8M13.5 12H21' }],
  ],
  globe: [
    ['circle', { cx: 12, cy: 12, r: 8.25 }],
    ['path', { d: 'M3.75 12h16.5' }],
    ['path', { d: 'M12 3.75c2.3 2.3 3.4 5.05 3.4 8.25s-1.1 5.95-3.4 8.25c-2.3-2.3-3.4-5.05-3.4-8.25S9.7 6.05 12 3.75z' }],
  ],
  profile: [
    ['circle', { cx: 12, cy: 8.25, r: 3.75 }],
    ['path', { d: 'M4.75 20.5c.9-3.7 3.7-5.75 7.25-5.75s6.35 2.05 7.25 5.75' }],
  ],
  deck: [
    ['rect', { x: 8, y: 3.5, width: 11, height: 15, rx: 1.25 }],
    ['path', { d: 'M5 6.5v13.25c0 .4.35.75.75.75H15' }],
  ],
  qr: [
    ['rect', { x: 4.5, y: 4.5, width: 6, height: 6 }],
    ['rect', { x: 13.5, y: 4.5, width: 6, height: 6 }],
    ['rect', { x: 4.5, y: 13.5, width: 6, height: 6 }],
    ['path', { d: 'M13.5 13.5h2.5v2.5h-2.5zM19.5 13.5v2.5M16.5 19.5h-3M19.5 19.5h-.5' }],
  ],
  star: [
    ['path', { d: 'M12 3.25l2.6 5.55 6.05.75-4.45 4.15 1.15 6-5.35-2.95-5.35 2.95 1.15-6-4.45-4.15 6.05-.75z', fill: 'currentColor', stroke: 'none' }],
  ],
  crown: [
    ['path', { d: 'M4 18.5h16M5 15.5 3.5 7l5 3.5L12 4.5l3.5 6 5-3.5-1.5 8.5z' }],
  ],
  skull: [
    ['path', { d: 'M7.5 20.5v-3.2C5 15.9 3.75 13.6 3.75 11 3.75 6.6 7.4 3.5 12 3.5s8.25 3.1 8.25 7.5c0 2.6-1.25 4.9-3.75 6.3v3.2z' }],
    ['path', { d: 'M10.25 20.5v-2M13.75 20.5v-2' }],
    ['circle', { cx: 8.75, cy: 11.5, r: 1.6 }],
    ['circle', { cx: 15.25, cy: 11.5, r: 1.6 }],
  ],
  dice: [
    ['rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 2.5 }],
    ['circle', { cx: 8.25, cy: 8.25, r: 1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 12, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 15.75, cy: 15.75, r: 1, fill: 'currentColor', stroke: 'none' }],
  ],
  timer: [
    ['circle', { cx: 12, cy: 13.5, r: 7.25 }],
    ['path', { d: 'M12 13.5V9.5M9.5 2.75h5M18.25 6.75l1.5-1.5' }],
  ],
  plus: [
    ['path', { d: 'M12 4.5v15M4.5 12h15' }],
  ],
  minus: [
    ['path', { d: 'M4.5 12h15' }],
  ],
  close: [
    ['path', { d: 'M5.5 5.5l13 13M18.5 5.5l-13 13' }],
  ],
  back: [
    ['path', { d: 'M15 4.5 7.5 12l7.5 7.5' }],
  ],
  chevron: [
    ['path', { d: 'M6 9.5l6 6 6-6' }],
  ],
  next: [
    ['path', { d: 'M9 4.5 16.5 12 9 19.5' }],
  ],
  more: [
    ['circle', { cx: 5.5, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 12, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 18.5, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }],
  ],
  edit: [
    ['path', { d: 'M4.5 19.5h4l10.25-10.25-4-4L4.5 15.5z' }],
    ['path', { d: 'M12.25 7.75l4 4' }],
  ],
  share: [
    ['path', { d: 'M12 3.5v11M7.5 8 12 3.5 16.5 8' }],
    ['path', { d: 'M5 12.5v7.25h14V12.5' }],
  ],
  d20: [
    ['path', { d: 'M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5z' }],
    ['path', { d: 'M12 7l4.5 8h-9z' }],
    ['path', { d: 'M12 2.5V7M20.5 7.25 16.5 15M3.5 7.25 7.5 15M7.5 15l-4 1.75M16.5 15l4 1.75M7.5 15 12 21.5 16.5 15' }],
  ],
  bolt: [
    ['path', { d: 'M13.5 3 5.5 13.5h6l-1 7.5 8-10.5h-6z' }],
  ],
  list: [
    ['path', { d: 'M8.5 6.5h11M8.5 12h11M8.5 17.5h11' }],
    ['path', { d: 'M4.5 6.5h.5M4.5 12h.5M4.5 17.5h.5' }],
  ],
  grid: [
    ['rect', { x: 4.5, y: 4.5, width: 6, height: 6, rx: 1.2 }],
    ['rect', { x: 13.5, y: 4.5, width: 6, height: 6, rx: 1.2 }],
    ['rect', { x: 4.5, y: 13.5, width: 6, height: 6, rx: 1.2 }],
    ['rect', { x: 13.5, y: 13.5, width: 6, height: 6, rx: 1.2 }],
  ],
  medal: [
    ['circle', { cx: 12, cy: 14.5, r: 5.5 }],
    ['path', { d: 'M8.5 9.8 6 3.5h4l2 4.5 2-4.5h4l-2.5 6.3' }],
  ],
  swords: [
    ['path', { d: 'M4 4l11 11M20 4 9 15' }],
    ['path', { d: 'M12.5 17.5l5-5M6.5 12.5l5 5' }],
    ['path', { d: 'M16.5 16.5l3.5 3.5M7.5 16.5 4 20' }],
  ],
  poison: [
    ['path', { d: 'M12 3.5 6.5 12a5.5 5.5 0 1 0 11 0z' }],
    ['path', { d: 'M12 11v6M9.5 14h5' }],
  ],
  tax: [
    ['path', { d: 'M12 3.5l7.5 3v5.5c0 4.5-3.2 7.6-7.5 8.5-4.3-.9-7.5-4-7.5-8.5V6.5z' }],
    ['path', { d: 'M12 8.5v6M9 11.5h6' }],
  ],
  search: [
    ['circle', { cx: 10.5, cy: 10.5, r: 6.25 }],
    ['path', { d: 'M15 15l5.5 5.5' }],
  ],
  sliders: [
    ['path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }],
    ['rect', { x: 13, y: 5, width: 4, height: 4 }],
    ['rect', { x: 7, y: 15, width: 4, height: 4 }],
  ],
  link: [
    ['path', { d: 'M10 14l4-4' }],
    ['path', { d: 'M8.5 11.5 6 14a3.5 3.5 0 0 0 5 5l2.5-2.5M15.5 12.5 18 10a3.5 3.5 0 0 0-5-5l-2.5 2.5' }],
  ],
  check: [
    ['path', { d: 'M4.5 12.5l4.5 4.5 10.5-10.5' }],
  ],
  undo: [
    ['path', { d: 'M8 4.5 4 8.5l4 4' }],
    ['path', { d: 'M4 8.5h10a5.5 5.5 0 0 1 0 11h-4' }],
  ],
  revive: [
    ['path', { d: 'M12 20s-7.5-4.6-7.5-10A4 4 0 0 1 12 7.5 4 4 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z' }],
  ],
  google: [
    ['path', { d: 'M20.5 12.2c0-.6-.1-1.2-.2-1.7H12v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.6-3.9 2.6-6.5z', fill: '#4285F4', stroke: 'none' }],
    ['path', { d: 'M12 21c2.4 0 4.5-.8 5.9-2.2L15 16.5c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H4v2.3A9 9 0 0 0 12 21z', fill: '#34A853', stroke: 'none' }],
    ['path', { d: 'M7 13.7a5.4 5.4 0 0 1 0-3.4V8H4a9 9 0 0 0 0 8z', fill: '#FBBC05', stroke: 'none' }],
    ['path', { d: 'M12 6.6c1.3 0 2.5.5 3.4 1.3L18 5.3A9 9 0 0 0 4 8l3 2.3c.7-2.1 2.7-3.7 5-3.7z', fill: '#EA4335', stroke: 'none' }],
  ],
  scale: [
    ['path', { d: 'M12 3.5v17M7 20.5h10M4.5 7.5h15' }],
    ['path', { d: 'M4.5 7.5 2.5 13a2.5 2.5 0 0 0 4 0zM19.5 7.5 17.5 13a2.5 2.5 0 0 0 4 0z' }],
  ],
  calendar: [
    ['rect', { x: 3.5, y: 5, width: 17, height: 15.5, rx: 1.5 }],
    ['path', { d: 'M3.5 10h17M8 3v4M16 3v4' }],
  ],
  flag: [
    ['path', { d: 'M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12' }],
  ],
  pause: [
    ['path', { d: 'M8.5 5v14M15.5 5v14' }],
  ],
  users: [
    ['circle', { cx: 9, cy: 8.5, r: 3.25 }],
    ['path', { d: 'M3 19.5c.6-3 2.9-4.75 6-4.75s5.4 1.75 6 4.75' }],
    ['path', { d: 'M15.5 5.5a3.25 3.25 0 0 1 0 6.25M17.5 14.9c1.9.6 3.1 2.2 3.5 4.6' }],
  ],
  arrow: [
    ['path', { d: 'M4 12h15M13 6l6 6-6 6' }],
  ],
  bin: [
    ['path', { d: 'M4 6.5h16M9.5 6.5v-3h5v3' }],
    ['path', { d: 'M6 6.5l1 14h10l1-14' }],
    ['path', { d: 'M10 10.5v6M14 10.5v6' }],
  ],
  refresh: [
    ['path', { d: 'M4.5 12a7.5 7.5 0 0 1 13.2-4.9' }],
    ['path', { d: 'M18.5 3v4.5H14' }],
    ['path', { d: 'M19.5 12a7.5 7.5 0 0 1-13.2 4.9' }],
    ['path', { d: 'M5.5 21v-4.5H10' }],
  ],
  warning: [
    ['path', { d: 'M12 4 21.5 20h-19z' }],
    ['path', { d: 'M12 10v4.5' }],
    ['circle', { cx: 12, cy: 17.25, r: 1, fill: 'currentColor', stroke: 'none' }],
  ],
  swap: [
    ['path', { d: 'M4 8h15.5M15.5 4l4 4-4 4' }],
    ['path', { d: 'M20 16H4.5M8.5 12l-4 4 4 4' }],
  ],
  download: [
    ['path', { d: 'M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5' }],
    ['path', { d: 'M5 14v5.75h14V14' }],
  ],
  rotate: [
    ['rect', { x: 2.5, y: 11.5, width: 19, height: 9, rx: 1.25 }],
    ['path', { d: 'M18 16h.5' }],
    ['path', { d: 'M5.5 8.5c1-2.9 3.5-4.75 6.5-4.75 2 0 3.8.8 5.1 2.2' }],
    ['path', { d: 'M17.75 2.5v3.75H14' }],
  ],
  stop: [
    ['rect', { x: 5.5, y: 5.5, width: 13, height: 13, rx: 1.25 }],
  ],
  lock: [
    ['rect', { x: 5, y: 10.5, width: 14, height: 10, rx: 1.5 }],
    ['path', { d: 'M8.25 10.5V8a3.75 3.75 0 0 1 7.5 0v2.5' }],
  ],
} satisfies Record<string, IconNode[]>;

export type IconName = keyof typeof set;

export const icons: Record<IconName, IconNode[]> = set;

export const iconNames = Object.keys(set) as IconName[];
