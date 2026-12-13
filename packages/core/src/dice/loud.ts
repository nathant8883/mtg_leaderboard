/**
 * The loud dice: eight that go all out, each with its own body, its own roll, a landing and a win
 * that takes over the seat. Molten erupts. Void swallows the light. Storm calls lightning down.
 * Prism floods the seat with colour. Slime splats and drips. Mech opens its armour to a glowing
 * core. Idol rains gold. Gremlin rolls its eye and laughs.
 *
 * Ported from Milo's fx/wild.js with its numbers kept. Milo's roll lands at 1400 and wins at 2000;
 * here each die lands and wins when the game says, so those are `land` and `win` in the moment.
 * Everything is a pure function of the moment, so web and phones draw the same frame.
 */
import type { LoudDieId } from './catalog';
import { clamp, NEVER, out3, rr, S, seeded, seg } from './kit';
import type { Pen } from './pen';

export interface LoudMoment {
  /** ms since it began rolling */
  t: number;
  /** ms after it began that it lands, and that it won (NEVER if it hasn't) */
  land: number;
  win: number;
  face: number;
  /** The seat, in the die's units: the scene fills it */
  w: number;
  h: number;
  /** Seat number, 1-6: varies the faces between seats */
  seed: number;
}

export interface Motion {
  y: number;
  r: number;
  sx: number;
  sy: number;
  /** 0-1 through the roll, the landing, and the win */
  p: number;
  land: number;
  win: number;
}

export const TAU = 6.283185307179586;

/** The motion every loud die shares: hops while rolling, a squash on landing, a lift when it wins */
export function motion(m: LoudMoment): Motion {
  const { t } = m;
  const p = clamp(t / m.land);
  const hop = t < m.land ? Math.abs(Math.sin(t / 150)) * 26 * (1 - p) : 0;
  const spin = t < m.land ? (1 - out3(p)) * Math.PI * 5 : 0;
  const land = seg(t, m.land, m.land + 320);
  const sq = t >= m.land ? Math.sin(land * Math.PI) * (1 - land) : 0;
  const win = out3(seg(t, m.win, m.win + 380));
  return { y: -hop - win * 6, r: spin, sx: 1 + sq * 0.35 + win * 0.16, sy: 1 - sq * 0.3 + win * 0.16, p, land, win };
}

/** A shake of the whole scene, starting at `at` */
export const shake = (t: number, at: number, amp: number, dur = 260) => {
  const k = seg(t, at, at + dur);
  return k > 0 && k < 1 ? Math.sin(k * 40) * amp * (1 - k) : 0;
};

/** Particles: born from a seeded list, each a pure function of its age */
export const parts = (n: number, seed: number, fn: (r: () => number, i: number) => void) => {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) fn(r, i);
};

export interface Scene {
  p: Pen;
  m: LoudMoment;
  CX: number;
  CY: number;
  W: number;
  H: number;
}

const body = (p: Pen, r = 18) => rr(p, -S / 2, -S / 2, S, S, r);

function num(p: Pen, v: number, font: string, fill: string, glow: string | null, blur = 14, y = 0) {
  p.save();
  p.font = font;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  if (glow) {
    p.shadowColor = glow;
    p.shadowBlur = blur;
  }
  p.fillStyle = fill;
  p.fillText(String(v), 0, y + 3);
  p.restore();
}

/** A ring spreading over the table where the die lands */
export function spread(s: Scene, at: number, color: string, max = 120, wid = 4) {
  const { p, CX, CY } = s;
  const k = seg(s.m.t, at, at + 500);
  if (!k || k >= 1) return;
  p.save();
  p.strokeStyle = color;
  p.globalAlpha = 1 - k;
  p.lineWidth = wid * (1 - k) + 0.5;
  p.beginPath();
  p.ellipse(CX, CY + S / 2 - 4, max * out3(k), max * 0.32 * out3(k), 0, 0, TAU);
  p.stroke();
  p.restore();
}

interface Skin {
  back(s: Scene, mo: Motion): void;
  die(s: Scene, mo: Motion): void;
}

// MOLTEN: basalt split by lava; it throws sparks as it rolls and erupts when it wins
const CRACKS = (() => {
  const r = seeded(31);
  const out: [number, number][][] = [];
  for (let i = 0; i < 7; i++) {
    let x = (r() - 0.5) * S * 0.8;
    let y = (r() - 0.5) * S * 0.8;
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < 4; k++) {
      x += (r() - 0.5) * 34;
      y += (r() - 0.5) * 34;
      pts.push([x, y]);
    }
    out.push(pts);
  }
  return out;
})();

