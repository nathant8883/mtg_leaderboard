import {
  countUp,
  pulseBar,
  pulseFlowFrame,
  pulseFlowLoopMs,
  pulseReducedMotion,
  PULSE_BAR_MS,
  PULSE_BAR_STAGGER_MS,
  PULSE_COUNT_MS,
  type PulseFrame,
} from '@podpal/core';
import { createContext, useContext, useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react';

import { Avatar } from './Avatar';
import { FillImage } from './internal/art';
import { cx } from './internal/cx';
import { useImage } from './internal/useImage';
import { useReducedMotion } from './internal/motion';
import { Pressable, type PressTarget } from './internal/Pressable';
import type { ManaColors } from './helpers';
import { ManaPips } from './Mana';

/**
 * The line at the foot of a card. A string is plain words. The object form puts one part in
 * bold; when that part is a number it counts up with the card.
 */
export type PulseFoot = string | { before?: string; strong: string | number; after?: string };

interface PulseCardBase extends Pick<PressTarget, 'to' | 'href' | 'onClick'> {
  /** List key. Default: the title and position. */
  key?: string;
  /** What the card is about: "Games", "Most games". Every figure on the card reads under it. */
  title: string;
  foot?: PulseFoot;
}

/** A big figure: Games, 43. */
export interface PulseFigureCard extends PulseCardBase {
  kind: 'figure';
  value: number;
  prefix?: string;
  suffix?: string;
}

/** A player's face beside a figure: Most games, Owen, 36. */
export interface PulseAvatarCard extends PulseCardBase {
  kind: 'avatar';
  name: string;
  src?: string | null;
  value: number;
  prefix?: string;
  suffix?: string;
}

/** A deck's art behind its name: Most played deck. */
export interface PulseArtCard extends PulseCardBase {
  kind: 'art';
  art?: string | null;
  headline: string;
}

/** Bars beside a word: Pod balance, Even. */
export interface PulseBalanceCard extends PulseCardBase {
  kind: 'balance';
  /** One bar per player, each 0 to 1 of the full height. They grow in as the card arrives. */
  bars: readonly number[];
  headline: string;
}

/** A player's face beside a signed figure in the gain or loss colour: Climbing, Theo, +42. */
export interface PulseClimbingCard extends PulseCardBase {
  kind: 'climbing';
  name: string;
  src?: string | null;
  /** The change. Positive climbs. */
  value: number;
}

/** One big mana symbol beside a figure: Top colour, blue, 31%. */
export interface PulseManaCard extends PulseCardBase {
  kind: 'mana';
  /** One colour letter: W, U, B, R, G or C. */
  color: string;
  value: number;
  suffix?: string;
}

/** A name beside a row of mana symbols: Top identity, Esper. */
export interface PulseIdentityCard extends PulseCardBase {
  kind: 'identity';
  headline: string;
  colors: ManaColors;
}

export type PulseCardData =
  | PulseFigureCard
  | PulseAvatarCard
  | PulseArtCard
  | PulseBalanceCard
  | PulseClimbingCard
  | PulseManaCard
  | PulseIdentityCard;

/** True inside a strip, which writes the moving figures itself. */
const Driven = createContext(false);

/** A figure that counts up to `to`. Outside a strip it is simply the number. */
function Count({ to }: { to: number }) {
  const driven = useContext(Driven);
  const whole = Math.round(Math.abs(to));
  // Inside a strip the text is left to the strip, so React and the timeline never both write it
  return <span data-pp-count={whole}>{driven ? null : whole}</span>;
}

function Foot({ foot }: { foot: PulseFoot | undefined }) {
  if (foot == null) return null;
  if (typeof foot === 'string') return <span className="pp-pt__foot">{foot}</span>;
  return (
    <span className="pp-pt__foot">
      {foot.before}
      <b>{typeof foot.strong === 'number' ? <Count to={foot.strong} /> : foot.strong}</b>
      {foot.after}
    </span>
  );
}

const MINUS = '\u2212';

function sign(value: number): string {
  return value > 0 ? '+' : value < 0 ? MINUS : '';
}

function Middle({ card }: { card: PulseCardData }) {
  switch (card.kind) {
    case 'figure':
      return (
        <span className="pp-pt__value">
          {card.prefix}
          {card.value < 0 ? MINUS : null}
          <Count to={card.value} />
          {card.suffix}
        </span>
      );
    case 'avatar':
      return (
        <>
          <Avatar name={card.name} src={card.src} decorative />
          <span className="pp-pt__value pp-pt__value--m">
            {card.prefix}
            {card.value < 0 ? MINUS : null}
            <Count to={card.value} />
            {card.suffix}
          </span>
        </>
      );
    case 'climbing':
      return (
        <>
          <Avatar name={card.name} src={card.src} decorative />
          <span className={cx('pp-pt__value pp-pt__value--m', card.value > 0 && 'pp-pt__value--gain', card.value < 0 && 'pp-pt__value--loss')}>
            {sign(card.value)}
            <Count to={card.value} />
          </span>
        </>
      );
    case 'art':
      return <span className="pp-pt__value pp-pt__value--s">{card.headline}</span>;
    case 'balance':
      return (
        <>
          <span className="pp-pt__bars" aria-hidden="true">
            {card.bars.map((bar, index) => (
              <i key={index} data-pp-bar="" style={{ height: `${Math.round(Math.min(1, Math.max(0, bar)) * 100)}%` }} />
            ))}
          </span>
          <span className="pp-pt__value pp-pt__value--m">{card.headline}</span>
        </>
      );
    case 'mana':
      return (
        <>
          <ManaPips colors={card.color} className="pp-pt__bigpip" />
          <span className="pp-pt__value pp-pt__value--m">
            <Count to={card.value} />
            {card.suffix ?? '%'}
          </span>
        </>
      );
    case 'identity':
      return (
        <>
          <span className="pp-pt__value pp-pt__value--s">{card.headline}</span>
          <ManaPips colors={card.colors} />
        </>
      );
  }
}

export interface PulseCardProps extends Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'title'> {
  card: PulseCardData;
}

/** One titled card of the home stats strip. Alone it shows its final figures; `PulseStrip` makes them move. */
export function PulseCard({ card, className, ...rest }: PulseCardProps) {
  const art = card.kind === 'art' ? card.art : null;
  const image = useImage(art);
  const onArt = card.kind === 'art';
  return (
    <Pressable
      to={card.to}
      href={card.href}
      onClick={card.onClick}
      className={cx('pp-pt', onArt && 'pp-pt--art', className)}
      // Text on art stays light in both themes
      data-theme={onArt ? 'night' : undefined}
      {...rest}
    >
      {onArt ? <span className="pp-pt__bg">{image.shown && art ? <FillImage src={art} onError={image.onError} /> : null}</span> : null}
      <span className="pp-pt__title">{card.title}</span>
      <span className="pp-pt__mid">
        <Middle card={card} />
      </span>
      <Foot foot={card.foot} />
    </Pressable>
  );
}

export interface PulseStripProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  cards: readonly PulseCardData[];
  /** Stretches past the page gutter so cards slide off the screen edge. Default true. */
  bleed?: boolean;
  /**
   * Holds the strip at this many milliseconds after it appeared, instead of running. For
   * stills and tests.
   */
  elapsed?: number;
  /** Names the strip for screen readers. */
  label?: string;
}

