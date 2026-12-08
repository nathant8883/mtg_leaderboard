import { describe, expect, it } from 'vitest';
import {
  getSeasonBadgeStyle,
  seasonBadgeRarity,
  seasonBadgeTitle,
  seasonName,
  seasonShelfName,
  seasonShortName,
  seasonTag,
  shortBadgeLabel,
  sortBadges,
  type SeasonBadgeRef,
} from '../src';

const badge = (award_type: SeasonBadgeRef['award_type'], placement: number, season = 1): SeasonBadgeRef => ({
  season,
  award_type,
  placement,
});

describe('season badges keep what web and mobile read today', () => {
  it('getSeasonBadgeStyle still gives label, emoji, colour and glow', () => {
    expect(getSeasonBadgeStyle(badge('player_placement', 1))).toEqual({
      label: 'Season Champion', emoji: '👑', color: '#FFD700', glow: 'rgba(255, 215, 0, 0.5)',
    });
    expect(getSeasonBadgeStyle(badge('player_placement', 2))).toMatchObject({ label: '2nd Place', emoji: '🥈', color: '#C0C0C0' });
    expect(getSeasonBadgeStyle(badge('player_placement', 3))).toMatchObject({ label: '3rd Place', emoji: '🥉', color: '#CD7F32' });
    expect(getSeasonBadgeStyle(badge('deck_placement', 1))).toMatchObject({ label: 'Top Deck', emoji: '🏆', color: '#FFD700' });
    expect(getSeasonBadgeStyle(badge('deck_placement', 2))).toMatchObject({ label: '2nd Deck', emoji: '🥈' });
    expect(getSeasonBadgeStyle(badge('peak_elo', 1))).toEqual({
      label: 'Peak Elo', emoji: '⚡', color: '#a78bfa', glow: 'rgba(167, 139, 250, 0.45)',
    });
  });

  it('season names, chip labels and sort order are unchanged', () => {
    expect([seasonName(0), seasonName(3)]).toEqual(["Founder's Season", 'Season 3']);
    expect([seasonShortName(0), seasonShortName(3)]).toEqual(['Founder', 'S3']);
    expect(shortBadgeLabel(badge('player_placement', 1, 1))).toBe('S1 #1');
    expect(shortBadgeLabel(badge('peak_elo', 1, 2))).toBe('S2 Peak');
    expect(shortBadgeLabel(badge('deck_placement', 2, 0))).toBe('Founder #2');
    const sorted = sortBadges([
      badge('peak_elo', 1, 2), badge('player_placement', 3, 2), badge('player_placement', 1, 1), badge('deck_placement', 1, 2),
    ]);
    expect(sorted.map((b) => `${b.award_type}:${b.placement}:${b.season}`)).toEqual([
      'deck_placement:1:2', 'player_placement:1:1', 'player_placement:3:2', 'peak_elo:1:2',
    ]);
  });
});

describe('v2 badge wording, without emoji', () => {
  it('seasonTag is the short tag on the coin', () => {
    expect(seasonTag(1)).toBe('S1');
    expect(seasonTag(12)).toBe('S12');
    expect(seasonTag(0)).toBe("Founder's");
  });

  it('seasonShelfName is the line under a badge', () => {
    expect(seasonShelfName(1)).toBe('Season 1');
    expect(seasonShelfName(0)).toBe("Founder's");
  });

  it('seasonBadgeTitle uses the mock\'s words', () => {
    expect(seasonBadgeTitle(badge('player_placement', 1))).toBe('Champion');
    expect(seasonBadgeTitle(badge('player_placement', 2))).toBe('2nd place');
    expect(seasonBadgeTitle(badge('player_placement', 3))).toBe('3rd place');
    expect(seasonBadgeTitle(badge('deck_placement', 1))).toBe('Top deck');
    expect(seasonBadgeTitle(badge('deck_placement', 2))).toBe('2nd deck');
    expect(seasonBadgeTitle(badge('deck_placement', 3))).toBe('3rd deck');
    expect(seasonBadgeTitle(badge('peak_elo', 1))).toBe('Peak Elo');
  });

  it('has no emoji in any v2 wording', () => {
    const emoji = /\p{Extended_Pictographic}/u;
    for (const type of ['player_placement', 'deck_placement', 'peak_elo'] as const) {
      for (const place of [1, 2, 3]) {
        expect(emoji.test(seasonBadgeTitle(badge(type, place)))).toBe(false);
      }
    }
    expect(emoji.test(seasonTag(0) + seasonTag(4) + seasonShelfName(0) + seasonShelfName(4))).toBe(false);
  });

  it('seasonBadgeRarity colours a placing and leaves peak Elo without one', () => {
    expect(seasonBadgeRarity(badge('player_placement', 1))).toBe('mythic');
    expect(seasonBadgeRarity(badge('player_placement', 2))).toBe('rare');
    expect(seasonBadgeRarity(badge('deck_placement', 3))).toBe('uncommon');
    expect(seasonBadgeRarity(badge('deck_placement', 1))).toBe('mythic');
    expect(seasonBadgeRarity(badge('peak_elo', 1))).toBeNull();
  });
});