const molten: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    if (mo.win) {
      p.fillStyle = `rgba(40,6,0,${0.55 * mo.win})`;
      p.fillRect(0, 0, W, H);
      parts(170, 5, (r) => {
        const born = m.win + r() * 1400;
        const a = (r() - 0.5) * 1.3 - Math.PI / 2;
        const sp = 160 + r() * 260;
        const k = (t - born) / 900;
        const g = (120 + r() * 120) | 0;
        if (k < 0 || k > 1) return;
        const x = CX + Math.cos(a) * sp * k;
        const y = CY - 10 + Math.sin(a) * sp * k + 260 * k * k;
        p.save();
        p.fillStyle = `rgba(255,${g},40,${1 - k})`;
        p.shadowColor = '#ff7a1a';
        p.shadowBlur = 10;
        p.beginPath();
        p.arc(x, y, 5 * (1 - k) + 1.2, 0, TAU);
        p.fill();
        p.restore();
      });
      for (let i = 0; i < 7; i++) {
        const ph = t / 70 + i * 1.7;
        const hgt = (95 + 60 * Math.sin(ph)) * mo.win;
        const x0 = CX - 72 + i * 24;
        const fg = p.createLinearGradient(0, CY - 20, 0, CY - 20 - hgt);
        fg.addColorStop(0, 'rgba(255,200,80,.9)');
        fg.addColorStop(1, 'rgba(255,60,0,0)');
        p.fillStyle = fg;
        p.beginPath();
        p.moveTo(x0 - 9, CY - 10);
        p.quadraticCurveTo(x0 + 8 * Math.sin(ph * 1.3), CY - 20 - hgt * 0.6, x0 + 3 * Math.sin(ph), CY - 20 - hgt);
        p.quadraticCurveTo(x0 + 6, CY - 20 - hgt * 0.5, x0 + 9, CY - 10);
        p.fill();
      }
      const g = p.createRadialGradient(CX, CY, 10, CX, CY, 170);
      g.addColorStop(0, `rgba(255,140,40,${0.55 * mo.win})`);
      g.addColorStop(1, 'rgba(255,60,0,0)');
      p.fillStyle = g;
      p.fillRect(0, 0, W, H);
    }
    if (t >= m.land) {
      parts(26, 9, (r) => {
        const a = r() * TAU;
        const d = 30 + r() * 90;
        const k = seg(t, m.land, m.land + 600 + r() * 300);
        const g = (150 + r() * 80) | 0;
        if (k >= 1 || !k) return;
        p.fillStyle = `rgba(255,${g},50,${1 - k})`;
        p.beginPath();
        p.arc(CX + Math.cos(a) * d * out3(k), CY + S / 2 - 6 + Math.sin(a) * d * 0.3 * out3(k) - 30 * Math.sin(k * 3.1), 2.5, 0, TAU);
        p.fill();
      });
    }
    if (t < m.land) {
      parts(30, 3, (r) => {
        const born = r() * m.land;
        const k = (t - born) / 400;
        const a = r() * TAU;
        if (k < 0 || k > 1) return;
        p.fillStyle = `rgba(255,170,60,${1 - k})`;
        p.fillRect(CX + Math.cos(a) * (50 + 60 * k), CY + Math.sin(a) * (50 + 60 * k) + 60 * k * k, 2.5, 2.5);
      });
    }
  },
  die(s, mo) {
    const { p, m } = s;
    const pulse = 0.65 + 0.35 * Math.sin(m.t / 120) + mo.win * 0.5;
    body(p);
    const g = p.createRadialGradient(-20, -24, 6, 0, 0, 80);
    g.addColorStop(0, '#4a2d22');
    g.addColorStop(1, '#170d0a');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p);
    p.clip();
    p.strokeStyle = `rgba(255,${(120 + 80 * mo.win) | 0},30,${clamp(pulse)})`;
    p.lineWidth = 2.5 + mo.win * 2;
    p.shadowColor = '#ff6a00';
    p.shadowBlur = 12 + 14 * mo.win;
    p.lineJoin = 'round';
    CRACKS.forEach((pts) => {
      p.beginPath();
      pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      p.stroke();
    });
    p.restore();
    p.strokeStyle = 'rgba(255,120,40,.5)';
    p.lineWidth = 2;
    body(p);
    p.stroke();
    num(p, m.face, '900 50px Archivo', mo.win ? '#fff6d8' : '#ffd36a', '#ff7a00', 16 + 20 * mo.win);
  },
};

