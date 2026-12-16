import { LADDER, peekPlace, powerText, rankText, type RankGroup, type RankRow } from '@podpal/core';
import { memo, useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react';
import { Link } from 'react-router-dom';

import { routes } from '../../routes';
import { ArtThumb, Icon } from '../../ui';
import { PowerMoveMark } from './PowerMoveMark';

interface PowerLadderProps extends HTMLAttributes<HTMLDivElement> {
  group: RankGroup;
  /** The deck whose card is open, if it is in this bracket */
  peek: string | null;
  /** The deck the page was opened from */
  from: string | null;
  onTile: (deckId: string) => void;
}

/** A bracket as a ladder of rungs half a point apart, each rung its decks as commander tiles with their power;
 *  a tapped tile's card stands over it. */
export function PowerLadder({ group, peek, from, onTile, className, ...rest }: PowerLadderProps) {
  const ladder = useRef<HTMLDivElement>(null);
  const open = peek != null ? group.rows.find((row) => row.deck.deck_id === peek) ?? null : null;
  const [place, setPlace] = useState<{ left: number; top: number; pointer: number } | null>(null);

  const openId = open?.deck.deck_id ?? null;

  // Where the card stands: over its tile, kept inside the ladder, again whenever the ladder changes width
  useLayoutEffect(() => {
    const node = ladder.current;
    if (!openId || !node) return;
    const measure = () => {
      const tile = node.querySelector<HTMLElement>(`[data-tile="${CSS.escape(openId)}"]`);
      if (!tile) return;
      const { left, pointer } = peekPlace(tile.offsetLeft, node.clientWidth);
      const top = tile.offsetTop - LADDER.cardGap;
      setPlace((was) => (was && was.left === left && was.top === top && was.pointer === pointer ? was : { left, top, pointer }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [openId]);

  return (
    <div ref={ladder} className={className ? `stats-ladder ${className}` : 'stats-ladder'} {...rest}>
      {group.rungs.map((rung) => (
        <div key={rung.at} className="stats-ladder__rung">
          <span className="stats-ladder__at">{rung.label}</span>
          <div className="stats-ladder__tiles">
            {rung.rows.map((row) => (
              <Tile key={row.deck.deck_id} row={row} on={row === open} from={row.deck.deck_id === from} onTile={onTile} />
            ))}
          </div>
        </div>
      ))}
      {open && place ? <PeekCard row={open} left={place.left} top={place.top} pointer={place.pointer} /> : null}
    </div>
  );
}

interface TileProps {
  row: RankRow;
  /** Its card is open */
  on: boolean;
  from: boolean;
  onTile: (deckId: string) => void;
}

const Tile = memo(function Tile({ row, on, from, onTile }: TileProps) {
  const { deck } = row;
  const art = deck.commander_image_url;
  return (
    <button
      type="button"
      className="stats-tile"
      data-tile={deck.deck_id}
      data-mine={row.mine || undefined}
      data-on={on || from || undefined}
      aria-label={[deck.deck_name, deck.player_name, powerText(deck.power), row.lean ? `list Bracket ${deck.bracket}` : null].filter(Boolean).join(', ')}
      aria-expanded={on}
      onClick={() => onTile(deck.deck_id)}
      style={art ? { backgroundImage: `url("${art.replace(/"/g, '%22')}")` } : undefined}
    >
      {row.lean ? <i className="stats-sash" data-lean={row.lean} aria-hidden="true" /> : null}
      <b data-theme={row.mine ? undefined : 'night'}>{powerText(deck.power)}</b>
    </button>
  );
});

/** A tile's card: name, player, power, rank and its move since the last game night; it opens the deck. */
function PeekCard({ row, left, top, pointer }: { row: RankRow; left: number; top: number; pointer: number }) {
  const { deck } = row;
  return (
    <Link
      className="stats-peek"
      to={routes.deck(deck.deck_id, 'power')}
      style={{ left, top }}
      aria-label={[deck.deck_name, deck.player_name, powerText(deck.power), rankText(row.rank), row.move ? `${row.move.up ? 'Up' : 'Down'} ${row.move.text}` : null]
        .filter(Boolean)
        .join(', ')}
    >
      <ArtThumb src={deck.commander_image_url} width={36} className="stats-peek__art" />
      <span className="stats-peek__name">
        <b>{deck.deck_name}</b>
        <small>{deck.player_name}</small>
      </span>
      <span className="stats-peek__value">
        <b>{powerText(deck.power)}</b>
        <small>
          {rankText(row.rank)}
          {row.move ? <PowerMoveMark move={row.move} /> : null}
        </small>
      </span>
      <Icon name="next" size={16} className="stats-peek__next" />
      <u className="stats-peek__pointer" style={{ left: pointer }} />
    </Link>
  );
}
