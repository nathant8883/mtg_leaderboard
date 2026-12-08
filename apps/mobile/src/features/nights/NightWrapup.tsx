/** A night's wrap-up: the headline panels, each player's night, and who turned up. */
import type { WrapupResponse } from '@podpal/api-client';
import { eloChangeLabel, wrapupHighlights } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, elevationStyle, Figures, Group, Row, Section, Text } from '@/ui';

/** Panels whose figure is a person's name rather than a number. */
const NAMED = new Set(['mvp', 'knockouts']);

export function NightWrapup({
  wrapup,
  photoOf,
  myId,
}: {
  wrapup: WrapupResponse;
  photoOf: (playerId: string) => string | null;
  myId?: string | null;
}) {
  const styles = useStyles();
  const { name: theme } = useTheme();
  const { turnout } = wrapup;

  return (
    <>
      <Section title="Wrap-up">
        <View style={styles.panels}>
          {wrapupHighlights(wrapup).map((panel) => (
            <View key={panel.key} style={styles.cell}>
              <View style={[styles.panel, elevationStyle(theme, 1)]} accessible accessibilityLabel={`${panel.label}: ${panel.value}, ${panel.detail}`}>
                <Text variant="label" color="textSecondary" numberOfLines={1}>
                  {panel.label}
                </Text>
                <Text variant={NAMED.has(panel.key) ? 'displayS' : 'statL'} numberOfLines={1} style={styles.figure}>
                  {panel.value}
                </Text>
                <Text variant="caption" color="textTertiary" numberOfLines={2}>
                  {panel.detail}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </Section>

      {wrapup.players.length > 0 ? (
        <Section title="Players">
          <Group>
            <View style={styles.head} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <View style={styles.name} />
              <Text variant="caption" color="textTertiary" align="right" style={styles.col}>
                Games
              </Text>
              <Text variant="caption" color="textTertiary" align="right" style={styles.col}>
                Wins
              </Text>
              <Text variant="caption" color="textTertiary" align="right" style={styles.wide}>
                Knockouts
              </Text>
              <Text variant="caption" color="textTertiary" align="right" style={styles.col}>
                Elo
              </Text>
            </View>
            {wrapup.players.map((line) => {
              const elo = eloChangeLabel(line.elo_change);
              const tone = line.elo_change == null || Math.round(line.elo_change) === 0 ? 'textSecondary' : line.elo_change > 0 ? 'signalGain' : 'signalLoss';
              return (
                <Row
                  key={line.player_id}
                  minHeight={52}
                  href={{ pathname: '/players/[playerId]', params: { playerId: line.player_id } }}
                  accessibilityLabel={`${line.player_name}: ${line.games} games, ${line.wins} wins, ${line.knockouts} knockouts${elo ? `, Elo ${elo}` : ''}`}
                >
                  <View style={styles.line}>
                    <View style={[styles.name, styles.who]}>
                      <Avatar name={line.player_name} src={photoOf(line.player_id)} size="s" me={!!myId && line.player_id === myId} decorative />
                      <Text variant="title" numberOfLines={1} style={styles.shrink}>
                        {line.player_name}
                      </Text>
                    </View>
                    <Text variant="statS" align="right" style={styles.col}>
                      {line.games}
                    </Text>
                    <Text variant="statS" align="right" style={styles.col}>
                      {line.wins}
                    </Text>
                    <Text variant="statS" align="right" style={styles.wide}>
                      {line.knockouts}
                    </Text>
                    <Text variant="statS" align="right" color={tone} style={styles.col}>
                      {elo}
                    </Text>
                  </View>
                </Row>
              );
            })}
          </Group>
        </Section>
      ) : null}

      <Section title="Turnout">
        <Figures
          items={[
            { key: 'going', value: turnout.going, label: 'Said going' },
            { key: 'played', value: turnout.played, label: 'Played' },
          ]}
        />
        {turnout.walk_ins.length > 0 || turnout.no_shows.length > 0 ? (
          <Group style={styles.turnout}>
            {turnout.walk_ins.length > 0 ? <Row title="Walk-ins" sub={turnout.walk_ins.join(', ')} /> : null}
            {turnout.no_shows.length > 0 ? <Row title="No-shows" sub={turnout.no_shows.join(', ')} /> : null}
          </Group>
        ) : null}
      </Section>
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  panels: { flexDirection: 'row', flexWrap: 'wrap', margin: -space[1] },
  cell: { width: '50%', padding: space[1] },
  panel: { flex: 1, gap: space[1], padding: 14, borderRadius: radius.md, backgroundColor: colors.bgSurface },
  figure: { marginTop: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingVertical: space[2] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { flex: 1, minWidth: 0 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  shrink: { flexShrink: 1 },
  col: { width: 40 },
  wide: { width: 68 },
  turnout: { marginTop: space[3] },
}));