// VOID: a hole in the table with stars turning inside; when it wins it swallows the light
const voidDie: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    if (mo.win) {
      const g = p.createRadialGradient(CX, CY, 0, CX, CY, 190);
      g.addColorStop(0, `rgba(20,0,40,${0.9 * mo.win})`);
      g.addColorStop(0.5, `rgba(80,20,140,${0.5 * mo.win})`);
      g.addColorStop(1, 'rgba(40,0,80,0)');
      p.fillStyle = g;
      p.fillRect(0, 0, W, H);
      parts(120, 13, (r) => {
        const a0 = r() * TAU;
        const d0 = 90 + r() * 120;
        const born = m.win + r() * 1200;
        const k = clamp((t - born) / 1100);
        const red = (200 + r() * 55) | 0;
        const green = (160 + r() * 60) | 0;
        if (t < born) return;
        const a = a0 + k * 4;
        const d = d0 * (1 - out3(k));
        p.fillStyle = `rgba(${red},${green},255,${(1 - k) * 0.9})`;
        p.fillRect(CX + Math.cos(a) * d, CY + Math.sin(a) * d * 0.8, 2, 2);
      });
    }
    if (t < m.land) {
      for (let i = 1; i <= 6; i++) {
        const tt = t - i * 30;
        const hop = Math.abs(Math.sin(tt / 150)) * 26 * (1 - clamp(tt / m.land));
        p.fillStyle = `rgba(120,60,220,${(0.12 * (7 - i)) / 6})`;
        rr(p, CX - S / 2 - i * 6, CY - S / 2 - hop, S, S, 18);
        p.fill();
      }
    }
    spread(s, m.land, 'rgba(170,110,255,.9)', 130, 6);
  },
  die(s, mo) {
    const { p, m } = s;
    body(p);
    p.fillStyle = '#05030c';
    p.fill();
    p.save();
    body(p);
    p.clip();
    parts(70, 21, (r) => {
      const a = r() * TAU + m.t / (600 + r() * 900);
      const d = r() * 70;
      p.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
      p.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.6, 1.6);
    });
    const g = p.createRadialGradient(0, 0, 4, 0, 0, 60);
    g.addColorStop(0, 'rgba(0,0,0,.9)');
    g.addColorStop(0.6, 'rgba(60,20,120,.25)');
    g.addColorStop(1, 'rgba(150,80,255,.55)');
    p.fillStyle = g;
    p.fillRect(-S, -S, S * 2, S * 2);
    p.restore();
    p.save();
    p.strokeStyle = '#b48cff';
    p.lineWidth = 2.5;
    p.shadowColor = '#9a5cff';
    p.shadowBlur = 18 + 20 * mo.win;
    body(p);
    p.stroke();
    p.restore();
    num(p, m.face, '800 48px Archivo', '#ffffff', '#b07cff', 18 + 16 * mo.win);
  },
};

// STORM: a thundercloud with lightning crawling over it; a strike when it lands, a storm when it wins
function bolt(p: Pen, x0: number, y0: number, x1: number, y1: number, seed: number, wid: number, col: string) {
  const r = seeded(seed);
  const n = 7;
  p.save();
  p.beginPath();
  p.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    p.lineTo(x0 + (x1 - x0) * k + (r() - 0.5) * 22, y0 + (y1 - y0) * k + (r() - 0.5) * 10);
  }
  p.lineTo(x1, y1);
  p.strokeStyle = col;
  p.lineWidth = wid;
  p.shadowColor = '#9fd0ff';
  p.shadowBlur = 16;
  p.stroke();
  p.restore();
}

