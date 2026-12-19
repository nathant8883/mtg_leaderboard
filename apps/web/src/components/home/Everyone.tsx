import { everyoneBrackets, everyoneColourMix, everyoneColourRows, everyoneFigures, everyoneTiles } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import { usePod } from '../../contexts/PodContext';
import { routes } from '../../routes';
import { everyoneApi, type EveryoneResponse } from '../../services/api';
import { DeckRail, DeckTile, Figures, IconButton, LoadFailed, Loading, manaColorNames, ManaPips, Section } from '../../ui';
import { BarRow } from '../pod-dynamics/shared';
import { EveryoneHero, LearnCard } from './EveryoneHero';
import { StartPodSheet } from './StartPodSheet';
import { useEnterPod } from './useEnterPod';

/** A section of the page as the design spaces them: 22 above each title, 4 under what it heads. */
const PANEL = 'mt-[22px] pb-1';

/**
 * Home for a signed-in player with no pod: the hero (Start a pod, the invite code, any invites
 * waiting), How PodPal works, then what the whole of PodPal is playing. The tab bar is Everyone,
 * the disc and Me.
 */
export function Everyone() {
  const { userPods, pendingInvites } = usePod();
  const enterPod = useEnterPod();
  const [starting, setStarting] = useState(false);
  const query = useQuery({ queryKey: ['everyone'], queryFn: () => everyoneApi.get() });

  // In a pod already but with none current (a first invite accepted elsewhere): go into it
  const entered = useRef<string | null>(null);
  const first = userPods[0]?.id ?? null;
  useEffect(() => {
    if (!first || entered.current === first) return;
    entered.current = first;
    enterPod(first).catch((err) => console.error('Error entering pod:', err));
  }, [first, enterPod]);

  // The most played commanders' art, for the fan behind the wizard
  const art = useMemo(() => everyoneTiles(query.data).flatMap((tile) => (tile.imageUrl ? [tile.imageUrl] : [])), [query.data]);

  let body = null;
  if (query.isPending) body = <Loading className="mt-5 min-h-0 py-10" />;
  else if (query.isError && !query.data) body = <LoadFailed onRetry={() => void query.refetch()} className="mt-5" />;
  else if (query.data) body = <EveryoneStats data={query.data} />;

  return (
    <>
      <EveryoneHero art={art} invites={pendingInvites} onStart={() => setStarting(true)} />

      <LearnCard />

      <div className="home-evhead">
        <h2 className="home-evhead__title">Everyone</h2>
        <IconButton icon="sliders" label="Settings" to={routes.settings()} />
      </div>

      {body}

      <StartPodSheet open={starting} onClose={() => setStarting(false)} />
    </>
  );
}

/** What everyone plays: the figures, the most played commanders, the colours and the brackets. Each only with data. */
function EveryoneStats({ data }: { data: EveryoneResponse }) {
  const figures = everyoneFigures(data);
  const tiles = everyoneTiles(data);
  const colours = everyoneColourRows(data);
  const mix = everyoneColourMix(data);
  const brackets = everyoneBrackets(data);

  return (
    <>
      {figures.length > 0 ? <Figures className="mt-3.5" items={figures} /> : null}

      {tiles.length > 0 ? (
        <Section title="Most played" className={PANEL}>
          <DeckRail>
            {tiles.map((tile) => (
              <DeckTile
                key={`${tile.rank}-${tile.name}`}
                role="img"
                aria-label={`${tile.name}, win rate ${tile.winRate}`}
                name={tile.name}
                commander={tile.name}
                art={tile.imageUrl}
                colors={tile.colors}
                winRate={tile.percent}
                place={tile.rank}
              />
            ))}
          </DeckRail>
        </Section>
      ) : null}

      {colours.length > 0 ? (
        <Section title="Win rate by colour" className={PANEL}>
          {/* Every percent in full, as the design has them */}
          {colours.map((row) => (
            <BarRow
              key={row.color}
              wide
              best
              label={
                <>
                  <ManaPips colors={row.color} size={16} />
                  {row.name}
                </>
              }
              value={row.winRate}
              length={row.bar * 100}
              fill={`stats-mana-${row.color.toLowerCase()}`}
            />
          ))}
        </Section>
      ) : null}

      {mix.length > 0 ? (
        <Section title="Colour mix" className={PANEL}>
          <div className="stats-mix" role="img" aria-label={mix.map((segment) => `${manaColorNames(segment.color)} ${segment.percent}%`).join(', ')}>
            {mix.map((segment) => (
              <i key={segment.color} className={`stats-mana-${segment.color.toLowerCase()}`} style={{ flex: segment.share }} />
            ))}
          </div>
          <div className="home-mix" aria-hidden="true">
            {mix.map((segment) => (
              <span key={segment.color}>
                <ManaPips colors={segment.color} size={16} />
                {segment.percent}%
              </span>
            ))}
          </div>
        </Section>
      ) : null}

      {brackets.some((cell) => cell.lit) ? (
        <Section title="Brackets" className={PANEL}>
          <div role="img" aria-label={brackets.map((cell) => `Bracket ${cell.bracket} ${cell.text}`).join(', ')}>
            <div className="home-brackets">
              {brackets.map((cell) => (
                <span key={cell.bracket} className={cell.lit ? 'home-brackets__box home-brackets__box--lit' : 'home-brackets__box'}>
                  {/* Filled from the bottom with its share, the largest four fifths full */}
                  {cell.lit ? null : <i style={{ height: `${Math.round(cell.bar * 80)}%` }} />}
                  <span className="home-brackets__n">{cell.bracket}</span>
                </span>
              ))}
            </div>
            <div className="home-brackets home-brackets--values">
              {brackets.map((cell) => (
                <span key={cell.bracket}>{cell.text}</span>
              ))}
            </div>
          </div>
        </Section>
      ) : null}
    </>
  );
}
