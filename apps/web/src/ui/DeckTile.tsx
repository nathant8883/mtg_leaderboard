import { bracketTag, identityColors, initial, powerText } from '@podpal/core';
import type { HTMLAttributes, ReactNode } from 'react';

import { PlaceChip } from './Chip';
import { Icon } from './Icon';
import { FillImage } from './internal/art';
import { cx } from './internal/cx';
import { useImage } from './internal/useImage';
import { Pressable, type PressTarget } from './internal/Pressable';
import type { ManaColors } from './helpers';
import { IdentityBar } from './Mana';

export interface DeckTileProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick'> {
  /** The deck's name. */
  name: string;
  /** Under the name: the commander on your own decks, the owner on the pod's. */
  sub?: ReactNode;
  /** Commander art. Without it the deck's colours stand in, with an initial. */
  art?: string | null;
  /** The deck's colours, for the bar along the bottom and the no-art state. */
  colors?: ManaColors;
  /** The commander's name: its initial is the no-art letter. Default: the deck's name. */
  commander?: string | null;
  /** Win rate as a percentage, 0 to 100. Null shows a dash; left out with a record given, the record is the figure. */
  winRate?: number | null;
  /** Wins, for the record. */
  wins?: number | null;
  /** Losses, for the record. */
  losses?: number | null;
  /** The deck's place on a leaderboard: a gem and number on the art. */
  place?: number | null;
  /** The deck has its list loaded: a "listed" chip on the art. */
  listed?: boolean;
  /** The list's bracket, 1 to 5, shown in the chip as B3. Implies `listed`. */
  bracket?: number | null;
  /** The deck's power, 1 to 10, shown in the chip with a bolt in place of the list and bracket. */
  power?: number | null;
  /** The larger name of the profile grid. */
  large?: boolean;
  /**
   * The deck is switched off: drawn faded and grey with this word on the art ("Disabled").
   * It can still be pressed; `disabled` is what stops that.
   */
  off?: ReactNode;
  /**
   * A small button of its own on the art's top-left corner (the owner's Edit). It sits beside
   * the tile rather than inside it, so pressing it does not press the tile.
   */
  corner?: ReactNode;
}

function percent(rate: number | null | undefined): string {
  return rate == null || !Number.isFinite(rate) ? '—' : `${Math.round(rate)}%`;
}

/** A deck as a card: 63:88 with card corners, its art under a scrim, its record and its colours. */
export function DeckTile({ name, sub, art, colors, commander, winRate, wins, losses, place, listed, bracket, power, large, off, corner, className, ...rest }: DeckTileProps) {
  const image = useImage(art);
  const hasRecord = wins != null || losses != null;
  const tag = bracketTag(bracket);
  const showListed = listed || bracket != null;
  const isOff = off != null && off !== false;

  const face = (
    <>
      {image.shown && art ? (
        <span className="pp-tile__art">
          <FillImage src={art} onError={image.onError} />
        </span>
      ) : (
        <>
          <span className="pp-tile__fallback" aria-hidden="true">
            {identityColors(colors).map((color) => (
              <i key={color} className={`pp-mana-${color.toLowerCase()}`} />
            ))}
          </span>
          <span className="pp-tile__mono" data-theme="night" aria-hidden="true">
            {initial(commander || name)}
          </span>
        </>
      )}
      <span className="pp-tile__scrim" />
      {place != null ? <PlaceChip place={place} className="pp-tile__place" /> : null}
      {power != null ? (
        <span className="pp-tile__listed" data-theme="night">
          <Icon name="bolt" size={12} title="Power" />
          {powerText(power)}
        </span>
      ) : showListed ? (
        <span className="pp-tile__listed" data-theme="night">
          <Icon name="list" size={12} title={tag ? 'Bracket' : 'List'} />
          {tag || null}
        </span>
      ) : null}
      <span className="pp-tile__meta" data-theme="night">
        <span className="pp-tile__name">{name}</span>
        {sub != null ? <span className="pp-tile__sub">{sub}</span> : null}
        <span className="pp-tile__rec">
          {winRate === undefined && hasRecord ? (
            <span className="pp-tile__rate">
              {wins ?? 0}
              {'–'}
              {losses ?? 0}
              <span className="pp-sr"> record</span>
            </span>
          ) : (
            <span className="pp-tile__rate">
              {percent(winRate)}
              <span className="pp-sr"> win rate</span>
            </span>
          )}
          {hasRecord && winRate !== undefined ? (
            <span>
              {wins ?? 0}
              {'–'}
              {losses ?? 0}
              <span className="pp-sr"> record</span>
            </span>
          ) : null}
        </span>
      </span>
      <IdentityBar colors={colors} flush className="pp-tile__identity" />
    </>
  );

  const tile = (
    <Pressable as="article" className={cx('pp-tile', large && 'pp-tile--l', isOff && 'pp-tile--off', corner == null && className)} {...rest}>
      {isOff ? (
        <>
          {/* The whole face fades as one; the word on it does not */}
          <span className="pp-tile__fade">{face}</span>
          <span className="pp-chip pp-tile__off">{off}</span>
        </>
      ) : (
        face
      )}
    </Pressable>
  );
  if (corner == null) return tile;
  return (
    <div className={cx('pp-tile-wrap', className)}>
      {tile}
      <span className="pp-tile__corner">{corner}</span>
    </div>
  );
}

export interface AddDeckTileProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick'> {
  /** The tile's words. Default "Add deck". */
  children?: ReactNode;
  /** A slim full-width bar above the decks, in place of a tile among them. */
  bar?: boolean;
}

/** An outlined card that adds a deck, or with `bar` a slim outlined row above the decks. */
export function AddDeckTile({ className, children = 'Add deck', bar = false, ...rest }: AddDeckTileProps) {
  return (
    <Pressable as="button" className={cx('pp-tile', 'pp-tile--add', bar && 'pp-tile--add-bar', className)} {...rest}>
      <Icon name="plus" size={bar ? 20 : 28} />
      {children}
    </Pressable>
  );
}

export interface CardFaceProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'children'> {
  /** The card's picture. */
  src?: string | null;
  /** The card's name: read by screen readers, and written on the tile when there is no picture. */
  name: string;
}

/** A card's own face in card proportions and corners, for lists of cards. */
export function CardFace({ src, name, className, ...rest }: CardFaceProps) {
  const image = useImage(src);
  return (
    <Pressable className={cx('pp-card', className)} {...rest}>
      {image.shown && src ? <FillImage src={src} alt={name} onError={image.onError} /> : <span className="pp-card__name">{name}</span>}
    </Pressable>
  );
}

export type DeckGridProps = HTMLAttributes<HTMLDivElement>;

/** Deck tiles two to a row. */
export function DeckGrid({ className, ...rest }: DeckGridProps) {
  return <div className={cx('pp-tiles', className)} {...rest} />;
}

export interface RailProps extends HTMLAttributes<HTMLDivElement> {
  /** Stretches past the page gutter so tiles slide off the screen edge. Default true. */
  bleed?: boolean;
}

/** Deck tiles in one row that scrolls sideways, each 148 wide. */
export function DeckRail({ bleed = true, className, ...rest }: RailProps) {
  return <div className={cx('pp-rail', 'pp-rail--tiles', bleed && 'pp-rail--bleed', className)} {...rest} />;
}
