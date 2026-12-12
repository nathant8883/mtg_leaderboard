/**
 * The calm dice: the same block the roll has always used, in eight skins. Each rolls, lands with a
 * small pop and shows its winner state. Drawn from Milo's fx/dice.html and dice.css: every CSS
 * background, shadow and text shadow there is drawn here with the Pen.
 */
import type { CalmDieId } from './catalog';
import { addRr, block, blockAt, castShadow, clamp, face, glow, H, inset, out3, ring, rr, S, shadow, type TextShadow } from './kit';
import type { Pen } from './pen';

export interface CalmMoment {
  /** ms since it began rolling */
  t: number;
  landAt: number;
  winAt: number;
  face: number;
  /** The face before this one, for the split-flap's falling flap */
  prev: number;
  /** Rolling: how far through the current face, 0-1, and the face's interval */
  since: number;
  interval: number;
  tick: number;
  /** Its seat's colour, for the neon glow */
  seat: string;
  /** Varies the wiggle between seats */
  seed: number;
}

const WIGGLE: CalmDieId[] = ['obsidian', 'bone', 'brass', 'marble'];

/** Where it is in the roll: rolling, landed, or won */
const stateOf = (m: CalmMoment) => (m.t >= m.winAt ? 'win' : m.t >= m.landAt ? 'stop' : 'roll');

/** The die's own motion: a wiggle while rolling, a pop as it lands, a lift as it wins */
export function calmMotion(id: CalmDieId, m: CalmMoment): { rotate: number; scale: number } {
  const state = stateOf(m);
  if (state === 'win') return { rotate: 0, scale: 1 + 0.1 * out3((m.t - m.winAt) / 260) };
  if (state === 'stop') return { rotate: 0, scale: 1 + 0.1 * Math.sin(clamp((m.t - m.landAt) / 180) * Math.PI) };
  if (m.t <= 0) return { rotate: 0, scale: 1 };
  const k = Math.min(1, m.since / Math.min(m.interval, 140));
  if (WIGGLE.includes(id)) {
    const deg = (((m.tick * 37 + m.seed * 11) % 17) - 8) * 1.6 * (1 - k);
    return { rotate: (deg * Math.PI) / 180, scale: 1 + 0.06 * (1 - k) };
  }
  if (id === 'standard') return { rotate: 0, scale: 1 + 0.04 * (1 - k) };
  return { rotate: 0, scale: 1 };
}

/** How far into the current face, for flickers: 0 just after it changed */
const flickK = (m: CalmMoment) => (stateOf(m) === 'roll' && m.t > 0 ? Math.min(1, m.since / Math.min(m.interval, 140)) : 1);

const body = (p: Pen, r = 16) => block(p, r);

function standard(p: Pen, m: CalmMoment) {
  const state = stateOf(m);
  const line = state === 'win' ? '#ffd700' : state === 'stop' ? 'rgba(255,255,255,.55)' : '#fff';
  body(p);
  p.fillStyle = state === 'win' ? 'rgba(255,215,0,.2)' : 'rgba(0,0,0,.6)';
  p.fill();
  rr(p, -H + 2, -H + 2, S - 4, S - 4, 14);
  p.strokeStyle = line;
  p.lineWidth = 4;
  p.stroke();
  face(p, m.face, '900 48px Archivo', line);
}

function obsidian(p: Pen, m: CalmMoment) {
  const win = stateOf(m) === 'win';
  if (win) glow(p, blockAt(16)(p), 28, 'rgba(226,191,114,.7)');
  castShadow(p, blockAt(16)(p), 'rgba(0,0,0,.55)', 22, 10);
  body(p);
  const g = p.createRadialGradient(-19.2, -28.8, 0, -19.2, -28.8, 115);
  g.addColorStop(0, '#3a3d44');
  g.addColorStop(0.7, '#0b0c0e');
  g.addColorStop(1, '#0b0c0e');
  p.fillStyle = g;
  p.fill();
  // The facets: hard bands of light across the stone
  p.save();
  body(p);
  p.clip();
  p.beginPath();
  p.moveTo(-H, -H);
  p.lineTo(-H + 34.56, -H);
  p.lineTo(-H, -H + 34.56);
  p.closePath();
  p.fillStyle = 'rgba(255,255,255,.22)';
  p.fill();
  p.beginPath();
  p.moveTo(-H, H);
  p.lineTo(H, -H);
  p.lineTo(H, -21.12);
  p.lineTo(-21.12, H);
  p.closePath();
  p.fillStyle = 'rgba(255,255,255,.07)';
  p.fill();
  p.beginPath();
  p.moveTo(-H, -9.6);
  p.lineTo(-H, H);
  p.lineTo(9.6, H);
  p.closePath();
  p.fillStyle = 'rgba(255,255,255,.08)';
  p.fill();
  p.restore();
  const at = blockAt(16)(p);
  inset(p, at, 0, 1, 0, 'rgba(255,255,255,.35)');
  inset(p, at, 0, -2, 0, 'rgba(0,0,0,.6)');
  if (win) ring(p, 16, 2, '#e2bf72');
  face(p, m.face, '700 50px Eczar', '#e2bf72', [{ dy: 1, color: 'rgba(0,0,0,.8)' }]);
}

