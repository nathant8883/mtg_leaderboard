import {
  cardFinder,
  cardImageUrl,
  cardPageUrl,
  opponentRecord,
  performanceText,
  powerExplainer,
  powerFigures,
  powerListRows,
  powerRank,
  powerText,
  preconDots,
  preconVerdict,
  preconVerdictText,
  saltStrip,
  saltVerdict,
  saltVerdictText,
  saltTitle,
  type DeckBracket,
  type DeckPower as Power,
  type DecklistCard,
  type PowerDot,
  type PowerExplainerKey,
} from '@podpal/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { PowerMeter } from '@/features/power/PowerMeter';
import { PowerStrip } from '@/features/power/PowerStrip';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Button, CardFace, elevationStyle, EmptyState, Figures, Gem, Group, Icon, Press, Row, Section, Sheet, Text } from '@/ui';

import { BracketGauge } from './DeckBracket';

interface DeckPowerProps {
  power: Power;
  /** The deck's bracket; null with no list. */
  bracket: DeckBracket | null;
  /** The list's cards, for their pictures. Missing when the list is hidden from this player. */
  cards?: readonly DecklistCard[] | null;
  /** The list on its own site. */
  sourceUrl?: string | null;
  deckId: string;
  viewerId: string | null;
  /** The owner's way to link a list, for a deck that has none. */
  onLink?: () => void;
}

const CARD_WIDTH = 62;

function gamesWord(games: number): string {
  return `${games} ${games === 1 ? 'game' : 'games'}`;
}

