import {
  sceneDealLayout,
  sceneDealPlan,
  sceneOpenFrame,
  sceneOpenTimes,
  sceneSubline,
  type SceneDeckFallback,
  type SceneKind,
} from '@podpal/core';
import { useMemo, useRef } from 'react';

import type { TournamentEvent } from '../../services/api';
import { Button, useReducedMotion } from '../../ui';
import { placeCard, placeDots, placeFade, placeHead, useRefList, useSceneClock, useSceneStage } from './sceneClock';
import { SceneCardView, SceneDotsView, SceneHeadView, ScenePodsView, SceneScreen } from './SceneParts';

interface EventDealSceneProps {
  event: TournamentEvent;
  kind: SceneKind;
  /** The organiser's phone: the deal ends on Start round 1, which closes it */
  onStart?: () => void;
  /** Called once the deal has played and held */
  onComplete?: () => void;
  /** Decks to show for players who have not brought one to the event yet */
  fallback?: SceneDeckFallback;
}

/** The event starts: its name, then the players' cards shuffled, dealt into round one's pods and turned over. */
export function EventDealScene({ event, kind, onStart, onComplete, fallback }: EventDealSceneProps) {
  const reduced = useReducedMotion();
  const { stage, left, top, scale } = useSceneStage(kind);
  const plan = useMemo(() => sceneDealPlan(event, 1, fallback), [event, fallback]);
  const layout = useMemo(() => sceneDealLayout(stage, plan.podSizes, event.name, event.round_count), [stage, plan, event.name, event.round_count]);
  const length = sceneOpenTimes(plan).length;

  const head = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const sub = useRef<HTMLDivElement>(null);
  const rule = useRef<HTMLElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const go = useRef<HTMLDivElement>(null);
  const [pods, podAt] = useRefList<HTMLDivElement>();
  const [cards, cardAt] = useRefList<HTMLDivElement>();

  useSceneClock(
    (t) => {
      const frame = sceneOpenFrame(t, plan, layout, reduced);
      placeHead({ head: head.current, name: name.current, sub: sub.current, rule: rule.current }, frame.head);
      placeDots(dots.current, frame.dots);
      frame.pods.forEach((pod, index) => placeFade(pods.current[index], pod));
      frame.cards.forEach((card, index) => placeCard(cards.current[index], card));
      placeFade(go.current, frame.go);
    },
    length,
    onComplete,
  );

  return (
    <SceneScreen kind={kind} width={stage.width} height={stage.height} left={left} top={top} scale={scale} label={event.name}>
      <SceneHeadView name={event.name} sub={sceneSubline(event.players.length, event.round_count)} layout={layout.head} refs={{ head, name, sub, rule }} />
      <SceneDotsView rounds={event.round_count} layout={layout.dots} ref={dots} />
      <ScenePodsView layout={layout} names={plan.podNames} refs={podAt} />
      {plan.cards.map((card, index) => (
        <SceneCardView key={card.player_id} ref={cardAt(index)} card={card} seed={index + 1} />
      ))}
      {onStart && layout.go ? (
        <div ref={go} className="games-scene-go" style={{ left: layout.go.x, top: layout.go.y, width: layout.go.w }}>
          <Button block onClick={onStart}>
            Start round 1
          </Button>
        </div>
      ) : null}
    </SceneScreen>
  );
}