function bone(p: Pen, m: CalmMoment) {
  const win = stateOf(m) === 'win';
  if (win) glow(p, blockAt(16)(p), 26, 'rgba(226,191,114,.6)');
  castShadow(p, blockAt(16)(p), 'rgba(0,0,0,.4)', 20, 10);
  body(p);
  const g = p.createRadialGradient(-14.4, -24, 0, -14.4, -24, 110);
  g.addColorStop(0, '#fbf5e6');
  g.addColorStop(0.55, '#e6dbc0');
  g.addColorStop(1, '#b9a882');
  p.fillStyle = g;
  p.fill();
  const at = blockAt(16)(p);
  inset(p, at, 0, -4, 8, 'rgba(110,80,40,.35)');
  inset(p, at, 0, 3, 4, 'rgba(255,255,255,.8)');
  // Flecks in the bone
  p.fillStyle = 'rgba(120,90,50,.12)';
  for (const [x, y, r] of [[0.22, 0.7, 1.3], [0.74, 0.3, 1.3], [0.6, 0.82, 1.1], [0.3, 0.24, 1.1]]) {
    p.beginPath();
    p.arc(-H + x * S, -H + y * S, r, 0, Math.PI * 2);
    p.fill();
  }
  if (win) ring(p, 16, 3, '#e2bf72');
  const shadows: TextShadow[] = [
    { dy: -1, color: 'rgba(60,40,20,.5)' },
    { dy: 1, color: 'rgba(255,255,255,.7)' },
  ];
  face(p, m.face, '700 50px Eczar', win ? '#9a6b12' : '#4a3521', shadows);
}

