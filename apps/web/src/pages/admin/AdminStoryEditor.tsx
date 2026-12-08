import {
  draftStory,
  moveDraftFinish,
  ordinal,
  setDraftFirst,
  setDraftOut,
  type DraftStoryRow,
  type GameDraft,
} from '@podpal/core';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { ArtThumb, Chip, Icon } from '../../ui';

interface Drag {
  /** Index in the finish order of the row being dragged */
  from: number;
  /** Where it would land */
  to: number;
  /** How far the pointer has moved, px */
  dy: number;
  startY: number;
  /** The rows' boxes when the drag began */
  tops: number[];
  heights: number[];
  pointer: number;
}

export interface AdminStoryEditorProps {
  draft: GameDraft;
  onChange: (draft: GameDraft) => void;
}

/**
 * "How it went", to edit: who went first; then everyone in the order they went out, each with
 * who knocked them out or Scooped; the last one standing wins, with Alt win. Rows are dragged
 * into order by their grip (mouse or touch), or moved with the arrow keys on it.
 */
export function AdminStoryEditor({ draft, onChange }: AdminStoryEditorProps) {
  const rows = draftStory(draft);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const gripRefs = useRef(new Map<string, HTMLButtonElement>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  // After a keyboard move the grip keeps the focus
  useEffect(() => {
    if (!focusId) return;
    gripRefs.current.get(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  const indexOf = (row: DraftStoryRow) => draft.finish.indexOf(row.seat.player_id);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= draft.finish.length || from === to) return;
    onChange(moveDraftFinish(draft, from, to));
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, from: number) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const boxes = draft.finish.map((id) => rowRefs.current.get(id)?.getBoundingClientRect());
    setDrag({
      from,
      to: from,
      dy: 0,
      startY: event.clientY,
      tops: boxes.map((box) => box?.top ?? 0),
      heights: boxes.map((box) => box?.height ?? 0),
      pointer: event.pointerId,
    });
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dy = event.clientY - drag.startY;
    const middle = drag.tops[drag.from] + drag.heights[drag.from] / 2 + dy;
    let to = 0;
    drag.tops.forEach((top, index) => {
      if (index !== drag.from && top + drag.heights[index] / 2 < middle) to += 1;
    });
    setDrag({ ...drag, dy, to });
  };

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { from, to } = drag;
    setDrag(null);
    move(from, to);
  };

  /** How far a row other than the dragged one steps aside. */
  const shift = (index: number): number => {
    if (!drag || index === drag.from) return 0;
    const size = drag.heights[drag.from];
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return -size;
    if (drag.to < drag.from && index >= drag.to && index < drag.from) return size;
    return 0;
  };

  const keyMove = (event: KeyboardEvent<HTMLButtonElement>, index: number, id: string) => {
    const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    const to = index + by;
    if (to < 0 || to >= draft.finish.length) return;
    move(index, to);
    setFocusId(id);
  };

  return (
    <ol className="admin-story">
      <li className="admin-story__step">
        <span className="admin-story__nograb" />
        <span className="admin-story__node" aria-hidden="true">
          <Icon name="dice" size={20} />
        </span>
        <div className="admin-story__what">
          <b className="admin-story__title">Went first</b>
          <div className="admin-story__picks" role="group" aria-label="Went first">
            {draft.seats.map((seat) => {
              const on = draft.first_player_id === seat.player_id;
              return (
                <Chip key={seat.player_id} variant={on ? 'accent' : 'default'} aria-pressed={on} onClick={() => onChange(setDraftFirst(draft, seat.player_id))}>
                  {seat.player_name}
                </Chip>
              );
            })}
          </div>
        </div>
      </li>

      {rows.map((row) => {
        const id = row.seat.player_id;
        const index = indexOf(row);
        const dragging = drag?.from === index;
        const offset = dragging ? drag.dy : shift(index);
        return (
          <li
            key={id}
            ref={(node) => {
              if (node) rowRefs.current.set(id, node);
              else rowRefs.current.delete(id);
            }}
            className={[
              'admin-story__step',
              row.isWinner && 'admin-story__step--win',
              dragging && 'admin-story__step--drag',
              drag && !dragging && 'admin-story__step--moving',
            ]
              .filter(Boolean)
              .join(' ')}
            style={offset ? { transform: `translateY(${offset}px)` } : undefined}
          >
            <button
              type="button"
              ref={(node) => {
                if (node) gripRefs.current.set(id, node);
                else gripRefs.current.delete(id);
              }}
              className="admin-story__grip"
              aria-label={`Move ${row.seat.player_name}`}
              onPointerDown={(event) => startDrag(event, index)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(event) => keyMove(event, index, id)}
            >
              <span className="admin-story__lines" aria-hidden="true" />
            </button>
            <ArtThumb
              src={row.seat.commander_image_url}
              className={row.isWinner ? 'admin-story__node admin-story__node--win' : 'admin-story__node admin-story__node--out'}
              aria-hidden="true"
            />
            <div className="admin-story__what">
              <b className="admin-story__title">
                <span className="admin-story__name">{row.isWinner ? `${row.seat.player_name} wins` : row.seat.player_name}</span>
                {row.place != null ? <span className="admin-story__tag">{ordinal(row.place)}</span> : null}
              </b>
              <div className="admin-story__picks" role="group" aria-label={row.isWinner ? `How ${row.seat.player_name} won` : `How ${row.seat.player_name} went out`}>
                {row.isWinner ? (
                  <Chip icon="bolt" variant={draft.alt_win ? 'accent' : 'default'} aria-pressed={draft.alt_win} onClick={() => onChange({ ...draft, alt_win: !draft.alt_win })}>
                    Alt win
                  </Chip>
                ) : (
                  <>
                    {row.others.map((other) => {
                      const on = row.out?.type === 'kill' && row.out.by === other.player_id;
                      return (
                        <Chip
                          key={other.player_id}
                          icon="swords"
                          variant={on ? 'accent' : 'default'}
                          aria-pressed={on}
                          onClick={() => onChange(setDraftOut(draft, id, { type: 'kill', by: other.player_id }))}
                        >
                          {other.player_name}
                        </Chip>
                      );
                    })}
                    <Chip
                      icon="flag"
                      variant={row.out?.type === 'scoop' ? 'accent' : 'default'}
                      aria-pressed={row.out?.type === 'scoop'}
                      onClick={() => onChange(setDraftOut(draft, id, { type: 'scoop' }))}
                    >
                      Scooped
                    </Chip>
                  </>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