const storm: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    const strike = seg(t, m.land - 60, m.land + 160);
    if (strike > 0 && strike < 1) {
      bolt(p, CX + 30, -10, CX, CY - S / 2, 77, 4, '#fff');
      p.fillStyle = `rgba(220,235,255,${0.6 * (1 - strike)})`;
      p.fillRect(0, 0, W, H);
    }
    if (mo.win) {
      parts(60, 8, (r) => {
        const x = r() * W;
        const sp = 0.5 + r();
        const y = ((t * sp * 0.5 + r() * H) % (H + 40)) - 20;
        p.strokeStyle = `rgba(200,225,255,${0.35 * mo.win})`;
        p.lineWidth = 1;
        p.beginPath();
        p.moveTo(x, y);
        p.lineTo(x - 4, y + 12);
        p.stroke();
      });
      for (let i = 0; i < 4; i++) {
        const at = m.win + 150 + i * 330;
        const k = seg(t, at, at + 140);
        if (k > 0 && k < 1) {
          const x = 30 + ((i * 97) % Math.max(1, W - 60));
          bolt(p, x, -10, x + 20, H, 40 + i, 3, '#e8f4ff');
          p.fillStyle = `rgba(200,225,255,${0.25 * (1 - k)})`;
          p.fillRect(0, 0, W, H);
        }
      }
      p.fillStyle = `rgba(20,30,60,${0.35 * mo.win})`;
      p.fillRect(0, 0, W, H);
    }
  },
  die(s, mo) {
    const { p, m } = s;
    body(p);
    const g = p.createLinearGradient(0, -S / 2, 0, S / 2);
    g.addColorStop(0, '#5b6b86');
    g.addColorStop(1, '#1d2535');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p);
    p.clip();
    for (const [x, y, r] of [[-22, -30, 30], [14, -34, 34], [36, -14, 26], [-36, -8, 24]]) {
      const cg = p.createRadialGradient(x, y, 2, x, y, r);
      cg.addColorStop(0, 'rgba(200,210,230,.55)');
      cg.addColorStop(1, 'rgba(200,210,230,0)');
      p.fillStyle = cg;
      p.fillRect(-S, -S, S * 2, S * 2);
    }
    const flick = Math.floor(m.t / 90);
    if (flick % 3 === 0 || mo.win) bolt(p, -S / 2, ((flick * 13) % 60) - 30, S / 2, ((flick * 29) % 60) - 30, flick, 1.6, 'rgba(190,225,255,.9)');
    p.restore();
    p.save();
    p.strokeStyle = 'rgba(170,210,255,.7)';
    p.lineWidth = 2;
    p.shadowColor = '#7fbfff';
    p.shadowBlur = 10 + 20 * mo.win;
    body(p);
    p.stroke();
    p.restore();
    num(p, m.face, '900 48px Archivo', '#eaf6ff', '#6cc4ff', 14 + 16 * mo.win);
  },
};

// PRISM: a cut gem throwing rainbow light; it sparkles on landing and floods the seat when it wins
const FACETS: [number, number][][] = [
  [[-48, -48], [0, -48], [-20, -10]], [[0, -48], [48, -48], [20, -10]], [[48, -48], [48, 0], [20, -10]],
  [[48, 0], [48, 48], [20, 10]], [[48, 48], [0, 48], [20, 10]], [[0, 48], [-48, 48], [-20, 10]],
  [[-48, 48], [-48, 0], [-20, 10]], [[-48, 0], [-48, -48], [-20, -10]], [[-20, -10], [20, -10], [20, 10], [-20, 10]],
  [[0, -48], [20, -10], [-20, -10]], [[48, 0], [20, 10], [20, -10]], [[0, 48], [-20, 10], [20, 10]], [[-48, 0], [-20, -10], [-20, 10]],
];

const prism: Skin = {
  back(s, mo) {
    const { p, m, CX, CY } = s;
    const { t } = m;
    const k = Math.max(mo.win, t < m.land ? 0.35 : 0.2);
    p.save();
    p.translate(CX, CY);
    p.rotate(t / 900);
    for (let i = 0; i < 12; i++) {
      p.rotate(Math.PI / 6);
      p.fillStyle = `hsla(${(i * 30 + t / 8) % 360},100%,65%,${0.22 * k})`;
      p.beginPath();
      p.moveTo(0, 0);
      p.lineTo(260, -26);
      p.lineTo(260, 26);
      p.closePath();
      p.fill();
    }
    p.restore();
    const sparkle = (at: number, n: number, seed: number) =>
      parts(n, seed, (r) => {
        const a = r() * TAU;
        const d = 20 + r() * 120;
        const kk = seg(t, at + r() * 300, at + 500 + r() * 400);
        const hue = r() * 360;
        if (!kk || kk >= 1) return;
        const x = CX + Math.cos(a) * d;
        const y = CY + Math.sin(a) * d * 0.7;
        const z = 6 * Math.sin(kk * Math.PI);
        p.fillStyle = `hsla(${hue},100%,85%,1)`;
        p.beginPath();
        p.moveTo(x, y - z);
        p.lineTo(x + z * 0.3, y);
        p.lineTo(x, y + z);
        p.lineTo(x - z * 0.3, y);
        p.closePath();
        p.fill();
        p.beginPath();
        p.moveTo(x - z, y);
        p.lineTo(x, y + z * 0.3);
        p.lineTo(x + z, y);
        p.lineTo(x, y - z * 0.3);
        p.closePath();
        p.fill();
      });
    sparkle(m.land, 18, 4);
    if (mo.win) {
      sparkle(m.win, 40, 6);
      sparkle(m.win + 700, 40, 7);
    }
  },
  die(s, mo) {
    const { p, m } = s;
    p.save();
    body(p, 14);
    p.clip();
    FACETS.forEach((f, i) => {
      p.beginPath();
      f.forEach(([x, y], j) => (j ? p.lineTo(x, y) : p.moveTo(x, y)));
      p.closePath();
      p.fillStyle = `hsl(${(i * 47 + m.t / 6) % 360},85%,${58 + 18 * Math.sin(i + m.t / 200)}%)`;
      p.fill();
      p.strokeStyle = 'rgba(255,255,255,.55)';
      p.lineWidth = 1;
      p.stroke();
    });
    p.restore();
    p.save();
    p.strokeStyle = '#fff';
    p.lineWidth = 2;
    p.shadowColor = '#fff';
    p.shadowBlur = 12 + 20 * mo.win;
    body(p, 14);
    p.stroke();
    p.restore();
    num(p, m.face, '900 46px Archivo', '#ffffff', 'rgba(60,0,120,.9)', 8);
  },
};

