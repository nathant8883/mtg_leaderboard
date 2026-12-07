import { matchesGetAllMatches, type MatchResponse } from '@podpal/api-client';
import { useQuery } from '@tanstack/react-query';

import { useSeason } from '@/features/stats/season';
import { useAuth } from '@/lib/auth/AuthProvider';

const PAGE = 200;

/** The pod's games, newest first, as far back as `start` (a `YYYY-MM-DD` day) or all of them. */
export async function podGamesSince(start?: string | null): Promise<MatchResponse[]> {
  const games: MatchResponse[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const { data: page } = await matchesGetAllMatches({ query: { limit: PAGE, skip }, throwOnError: true });
    games.push(...page);
    if (page.length < PAGE) break;
    // Newest first: once a page reaches back past the first day there is nothing more to want
    if (start && page[page.length - 1].match_date < start) break;
  }
  return games;
}

/** First key of every query this area asks for outside the generated ones, for pull to refresh. */
export const STATS_KEY = 'statsArea';

/** The pod's games over the chosen season, with the season's first and last day. */
export function useSeasonGames() {
  const { player } = useAuth();
  const { selected, selectedSeason } = useSeason();
  const start = selected === 'all' ? null : (selectedSeason?.start ?? null);
  const end = selected === 'all' ? null : (selectedSeason?.end ?? null);
  const games = useQuery({
    queryKey: [STATS_KEY, 'games', player?.current_pod_id ?? null, start],
    queryFn: () => podGamesSince(start),
  });
  return { games, start, end };
}
