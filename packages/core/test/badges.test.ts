import { describe, expect, it } from 'vitest';
import {
  buildBadges,
  seasonEndExclusive,
  seasonStartDate,
  type BadgeEventPlacement,
  type BadgeSeasonAward,
} from '../src';

const POD = { pod_id: 'pod1', pod_name: 'Thursday Night Magic' };

/** What `GET /seasons/awards/?player_id=` returns for the player on the design's screens/profile.html */
const AWARDS: BadgeSeasonAward[] = [
  {
    id: 'a-founder',
    ...POD,
    season: 0,
    award_type: 'player_placement',
    placement: 3,
    colors: [],
    stats: { games_played: 21, wins: 6, losses: 15, win_rate: 28.6, elo: 992, peak_elo: 1011 },
  },
  {
    id: 'a-deck',
    ...POD,
    season: 1,
    award_type: 'deck_placement',
    placement: 1,
    deck_id: 'deck-narset',
    deck_name: 'Extra Turns',
    commander: 'Narset, Enlightened Master',
    commander_image_url: 'https://art.test/narset.jpg',
    colors: ['U', 'R', 'W'],
    stats: { games_played: 17, wins: 6, losses: 11, win_rate: 35.3 },
  },
  {
    id: 'a-peak',
    ...POD,
    season: 1,
    award_type: 'peak_elo',
    placement: 1,
    colors: [],
    stats: { games_played: 23, wins: 14, peak_elo: 1042, elo: 1021 },
  },
  {
    id: 'a-second',
    ...POD,
    season: 1,
    award_type: 'player_placement',
    placement: 2,
    colors: [],
    stats: { games_played: 23, wins: 14, losses: 9, win_rate: 60.9, elo: 1021, peak_elo: 1042 },
  },
];

/** `GET /players/{id}/event-placements` */
const EVENTS: BadgeEventPlacement[] = [
  {
    event_id: 'ev1',
    event_name: 'Eldrazi Night',
    event_type: 'tournament',
    event_date: '2026-11-14',
    placement: 1,
    total_points: 11,
    custom_image: 'https://art.test/kozilek.jpg',
    set_icon_svg_uri: null,
  },
];

describe('season calendar', () => {
  it('Season 1 is Q4 2026 and every quarter after is the next season', () => {
    expect(seasonStartDate(1)).toBe('2026-10-01');
    expect(seasonEndExclusive(1)).toBe('2027-01-01');
    expect(seasonStartDate(2)).toBe('2027-01-01');
    expect(seasonEndExclusive(2)).toBe('2027-04-01');
    expect(seasonStartDate(3)).toBe('2027-04-01');
    expect(seasonStartDate(4)).toBe('2027-07-01');
    expect(seasonStartDate(5)).toBe('2027-10-01');
    expect(seasonEndExclusive(5)).toBe('2028-01-01');
  });

  it('the Founder\'s Season has no start and ends where Season 1 begins', () => {
    expect(seasonStartDate(0)).toBeNull();
    expect(seasonEndExclusive(0)).toBe('2026-10-01');
  });

  it('one season ends where the next starts', () => {
    for (let season = 1; season < 12; season++) {
      expect(seasonEndExclusive(season)).toBe(seasonStartDate(season + 1));
    }
  });
});

