import { badgeDestination, badgeSheetFigures, type ProfileBadge } from '@podpal/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useBadges, useEventStandings } from '@/features/stats/meData';
import { useSeason } from '@/features/stats/season';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Award, AwardCoin, badgeCoinProps, BadgeShelf, Figures, Group, Row, Section, Sheet, Text } from '@/ui';

interface BadgeSheetProps {
  /** The badge on show; null closes the sheet. */
  badge: ProfileBadge | null;
  playerId: string;
  onClose: () => void;
}

/** What a badge is: its coin, its figures, and the way to that season's standings or that event. */
function BadgeSheet({ badge, playerId, onClose }: BadgeSheetProps) {
  const styles = useStyles();
  const { player: me } = useAuth();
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
    link = {
      label: destination.label,
      go: () => router.navigate({ pathname: '/events/[eventId]', params: { eventId: destination.eventId } }),
    };
  } else if (
    destination &&
    (!destination.podId || destination.podId === me?.current_pod_id) &&
    seasons.some((season) => season.number === destination.season)
  ) {
    // The leaderboard is this pod's: a badge from another pod has no standings to open here
    link = {
      label: destination.label,
      go: () => {
        setSelected(destination.season);
        router.navigate({ pathname: '/leaderboard', params: { tab: destination.decks ? 'decks' : 'players' } });
      },
    };
  }

  return (
    <Sheet open={badge != null} onClose={onClose} label={shown.title} testID="badge-sheet">
      <View style={styles.head}>
        <AwardCoin {...badgeCoinProps(shown)} size="l" />
        <Text variant="displayL" align="center" accessibilityRole="header" style={styles.title}>
          {shown.title}
        </Text>
        <Text variant="bodyS" color="textSecondary" align="center" style={styles.context}>
          {shown.context}
        </Text>
      </View>
      {figures.length > 0 && (
        <Figures style={styles.figures} items={figures.map((figure) => ({ key: figure.key, value: figure.value, label: figure.label }))} />
      )}
      {link && (
        <Group style={styles.link}>
          <Row
            title={link.label}
            chevron
            minHeight={52}
            onPress={() => {
              onClose();
              link.go();
            }}
          />
        </Group>
      )}
    </Sheet>
  );
}

interface ProfileBadgesProps {
  playerId: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The badge shelf of a profile: season placings, peak Elo, deck placings and event placings in
 * one row, "All N" for the whole list, and a sheet for the badge that is pressed.
 */
export function ProfileBadges({ playerId, style }: ProfileBadgesProps) {
  const styles = useStyles();
  const { badges } = useBadges(playerId);
  const [active, setActive] = useState<ProfileBadge | null>(null);
  const [allOpen, setAllOpen] = useState(false);

  if (badges.length === 0) return null;

  const award = (badge: ProfileBadge, inGrid: boolean) => (
    <Award
      key={badge.key}
      coin={badgeCoinProps(badge)}
      title={badge.title}
      sub={badge.subtitle}
      style={inGrid ? styles.cell : undefined}
      onPress={() => {
        setAllOpen(false);
        setActive(badge);
      }}
    />
  );

  return (
    <Section style={style} title="Badges" link={{ label: `All ${badges.length}`, onPress: () => setAllOpen(true) }}>
      <BadgeShelf>{badges.map((badge) => award(badge, false))}</BadgeShelf>

      <Sheet open={allOpen} onClose={() => setAllOpen(false)} title="Badges">
        <View style={styles.grid}>{badges.map((badge) => award(badge, true))}</View>
      </Sheet>

      <BadgeSheet badge={active} playerId={playerId} onClose={() => setActive(null)} />
    </Section>
  );
}

const useStyles = makeStyles(({ space }) => ({
  head: { alignItems: 'center', paddingTop: 3 },
  title: { marginTop: 22 },
  context: { marginTop: 2 },
  figures: { marginTop: 26 },
  link: { marginTop: space[6] },
  // Every badge, four to a row
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space[5], paddingTop: space[2] },
  cell: { width: '25%' },
}));
