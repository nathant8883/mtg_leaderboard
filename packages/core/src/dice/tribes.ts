/**
 * The tribe dice: eight creature types, each with its own body, roll, landing and a win that takes
 * over the seat. Angel unfurls its wings under falling light. Vampire raises a red moon and bleeds
 * the seat. Dragon opens its eyes in the dark and breathes fire. Elf grows vines that bloom. Goblin
 * is a bomb that goes off. Zombie rolls in fog and hands break through the ground. Merfolk floods
 * the seat under a breaking wave. Dinosaur shakes it with giant footprints.
 *
 * Ported from Milo's fx/tribal.js with its numbers kept, on the loud dice's harness (loud.ts) plus
 * a layer drawn over the die and a shake of its own. Milo's roll lands at 1400 and wins at 2000;
 * here they are `land` and `win` in the moment. Positions Milo set in his 300 by 200 seat are
 * kept in proportion to the seat. Milo's Eczar 800 is drawn at 700, the cut the phones carry.
 */
import type { TribeDieId } from './catalog';
import { clamp, NEVER, out3, rr, S, seeded, seg } from './kit';
import { motion, parts, shake, spread, TAU, type LoudMoment, type Motion, type Scene } from './loud';
import type { Pen, PenStyle } from './pen';

const inOut = (x: number) => {
  x = clamp(x);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const outBack = (x: number) => {
  x = clamp(x);
  const k = 1.9;
  return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2);
};

interface Skin {
  back(s: Scene, mo: Motion): void;
  die(s: Scene, mo: Motion): void;
  front?(s: Scene, mo: Motion): void;
  /** A sideways shake of the whole scene of its own */
  shake?(s: Scene): number;
}

const body = (p: Pen, r = 18) => rr(p, -S / 2, -S / 2, S, S, r);

/** The face's number, with an outline under it when `stroke` is given */
function num(p: Pen, v: number, font: string, fill: string, glow: string | null, blur = 14, y = 0, stroke?: string) {
  p.save();
  p.font = font;
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  if (stroke) {
    p.lineWidth = 4;
    p.strokeStyle = stroke;
    p.lineJoin = 'round';
    p.strokeText(String(v), 0, y + 3);
  }
  if (glow) {
    p.shadowColor = glow;
    p.shadowBlur = blur;
  }
  p.fillStyle = fill;
  p.fillText(String(v), 0, y + 3);
  p.restore();
}

/** The seat's edges with room to spare: the seat stays put while the scene shakes over it */
const BLEED = 40;

/** A colour over the whole seat */
function veil(s: Scene, rgb: string, a: number) {
  if (a <= 0) return;
  s.p.fillStyle = `rgba(${rgb},${a})`;
  s.p.fillRect(-BLEED, -BLEED, s.W + BLEED * 2, s.H + BLEED * 2);
}

/** A soft round light over the seat */
function light(s: Scene, x: number, y: number, r0: number, r1: number, rgb: string, a: number) {
  const g = s.p.createRadialGradient(x, y, r0, x, y, r1);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  s.p.fillStyle = g;
  s.p.fillRect(-BLEED, -BLEED, s.W + BLEED * 2, s.H + BLEED * 2);
}

const dot = (p: Pen, x: number, y: number, r: number, fill: PenStyle) => {
  p.fillStyle = fill;
  p.beginPath();
  p.arc(x, y, r, 0, TAU);
  p.fill();
};

/** A feathered wing from a shoulder at x, y; dir 1 opens right, -1 left; open 0 folded .. 1 spread */
function wing(p: Pen, x: number, y: number, dir: number, open: number, size: number, fill: string, edge?: string) {
  p.save();
  p.translate(x, y);
  p.scale(dir, 1);
  for (let row = 0; row < 3; row++) {
    const n = 8 - row * 2;
    for (let i = n - 1; i >= 0; i--) {
      const k = i / (n - 1);
      const a = -1.45 + open * (0.25 + k * 1.75) + (1 - open) * k * 0.35 + row * 0.08;
      const len = size * (1 - row * 0.3) * (0.55 + 0.45 * Math.sin(0.4 + k * 2.2));
      p.save();
      p.rotate(a);
      p.beginPath();
      p.ellipse(len / 2, 0, len / 2, size * (0.075 - row * 0.01), 0, 0, TAU);
      p.fillStyle = fill;
      p.fill();
      if (edge) {
        p.strokeStyle = edge;
        p.lineWidth = 0.8;
        p.stroke();
      }
      p.restore();
    }
  }
  p.restore();
}

/** A bat at x, y, its wings flapping with f (-1..1) */
function bat(p: Pen, x: number, y: number, s: number, f: number, fill: string) {
  p.save();
  p.translate(x, y);
  p.scale(s, s);
  p.fillStyle = fill;
  p.beginPath();
  const up = f * 7;
  p.moveTo(0, -2);
  p.quadraticCurveTo(6, -4 - up, 16, -6 - up * 1.4);
  p.quadraticCurveTo(13, -1 - up * 0.4, 14, 3 - up * 0.2);
  p.quadraticCurveTo(10, 0, 8, 4);
  p.quadraticCurveTo(5, 1, 2, 4);
  p.lineTo(0, 3);
  p.lineTo(-2, 4);
  p.quadraticCurveTo(-5, 1, -8, 4);
  p.quadraticCurveTo(-10, 0, -14, 3 - up * 0.2);
  p.quadraticCurveTo(-13, -1 - up * 0.4, -16, -6 - up * 1.4);
  p.quadraticCurveTo(-6, -4 - up, 0, -2);
  p.fill();
  p.beginPath();
  p.ellipse(0, 0, 2.6, 4, 0, 0, TAU);
  p.fill();
  p.beginPath();
  p.moveTo(-2.4, -2.5);
  p.lineTo(-1.6, -6);
  p.lineTo(-0.6, -3);
  p.lineTo(0.6, -3);
  p.lineTo(1.6, -6);
  p.lineTo(2.4, -2.5);
  p.fill();
  p.restore();
}

function leaf(p: Pen, x: number, y: number, s: number, a: number, fill: string) {
  p.save();
  p.translate(x, y);
  p.rotate(a);
  p.scale(s, s);
  p.beginPath();
  p.moveTo(0, 0);
  p.quadraticCurveTo(5, -5, 12, 0);
  p.quadraticCurveTo(5, 5, 0, 0);
  p.fillStyle = fill;
  p.fill();
  p.strokeStyle = 'rgba(20,60,10,.5)';
  p.lineWidth = 0.6 / s;
  p.beginPath();
  p.moveTo(1, 0);
  p.lineTo(11, 0);
  p.stroke();
  p.restore();
}

function bloom(p: Pen, x: number, y: number, s: number, open: number, petal: string, heart: string) {
  if (open <= 0) return;
  p.save();
  p.translate(x, y);
  p.scale(s * outBack(open), s * outBack(open));
  for (let i = 0; i < 5; i++) {
    p.save();
    p.rotate(i * 1.2566);
    p.beginPath();
    p.ellipse(0, -5, 3.6, 5.5, 0, 0, TAU);
    p.fillStyle = petal;
    p.fill();
    p.restore();
  }
  dot(p, 0, 0, 2.6, heart);
  p.restore();
}