// SLIME: a jelly cube that wobbles, splats on landing and jiggles itself silly when it wins
function wobble(m: LoudMoment) {
  const l = seg(m.t, m.land, m.land + 900);
  const w = seg(m.t, m.win, m.win + 1500);
  return Math.sin(m.t / 45) * (m.t < m.land ? 0.06 : 0.18 * (1 - l) + 0.14 * Math.sin(w * Math.PI));
}

const slime: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W } = s;
    const { t } = m;
    parts(16, 15, (r) => {
      const a = (r() - 0.5) * 2.6;
      const d = 50 + r() * 90;
      const k = out3(seg(t, m.land, m.land + 260));
      const z = 5 + r() * 12;
      if (t < m.land) return;
      p.fillStyle = 'rgba(110,240,90,.85)';
      p.beginPath();
      p.ellipse(CX + Math.sin(a) * d * k, CY + S / 2 - 6 + Math.cos(a) * 10 * k, Math.max(0.01, z * k), Math.max(0.01, z * 0.55 * k), 0, 0, TAU);
      p.fill();
    });
    if (mo.win) {
      parts(14, 16, (r) => {
        const x = 20 + r() * (W - 40);
        const len = 20 + r() * 50;
        const k = out3(seg(t, m.win + r() * 600, m.win + 900 + r() * 600));
        p.fillStyle = 'rgba(110,240,90,.9)';
        p.beginPath();
        p.moveTo(x - 7, 0);
        p.lineTo(x + 7, 0);
        p.lineTo(x + 5, len * k);
        p.arc(x, len * k, 5, 0, Math.PI);
        p.closePath();
        p.fill();
      });
    }
  },
  die(s) {
    const { p, m } = s;
    const wb = wobble(m);
    p.scale(1 + wb, 1 - wb);
    body(p, 26);
    const g = p.createRadialGradient(-18, -22, 4, 0, 0, 80);
    g.addColorStop(0, 'rgba(200,255,170,.95)');
    g.addColorStop(0.6, 'rgba(90,220,70,.9)');
    g.addColorStop(1, 'rgba(30,140,40,.95)');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p, 26);
    p.clip();
    parts(10, 17, (r) => {
      const x = (r() - 0.5) * 70;
      const sp = 20 + r() * 30;
      const y = 50 - (((m.t / 1000) * sp + r() * 100) % 100);
      const z = 2 + r() * 5;
      p.strokeStyle = 'rgba(230,255,220,.7)';
      p.lineWidth = 1.2;
      p.beginPath();
      p.arc(x, y, z, 0, TAU);
      p.stroke();
    });
    p.fillStyle = 'rgba(255,255,255,.5)';
    p.beginPath();
    p.ellipse(-22, -30, 14, 7, -0.5, 0, TAU);
    p.fill();
    p.restore();
    num(p, m.face, '900 50px Archivo', '#1d5a16', 'rgba(220,255,200,.9)', 4);
  },
};

// MECH: a machined block with a seven-segment readout; thrusters on landing, armour opens when it wins
const SEG7: Record<number, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };

function seg7(p: Pen, d: number, x: number, y: number, w: number, h: number, col: string) {
  const on = SEG7[d];
  const th = 5;
  const segs: Record<string, [number, number, number, number]> = {
    a: [x, y, w, th], b: [x + w - th, y, th, h / 2], c: [x + w - th, y + h / 2, th, h / 2], d: [x, y + h - th, w, th],
    e: [x, y + h / 2, th, h / 2], f: [x, y, th, h / 2], g: [x, y + h / 2 - th / 2, w, th],
  };
  for (const [k, [sx, sy, sw, sh]] of Object.entries(segs)) {
    p.fillStyle = on.includes(k) ? col : 'rgba(255,255,255,.06)';
    p.fillRect(sx, sy, sw, sh);
  }
}

const mech: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    if (t >= m.land) {
      parts(18, 23, (r) => {
        const side = r() < 0.5 ? -1 : 1;
        const k = seg(t, m.land, m.land + 500 + r() * 300);
        const rx = r();
        const ry = r();
        if (!k || k >= 1) return;
        p.fillStyle = `rgba(230,235,240,${0.6 * (1 - k)})`;
        p.beginPath();
        p.arc(CX + side * (S / 2 + 20 + 60 * k * rx), CY + S / 2 - 8 - 20 * k * ry, 6 + 16 * k, 0, TAU);
        p.fill();
      });
    }
    if (mo.win) {
      parts(50, 24, (r) => {
        const born = m.win + r() * 1200;
        const k = (t - born) / 500;
        const a = r() * TAU;
        const g = (200 + r() * 55) | 0;
        if (k < 0 || k > 1) return;
        const d = 40 + 120 * k;
        p.strokeStyle = `rgba(255,${g},80,${1 - k})`;
        p.lineWidth = 2;
        p.beginPath();
        p.moveTo(CX + Math.cos(a) * d, CY + Math.sin(a) * d);
        p.lineTo(CX + Math.cos(a) * (d + 12), CY + Math.sin(a) * (d + 12));
        p.stroke();
      });
      const g = p.createRadialGradient(CX, CY, 10, CX, CY, 160);
      g.addColorStop(0, `rgba(80,220,255,${0.45 * mo.win})`);
      g.addColorStop(1, 'rgba(80,220,255,0)');
      p.fillStyle = g;
      p.fillRect(0, 0, W, H);
    }
  },
  die(s) {
    const { p, m } = s;
    const { t } = m;
    const open = out3(seg(t, m.win + 100, m.win + 600));
    body(p, 10);
    p.fillStyle = '#0b1820';
    p.fill();
    // The core behind the armour
    const g = p.createRadialGradient(0, 0, 2, 0, 0, 50);
    g.addColorStop(0, '#e9fdff');
    g.addColorStop(0.4, '#41d7ff');
    g.addColorStop(1, '#063040');
    p.fillStyle = g;
    p.beginPath();
    p.arc(0, 0, 38, 0, TAU);
    p.fill();
    // The armour plates slide apart
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      p.save();
      p.translate(sx * open * 16, sy * open * 16);
      p.beginPath();
      p.rect(sx < 0 ? -S / 2 : 0, sy < 0 ? -S / 2 : 0, S / 2, S / 2);
      p.clip();
      body(p, 10);
      const pg = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
      pg.addColorStop(0, '#c9d2da');
      pg.addColorStop(0.5, '#7d8a96');
      pg.addColorStop(1, '#4a5560');
      p.fillStyle = pg;
      p.fill();
      p.fillStyle = '#2c333a';
      for (const [x, y] of [[-38, -38], [38, -38], [-38, 38], [38, 38]]) {
        p.beginPath();
        p.arc(x, y, 2.5, 0, TAU);
        p.fill();
      }
      p.restore();
    }
    // The hazard edge
    p.save();
    p.globalAlpha = 1 - open;
    body(p, 10);
    p.lineWidth = 6;
    p.setLineDash([7, 7]);
    p.strokeStyle = '#ffc021';
    p.stroke();
    p.lineDashOffset = 7;
    p.strokeStyle = '#1a1a1a';
    p.stroke();
    p.restore();
    if (open < 0.9) {
      p.save();
      p.globalAlpha = 1 - open;
      p.fillStyle = '#081014';
      rr(p, -30, -24, 60, 46, 6);
      p.fill();
      const col = t < m.land ? '#ff3b3b' : '#46e6ff';
      const digits = String(m.face).padStart(2, ' ');
      [...digits].forEach((d, i) => {
        if (d !== ' ') seg7(p, Number(d), -25 + i * 27, -18, 21, 36, col);
      });
      p.restore();
    }
    if (open > 0) num(p, m.face, '900 40px Archivo', `rgba(6,40,56,${open})`, null);
  },
};

