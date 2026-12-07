import {
  countUp,
  pulseBar,
  pulseReducedMotion,
  pulseTimeline,
  PULSE_BAR_MS,
  PULSE_BAR_STAGGER_MS,
  PULSE_COUNT_MS,
  PULSE_GLIDE_MS,
  PULSE_STEP_MS,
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
 * The home stats strip: titled cards that glide along one at a time and loop, their figures
 * counting up and bars growing as each arrives, with dots underneath. Follows the timeline in
 * @podpal/core. With reduced motion nothing glides: the figures are final and the strip
 * scrolls by hand.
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
  const stops = pulseReducedMotion(cards.length, { visible }).dots;

  const keys = cards.map((card, index) => card.key ?? `${card.title}-${index}`);
  const shape = cards.map((card, index) => `${keys[index]}:${card.kind}`).join('|');

  useLayoutEffect(() => {
    const railNode = rail.current;
    const rootNode = root.current;
    if (!railNode || !rootNode) return;

    const items = [...railNode.children] as HTMLElement[];
    const counts = items.map((item) => [...item.querySelectorAll<HTMLElement>('[data-pp-count]')]);
    const bars = items.map((item) => [...item.querySelectorAll<HTMLElement>('[data-pp-bar]')]);
    const written = new Map<HTMLElement, string>();
    // Figures and bars are busy for this long after their card arrives
    const busyMs = Math.max(PULSE_COUNT_MS, PULSE_BAR_MS + PULSE_BAR_STAGGER_MS * Math.max(0, ...bars.map((list) => list.length)));
    let step = 0;
    let lastShift: string | null = null;
    let lastDot = -1;

    const measure = () => {
      if (items.length === 0) return;
      const gap = parseFloat(getComputedStyle(railNode).columnGap) || 0;
      const width = items[0].offsetWidth;
      step = width + gap;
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
      const shift = still ? '' : `translate3d(${-Math.round(frame.index * step * 100) / 100}px, 0, 0)`;
      if (shift !== lastShift) {
        railNode.style.transform = shift;
        lastShift = shift;
      }
      if (!still) lightDot(frame.activeDot);
      frame.cards.forEach((card, index) => {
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
      redraw.current = () => draw(pulseReducedMotion(cards.length, { visible }));
      redraw.current();
      const onScroll = () => lightDot(step > 0 ? Math.min(stops - 1, Math.round(railNode.scrollLeft / step)) : 0);
      onScroll();
      railNode.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        observer.disconnect();
        railNode.removeEventListener('scroll', onScroll);
      };
    }

    // Held at one moment
    if (elapsed != null) {
      redraw.current = () => draw(pulseTimeline(elapsed, cards.length, { visible }));
      redraw.current();
      return () => observer.disconnect();
    }

    // Running: a frame at a time while something moves, asleep until the next glide otherwise
    const started = performance.now();
    let raf = 0;
    let timer = 0;
    redraw.current = () => draw(pulseTimeline(performance.now() - started, cards.length, { visible }));
    const tick = () => {
      const t = performance.now() - started;
      const frame = pulseTimeline(t, cards.length, { visible });
      draw(frame);
      const glides = frame.dots > 1;
      const intoStep = t % PULSE_STEP_MS;
      const gliding = glides && intoStep >= PULSE_STEP_MS - PULSE_GLIDE_MS;
      const counting = frame.cards.some((card) => card.elapsed >= 0 && card.elapsed < busyMs);
      if (gliding || counting) {
        raf = requestAnimationFrame(tick);
      } else if (glides) {
        timer = window.setTimeout(() => {
          raf = requestAnimationFrame(tick);
        }, PULSE_STEP_MS - PULSE_GLIDE_MS - intoStep);
      }
    };
    tick();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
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
        {cards.map((card, index) => (
          <li key={keys[index]}>
            <PulseCard card={card} />
          </li>
        ))}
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
