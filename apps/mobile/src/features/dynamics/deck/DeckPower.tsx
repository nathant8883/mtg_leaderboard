import {
  DECKLIST_SOURCE_NAMES,
  bandDots,
  bracketName,
  bracketSources,
  cardFinder,
  cardImageUrl,
  cardPageUrl,
  madeOf,
  madeOfPieces,
  opponentPips,
  opponentRecord,
  performanceText,
  powerExplainer,
  powerFigures,
  powerLandEnd,
  powerRank,
  powerRuleRows,
  powerText,
  powerTiles,
  powerTrend,
  saltCard,
  saltDots,
  saltVerdict,
  saltVerdictText,
  saltVerdictTone,
  type DeckBracket,
  type DeckPower as Power,
  type DecklistCard,
  type PowerExplainerKey,
  type PowerPerformance,
  type PowerTile,
} from '@podpal/core';
import { Fragment, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { alpha, ArtThumb, Button, CardFace, elevationStyle, EmptyState, Figures, Gem, Group, Icon, Press, Row, Section, Sheet, Text } from '@/ui';

import { useLandingClock } from './power/landing';
import { MadeOfLine } from './power/MadeOfLine';
import { PowerHero } from './power/PowerHero';
import { PowerTrendChart } from './power/PowerTrendChart';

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
const SALT_CARD_WIDTH = 92;

/** The Power tab: the score on the bracket band, what it's made of, the games, the bracket, the list, salt, and
 *  each deck faced. The score lands in its bracket when the tab opens. */
export function DeckPower({ power, bracket, cards, sourceUrl, deckId, viewerId, onLink }: DeckPowerProps) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [explain, setExplain] = useState<PowerExplainerKey | null>(null);
  const hasList = power.card_count != null;
  const find = cardFinder(cards);
  const verdict = performanceText(power.performance);
  const explainer = explain ? powerExplainer(explain, power) : null;
  const figureMeaning: Record<string, PowerExplainerKey> = { expected: 'expected', meta: 'edge' };
  const made = madeOf(power);
  const dots = bandDots(power.pod, deckId, viewerId);
  const clock = useLandingClock(powerLandEnd(dots.length, made ? madeOfPieces(made) : 0));
  const trend = powerTrend(power.history, bracket?.bracket);
  const rules = powerRuleRows(power, bracket);
  const sources = bracket ? bracketSources(bracket, DECKLIST_SOURCE_NAMES[bracket.source] || bracket.source) : [];
  const salt = power.salt;
  const saltRank = salt ? powerRank(salt.rank) : null;
  const saltWord = saltVerdictText(saltVerdict(salt));
  const saltTone = saltVerdictTone(saltVerdict(salt));

  const toggle = (key: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const cardStrip = (names: readonly string[], key: string | number) => (
    <View key={key} style={styles.open}>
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
  );

  const verdictPill = (words: string, tone: PowerPerformance | null, onPress: () => void) => {
    const ink = tone === 'over' ? colors.signalGain : tone === 'under' ? colors.signalLoss : colors.textSecondary;
    const fill = tone === 'over' || tone === 'under' ? alpha(ink, 0.14) : colors.bgRaised;
    return (
      <Press onPress={onPress} label={words} hitSlop={6} style={[styles.pill, { backgroundColor: fill }]}>
        <Text variant="label" style={{ color: ink }}>
          {words}
        </Text>
      </Press>
    );
  };

  const linkCard =
    !hasList && onLink ? (
      <View style={[styles.cta, elevationStyle(name, 1)]}>
        <Text variant="displayS">No list yet</Text>
        <Button variant="secondary" size="s" icon="link" onPress={onLink}>
          Add a list link
        </Button>
      </View>
    ) : null;

  if (power.power == null || !made) {
    return (
      <>
        <EmptyState icon="d20" title="No games yet" style={styles.state} />
        {linkCard}
      </>
    );
  }

  const tileOpens = (item: PowerTile) => !power.cards_hidden && item.cards.length > 0;

  const tile = (item: PowerTile) => {
    const opens = tileOpens(item);
    const isOpen = opens && open.has(`tile-${item.key}`);
    const meter = item.meter;
    const meaning = item.explain;
    return (
      <Press
        key={item.key}
        onPress={opens ? () => toggle(`tile-${item.key}`) : meaning ? () => setExplain(meaning) : undefined}
        label={`${item.title}: ${item.value}`}
        state={opens ? { expanded: isOpen } : undefined}
        focusRing="inside"
        scale={1}
        style={[styles.tile, elevationStyle(name, 1)]}
        pressedStyle={styles.tilePressed}
      >
        <Text style={[styles.tileValue, item.zero && styles.zero]}>{item.value}</Text>
        {meter != null ? (
          <View style={styles.meter}>
            {Array.from({ length: 10 }, (_, step) => (
              <View key={step} style={[styles.meterStep, step < meter && styles.meterOn]} />
            ))}
          </View>
        ) : null}
        <View style={styles.tileWord}>
          <Text variant="label" color={item.zero ? 'textTertiary' : 'textSecondary'} numberOfLines={1}>
            {item.title}
          </Text>
          {opens ? (
            <View style={isOpen ? styles.chevOpen : undefined}>
              <Icon name="chevron" size={14} color={colors.textTertiary} />
            </View>
          ) : null}
        </View>
      </Press>
    );
  };

  const tiles = powerTiles(power);
  const pairs = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, i) => tiles.slice(i * 2, i * 2 + 2));

  return (
    <>
      <PowerHero
        power={power.power}
        rank={power.rank}
        rankedOf={power.ranked_of}
        rules={bracket?.bracket ?? null}
        dots={dots}
        precons={power.precons}
        sources={sources}
        sourceUrl={sourceUrl}
        deckId={deckId}
        clock={clock}
        onExplain={() => setExplain('composite')}
      />

      <Section title="Made of" aside={verdict ? verdictPill(verdict, power.performance, () => setExplain('verdict')) : undefined}>
        <MadeOfLine made={made} clock={clock} onExplain={(key) => setExplain(key)} />
        <Figures
          style={styles.figures}
          items={powerFigures(power).map((figure) => {
            const figureKey = figureMeaning[figure.key];
            return figureKey ? { ...figure, onPress: () => setExplain(figureKey) } : figure;
          })}
        />
      </Section>

      {linkCard}

      {trend ? (
        <Section title={`Over ${power.games} ${power.games === 1 ? 'game' : 'games'}`}>
          <PowerTrendChart trend={trend} />
        </Section>
      ) : null}

      {bracket && rules.length > 0 ? (
        <Section title={`Bracket ${bracket.bracket}`} aside={bracketName(bracket.bracket)}>
          <Group>
            {rules.map((row) => {
              const opens = !power.cards_hidden && row.groups.length > 0;
              const isOpen = opens && open.has(row.key);
              const zero = row.count === 0;
              const rowMeaning = row.explain;
              const count = <Text style={[styles.count, zero && styles.zero]}>{row.count}</Text>;
              return (
                <View key={row.key}>
                  <Press
                    onPress={opens ? () => toggle(row.key) : rowMeaning ? () => setExplain(rowMeaning) : undefined}
                    label={`${row.title}: ${row.odds ? `${row.odds}, ` : ''}${row.count}`}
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
                    {opens && rowMeaning ? (
                      // The count explains it; the rest of the line opens its cards
                      <Press onPress={() => setExplain(rowMeaning)} label={`${row.odds ?? ''} ${row.count}`} hitSlop={10} style={styles.figure}>
                        {row.odds ? (
                          <Text variant="label" color="textSecondary">
                            {row.odds}
                          </Text>
                        ) : null}
                        {count}
                      </Press>
                    ) : (
                      <View style={styles.figure}>
                        {row.odds ? (
                          <Text variant="label" color="textSecondary">
                            {row.odds}
                          </Text>
                        ) : null}
                        {count}
                      </View>
                    )}
                    {opens ? (
                      <View style={isOpen ? styles.chevOpen : undefined}>
                        <Icon name="chevron" size={16} color={colors.textTertiary} />
                      </View>
                    ) : null}
                  </Press>
                  {isOpen ? row.groups.map((names, group) => cardStrip(names, group)) : null}
                </View>
              );
            })}
          </Group>
        </Section>
      ) : null}

      {hasList ? (
        <Section title="Construction" aside={`${power.card_count} cards`}>
          <View style={styles.tiles}>
            {pairs.map((pair, index) => (
              <Fragment key={index}>
                <View style={styles.tileRow}>{pair.map(tile)}</View>
                {pair
                  .filter((item) => tileOpens(item) && open.has(`tile-${item.key}`))
                  .map((item) => (
                    <View key={`open-${item.key}`} style={styles.tileOpen}>
                      {cardStrip(item.cards, item.key)}
                    </View>
                  ))}
              </Fragment>
            ))}
          </View>
        </Section>
      ) : null}

      {salt ? (
        <Section
          title="Salt"
          aside={
            saltWord ? (
              verdictPill(saltWord, saltTone, () => setExplain('salt_verdict'))
            ) : salt.total == null ? (
              <Text style={styles.saltTop}>
                {powerText(salt.top)}
                <Text variant="label" color="textTertiary">
                  {' '}
                  of 4
                </Text>
              </Text>
            ) : undefined
          }
        >
          {salt.total != null ? (
            <>
              <View style={styles.saltScore}>
                <Press onPress={() => setExplain('salt')} label={`Salt Sum ${powerText(salt.total)}`} scale={0.98}>
                  <Text style={styles.saltValue}>{powerText(salt.total)}</Text>
                  <Text variant="label" color="textSecondary" style={styles.scoreWord}>
                    Salt Sum
                  </Text>
                </Press>
                {saltRank ? (
                  <View style={styles.saltRank} accessible accessibilityLabel={`${saltRank.text} of ${salt.ranked_of} decks`}>
                    <Text style={styles.saltRankText}>{saltRank.text}</Text>
                    <Text variant="label" color="textSecondary" style={styles.scoreWord}>
                      of {salt.ranked_of} decks
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.saltLine} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View style={styles.saltAxis} />
                {saltDots(salt, deckId).map((dot) => (
                  <View key={dot.key} style={[dot.me ? styles.saltMe : styles.saltDot, { left: `${dot.left}%` }]} />
                ))}
              </View>
            </>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fan} contentContainerStyle={styles.fanCards}>
            {salt.items.map((item) => {
              const shown = saltCard(item);
              const card = find(shown.card);
              const page = cardPageUrl(card);
              return (
                <View key={shown.key} style={styles.fanCard}>
                  <CardFace
                    src={cardImageUrl(card)}
                    name={shown.title}
                    width={SALT_CARD_WIDTH}
                    onPress={page ? () => void Linking.openURL(page) : undefined}
                  />
                  <View style={styles.fanCaption}>
                    <Text variant="caption" color="textSecondary" numberOfLines={1} style={styles.fanName}>
                      {shown.title}
                    </Text>
                    <Text style={styles.fanSalt}>{shown.salt}</Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </Section>
      ) : null}

      {power.games > 0 && power.opponents.length > 0 ? (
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
                    <View style={styles.pips}>
                      {opponentPips(opponent).map((result, index) => (
                        <View key={index} style={[styles.pip, result === 'win' ? styles.pipWin : result === 'loss' ? styles.pipLoss : null]} />
                      ))}
                    </View>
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

const SALT_DOT = 8;
const SALT_ME = 16;
const PIP = 7;

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  state: { marginTop: space[5] },
  explainer: { gap: 12, paddingBottom: 8 },
  pill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.xs },
  figures: { marginTop: 22 },
  cta: { gap: 12, alignItems: 'flex-start', marginTop: 26, padding: 20, borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingHorizontal: space[4] },
  itemPressed: { backgroundColor: colors.bgRaised },
  itemTitle: { flex: 1, fontFamily: type.title.fontFamily, fontSize: 16, lineHeight: 22, color: colors.textPrimary },
  figure: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { minWidth: 14, textAlign: 'right', fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  zero: { color: colors.textTertiary },
  chevOpen: { transform: [{ rotate: '180deg' }] },
  open: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: space[4], paddingBottom: 14 },
  tiles: { gap: 3, borderRadius: radius.sm, overflow: 'hidden' },
  tileRow: { flexDirection: 'row', gap: 3 },
  tile: { flex: 1, minHeight: 76, justifyContent: 'space-between', paddingTop: 14, paddingHorizontal: 14, paddingBottom: 13, backgroundColor: colors.bgSurface },
  tilePressed: { backgroundColor: colors.bgRaised },
  tileValue: { fontFamily: type.statL.fontFamily, fontSize: 28, lineHeight: 30, letterSpacing: -0.3, color: colors.textPrimary },
  tileWord: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 8 },
  tileOpen: { paddingTop: 14, backgroundColor: colors.bgSurface },
  meter: { flexDirection: 'row', gap: 2, marginTop: 8 },
  meterStep: { flex: 1, height: 4, borderRadius: 1, backgroundColor: colors.bgRaised },
  meterOn: { backgroundColor: colors.textSecondary },
  saltTop: { fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, color: colors.textPrimary },
  saltScore: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  saltValue: { fontFamily: type.life.fontFamily, fontSize: 48, lineHeight: 44, letterSpacing: -1, color: colors.textPrimary },
  scoreWord: { marginTop: 8 },
  saltRank: { alignItems: 'flex-end' },
  saltRankText: { fontFamily: type.statL.fontFamily, fontSize: 24, lineHeight: 26, color: colors.textPrimary },
  saltLine: { height: 22, marginTop: 18 },
  saltAxis: { position: 'absolute', left: 0, right: 0, top: 10, height: 2, backgroundColor: colors.lineSubtle },
  saltDot: { position: 'absolute', top: 7, width: SALT_DOT, height: SALT_DOT, marginLeft: -SALT_DOT / 2, borderRadius: SALT_DOT / 2, backgroundColor: colors.lineStrong },
  saltMe: {
    position: 'absolute',
    top: 3,
    width: SALT_ME,
    height: SALT_ME,
    marginLeft: -SALT_ME / 2,
    borderRadius: SALT_ME / 2,
    backgroundColor: colors.accent,
    boxShadow: `0 0 0 3px ${colors.bgCanvas}`,
  },
  fan: { marginTop: 18, marginHorizontal: -space.gutter },
  fanCards: { gap: 10, paddingHorizontal: space.gutter },
  fanCard: { width: SALT_CARD_WIDTH },
  fanCaption: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, marginTop: 8 },
  fanName: { flexShrink: 1 },
  fanSalt: { fontFamily: type.statS.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textPrimary },
  record: { alignItems: 'flex-end' },
  recordText: { fontFamily: type.statM.fontFamily, fontSize: 18, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  pips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 3, maxWidth: 120, marginTop: 7 },
  pip: { width: PIP, height: PIP, borderRadius: 2, backgroundColor: colors.bgRaised },
  pipWin: { backgroundColor: colors.textPrimary },
  pipLoss: { borderWidth: 1.5, borderColor: colors.lineStrong },
}));
