/**
 * The colour-pair dice: ten dice, each split corner to corner between two colours' materials (pearl,
 * sea glass, obsidian, ember, jade) with a glowing seam, and each themed on the deck style its pair
 * is known for: props behind it, on it and in front of it at rest, and its own win.
 *
 * Ported from Milo's fx/pairs.js with its numbers kept. Milo draws the die at 84 in a 230 by 170
 * seat, so these are drawn in units where the die is 84. His roll lands at 1400 and wins at 2000;
 * here they are `land` and `win` in the moment. Positions he set in his seat are kept in proportion.
 */
import type { PairDieId } from './catalog';
import { clamp, out3, rr, seg } from './kit';
import { TAU, type LoudMoment } from './loud';
import type { Pen } from './pen';

/** The pair die's side in its own units */
export const PAIR_S = 84;
const S = PAIR_S;

type Colour = 'w' | 'u' | 'b' | 'r' | 'g';

/** Milo's seeded list for the pairs: a seed mixed and stepped once before the first number */
const mk = (seed: number) => {
  let s = seed * 977 + 13;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  r();
  return r;
};

const outBackish = (x: number) => {
  x = clamp(x);
  return x <= 0 ? 0 : 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
};

/** Each colour's glow, as r,g,b */
const GLOW: Record<Colour, string> = {
  w: '255,236,170',
  u: '120,210,255',
  b: '214,206,192',
  r: '255,120,50',
  g: '130,230,120',
};

interface Scene {
  p: Pen;
  m: LoudMoment;
  t: number;
  CX: number;
  CY: number;
  W: number;
  H: number;
}

interface PairMotion {
  y: number;
  r: number;
  sx: number;
  sy: number;
  win: number;
}

function pairMotion(m: LoudMoment): PairMotion {
  const { t } = m;
  const p = clamp(t / m.land);
  const hop = t < m.land ? Math.abs(Math.sin(t / 150)) * 20 * (1 - p) : 0;
  const spin = t < m.land ? (1 - out3(p)) * Math.PI * 4 : 0;
  const land = seg(t, m.land, m.land + 300);
  const sq = t >= m.land ? Math.sin(land * Math.PI) * (1 - land) : 0;
  const win = out3(seg(t, m.win, m.win + 360));
  return { y: -hop - win * 4, r: spin, sx: 1 + sq * 0.28 + win * 0.1, sy: 1 - sq * 0.24 + win * 0.1, win };
}

const body = (p: Pen) => rr(p, -S / 2, -S / 2, S, S, 20);

const dot = (p: Pen, x: number, y: number, r: number) => {
  p.beginPath();
  p.arc(x, y, r, 0, TAU);
  p.fill();
};

