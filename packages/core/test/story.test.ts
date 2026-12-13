import { describe, expect, it } from 'vitest';
import {
  buildStory,
  knockoutsLabel,
  storyLabels,
  type StoryMatch,
  type StoryMatchPlayer,
  type StoryStep,
} from '../src';

function seat(id: string, name: string, extra: Partial<StoryMatchPlayer> = {}): StoryMatchPlayer {
  return {
    player_id: id,
    player_name: name,
    deck_name: `${name}'s deck`,
    commander_image_url: `https://art.test/${id}.jpg`,
    is_winner: false,
    ...extra,
  };
}

/** The game on the design's screens/match.html */
const MOCK_MATCH: StoryMatch = {
  winner_player_id: 'jess',
  first_player_position: 2,
  players: [
    seat('jess', 'Jess', { deck_name: 'Death Taxes Twice', elimination_order: 1, is_winner: true }),
    seat('nathan', 'Nathan', { deck_name: 'Ninja Tax', elimination_order: 2, elimination_type: 'scoop' }),
    seat('owen', 'Owen', {
      deck_name: 'Artifact Storm',
      elimination_order: 3,
      elimination_type: 'kill',
      eliminated_by_player_id: 'jess',
    }),
  ],
};

const person = (id: string, name: string, deckName: string | null = `${name}'s deck`) => ({
  id,
  name,
  deckName,
  art: `https://art.test/${id}.jpg`,
});

const summary = (steps: StoryStep[]) =>
  steps.map((s) => [s.kind, s.player.name, s.by?.name ?? null, s.place ?? null, s.knockouts ?? null]);

