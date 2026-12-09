import type { SceneDeckFallback } from '@podpal/core';

import type { TournamentEvent } from '../../services/api';
import { EventChampionScene } from './EventChampionScene';
import { EventDealScene } from './EventDealScene';
import { EventReseedScene } from './EventReseedScene';
import { useViewport } from './sceneClock';

interface TVEventSceneProps {
  event: TournamentEvent;
  /** The event started, a round was seeded, or the event ended */
  scene: 'deal' | 'reseed' | 'champion';
  onComplete: () => void;
  fallback?: SceneDeckFallback;
}

/**
 * The live view's scene for a change in the event, over the whole screen. Drawn for the TV, or for
 * a phone when the live view is open on one held upright.
 */
export function TVEventScene({ event, scene, onComplete, fallback }: TVEventSceneProps) {
  const { width, height } = useViewport();
  const kind = width >= height ? 'tv' : 'phone';
  if (scene === 'champion') return <EventChampionScene event={event} kind={kind} onComplete={onComplete} fallback={fallback} />;
  if (scene === 'reseed') return <EventReseedScene event={event} kind={kind} onComplete={onComplete} fallback={fallback} />;
  return <EventDealScene event={event} kind={kind} onComplete={onComplete} fallback={fallback} />;
}
