import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import { IconButton } from './Button';
import { FillImage } from './internal/art';
import { cx } from './internal/cx';
import { useImage } from './internal/useImage';

export interface ArtThumbProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Commander art. A plain block stands in when it is missing or fails to load. */
  src?: string | null;
  /** In px. Default 44. */
  width?: number;
  /** In px. Default: the width. */
  height?: number;
}

/** A small square of commander art, for rows. */
export function ArtThumb({ src, width, height, className, style, ...rest }: ArtThumbProps) {
  const image = useImage(src);
  const sized: CSSProperties | undefined =
    width != null || height != null ? { ...style, width: width ?? 44, height: height ?? width ?? 44 } : style;
  return (
    <span className={cx('pp-art-thumb', className)} style={sized} aria-hidden="true" {...rest}>
      {image.shown && src ? <FillImage src={src} onError={image.onError} /> : null}
    </span>
  );
}

export interface ArtHeroProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /**
   * Commander art, full bleed under a scrim that fades into the page; or several, side by side in
   * slices of the same width (a night's winners). A missing one leaves its slice plain.
   */
  art?: string | null | readonly (string | null | undefined)[];
  /** In px. Default 230. */
  height?: number;
  /** Shows a back button that calls this. */
  onBack?: () => void;
  /** Shows a back button that goes to this route. */
  backTo?: string;
  /** Buttons at the top right: `IconButton`s with `variant="scrim"`. */
  actions?: ReactNode;
  /** Above the title: a crown, a length. */
  kicker?: ReactNode;
  /** The page's h1. */
  title?: ReactNode;
  /** Under the title. */
  sub?: ReactNode;
  /** Stretches past the page gutter to the screen edges. Default true. */
  bleed?: boolean;
  /** Holds the whole picture back evenly, for a player's page where it sits behind a face and a name. */
  veiled?: boolean;
  /** More content in the title block, under the sub line. */
  children?: ReactNode;
}

/** The head of a deck, game or player page: art, back and action buttons, and a title block. */
export function ArtHero({ art, height, onBack, backTo, actions, kicker, title, sub, bleed = true, veiled, className, style, children, ...rest }: ArtHeroProps) {
  const hasBack = onBack != null || backTo != null;
  return (
    <header className={cx('pp-hero', bleed && 'pp-hero--bleed', veiled && 'pp-hero--veiled', className)} style={height != null ? { ...style, height } : style} {...rest}>
      {Array.isArray(art) ? (
        <div className="pp-hero__art pp-hero__art--strip">
          {art.map((src, index) => (
            <HeroSlice key={index} src={src} />
          ))}
        </div>
      ) : (
        <HeroArt src={art as string | null | undefined} />
      )}
      {hasBack || actions ? (
        <div className="pp-hero__nav">
          {hasBack ? <IconButton icon="back" label="Back" variant="scrim" to={backTo} onClick={onBack} /> : null}
          {actions ? <div className="pp-hero__actions">{actions}</div> : null}
        </div>
      ) : null}
      {kicker != null || title != null || sub != null || children ? (
        <div className="pp-hero__over">
          {kicker != null ? <div className="pp-hero__kicker">{kicker}</div> : null}
          {title != null ? <h1 className="pp-hero__title">{title}</h1> : null}
          {sub != null ? <div className="pp-hero__sub">{sub}</div> : null}
          {children}
        </div>
      ) : null}
    </header>
  );
}

function HeroArt({ src }: { src: string | null | undefined }) {
  const image = useImage(src);
  return <div className="pp-hero__art">{image.shown && src ? <FillImage src={src} onError={image.onError} /> : null}</div>;
}

function HeroSlice({ src }: { src: string | null | undefined }) {
  const image = useImage(src);
  return <span className="pp-hero__slice">{image.shown && src ? <FillImage src={src} onError={image.onError} /> : null}</span>;
}
