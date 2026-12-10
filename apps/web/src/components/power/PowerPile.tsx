import { PILE_STEP, pileDropDelay, powerPile, type PowerRankedDeck } from '@podpal/core';
import { useLayoutEffect, useState } from 'react';

import { BracketBand } from '../../ui';

interface PowerPileProps {
  /** Every deck the rankings hold. */
  decks: readonly PowerRankedDeck[];
  viewerId: string | null;
  /** Mine: the rest of the pod stays on the map, greyed. */
  mineOnly: boolean;
  /** Where a recent precon sits. */
  mark?: number | null;
  /** Drop the pins in: the page has just opened. */
  drop: boolean;
}

/** The pod map: every deck as its commander's art, piled on the bracket band where its power sits. */
export function PowerPile({ decks, viewerId, mineOnly, mark = null, drop }: PowerPileProps) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!node) return;
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  const pile = powerPile(decks, width);
  const byId = new Map(decks.map((deck) => [deck.deck_id, deck]));
  return (
    <BracketBand mark={mark} className="stats-pile">
      <div ref={setNode} className="stats-pile__pins" style={{ height: width > 0 ? pile.height : PILE_STEP }}>
        {width > 0
          ? pile.spots.map((spot) => {
              const deck = byId.get(spot.deck_id)!;
              const mine = viewerId != null && deck.player_id === viewerId;
              const art = deck.commander_image_url;
              return (
                <i
                  key={spot.deck_id}
                  className="stats-pile__pin"
                  data-mine={mine || undefined}
                  data-dim={(mineOnly && !mine) || undefined}
                  data-drop={drop || undefined}
                  style={{
                    left: spot.left,
                    bottom: spot.level * PILE_STEP,
                    backgroundImage: art ? `url("${art.replace(/"/g, '%22')}")` : undefined,
                    animationDelay: drop ? `${pileDropDelay(spot)}ms` : undefined,
                  }}
                />
              );
            })
          : null}
      </div>
    </BracketBand>
  );
}
