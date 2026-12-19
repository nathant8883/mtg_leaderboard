import { useRef, type CSSProperties, type HTMLAttributes, type MouseEvent } from 'react';

import { Icon, type IconName } from './Icon';
import { cx } from './internal/cx';
import { Pressable } from './internal/Pressable';

/** The destinations beside the disc: four, or Everyone and Me for a player with no pod. */
export type TabKey = 'pod' | 'stats' | 'events' | 'me' | 'everyone';
/** Everything in the bar: the destinations and the disc. */
export type TabBarKey = TabKey | 'play';

/** The Play mark (Milo's): three cards fanned like a hand, each edged in the disc's colour so they read apart. */
const HAND = [-26, 0, 26];

export function HandOfCards() {
  return (
    <svg className="pp-tabbar__hand" viewBox="0 0 32 32" width={38} height={38} aria-hidden="true">
      {HAND.map((angle) => (
        <rect key={angle} x={-5.6} y={-23} width={11.2} height={15.5} rx={1.8} transform={`translate(16 33) rotate(${angle})`} />
      ))}
    </svg>
  );
}

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: 'pod', label: 'Pod', icon: 'home' },
  { key: 'stats', label: 'Stats', icon: 'stats' },
  { key: 'events', label: 'Events', icon: 'events' },
  { key: 'me', label: 'Me', icon: 'profile' },
];

/** A player with no pod: Everyone in Pod's place, the disc and Me, three across. */
const PODLESS: typeof TABS = [
  { key: 'everyone', label: 'Everyone', icon: 'globe' },
  { key: 'me', label: 'Me', icon: 'profile' },
];

export interface TabBarProps extends Omit<HTMLAttributes<HTMLElement>, 'onSelect'> {
  /** The destination the current page belongs to. */
  active?: TabBarKey | null;
  /** Where each one goes, as routes: they are then links. Without a route an entry is a button. */
  to?: Partial<Record<TabBarKey, string>>;
  /** Called when any of them is pressed, link or button. */
  onSelect?: (key: TabBarKey, event: MouseEvent<HTMLElement>) => void;
  /** A count on a tab's icon, such as invites waiting on Me. Nothing is drawn for 0. */
  counts?: Partial<Record<TabKey, number>>;
  /** Tabs that are not there for this person. Each keeps its place empty, so the disc stays in the middle. */
  hide?: readonly TabKey[];
  /** The bar of a player with no pod: Everyone, the disc and Me, three across. */
  podless?: boolean;
  /** The disc's name for screen readers. Default "New game". */
  playLabel?: string;
  /** The disc is there but cannot be pressed. */
  playDisabled?: boolean;
  /** Holding the disc down. The press that follows does nothing. */
  onPlayHold?: () => void;
  /** Pinned to the bottom of the screen. Set false to place it inside a positioned parent. Default true. */
  fixed?: boolean;
  /**
   * Height in px kept for the phone's home indicator, when the browser cannot tell (previews).
   * Default: the device's safe area.
   */
  safeAreaBottom?: number;
}

/** The bottom bar: Pod, Stats, the raised disc that starts a game, Events, Me; with no pod, Everyone, the disc and Me. */
export function TabBar({
  active,
  to,
  onSelect,
  counts,
  hide,
  podless = false,
  playLabel = 'New game',
  playDisabled,
  onPlayHold,
  fixed = true,
  safeAreaBottom,
  className,
  style,
  ...rest
}: TabBarProps) {
  const hold = useHold(onPlayHold);
  const tabs = podless ? PODLESS : TABS;
  const half = tabs.length / 2;
  const sized: CSSProperties | undefined =
    safeAreaBottom != null ? { ...style, ['--pp-safe-bottom' as string]: `${safeAreaBottom}px` } : style;

  const tab = ({ key, label, icon }: (typeof TABS)[number]) => {
    if (hide?.includes(key)) return <span key={key} className="pp-tabbar__tab" aria-hidden="true" />;
    const on = active === key;
    const count = counts?.[key] ?? 0;
    return (
      <Pressable
        key={key}
        as="button"
        to={to?.[key]}
        onClick={onSelect ? (event) => onSelect(key, event) : undefined}
        aria-current={on ? 'page' : undefined}
        aria-label={count > 0 ? `${label}, ${count}` : undefined}
        className={cx('pp-tabbar__tab', on && 'pp-tabbar__tab--on')}
      >
        <span className="pp-tabbar__icon">
          <Icon name={icon} />
          {count > 0 ? <span className="pp-tabbar__count">{count}</span> : null}
        </span>
        {label}
      </Pressable>
    );
  };

  return (
    <nav className={cx('pp-tabbar', !fixed && 'pp-tabbar--inline', className)} style={sized} aria-label="Main" {...rest}>
      {tabs.slice(0, half).map(tab)}
      <div className="pp-tabbar__play">
        <Pressable
          as="button"
          to={to?.play}
          onClick={(event) => {
            if (hold.used()) {
              event.preventDefault();
              return;
            }
            onSelect?.('play', event);
          }}
          {...hold.handlers}
          disabled={playDisabled}
          aria-label={playLabel}
          aria-current={active === 'play' ? 'page' : undefined}
          className="pp-tabbar__disc"
        >
          <HandOfCards />
        </Pressable>
      </div>
      {tabs.slice(half).map(tab)}
    </nav>
  );
}

const HOLD_MS = 500;

/** A long press on a button: its handlers, and whether the click that follows came from one. */
function useHold(onHold: (() => void) | undefined) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const stop = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  if (!onHold) return { handlers: {}, used: () => false };
  return {
    handlers: {
      onPointerDown: () => {
        fired.current = false;
        stop();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(12);
          onHold();
        }, HOLD_MS);
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onContextMenu: (event: MouseEvent<HTMLElement>) => event.preventDefault(),
    },
    used: () => {
      const was = fired.current;
      fired.current = false;
      return was;
    },
  };
}
