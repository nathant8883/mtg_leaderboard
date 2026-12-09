import {
  eventPlayerPhoto,
  sceneBoardLayout,
  sceneDealLayout,
  sceneDealPlan,
  sceneDeckOf,
  sceneReseedFrame,
  sceneReseedTimes,
  sceneStandingsPlan,
  type SceneDeckFallback,
  type SceneKind,
} from '@podpal/core';
import { useMemo, useRef } from 'react';

import type { TournamentEvent } from '../../services/api';
import { Avatar, Icon, useReducedMotion } from '../../ui';
import { placeCard, placeDots, placeFade, placeHead, useRefList, useSceneClock, useSceneStage } from './sceneClock';
import { SceneCardView, SceneDotsView, SceneHeadView, ScenePodsView, SceneScreen } from './SceneParts';

interface EventReseedSceneProps {
  event: TournamentEvent;
  kind: SceneKind;
  onComplete?: () => void;
  fallback?: SceneDeckFallback;
}

/**
 * A round is over: the standings come up, the points count in, the rows move and the biggest
 * climber is marked; then the next round is dealt from them.
 */
export function EventReseedScene({ event, kind, onComplete, fallback }: EventReseedSceneProps) {
  const reduced = useReducedMotion();
  const { stage, left, top, scale } = useSceneStage(kind);
  const round = event.current_round;
  const draft = event.event_type === 'draft';
  const standings = useMemo(() => sceneStandingsPlan(event, round - 1), [event, round]);
  const plan = useMemo(() => sceneDealPlan(event, round, fallback), [event, round, fallback]);
  const layout = useMemo(() => sceneDealLayout(stage, plan.podSizes, event.name, event.round_count), [stage, plan, event.name, event.round_count]);
  const board = useMemo(() => sceneBoardLayout(stage, standings.rows.length), [stage, standings.rows.length]);
  const length = sceneReseedTimes(plan).length;
  const seedOf = (playerId: string) => {
    const row = standings.rows.find((candidate) => candidate.player_id === playerId);
    return row ? row.after + 1 : undefined;
  };
  const faceOf = (playerId: string) =>
    sceneDeckOf(event, playerId, fallback).art ?? eventPlayerPhoto(event.players.find((player) => player.player_id === playerId)?.avatar);

  const head = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const boardEl = useRef<HTMLDivElement>(null);
  const [rows, rowAt] = useRefList<HTMLDivElement>();
  const [pods, podAt] = useRefList<HTMLDivElement>();
  const [cards, cardAt] = useRefList<HTMLDivElement>();

  useSceneClock(
    (t) => {
      const frame = sceneReseedFrame(t, standings.rows, standings.climber, board, plan, layout, round, reduced);
      placeHead({ head: head.current, name: name.current, sub: null, rule: null }, frame.head);
      placeDots(dots.current, frame.dots);
      placeFade(boardEl.current, frame.board);
      frame.rows.forEach((row, index) => {
        const el = rows.current[index];
        if (!el) return;
        const data = standings.rows[index];
        el.style.transform = `translate(${row.x}px, ${row.y}px) scale(${board.scale})`;
        el.style.opacity = String(row.opacity);
        el.style.zIndex = row.climber ? '5' : '1';
        el.classList.toggle('games-scene-row--climber', row.climber);
        const rank = el.querySelector<HTMLElement>('.games-scene-row__rank');
        const points = el.querySelector<HTMLElement>('.games-scene-row__points');
        const moved = el.querySelector<HTMLElement>('.games-scene-row__moved');
        const shownPoints = draft ? (row.counted ? data.toScore : data.fromScore) : String(row.points);
        if (rank && rank.textContent !== String(row.rank)) rank.textContent = String(row.rank);
        if (points && points.textContent !== shownPoints) points.textContent = shownPoints;
        if (moved) moved.style.opacity = String(row.movedOpacity);
      });
      frame.pods.forEach((pod, index) => placeFade(pods.current[index], pod));
      frame.cards.forEach((card, index) => placeCard(cards.current[index], card));
    },
    length,
    onComplete,
  );

  return (
    <SceneScreen kind={kind} width={stage.width} height={stage.height} left={left} top={top} scale={scale} label={event.name}>
      <SceneHeadView name={event.name} layout={layout.head} refs={{ head, name, sub: null, rule: null }} />
      <SceneDotsView rounds={event.round_count} layout={layout.dots} ref={dots} />

      <div ref={boardEl} className="games-scene-board">
        <h3 style={{ left: board.title.x, top: board.title.y, fontSize: board.title.size }}>Standings</h3>
        {standings.rows.map((row, index) => (
          <div key={row.player_id} ref={rowAt(index)} className="games-scene-row" style={{ width: board.rowWidth, height: board.rowHeight }}>
            <b className="games-scene-row__rank" />
            <Avatar name={row.name} src={faceOf(row.player_id)} size={30} decorative />
            <span className="games-scene-row__name">{row.name}</span>
            {row.before !== row.after ? (
              <em className={`games-scene-row__moved ${row.before > row.after ? 'text-signal-gain' : 'text-signal-loss'}`}>
                <Icon name="chevron" size={14} className={row.before > row.after ? 'rotate-180' : undefined} />
                {Math.abs(row.before - row.after)}
              </em>
            ) : null}
            <b className="games-scene-row__points" />
          </div>
        ))}
      </div>

      <ScenePodsView layout={layout} names={plan.podNames} refs={podAt} />
      {plan.cards.map((card, index) => (
        <SceneCardView key={card.player_id} ref={cardAt(index)} card={card} seed={seedOf(card.player_id)} />
      ))}
    </SceneScreen>
  );
}