/** A three-toed footprint, toes up */
function toe3(p: Pen, x: number, y: number, s: number, a: number, fill: string) {
  p.save();
  p.translate(x, y);
  p.rotate(a);
  p.scale(s, s);
  p.fillStyle = fill;
  p.beginPath();
  p.ellipse(0, 5, 8.5, 9.5, 0, 0, TAU);
  p.fill();
  for (const r of [-0.55, 0, 0.55]) {
    p.save();
    p.rotate(r);
    p.beginPath();
    p.ellipse(0, -13, 4.4, 11, 0, 0, TAU);
    p.fill();
    p.beginPath();
    p.moveTo(-2.6, -22);
    p.lineTo(0, -31);
    p.lineTo(2.6, -22);
    p.fill();
    p.restore();
  }
  p.restore();
}

// ANGEL: ivory and gold with a halo; the wings unfurl, light pours down and feathers drift
const angel: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, H } = s;
    const { t } = m;
    if (t < m.land)
      parts(18, 4, (r) => {
        const born = r() * m.land;
        const k = (t - born) / 600;
        if (k < 0 || k > 1) return;
        const x = CX + (r() - 0.5) * 150;
        const y = CY + (r() - 0.5) * 80 - 20 * k;
        p.fillStyle = `rgba(255,246,210,${(1 - k) * 0.9})`;
        p.save();
        p.translate(x, y);
        p.rotate(0.785);
        p.fillRect(-2, -2, 4, 4);
        p.restore();
      });
    spread(s, m.land, 'rgba(255,236,170,.9)', 110, 3);
    if (!mo.win) return;
    veil(s, '255,248,226', 0.32 * mo.win);
    // Light shafts from above
    for (let i = 0; i < 6; i++) {
      const x = CX + (i - 2.5) * 46 + Math.sin(t / 700 + i) * 8;
      const a = mo.win * (0.22 + 0.12 * Math.sin(t / 300 + i * 2));
      const g = p.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgba(255,250,225,${a})`);
      g.addColorStop(1, 'rgba(255,250,225,0)');
      p.fillStyle = g;
      p.beginPath();
      p.moveTo(x - 8, 0);
      p.lineTo(x + 8, 0);
      p.lineTo(x + 34, H);
      p.lineTo(x - 22, H);
      p.fill();
    }
    light(s, CX, CY - 10, 10, 150, '255,240,190', 0.7 * mo.win);
    const op = outBack(seg(t, m.win, m.win + 650));
    wing(p, CX - 30, CY - 14, -1, op, 118 * (0.6 + 0.4 * op), 'rgba(255,253,246,.96)', 'rgba(196,160,80,.55)');
    wing(p, CX + 30, CY - 14, 1, op, 118 * (0.6 + 0.4 * op), 'rgba(255,253,246,.96)', 'rgba(196,160,80,.55)');
    parts(22, 8, (r) => {
      const born = m.win + 200 + r() * 1300;
      const k = (t - born) / 1400;
      if (k < 0 || k > 1) return;
      const x = CX + (r() - 0.5) * 280 + Math.sin(k * 6 + r() * 6) * 14;
      const y = -10 + k * (H + 20);
      p.save();
      p.globalAlpha = 1 - k * 0.6;
      p.translate(x, y);
      p.rotate(Math.sin(k * 5 + r() * 9) * 0.9);
      p.beginPath();
      p.ellipse(0, 0, 9, 2.6, 0, 0, TAU);
      p.fillStyle = '#fffaf0';
      p.fill();
      p.strokeStyle = 'rgba(190,150,70,.5)';
      p.lineWidth = 0.6;
      p.beginPath();
      p.moveTo(-9, 0);
      p.lineTo(9, 0);
      p.stroke();
      p.restore();
    });
  },
  die(s, mo) {
    const { p, m } = s;
    const { t } = m;
    if (!mo.win) {
      wing(p, -S * 0.42, -8, -1, 0.1, 46, '#fffaf0', 'rgba(190,150,70,.6)');
      wing(p, S * 0.42, -8, 1, 0.1, 46, '#fffaf0', 'rgba(190,150,70,.6)');
    }
    body(p, 26);
    const g = p.createRadialGradient(-22, -26, 6, 0, 0, 86);
    g.addColorStop(0, '#fffdf6');
    g.addColorStop(0.7, '#efe4cc');
    g.addColorStop(1, '#d9c8a2');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p, 26);
    p.clip();
    p.strokeStyle = 'rgba(196,150,52,.55)';
    p.lineWidth = 1.4;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      p.save();
      p.scale(sx, sy);
      p.beginPath();
      p.arc(-S / 2 + 4, -S / 2 + 4, 22, 0, 1.57);
      p.stroke();
      p.beginPath();
      p.arc(-S / 2 + 4, -S / 2 + 4, 14, 0.2, 1.37);
      p.stroke();
      p.restore();
    }
    p.restore();
    const gr = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    gr.addColorStop(0, '#f6d77a');
    gr.addColorStop(0.5, '#b8862a');
    gr.addColorStop(1, '#f2cf6a');
    p.strokeStyle = gr;
    p.lineWidth = 3.5;
    body(p, 26);
    p.stroke();
    const hy = -S / 2 - 14 + Math.sin(t / 260) * 2.5;
    p.save();
    p.shadowColor = '#ffe9a0';
    p.shadowBlur = 10 + 16 * mo.win;
    p.strokeStyle = '#f5d36b';
    p.lineWidth = 4;
    p.beginPath();
    p.ellipse(0, hy, 30 + 6 * mo.win, 7 + 1.5 * mo.win, 0, 0, TAU);
    p.stroke();
    p.restore();
    num(p, m.face, '700 54px Eczar', mo.win ? '#7a5512' : '#8a6420', mo.win ? '#fff3c4' : 'rgba(255,240,200,.8)', 8 + 18 * mo.win, 2);
  },
};

// VAMPIRE: a lacquered coffin; bats trail it, and on a win the moon rises red and the seat bleeds
function coffin(p: Pen) {
  p.beginPath();
  p.moveTo(-S * 0.3, -S * 0.56);
  p.lineTo(S * 0.3, -S * 0.56);
  p.lineTo(S * 0.52, -S * 0.16);
  p.lineTo(S * 0.34, S * 0.56);
  p.lineTo(-S * 0.34, S * 0.56);
  p.lineTo(-S * 0.52, -S * 0.16);
  p.closePath();
}

const vampire: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W } = s;
    const { t } = m;
    if (t < m.land + 300)
      parts(5, 12, (_r, i) => {
        const ph = t / 160 + i * 1.3;
        const a = t / 380 + i * 1.26;
        const d = 66 + 10 * Math.sin(ph);
        const fade = 1 - seg(t, m.land, m.land + 300);
        bat(p, CX + Math.cos(a) * d * 1.5, CY - 18 + Math.sin(a) * d * 0.55, 0.75, Math.sin(ph * 2.4), `rgba(30,6,14,${0.85 * fade})`);
      });
    spread(s, m.land, 'rgba(120,0,20,.8)', 110, 4);
    if (!mo.win) return;
    veil(s, '22,2,10', 0.62 * mo.win);
    const my = 62 + 70 * (1 - out3(seg(t, m.win, m.win + 900)));
    const mx = W - 64;
    light(s, mx, my, 20, 110, '200,20,30', 0.5 * mo.win);
    const mg = p.createRadialGradient(mx - 10, my - 10, 4, mx, my, 36);
    mg.addColorStop(0, '#ff6a5a');
    mg.addColorStop(1, '#8a0814');
    dot(p, mx, my, 34, mg);
    for (const [dx, dy, rad] of [[-10, -6, 7], [9, 8, 5], [12, -12, 4], [-6, 14, 4]]) dot(p, mx + dx, my + dy, rad, 'rgba(80,0,10,.35)');
    parts(16, 21, (r) => {
      const born = m.win + 100 + r() * 700;
      const k = (t - born) / 1300;
      if (k < 0 || k > 1) return;
      const a = -Math.PI / 2 + (r() - 0.5) * 2.6;
      const sp = 120 + r() * 120;
      const x = CX + Math.cos(a) * sp * out3(k) + Math.sin(k * 9 + r() * 6) * 6;
      const y = CY - 10 + Math.sin(a) * sp * out3(k);
      bat(p, x, y, 0.55 + 0.7 * out3(k), Math.sin(t / 55 + r() * 9), `rgba(12,0,6,${1 - k * k})`);
    });
    // The seat bleeds from the top
    parts(11, 33, (r, i) => {
      const x = 12 + (i * (W - 24)) / 10 + (r() - 0.5) * 10;
      const st = m.win + r() * 400;
      const k = seg(t, st, st + 900 + r() * 500);
      const len = (18 + r() * 38) * out3(k);
      if (!k) return;
      p.fillStyle = '#9c0a1e';
      p.fillRect(x - 2.5, 0, 5, len);
      dot(p, x, len, 4.2, '#9c0a1e');
      p.fillStyle = 'rgba(255,140,140,.4)';
      p.fillRect(x - 1.2, 0, 1.2, len * 0.8);
    });
    p.fillStyle = '#9c0a1e';
    p.fillRect(0, 0, W, 4 + 3 * mo.win);
  },
  die(s, mo) {
    const { p, m } = s;
    p.save();
    p.shadowColor = 'rgba(0,0,0,.45)';
    p.shadowBlur = 8;
    coffin(p);
    const g = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    g.addColorStop(0, '#8e1026');
    g.addColorStop(0.55, '#4a0412');
    g.addColorStop(1, '#22020a');
    p.fillStyle = g;
    p.fill();
    p.restore();
    p.save();
    coffin(p);
    p.clip();
    p.fillStyle = 'rgba(255,200,210,.18)';
    p.beginPath();
    p.moveTo(-S * 0.4, -S * 0.6);
    p.lineTo(-S * 0.2, -S * 0.6);
    p.lineTo(-S * 0.48, S * 0.1);
    p.lineTo(-S * 0.6, S * 0.1);
    p.fill();
    p.restore();
    p.strokeStyle = '#d8c6be';
    p.lineWidth = 2.2;
    coffin(p);
    p.stroke();
    p.save();
    p.scale(0.82, 0.82);
    p.strokeStyle = 'rgba(216,198,190,.45)';
    p.lineWidth = 1.2;
    coffin(p);
    p.stroke();
    p.restore();
    num(p, m.face, '700 50px Eczar', '#f6e8e2', mo.win ? '#ff2a40' : 'rgba(255,40,60,.6)', 10 + 16 * mo.win, 4);
    // Fangs
    p.fillStyle = '#f6e8e2';
    for (const x of [-7, 7]) {
      p.beginPath();
      p.moveTo(x - 3, -S * 0.56 + 1);
      p.lineTo(x + 3, -S * 0.56 + 1);
      p.lineTo(x, -S * 0.56 + 8 + 2 * mo.win);
      p.fill();
    }
  },
};

// DRAGON: crimson scales; on a win great eyes open in the dark and fire sweeps the seat
function hex(p: Pen) {
  p.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    if (i) p.lineTo(Math.cos(a) * S * 0.58, Math.sin(a) * S * 0.58);
    else p.moveTo(Math.cos(a) * S * 0.58, Math.sin(a) * S * 0.58);
  }
  p.closePath();
}

const dragon: Skin = {
  back(s, mo) {
    const { p, m, CX, CY } = s;
    const { t } = m;
    if (t < m.land)
      parts(20, 41, (r) => {
        const born = r() * m.land;
        const k = (t - born) / 450;
        if (k < 0 || k > 1) return;
        const a = r() * 6.28;
        dot(p, CX + Math.cos(a) * (50 + 40 * k), CY + Math.sin(a) * (40 + 30 * k) - 30 * k, 2, `rgba(255,${(130 + r() * 90) | 0},40,${1 - k})`);
      });
    spread(s, m.land, 'rgba(255,170,60,.85)', 115, 4);
    if (!mo.win) return;
    veil(s, '26,4,2', 0.66 * mo.win);
    light(s, CX, CY, 20, 170, '255,90,20', 0.25 * mo.win);
    const op = inOut(seg(t, m.win, m.win + 450));
    const pw = 4.5 - 3 * seg(t, m.win + 350, m.win + 800);
    // The eyes open in the dark either side
    for (const side of [-1, 1]) {
      const ex = CX + side * 96;
      const ey = CY - 52;
      const ew = 30;
      const eh = 13 * op;
      if (op <= 0) continue;
      p.save();
      p.translate(ex, ey);
      p.rotate(side * 0.22);
      p.fillStyle = 'rgba(0,0,0,.35)';
      p.beginPath();
      p.moveTo(-ew - 8, -6);
      p.quadraticCurveTo(0, -30, ew + 10, -14);
      p.lineTo(ew + 6, -8);
      p.quadraticCurveTo(0, -20, -ew - 4, 0);
      p.fill();
      p.save();
      p.shadowColor = '#ffa020';
      p.shadowBlur = 18;
      p.beginPath();
      p.moveTo(-ew, 0);
      p.quadraticCurveTo(0, -eh * 1.6, ew, 0);
      p.quadraticCurveTo(0, eh * 1.6, -ew, 0);
      p.closePath();
      const ig = p.createRadialGradient(0, 0, 2, 0, 0, ew);
      ig.addColorStop(0, '#fff3a0');
      ig.addColorStop(0.5, '#f4a018');
      ig.addColorStop(1, '#a03a04');
      p.fillStyle = ig;
      p.fill();
      p.restore();
      p.beginPath();
      p.moveTo(-ew, 0);
      p.quadraticCurveTo(0, -eh * 1.6, ew, 0);
      p.quadraticCurveTo(0, eh * 1.6, -ew, 0);
      p.closePath();
      p.clip();
      p.fillStyle = '#140400';
      p.beginPath();
      p.ellipse(0, 0, pw, 16, 0, 0, TAU);
      p.fill();
      p.restore();
    }
    // The breath sweeps the seat in an arc from the top of the die
    const fk = seg(t, m.win + 450, m.win + 1400);
    const fade = 1 - seg(t, m.win + 1350, m.win + 1600);
    if (fk > 0 && fade > 0) {
      for (const side of [-1, 1]) {
        const ang = (side < 0 ? Math.PI : 0) + side * (0.38 - 0.7 * inOut(fk));
        const ox = CX + side * 20;
        const oy = CY + 4;
        const L = 40 + 170 * out3(seg(t, m.win + 450, m.win + 800));
        p.save();
        p.translate(ox, oy);
        p.rotate(ang);
        p.globalAlpha = fade;
        const g = p.createLinearGradient(0, 0, L, 0);
        g.addColorStop(0, 'rgba(255,250,200,.9)');
        g.addColorStop(0.35, 'rgba(255,170,40,.6)');
        g.addColorStop(0.8, 'rgba(230,60,10,.35)');
        g.addColorStop(1, 'rgba(160,20,0,0)');
        p.fillStyle = g;
        p.beginPath();
        p.moveTo(0, -5);
        p.quadraticCurveTo(L * 0.5, -20 - 4 * Math.sin(t / 50), L, -38);
        p.lineTo(L, 38);
        p.quadraticCurveTo(L * 0.5, 20 + 4 * Math.sin(t / 60), 0, 5);
        p.closePath();
        p.fill();
        for (let i = 0; i < 34; i++) {
          const r = seeded(977 * (i + 3));
          r();
          const d = ((i / 34) * L + t * 0.45) % L;
          const w = 7 + d * 0.24;
          const y = (r() - 0.5) * d * 0.4 + Math.sin(t / 40 + i) * 4;
          const bg = p.createRadialGradient(d, y, 1, d, y, w);
          bg.addColorStop(0, `rgba(255,${Math.max(0, (230 - d * 0.6) | 0)},${Math.max(0, (150 - d * 0.7) | 0)},${0.9 * (1 - (0.55 * d) / L)})`);
          bg.addColorStop(0.6, `rgba(240,70,10,${0.5 * (1 - (0.5 * d) / L)})`);
          bg.addColorStop(1, 'rgba(200,30,0,0)');
          dot(p, d, y, w, bg);
        }
        p.restore();
      }
    }
    parts(36, 51, (r) => {
      const born = m.win + 500 + r() * 1000;
      const k = (t - born) / 800;
      if (k < 0 || k > 1) return;
      const a = r() * 6.28;
      const d = 30 + r() * 120;
      p.fillStyle = `rgba(255,${(170 + r() * 70) | 0},70,${1 - k})`;
      p.fillRect(CX + Math.cos(a) * d, CY - 30 + Math.sin(a) * d * 0.5 - 40 * k, 2.2, 2.2);
    });
  },
  die(s, mo) {
    const { p, m } = s;
    hex(p);
    const g = p.createRadialGradient(-18, -22, 6, 0, 0, 80);
    g.addColorStop(0, '#d0302a');
    g.addColorStop(1, '#4a0a0a');
    p.fillStyle = g;
    p.fill();
    p.save();
    hex(p);
    p.clip();
    p.strokeStyle = 'rgba(30,0,0,.55)';
    p.lineWidth = 1.6;
    for (let row = -5; row <= 5; row++)
      for (let col = -5; col <= 5; col++) {
        const x = col * 14 + (row & 1) * 7;
        const y = row * 10;
        p.beginPath();
        p.arc(x, y, 8, 0.15, Math.PI - 0.15);
        p.stroke();
      }
    p.fillStyle = 'rgba(255,200,120,.12)';
    p.beginPath();
    p.ellipse(-16, -22, 26, 14, -0.5, 0, TAU);
    p.fill();
    p.restore();
    const gr = p.createLinearGradient(0, -S / 2, 0, S / 2);
    gr.addColorStop(0, '#f6c868');
    gr.addColorStop(1, '#8a5a18');
    p.strokeStyle = gr;
    p.lineWidth = 3;
    hex(p);
    p.stroke();
    // Horns
    p.fillStyle = '#f0c060';
    for (const side of [-1, 1]) {
      p.beginPath();
      p.moveTo(side * 12, -S * 0.5);
      p.quadraticCurveTo(side * 22, -S * 0.68, side * 30, -S * 0.74);
      p.quadraticCurveTo(side * 22, -S * 0.58, side * 20, -S * 0.44);
      p.fill();
    }
    num(p, m.face, '900 48px Archivo', '#ffd77a', mo.win ? '#ff8a00' : 'rgba(255,120,0,.6)', 10 + 16 * mo.win, 2, 'rgba(50,6,0,.8)');
  },
};

// ELF: carved living wood; on a win vines climb in from the corners and bloom
type Pt = [number, number];

/** The vines' paths for a seat: from four corners and the bottom middle towards the die */
function vinesFor(s: Scene): Pt[][] {
  const { W, H, CX, CY } = s;
  const r = seeded(61);
  const starts: Pt[] = [[0, H], [W, H], [0, 0], [W, 0], [W * 0.5, H]];
  return starts.map(([x, y], i) => {
    const pts: Pt[] = [[x, y]];
    const tx = CX + (r() - 0.5) * 70;
    const ty = CY + (r() - 0.5) * 30;
    for (let k = 1; k <= 6; k++) {
      const f = k / 6;
      pts.push([x + (tx - x) * f * 0.78 + Math.sin(f * 5 + i) * 18, y + (ty - y) * f * 0.78 + Math.cos(f * 4 + i) * 14]);
    }
    return pts;
  });
}

const vinePt = (pts: Pt[], f: number): Pt => {
  const n = pts.length - 1;
  const i = Math.min(n - 1, Math.floor(f * n));
  const k = f * n - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
};

const elf: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W } = s;
    const { t } = m;
    // Leaves drift across the seat
    parts(10, 63, (r) => {
      const born = r() * 3600;
      const k = ((t - born + 3600) % 3600) / 2400;
      if (k > 1 || (t < 300 && born > t)) return;
      leaf(
        p,
        -10 + k * (W + 20) * (r() * 0.4 + 0.6),
        10 + r() * 60 + Math.sin(k * 8 + r() * 6) * 16 + k * 70,
        0.9 + r() * 0.6,
        k * 8 + r() * 6,
        `rgba(${(110 + r() * 60) | 0},${(170 + r() * 50) | 0},60,.85)`,
      );
    });
    spread(s, m.land, 'rgba(200,255,150,.85)', 110, 3);
    if (!mo.win) return;
    veil(s, '8,30,6', 0.42 * mo.win);
    light(s, CX, CY, 10, 160, '170,255,120', 0.35 * mo.win);
    vinesFor(s).forEach((pts, vi) => {
      const st = m.win + vi * 90;
      const f = out3(seg(t, st, st + 1000));
      if (!f) return;
      p.save();
      p.lineCap = 'round';
      p.strokeStyle = '#3d6b1e';
      p.lineWidth = 5;
      p.beginPath();
      p.moveTo(pts[0][0], pts[0][1]);
      const N = 40;
      for (let k = 1; k <= N * f; k++) {
        const [x, y] = vinePt(pts, k / N);
        p.lineTo(x, y);
      }
      p.stroke();
      p.strokeStyle = '#6aa83a';
      p.lineWidth = 1.6;
      p.stroke();
      p.restore();
      for (let k = 1; k < 8; k++) {
        const g = k / 8;
        if (g > f) break;
        const [x, y] = vinePt(pts, g);
        const a = (k & 1 ? -1 : 1) * 1.1 + vi;
        leaf(p, x, y, 0.9 + 0.5 * out3((f - g) * 4), a, k & 1 ? '#5fae36' : '#86c94a');
      }
      const [bx, by] = vinePt(pts, Math.max(0.01, f));
      bloom(p, bx, by, 1.15, seg(t, st + 800, st + 1200), vi & 1 ? '#fff6fb' : '#ffd6ea', '#f7c948');
    });
    // Fireflies
    parts(14, 67, (r) => {
      const x = CX + (r() - 0.5) * 260 + Math.sin(t / 500 + r() * 9) * 12;
      const y = CY + (r() - 0.5) * 150 + Math.cos(t / 600 + r() * 9) * 10;
      const a = mo.win * (0.5 + 0.5 * Math.sin(t / 140 + r() * 20));
      p.save();
      p.shadowColor = '#d6ff7a';
      p.shadowBlur = 8;
      dot(p, x, y, 2, `rgba(230,255,150,${a})`);
      p.restore();
    });
  },
  die(s, mo) {
    const { p, m } = s;
    body(p, 30);
    const g = p.createRadialGradient(-20, -24, 4, 0, 0, 84);
    g.addColorStop(0, '#9a6e40');
    g.addColorStop(1, '#4a3018');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p, 30);
    p.clip();
    p.strokeStyle = 'rgba(40,22,8,.45)';
    p.lineWidth = 1.3;
    for (let i = 1; i < 9; i++) {
      p.beginPath();
      p.ellipse(16, 22, i * 11, i * 8, 0.3, 0, TAU);
      p.stroke();
    }
    p.restore();
    p.strokeStyle = '#3a2410';
    p.lineWidth = 3;
    body(p, 30);
    p.stroke();
    p.strokeStyle = '#5c9a2e';
    p.lineWidth = 2.2;
    p.beginPath();
    p.moveTo(-S / 2 + 6, S / 2 - 10);
    p.bezierCurveTo(-S / 2 + 10, 0, -10, -S / 2 + 2, S / 2 - 10, -S / 2 + 6);
    p.stroke();
    [[0.15, -1], [0.4, 1], [0.62, -1], [0.85, 1]].forEach(([k, side], i) => {
      const x = -S / 2 + 6 + k * (S - 16);
      const y = S / 2 - 10 - k * (S - 16) - Math.sin(k * 3.14) * 20;
      leaf(p, x, y, 0.9, -0.8 + side * 0.9, i & 1 ? '#7cc24a' : '#5fae36');
    });
    num(p, m.face, '700 50px Eczar', '#ecffd8', mo.win ? '#b6ff6a' : 'rgba(170,255,110,.55)', 8 + 16 * mo.win, 4, 'rgba(30,18,6,.7)');
  },
};

// GOBLIN: a riveted bomb; the fuse fizzes while it rolls, burns down on landing and goes off on a win
const goblin: Skin = {
  back(s, mo) {
    const { p, m, CX, CY } = s;
    const { t } = m;
    spread(s, m.land, 'rgba(255,220,120,.85)', 110, 3);
    if (!mo.win && t < m.win) return;
    const k = seg(t, m.win, m.win + 520);
    if (k < 1) veil(s, '255,250,220', 0.9 * (1 - k) * (k > 0 ? 1 : 0));
    veil(s, '40,20,10', 0.3 * mo.win);
    const star = (r0: number, r1: number, n: number, rot: number, fill: string) => {
      p.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const a = rot + (i * Math.PI) / n;
        const rad = i & 1 ? r0 : r1;
        const x = CX + Math.cos(a) * rad;
        const y = CY - 6 + Math.sin(a) * rad * 0.82;
        if (i) p.lineTo(x, y);
        else p.moveTo(x, y);
      }
      p.closePath();
      p.fillStyle = fill;
      p.fill();
    };
    const b = outBack(seg(t, m.win, m.win + 420));
    const fade = 1 - seg(t, m.win + 1100, m.win + 1600) * 0.55;
    p.save();
    p.globalAlpha = fade;
    star(70 * b, 140 * b, 11, t / 2000, '#e83a1e');
    star(56 * b, 112 * b, 11, 0.14 + t / 1800, '#ff9a1a');
    star(40 * b, 78 * b, 9, 0.3, '#ffe04a');
    p.restore();
    // Smoke
    parts(16, 71, (r) => {
      const a = r() * 6.28;
      const sp = 70 + r() * 90;
      const kk = seg(t, m.win + 80, m.win + 1400 + r() * 400);
      if (!kk || kk >= 1) return;
      const x = CX + Math.cos(a) * sp * out3(kk);
      const y = CY - 6 + Math.sin(a) * sp * 0.8 * out3(kk) - 20 * kk;
      const rad = (10 + r() * 14) * (0.6 + kk);
      dot(p, x, y, rad, `rgba(${(70 + r() * 40) | 0},${(60 + r() * 30) | 0},${(55 + r() * 20) | 0},${0.75 * (1 - kk)})`);
    });
    // Shrapnel
    parts(26, 73, (r) => {
      const a = r() * 6.28;
      const sp = 110 + r() * 160;
      const kk = seg(t, m.win, m.win + 900);
      if (!kk || kk >= 1) return;
      const x = CX + Math.cos(a) * sp * kk;
      const y = CY + Math.sin(a) * sp * 0.7 * kk + 140 * kk * kk;
      p.save();
      p.translate(x, y);
      p.rotate(kk * 12 + r() * 6);
      p.fillStyle = r() > 0.5 ? '#3b3b44' : '#b07a2a';
      p.fillRect(-3, -2, 6, 4);
      p.restore();
    });
  },
  die(s) {
    const { p, m } = s;
    const { t } = m;
    const won = t >= m.win;
    if (!won) {
      // The fuse: it burns down in the 600ms after landing, as Milo's does before its win
      const burn = seg(t, m.land, m.land + 600);
      const fx = 26 + 16 * (1 - burn);
      const fy = -50 - 14 * (1 - burn);
      p.save();
      p.lineCap = 'round';
      p.strokeStyle = '#c8b28a';
      p.lineWidth = 3;
      p.beginPath();
      p.moveTo(24, -36);
      p.quadraticCurveTo(32, -52, fx, fy);
      p.stroke();
      p.restore();
      parts(8, Math.floor(t / 60) + 1, (r) => {
        const a = r() * 6.28;
        const d = 3 + r() * 10;
        p.fillStyle = r() > 0.4 ? '#ffe46a' : '#ff8a1a';
        p.fillRect(fx + Math.cos(a) * d, fy + Math.sin(a) * d, 2.2, 2.2);
      });
      p.save();
      p.shadowColor = '#ffb020';
      p.shadowBlur = 12;
      dot(p, fx, fy, 3.5, '#fff6c0');
      p.restore();
    }
    p.fillStyle = won ? '#2a2620' : '#4a4a52';
    p.save();
    p.translate(22, -34);
    p.rotate(0.6);
    p.fillRect(-9, -7, 18, 12);
    p.restore();
    p.beginPath();
    p.arc(0, 2, 46, 0, TAU);
    const g = p.createRadialGradient(-16, -14, 4, 0, 2, 50);
    g.addColorStop(0, won ? '#5a544a' : '#6e7480');
    g.addColorStop(1, won ? '#14110c' : '#1c1e24');
    p.fillStyle = g;
    p.fill();
    p.strokeStyle = won ? '#0c0a06' : '#9aa0aa';
    p.lineWidth = 2;
    p.stroke();
    p.strokeStyle = 'rgba(160,166,176,.5)';
    p.lineWidth = 3;
    p.beginPath();
    p.ellipse(0, 2, 46, 14, 0, 0, TAU);
    p.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.28;
      dot(p, Math.cos(a) * 46, 2 + Math.sin(a) * 14, 2.2, won ? '#4a4030' : '#b8bec8');
    }
    if (won) {
      for (const [x, y, r] of [[-18, -18, 14], [20, 20, 12], [-6, 28, 9]]) dot(p, x, y, r, 'rgba(0,0,0,.35)');
    } else {
      p.fillStyle = 'rgba(255,255,255,.22)';
      p.beginPath();
      p.ellipse(-16, -16, 12, 7, -0.7, 0, TAU);
      p.fill();
    }
    num(p, m.face, '900 44px Archivo', won ? '#ffe46a' : '#f6f0e0', won ? '#ff8a1a' : null, 14, 4, won ? '#3a1a00' : 'rgba(0,0,0,.6)');
  },
};

// ZOMBIE: a mossy, stitched gravestone; on a win fog rolls in and hands break through the ground
function stone(p: Pen) {
  p.beginPath();
  p.moveTo(-S * 0.44, S * 0.52);
  p.lineTo(-S * 0.44, -S * 0.12);
  p.arc(0, -S * 0.12, S * 0.44, Math.PI, 0);
  p.lineTo(S * 0.44, S * 0.52);
  p.closePath();
}

function finger(p: Pen, len: number) {
  p.beginPath();
  p.moveTo(-1.8, 2);
  p.lineTo(-1.5, -len);
  p.quadraticCurveTo(0, -len - 3, 1.5, -len);
  p.lineTo(1.8, 2);
  p.fill();
  p.stroke();
}

function hand(p: Pen, x: number, y: number, s: number, rise: number, flex: number) {
  p.save();
  p.translate(x, y);
  p.scale(s, s);
  p.fillStyle = '#6f8a5a';
  p.strokeStyle = '#2c3a22';
  p.lineWidth = 1.4;
  p.beginPath();
  p.moveTo(-7, 0);
  p.lineTo(-6, -rise);
  p.lineTo(6, -rise);
  p.lineTo(7, 0);
  p.closePath();
  p.fill();
  p.stroke();
  const top = -rise;
  p.beginPath();
  p.ellipse(0, top - 6, 9, 9, 0, 0, TAU);
  p.fill();
  p.stroke();
  [-6.5, -2.2, 2.2, 6.5].forEach((fx, i) => {
    const len = 13 - Math.abs(i - 1.5) * 2;
    p.save();
    p.translate(fx, top - 12);
    p.rotate((i - 1.5) * 0.18 + flex * (i & 1 ? 0.15 : -0.12));
    finger(p, len);
    p.restore();
  });
  // The thumb
  p.save();
  p.translate(-9, top - 4);
  p.rotate(-0.9 + flex * 0.2);
  p.beginPath();
  p.moveTo(-1.8, 2);
  p.lineTo(-1.6, -9);
  p.quadraticCurveTo(0, -11, 1.6, -9);
  p.lineTo(1.8, 2);
  p.fill();
  p.stroke();
  p.restore();
  // A ragged cuff
  p.fillStyle = '#5a3a2a';
  p.fillRect(-7.5, -10, 15, 4);
  p.restore();
}

const zombie: Skin = {
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    if (t >= m.land)
      parts(14, 81, (r) => {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.6;
        const sp = 30 + r() * 50;
        const k = seg(t, m.land, m.land + 500 + r() * 200);
        if (!k || k >= 1) return;
        dot(p, CX + Math.cos(a) * sp * k, CY + S / 2 - 4 + Math.sin(a) * sp * k + 90 * k * k, 2.6, `rgba(70,50,30,${1 - k})`);
      });
    if (!mo.win) return;
    veil(s, '14,24,14', 0.55 * mo.win);
    // The ground
    p.fillStyle = `rgba(36,26,18,${mo.win})`;
    p.beginPath();
    p.moveTo(0, H);
    p.lineTo(0, H - 22);
    for (let x = 0; x <= W; x += 20) p.lineTo(x, H - 22 - Math.sin(x * 0.07) * 4);
    p.lineTo(W, H);
    p.fill();
    [[34, 0], [86, 120], [214, 60], [268, 200]].forEach(([at, d], i) => {
      const x = (at * W) / 300;
      const k = seg(t, m.win + 150 + d, m.win + 550 + d);
      const rise = 58 * outBack(k);
      const flex = Math.sin(t / 120 + i * 2);
      if (k <= 0) return;
      hand(p, x, H - 16, 0.95, rise, flex);
      parts(8, 90 + i, (r) => {
        const a = -Math.PI / 2 + (r() - 0.5) * 2;
        const sp = 20 + r() * 30;
        const kk = seg(t, m.win + 150 + d, m.win + 650 + d);
        if (!kk || kk >= 1) return;
        dot(p, x + Math.cos(a) * sp * kk, H - 18 + Math.sin(a) * sp * kk + 60 * kk * kk, 2.4, `rgba(60,42,26,${1 - kk})`);
      });
    });
  },
  die(s, mo) {
    const { p, m } = s;
    stone(p);
    const g = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    g.addColorStop(0, '#a3a8a0');
    g.addColorStop(1, '#4e544c');
    p.fillStyle = g;
    p.fill();
    p.save();
    stone(p);
    p.clip();
    for (const [x, y, r] of [[-34, 40, 18], [-14, 48, 14], [30, 44, 16], [40, 20, 9], [-40, 10, 8]]) dot(p, x, y, r, 'rgba(80,130,50,.85)');
    for (const [x, y, r] of [[-28, 36, 7], [34, 40, 6]]) dot(p, x, y, r, 'rgba(120,170,70,.7)');
    p.strokeStyle = 'rgba(30,30,28,.6)';
    p.lineWidth = 1.4;
    p.beginPath();
    p.moveTo(24, -50);
    p.lineTo(16, -30);
    p.lineTo(22, -18);
    p.lineTo(14, -2);
    p.stroke();
    p.restore();
    p.strokeStyle = '#3a3e38';
    p.lineWidth = 2.4;
    stone(p);
    p.stroke();
    // The stitches
    p.strokeStyle = '#2a2018';
    p.lineWidth = 2;
    p.beginPath();
    p.moveTo(-36, 30);
    p.lineTo(34, 24);
    p.stroke();
    for (let i = 0; i < 8; i++) {
      const x = -32 + i * 9;
      const y = 29.6 - i * 0.78;
      p.beginPath();
      p.moveTo(x - 2, y - 5);
      p.lineTo(x + 2, y + 5);
      p.stroke();
    }
    num(p, m.face, '700 46px Eczar', '#d8ffc0', mo.win ? '#7aff4a' : 'rgba(120,255,80,.45)', 8 + 18 * mo.win, -6, 'rgba(20,24,18,.75)');
  },
  front(s, mo) {
    if (!mo.win) return;
    const { p, m, W, H } = s;
    const { t } = m;
    // Fog
    for (let i = 0; i < 3; i++) {
      const yy = H - 30 + i * 10;
      const sh = (t / (18 + i * 6)) % (W * 2);
      for (let j = -1; j < 4; j++) {
        const x = j * 120 - sh * 0.25 + i * 40;
        const g = p.createRadialGradient(x, yy, 4, x, yy, 70);
        g.addColorStop(0, `rgba(160,230,140,${0.28 * mo.win})`);
        g.addColorStop(1, 'rgba(160,230,140,0)');
        p.fillStyle = g;
        p.fillRect(x - 70, yy - 70, 140, 140);
      }
    }
  },
};

// MERFOLK: pearly scales; bubbles stream as it rolls, and on a win the sea rises and a wave breaks over the seat
const merfolk: Skin = {
  back(s, mo) {
    const { p, m, CX, W, H } = s;
    const { t } = m;
    parts(16, 101, (r) => {
      const born = r() * 3600;
      const k = ((t - born + 3600) % 3600) / 1500;
      if (k > 1 || born > t) return;
      const x = CX + (r() - 0.5) * 200 + Math.sin(k * 10 + r() * 6) * 5;
      const y = H + 6 - k * (H + 20);
      const rad = 2 + r() * 4;
      p.strokeStyle = `rgba(230,255,255,${0.7 * (1 - k * 0.5)})`;
      p.lineWidth = 1.2;
      p.beginPath();
      p.arc(x, y, rad, 0, TAU);
      p.stroke();
    });
    spread(s, m.land, 'rgba(200,255,255,.9)', 115, 3);
    if (!mo.win) return;
    const lvl = H - H * 0.62 * out3(seg(t, m.win, m.win + 700));
    const wg = p.createLinearGradient(0, lvl - 10, 0, H);
    wg.addColorStop(0, 'rgba(60,200,220,.85)');
    wg.addColorStop(1, 'rgba(10,60,110,.95)');
    p.fillStyle = wg;
    p.beginPath();
    p.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) p.lineTo(x, lvl + Math.sin(x / 22 + t / 160) * 5);
    p.lineTo(W, H);
    p.fill();
    p.strokeStyle = 'rgba(255,255,255,.7)';
    p.lineWidth = 2;
    p.beginPath();
    for (let x = 0; x <= W; x += 6) {
      if (x) p.lineTo(x, lvl + Math.sin(x / 22 + t / 160) * 5);
      else p.moveTo(x, lvl + Math.sin(x / 22 + t / 160) * 5);
    }
    p.stroke();
    p.save();
    p.globalAlpha = 0.25 * mo.win;
    p.strokeStyle = '#e8ffff';
    p.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      const y = lvl + 18 + i * 12;
      const ph = t / 300 + i;
      p.beginPath();
      for (let x = 0; x <= W; x += 10) {
        if (x) p.lineTo(x, y + Math.sin(x / 15 + ph) * 3);
        else p.moveTo(x, y + Math.sin(x / 15 + ph) * 3);
      }
      p.stroke();
    }
    p.restore();
  },
  die(s, mo) {
    const { p, m } = s;
    const { t } = m;
    body(p, 24);
    const g = p.createLinearGradient(-S / 2, -S / 2, S / 2, S / 2);
    g.addColorStop(0, '#bff6ee');
    g.addColorStop(0.5, '#3fb7c4');
    g.addColorStop(1, '#1d5d8a');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p, 24);
    p.clip();
    for (let row = -5; row <= 5; row++)
      for (let col = -5; col <= 5; col++) {
        const x = col * 16 + (row & 1) * 8;
        const y = row * 11;
        const hue = (x + y + t / 12) % 60;
        p.strokeStyle = `hsla(${170 + hue},80%,92%,.5)`;
        p.lineWidth = 1.3;
        p.beginPath();
        p.arc(x, y, 9, 0.2, Math.PI - 0.2);
        p.stroke();
      }
    // A sheen sweeps across
    const sh = p.createLinearGradient(-S / 2, 0, S / 2, 0);
    const at = ((t / 900) % 1.6) - 0.3;
    sh.addColorStop(clamp(at - 0.15), 'rgba(255,255,255,0)');
    sh.addColorStop(clamp(at), 'rgba(255,255,255,.35)');
    sh.addColorStop(clamp(at + 0.15), 'rgba(255,255,255,0)');
    p.fillStyle = sh;
    p.fillRect(-S / 2, -S / 2, S, S);
    p.restore();
    p.strokeStyle = '#f4fff8';
    p.lineWidth = 2.6;
    body(p, 24);
    p.stroke();
    // A pearl
    p.save();
    p.shadowColor = '#fff';
    p.shadowBlur = 6;
    dot(p, 0, -S / 2, 5, '#fffaf2');
    p.restore();
    num(p, m.face, '800 50px Archivo', '#ffffff', mo.win ? '#7af0ff' : 'rgba(20,80,120,.6)', 8 + 16 * mo.win, 2, 'rgba(10,60,100,.55)');
  },
  front(s) {
    // The breaker crashes over left to right, then foam
    const { p, m, CX, W, H } = s;
    const { t } = m;
    const k = seg(t, m.win + 350, m.win + 1250);
    if (!k || k >= 1.0001) return;
    const cx = -90 + k * (W + 200);
    const crest = 64 + 26 * Math.sin(k * 3.1);
    p.save();
    p.globalAlpha = 0.8 * (1 - seg(t, m.win + 1050, m.win + 1250));
    const g = p.createLinearGradient(cx - 120, 0, cx + 40, 0);
    g.addColorStop(0, 'rgba(20,110,160,0)');
    g.addColorStop(0.6, 'rgba(40,170,200,.7)');
    g.addColorStop(1, 'rgba(200,250,255,.95)');
    p.fillStyle = g;
    p.beginPath();
    p.moveTo(cx - 160, H);
    p.lineTo(cx - 160, H - crest * 0.7);
    p.quadraticCurveTo(cx - 40, H - crest * 1.9, cx + 30, H - crest * 1.55);
    p.quadraticCurveTo(cx + 54, H - crest * 1.2, cx + 30, H - crest * 1.0);
    p.quadraticCurveTo(cx + 12, H - crest * 0.7, cx + 46, H);
    p.closePath();
    p.fill();
    parts(26, 111, (r) => {
      const x = cx + 10 + (r() - 0.3) * 70;
      const y = H - crest * (1.1 + r() * 0.7) - r() * 20;
      const a = 0.6 + r() * 0.4;
      dot(p, x, y, 2 + r() * 5, `rgba(255,255,255,${a})`);
    });
    p.restore();
    parts(20, 117, (r) => {
      const born = m.win + 900 + r() * 400;
      const kk = (t - born) / 700;
      if (kk < 0 || kk > 1) return;
      const a = -Math.PI / 2 + (r() - 0.5) * 2.4;
      const sp = 60 + r() * 90;
      dot(p, CX + (r() - 0.5) * 120 + Math.cos(a) * sp * kk, H * 0.45 + Math.sin(a) * sp * kk + 120 * kk * kk, 2.4, `rgba(255,255,255,${1 - kk})`);
    });
  },
};

// DINOSAUR: amber with a fossil inside; on a win the ground shakes under giant footprints
const STEPS = [[60, 150, -0.15, 0], [126, 116, 0.12, 220], [190, 152, -0.1, 440], [252, 118, 0.14, 660]];

const dinoLift = (t: number, win: number) => {
  let y = 0;
  for (const [, , , d] of STEPS) {
    const k = seg(t, win + 200 + d, win + 380 + d);
    if (k > 0 && k < 1) y += Math.sin(k * Math.PI) * 9;
  }
  return y;
};

const dinosaur: Skin = {
  shake(s) {
    let x = 0;
    for (const [, , , d] of STEPS) x += shake(s.m.t, s.m.win + 200 + d, 6, 220);
    return x;
  },
  back(s, mo) {
    const { p, m, CX, CY, W, H } = s;
    const { t } = m;
    if (t >= m.land)
      parts(16, 121, (r) => {
        const a = r() * 6.28;
        const d = 40 + r() * 60;
        const k = seg(t, m.land, m.land + 700);
        if (!k || k >= 1) return;
        dot(p, CX + Math.cos(a) * d * out3(k), CY + S / 2 - 4 + Math.sin(a) * d * 0.25 * out3(k), 6 + 8 * k, `rgba(200,170,120,${0.6 * (1 - k)})`);
      });
    spread(s, m.land, 'rgba(255,200,110,.85)', 115, 4);
    if (!mo.win) return;
    veil(s, '40,24,8', 0.45 * mo.win);
    STEPS.forEach(([sx, sy, a, d], i) => {
      const x = (sx * W) / 300;
      const y = (sy * H) / 200;
      const at = m.win + 200 + d;
      const k = seg(t, at - 120, at);
      if (!k) return;
      const sc = 1.35 + (1 - k) * 1.1;
      p.save();
      p.globalAlpha = k;
      toe3(p, x, y, sc, a, 'rgba(36,20,6,.62)');
      if (t >= at) {
        p.strokeStyle = 'rgba(30,16,4,.5)';
        p.lineWidth = 1.4;
        for (let j = 0; j < 5; j++) {
          const aa = j * 1.25 + i;
          p.beginPath();
          p.moveTo(x + Math.cos(aa) * 20, y + Math.sin(aa) * 16);
          p.lineTo(x + Math.cos(aa) * 34, y + Math.sin(aa) * 26 + 4);
          p.stroke();
        }
      }
      p.restore();
      parts(10, 130 + i, (r) => {
        const kk = seg(t, at, at + 600);
        if (!kk || kk >= 1) return;
        const aa = r() * 6.28;
        const dd = 20 + r() * 34;
        dot(p, x + Math.cos(aa) * dd * out3(kk), y + 16 + Math.sin(aa) * dd * 0.4 * out3(kk) - 10 * kk, 5 + 9 * kk, `rgba(210,180,130,${0.7 * (1 - kk)})`);
      });
    });
    for (let i = 0; i < 3; i++) {
      const k = seg(t, m.win + 900 + i * 140, m.win + 1500 + i * 140);
      if (!k || k >= 1) continue;
      p.strokeStyle = `rgba(255,220,150,${0.7 * (1 - k)})`;
      p.lineWidth = 3 * (1 - k) + 0.5;
      p.beginPath();
      p.arc(CX, CY - 4, 50 + 130 * out3(k), 0, TAU);
      p.stroke();
    }
  },
  die(s, mo) {
    const { p, m } = s;
    p.save();
    p.translate(0, -dinoLift(m.t, m.win));
    body(p, 30);
    const g = p.createRadialGradient(-18, -22, 4, 0, 0, 84);
    g.addColorStop(0, '#ffd27a');
    g.addColorStop(0.55, '#e08a1c');
    g.addColorStop(1, '#8a3e06');
    p.fillStyle = g;
    p.fill();
    p.save();
    body(p, 30);
    p.clip();
    toe3(p, -14, 16, 1.25, -0.25, 'rgba(90,40,4,.32)');
    parts(10, 141, (r) => dot(p, (r() - 0.5) * S, (r() - 0.5) * S, 1 + r() * 2.4, 'rgba(255,240,200,.18)'));
    p.fillStyle = 'rgba(255,255,255,.22)';
    p.beginPath();
    p.ellipse(-20, -26, 22, 10, -0.6, 0, TAU);
    p.fill();
    p.restore();
    p.strokeStyle = 'rgba(120,56,6,.9)';
    p.lineWidth = 2.6;
    body(p, 30);
    p.stroke();
    num(p, m.face, '900 48px Archivo', '#4a2002', mo.win ? '#fff0b0' : 'rgba(255,230,160,.6)', 8 + 14 * mo.win, 2);
    p.restore();
  },
};

const SKINS: Record<TribeDieId, Skin> = { angel, vampire, dragon, elf, goblin, zombie, merfolk, dinosaur };

/**
 * Draw a tribe die's whole scene over a seat w by h (in the die's units, origin top left): what it
 * does to the seat, a shadow under it, the die, and anything it throws over the die.
 */
export function drawTribeDie(p: Pen, id: TribeDieId, m: LoudMoment) {
  const skin = SKINS[id];
  const s: Scene = { p, m, CX: m.w / 2, CY: m.h / 2, W: m.w, H: m.h };
  const mo = motion(m);
  p.save();
  p.translate(shake(m.t, m.land, 5) + (m.win < NEVER ? shake(m.t, m.win, 4, 400) : 0) + (skin.shake ? skin.shake(s) : 0), 0);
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
  skin.front?.(s, mo);
  p.restore();
}
