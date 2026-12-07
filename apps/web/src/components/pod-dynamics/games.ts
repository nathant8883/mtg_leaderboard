import type { Match } from '@podpal/core';

import { matchApi } from '../../services/api';

const PAGE = 200;

/** The pod's games, newest first, as far back as `start` (a `YYYY-MM-DD` day) or all of them. */
export async function podGamesSince(start?: string | null): Promise<Match[]> {
  const games: Match[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = await matchApi.getAll(PAGE, skip);
    games.push(...page);
    if (page.length < PAGE) break;
    // Newest first: once a page reaches back past the first day there is nothing more to want
    if (start && page[page.length - 1].match_date < start) break;
  }
  return games;
}
