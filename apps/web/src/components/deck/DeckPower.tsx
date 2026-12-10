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
  type PowerTile,
} from '@podpal/core';
import { Fragment, useState } from 'react';

import { routes } from '../../routes';
import { ArtThumb, Button, CardFace, EmptyState, Figures, Gem, Group, Icon, Row, Section, Sheet } from '../../ui';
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

/** The Power tab: the score on the bracket band, what it's made of, the games, the bracket, the list, salt, and
 *  each deck faced. The score lands in its bracket when the tab opens. */
export function DeckPower({ power, bracket, cards, sourceUrl, deckId, viewerId, onLink }: DeckPowerProps) {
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
    <div key={key} className="stats-power-open">
      {names.map((name, index) => {
        const card = find(name);
        const page = cardPageUrl(card);
        return <CardFace key={`${index}-${name}`} src={cardImageUrl(card)} name={name} href={page ?? undefined} target={page ? '_blank' : undefined} />;
      })}
    </div>
  );

  const linkCard =
    !hasList && onLink ? (
      <div className="stats-power-cta">
        <b>No list yet</b>
        <Button variant="secondary" size="s" icon="link" onClick={onLink}>
          Add a list link
        </Button>
      </div>
    ) : null;

  if (power.power == null || !made) {
    return (
      <>
        <EmptyState icon="d20" title="No games yet" className="mt-5" />
        {linkCard}
      </>
    );
  }

  const tileOpens = (item: PowerTile) => !power.cards_hidden && item.cards.length > 0;

  const tile = (item: PowerTile) => {
    const opens = tileOpens(item);
    const isOpen = opens && open.has(`tile-${item.key}`);
    const meter = item.meter;
    const body = (
      <>
        <b>{item.value}</b>
        {meter != null ? (
          <span className="stats-power-tile__meter" aria-hidden="true">
            {Array.from({ length: 10 }, (_, step) => (
              <u key={step} data-on={step < meter ? '' : undefined} />
            ))}
          </span>
        ) : null}
        <span className="stats-power-tile__word">
          {item.title}
          {opens ? <Icon name="chevron" size={14} className="stats-power-chev" /> : null}
        </span>
      </>
    );
    const zero = item.zero ? '' : undefined;
    const meaning = item.explain;
    if (opens || meaning) {
      return (
        <button
          key={item.key}
          type="button"
          className="stats-power-tile"
          data-zero={zero}
          aria-expanded={opens ? isOpen : undefined}
          onClick={opens ? () => toggle(`tile-${item.key}`) : () => setExplain(meaning)}
        >
          {body}
        </button>
      );
    }
    return (
      <div key={item.key} className="stats-power-tile" data-zero={zero}>
        {body}
      </div>
    );
  };

  const tiles = powerTiles(power);
  const pairs = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, i) => tiles.slice(i * 2, i * 2 + 2));

  return (
    <>
      <PowerHero
        power={{ ...power, power: power.power }}
        rules={bracket?.bracket ?? null}
        dots={dots}
        precons={power.precons}
        sources={sources}
        sourceUrl={sourceUrl}
        deckId={deckId}
        clock={clock}
        onExplain={() => setExplain('composite')}
      />

      <Section
        title="Made of"
        aside={
          verdict ? (
            <button type="button" className="stats-power-tap stats-power-verdict" data-tone={power.performance} onClick={() => setExplain('verdict')}>
              {verdict}
            </button>
          ) : undefined
        }
      >
        <MadeOfLine made={made} clock={clock} onExplain={(key) => setExplain(key)} />
        <Figures
          className="mt-[22px]"
          items={powerFigures(power).map((figure) => {
            const figureKey = figureMeaning[figure.key];
            return figureKey ? { ...figure, onClick: () => setExplain(figureKey) } : figure;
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
              const itemClass = row.count === 0 ? 'stats-power-item stats-power-item--zero' : 'stats-power-item';
              const rowMeaning = row.explain;
              const figure = (
                <>
                  {row.marked ? <Gem rarity="mythic" /> : null}
                  {row.odds ? <em>{row.odds}</em> : null}
                  {row.count}
                </>
              );
              const chevron = opens ? <Icon name="chevron" size={16} className="stats-power-chev" /> : null;
              return (
                <Fragment key={row.key}>
                  {rowMeaning ? (
                    // The count explains it; the name and the chevron open its cards
                    <Row
                      className={`${itemClass} stats-power-item--split`}
                      actions={
                        <>
                          <button type="button" className="stats-power-tap stats-power-count" onClick={() => setExplain(rowMeaning)}>
                            {figure}
                          </button>
                          {opens ? (
                            <button
                              type="button"
                              className="stats-power-tap stats-power-count"
                              aria-label={row.title}
                              aria-expanded={isOpen}
                              onClick={() => toggle(row.key)}
                            >
                              {chevron}
                            </button>
                          ) : null}
                        </>
                      }
                    >
                      {opens ? (
                        <button
                          type="button"
                          className="stats-power-tap stats-power-item__toggle pp-row__name"
                          aria-expanded={isOpen}
                          onClick={() => toggle(row.key)}
                        >
                          {row.title}
                        </button>
                      ) : (
                        <span className="pp-row__name">{row.title}</span>
                      )}
                    </Row>
                  ) : (
                    <Row
                      className={itemClass}
                      title={row.title}
                      trailing={
                        <span className="stats-power-count">
                          {figure}
                          {chevron}
                        </span>
                      }
                      onClick={opens ? () => toggle(row.key) : undefined}
                      aria-expanded={opens ? isOpen : undefined}
                    />
                  )}
                  {isOpen ? row.groups.map((names, group) => cardStrip(names, group)) : null}
                </Fragment>
              );
            })}
          </Group>
        </Section>
      ) : null}

      {hasList ? (
        <Section title="Construction" aside={`${power.card_count} cards`}>
          <div className="stats-power-tiles">
            {pairs.map((pair, index) => (
              <Fragment key={index}>
                {pair.map(tile)}
                {pair
                  .filter((item) => tileOpens(item) && open.has(`tile-${item.key}`))
                  .map((item) => (
                    <div key={`open-${item.key}`} className="stats-power-tiles__open">
                      {cardStrip(item.cards, item.key)}
                    </div>
                  ))}
              </Fragment>
            ))}
          </div>
        </Section>
      ) : null}

      {salt ? (
        <Section
          title="Salt"
          aside={
            saltWord ? (
              <button type="button" className="stats-power-tap stats-power-verdict" data-tone={saltTone} onClick={() => setExplain('salt_verdict')}>
                {saltWord}
              </button>
            ) : salt.total == null ? (
              <span className="stats-power-salt">
                <b>{powerText(salt.top)}</b>
                <small>of 4</small>
              </span>
            ) : undefined
          }
        >
          {salt.total != null ? (
            <>
              <div className="stats-power-score stats-power-score--salt">
                <button type="button" className="stats-power-score__value stats-power-tap" onClick={() => setExplain('salt')}>
                  <b>{powerText(salt.total)}</b>
                  <span>Salt Sum</span>
                </button>
                {saltRank ? (
                  <div className="stats-power-rank">
                    <b>{saltRank.text}</b>
                    <span>of {salt.ranked_of} decks</span>
                  </div>
                ) : null}
              </div>
              <div className="stats-power-saltline" aria-hidden="true">
                {saltDots(salt, deckId).map((dot) => (
                  <i key={dot.key} data-me={dot.me ? '' : undefined} style={{ left: `${dot.left}%` }} />
                ))}
              </div>
            </>
          ) : null}
          <div className="stats-power-fan">
            {salt.items.map((item) => {
              const shown = saltCard(item);
              const card = find(shown.card);
              const page = cardPageUrl(card);
              return (
                <figure key={shown.key}>
                  <CardFace src={cardImageUrl(card)} name={shown.title} href={page ?? undefined} target={page ? '_blank' : undefined} />
                  <figcaption>
                    <span>{shown.title}</span>
                    <b>{shown.salt}</b>
                  </figcaption>
                </figure>
              );
            })}
          </div>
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
                  <span className="stats-power-rec">
                    {opponentRecord(opponent)}
                    <span className="stats-power-pips" aria-hidden="true">
                      {opponentPips(opponent).map((result, index) => (
                        <u key={index} data-result={result} />
                      ))}
                    </span>
                  </span>
                }
                to={routes.deck(opponent.deck_id, 'power')}
              />
            ))}
          </Group>
        </Section>
      ) : null}

      <Sheet open={explainer != null} onClose={() => setExplain(null)} title={explainer?.title ?? ''}>
        {explainer ? (
          <div className="grid gap-3 pb-2">
            {explainer.paragraphs.map((paragraph) => (
              <p key={paragraph} className="type-body text-text-primary">
                {paragraph}
              </p>
            ))}
            {explainer.deck ? <p className="type-body text-text-secondary">{explainer.deck}</p> : null}
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
