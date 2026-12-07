import type { HomeSeasonLine } from '@podpal/core';
import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import { Avatar, Icon, SeasonLine } from '../../ui';

export interface HomeHeaderProps {
  /** The pod's name. A guest has none: the app's name stands in. */
  name: string;
  /** Opens the pod switcher. Without it the name is not pressable. */
  onPods?: () => void;
  /** How many pod invites are waiting in the switcher. */
  invites?: number;
  season?: HomeSeasonLine | null;
  /** The signed-in player, for the way to Me. */
  me?: { name: string; src: string | null } | null;
}

/**
 * Home's header, the only one in the app: the knot, the pod's name (opens the pod switcher),
 * the season line (goes to seasons) and your face (goes to Me). It stays at the top while the
 * page scrolls under it.
 */
export function HomeHeader({ name, onPods, invites = 0, season, me }: HomeHeaderProps) {
  const head = useRef<HTMLElement>(null);

  // The shell's banners stay at the top of the screen too: sit under them, however tall they are
  useLayoutEffect(() => {
    const node = head.current;
    const banners = node?.closest('main')?.previousElementSibling;
    if (!node || !(banners instanceof HTMLElement)) return;
    const place = () => node.style.setProperty('--home-head-top', `${banners.offsetHeight}px`);
    place();
    const observer = new ResizeObserver(place);
    observer.observe(banners);
    return () => observer.disconnect();
  }, []);

  const seasonLabel = season
    ? season.daysLeft != null
      ? `Seasons. ${season.name}, ${season.daysLeft} ${season.daysLeft === 1 ? 'day' : 'days'} left`
      : `Seasons. ${season.name}`
    : undefined;

  return (
    <header ref={head} className="home-head">
      <div className="home-head__bar">
        <img className="home-head__knot" src="/logo.png" alt="" />
        <div className="home-head__main">
          <h1 className="flex min-w-0">
            {onPods ? (
              <button
                type="button"
                className="home-head__pod"
                onClick={onPods}
                aria-haspopup="dialog"
                aria-label={invites > 0 ? `${name}. Pods, ${invites} ${invites === 1 ? 'invite' : 'invites'}` : `${name}. Pods`}
              >
                <span className="home-head__name">{name}</span>
                <span className="home-head__chevron">
                  <Icon name="chevron" size={16} />
                  {invites > 0 ? <span className="home-head__dot" /> : null}
                </span>
              </button>
            ) : (
              <span className="home-head__pod">
                <span className="home-head__name">{name}</span>
              </span>
            )}
          </h1>
          {season ? (
            <Link to={routes.seasons()} className="home-head__season" aria-label={seasonLabel}>
              <SeasonLine compact name={season.name} progress={season.progress} left={season.left} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        {me ? (
          <Link to={routes.me()} className="home-head__me" aria-label="Me">
            <Avatar name={me.name} src={me.src} me decorative />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
