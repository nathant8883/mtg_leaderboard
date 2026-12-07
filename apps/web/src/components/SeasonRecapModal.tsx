import { ordinal, rarityForPlace, recapShareText } from '@podpal/core';
import confetti from 'canvas-confetti';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import type { SeasonRecap } from '../services/api';
import { ArtThumb, Button, Gem, IconButton, IconFigures, ManaPips, WinLossBar, showToast } from '../ui';

/** The tokens the confetti is cut from. */
const CONFETTI_TOKENS = ['--color-accent', '--color-rarity-mythic', '--color-rarity-rare', '--color-rarity-uncommon', '--color-text-primary'];

function fireConfetti(node: HTMLElement, big: boolean) {
  const style = getComputedStyle(node);
  const colors = CONFETTI_TOKENS.map((token) => style.getPropertyValue(token).trim()).filter((value) => /^#[0-9a-f]{6}$/i.test(value));
  const base = { colors: colors.length > 0 ? colors : undefined, zIndex: 1001, disableForReducedMotion: true };
  confetti({ ...base, particleCount: big ? 160 : 80, spread: 80, startVelocity: 45, origin: { y: 0.35 } });
  if (!big) return undefined;
  // Side cannons for a podium finish
  return window.setTimeout(() => {
    confetti({ ...base, particleCount: 70, angle: 60, spread: 60, origin: { x: 0, y: 0.6 } });
    confetti({ ...base, particleCount: 70, angle: 120, spread: 60, origin: { x: 1, y: 0.6 } });
  }, 350);
}

interface SeasonRecapModalProps {
  recap: SeasonRecap;
  onClose: () => void;
}

/**
 * A season's recap, over the whole screen: your top deck's art, where you placed, the season,
 * your figures, that deck, and Share. Its own page and the prompt after a season ends both draw it.
 * It stays dark in both themes, as everything on art does.
 */
function SeasonRecapModal({ recap, onClose }: SeasonRecapModalProps) {
  const root = useRef<HTMLDivElement>(null);
  const played = recap.games_played > 0;
  const podium = recap.rank != null && recap.rank <= 3;
  const celebrate = podium || recap.awards.length > 0;

  useEffect(() => {
    if (!played || !root.current) return;
    const cannons = fireConfetti(root.current, celebrate);
    return () => {
      window.clearTimeout(cannons);
      confetti.reset();
    };
  }, [played, celebrate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The recap takes the keyboard when it arrives and gives it back when it goes
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.current?.focus({ preventScroll: true });
    return () => {
      if (before && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  // The page behind does not scroll
  useEffect(() => {
    const { body } = document;
    const before = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = before;
    };
  }, []);

  const share = async () => {
    const text = recapShareText(recap);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: recap.season.label, text });
        return;
      } catch (err) {
        // Closed without sharing
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied');
    } catch {
      showToast('Could not share');
    }
  };

  const deck = recap.top_deck;
  const figures = [
    ...(recap.elo != null ? [{ key: 'elo', value: Math.round(recap.elo), word: 'Elo' }] : []),
    { key: 'wins', value: recap.wins, word: recap.wins === 1 ? 'win' : 'wins' },
    { key: 'games', value: recap.games_played, word: recap.games_played === 1 ? 'game' : 'games' },
  ];

  return createPortal(
    <div ref={root} className="me-recap" role="dialog" aria-modal="true" aria-label={`${recap.season.label} recap`} tabIndex={-1} data-theme="night">
      <div className="me-recap__art">{deck?.commander_image_url && <img src={deck.commander_image_url} alt="" decoding="async" draggable={false} />}</div>
      <IconButton className="me-recap__close" icon="close" label="Close" variant="scrim" onClick={onClose} />

      <div className="me-recap__body">
        {recap.rank != null ? (
          <p className="me-recap__place" aria-label={`${ordinal(recap.rank)} place`}>
            <b aria-hidden="true">{recap.rank}</b>
            <Gem rarity={rarityForPlace(recap.rank)} size={16} />
          </p>
        ) : (
          <p className="type-display-l">Unranked</p>
        )}
        <h2 className="mt-3.5 type-display-m text-text-secondary">{recap.season.label}</h2>
        {played && <WinLossBar wins={recap.wins} losses={recap.losses} className="mt-5 h-2.5" />}
        <IconFigures className="mt-3" items={figures} />
        {deck && (
          <div className="me-recap__deck">
            <ArtThumb src={deck.commander_image_url} />
            <span className="min-w-0 flex-1 truncate font-display text-[17px] leading-5 font-bold">{deck.deck_name}</span>
            {deck.colors.length > 0 && <ManaPips colors={deck.colors} />}
          </div>
        )}
        <Button block icon="share" className="mt-[18px]" onClick={share}>
          Share
        </Button>
      </div>
    </div>,
    document.body,
  );
}

export default SeasonRecapModal;
