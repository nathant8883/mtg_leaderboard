import { finishedForHome, nightForHome } from '@podpal/core';

import type { GameNight } from '../../services/api';
import { Section } from '../../ui';
import { NightCard } from './NightCard';

export interface HomeNightProps {
  nights: readonly GameNight[] | null;
  meId?: string | null;
  className?: string;
}

/** Home's cards for the live game night, or the next one, and for one just finished, through the day after. */
export function HomeNight({ nights, meId, className }: HomeNightProps) {
  const night = nights ? nightForHome(nights) : null;
  const finished = nights ? finishedForHome(nights) : null;
  if (!night && !finished) return null;
  return (
    <Section className={className} title="Game night">
      {night ? <NightCard night={night} myId={meId} className="mt-0" /> : null}
      {finished ? <NightCard night={finished} myId={meId} className={night ? undefined : 'mt-0'} /> : null}
    </Section>
  );
}
