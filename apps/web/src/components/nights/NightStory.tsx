import {
  clockBlockLabel,
  nightAwards,
  nightClock,
  nightDecks,
  nightGameLines,
  nightMvp,
  nightPlayers,
  nightTurnout,
  type StoryNightDetail,
} from '@podpal/core';
import { useEffect, useState, type CSSProperties } from 'react';

import { routes } from '../../routes';
import { ArtThumb, Avatar, DeckRail, DeckTile, EloDelta, Figures, Group, Row, Section } from '../../ui';

/** The width of an element, kept up to date: pass the setter as its `ref`. */
function useWidth<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!node) return;
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [setNode, width] as const;
}

/** The night on the clock: each game as long as it ran, the longest picked out. */
export function NightClock({ night }: { night: StoryNightDetail }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const clock = nightClock(night.games);
  if (!clock) return null;
  return (
    <Section title="The night">
      <div
        ref={ref}
        className="nights-clock"
        // Games at two tables at once take a row each, lower so the clock stays short
        style={{ '--nights-lanes': clock.lanes, '--nights-lane-h': clock.lanes > 1 ? '36px' : '50px' } as CSSProperties}
        aria-hidden="true"
      >
        <span className="nights-clock__axis" />
        {clock.ticks.map((tick) => (
          <span key={tick.at} className="nights-clock__tick" style={{ left: `${tick.at * 100}%` }}>
            {tick.label}
          </span>
        ))}
        {clock.blocks.map((block) => (
          <span
            key={block.id}
            className={block.longest ? 'nights-clock__game nights-clock__game--longest' : 'nights-clock__game'}
            data-theme="night"
            style={{ left: `${block.left * 100}%`, width: `max(calc(${block.width * 100}% - 2px), 8px)`, '--nights-lane': block.lane } as CSSProperties}
          >
            <ArtThumb src={block.art} className="nights-clock__art" />
            <b>{clockBlockLabel(block.winner, Math.max(block.width * width - 2, 8))}</b>
          </span>
        ))}
      </div>
    </Section>
  );
}

/** MVP across the top, then most knockouts, fastest win, longest game and wins going first. */
export function NightAwards({ night, myId }: { night: StoryNightDetail; myId?: string | null }) {
  const mvp = nightMvp(night);
  const awards = nightAwards(night);
  if (!mvp && awards.length === 0) return null;
  return (
    <section className="nights-awards">
      {mvp ? (
        <div className="nights-award nights-award--mvp nights-award--wide">
          <Avatar name={mvp.name} src={mvp.avatar} size={52} ring="mythic" me={mvp.playerId === myId} decorative />
          <div className="nights-award__who">
            <span className="nights-award__label">MVP</span>
            <span className="nights-award__value">{mvp.name}</span>
            <span className="nights-award__detail">{mvp.detail}</span>
          </div>
        </div>
      ) : null}
      {awards.map((award, index) => (
        // An odd one out at the end takes the row
        <div key={award.key} className={awards.length % 2 === 1 && index === awards.length - 1 ? 'nights-award nights-award--wide' : 'nights-award'}>
          <span className="nights-award__label">{award.label}</span>
          <span className="nights-award__value">{award.value}</span>
          <span className="nights-award__detail">{award.detail}</span>
        </div>
      ))}
    </section>
  );
}

/** Each player's night: games won, knockouts and their Elo change. */
export function NightPlayers({ night, myId }: { night: StoryNightDetail; myId?: string | null }) {
  const players = nightPlayers(night);
  if (players.length === 0) return null;
  return (
    <Section title="Players">
      <Group>
        {players.map((player) => (
          <Row
            key={player.playerId}
            rank={player.rank}
            to={routes.player(player.playerId)}
            leading={<Avatar name={player.name} src={player.avatar} me={player.playerId === myId} decorative />}
            title={player.name}
            sub={player.line}
            trailing={player.elo != null ? <EloDelta value={player.elo} className="nights-elo" /> : undefined}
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
            commander={deck.commander}
            art={deck.art}
            colors={deck.colors}
            wins={deck.wins}
            losses={deck.losses}
            to={routes.deck(deck.deckId)}
          />
        ))}
      </DeckRail>
    </Section>
  );
}

/** Every game, in the order it was played: its winner, their deck, when it started and how long it ran. */
export function NightGames({ night }: { night: StoryNightDetail }) {
  const games = nightGameLines(night.games);
  return (
    <Section title="Games">
      <Group>
        {games.map((game) => (
          <Row
            key={game.id}
            to={routes.match(game.id)}
            leading={<ArtThumb src={game.art} />}
            title={game.winner}
            sub={game.deck}
            trailing={
              game.time || game.length ? (
                <span className="nights-when">
                  {game.time}
                  {game.length ? <span>{game.length}</span> : null}
                </span>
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
  const turnout = nightTurnout(night);
  if (!turnout) return null;
  return (
    <Section title="Turnout">
      <Figures columns={2} items={turnout.figures} />
      {turnout.rows.length > 0 ? (
        <Group className="mt-[14px]">
          {turnout.rows.map((row) => (
            <Row key={row.key} className="min-h-[52px]" title={row.title} trailing={<span className="nights-names">{row.names}</span>} />
          ))}
        </Group>
      ) : null}
    </Section>
  );
}