/** The Power tab: the score and its rank, the pod's strip, list and results, the bracket, the list's counts, salt, and each deck faced. */
export function DeckPower({ power, bracket, cards, sourceUrl, deckId, viewerId, onLink }: DeckPowerProps) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const rank = powerRank(power.rank);
  const hasList = power.card_count != null;
  const played = power.games > 0;
  const find = cardFinder(cards);
  const verdict = performanceText(power.performance);
  const [explain, setExplain] = useState<PowerExplainerKey | null>(null);
  const explainer = explain ? powerExplainer(explain, power) : null;
  const figureMeaning: Record<string, PowerExplainerKey> = { expected: 'expected', meta: 'edge' };
  const saltLine = power.salt ? saltStrip(power.salt, deckId) : null;
  const saltRank = power.salt ? powerRank(power.salt.rank) : null;
  const saltWord = saltVerdictText(saltVerdict(power.salt));
  const precons = power.list != null ? power.precons : null;
  const preconWord = preconVerdictText(preconVerdict(power));

  // A deck outside the viewer's pod (or a viewer with none) still gets its own dot
  const dots: PowerDot[] =
    power.power != null && !power.pod.some((dot) => dot.deck_id === deckId)
      ? [...power.pod, { deck_id: deckId, player_id: '', power: power.power }]
      : power.pod;

  const toggle = (key: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const linkCard =
    !hasList && onLink ? (
      <View style={[styles.cta, elevationStyle(name, 1)]}>
        <Text variant="displayS">No list yet</Text>
        <Button variant="secondary" size="s" icon="link" onPress={onLink}>
          Add a list link
        </Button>
      </View>
    ) : null;

  if (power.power == null) {
    return (
      <>
        <EmptyState icon="d20" title="No games yet" style={styles.state} />
        {linkCard}
      </>
    );
  }

  return (
    <>
      <View style={styles.score}>
        <Press onPress={() => setExplain('composite')} label={`Composite Power ${powerText(power.power)}`} scale={0.98}>
          <Text style={styles.scoreValue}>{powerText(power.power)}</Text>
          <Text variant="label" color="textSecondary" style={styles.scoreWord}>
            Composite Power
          </Text>
        </Press>
        {rank ? (
          <Press
            role="link"
            label={`${rank.text} of ${power.ranked_of} decks`}
            onPress={() => router.push({ pathname: '/stats/power', params: { deck: deckId } })}
            style={styles.rank}
            pressedStyle={styles.pressed}
          >
            <View style={styles.rankLine}>
              {rank.rarity ? <Gem rarity={rank.rarity} /> : null}
              <Text style={styles.rankText}>{rank.text}</Text>
            </View>
            <Text variant="label" color="textSecondary" style={styles.rankWord}>
              of {power.ranked_of} decks
            </Text>
          </Press>
        ) : null}
      </View>

      <PowerStrip dots={dots} deckId={deckId} viewerId={viewerId} />

      <Section
        title="Against the Meta"
        aside={
          verdict ? (
            <Press onPress={() => setExplain('verdict')} label={verdict} hitSlop={10}>
              <Text variant="label" color={power.performance === 'over' ? 'signalGain' : power.performance === 'under' ? 'signalLoss' : 'textSecondary'}>
                {verdict}
              </Text>
            </Press>
          ) : undefined
        }
      >
        <View style={styles.meters}>
          <PowerMeter label="Deck list" value={power.list} onPress={() => setExplain('list')} />
          <PowerMeter label="Pilot Score" value={power.results} onPress={() => setExplain('pilot')} />
        </View>
        <Figures
          style={styles.figures}
          items={powerFigures(power).map((figure) => {
            const meaning = figureMeaning[figure.key];
            return meaning ? { ...figure, onPress: () => setExplain(meaning) } : figure;
          })}
        />
      </Section>

      {precons ? (
        <Section
          title="Against Precons"
          aside={
            preconWord ? (
              <Press onPress={() => setExplain('precon_verdict')} label={preconWord} hitSlop={10}>
                <Text variant="label" color="textSecondary">
                  {preconWord}
                </Text>
              </Press>
            ) : undefined
          }
        >
          <View style={[styles.score, styles.saltScore]}>
            <Press onPress={() => setExplain('list')} label={`Deck list ${powerText(power.list)}`} scale={0.98}>
              <Text style={[styles.scoreValue, styles.saltValue]}>{powerText(power.list)}</Text>
              <Text variant="label" color="textSecondary" style={styles.scoreWord}>
                Deck list
              </Text>
            </Press>
            <Press
              onPress={() => setExplain('precons')}
              label={`Precon median ${powerText(precons.median)}`}
              style={styles.rank}
              pressedStyle={styles.pressed}
            >
              <Text style={styles.rankText}>{powerText(precons.median)}</Text>
              <Text variant="label" color="textSecondary" style={styles.rankWord}>
                Precon median
              </Text>
            </Press>
          </View>
          <PowerStrip dots={preconDots(power, deckId)} deckId={deckId} viewerId={null} />
        </Section>
      ) : null}

      {linkCard}

      {bracket ? <BracketGauge bracket={bracket} sourceUrl={sourceUrl} /> : null}

      {hasList ? (
        <Section title="Construction" aside={`${power.card_count} cards`}>
          {precons ? (
            <View style={styles.cols} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text variant="caption" color="textTertiary" style={styles.col}>
                Deck
              </Text>
              <Text variant="caption" color="textTertiary" style={styles.col}>
                Precon
              </Text>
            </View>
          ) : null}
          <Group>
            {powerListRows(power, bracket).map((row) => {
              const opens = !power.cards_hidden && row.groups.length > 0;
              const isOpen = opens && open.has(row.key);
              const zero = row.count === 0;
              return (
                <View key={row.key}>
                  <Press
                    onPress={opens ? () => toggle(row.key) : undefined}
                    label={precons ? `${row.title}: ${row.value}, precon ${row.precon ?? '–'}` : `${row.title}: ${row.value}`}
                    state={opens ? { expanded: isOpen } : undefined}
                    focusRing="inside"
                    scale={1}
                    style={styles.item}
                    pressedStyle={styles.itemPressed}
                  >
                    <Text style={[styles.itemTitle, zero && styles.zero]} numberOfLines={1}>
                      {row.title}
                    </Text>
                    {row.marked ? <Gem rarity="mythic" /> : null}
                    <Text style={[styles.count, precons && styles.col, zero && styles.zero]}>{row.value}</Text>
                    {precons ? <Text style={[styles.count, styles.col, styles.zero]}>{row.precon ?? '–'}</Text> : null}
                    {opens ? (
                      <View style={isOpen ? styles.chevOpen : undefined}>
                        <Icon name="chevron" size={18} color={colors.textTertiary} />
                      </View>
                    ) : precons ? (
                      <View style={styles.chevSpace} />
                    ) : null}
                  </Press>
                  {isOpen
                    ? row.groups.map((names, group) => (
                        <View key={group} style={styles.open}>
                          {names.map((cardName, index) => {
                            const card = find(cardName);
                            const page = cardPageUrl(card);
                            return (
                              <CardFace
                                key={`${index}-${cardName}`}
                                src={cardImageUrl(card)}
                                name={cardName}
                                width={CARD_WIDTH}
                                onPress={page ? () => void Linking.openURL(page) : undefined}
                              />
                            );
                          })}
                        </View>
                      ))
                    : null}
                </View>
              );
            })}
          </Group>
        </Section>
      ) : null}

      {power.salt && saltLine ? (
        <Section
          title="Salt"
          aside={
            saltWord ? (
              <Press onPress={() => setExplain('salt_verdict')} label={saltWord} hitSlop={10}>
                <Text variant="label" color="textSecondary">
                  {saltWord}
                </Text>
              </Press>
            ) : undefined
          }
        >
          <View style={[styles.score, styles.saltScore]}>
            <Press onPress={() => setExplain('salt')} label={`Salt Sum ${powerText(power.salt.total)}`} scale={0.98}>
              <Text style={[styles.scoreValue, styles.saltValue]}>{powerText(power.salt.total)}</Text>
              <Text variant="label" color="textSecondary" style={styles.scoreWord}>
                Salt Sum
              </Text>
            </Press>
            {saltRank ? (
              <View style={styles.rank} accessible accessibilityLabel={`${saltRank.text} of ${power.salt.ranked_of} decks`}>
                <Text style={styles.rankText}>{saltRank.text}</Text>
                <Text variant="label" color="textSecondary" style={styles.rankWord}>
                  of {power.salt.ranked_of} decks
                </Text>
              </View>
            ) : null}
          </View>
          <PowerStrip dots={saltLine.dots} axis={saltLine.axis} deckId={deckId} viewerId={viewerId} />
          <Group style={styles.saltRows}>
            {power.salt.items.map((item) => (
              <Row key={`${item.kind}-${saltTitle(item)}`} title={saltTitle(item)} value={powerText(item.salt)} minHeight={50} />
            ))}
          </Group>
        </Section>
      ) : power.salt ? (
        <Section
          title="Salt"
          aside={
            <Text style={styles.saltTop}>
              {powerText(power.salt.top)}
              <Text variant="label" color="textTertiary">
                {' '}
                of 4
              </Text>
            </Text>
          }
        >
          <Group>
            {power.salt.items.map((item) => (
              <Row key={`${item.kind}-${saltTitle(item)}`} title={saltTitle(item)} value={powerText(item.salt)} minHeight={50} />
            ))}
          </Group>
        </Section>
      ) : null}

      {played && power.opponents.length > 0 ? (
        <Section title="Against">
          <Group>
            {power.opponents.map((opponent) => (
              <Row
                key={opponent.deck_id}
                leading={<ArtThumb src={opponent.commander_image_url} width={56} />}
                title={opponent.deck_name}
                sub={opponent.player_name}
                trailing={
                  <View style={styles.record}>
                    <Text style={styles.recordText}>{opponentRecord(opponent)}</Text>
                    <Text variant="caption" color="textTertiary">
                      {gamesWord(opponent.games)}
                    </Text>
                  </View>
                }
                href={{ pathname: '/deck/[deckId]', params: { deckId: opponent.deck_id, tab: 'power' } }}
              />
            ))}
          </Group>
        </Section>
      ) : null}

      {explainer ? (
        <Sheet open onClose={() => setExplain(null)} title={explainer.title} contentStyle={styles.explainer}>
          {explainer.paragraphs.map((paragraph) => (
            <Text key={paragraph}>{paragraph}</Text>
          ))}
          {explainer.deck ? <Text color="textSecondary">{explainer.deck}</Text> : null}
        </Sheet>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  state: { marginTop: space[5] },
  score: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 24 },
  scoreValue: { fontFamily: type.life.fontFamily, fontSize: 80, lineHeight: 72, letterSpacing: -1.6, color: colors.textPrimary },
  scoreWord: { marginTop: 10 },
  // The Salt Sum: the score block a size down, under its section head
  saltScore: { marginTop: 0 },
  saltValue: { fontSize: 48, lineHeight: 44, letterSpacing: -1 },
  saltRows: { marginTop: 22 },
  explainer: { gap: 12, paddingBottom: 8 },
  rank: { alignItems: 'flex-end' },
  rankLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rankText: { fontFamily: type.statL.fontFamily, fontSize: 30, lineHeight: 32, color: colors.textPrimary },
  rankWord: { marginTop: 8 },
  pressed: { opacity: 0.7 },
  meters: { gap: 12 },
  figures: { marginTop: 22 },
  cta: { gap: 12, alignItems: 'flex-start', marginTop: 26, padding: 20, borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: space[4] },
  itemPressed: { backgroundColor: colors.bgRaised },
  itemTitle: { flex: 1, fontFamily: type.title.fontFamily, fontSize: 16, lineHeight: 22, color: colors.textPrimary },
  count: { minWidth: 22, textAlign: 'right', fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  zero: { color: colors.textTertiary },
  // The precons' median beside the deck's count, under a Deck / Precon head
  col: { minWidth: 32, textAlign: 'right' },
  chevSpace: { width: 18 },
  // The row's padding, the 18 chevron and its 8 gap
  cols: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingRight: space[4] + 26, paddingBottom: 8 },
  chevOpen: { transform: [{ rotate: '180deg' }] },
  open: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: space[4], paddingBottom: 14 },
  saltTop: { fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, color: colors.textPrimary },
  record: { alignItems: 'flex-end', gap: 4 },
  recordText: { fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textPrimary },
}));
