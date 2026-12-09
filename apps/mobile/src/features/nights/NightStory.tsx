/**
 * A night's story, piece by piece: the night on the clock, the awards, each player's night, the
 * decks, the games and the turnout. The same pieces as the web, from the same core functions.
 */
import {
  clockBlockLabel,
  eventPlayerPhoto,
  nightAwards,
  nightClock,
  nightDecks,
  nightGameLines,
  nightMvp,
  nightPlayers,
  nightTurnout,
  type StoryNightDetail,
} from '@podpal/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import {
  alpha,
  Art,
  artInk,
  ArtThumb,
  Avatar,
  DeckRail,
  DeckTile,
  EloDelta,
  elevationStyle,
  Figures,
  Group,
  Ring,
  Row,
  Section,
  Text,
} from '@/ui';

/** Each row of games on the clock is this high: lower when two tables played at once. */
const laneHeight = (lanes: number) => (lanes > 1 ? 36 : 50);
/** Room under the games for the axis and the hours. */
const AXIS_ROOM = 38;
/** A tick's label is centred in a box this wide over its hour. */
const TICK_BOX = 40;

/** The night on the clock: each game as long as it ran, the longest picked out. */
export function NightClock({ night }: { night: StoryNightDetail }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const clock = nightClock(night.games);
  if (!clock) return null;
  const lane = laneHeight(clock.lanes);
  const gamesHeight = clock.lanes * (lane + 4);

  return (
    <Section title="The night">
      <View
        style={[styles.clock, { height: gamesHeight + AXIS_ROOM }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.axis, { top: gamesHeight + 8 }]} />
        {width > 0
          ? clock.ticks.map((tick) => (
              <View key={tick.at} style={[styles.tick, { top: gamesHeight + 4, left: tick.at * width - TICK_BOX / 2 }]}>
                <View style={styles.tickMark} />
                <Text style={styles.tickText}>{tick.label}</Text>
              </View>
            ))
          : null}
        {width > 0
          ? clock.blocks.map((block) => {
              const blockWidth = Math.max(block.width * width - 2, 8);
              return (
                <View
                  key={block.id}
                  style={[styles.game, { left: block.left * width, width: blockWidth, top: 4 + block.lane * (lane + 4), height: lane }]}
                >
                  <Art src={block.art} position={{ top: '25%', left: '50%' }} style={StyleSheet.absoluteFill} />
                  <View style={[StyleSheet.absoluteFill, styles.gameScrim]} />
                  <Ring color={block.longest ? colors.accent : alpha(artInk.text, 0.08)} width={block.longest ? 1.5 : 1} radius={7} />
                  <Text style={styles.gameName} numberOfLines={1}>
                    {clockBlockLabel(block.winner, blockWidth)}
                  </Text>
                </View>
              );
            })
          : null}
      </View>
    </Section>
  );
}

