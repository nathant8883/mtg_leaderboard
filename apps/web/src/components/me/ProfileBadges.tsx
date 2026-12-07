import { badgeDestination, badgeSheetFigures, buildBadges, type ProfileBadge } from '@podpal/core';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '../../contexts/AuthContext';
import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { playerApi, seasonApi, type EventPlacement, type SeasonAward } from '../../services/api';
import { Award, AwardCoin, BadgeShelf, Figures, Group, Row, Section, Sheet, badgeCoinProps } from '../../ui';
import { useEventStandings } from './caches';

/** A player's badges: every pod's season awards, and their placings in this pod's events. */
function useBadges(playerId: string | undefined): ProfileBadge[] {
  const { currentPod } = usePod();
  const [awards, setAwards] = useState<SeasonAward[]>([]);
  const [placements, setPlacements] = useState<EventPlacement[]>([]);
  const podId = currentPod?.id;

  useEffect(() => {
    if (!playerId) return;
    let stale = false;
    setAwards([]);
    seasonApi
      .getAwards({ player_id: playerId })
      .then((data) => {
        if (!stale) setAwards(data);
      })
      .catch((err) => console.error('Error loading season awards:', err));
    return () => {
      stale = true;
    };
  }, [playerId]);

  useEffect(() => {
    if (!playerId) return;
    let stale = false;
    setPlacements([]);
    playerApi
      .getEventPlacements(playerId, podId)
      .then((data) => {
        if (!stale) setPlacements(data);
      })
      .catch((err) => console.error('Error loading event placements:', err));
    return () => {
      stale = true;
    };
  }, [playerId, podId]);

  return useMemo(() => buildBadges(awards, placements), [awards, placements]);
}

interface BadgeSheetProps {
  /** The badge on show; null closes the sheet. */
  badge: ProfileBadge | null;
  playerId: string;
  onClose: () => void;
}

/** What a badge is: its coin, its figures, and the way to that season's standings or that event. */
function BadgeSheet({ badge, playerId, onClose }: BadgeSheetProps) {
  const navigate = useNavigate();
  const { isGuest } = useAuth();
  const { currentPod } = usePod();
  const { seasons, setSelected } = useSeason();
  // Stays drawn while the sheet slides away
  const [shown, setShown] = useState(badge);
  if (badge && badge !== shown) setShown(badge);

  const standings = useEventStandings(badge?.kind === 'event' ? badge.eventId : null);
  if (!shown) return null;

  const figures = badgeSheetFigures(shown, standings, playerId);
  const destination = badgeDestination(shown);

  let link: { label: string; go: () => void } | null = null;
  if (destination?.kind === 'event') {
    // Guests have no events
    if (!isGuest) link = { label: destination.label, go: () => navigate(routes.event(destination.eventId)) };
  } else if (destination && (!destination.podId || destination.podId === currentPod?.id) && seasons.some((s) => s.number === destination.season)) {
    // The leaderboard is this pod's: a badge from another pod has no standings to open here
    link = {
      label: destination.label,
      go: () => {
        setSelected(destination.season);
        navigate(routes.leaderboard(destination.decks ? 'decks' : undefined));
      },
    };
  }

  return (
    <Sheet open={badge != null} onClose={onClose} label={shown.title}>
      <div className="grid justify-items-center pt-[3px] text-center">
        <AwardCoin {...badgeCoinProps(shown)} size="l" />
        <h2 className="mt-[22px] type-display-l">{shown.title}</h2>
        <div className="mt-0.5 type-body-s text-text-secondary">{shown.context}</div>
      </div>
      {figures.length > 0 && (
        <Figures className="mt-[26px]" items={figures.map((figure) => ({ key: figure.key, value: figure.value, label: figure.label }))} />
      )}
      {link && (
        <Group className="mt-6">
          <Row className="min-h-[52px]" title={link.label} chevron onClick={link.go} />
        </Group>
      )}
    </Sheet>
  );
}

interface ProfileBadgesProps {
  playerId: string;
  className?: string;
}

/**
 * The badge shelf of a profile: season placings, peak Elo, deck placings and event placings in
 * one row, "All N" for the whole list, and a sheet for the badge that is pressed.
 */
export function ProfileBadges({ playerId, className }: ProfileBadgesProps) {
  const badges = useBadges(playerId);
  const [active, setActive] = useState<ProfileBadge | null>(null);
  const [allOpen, setAllOpen] = useState(false);

  if (badges.length === 0) return null;

  const award = (badge: ProfileBadge) => (
    <Award
      key={badge.key}
      coin={badgeCoinProps(badge)}
      title={badge.title}
      sub={badge.subtitle}
      onClick={() => {
        setAllOpen(false);
        setActive(badge);
      }}
    />
  );

  return (
    <Section className={className} title="Badges" link={{ label: `All ${badges.length}`, onClick: () => setAllOpen(true) }}>
      <BadgeShelf>{badges.map(award)}</BadgeShelf>

      <Sheet open={allOpen} onClose={() => setAllOpen(false)} title="Badges">
        <div className="me-badge-grid">{badges.map(award)}</div>
      </Sheet>

      <BadgeSheet badge={active} playerId={playerId} onClose={() => setActive(null)} />
    </Section>
  );
}