/** Each colour's material, painted over the die's half it's clipped to */
const PAINT: Record<Colour, (p: Pen, t: number) => void> = {
  // Pearl with gold filigree
  w(p) {
    const g = p.createRadialGradient(-20, -24, 4, 0, 0, 70);
    g.addColorStop(0, '#fffdf7');
    g.addColorStop(0.7, '#efe6d2');
    g.addColorStop(1, '#d6c6a0');
    p.fillStyle = g;
    p.fillRect(-S, -S, S * 2, S * 2);
    p.strokeStyle = 'rgba(190,146,50,.6)';
    p.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const x = -30 + i * 20;
      const y = -26 + (i & 1) * 18;
      p.beginPath();
      p.arc(x, y, 9, 0.4, 5.2);
      p.stroke();
      p.beginPath();
      p.arc(x + 4, y + 2, 4, 3.5, 8.5);
      p.stroke();
    }
    p.fillStyle = 'rgba(255,255,255,.5)';
    p.beginPath();
    p.ellipse(-18, -22, 16, 7, -0.6, 0, TAU);
    p.fill();
  },
  // Sea glass with moving waves
  u(p, t) {
    const g = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    g.addColorStop(0, '#9be3f6');
    g.addColorStop(0.5, '#3a9bd4');
    g.addColorStop(1, '#16467e');
    p.fillStyle = g;
    p.fillRect(-S, -S, S * 2, S * 2);
    p.strokeStyle = 'rgba(230,250,255,.45)';
    p.lineWidth = 1.3;
    for (let i = 0; i < 9; i++) {
      const y = -S / 2 + i * 11;
      const ph = t / 400 + i * 0.8;
      p.beginPath();
      for (let x = -S / 2; x <= S / 2; x += 4) {
        if (x > -S / 2) p.lineTo(x, y + Math.sin(x / 9 + ph) * 2.6);
        else p.moveTo(x, y + Math.sin(x / 9 + ph) * 2.6);
      }
      p.stroke();
    }
  },
  // Obsidian with bone-white cracks
  b(p) {
    const g = p.createRadialGradient(-18, -22, 4, 0, 0, 74);
    g.addColorStop(0, '#3a3540');
    g.addColorStop(1, '#09080b');
    p.fillStyle = g;
    p.fillRect(-S, -S, S * 2, S * 2);
    p.strokeStyle = 'rgba(232,224,206,.55)';
    p.lineWidth = 1.1;
    const r = mk(5);
    for (let k = 0; k < 5; k++) {
      let x = (r() - 0.5) * S;
      let y = (r() - 0.5) * S;
      p.beginPath();
      p.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        x += (r() - 0.5) * 26;
        y += (r() - 0.5) * 26;
        p.lineTo(x, y);
      }
      p.stroke();
    }
    p.fillStyle = 'rgba(255,255,255,.07)';
    p.beginPath();
    p.ellipse(-16, -24, 20, 5, -0.6, 0, TAU);
    p.fill();
  },
  // Ember with flames and glowing cracks
  r(p, t) {
    const g = p.createRadialGradient(0, 18, 4, 0, 0, 74);
    g.addColorStop(0, '#ffb04a');
    g.addColorStop(0.5, '#e2421a');
    g.addColorStop(1, '#6e0e04');
    p.fillStyle = g;
    p.fillRect(-S, -S, S * 2, S * 2);
    for (let i = 0; i < 7; i++) {
      const x = -S / 2 + 6 + i * 13;
      const h = 22 + 12 * Math.sin(t / 110 + i * 1.9);
      const fg = p.createLinearGradient(0, S / 2, 0, S / 2 - h * 1.6);
      fg.addColorStop(0, 'rgba(255,220,120,.55)');
      fg.addColorStop(1, 'rgba(255,120,30,0)');
      p.fillStyle = fg;
      p.beginPath();
      p.moveTo(x - 7, S / 2);
      p.quadraticCurveTo(x + 4 * Math.sin(t / 90 + i), S / 2 - h, x + 1, S / 2 - h * 1.6);
      p.quadraticCurveTo(x + 4, S / 2 - h * 0.6, x + 7, S / 2);
      p.fill();
    }
    const r = mk(9);
    p.save();
    p.strokeStyle = `rgba(255,214,120,${0.55 + 0.3 * Math.sin(t / 140)})`;
    p.lineWidth = 1.3;
    p.lineJoin = 'round';
    for (let k = 0; k < 5; k++) {
      let x = (r() - 0.5) * S;
      let y = (r() - 0.5) * S;
      p.beginPath();
      p.moveTo(x, y);
      for (let j = 0; j < 3; j++) {
        x += (r() - 0.5) * 24;
        y += (r() - 0.5) * 24;
        p.lineTo(x, y);
      }
      p.stroke();
    }
    p.restore();
    for (let i = 0; i < 12; i++) {
      const x = (r() - 0.5) * S;
      const y = (r() - 0.5) * S;
      const a = 0.4 + 0.6 * Math.abs(Math.sin(t / 160 + i * 2.3));
      p.fillStyle = `rgba(255,236,170,${a})`;
      p.fillRect(x, y, 1.8, 1.8);
    }
  },
  // Jade with leaf veins
  g(p) {
    const g = p.createRadialGradient(-18, -22, 4, 0, 0, 74);
    g.addColorStop(0, '#9ee0a0');
    g.addColorStop(0.55, '#3a9a58');
    g.addColorStop(1, '#14522a');
    p.fillStyle = g;
    p.fillRect(-S, -S, S * 2, S * 2);
    p.strokeStyle = 'rgba(220,255,210,.45)';
    p.lineWidth = 1.2;
    p.beginPath();
    p.moveTo(-S / 2, S / 2);
    p.lineTo(S / 2, -S / 2);
    p.stroke();
    for (let i = 1; i < 6; i++) {
      const k = i / 6;
      const x = -S / 2 + k * S;
      const y = S / 2 - k * S;
      p.beginPath();
      p.moveTo(x, y);
      p.quadraticCurveTo(x - 4, y - 14, x - 14, y - 18);
      p.stroke();
      p.beginPath();
      p.moveTo(x, y);
      p.quadraticCurveTo(x + 14, y + 4, x + 18, y + 14);
      p.stroke();
    }
  },
};

// ---- the themes' props ----

function wing(p: Pen, x: number, y: number, dir: number, open: number, size: number, fill: string, edge: string) {
  p.save();
  p.translate(x, y);
  p.scale(dir, 1);
  for (let row = 0; row < 3; row++) {
    const n = 7 - row * 2;
    for (let i = n - 1; i >= 0; i--) {
      const k = i / (n - 1);
      const a = -1.45 + open * (0.25 + k * 1.75) + (1 - open) * k * 0.35 + row * 0.08;
      const len = size * (1 - row * 0.3) * (0.55 + 0.45 * Math.sin(0.4 + k * 2.2));
      p.save();
      p.rotate(a);
      p.beginPath();
      p.ellipse(len / 2, 0, len / 2, size * (0.08 - row * 0.012), 0, 0, TAU);
      p.fillStyle = fill;
      p.fill();
      p.strokeStyle = edge;
      p.lineWidth = 0.7;
      p.stroke();
      p.restore();
    }
  }
  p.restore();
}

/** A sword along +x from its pommel at 0 */
function sword(p: Pen, len: number, steel = '#dfe6ee') {
  p.fillStyle = '#6b4a2a';
  p.fillRect(6, -2.6, 16, 5.2);
  p.fillStyle = '#c9a046';
  dot(p, 4, 0, 4.4);
  p.fillRect(22, -10, 5, 20);
  const g = p.createLinearGradient(0, -5, 0, 5);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, steel);
  g.addColorStop(1, '#8a96a4');
  p.fillStyle = g;
  p.beginPath();
  p.moveTo(27, -4.5);
  p.lineTo(len - 10, -4.5);
  p.lineTo(len, 0);
  p.lineTo(len - 10, 4.5);
  p.lineTo(27, 4.5);
  p.closePath();
  p.fill();
  p.strokeStyle = 'rgba(80,90,100,.6)';
  p.lineWidth = 0.8;
  p.beginPath();
  p.moveTo(29, 0);
  p.lineTo(len - 12, 0);
  p.stroke();
}

