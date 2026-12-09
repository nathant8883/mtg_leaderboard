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
import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import { ArtThumb, Button, CardFace, EmptyState, Figures, Gem, Group, Icon, Row, Section, Sheet } from '../../ui';
import { PowerMeter } from '../power/PowerMeter';
import { PowerStrip } from '../power/PowerStrip';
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

function gamesWord(games: number): string {
  return `${games} ${games === 1 ? 'game' : 'games'}`;
}

/** The Power tab: the score and its rank, the pod's strip, list and results, the bracket, the list's counts, salt, and each deck faced. */
export function DeckPower({ power, bracket, cards, sourceUrl, deckId, viewerId, onLink }: DeckPowerProps) {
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
  const precons = power.precons;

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

  const linkCard = !hasList && onLink ? (
    <div className="stats-power-cta">
      <b>No list yet</b>
      <Button variant="secondary" size="s" icon="link" onClick={onLink}>
        Add a list link
      </Button>
    </div>
  ) : null;

  if (power.power == null) {
    return (
      <>
        <EmptyState icon="d20" title="No games yet" className="mt-5" />
        {linkCard}
      </>
    );
  }

  return (
    <>
      <div className="stats-power-score">
        <button type="button" className="stats-power-score__value stats-power-tap" onClick={() => setExplain('composite')}>
          <b>{powerText(power.power)}</b>
          <span>Composite Power</span>
        </button>
        {rank ? (
          <Link className="stats-power-rank" to={routes.power(deckId)}>
            <b>
              {rank.rarity ? <Gem rarity={rank.rarity} /> : null}
              {rank.text}
            </b>
            <span>of {power.ranked_of} decks</span>
          </Link>
        ) : null}
      </div>

      <PowerStrip dots={dots} deckId={deckId} viewerId={viewerId} />

      <Section
        title="Against the Meta"
        aside={
          verdict ? (
            <button
              type="button"
              className={`stats-power-tap stats-power-verdict stats-power-verdict--${power.performance}`}
              onClick={() => setExplain('verdict')}
            >
              {verdict}
            </button>
          ) : undefined
        }
      >
        <div className={precons ? 'stats-power-meters stats-power-meters--marked' : 'stats-power-meters'}>
          <PowerMeter label="Deck list" value={power.list} mark={precons?.median} markLabel="Precons" onClick={() => setExplain('list')} />
          <PowerMeter label="Pilot Score" value={power.results} mark={precons?.median} onClick={() => setExplain('pilot')} />
        </div>
        <Figures
          className="mt-[22px]"
          items={powerFigures(power).map((figure) => {
            const meaning = figureMeaning[figure.key];
            return meaning ? { ...figure, onClick: () => setExplain(meaning) } : figure;
          })}
        />
      </Section>

      {linkCard}

      {bracket ? <BracketGauge bracket={bracket} sourceUrl={sourceUrl} /> : null}

      {hasList ? (
        <Section title="Construction" aside={`${power.card_count} cards`}>
          <Group>
            {powerListRows(power, bracket).map((row) => {
              const opens = !power.cards_hidden && row.groups.length > 0;
              const isOpen = opens && open.has(row.key);
              const explains = row.explain;
              const itemClass = row.count === 0 ? 'stats-power-item stats-power-item--zero' : 'stats-power-item';
              const count = (
                <span className="stats-power-count">
                  {row.marked ? <Gem rarity="mythic" /> : null}
                  {row.value}
                  {opens ? <Icon name="chevron" size={18} className="stats-power-chev" /> : null}
                </span>
              );
              return (
                <Fragment key={row.key}>
                  {opens && explains ? (
                    // Pictures to open and a meaning to explain (Combos): the value opens the drawer, the rest the pictures
                    <Row
                      className={`${itemClass} stats-power-item--split`}
                      actions={
                        <>
                          <button type="button" className="stats-power-tap stats-power-count" onClick={() => setExplain(explains)}>
                            {row.marked ? <Gem rarity="mythic" /> : null}
                            {row.value}
                          </button>
                          <button
                            type="button"
                            className="stats-power-tap stats-power-count"
                            aria-label={row.title}
                            aria-expanded={isOpen}
                            onClick={() => toggle(row.key)}
                          >
                            <Icon name="chevron" size={18} className="stats-power-chev" />
                          </button>
                        </>
                      }
                    >
                      <button
                        type="button"
                        className="stats-power-tap stats-power-item__toggle pp-row__name"
                        aria-expanded={isOpen}
                        onClick={() => toggle(row.key)}
                      >
                        {row.title}
                      </button>
                    </Row>
                  ) : (
                    <Row
                      className={itemClass}
                      title={row.title}
                      trailing={count}
                      onClick={opens ? () => toggle(row.key) : explains ? () => setExplain(explains) : undefined}
                      aria-expanded={opens ? isOpen : undefined}
                    />
                  )}
                  {isOpen
                    ? row.groups.map((names, group) => (
                        <div key={group} className="stats-power-open">
                          {names.map((name, index) => {
                            const card = find(name);
                            const page = cardPageUrl(card);
                            return (
                              <CardFace
                                key={`${index}-${name}`}
                                src={cardImageUrl(card)}
                                name={name}
                                href={page ?? undefined}
                                target={page ? '_blank' : undefined}
                              />
                            );
                          })}
                        </div>
                      ))
                    : null}
                </Fragment>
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
              <button type="button" className="stats-power-tap stats-power-verdict" onClick={() => setExplain('salt_verdict')}>
                {saltWord}
              </button>
            ) : undefined
          }
        >
          <div className="stats-power-score stats-power-score--salt">
            <button type="button" className="stats-power-score__value stats-power-tap" onClick={() => setExplain('salt')}>
              <b>{powerText(power.salt.total)}</b>
              <span>Salt Sum</span>
            </button>
            {saltRank ? (
              <div className="stats-power-rank">
                <b>{saltRank.text}</b>
                <span>of {power.salt.ranked_of} decks</span>
              </div>
            ) : null}
          </div>
          <PowerStrip dots={saltLine.dots} axis={saltLine.axis} deckId={deckId} viewerId={viewerId} />
          <Group className="mt-[22px]">
            {power.salt.items.map((item) => (
              <Row key={`${item.kind}-${saltTitle(item)}`} title={saltTitle(item)} value={powerText(item.salt)} />
            ))}
          </Group>
        </Section>
      ) : power.salt ? (
        <Section
          title="Salt"
          aside={
            <span className="stats-power-salt">
              <b>{powerText(power.salt.top)}</b>
              <small>of 4</small>
            </span>
          }
        >
          <Group>
            {power.salt.items.map((item) => (
              <Row key={`${item.kind}-${saltTitle(item)}`} title={saltTitle(item)} value={powerText(item.salt)} />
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
                  <span className="stats-power-rec">
                    {opponentRecord(opponent)}
                    <small>{gamesWord(opponent.games)}</small>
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