describe('buildStory', () => {
  it('tells the mock\'s game: first player, each exit in order, the winner', () => {
    expect(buildStory(MOCK_MATCH)).toEqual([
      { kind: 'first', player: person('owen', 'Owen', 'Artifact Storm') },
      { kind: 'knockout', player: person('owen', 'Owen', 'Artifact Storm'), by: person('jess', 'Jess', 'Death Taxes Twice'), place: 3 },
      { kind: 'scoop', player: person('nathan', 'Nathan', 'Ninja Tax'), place: 2 },
      { kind: 'win', player: person('jess', 'Jess', 'Death Taxes Twice'), knockouts: 1 },
    ]);
  });

  it('says it in the mock\'s words', () => {
    expect(buildStory(MOCK_MATCH).map(storyLabels)).toEqual([
      { title: 'Owen', detail: 'Went first' },
      { title: 'Owen', detail: 'Out to Jess', tag: '3rd' },
      { title: 'Nathan', detail: 'Scooped', tag: '2nd' },
      { title: 'Jess wins', detail: '1 knockout' },
    ]);
  });

  it('orders exits first out first, whatever order the seats come in', () => {
    const match: StoryMatch = {
      winner_player_id: 'a',
      first_player_position: 0,
      players: [
        seat('a', 'Ana', { elimination_order: 1, is_winner: true }),
        seat('b', 'Ben', { elimination_order: 2, elimination_type: 'kill', eliminated_by_player_id: 'a' }),
        seat('c', 'Cal', { elimination_order: 5, elimination_type: 'kill', eliminated_by_player_id: 'd' }),
        seat('d', 'Dee', { elimination_order: 3, elimination_type: 'kill', eliminated_by_player_id: 'a' }),
        seat('e', 'Eve', { elimination_order: 4, elimination_type: 'scoop' }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([
      ['first', 'Ana', null, null, null],
      ['knockout', 'Cal', 'Dee', 5, null],
      ['scoop', 'Eve', null, 4, null],
      ['knockout', 'Dee', 'Ana', 3, null],
      ['knockout', 'Ben', 'Ana', 2, null],
      ['win', 'Ana', null, null, 2],
    ]);
    expect(storyLabels(buildStory(match)[5])).toEqual({ title: 'Ana wins', detail: '2 knockouts' });
  });

  it('an older match with nothing but a winner is just the winner', () => {
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [seat('nathan', 'Nathan'), seat('jess', 'Jess', { is_winner: true }), seat('owen', 'Owen')],
    };
    const story = buildStory(match);
    expect(story).toEqual([{ kind: 'win', player: person('jess', 'Jess') }]);
    // No knockout count: nothing was recorded, so none is claimed
    expect(storyLabels(story[0])).toEqual({ title: 'Jess wins', detail: undefined });
  });

  it('nulls from the API read the same as missing fields', () => {
    const match: StoryMatch = {
      winner_player_id: 'jess',
      first_player_position: null,
      players: [
        seat('jess', 'Jess', { is_winner: true, elimination_order: null, elimination_type: null, eliminated_by_player_id: null }),
        seat('owen', 'Owen', { elimination_order: null, elimination_type: null, eliminated_by_player_id: null }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([['win', 'Jess', null, null, null]]);
  });

  it('an exit with a place but no recorded cause is a step with the name and the place only', () => {
    // Games recorded before knockouts were tracked: finishing order only
    const match: StoryMatch = {
      winner_player_id: 'jess',
      first_player_position: 1,
      players: [
        seat('jess', 'Jess', { elimination_order: 1, is_winner: true }),
        seat('nathan', 'Nathan', { elimination_order: 2 }),
        seat('owen', 'Owen', { elimination_order: 3 }),
      ],
    };
    const story = buildStory(match);
    expect(story).toEqual([
      { kind: 'first', player: person('nathan', 'Nathan') },
      { kind: 'out', player: person('owen', 'Owen'), place: 3 },
      { kind: 'out', player: person('nathan', 'Nathan'), place: 2 },
      // How they went out is unknown, so no knockout count is claimed for the winner
      { kind: 'win', player: person('jess', 'Jess') },
    ]);
    expect(story.map(storyLabels)).toEqual([
      { title: 'Nathan', detail: 'Went first' },
      { title: 'Owen', tag: '3rd' },
      { title: 'Nathan', tag: '2nd' },
      { title: 'Jess wins', detail: undefined },
    ]);
  });

  it('place-only exits take their turn among the recorded ones', () => {
    const match: StoryMatch = {
      winner_player_id: 'a',
      players: [
        seat('a', 'Ana', { elimination_order: 1, is_winner: true }),
        seat('b', 'Ben', { elimination_order: 3 }),
        seat('c', 'Cal', { elimination_order: 4, elimination_type: 'kill', eliminated_by_player_id: 'a' }),
        seat('d', 'Dee', { elimination_order: 2, elimination_type: 'scoop' }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([
      ['knockout', 'Cal', 'Ana', 4, null],
      ['out', 'Ben', null, 3, null],
      ['scoop', 'Dee', null, 2, null],
      // One knockout is known to be Ana's; Ben's exit is unaccounted for, which does not take it away
      ['win', 'Ana', null, null, 1],
    ]);
  });

  it('a place-only exit never claims "No knockouts" for the winner', () => {
    const match: StoryMatch = {
      winner_player_id: 'a',
      players: [
        seat('a', 'Ana', { elimination_order: 1, is_winner: true }),
        seat('b', 'Ben', { elimination_order: 3, elimination_type: 'scoop' }),
        seat('c', 'Cal', { elimination_order: 2 }),
      ],
    };
    const story = buildStory(match);
    expect(summary(story)).toEqual([
      ['scoop', 'Ben', null, 3, null],
      ['out', 'Cal', null, 2, null],
      ['win', 'Ana', null, null, null],
    ]);
    expect(storyLabels(story[2])).toEqual({ title: 'Ana wins', detail: undefined });
  });

  it('a place that is not a whole number from 1 up is not a place', () => {
    const match: StoryMatch = {
      winner_player_id: 'a',
      players: [
        seat('a', 'Ana', { is_winner: true }),
        seat('b', 'Ben', { elimination_order: 0 }),
        seat('c', 'Cal', { elimination_order: 2.5 }),
        seat('d', 'Dee', { elimination_order: -1 }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([['win', 'Ana', null, null, null]]);
  });

  it('keeps the exits that were recorded when others were not', () => {
    // Ended early: Owen was knocked out, then a winner was picked with two players still in
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [
        seat('jess', 'Jess', { elimination_order: 1, is_winner: true }),
        seat('nathan', 'Nathan'),
        seat('priya', 'Priya'),
        seat('owen', 'Owen', { elimination_order: 2, elimination_type: 'kill', eliminated_by_player_id: 'jess' }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([
      ['knockout', 'Owen', 'Jess', 2, null],
      ['win', 'Jess', null, null, 1],
    ]);
  });

  it('leaves out the first player when it was not recorded or points at nobody', () => {
    for (const first of [undefined, null, -1, 3, 1.5, NaN]) {
      const story = buildStory({ ...MOCK_MATCH, first_player_position: first });
      expect(story.map((s) => s.kind)).toEqual(['knockout', 'scoop', 'win']);
    }
    // Seat 0 is a real answer
    expect(buildStory({ ...MOCK_MATCH, first_player_position: 0 })[0]).toEqual({
      kind: 'first',
      player: person('jess', 'Jess', 'Death Taxes Twice'),
    });
  });

  it('a knockout with no known killer has no "by"', () => {
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [
        seat('jess', 'Jess', { is_winner: true, elimination_order: 1 }),
        // Killer not recorded
        seat('owen', 'Owen', { elimination_order: 3, elimination_type: 'kill' }),
        // Killer is not at this table
        seat('nathan', 'Nathan', { elimination_order: 2, elimination_type: 'kill', eliminated_by_player_id: 'ghost' }),
      ],
    };
    const story = buildStory(match);
    expect(summary(story)).toEqual([
      ['knockout', 'Owen', null, 3, null],
      ['knockout', 'Nathan', null, 2, null],
      // Nobody is known to have been knocked out by Jess, and it can't be ruled out
      ['win', 'Jess', null, null, null],
    ]);
    expect(storyLabels(story[0])).toEqual({ title: 'Owen', detail: 'Knocked out', tag: '3rd' });
  });

  it('a recorded killer counts as a knockout even without the type', () => {
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [
        seat('jess', 'Jess', { is_winner: true }),
        seat('owen', 'Owen', { elimination_order: 2, eliminated_by_player_id: 'jess' }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([
      ['knockout', 'Owen', 'Jess', 2, null],
      ['win', 'Jess', null, null, 1],
    ]);
  });

  it('counts only the winner\'s own knockouts', () => {
    const match: StoryMatch = {
      winner_player_id: 'd',
      players: [
        seat('a', 'Ana', { elimination_order: 4, elimination_type: 'kill', eliminated_by_player_id: 'b' }),
        seat('b', 'Ben', { elimination_order: 3, elimination_type: 'kill', eliminated_by_player_id: 'c' }),
        seat('c', 'Cal', { elimination_order: 2, elimination_type: 'scoop' }),
        seat('d', 'Dee', { elimination_order: 1, is_winner: true }),
      ],
    };
    const story = buildStory(match);
    // Every exit is accounted for, so none of them being Dee's is a fact
    expect(story[story.length - 1]).toMatchObject({ kind: 'win', knockouts: 0 });
    expect(storyLabels(story[story.length - 1])).toEqual({ title: 'Dee wins', detail: 'No knockouts' });
  });

  it('a scoop is a scoop even if a killer id came with it', () => {
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [
        seat('jess', 'Jess', { is_winner: true }),
        seat('owen', 'Owen', { elimination_order: 2, elimination_type: 'scoop', eliminated_by_player_id: 'jess' }),
      ],
    };
    const story = buildStory(match);
    expect(story[0]).toEqual({ kind: 'scoop', player: person('owen', 'Owen'), place: 2 });
    expect(story[1]).toMatchObject({ kind: 'win', knockouts: 0 });
  });

  it('an exit with no place still shows, ahead of the placed ones, with no tag', () => {
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [
        seat('jess', 'Jess', { is_winner: true }),
        seat('owen', 'Owen', { elimination_order: 2, elimination_type: 'kill', eliminated_by_player_id: 'jess' }),
        seat('nathan', 'Nathan', { elimination_type: 'scoop' }),
      ],
    };
    const story = buildStory(match);
    expect(summary(story)).toEqual([
      ['scoop', 'Nathan', null, null, null],
      ['knockout', 'Owen', 'Jess', 2, null],
      ['win', 'Jess', null, null, 1],
    ]);
    expect(storyLabels(story[0])).toEqual({ title: 'Nathan', detail: 'Scooped', tag: undefined });
  });

  it('finds the winner from is_winner when the match has no winner id', () => {
    const match: StoryMatch = {
      players: [seat('nathan', 'Nathan'), seat('jess', 'Jess', { is_winner: true })],
    };
    expect(summary(buildStory(match))).toEqual([['win', 'Jess', null, null, null]]);
  });

  it('never lists the winner as going out', () => {
    // Winner picked at the end after being marked out themselves
    const match: StoryMatch = {
      winner_player_id: 'jess',
      players: [
        seat('jess', 'Jess', { is_winner: true, elimination_order: 1, elimination_type: 'kill', eliminated_by_player_id: 'owen' }),
        seat('owen', 'Owen', { elimination_order: 2, elimination_type: 'kill', eliminated_by_player_id: 'jess' }),
      ],
    };
    expect(summary(buildStory(match))).toEqual([
      ['knockout', 'Owen', 'Jess', 2, null],
      ['win', 'Jess', null, null, 1],
    ]);
  });

  it('has no steps for a match with no players, and no win step without a winner', () => {
    expect(buildStory({ players: [] })).toEqual([]);
    expect(buildStory(null)).toEqual([]);
    expect(buildStory(undefined)).toEqual([]);
    expect(buildStory({ players: [seat('a', 'Ana'), seat('b', 'Ben')] })).toEqual([]);
    expect(
      summary(buildStory({ first_player_position: 1, players: [seat('a', 'Ana'), seat('b', 'Ben')] })),
    ).toEqual([['first', 'Ben', null, null, null]]);
  });

  it('carries no times and nothing that was not on the match', () => {
    const match = { ...MOCK_MATCH, duration_seconds: 5160, match_date: '2026-12-04', created_at: '2026-12-04T22:10:00' };
    for (const step of buildStory(match)) {
      expect(Object.keys(step).every((key) => ['kind', 'player', 'by', 'place', 'knockouts'].includes(key))).toBe(true);
      expect(Object.keys(step.player)).toEqual(['id', 'name', 'deckName', 'art']);
    }
  });

  it('fills deck name and art with null when the seat has none', () => {
    const story = buildStory({
      winner_player_id: 'a',
      players: [{ player_id: 'a', player_name: 'Ana' }, { player_id: 'b', player_name: 'Ben' }],
    });
    expect(story).toEqual([{ kind: 'win', player: { id: 'a', name: 'Ana', deckName: null, art: null } }]);
  });

  it('does not change the match', () => {
    const before = JSON.stringify(MOCK_MATCH);
    buildStory(MOCK_MATCH);
    expect(JSON.stringify(MOCK_MATCH)).toBe(before);
  });
});

describe('knockoutsLabel', () => {
  it('counts knockouts in words', () => {
    expect(knockoutsLabel(1)).toBe('1 knockout');
    expect(knockoutsLabel(2)).toBe('2 knockouts');
    expect(knockoutsLabel(5)).toBe('5 knockouts');
    expect(knockoutsLabel(0)).toBe('No knockouts');
  });
});

describe('storyLabels', () => {
  const owen = { id: 'owen', name: 'Owen', deckName: null, art: null };
  const jess = { id: 'jess', name: 'Jess', deckName: null, art: null };

  it('gives every kind its words', () => {
    expect(storyLabels({ kind: 'first', player: owen })).toEqual({ title: 'Owen', detail: 'Went first' });
    expect(storyLabels({ kind: 'knockout', player: owen, by: jess, place: 3 })).toEqual({ title: 'Owen', detail: 'Out to Jess', tag: '3rd' });
    expect(storyLabels({ kind: 'scoop', player: owen, place: 2 })).toEqual({ title: 'Owen', detail: 'Scooped', tag: '2nd' });
    expect(storyLabels({ kind: 'out', player: owen, place: 4 })).toEqual({ title: 'Owen', tag: '4th' });
    expect(storyLabels({ kind: 'win', player: jess, knockouts: 1 })).toEqual({ title: 'Jess wins', detail: '1 knockout' });
  });

  it('uses ordinals for every place', () => {
    const tags = [2, 3, 4, 5, 6].map((place) => storyLabels({ kind: 'scoop', player: owen, place }).tag);
    expect(tags).toEqual(['2nd', '3rd', '4th', '5th', '6th']);
  });
});

describe('an alternative win', () => {
  const match: StoryMatch = {
    winner_player_id: 'jess',
    players: [
      seat('jess', 'Jess', { elimination_order: 1, is_winner: true, is_alt_win: true }),
      seat('nathan', 'Nathan', { elimination_order: 2 }),
      seat('owen', 'Owen', { elimination_order: 3, elimination_type: 'kill', eliminated_by_player_id: 'jess' }),
    ],
  };

  it('has no out line for the players still in, and says Alt win on the win', () => {
    const steps = buildStory(match);
    expect(steps.map(s => [s.kind, s.player.id])).toEqual([['knockout', 'owen'], ['win', 'jess']]);
    expect(steps[1]).toMatchObject({ altWin: true });
    expect(steps[1].knockouts).toBeUndefined();
    expect(storyLabels(steps[1])).toEqual({ title: 'Jess wins', detail: 'Alt win' });
  });
});