/** A card's back, centred */
function card(p: Pen, w: number, h: number, face = '#1d2a4a') {
  rr(p, -w / 2, -h / 2, w, h, 3);
  p.fillStyle = face;
  p.fill();
  p.strokeStyle = '#e8e2d4';
  p.lineWidth = 1.6;
  p.stroke();
  p.strokeStyle = 'rgba(140,190,255,.55)';
  p.lineWidth = 1;
  rr(p, -w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 2);
  p.stroke();
  p.beginPath();
  p.moveTo(0, -h / 4);
  p.lineTo(w / 5, 0);
  p.lineTo(0, h / 4);
  p.lineTo(-w / 5, 0);
  p.closePath();
  p.stroke();
}

/** A little soldier token */
function pawn(p: Pen, x: number, y: number, s: number, fill: string, edge: string) {
  p.save();
  p.translate(x, y);
  p.scale(s, s);
  p.fillStyle = edge;
  dot(p, 0, 0, 11);
  p.fillStyle = fill;
  dot(p, 0, 0, 9);
  p.fillStyle = edge;
  dot(p, 0, -3, 2.8);
  p.beginPath();
  p.moveTo(-4.5, 6);
  p.quadraticCurveTo(0, -2, 4.5, 6);
  p.closePath();
  p.fill();
  p.restore();
}

function bone(p: Pen, x: number, y: number, len: number, a: number, fill: string) {
  p.save();
  p.translate(x, y);
  p.rotate(a);
  p.fillStyle = fill;
  p.fillRect(-len / 2, -1.8, len, 3.6);
  for (const s of [-1, 1]) {
    p.beginPath();
    p.arc((s * len) / 2, -2.2, 2.6, 0, TAU);
    p.arc((s * len) / 2, 2.2, 2.6, 0, TAU);
    p.fill();
  }
  p.restore();
}

/** A jagged bolt from one point to another */
function zig(p: Pen, x0: number, y0: number, x1: number, y1: number, seed: number, color: string, wid: number) {
  const r = mk(seed);
  p.strokeStyle = color;
  p.lineWidth = wid;
  p.beginPath();
  p.moveTo(x0, y0);
  for (let i = 1; i < 7; i++) {
    const k = i / 7;
    p.lineTo(x0 + (x1 - x0) * k + (r() - 0.5) * 14, y0 + (y1 - y0) * k + (r() - 0.5) * 14);
  }
  p.lineTo(x1, y1);
  p.stroke();
}

function flame(p: Pen, x: number, y: number, h: number, ph: number) {
  const g = p.createLinearGradient(0, y, 0, y - h);
  g.addColorStop(0, '#fff3b0');
  g.addColorStop(0.5, '#ff9a2a');
  g.addColorStop(1, 'rgba(230,40,10,0)');
  p.fillStyle = g;
  p.beginPath();
  p.moveTo(x - 4, y);
  p.quadraticCurveTo(x - 5 + Math.sin(ph) * 2, y - h * 0.55, x + Math.sin(ph * 1.3) * 2, y - h);
  p.quadraticCurveTo(x + 5, y - h * 0.5, x + 4, y);
  p.fill();
}

/** A +1 counter */
function chip(p: Pen, x: number, y: number, col: string) {
  p.save();
  p.translate(x, y);
  p.fillStyle = col;
  dot(p, 0, 0, 12);
  p.strokeStyle = '#eafff4';
  p.lineWidth = 2;
  p.stroke();
  p.font = '800 11px Archivo';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillStyle = '#fff';
  p.fillText('+1', 0, 1);
  p.restore();
}

/** An orb of light or shadow */
function orb(p: Pen, x: number, y: number, r: number, isLight: boolean) {
  const g = p.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, isLight ? 'rgba(255,246,200,1)' : 'rgba(40,30,40,.95)');
  g.addColorStop(1, isLight ? 'rgba(255,230,150,0)' : 'rgba(20,14,20,0)');
  p.fillStyle = g;
  dot(p, x, y, r);
}

const rock = (p: Pen) => {
  p.beginPath();
  p.moveTo(-8, 4);
  p.lineTo(-5, -5);
  p.lineTo(3, -8);
  p.lineTo(9, -1);
  p.lineTo(7, 5);
  p.closePath();
  p.fill();
};

interface Theme {
  /** Behind the die, in the seat */
  back?(s: Scene, mo: PairMotion): void;
  /** Behind the die, turning with it */
  under?(s: Scene, mo: PairMotion): void;
  /** On the die's edge, turning with it */
  rim?(s: Scene, mo: PairMotion): void;
  /** Over the die, in the seat */
  front?(s: Scene, mo: PairMotion): void;
  shake?(s: Scene): number;
  lift?(s: Scene, mo: PairMotion): number;
  /** How much bigger the die is drawn */
  grow?(s: Scene, mo: PairMotion): number;
}