// IDOL: solid gold with a ruby; coins spill when it lands, and it rains gold when it wins
function coin(p: Pen, x: number, y: number, z: number, spin: number, a: number) {
  p.save();
  p.translate(x, y);
  p.scale(Math.abs(Math.cos(spin)) * 0.9 + 0.1, 1);
  p.globalAlpha = a;
  const g = p.createRadialGradient(-z * 0.3, -z * 0.3, 1, 0, 0, z);
  g.addColorStop(0, '#fff3b0');
  g.addColorStop(0.6, '#f2b632');
  g.addColorStop(1, '#9a6610');
  p.fillStyle = g;
  p.beginPath();
  p.arc(0, 0, z, 0, TAU);
  p.fill();
  p.strokeStyle = 'rgba(120,70,0,.6)';
  p.lineWidth = 1;
  p.beginPath();
  p.arc(0, 0, z * 0.65, 0, TAU);
  p.stroke();
  p.restore();
}

const idol: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    if (t >= m.land) {
      parts(12, 41, (r) => {
        const a = (r() - 0.5) * 2.8 - Math.PI / 2;
        const sp = 60 + r() * 70;
        const k = seg(t, m.land, m.land + 700);
        const spin = t / 60 + r() * 6;
        if (!k || k >= 1) return;
        coin(p, CX + Math.cos(a) * sp * k * 1.4, CY + Math.sin(a) * sp * k + 200 * k * k, 7, spin, 1 - seg(k, 0.7, 1));
      });
    }
    if (mo.win) {
      const g = p.createRadialGradient(CX, CY, 10, CX, CY, 170);
      g.addColorStop(0, `rgba(255,215,90,${0.5 * mo.win})`);
      g.addColorStop(1, 'rgba(255,200,60,0)');
      p.fillStyle = g;
      p.fillRect(0, 0, W, H);
      parts(40, 42, (r) => {
        const born = m.win + r() * 1300;
        const k = (t - born) / 900;
        const x = r() * W;
        const z = 6 + r() * 4;
        const spin = t / 50 + r() * 6;
        if (k < 0 || k > 1) return;
        coin(p, x, -10 + (H + 30) * k, z, spin, 1);
      });
    }
  },
  die(s) {
    const { p, m } = s;
    body(p, 16);
    const g = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    g.addColorStop(0, '#fff0a8');
    g.addColorStop(0.35, '#e6a925');
    g.addColorStop(0.7, '#a8680d');
    g.addColorStop(1, '#f5cf5b');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p, 16);
    p.clip();
    p.strokeStyle = 'rgba(120,70,0,.45)';
    p.lineWidth = 1.5;
    rr(p, -40, -40, 80, 80, 10);
    p.stroke();
    const sh = seg((m.t % 1600) / 1600, 0.1, 0.5);
    p.fillStyle = 'rgba(255,255,240,.55)';
    p.beginPath();
    const sx = -80 + 160 * sh;
    p.moveTo(sx, -60);
    p.lineTo(sx + 18, -60);
    p.lineTo(sx - 22, 60);
    p.lineTo(sx - 40, 60);
    p.closePath();
    p.fill();
    p.restore();
    p.fillStyle = '#c8102e';
    p.beginPath();
    p.moveTo(0, -44);
    p.lineTo(7, -36);
    p.lineTo(0, -28);
    p.lineTo(-7, -36);
    p.closePath();
    p.fill();
    num(p, m.face, '700 46px Eczar', '#5a3606', 'rgba(255,240,180,.8)', 2, 6);
  },
};

