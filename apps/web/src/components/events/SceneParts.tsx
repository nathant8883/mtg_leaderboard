import type { SceneCard, SceneDealLayout, SceneDotsLayout, SceneHeadLayout, SceneKind } from '@podpal/core';
import type { CSSProperties, ReactNode, Ref } from 'react';

import { Knot } from '../../ui';
import { EventArt } from './EventArt';

/*
 * The pieces of the event's scenes: the stage, the event's name, the round dots, the pods and the
 * players' cards. They are drawn once; sceneClock writes each frame onto them. Their styles are the
 * games-scene- classes in styles/games.css.
 */

interface SceneScreenProps {
  kind: SceneKind;
  /** The stage's own size, and where it sits on the screen at what scale */
  width: number;
  height: number;
  left: number;
  top: number;
  scale: number;
  label: string;
  children: ReactNode;
}

/** The whole screen, and the stage on it */
export function SceneScreen({ kind, width, height, left, top, scale, label, children }: SceneScreenProps) {
  return (
    <div className="games-scene-screen" role="status" aria-label={label}>
      <div
        className={kind === 'tv' ? 'games-scene games-scene--tv' : 'games-scene games-scene--phone'}
        style={{ width, height, left, top, transform: scale === 1 ? undefined : `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}

export type SceneRing = 'mythic' | 'rare' | 'uncommon';

interface SceneCardViewProps {
  card: SceneCard;
  /** Their seed, on the corner of the art */
  seed?: number;
  /** The ring the card wears once it is face up on the podium */
  ring?: SceneRing;
  ref?: Ref<HTMLDivElement>;
}

/** A player's card: their commander's art, their name and deck on the plate; the back, the knot. */
export function SceneCardView({ card, seed, ring, ref }: SceneCardViewProps) {
  return (
    <div ref={ref} className="games-scene-card" data-ring={ring}>
      <div className="games-scene-card__flip">
        <div className="games-scene-card__face games-scene-card__front">
          <div className="games-scene-card__art">
            <EventArt src={card.art} className="games-scene-card__img" />
          </div>
          {seed !== undefined ? <b className="games-scene-card__seed">{seed}</b> : null}
          <div className="games-scene-card__plate">
            <b>{card.name}</b>
            {card.line ? <span>{card.line}</span> : null}
          </div>
        </div>
        <div className="games-scene-card__face games-scene-card__back">
          <span className="games-scene-card__coin">
            <Knot size={34} />
          </span>
        </div>
      </div>
    </div>
  );
}

interface SceneHeadViewProps {
  name: string;
  /** The line under the big name, as the event starts */
  sub?: string;
  layout: SceneHeadLayout;
  refs: {
    head: Ref<HTMLDivElement>;
    name: Ref<HTMLDivElement>;
    sub: Ref<HTMLDivElement>;
    rule: Ref<HTMLElement>;
  };
}

/** The event's name: big in the middle as it starts, then in the corner */
export function SceneHeadView({ name, sub, layout, refs }: SceneHeadViewProps) {
  return (
    <div ref={refs.head} className="games-scene-head">
      <div ref={refs.name} className="games-scene-head__name">
        {name}
      </div>
      {sub ? (
        <>
          <div ref={refs.sub} className="games-scene-head__sub" style={{ marginTop: layout.subGap, fontSize: layout.subSize }}>
            {sub}
          </div>
          <i ref={refs.rule} className="games-scene-head__rule" style={{ bottom: -layout.ruleGap }} />
        </>
      ) : null}
    </div>
  );
}

/** The rounds as dots, with the round's words beside them. The words are written by the frame. */
export function SceneDotsView({ rounds, layout, ref }: { rounds: number; layout: SceneDotsLayout; ref: Ref<HTMLDivElement> }) {
  const style = { right: layout.right, top: layout.top, gap: layout.gap, '--games-scene-dot': `${layout.dot}px`, fontSize: layout.labelSize } as CSSProperties;
  return (
    <div ref={ref} className="games-scene-dots" style={style}>
      {Array.from({ length: Math.max(1, rounds) }, (_, index) => (
        <i key={index} />
      ))}
      <span />
    </div>
  );
}

/** The pods' panels, each with its name over it */
export function ScenePodsView({ layout, names, refs }: { layout: SceneDealLayout; names: string[]; refs: (index: number) => Ref<HTMLDivElement> }) {
  return (
    <>
      {layout.pods.map((pod, index) => (
        <div
          key={index}
          ref={refs(index)}
          className="games-scene-pod"
          style={{ left: pod.box.x, top: pod.box.y, width: pod.box.w, height: pod.box.h }}
        >
          <span style={{ left: pod.label.x - pod.box.x, top: pod.label.y - pod.box.y, fontSize: layout.labelSize }}>{names[index]}</span>
        </div>
      ))}
    </>
  );
}
