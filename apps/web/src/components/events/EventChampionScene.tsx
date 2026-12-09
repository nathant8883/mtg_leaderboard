import {
  SCENE_CARD_HEIGHT,
  SCENE_CARD_WIDTH,
  SCENE_CHAMP_LENGTH,
  sceneChampFrame,
  sceneChampionPlan,
  sceneChampLayout,
  sceneDeckOf,
  sceneHead,
  type SceneDeckFallback,
  type SceneKind,
} from '@podpal/core';
import { useMemo, useRef } from 'react';

import type { TournamentEvent } from '../../services/api';
import { useReducedMotion } from '../../ui';
import { EventArt } from './EventArt';
import { placeCard, placeHead, useRefList, useSceneClock, useSceneStage } from './sceneClock';
import { SceneCardView, SceneHeadView, SceneScreen, type SceneRing } from './SceneParts';

interface EventChampionSceneProps {
  event: TournamentEvent;
  kind: SceneKind;
  onComplete?: () => void;
  fallback?: SceneDeckFallback;
}

const RINGS: SceneRing[] = ['mythic', 'rare', 'uncommon'];

/** The end: third, second, then the winner turned over, and the winner takes the screen over their commander's art. */
export function EventChampionScene({ event, kind, onComplete, fallback }: EventChampionSceneProps) {
  const reduced = useReducedMotion();
  const { stage, left, top, scale } = useSceneStage(kind);
  const plan = useMemo(() => sceneChampionPlan(event), [event]);
  const cards = useMemo(
    () => plan.podium.map((place) => ({ player_id: place.player_id, name: place.name, ...sceneDeckOf(event, place.player_id, fallback) })),
    [plan, event, fallback],
  );
  const champion = cards[0];
  const layout = useMemo(() => sceneChampLayout(stage, champion?.name ?? ''), [stage, champion?.name]);
  const head = useMemo(() => sceneHead(stage, event.name, event.round_count), [stage, event.name, event.round_count]);

  const headEl = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const [cardEls, cardAt] = useRefList<HTMLDivElement>();
  const [places, placeAt] = useRefList<HTMLDivElement>();
  const [lines, lineAt] = useRefList<HTMLDivElement>();

  useSceneClock(
    (t) => {
      const frame = sceneChampFrame(t, cards.length, layout, head, reduced);
      placeHead({ head: headEl.current, name: name.current, sub: null, rule: null }, frame.head);
      frame.podium.forEach((place, index) => {
        const el = cardEls.current[index];
        placeCard(el, place.card);
        el?.classList.toggle('games-scene-card--ringed', place.ringed);
        const label = places.current[index];
        if (label) label.style.opacity = String(place.place.opacity);
      });
      if (art.current) {
        art.current.style.opacity = String(frame.art.opacity);
        art.current.style.transform = `scale(${frame.art.scale})`;
      }
      frame.lines.forEach((line, index) => {
        const el = lines.current[index];
        if (!el) return;
        el.style.opacity = String(line.opacity);
        el.style.transform = `translateX(${line.x}px)`;
      });
    },
    SCENE_CHAMP_LENGTH,
    onComplete,
  );

  // Second on the left, first in the middle, third on the right
  const spotOf = [1, 0, 2];
  const text = layout.text;

  return (
    <SceneScreen kind={kind} width={stage.width} height={stage.height} left={left} top={top} scale={scale} label={event.name}>
      {champion?.art ? (
        <div ref={art} className={text.align === 'left' ? 'games-scene-art' : 'games-scene-art games-scene-art--under'}>
          <EventArt src={champion.art} className="games-scene-art__img" />
        </div>
      ) : null}

      <SceneHeadView name={event.name} layout={head} refs={{ head: headEl, name, sub: null, rule: null }} />

      {cards.map((card, index) => {
        const spot = layout.podium[spotOf[index]];
        const width = SCENE_CARD_WIDTH * layout.podiumScale;
        return (
          <div
            key={card.player_id}
            ref={placeAt(index)}
            className={`games-scene-place games-scene-place--${RINGS[index]}`}
            style={{
              left: spot.x - width / 2,
              top: spot.y + (SCENE_CARD_HEIGHT * layout.podiumScale) / 2 + layout.placeGap,
              width,
              fontSize: layout.placeSize,
            }}
          >
            {plan.podium[index].place}
          </div>
        );
      })}

      {cards.map((card, index) => (
        <SceneCardView key={card.player_id} ref={cardAt(index)} card={card} ring={RINGS[index]} />
      ))}

      {champion ? (
        <div
          className={text.align === 'left' ? 'games-scene-champ' : 'games-scene-champ games-scene-champ--centre'}
          style={{ left: text.x, top: text.y, width: text.maxWidth }}
        >
          <div ref={lineAt(0)} className="games-scene-champ__label" style={{ fontSize: text.label }}>
            Champion
          </div>
          <div ref={lineAt(1)} className="games-scene-champ__who" style={{ fontSize: text.who }}>
            {champion.name}
          </div>
          {champion.line ? (
            <div ref={lineAt(2)} className="games-scene-champ__line" style={{ fontSize: text.line }}>
              {champion.line}
            </div>
          ) : null}
          <div ref={lineAt(3)} className="games-scene-champ__stats" style={{ fontSize: text.stats }}>
            {plan.figures.map((figure) => (
              <span key={figure.word}>
                <b>{figure.value}</b> {figure.word}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </SceneScreen>
  );
}