const THEMES: Record<string, Theme> = {
  // Red-White, Equipment: a sword behind the die and a steel rim; the win raises a shield and the blade flashes
  rw: {
    back({ p, t, m, CX, CY }, mo) {
      if (!mo.win) return;
      const k = out3(seg(t, m.win, m.win + 500));
      p.save();
      p.translate(CX, CY - 4);
      p.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
      p.globalAlpha = k;
      p.beginPath();
      p.moveTo(0, -78);
      p.quadraticCurveTo(56, -76, 62, -50);
      p.quadraticCurveTo(60, 20, 0, 76);
      p.quadraticCurveTo(-60, 20, -62, -50);
      p.quadraticCurveTo(-56, -76, 0, -78);
      p.closePath();
      const g = p.createLinearGradient(-60, -80, 60, 80);
      g.addColorStop(0, '#f4f6f8');
      g.addColorStop(0.5, '#a8b2bc');
      g.addColorStop(1, '#5e6872');
      p.fillStyle = g;
      p.fill();
      p.strokeStyle = '#d4a63a';
      p.lineWidth = 5;
      p.stroke();
      p.strokeStyle = '#b8302a';
      p.lineWidth = 7;
      p.beginPath();
      p.moveTo(0, -74);
      p.lineTo(0, 72);
      p.stroke();
      p.restore();
      for (let i = 0; i < 18; i++) {
        const r = mk(300 + i);
        const a = r() * 6.28;
        const kk = seg(t, m.win + 120, m.win + 700 + r() * 300);
        if (!kk || kk >= 1) continue;
        const d = 30 + 80 * out3(kk);
        p.strokeStyle = `rgba(255,${(200 + r() * 55) | 0},120,${1 - kk})`;
        p.lineWidth = 2;
        p.beginPath();
        p.moveTo(CX + Math.cos(a) * d, CY + Math.sin(a) * d * 0.7);
        p.lineTo(CX + Math.cos(a) * (d + 9), CY + Math.sin(a) * (d + 9) * 0.7);
        p.stroke();
      }
    },
    under({ p, t, m }, mo) {
      p.save();
      p.rotate(Math.PI / 4 + Math.PI);
      p.translate(-S * 0.98, 0);
      sword(p, S * 1.98);
      p.restore();
      if (mo.win) {
        const gk = seg(t, m.win + 200, m.win + 700);
        if (gk > 0 && gk < 1) {
          p.save();
          p.rotate(Math.PI * 1.25);
          const x = -S * 0.98 + 30 + gk * S * 1.6;
          const g = p.createRadialGradient(x, 0, 1, x, 0, 16);
          g.addColorStop(0, 'rgba(255,255,255,1)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          p.fillStyle = g;
          p.fillRect(x - 16, -16, 32, 32);
          p.restore();
        }
      }
    },
    rim({ p }) {
      const g = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
      g.addColorStop(0, '#eef2f6');
      g.addColorStop(0.5, '#7c8794');
      g.addColorStop(1, '#d8dee4');
      p.strokeStyle = g;
      p.lineWidth = 5;
      body(p);
      p.stroke();
      p.fillStyle = '#e8ecf0';
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const inset = x && y ? 8 : 0;
        dot(p, x * (S / 2 - inset), y * (S / 2 - inset), 2.2);
      }
    },
  },
  // White-Blue, Fliers: little wings that open wide on a win, with clouds rushing past below
  wu: {
    lift: ({ t }, mo) => mo.win * (10 + 3 * Math.sin(t / 200)),
    back({ p, t, W, H }, mo) {
      const n = mo.win ? 7 : 3;
      const sp = mo.win ? 3.2 : 0.6;
      for (let i = 0; i < n; i++) {
        const r = mk(400 + i);
        const y = ((40 + r() * 120) * H) / 170;
        const x = ((r() * W + (t / 10) * sp * (0.6 + r())) % (W + 120)) - 60;
        const s = 0.7 + r() * 0.7;
        p.fillStyle = `rgba(255,255,255,${mo.win ? 0.85 : 0.45})`;
        for (const [dx, dy, rad] of [[0, 0, 22], [18, -6, 16], [-18, -3, 14], [8, 6, 16]]) dot(p, x + dx * s, y + dy * s, rad * s);
      }
    },
    under({ p, t, m }, mo) {
      const op = mo.win ? 0.3 + 0.7 * out3(seg(t, m.win, m.win + 500)) : 0.12;
      const f = Math.sin(t / (mo.win ? 110 : 260)) * 0.12;
      wing(p, -S * 0.44, -6, -1, op + f, 34 + 26 * op, '#fbfdff', 'rgba(70,140,200,.55)');
      wing(p, S * 0.44, -6, 1, op + f, 34 + 26 * op, '#fbfdff', 'rgba(70,140,200,.55)');
    },
  },
  // Blue-Black, Mill: a deck behind the die; on a win the cards peel off the top and spiral into a dark well
  ub: {
    back({ p, t, W }, mo) {
      if (!mo.win) return;
      const wx = W - 34;
      const wy = 34;
      for (let i = 0; i < 4; i++) {
        const g = p.createRadialGradient(wx, wy, 2, wx, wy, 40 - i * 6);
        g.addColorStop(0, `rgba(4,6,14,${0.9 * mo.win})`);
        g.addColorStop(1, 'rgba(4,6,14,0)');
        p.fillStyle = g;
        dot(p, wx, wy, 44);
      }
      p.strokeStyle = `rgba(120,190,255,${0.55 * mo.win})`;
      p.lineWidth = 1.4;
      for (let j = 0; j < 3; j++) {
        p.beginPath();
        for (let a = 0; a < 9; a += 0.2) {
          const rad = 34 - a * 3.6;
          const x = wx + Math.cos(a + t / 200 + j * 2.1) * rad;
          const y = wy + Math.sin(a + t / 200 + j * 2.1) * rad * 0.8;
          if (a) p.lineTo(x, y);
          else p.moveTo(x, y);
        }
        p.stroke();
      }
    },
    under({ p }) {
      for (const [x, y, a] of [[-14, -10, -0.22], [-8, -6, -0.1]]) {
        p.save();
        p.translate(x, y);
        p.rotate(a);
        card(p, S * 0.78, S * 1.04);
        p.restore();
      }
    },
    front({ p, t, m, CX, CY, W }, mo) {
      if (!mo.win) return;
      const wx = W - 34;
      const wy = 34;
      for (let i = 0; i < 10; i++) {
        const st = m.win + 60 + i * 110;
        const k = seg(t, st, st + 650);
        if (!k || k >= 1) continue;
        const e = k * k;
        const x = CX + (wx - CX) * e + Math.sin(k * 6) * 22 * (1 - k);
        const y = CY - 20 + (wy - CY + 20) * e - Math.sin(k * 3.1) * 30;
        const s = 1 - 0.8 * k;
        p.save();
        p.translate(x, y);
        p.rotate(k * 9 + i);
        p.scale(s * Math.max(0.15, Math.abs(Math.cos(k * 8))), s);
        card(p, 26, 36);
        p.restore();
      }
    },
  },
  // Black-Red, Sacrifice: candles either side; on a win they flare and a ring burns on the floor, embers rising
  br: {
    back({ p, t, m, CX, CY }, mo) {
      const fy = CY + S / 2 - 2;
      if (mo.win) {
        const k = out3(seg(t, m.win, m.win + 500));
        p.save();
        p.translate(CX, fy);
        p.scale(1, 0.32);
        p.shadowColor = '#ff3a1a';
        p.shadowBlur = 16 * k;
        p.strokeStyle = `rgba(255,70,30,${k})`;
        p.lineWidth = 4;
        p.beginPath();
        p.arc(0, 0, 96 * k, 0, TAU);
        p.stroke();
        p.beginPath();
        p.arc(0, 0, 78 * k, 0, TAU);
        p.stroke();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * 6.28 + t / 900;
          p.beginPath();
          p.moveTo(Math.cos(a) * 80 * k, Math.sin(a) * 80 * k);
          p.lineTo(Math.cos(a) * 94 * k, Math.sin(a) * 94 * k);
          p.stroke();
        }
        p.restore();
        for (let i = 0; i < 22; i++) {
          const r = mk(500 + i);
          const born = m.win + r() * 1200;
          const kk = (t - born) / 900;
          if (kk < 0 || kk > 1) continue;
          p.fillStyle = `rgba(255,${(120 + r() * 100) | 0},40,${1 - kk})`;
          p.fillRect(CX + (r() - 0.5) * 190 + Math.sin(kk * 6 + i) * 6, fy - kk * 130, 2.2, 2.2);
        }
      }
      for (const s of [-1, 1]) {
        const x = CX + s * 82;
        const h = 34;
        p.fillStyle = '#efe4cf';
        p.fillRect(x - 6, fy - h, 12, h);
        p.fillStyle = '#1a1214';
        p.fillRect(x - 9, fy - 3, 18, 5);
        p.fillStyle = 'rgba(160,20,20,.85)';
        p.beginPath();
        p.moveTo(x - 6, fy - h);
        p.lineTo(x + 6, fy - h);
        p.lineTo(x + 6, fy - h + 6);
        p.quadraticCurveTo(x + 3, fy - h + 14, x + 1, fy - h + 6);
        p.lineTo(x - 6, fy - h + 4);
        p.fill();
        flame(p, x, fy - h - 1, (mo.win ? 30 : 13) + 3 * Math.sin(t / 70 + s), t / 60 + s * 3);
      }
    },
  },
  // Red-Green, Stompy: rocks at its base; a win stamps the table, cracks run out and rocks jump
  rg: {
    shake({ t, m }) {
      const k = seg(t, m.win, m.win + 420);
      return k > 0 && k < 1 ? Math.sin(k * 46) * 6 * (1 - k) : 0;
    },
    back({ p, t, m, CX, CY, H }, mo) {
      if (!mo.win) {
        [[-58, 4, 1], [52, 6, 0.8], [-44, 8, 0.6], [66, 4, 0.55]].forEach(([dx, dy, sc], i) => {
          p.save();
          p.translate(CX + dx, CY + S / 2 + dy - 4);
          p.scale(sc, sc);
          p.fillStyle = i % 2 ? '#6b4a2e' : '#4e5a3a';
          rock(p);
          p.restore();
        });
        return;
      }
      const by = CY + S / 2 - 2;
      const k = out3(seg(t, m.win, m.win + 380));
      p.save();
      p.strokeStyle = 'rgba(40,20,6,.85)';
      p.lineWidth = 3;
      p.lineJoin = 'round';
      for (let i = 0; i < 9; i++) {
        const r = mk(600 + i);
        const a = Math.PI + (i / 8) * Math.PI + (r() - 0.5) * 0.3;
        let x = CX;
        let y = by;
        p.beginPath();
        p.moveTo(x, y);
        for (let j = 1; j <= 5; j++) {
          const d = (j / 5) * (60 + r() * 70) * k;
          x = CX + Math.cos(a) * d * 1.4 + (r() - 0.5) * 10;
          y = by + Math.sin(a) * d * 0.35 + (r() - 0.5) * 6;
          p.lineTo(x, Math.min(H - 2, y));
        }
        p.stroke();
      }
      // Milo's glow runs down the last crack
      p.strokeStyle = `rgba(255,140,40,${0.7 * k})`;
      p.lineWidth = 1.2;
      p.stroke();
      p.restore();
      for (let i = 0; i < 12; i++) {
        const r = mk(650 + i);
        const x0 = CX + (r() - 0.5) * 200;
        const kk = seg(t, m.win + r() * 150, m.win + 700 + r() * 200);
        if (!kk || kk >= 1) continue;
        const y = by + 6 - Math.sin(kk * Math.PI) * (40 + r() * 50);
        p.save();
        p.translate(x0, y);
        p.rotate(kk * 6);
        p.fillStyle = r() > 0.5 ? '#6b4a2e' : '#4e5a3a';
        p.beginPath();
        p.moveTo(-6, -3);
        p.lineTo(-1, -7);
        p.lineTo(6, -4);
        p.lineTo(5, 4);
        p.lineTo(-4, 6);
        p.closePath();
        p.fill();
        p.restore();
      }
    },
  },
  // Green-White, Tokens: two little tokens beside it; on a win more pop up around the die, doubling
  gw: {
    back({ p, t, m, CX, CY, H }, mo) {
      if (!mo.win) {
        pawn(p, CX - 66, CY + S / 2 - 8, 0.8, '#fffaf0', '#3a8a4a');
        pawn(p, CX + 66, CY + S / 2 - 8, 0.8, '#7cc77e', '#f3ecd8');
        return;
      }
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.75 + Math.floor(i / 2) * 0.36);
        const ring = i < 8 ? 1 : 1.25;
        const x = CX + Math.cos(a) * 92 * ring;
        const y = CY + 4 + Math.sin(a) * 52 * ring;
        const wave = i < 1 ? 0 : i < 2 ? 1 : i < 4 ? 2 : i < 8 ? 3 : 4;
        const k = seg(t, m.win + 80 + wave * 180 + (i % 2) * 40, m.win + 360 + wave * 180 + (i % 2) * 40);
        if (!k) continue;
        pawn(p, x, Math.min(H - 12, y), 0.95 * outBackish(k), i % 2 ? '#fffaf0' : '#7cc77e', i % 2 ? '#3a8a4a' : '#f3ecd8');
      }
    },
  },
  // White-Black, Lifedrain: a light and a dark orb circling; on a win light and shadow stream in and the die pulses
  wb: {
    grow: ({ t, m }, mo) => (mo.win ? 0.05 * Math.max(0, Math.sin((t - m.win) / 150)) : 0),
    back({ p, t, m, CX, CY }, mo) {
      if (!mo.win) {
        for (const [o, isLight] of [[0, true], [Math.PI, false]] as const) {
          const a = t / 700 + o;
          orb(p, CX + Math.cos(a) * 74, CY + Math.sin(a) * 36, 8, isLight);
        }
        return;
      }
      for (let i = 0; i < 18; i++) {
        const r = mk(700 + i);
        const st = m.win + r() * 900;
        const k = seg(t, st, st + 600);
        if (!k || k >= 1) continue;
        const a = r() * 6.28;
        const d = 140 * (1 - k * k);
        const x = CX + Math.cos(a) * d * 1.2;
        const y = CY + Math.sin(a) * d * 0.7;
        const isLight = i % 2 === 1;
        orb(p, x, y, 9, isLight);
        p.strokeStyle = isLight ? `rgba(255,240,190,${0.5 * (1 - k)})` : `rgba(30,20,30,${0.5 * (1 - k)})`;
        p.lineWidth = 2;
        p.beginPath();
        p.moveTo(x, y);
        p.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 12);
        p.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const k = seg(t, m.win + 500 + i * 300, m.win + 1000 + i * 300);
        if (!k || k >= 1) continue;
        p.strokeStyle = `rgba(255,240,200,${0.8 * (1 - k)})`;
        p.lineWidth = 3 * (1 - k) + 0.5;
        p.beginPath();
        p.arc(CX, CY, 46 + 50 * k, 0, TAU);
        p.stroke();
      }
    },
  },
  // Blue-Red, Spells: a turning spell circle behind the die; on a win it flares and throws lightning
  ur: {
    back({ p, t, m, CX, CY }, mo) {
      const k = mo.win ? out3(seg(t, m.win, m.win + 450)) : 0;
      const R = 58 + 30 * k;
      const sp = t / (mo.win ? 300 : 1400);
      p.save();
      p.translate(CX, CY);
      p.globalAlpha = 0.55 + 0.45 * k;
      p.shadowColor = '#7ad8ff';
      p.shadowBlur = 6 + 10 * k;
      p.strokeStyle = '#bfefff';
      p.lineWidth = 1.6;
      p.beginPath();
      p.arc(0, 0, R, 0, TAU);
      p.stroke();
      p.beginPath();
      p.arc(0, 0, R - 9, 0, TAU);
      p.stroke();
      for (let i = 0; i < 6; i++) {
        const a = sp + (i * Math.PI) / 3;
        p.save();
        p.translate(Math.cos(a) * (R - 4.5), Math.sin(a) * (R - 4.5));
        p.rotate(a);
        p.strokeStyle = i % 2 ? '#ffb070' : '#bfefff';
        p.beginPath();
        if (i % 2) {
          p.moveTo(0, -4);
          p.lineTo(4, 3);
          p.lineTo(-4, 3);
        } else {
          p.moveTo(0, -4);
          p.lineTo(4, 0);
          p.lineTo(0, 4);
          p.lineTo(-4, 0);
        }
        p.closePath();
        p.stroke();
        p.restore();
      }
      p.rotate(-sp * 1.6);
      p.strokeStyle = 'rgba(255,170,100,.8)';
      p.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = i * 2.094;
        if (i) p.lineTo(Math.cos(a) * (R - 9), Math.sin(a) * (R - 9));
        else p.moveTo(Math.cos(a) * (R - 9), Math.sin(a) * (R - 9));
      }
      p.stroke();
      p.restore();
      if (mo.win && t > m.win + 250 && t < m.win + 1300) {
        const ph = Math.floor((t - m.win) / 90);
        for (let i = 0; i < 3; i++) {
          const r = mk(800 + ph * 3 + i);
          const a = r() * 6.28;
          const ex = CX + Math.cos(a) * 160;
          const ey = CY + Math.sin(a) * 110;
          p.save();
          p.shadowColor = '#9ae6ff';
          p.shadowBlur = 10;
          zig(p, CX + Math.cos(a) * R, CY + Math.sin(a) * R, ex, ey, 820 + ph * 3 + i, 'rgba(230,250,255,.95)', 2);
          p.restore();
        }
      }
    },
  },
  // Black-Green, Graveyard: soil and bones; on a win mushrooms sprout, glowing, and bones rise out of the ground
  bg: {
    back({ p, t, m, CX, CY }, mo) {
      const by = CY + S / 2;
      const sg = p.createRadialGradient(CX, by + 6, 10, CX, by + 6, 100);
      sg.addColorStop(0, '#3a2a1a');
      sg.addColorStop(1, 'rgba(46,34,22,0)');
      p.fillStyle = sg;
      p.beginPath();
      p.ellipse(CX, by + 6, 104, 22, 0, 0, TAU);
      p.fill();
      if (!mo.win) {
        bone(p, CX - 62, by + 8, 16, 0.4, 'rgba(230,222,200,.7)');
        bone(p, CX + 58, by + 10, 14, -0.3, 'rgba(230,222,200,.7)');
        return;
      }
      [[-74, 0], [-50, 160], [54, 80], [80, 240], [-30, 320], [34, 400]].forEach(([dx, d], i) => {
        const k = outBackish(seg(t, m.win + d, m.win + 380 + d));
        if (!k) return;
        const x = CX + dx;
        const h = 12 + (i % 3) * 5;
        p.fillStyle = '#e8e0c8';
        p.fillRect(x - 2, by + 2 - h * k, 4, h * k);
        p.save();
        p.shadowColor = '#9aff6a';
        p.shadowBlur = 10 * mo.win;
        p.fillStyle = i % 2 ? '#5fae3a' : '#89d84a';
        p.beginPath();
        p.ellipse(x, by + 2 - h * k, Math.max(0, 9 * k), Math.max(0, 6 * k), 0, Math.PI, 0);
        p.fill();
        p.restore();
      });
      for (let i = 0; i < 4; i++) {
        const r = mk(900 + i);
        const st = m.win + 200 + i * 220;
        const k = seg(t, st, st + 800);
        if (!k || k >= 1) continue;
        bone(p, CX + (r() - 0.5) * 120 * (1 - k), by - k * 60, 16, k * 8 + i, `rgba(236,228,206,${1 - k * k})`);
      }
      for (let i = 0; i < 16; i++) {
        const r = mk(950 + i);
        p.fillStyle = `rgba(190,255,140,${mo.win * (0.4 + 0.4 * Math.sin(t / 200 + i))})`;
        dot(p, CX + (r() - 0.5) * 220 + Math.sin(t / 700 + i) * 8, by - 10 - ((t / 20 + r() * 140) % 140), 1.8);
      }
    },
  },
  // Green-Blue, Counters: a +1 counter by its corner; on a win six fly in around it and it grows with each
  gu: {
    grow: ({ t, m }) => {
      let g = 0;
      for (let i = 0; i < 6; i++) g += seg(t, m.win + 200 + i * 150, m.win + 300 + i * 150) * 0.025;
      return g;
    },
    front({ p, t, m, CX, CY, W }, mo) {
      if (!mo.win) {
        chip(p, CX + 52, CY - 40, '#2f8a5a');
        return;
      }
      for (let i = 0; i < 6; i++) {
        const st = m.win + i * 150;
        const k = seg(t, st, st + 300);
        const a = -Math.PI / 2 + Math.PI / 6 + (i * Math.PI) / 3;
        const tx = CX + Math.cos(a) * 78;
        const ty = CY + 2 + Math.sin(a) * 56;
        const sx = i < 3 ? -20 : W + 20;
        const sy = 20 + i * 8;
        if (!k) continue;
        const e = out3(k);
        const x = sx + (tx - sx) * e;
        const y = sy + (ty - sy) * e - Math.sin(k * Math.PI) * 20;
        chip(p, x, y, i % 2 ? '#2f8a5a' : '#2a6aa8');
        if (k >= 1) {
          const pk = seg(t, st + 300, st + 600);
          if (pk < 1) {
            p.strokeStyle = `rgba(220,255,240,${1 - pk})`;
            p.lineWidth = 2;
            p.beginPath();
            p.arc(tx, ty, 12 + 10 * pk, 0, TAU);
            p.stroke();
          }
        }
      }
    },
  },
};

