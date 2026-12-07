import type { StoryStep } from '@podpal/core';
import type { HTMLAttributes, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import { FillImage } from './internal/art';
import { storyItemProps } from './fromCore';
import { cx } from './internal/cx';
import { useImage } from './internal/useImage';

export type StoryProps = HTMLAttributes<HTMLOListElement>;

/** "How it went": a game as steps down a line. Put `StoryItem`s inside. */
export function Story({ className, ...rest }: StoryProps) {
  return <ol className={cx('pp-story', className)} {...rest} />;
}

export interface StoryItemProps extends Omit<HTMLAttributes<HTMLLIElement>, 'title'> {
  /** A glyph in the node, when the step has no art: the die for who went first. */
  icon?: IconName;
  /** Commander art in the node. */
  art?: string | null;
  /** The player is out: their art goes grey. */
  out?: boolean;
  /** The winner: an accent ring, an accent title. */
  win?: boolean;
  /** Who: "Owen", "Jess wins". */
  title: ReactNode;
  /** What happened: "Out to Jess", "Scooped". */
  detail?: ReactNode;
  /** A small glyph before the detail: swords for a knockout, the flag for a scoop. */
  detailIcon?: IconName;
  /** At the end of the line: "3rd". */
  tag?: ReactNode;
  /** A glyph at the end of the line instead of words: the winner's crown. */
  tagIcon?: IconName;
}

/** One step of a `Story`. */
export function StoryItem({ icon, art, out, win, title, detail, detailIcon, tag, tagIcon, className, ...rest }: StoryItemProps) {
  const image = useImage(art);
  return (
    <li className={cx('pp-story__step', win && 'pp-story__step--win', className)} {...rest}>
      <span className={cx('pp-story__node', out && 'pp-story__node--out', win && 'pp-story__node--win')} aria-hidden="true">
        {image.shown && art ? <FillImage src={art} onError={image.onError} /> : icon ? <Icon name={icon} size={20} /> : null}
      </span>
      <span className="pp-story__what">
        <b className="pp-story__title">{title}</b>
        {detail != null ? (
          <span className="pp-story__detail">
            {detailIcon ? <Icon name={detailIcon} size={13} /> : null}
            {detail}
          </span>
        ) : null}
      </span>
      {tag != null || tagIcon ? <span className="pp-story__tag">{tagIcon ? <Icon name={tagIcon} size={16} /> : tag}</span> : null}
    </li>
  );
}

export interface GameStoryProps extends Omit<StoryProps, 'children'> {
  /** The steps `buildStory(match)` returns. */
  steps: readonly StoryStep[];
}

/** A whole `Story` from the steps `buildStory` gives for a match. */
export function GameStory({ steps, ...rest }: GameStoryProps) {
  return (
    <Story {...rest}>
      {steps.map((step, index) => (
        <StoryItem key={`${step.kind}-${step.player.id}-${index}`} {...storyItemProps(step)} />
      ))}
    </Story>
  );
}