/** A CSS linear gradient at 160 degrees over a box of side `side` centred on 0, 0 */
function grad160(p: Pen, side: number, stops: [number, string][]) {
  const a = (160 * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (side * (Math.abs(dx) + Math.abs(dy))) / 2;
  const g = p.createLinearGradient(-dx * half, -dy * half, dx * half, dy * half);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

function brass(p: Pen, m: CalmMoment) {
  const win = stateOf(m) === 'win';
  if (win) glow(p, blockAt(16)(p), 30, 'rgba(255,214,120,.75)');
  castShadow(p, blockAt(16)(p), 'rgba(0,0,0,.45)', 20, 10);
  body(p);
  p.fillStyle = grad160(p, S, [[0, '#f6dc94'], [0.28, '#c99a45'], [0.52, '#8a5d20'], [0.74, '#e9c77a'], [1, '#9b6c2a']]);
  p.fill();
  const at = blockAt(16)(p);
  inset(p, at, 0, 2, 0, 'rgba(255,245,210,.8)');
  inset(p, at, 0, -3, 0, 'rgba(60,35,5,.6)');
  // The plate set into it
  const plate = blockAt(11, 6)(p);
  p.beginPath();
  plate(0, 0);
  p.fillStyle = grad160(p, S - 12, [[0, '#e7c477'], [0.55, '#a87a32'], [1, '#dcb566']]);
  p.fill();
  inset(p, plate, 0, 2, 3, 'rgba(60,35,5,.55)');
  inset(p, plate, 0, -1, 0, 'rgba(255,240,200,.6)');
  if (win) ring(p, 16, 2, '#ffe7a6');
  face(p, m.face, '800 46px Archivo', '#4b3210', [
    { dy: -1, color: 'rgba(40,20,0,.6)' },
    { dy: 1, color: 'rgba(255,236,180,.8)' },
  ]);
  // A sheen crosses the plate when it wins
  if (win) {
    const s = clamp((m.t - m.winAt - 120) / 600);
    if (s > 0 && s < 1) {
      p.save();
      p.beginPath();
      plate(0, 0);
      p.clip();
      const x = -150 + 300 * s;
      const g = p.createLinearGradient(x - 40, -20, x + 40, 20);
      g.addColorStop(0, 'rgba(255,250,225,0)');
      g.addColorStop(0.5, 'rgba(255,250,225,.75)');
      g.addColorStop(1, 'rgba(255,250,225,0)');
      p.fillStyle = g;
      p.fillRect(-H, -H, S, S);
      p.restore();
    }
  }
}

/** Marble's veins, from the design's SVG (0-96 units, moved to the centre) */
const VEINS: { d: number[][]; w: number; a: number }[] = [
  { d: [[-6, 22], [18, 30, 30, 8, 52, 32], [74, 56, 78, 62, 104, 48]], w: 1.6, a: 0.75 },
  { d: [[-4, 26], [16, 33, 28, 16, 50, 37]], w: 0.6, a: 0.5 },
  { d: [[8, 104], [24, 74, 44, 84, 58, 58], [72, 32, 86, 34, 104, 14]], w: 1, a: 0.55 },
  { d: [[52, 32], [58, 46, 46, 58, 52, 76], [58, 94, 66, 92, 70, 104]], w: 0.7, a: 0.45 },
  { d: [[70, -4], [72, 12, 84, 16, 100, 20]], w: 0.6, a: 0.4 },
];

function marble(p: Pen, m: CalmMoment) {
  const win = stateOf(m) === 'win';
  if (win) glow(p, blockAt(16)(p), 26, 'rgba(216,170,79,.6)');
  castShadow(p, blockAt(16)(p), 'rgba(0,0,0,.4)', 20, 10);
  body(p);
  const g = p.createRadialGradient(-19.2, -28.8, 0, -19.2, -28.8, 115);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#dedad2');
  p.fillStyle = g;
  p.fill();
  p.save();
  body(p);
  p.clip();
  p.strokeStyle = '#7f8c86';
  for (const v of VEINS) {
    p.beginPath();
    const [[x0, y0], ...curves] = v.d;
    p.moveTo(x0 - H, y0 - H);
    for (const [a, b, c, d, e, f] of curves) p.bezierCurveTo(a - H, b - H, c - H, d - H, e - H, f - H);
    p.globalAlpha = v.a;
    p.lineWidth = v.w;
    p.stroke();
  }
  p.restore();
  const at = blockAt(16)(p);
  inset(p, at, 0, 2, 0, 'rgba(255,255,255,.9)');
  inset(p, at, 0, -3, 6, 'rgba(0,0,0,.18)');
  if (win) ring(p, 16, 3, '#d8aa4f');
  face(p, m.face, '700 50px Eczar', win ? '#8a6414' : '#1d3a31', [{ dy: 1, color: 'rgba(255,255,255,.9)' }]);
}

function neon(p: Pen, m: CalmMoment) {
  const win = stateOf(m) === 'win';
  const glowColor = win ? '#ffd24a' : m.seat;
  // Its glow around it
  const at = blockAt(16)(p);
  if (win) {
    glow(p, at, 60, 'rgba(255,210,74,.6)');
    glow(p, at, 30, '#ffd24a');
    glow(p, at, 8, '#fff');
  } else {
    glow(p, at, 18, glowColor);
    glow(p, at, 6, '#fff');
  }
  body(p);
  p.fillStyle = 'rgba(10,8,20,.55)';
  p.fill();
  // The glow inside it
  p.save();
  body(p);
  p.clip();
  body(p);
  p.strokeStyle = glowColor;
  p.lineWidth = 6;
  shadow(p, glowColor, win ? 18 : 14);
  p.stroke();
  p.restore();
  rr(p, -H + 1.5, -H + 1.5, S - 3, S - 3, 14.5);
  p.strokeStyle = win ? '#fff4c8' : '#fff';
  p.lineWidth = 3;
  p.stroke();
  p.save();
  p.globalAlpha = flickK(m) < 0.25 ? 0.55 : 1;
  face(p, m.face, '300 50px Archivo', '#fff', [
    { blur: 26, color: glowColor },
    { blur: 12, color: glowColor },
    { blur: 4, color: '#fff' },
  ]);
  p.restore();
}

const TUBE: [number, number, number, number] = [46, 46, 16, 16];

function nixie(p: Pen, m: CalmMoment) {
  const win = stateOf(m) === 'win';
  const tube = (dx: number, dy: number) => addRr(p, -H + dx, -H + dy, S, S, TUBE);
  if (win) glow(p, tube, 30, 'rgba(255,130,40,.55)');
  castShadow(p, tube, 'rgba(0,0,0,.5)', 20, 10);
  block(p, TUBE);
  const g = p.createRadialGradient(0, -4.8, 0, 0, -4.8, 72);
  g.addColorStop(0, '#2a1d16');
  g.addColorStop(1, '#0c0908');
  p.fillStyle = g;
  p.fill();
  p.save();
  block(p, TUBE);
  p.clip();
  // The mesh in front of the digits
  p.fillStyle = 'rgba(255,255,255,.06)';
  for (let x = 3; x < S; x += 6) {
    for (let y = 3; y < S; y += 6) {
      p.beginPath();
      p.arc(x - H, y - H, 1, 0, Math.PI * 2);
      p.fill();
    }
  }
  // Glass catching the light at the sides
  const side = p.createLinearGradient(-H, 0, H, 0);
  side.addColorStop(0, 'rgba(255,255,255,.16)');
  side.addColorStop(0.22, 'rgba(255,255,255,0)');
  side.addColorStop(0.78, 'rgba(255,255,255,0)');
  side.addColorStop(1, 'rgba(255,255,255,.1)');
  p.fillStyle = side;
  p.fillRect(-H, -H, S, S);
  p.restore();
  inset(p, tube, 0, 8, 14, 'rgba(255,255,255,.05)');
  p.save();
  rr(p, -H + 0.5, -H + 0.5, S - 1, S - 1, [45.5, 45.5, 15.5, 15.5]);
  p.strokeStyle = win ? 'rgba(255,200,150,.3)' : 'rgba(255,255,255,.14)';
  p.lineWidth = 1;
  p.stroke();
  p.restore();
  // The unlit 8 behind, then the lit digit
  face(p, 8, '300 54px Archivo', 'rgba(255,160,90,.08)');
  const k = flickK(m);
  p.save();
  p.globalAlpha = k < 0.35 ? 0.35 + k * 1.8 : 1;
  face(p, m.face, '300 54px Archivo', '#ff9a4a', win
    ? [{ blur: 34, color: 'rgba(255,140,40,.95)' }, { blur: 14, color: '#ffa040' }, { blur: 4, color: '#fff0d8' }]
    : [{ blur: 22, color: 'rgba(255,100,30,.8)' }, { blur: 10, color: '#ff7a2a' }, { blur: 3, color: '#ffd2a0' }]);
  p.restore();
}

/** A split-flap half: top or bottom card, its digit clipped to it */
function flapHalf(p: Pen, top: boolean, value: number, color: string, squash = 1) {
  const y = top ? -H + 4 : 1;
  p.save();
  if (squash !== 1) {
    // The falling flap folds at the hinge
    p.translate(0, -1);
    p.scale(1, squash);
    p.translate(0, 1);
  }
  rr(p, -H + 4, y, S - 8, 43, 6);
  const g = p.createLinearGradient(0, y, 0, y + 43);
  g.addColorStop(0, top ? '#2a2b2f' : '#1f2023');
  g.addColorStop(1, top ? '#222326' : '#26272b');
  p.fillStyle = g;
  p.fill();
  rr(p, -H + 4, y, S - 8, 43, 6);
  p.clip();
  face(p, value, '800 54px Archivo', color, [], 3);
  p.restore();
}

function flap(p: Pen, m: CalmMoment) {
  const state = stateOf(m);
  const win = state === 'win';
  const color = win ? '#f2c14e' : '#f2efe9';
  const r = 10;
  if (win) glow(p, blockAt(r)(p), 24, 'rgba(242,193,78,.6)');
  castShadow(p, blockAt(r)(p), 'rgba(0,0,0,.5)', 18, 10);
  body(p, r);
  p.fillStyle = '#1b1c1f';
  p.fill();
  const rolling = state === 'roll' && m.t > 0;
  const f = rolling ? Math.min(1, m.since / Math.min(m.interval, 120)) : 1;
  flapHalf(p, true, m.face, color);
  flapHalf(p, false, f < 0.5 ? m.prev : m.face, color);
  if (f < 0.5) flapHalf(p, true, m.prev, color, Math.cos(f * Math.PI));
  // The hinge and its pins
  p.fillStyle = '#0b0b0c';
  p.fillRect(-H, -1, S, 2);
  p.fillStyle = '#3a3b40';
  p.fillRect(-H + 2, -4, 4, 8);
  p.fillRect(H - 6, -4, 4, 8);
  rr(p, -H + 0.5, -H + 0.5, S - 1, S - 1, r - 0.5);
  p.strokeStyle = 'rgba(255,255,255,.08)';
  p.lineWidth = 1;
  p.stroke();
  if (win) ring(p, r, 2, '#f2c14e');
}

const SKINS: Record<CalmDieId, (p: Pen, m: CalmMoment) => void> = { standard, obsidian, bone, brass, marble, neon, nixie, flap };

/** Draw a calm die centred on 0, 0 in its own 96 units, moving as it rolls, lands and wins */
export function drawCalmDie(p: Pen, id: CalmDieId, m: CalmMoment) {
  const { rotate, scale } = calmMotion(id, m);
  p.save();
  p.rotate(rotate);
  p.scale(scale, scale);
  SKINS[id](p, m);
  p.restore();
}