/** One half of the die, split corner to corner */
function half(p: Pen, first: boolean) {
  p.beginPath();
  if (first) {
    p.moveTo(-S, -S);
    p.lineTo(S, -S);
    p.lineTo(-S, S);
  } else {
    p.moveTo(S, -S);
    p.lineTo(S, S);
    p.lineTo(-S, S);
  }
  p.closePath();
}

/**
 * Draw a colour-pair die's whole scene over a seat w by h (in units where the die is 84, origin
 * top left): its theme in the seat, a shadow under it, the die, and its theme over the die.
 */
export function drawPairDie(p: Pen, id: PairDieId, m: LoudMoment) {
  const A = id[5] as Colour;
  const B = id[6] as Colour;
  const T = THEMES[A + B] ?? {};
  const ga = GLOW[A];
  const gb = GLOW[B];
  const { t } = m;
  const s: Scene = { p, m, t, CX: m.w / 2, CY: m.h / 2, W: m.w, H: m.h };
  const { CX, CY } = s;
  const mo = pairMotion(m);

  const lk0 = seg(t, m.land, m.land + 220);
  const shx = lk0 > 0 && lk0 < 1 ? Math.sin(lk0 * 40) * 3 * (1 - lk0) : 0;
  p.save();
  p.translate(shx + (T.shake ? T.shake(s) : 0), 0);
  // A soft shadow under the die
  p.fillStyle = 'rgba(0,0,0,.26)';
  p.beginPath();
  p.ellipse(CX, CY + S / 2 + 2, Math.max(0.01, S * 0.46 * (1 + mo.y / 180)), 7, 0, 0, TAU);
  p.fill();
  // The landing ring, then on a win a soft two-colour glow
  const lk = seg(t, m.land, m.land + 480);
  if (lk > 0 && lk < 1) {
    p.strokeStyle = `rgba(${ga},${1 - lk})`;
    p.lineWidth = 3 * (1 - lk) + 0.5;
    p.beginPath();
    p.ellipse(CX, CY + S / 2 - 4, 90 * out3(lk), 28 * out3(lk), 0, 0, TAU);
    p.stroke();
  }
  if (mo.win) {
    for (const [dx, rgb] of [[-30, ga], [30, gb]] as const) {
      const g = p.createRadialGradient(CX + dx, CY + dx * (2 / 3), 4, CX + dx, CY + dx * (2 / 3), 120);
      g.addColorStop(0, `rgba(${rgb},${0.5 * mo.win})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      p.fillStyle = g;
      p.fillRect(0, 0, s.W, s.H);
    }
  }
  T.back?.(s, mo);

  const gr = 1 + (T.grow ? T.grow(s, mo) : 0);
  p.save();
  p.translate(CX, CY + mo.y - (T.lift ? T.lift(s, mo) : 0));
  p.rotate(mo.r);
  p.scale(mo.sx * gr, mo.sy * gr);
  T.under?.(s, mo);
  // The two materials
  p.save();
  body(p);
  p.clip();
  p.save();
  half(p, true);
  p.clip();
  PAINT[A](p, t);
  p.restore();
  p.save();
  half(p, false);
  p.clip();
  PAINT[B](p, t);
  p.restore();
  // The seam
  const sh = 0.55 + 0.45 * Math.sin(t / 180) + mo.win * 0.6;
  p.lineCap = 'round';
  p.shadowBlur = 10 + 10 * mo.win;
  p.shadowColor = `rgba(${ga},1)`;
  p.strokeStyle = `rgba(${ga},${clamp(sh)})`;
  p.lineWidth = 3 + 2 * mo.win;
  p.beginPath();
  p.moveTo(S / 2 + 2, -S / 2 - 3);
  p.lineTo(-S / 2 - 3, S / 2 + 2);
  p.stroke();
  p.shadowColor = `rgba(${gb},1)`;
  p.strokeStyle = `rgba(${gb},${clamp(sh)})`;
  p.lineWidth = 1.6 + mo.win;
  p.beginPath();
  p.moveTo(S / 2 + 3, -S / 2 - 2);
  p.lineTo(-S / 2 - 2, S / 2 + 3);
  p.stroke();
  p.restore();
  p.strokeStyle = 'rgba(255,255,255,.55)';
  p.lineWidth = 2;
  body(p);
  p.stroke();
  T.rim?.(s, mo);
  // The number
  p.save();
  p.font = '800 44px Archivo';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.lineWidth = 5;
  p.lineJoin = 'round';
  p.strokeStyle = 'rgba(10,10,14,.7)';
  p.strokeText(String(m.face), 0, 3);
  p.shadowColor = `rgba(${mo.win ? gb : ga},.9)`;
  p.shadowBlur = 6 + 14 * mo.win;
  p.fillStyle = '#ffffff';
  p.fillText(String(m.face), 0, 3);
  p.restore();
  p.restore();
  T.front?.(s, mo);
  p.restore();
}
