import type { MatchResponse } from '@podpal/api-client';
import { homeKnockoutsWord, homeLastGame } from '@podpal/core';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Art, artInk, elevationStyle, Icon, type IconFigure, IconFigures, Press, Section, Text } from '@/ui';

export interface LastGameProps {
  game: MatchResponse;
  style?: StyleProp<ViewStyle>;
}

const MINUS = '−';

/**
 * The last game: the art of the decks that played with the winner widest, crowned and with
 * their Elo change; under it how long it ran, its knockouts and how long ago it was.
 */
export function LastGame({ game, style }: LastGameProps) {
  const styles = useStyles();
  const { colors, name: theme } = useTheme();
  const last = homeLastGame(game);
  if (!last) return null;
  const href = last.id ? ({ pathname: '/games/[matchId]', params: { matchId: last.id } } as const) : undefined;

  const figures: IconFigure[] = [];
  if (last.length) figures.push({ key: 'length', value: last.length, accessibilityLabel: `Length ${last.length}` });
  if (last.knockouts != null) figures.push({ key: 'knockouts', value: last.knockouts, word: homeKnockoutsWord(last.knockouts) });

  const said = [
    last.winner ? `${last.winner.player_name} won` : null,
    last.change != null ? `${last.change > 0 ? 'up' : 'down'} ${Math.abs(last.change)} Elo` : null,
    ...last.others.map((seat) => seat.player_name),
    last.length,
    last.knockouts != null ? `${last.knockouts} ${homeKnockoutsWord(last.knockouts)}` : null,
    last.ago ? (last.ago === 'today' ? 'today' : `${last.ago} ago`) : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Section style={style} title="Last game" link={href ? { href, accessibilityLabel: 'Last game' } : undefined}>
      <Press scale={0.98} href={href} label={said} testID="home-last-game" style={[styles.card, elevationStyle(theme, 1)]}>
        <View style={styles.strip}>
          {last.winner ? (
            <Art src={last.winner.commander_image_url} style={styles.win}>
              <View style={styles.crown}>
                <Icon name="crown" size={20} color={colors.accent} />
              </View>
              <Text style={[styles.winName, last.change != null && styles.winNameRated]} numberOfLines={1}>
                {last.winner.player_name}
              </Text>
              {last.change != null ? (
                <Text style={[styles.delta, { color: last.change > 0 ? artInk.gain : artInk.loss }]}>
                  {last.change > 0 ? `+${last.change}` : `${MINUS}${Math.abs(last.change)}`}
                </Text>
              ) : null}
            </Art>
          ) : null}
          {last.others.map((seat) => (
            <Art key={`${seat.player_id}-${seat.deck_id}`} src={seat.commander_image_url} style={styles.seat}>
              <View pointerEvents="none" style={styles.dim} />
              <Text style={styles.name} numberOfLines={1}>
                {seat.player_name}
              </Text>
            </Art>
          ))}
        </View>
        <View style={styles.foot}>
          <IconFigures size="s" items={figures} />
          {last.ago ? (
            <Text variant="caption" color="textTertiary" tabular>
              {last.ago}
            </Text>
          ) : null}
        </View>
      </Press>
    </Section>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  card: { overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.bgSurface },
  strip: { flexDirection: 'row', gap: 2, height: 128 },
  win: { flex: 2.1, minWidth: 0 },
  seat: { flex: 1, minWidth: 0 },
  // The decks that lost stand back from the one that won
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: artInk.canvas, opacity: 0.58 },
  crown: { position: 'absolute', left: 9, top: 9 },
  name: {
    position: 'absolute',
    left: 10,
    right: space[2],
    bottom: 9,
    fontFamily: type.title.fontFamily,
    fontSize: 13,
    lineHeight: 15,
    color: artInk.text,
    textShadowColor: artInk.overlay,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  winName: {
    position: 'absolute',
    left: 10,
    right: space[2],
    bottom: 5,
    fontFamily: type.displayM.fontFamily,
    fontSize: 20,
    lineHeight: 24,
    color: artInk.text,
    textShadowColor: artInk.overlay,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  winNameRated: { right: 44 },
  delta: {
    position: 'absolute',
    right: space[2],
    bottom: 9,
    fontFamily: type.title.fontFamily,
    fontSize: 12,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
    textShadowColor: artInk.overlay,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], paddingVertical: 10, paddingHorizontal: space[3] },
}));
