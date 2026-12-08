import { nightForHome } from '@podpal/core';

import type { GameNight } from '../../services/api';
import { Section } from '../../ui';
import { NightCard } from './NightCard';

export interface HomeNightProps {
  nights: readonly GameNight[] | null;
  meId?: string | null;
  className?: string;
}

/** Home's card for the live game night, or the next one. Nothing when none is coming. */
export function HomeNight({ nights, meId, className }: HomeNightProps) {
  const night = nights ? nightForHome(nights) : null;
  if (!night) return null;
  return (
    <Section className={className} title="Game night">
      <NightCard night={night} myId={meId} className="mt-0" />
    </Section>
  );
}