// GREMLIN: a little monster with one huge googly eye; it gets dizzy rolling and laughs when it wins
const gremlin: Skin = {
  back(s, mo) {
    const { p, m, CX, CY } = s;
    const { t } = m;
    if (mo.win) {
      parts(70, 51, (r) => {
        const born = m.win + r() * 500;
        const k = (t - born) / 1300;
        const a = (r() - 0.5) * 2.4 - Math.PI / 2;
        const sp = 150 + r() * 120;
        const turn = r() * 6;
        const hue = r() * 360;
        if (k < 0 || k > 1) return;
        p.save();
        p.translate(CX + Math.cos(a) * sp * k, CY + Math.sin(a) * sp * k + 300 * k * k);
        p.rotate(t / 80 + turn);
        p.fillStyle = `hsl(${hue},90%,62%)`;
        p.globalAlpha = 1 - seg(k, 0.7, 1);
        p.fillRect(-4, -2.5, 8, 5);
        p.restore();
      });
    }
    spread(s, m.land, 'rgba(255,255,255,.8)', 110, 4);
  },
  die(s, mo) {
    const { p, m } = s;
    const { t } = m;
    body(p, 24);
    const g = p.createRadialGradient(-16, -20, 4, 0, 0, 80);
    g.addColorStop(0, '#ff9ad5');
    g.addColorStop(1, '#c2388f');
    p.fillStyle = g;
    p.fill();
    p.fillStyle = 'rgba(255,255,255,.25)';
    for (const [x, y, r] of [[-30, 26, 5], [34, 20, 4], [26, -36, 3]]) {
      p.beginPath();
      p.arc(x, y, r, 0, TAU);
      p.fill();
    }
    // The eye: the pupil rattles while rolling, then settles and looks at you
    p.fillStyle = '#fff';
    p.beginPath();
    p.arc(0, -12, 26, 0, TAU);
    p.fill();
    p.strokeStyle = '#7a1d55';
    p.lineWidth = 2;
    p.stroke();
    const ang = t < m.land ? t / 40 : Math.sin(t / 300) * 0.3 + 1.5;
    const dist = t < m.land ? 12 : 4 * (1 - seg(t, m.land, m.land + 400)) + 3;
    const blink = t > m.land + 300 && t < m.land + 420 ? 1 - Math.sin(seg(t, m.land + 300, m.land + 420) * Math.PI) : 1;
    p.save();
    p.beginPath();
    p.arc(0, -12, 26, 0, TAU);
    p.clip();
    p.fillStyle = '#16101a';
    p.beginPath();
    p.ellipse(Math.cos(ang) * dist, -12 + Math.sin(ang) * dist, 12 + 3 * mo.win, Math.max(0.01, (12 + 3 * mo.win) * blink), 0, 0, TAU);
    p.fill();
    p.fillStyle = '#fff';
    p.beginPath();
    p.arc(Math.cos(ang) * dist - 4, -16 + Math.sin(ang) * dist, 3.5, 0, TAU);
    p.fill();
    p.restore();
    // The mouth: a grin that opens into a laugh, the number on its tongue
    const laugh = mo.win ? 0.5 + 0.5 * Math.abs(Math.sin((t - m.win) / 90)) : 0;
    p.fillStyle = '#3d0626';
    p.beginPath();
    p.ellipse(0, 28, 26, 7 + 13 * laugh, 0, 0, Math.PI);
    p.fill();
    p.fillStyle = '#fff';
    p.fillRect(-14, 28, 8, 5);
    p.fillRect(6, 28, 8, 5);
    p.save();
    p.font = '900 18px Archivo';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillStyle = '#fff';
    p.shadowColor = 'rgba(0,0,0,.4)';
    p.shadowBlur = 3;
    p.fillText(String(m.face), 0, laugh > 0.2 ? 36 + 5 * laugh : -62);
    p.restore();
  },
};

const SKINS: Record<LoudDieId, Skin> = { molten, void: voidDie, storm, prism, slime, mech, idol, gremlin };

/**
 * Draw a loud die's whole scene over a seat w by h (in the die's units, origin top left): what it
 * does to the seat, a shadow under it, and the die itself.
 */
export function drawLoudDie(p: Pen, id: LoudDieId, m: LoudMoment) {
  const skin = SKINS[id];
  const W = m.w;
  const H = m.h;
  const s: Scene = { p, m, CX: W / 2, CY: H / 2, W, H };
  const mo = motion(m);
  p.save();
  p.translate(shake(m.t, m.land, 5) + (m.win < NEVER ? shake(m.t, m.win, 4, 400) : 0), 0);
  // A soft shadow under the die
  p.fillStyle = `rgba(0,0,0,${0.28 + mo.y * 0.004})`;
  p.beginPath();
  p.ellipse(s.CX, s.CY + S / 2 + 2, Math.max(0.01, S * 0.48 * (1 + mo.y / 200)), 8, 0, 0, TAU);
  p.fill();
  skin.back(s, mo);
  p.save();
  p.translate(s.CX, s.CY + mo.y);
  p.rotate(mo.r);
  p.scale(mo.sx, mo.sy);
  skin.die(s, mo);
  p.restore();
  p.restore();
}
