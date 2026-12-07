/** Winner: the winner over their commander's art, the other places, and what to do with the game */
import { formatWinnerLength, winnerPlacings, type ActiveGameState, type PlayerSlot } from '@podpal/core';
import { nightColors, scrims } from '@podpal/tokens';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Answers, Switch, tint } from '@/features/tracker/parts';
import { makeStyles, useTheme } from '@/theme';
import { Art, Button, Group, Icon, Row, Text } from '@/ui';

export function WinnerStep({
  players,
  gameState,
  winnerPosition,
  saving,
  error,
  onSave,
  onPlayAgain,
  onDiscard,
  saveLabel = 'Save',
  altWin,
}: {
  players: PlayerSlot[];
  gameState?: ActiveGameState;
  winnerPosition?: number;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  /** Save, then straight back to the seats with the same table. Omitted for event matches, which end at save */
  onPlayAgain?: () => void;
  onDiscard: () => void;
  saveLabel?: string;
  /** Event tournaments score an alternate-win-condition bonus */
  altWin?: { value: boolean; onChange: (value: boolean) => void };
}) {
  const styles = useStyles();
  const { colors, name, space } = useTheme();
  const insets = useSafeAreaInsets();
  const { winner, others } = winnerPlacings(players, gameState, winnerPosition);
  const save = saving ? 'Saving' : saveLabel;
  // Past three, the rows close up so a table of five still fits a phone on its side
  const rowHeight = others.length > 3 ? 44 : 52;

  return (
    <View style={styles.screen}>
      <View style={styles.hero}>
        <Art src={winner?.commanderImageUrl || null} position={{ top: '25%', left: '50%' }} style={[StyleSheet.absoluteFill, styles.art]} />
        {/* Scrims over the art: the foot darkens under the words, the edge runs into the page */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: scrims[name].art }]} />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(90deg, ${tint(colors.bgCanvas, 0)} 45%, ${colors.bgCanvas} 100%)` }]}
        />
        {winner ? (
          <View style={[styles.over, { left: Math.max(28, insets.left), bottom: Math.max(26, insets.bottom) }]}>
            <View style={styles.length}>
              <Icon name="crown" size={18} color={nightColors.accent} />
              <Text style={styles.lengthWords} accessibilityLabel={`Length ${formatWinnerLength(gameState?.elapsedSeconds ?? 0)}`}>
                {formatWinnerLength(gameState?.elapsedSeconds ?? 0)}
              </Text>
            </View>
            <Text style={styles.name} accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.5}>
              {winner.playerName}
            </Text>
            <Text style={styles.deck} numberOfLines={1}>
              {winner.isGuest ? 'Guest' : winner.deckName}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.side}>
        {/* The padding is on the inside, so the two halves share the screen 1.25 to 1 whatever it is */}
        <View
          style={[
            styles.sideIn,
            {
              paddingTop: Math.max(space[6], insets.top),
              paddingRight: Math.max(28, insets.right),
              paddingBottom: Math.max(space[6], insets.bottom),
            },
          ]}
        >
          <ScrollView style={styles.places} alwaysBounceVertical={false}>
            <Group plain>
              {others.map(({ place, player }) => (
                <Row
                  key={player.position}
                  flush
                  minHeight={rowHeight}
                  style={others.length > 3 ? styles.rowTight : styles.row}
                  rank={place ?? undefined}
                  rankVariant="place"
                  // A player still in when the game was called has no place: their name lines up with the rest
                  leading={place === null ? <View style={styles.noPlace} /> : undefined}
                  title={player.playerName}
                  sub={player.isGuest ? 'Guest' : player.deckName}
                />
              ))}
            </Group>
          </ScrollView>

          <View style={styles.acts}>
            {altWin ? <Switch label="Alternative win" value={altWin.value} onChange={altWin.onChange} disabled={saving} /> : null}
            {onPlayAgain ? (
              <>
                <Button block onPress={onPlayAgain} disabled={saving}>
                  Save and rematch
                </Button>
                <Answers>
                  <Button variant="secondary" onPress={onSave} disabled={saving} style={styles.grow}>
                    {save}
                  </Button>
                  <Button variant="danger" onPress={onDiscard} disabled={saving} style={styles.grow}>
                    Discard
                  </Button>
                </Answers>
              </>
            ) : (
              <>
                <Button block onPress={onSave} disabled={saving}>
                  {save}
                </Button>
                <Button variant="danger" block onPress={onDiscard} disabled={saving}>
                  Discard
                </Button>
              </>
            )}
            {error ? (
              <Text variant="bodyS" color="signalLoss" align="center" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  screen: { flex: 1, flexDirection: 'row', backgroundColor: colors.bgCanvas },
  hero: { flex: 1.25, overflow: 'hidden' },
  // Under art and light words in both themes
  art: { backgroundColor: nightColors.bgRaised },
  over: { position: 'absolute', right: space[6] },
  length: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lengthWords: {
    fontFamily: type.title.fontFamily,
    fontSize: 14,
    lineHeight: 16,
    color: nightColors.accent,
    fontVariant: ['tabular-nums', 'lining-nums'],
  },
  name: {
    marginTop: space[2],
    fontFamily: type.life.fontFamily,
    fontSize: 56,
    lineHeight: 53,
    letterSpacing: -0.56,
    color: nightColors.textPrimary,
  },
  deck: { ...type.body, marginTop: space[1], color: nightColors.textSecondary },
  side: { flex: 1, minWidth: 0 },
  sideIn: { flex: 1, justifyContent: 'space-between', gap: space[3], paddingLeft: space[2] },
  places: { flexGrow: 0, flexShrink: 1 },
  row: { paddingVertical: space[2] },
  rowTight: { paddingVertical: space[1] },
  noPlace: { width: 22 },
  acts: { gap: 10 },
  grow: { flex: 1, minWidth: 0 },
}));