/**
 * The home stats strip: titled cards that drift past at a steady speed and loop, their figures
 * counting up and bars growing once when the strip appears. The drift pauses while a pointer is
 * on it, so a card can be read and pressed. With reduced motion nothing moves: the figures are
 * final and the strip scrolls by hand, with dots underneath.
 */
export function PulseStrip({ cards, bleed = true, elapsed, label, className, ...rest }: PulseStripProps) {
  const root = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  // Draws the strip's current moment again: after a render that changed a card's numbers
  const redraw = useRef<(() => void) | null>(null);
  const reduced = useReducedMotion();
  const still = reduced && elapsed == null;
  // How many whole cards fit: a phone shows two
  const [visible, setVisible] = useState(2);
  const stops = still ? pulseReducedMotion(cards.length, { visible }).dots : 1;

  const keys = cards.map((card, index) => card.key ?? `${card.title}-${index}`);
  const shape = cards.map((card, index) => `${keys[index]}:${card.kind}`).join('|');
  // The drift shows the cards twice in a row, so the loop has no seam
  const copies = still ? 1 : 2;

  useLayoutEffect(() => {
    const railNode = rail.current;
    const rootNode = root.current;
    if (!railNode || !rootNode) return;

    const items = [...railNode.children] as HTMLElement[];
    const count = cards.length;
    const counts = items.map((item) => [...item.querySelectorAll<HTMLElement>('[data-pp-count]')]);
    const bars = items.map((item) => [...item.querySelectorAll<HTMLElement>('[data-pp-bar]')]);
    const written = new Map<HTMLElement, string>();
    // Figures and bars are busy for this long after the strip appears
    const busyMs = Math.max(PULSE_COUNT_MS, PULSE_BAR_MS + PULSE_BAR_STAGGER_MS * Math.max(0, ...bars.map((list) => list.length)));
    let step = 0;
    let lastDot = -1;

    const measure = () => {
      if (items.length === 0) return;
      const gap = parseFloat(getComputedStyle(railNode).columnGap) || 0;
      step = items[0].offsetWidth + gap;
      const style = getComputedStyle(railNode);
      const room = rootNode.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      setVisible(Math.max(1, Math.floor((room + gap) / step)));
    };

    const write = (node: HTMLElement, text: string) => {
      if (written.get(node) === text) return;
      written.set(node, text);
      node.textContent = text;
    };

    const draw = (frame: PulseFrame) => {
      items.forEach((_, index) => {
        const card = frame.cards[index % Math.max(1, count)];
        if (!card) return;
        counts[index]?.forEach((node) => write(node, String(countUp(Number(node.dataset.ppCount), card.progress))));
        bars[index]?.forEach((node, bar) => {
          node.style.transform = `scaleY(${pulseBar(card.elapsed, bar)})`;
        });
      });
    };

    const lightDot = (active: number) => {
      if (active === lastDot || !dots.current) return;
      lastDot = active;
      [...dots.current.children].forEach((dot, index) => dot.classList.toggle('pp-is-on', index === active));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rootNode);

    // Reduced motion: final figures, and the dots follow the hand
    if (still) {
      redraw.current = () => draw(pulseReducedMotion(count, { visible }));
      redraw.current();
      const onScroll = () => lightDot(step > 0 ? Math.min(stops - 1, Math.round(railNode.scrollLeft / step)) : 0);
      onScroll();
      railNode.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        observer.disconnect();
        railNode.removeEventListener('scroll', onScroll);
      };
    }

    // The drift itself runs on the compositor: one linear animation over one set of cards
    const second = items[count] as HTMLElement | undefined;
    const loopPx = second ? second.offsetLeft - items[0].offsetLeft : 0;
    // Too few cards to run past the edge: they sit still
    const drifts = loopPx > rootNode.clientWidth;
    const drift = drifts
      ? railNode.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(${-loopPx}px, 0, 0)` }], {
          duration: pulseFlowLoopMs(loopPx),
          iterations: Infinity,
          easing: 'linear',
        })
      : null;
    railNode.toggleAttribute('data-pp-drifts', drifts);

    // Held at one moment
    if (elapsed != null) {
      if (drift) {
        drift.currentTime = elapsed % Math.max(1, pulseFlowLoopMs(loopPx));
        drift.pause();
      }
      redraw.current = () => draw(pulseFlowFrame(elapsed, count));
      redraw.current();
      return () => {
        observer.disconnect();
        drift?.cancel();
      };
    }

    // A pointer on the strip holds it still, so a card can be read and pressed
    const hold = () => drift?.pause();
    const go = () => drift?.play();
    rootNode.addEventListener('pointerenter', hold);
    rootNode.addEventListener('pointerleave', go);
    rootNode.addEventListener('pointercancel', go);
    rootNode.addEventListener('focusin', hold);
    rootNode.addEventListener('focusout', go);

    // The figures count up once, a frame at a time, then the loop sleeps
    const started = performance.now();
    let raf = 0;
    redraw.current = () => draw(pulseFlowFrame(performance.now() - started, count));
    const tick = () => {
      const t = performance.now() - started;
      draw(pulseFlowFrame(t, count));
      if (t < busyMs) raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      drift?.cancel();
      rootNode.removeEventListener('pointerenter', hold);
      rootNode.removeEventListener('pointerleave', go);
      rootNode.removeEventListener('pointercancel', go);
      rootNode.removeEventListener('focusin', hold);
      rootNode.removeEventListener('focusout', go);
    };
    // `shape` stands for the cards: the same cards with new numbers keep the strip where it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, visible, stops, still, elapsed]);

  // The same cards with new numbers: show them without starting over
  useLayoutEffect(() => {
    redraw.current?.();
  });

  const strip = (
    <div ref={root} className={cx('pp-pulse', bleed && 'pp-pulse--bleed', still && 'pp-pulse--still', className)} role="group" aria-label={label} {...rest}>
      <ul ref={rail} className="pp-pulse__rail">
        {Array.from({ length: copies }, (_, copy) =>
          cards.map((card, index) => (
            // The second set only closes the loop: screen readers and the keyboard skip it
            <li key={`${copy}-${keys[index]}`} aria-hidden={copy > 0 || undefined} inert={copy > 0 || undefined}>
              <PulseCard card={card} />
            </li>
          )),
        )}
      </ul>
      {stops > 1 ? (
        <div ref={dots} className="pp-pulse__dots" aria-hidden="true">
          {Array.from({ length: stops }, (_, index) => (
            <i key={index} className={index === 0 ? 'pp-is-on' : undefined} />
          ))}
        </div>
      ) : null}
    </div>
  );

  return <Driven.Provider value>{strip}</Driven.Provider>;
}