/** MVP across the top, then most knockouts, fastest win, longest game and wins going first. */
export function NightAwards({ night, myId }: { night: StoryNightDetail; myId?: string | null }) {
  const styles = useStyles();
  const { name: theme } = useTheme();
  const mvp = nightMvp(night);
  const awards = nightAwards(night);
  if (!mvp && awards.length === 0) return null;
  return (
    <View style={styles.awards}>
      {mvp ? (
        <View style={styles.wide}>
          <View
            style={[styles.award, styles.mvp, elevationStyle(theme, 1)]}
            accessible
            accessibilityLabel={`MVP: ${mvp.name}, ${mvp.detail}`}
          >
            <Avatar name={mvp.name} src={eventPlayerPhoto(mvp.avatar)} size={52} ring="mythic" me={!!myId && mvp.playerId === myId} decorative />
            <View style={styles.mvpText}>
              <Text style={styles.awardLabel}>MVP</Text>
              <Text variant="displayM" numberOfLines={1} style={styles.mvpName}>
                {mvp.name}
              </Text>
              <Text style={styles.awardDetail} numberOfLines={1}>
                {mvp.detail}
              </Text>
            </View>
          </View>
        </View>
      ) : null}
      {awards.map((award, index) => (
        // An odd one out at the end takes the row
        <View key={award.key} style={awards.length % 2 === 1 && index === awards.length - 1 ? styles.wide : styles.half}>
          <View style={[styles.award, elevationStyle(theme, 1)]} accessible accessibilityLabel={`${award.label}: ${award.value}, ${award.detail}`}>
            <Text style={styles.awardLabel}>{award.label}</Text>
            <Text variant="displayM" numberOfLines={1} style={styles.awardValue}>
              {award.value}
            </Text>
            <Text style={styles.awardDetail} numberOfLines={1}>
              {award.detail}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Each player's night: games won, knockouts and their Elo change. */
export function NightPlayers({ night, myId }: { night: StoryNightDetail; myId?: string | null }) {
  const styles = useStyles();
  const players = nightPlayers(night);
  if (players.length === 0) return null;
  return (
    <Section title="Players">
      <Group>
        {players.map((player) => (
          <Row
            key={player.playerId}
            rank={player.rank}
            href={{ pathname: '/players/[playerId]', params: { playerId: player.playerId } }}
            leading={<Avatar name={player.name} src={eventPlayerPhoto(player.avatar)} me={!!myId && player.playerId === myId} decorative />}
            title={player.name}
            sub={player.line}
            trailing={player.elo != null ? <EloDelta value={player.elo} style={styles.elo} /> : undefined}
          />
        ))}
      </Group>
    </Section>
  );
}

/** The decks that came out, with their record on the night. */
export function NightDecks({ night }: { night: StoryNightDetail }) {
  const decks = nightDecks(night);
  if (decks.length === 0) return null;
  return (
    <Section title="Decks">
      <DeckRail>
        {decks.map((deck) => (
          <DeckTile
            key={deck.deckId}
            name={deck.name}
            sub={deck.commander ?? undefined}
            commander={deck.commander ?? undefined}
            art={deck.art}
            colors={deck.colors}
            wins={deck.wins}
            losses={deck.losses}
            href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deckId } }}
          />
        ))}
      </DeckRail>
    </Section>
  );
}

/** Every game, in the order it was played: its winner, their deck, when it started and how long it ran. */
export function NightGames({ night }: { night: StoryNightDetail }) {
  const styles = useStyles();
  return (
    <Section title="Games">
      <Group>
        {nightGameLines(night.games).map((game) => (
          <Row
            key={game.id}
            href={{ pathname: '/games/[matchId]', params: { matchId: game.id } }}
            leading={<ArtThumb src={game.art} />}
            title={game.winner}
            sub={game.deck}
            trailing={
              game.time || game.length ? (
                <View style={styles.when}>
                  {game.time ? <Text style={styles.whenTime}>{game.time}</Text> : null}
                  {game.length ? <Text style={styles.whenLength}>{game.length}</Text> : null}
                </View>
              ) : undefined
            }
          />
        ))}
      </Group>
    </Section>
  );
}

/** Who said they'd come against who did. */
export function NightTurnout({ night }: { night: StoryNightDetail }) {
  const styles = useStyles();
  const turnout = nightTurnout(night);
  if (!turnout) return null;
  return (
    <Section title="Turnout">
      <Figures items={turnout.figures} columns={2} />
      {turnout.rows.length > 0 ? (
        <Group style={styles.turnout}>
          {turnout.rows.map((row) => (
            <Row
              key={row.key}
              minHeight={52}
              title={row.title}
              trailing={
                <Text variant="bodyS" color="textSecondary" align="right" style={styles.names}>
                  {row.names}
                </Text>
              }
            />
          ))}
        </Group>
      ) : null}
    </Section>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  clock: { marginTop: space[1] },
  axis: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.lineSubtle },
  tick: { position: 'absolute', width: TICK_BOX, alignItems: 'center' },
  tickMark: { width: 1, height: 5, backgroundColor: colors.lineStrong },
  tickText: { marginTop: 5, fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 12, color: colors.textTertiary },
  game: { position: 'absolute', borderRadius: 7, overflow: 'hidden', backgroundColor: colors.bgRaised },
  gameScrim: { backgroundImage: `linear-gradient(180deg, ${alpha(artInk.canvas, 0)} 30%, ${alpha(artInk.canvas, 0.85)} 100%)` },
  gameName: {
    position: 'absolute',
    left: 6,
    right: 2,
    bottom: 5,
    fontFamily: type.title.fontFamily,
    fontSize: 12,
    lineHeight: 13,
    color: artInk.text,
  },
  awards: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space[5] - 5, marginHorizontal: -5 },
  half: { width: '50%', padding: 5 },
  wide: { width: '100%', padding: 5 },
  award: { flex: 1, minHeight: 92, paddingTop: 13, paddingBottom: 14, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  mvp: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 0, padding: 14 },
  mvpText: { flex: 1, minWidth: 0 },
  mvpName: { marginTop: 4 },
  awardLabel: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textTertiary },
  awardValue: { marginTop: 'auto', paddingTop: space[2] },
  awardDetail: { marginTop: 6, fontFamily: type.label.fontFamily, fontSize: 13, lineHeight: 16, color: colors.textSecondary },
  elo: { fontFamily: type.statL.fontFamily, fontSize: 17, lineHeight: 20 },
  when: { alignItems: 'flex-end', flexShrink: 0 },
  whenTime: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, fontVariant: ['tabular-nums'] },
  whenLength: { marginTop: 3, fontFamily: type.label.fontFamily, fontSize: 12, lineHeight: 14, color: colors.textTertiary },
  turnout: { marginTop: 14 },
  names: { flexShrink: 1, maxWidth: '65%' },
}));
