/**
 * "How it went": a finished game as a short list of steps, built only from
 * what the match records. Who went first, each exit in the order it happened
 * with who did it (or that the player scooped) and the place they finished in,
 * then the winner. No times, nothing inferred: a step whose facts were not
 * recorded is left out, so an older match with nothing but a winner is just
 * its winner. A player whose exit has a place but no kill or scoop recorded
 * (games saved before knockouts were tracked) is a step with their name and
 * their place only.
 */
import { ordinal } from '../utils/rarity';

/** The parts of a match response's seat the story reads */
export interface StoryMatchPlayer {
  player_id: string;
  player_name: string;
  deck_name?: string | null;
  commander_image_url?: string | null;
  /** Finishing place: 1 = winner, the highest number went out first */
  elimination_order?: number | null;
  is_winner?: boolean | null;
  eliminated_by_player_id?: string | null;
  /** "kill" or "scoop" */
  elimination_type?: string | null;
  /** On the winner: they won by an alternative win */
  is_alt_win?: boolean | null;
}

/** The parts of a match response the story reads */
export interface StoryMatch {
  players: readonly StoryMatchPlayer[];
  winner_player_id?: string | null;
  /** 0-based index into `players` */
  first_player_position?: number | null;
}

export interface StoryPlayer {
  id: string;
  name: string;
  deckName: string | null;
  /** Commander art of the deck they played */
  art: string | null;
}

/**
 * `out` is an exit with a place and no recorded cause: the name and the place,
 * no words about how.
 */
export type StoryStepKind = 'first' | 'knockout' | 'scoop' | 'out' | 'win';

export interface StoryStep {
  kind: StoryStepKind;
  /** Who the step is about: the first player, the player going out, the winner */
  player: StoryPlayer;
  /** knockout: who did it, when the match says and they were at the table */
  by?: StoryPlayer;
  /** knockout, scoop: the place they finished in, when recorded. out: always. */
  place?: number;
  /**
   * win: how many players the winner knocked out. Left out when the match
   * recorded none and can't rule them out (knockouts with no details).
   */
  knockouts?: number;
  /** win: an alternative win, said in place of the knockouts */
  altWin?: boolean;
}

function person(seat: StoryMatchPlayer): StoryPlayer {
  return {
    id: seat.player_id,
    name: seat.player_name,
    deckName: seat.deck_name ?? null,
    art: seat.commander_image_url ?? null,
  };
}

function eliminationOf(seat: StoryMatchPlayer): 'knockout' | 'scoop' | null {
  const type = (seat.elimination_type ?? '').toLowerCase();
  if (type === 'scoop') return 'scoop';
  if (type === 'kill' || seat.eliminated_by_player_id) return 'knockout';
  return null;
}

function placeOf(seat: StoryMatchPlayer): number | undefined {
  const order = seat.elimination_order;
  return typeof order === 'number' && Number.isInteger(order) && order >= 1 ? order : undefined;
}

export function buildStory(match: StoryMatch | null | undefined): StoryStep[] {
  if (!match) return [];
  const seats = match.players ?? [];
  const steps: StoryStep[] = [];

  const first = match.first_player_position;
  if (typeof first === 'number' && Number.isInteger(first) && seats[first]) {
    steps.push({ kind: 'first', player: person(seats[first]) });
  }

  const winner =
    seats.find((seat) => match.winner_player_id != null && seat.player_id === match.winner_player_id) ??
    seats.find((seat) => seat.is_winner);
  const others = seats.filter((seat) => seat !== winner);
  const altWin = !!winner?.is_alt_win;

  // First out first: the highest place number. A knockout with no place recorded
  // can't be put in order, so it leads, in seat order. An exit with a place and
  // no recorded cause is a step too; one with neither was not recorded at all.
  const outs = others
    .map((seat, index) => {
      const place = placeOf(seat);
      // After an alternative win the players still in share a place but never went out
      const kind: StoryStepKind | null = eliminationOf(seat) ?? (place !== undefined && !altWin ? 'out' : null);
      return { seat, index, kind, place };
    })
    .filter((out) => out.kind !== null)
    .sort((a, b) => (b.place ?? Infinity) - (a.place ?? Infinity) || a.index - b.index);

  for (const out of outs) {
    const step: StoryStep = { kind: out.kind!, player: person(out.seat) };
    if (out.kind === 'knockout') {
      const killer = seats.find((seat) => seat.player_id === out.seat.eliminated_by_player_id);
      if (killer && killer !== out.seat) step.by = person(killer);
    }
    if (out.place !== undefined) step.place = out.place;
    steps.push(step);
  }

  if (winner) {
    const step: StoryStep = { kind: 'win', player: person(winner) };
    if (altWin) {
      step.altWin = true;
      steps.push(step);
      return steps;
    }
    const knockouts = others.filter(
      (seat) => eliminationOf(seat) === 'knockout' && seat.eliminated_by_player_id === winner.player_id,
    ).length;
    // Zero only counts when every other player's exit says who or what took them out
    const allAccountedFor =
      others.length > 0 &&
      others.every((seat) => {
        const kind = eliminationOf(seat);
        return kind === 'scoop' || (kind === 'knockout' && seats.some((s) => s.player_id === seat.eliminated_by_player_id));
      });
    if (knockouts > 0 || allAccountedFor) step.knockouts = knockouts;
    steps.push(step);
  }

  return steps;
}

/** "1 knockout", "2 knockouts", "No knockouts" */
export function knockoutsLabel(count: number): string {
  if (count === 0) return 'No knockouts';
  return count === 1 ? '1 knockout' : `${count} knockouts`;
}

export interface StoryLabels {
  /** The step's main line: a name, or "Jess wins" */
  title: string;
  /** The line under it: "Went first", "Out to Jess", "Scooped", "1 knockout". None for a place-only exit. */
  detail?: string;
  /** The place at the end of the row: "3rd" */
  tag?: string;
}

/** The words for a step, the same on web and native */
export function storyLabels(step: StoryStep): StoryLabels {
  const tag = step.place !== undefined ? ordinal(step.place) : undefined;
  switch (step.kind) {
    case 'first':
      return { title: step.player.name, detail: 'Went first' };
    case 'knockout':
      return { title: step.player.name, detail: step.by ? `Out to ${step.by.name}` : 'Knocked out', tag };
    case 'scoop':
      return { title: step.player.name, detail: 'Scooped', tag };
    case 'out':
      return { title: step.player.name, tag };
    case 'win':
      return {
        title: `${step.player.name} wins`,
        detail: step.altWin ? 'Alt win' : step.knockouts !== undefined ? knockoutsLabel(step.knockouts) : undefined,
      };
  }
}
