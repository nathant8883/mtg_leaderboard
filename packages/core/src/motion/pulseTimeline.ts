/**
 * The stats strip on home: it glides along one card at a time, goes back to
 * the start after the last, and each card's figures count up and its bars grow
 * as it comes into view.
 *
 * A pure port of `window.setT` in the design's screens/home.html. Feed it the
 * milliseconds since the strip appeared; draw what comes back.
 */
import { easeOutCubic } from './easing';

/** Time spent on each card, glide included */
export const PULSE_STEP_MS = 2600;
/** The glide to the next card: the last part of each step */
export const PULSE_GLIDE_MS = 520;
/** A figure counts up over this long */
export const PULSE_COUNT_MS = 900;
/** A bar grows over this long */
export const PULSE_BAR_MS = 700;
/** Each bar starts this long after the one before it */
export const PULSE_BAR_STAGGER_MS = 70;

export interface PulseOptions {
  /** How many whole cards fit on screen at once. Default 2 (a phone). */
  visible?: number;
}

export interface PulseCard {
  /** Milliseconds since this card's figures started moving; below 0 before it has come into view */
  elapsed: number;
  /** Count-up progress, 0-1, already eased: pass it to countUp() */
  progress: number;
}

export interface PulseFrame {
  /**
   * The card at the leading edge of the strip, fractional mid-glide. Shift the
   * rail by `-index * (card width + gap)`.
   */
  index: number;
  /** The dot to light, 0-based */
  activeDot: number;
  /** How many dots there are: the strip rests at this many places */
  dots: number;
  /** One entry per card */
  cards: PulseCard[];
}

/** Rest places: with two cards on screen the last one never has to lead */
function stopCount(cardCount: number, visible: number): number {
  return Math.max(1, cardCount - visible + 1);
}

function cardCountOf(cardCount: number): number {
  return Math.max(0, Math.floor(cardCount) || 0);
}

function visibleOf(options: PulseOptions): number {
  return Math.max(1, Math.floor(options.visible ?? 2) || 1);
}

export function pulseTimeline(elapsedMs: number, cardCount: number, options: PulseOptions = {}): PulseFrame {
  const count = cardCountOf(cardCount);
  const visible = visibleOf(options);
  const stops = stopCount(count, visible);
  const t = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;

  // Nothing to glide to: the cards count up once and stay
  const glides = stops > 1;
  const tc = glides ? t % (stops * PULSE_STEP_MS) : t;

  let index = 0;
  if (glides) {
    const step = Math.floor(tc / PULSE_STEP_MS);
    const glide = easeOutCubic((tc - step * PULSE_STEP_MS - (PULSE_STEP_MS - PULSE_GLIDE_MS)) / PULSE_GLIDE_MS);
    // The last step glides all the way back to the first card
    index = step === stops - 1 ? (stops - 1) * (1 - glide) : step + glide;
  }

  const cards: PulseCard[] = [];
  for (let i = 0; i < count; i++) {
    // A card starts as the glide that brings it on screen begins
    const start = Math.max(0, (i - visible + 1) * PULSE_STEP_MS - PULSE_GLIDE_MS);
    const elapsed = tc - start;
    cards.push({ elapsed, progress: easeOutCubic(elapsed / PULSE_COUNT_MS) });
  }

  return { index, activeDot: Math.round(index), dots: stops, cards };
}

/** Reduced motion: no glide, every figure at its final value, every bar full */
export function pulseReducedMotion(cardCount: number, options: PulseOptions = {}): PulseFrame {
  const count = cardCountOf(cardCount);
  return {
    index: 0,
    activeDot: 0,
    dots: stopCount(count, visibleOf(options)),
    cards: Array.from({ length: count }, () => ({ elapsed: Number.POSITIVE_INFINITY, progress: 1 })),
  };
}

/** The number to show part-way through a count-up to `to` */
export function countUp(to: number, progress: number): number {
  return Math.round(to * progress);
}

/**
 * How tall a card's bar is, 0-1 of its full height. `cardElapsed` is the
 * card's `elapsed`; bars grow one after another, left to right.
 */
export function pulseBar(cardElapsed: number, barIndex: number): number {
  return easeOutCubic((cardElapsed - barIndex * PULSE_BAR_STAGGER_MS) / PULSE_BAR_MS);
}

/**
 * The strip as a steady drift: the cards scroll past at this speed, without stopping, and
 * loop. (The glide above stops on each card; Nathan preferred the drift, 2026-12-08.)
 */
export const PULSE_FLOW_PX_PER_S = 24;

/** How long one loop of the drift takes, for a loop this many pixels long (one set of cards). */
export function pulseFlowLoopMs(loopPx: number): number {
  if (!Number.isFinite(loopPx) || loopPx <= 0) return 0;
  return Math.round((loopPx / PULSE_FLOW_PX_PER_S) * 1000);
}

/**
 * How far the drift has moved after `elapsedMs`, in pixels, within one loop: shift the rail by
 * minus this. The rail holds the cards twice, so at a whole loop the second set sits exactly
 * where the first began.
 */
export function pulseFlowOffset(elapsedMs: number, loopPx: number): number {
  const loop = pulseFlowLoopMs(loopPx);
  if (loop === 0) return 0;
  const t = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  return ((t % loop) / loop) * loopPx;
}

/**
 * The cards' figures in the drift: every card counts up together when the strip appears, then
 * holds. There is one resting place, so no dots.
 */
export function pulseFlowFrame(elapsedMs: number, cardCount: number): PulseFrame {
  const count = cardCountOf(cardCount);
  const t = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const progress = easeOutCubic(t / PULSE_COUNT_MS);
  return {
    index: 0,
    activeDot: 0,
    dots: 1,
    cards: Array.from({ length: count }, () => ({ elapsed: t, progress })),
  };
}