describe('buildBadges', () => {
  it('lays out the mock\'s shelf: titles, subtitles and tags, in order', () => {
    const shelf = buildBadges(AWARDS, EVENTS);
    expect(shelf.map((b) => [b.kind, b.place, b.title, b.subtitle, b.tag])).toEqual([
      ['season', 2, '2nd place', 'Season 1', 'S1'],
      ['peak', null, 'Peak Elo', '1042', 'S1'],
      ['deck', 1, 'Top deck', 'Extra Turns', 'S1'],
      ['event', 1, '1st', 'Eldrazi Night', null],
      ['season', 3, '3rd place', "Founder's", null],
    ]);
  });

  it('marks the Founder\'s Season with a star instead of a tag, and names it in full on the sheet', () => {
    const founder = buildBadges(AWARDS, EVENTS).find((b) => b.season === 0);
    expect(founder).toMatchObject({ tag: null, founder: true });
    expect(founder?.context.startsWith("Founder's Season")).toBe(true);
    expect(buildBadges(AWARDS, EVENTS).filter((b) => b.founder)).toHaveLength(1);
  });

  it('colours a placing by rarity and leaves peak Elo without one', () => {
    expect(buildBadges(AWARDS, EVENTS).map((b) => b.rarity)).toEqual(['rare', null, 'mythic', 'mythic', 'uncommon']);
  });

  it('carries art where there is some: the commander for a deck, the event\'s own picture', () => {
    const shelf = buildBadges(AWARDS, EVENTS);
    expect(shelf.map((b) => b.art)).toEqual([null, null, 'https://art.test/narset.jpg', 'https://art.test/kozilek.jpg', null]);
    expect(shelf.every((b) => b.icon === null)).toBe(true);
  });

  it('gives the badge sheet its heading and figures', () => {
    const [second, peak, deck, event, founder] = buildBadges(AWARDS, EVENTS);

    // The sheet on the design's screens/profile-badge.html
    expect(second.title).toBe('2nd place');
    expect(second.context).toBe('Season 1 · Thursday Night Magic');
    expect(second.figures).toEqual([
      { key: 'record', label: 'Record', value: '14–9' },
      { key: 'winRate', label: 'Win rate', value: '61%' },
      { key: 'elo', label: 'Elo at the end', value: '1021' },
    ]);

    // Peak Elo awards carry games and wins only: losses and win rate follow from them
    expect(peak.context).toBe('Season 1 · Thursday Night Magic');
    expect(peak.figures).toEqual([
      { key: 'record', label: 'Record', value: '14–9' },
      { key: 'winRate', label: 'Win rate', value: '61%' },
      { key: 'elo', label: 'Elo at the end', value: '1021' },
    ]);

    // Decks have no Elo
    expect(deck.figures).toEqual([
      { key: 'record', label: 'Record', value: '6–11' },
      { key: 'winRate', label: 'Win rate', value: '35%' },
    ]);

    // An event placement knows its points
    expect(event.context).toBe('Eldrazi Night');
    expect(event.figures).toEqual([{ key: 'points', label: 'Points', value: '11' }]);

    expect(founder.context).toBe("Founder's Season · Thursday Night Magic");
    expect(founder.figures.map((f) => f.value)).toEqual(['6–15', '29%', '992']);
  });

  it('keeps what a tap needs: season, pod, deck and event ids', () => {
    const [second, , deck, event] = buildBadges(AWARDS, EVENTS);
    expect(second).toMatchObject({ key: 'a-second', season: 1, podId: 'pod1', podName: 'Thursday Night Magic', deckId: null, eventId: null });
    expect(deck).toMatchObject({
      key: 'a-deck',
      season: 1,
      deckId: 'deck-narset',
      deckName: 'Extra Turns',
      commander: 'Narset, Enlightened Master',
      colors: ['U', 'R', 'W'],
    });
    expect(event).toMatchObject({ key: 'event-ev1', season: null, podId: null, eventId: 'ev1', eventDate: '2026-11-14', tag: null });
  });

  it('says Champion for a season won, and names lower deck placings', () => {
    const shelf = buildBadges(
      [
        { ...POD, season: 2, award_type: 'player_placement', placement: 1 },
        { ...POD, season: 2, award_type: 'deck_placement', placement: 2, deck_name: 'Ninja Tax' },
        { ...POD, season: 2, award_type: 'deck_placement', placement: 3, deck_name: 'Artifact Storm' },
      ],
      [],
    );
    expect(shelf.map((b) => [b.title, b.subtitle, b.tag, b.rarity])).toEqual([
      ['Champion', 'Season 2', 'S2', 'mythic'],
      ['2nd deck', 'Ninja Tax', 'S2', 'rare'],
      ['3rd deck', 'Artifact Storm', 'S2', 'uncommon'],
    ]);
  });

  it('orders newest first, with a season\'s badges together: placing, peak Elo, decks', () => {
    const awards: BadgeSeasonAward[] = [
      { ...POD, season: 1, award_type: 'deck_placement', placement: 3, deck_name: 'C' },
      { ...POD, season: 2, award_type: 'peak_elo', placement: 1, stats: { peak_elo: 1100 } },
      { ...POD, season: 0, award_type: 'player_placement', placement: 1 },
      { ...POD, season: 1, award_type: 'deck_placement', placement: 1, deck_name: 'A' },
      { ...POD, season: 2, award_type: 'player_placement', placement: 3 },
      { ...POD, season: 1, award_type: 'player_placement', placement: 2 },
    ];
    expect(buildBadges(awards, []).map((b) => `${b.founder ? 'Founder' : b.tag} ${b.title}`)).toEqual([
      'S2 3rd place',
      'S2 Peak Elo',
      'S1 2nd place',
      'S1 Top deck',
      'S1 3rd deck',
      'Founder Champion',
    ]);
  });

  it('puts an event where its date falls between seasons', () => {
    const award = (season: number): BadgeSeasonAward => ({ ...POD, season, award_type: 'player_placement', placement: 1 });
    const event = (id: string, date: string | null): BadgeEventPlacement => ({
      event_id: id,
      event_name: id,
      event_date: date,
      placement: 2,
    });
    const shelf = buildBadges(
      [award(0), award(1), award(2)],
      [
        event('during-s3', '2027-05-02'),
        event('during-s2', '2027-02-10'),
        event('during-s1', '2026-12-05'),
        event('before-s1', '2026-06-20'),
        event('first-day-of-s2', '2027-01-01'),
        event('no-date', null),
      ],
    );
    expect(shelf.map((b) => (b.kind === 'event' ? b.subtitle : b.founder ? 'founder' : b.tag))).toEqual([
      'during-s3',
      'S2',
      'during-s2',
      // Played the day Season 2 began: newer than Season 1's badges
      'first-day-of-s2',
      'S1',
      'during-s1',
      'founder',
      'before-s1',
      'no-date',
    ]);
  });

  it('orders events between themselves newest first, then by place', () => {
    const shelf = buildBadges(null, [
      { event_id: 'a', event_name: 'Old', event_date: '2026-03-01', placement: 1 },
      { event_id: 'b', event_name: 'Double header, late', event_date: '2026-08-09', placement: 3 },
      { event_id: 'c', event_name: 'Double header, early', event_date: '2026-08-09', placement: 1 },
      { event_id: 'd', event_name: 'New', event_date: '2026-11-30T19:00:00', placement: 2 },
    ]);
    expect(shelf.map((b) => b.subtitle)).toEqual(['New', 'Double header, early', 'Double header, late', 'Old']);
    // A date with a time is cut to the day
    expect(shelf[0].eventDate).toBe('2026-11-30');
  });

  it('keeps each pod\'s badges together within a season', () => {
    const awards: BadgeSeasonAward[] = [
      { pod_id: 'p2', pod_name: 'Weekend Pod', season: 1, award_type: 'peak_elo', placement: 1, stats: { peak_elo: 1088 } },
      { pod_id: 'p1', pod_name: 'Thursday Night Magic', season: 1, award_type: 'deck_placement', placement: 2, deck_name: 'Ninja Tax' },
      { pod_id: 'p2', pod_name: 'Weekend Pod', season: 1, award_type: 'player_placement', placement: 1 },
      { pod_id: 'p1', pod_name: 'Thursday Night Magic', season: 1, award_type: 'player_placement', placement: 3 },
    ];
    expect(buildBadges(awards, []).map((b) => [b.podName, b.title])).toEqual([
      ['Thursday Night Magic', '3rd place'],
      ['Thursday Night Magic', '2nd deck'],
      ['Weekend Pod', 'Champion'],
      ['Weekend Pod', 'Peak Elo'],
    ]);
    expect(buildBadges(awards, [])[2].context).toBe('Season 1 · Weekend Pod');
  });

  it('shows only the figures the award has', () => {
    const only = (stats: BadgeSeasonAward['stats']) =>
      buildBadges([{ ...POD, season: 1, award_type: 'player_placement', placement: 1, stats }], [])[0].figures.map((f) => `${f.label} ${f.value}`);
    expect(only(undefined)).toEqual([]);
    expect(only(null)).toEqual([]);
    expect(only({})).toEqual([]);
    expect(only({ wins: 4 })).toEqual([]);
    expect(only({ elo: 1010.4 })).toEqual(['Elo at the end 1010']);
    expect(only({ wins: 0, losses: 0 })).toEqual(['Record 0–0']);
    expect(only({ wins: 3, games_played: 10 })).toEqual(['Record 3–7', 'Win rate 30%']);
    expect(only({ wins: 3, losses: 7, win_rate: 30, elo: null, peak_elo: null })).toEqual(['Record 3–7', 'Win rate 30%']);
    // An event with no points recorded has none
    expect(buildBadges([], [{ event_id: 'e', event_name: 'E', placement: 3 }])[0].figures).toEqual([]);
  });

  it('falls back when a name is missing', () => {
    const [peak, deck, named] = buildBadges(
      [
        { season: 1, award_type: 'peak_elo', placement: 1 },
        { season: 1, award_type: 'deck_placement', placement: 1 },
        { season: 1, award_type: 'deck_placement', placement: 2, commander: 'Yuriko, the Tiger\'s Shadow' },
      ],
      [],
    );
    // No peak figure: the season stands in
    expect(peak.subtitle).toBe('Season 1');
    // Pod deleted: just the season
    expect(peak.context).toBe('Season 1');
    expect(deck.subtitle).toBe('Season 1');
    expect(deck.art).toBeNull();
    expect(named.subtitle).toBe("Yuriko, the Tiger's Shadow");
  });

  it('uses the set symbol for a draft with no picture of its own', () => {
    const [withPicture, draft, tournament] = buildBadges(
      [],
      [
        { event_id: 'a', event_name: 'A', event_type: 'draft', event_date: '2026-09-03', placement: 1, custom_image: 'https://img.test/a.png', set_icon_svg_uri: 'https://svgs.test/blb.svg' },
        { event_id: 'b', event_name: 'B', event_type: 'draft', event_date: '2026-09-02', placement: 2, custom_image: null, set_icon_svg_uri: 'https://svgs.test/blb.svg' },
        { event_id: 'c', event_name: 'C', event_type: 'tournament', event_date: '2026-09-01', placement: 3, custom_image: null, set_icon_svg_uri: null },
      ],
    );
    expect([withPicture.art, withPicture.icon]).toEqual(['https://img.test/a.png', null]);
    expect([draft.art, draft.icon]).toEqual([null, 'https://svgs.test/blb.svg']);
    expect([tournament.art, tournament.icon]).toEqual([null, null]);
    expect([withPicture.title, draft.title, tournament.title]).toEqual(['1st', '2nd', '3rd']);
    expect([withPicture.rarity, draft.rarity, tournament.rarity]).toEqual(['mythic', 'rare', 'uncommon']);
  });

  it('gives every badge its own key', () => {
    const awards: BadgeSeasonAward[] = [
      { ...POD, season: 1, award_type: 'deck_placement', placement: 1, deck_name: 'A' },
      { ...POD, season: 1, award_type: 'deck_placement', placement: 2, deck_name: 'B' },
      { pod_id: 'p2', season: 1, award_type: 'deck_placement', placement: 1, deck_name: 'C' },
      { ...POD, season: 1, award_type: 'player_placement', placement: 1 },
      { ...POD, season: 1, award_type: 'peak_elo', placement: 1 },
    ];
    const keys = buildBadges([...AWARDS, ...awards], EVENTS).map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('is empty with nothing to show, and does not change what it was given', () => {
    expect(buildBadges([], [])).toEqual([]);
    expect(buildBadges(null, undefined)).toEqual([]);
    const awards = JSON.stringify(AWARDS);
    const events = JSON.stringify(EVENTS);
    buildBadges(AWARDS, EVENTS);
    expect(JSON.stringify(AWARDS)).toBe(awards);
    expect(JSON.stringify(EVENTS)).toBe(events);
  });
});
