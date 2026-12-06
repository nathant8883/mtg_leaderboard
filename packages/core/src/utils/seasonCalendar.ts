/**
 * The season calendar, as the backend defines it (app/services/seasons.py):
 * Season 1 is Q4 2026, every calendar quarter after it is the next season,
 * and everything before is the Founder's Season (season 0).
 */
const SEASON_1_YEAR = 2026;
const SEASON_1_QUARTER = 4;
const SEASON_1_INDEX = SEASON_1_YEAR * 4 + (SEASON_1_QUARTER - 1);

function quarterStart(index: number): string {
  const year = Math.floor(index / 4);
  const month = (index % 4) * 3 + 1;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

/** First day of a season as YYYY-MM-DD; null for the Founder's Season, which has no start */
export function seasonStartDate(season: number): string | null {
  return season >= 1 ? quarterStart(SEASON_1_INDEX + Math.floor(season) - 1) : null;
}

/** The day after a season's last day as YYYY-MM-DD: when the next season starts */
export function seasonEndExclusive(season: number): string {
  return quarterStart(SEASON_1_INDEX + Math.max(0, Math.floor(season)));
}
