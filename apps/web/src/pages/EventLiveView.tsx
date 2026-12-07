import { eventPlayerPhoto, eventPodName, eventPodWinner, monthDay, parseDay } from '@podpal/core';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';

import { EventArt } from '../components/events/EventArt';
import { byPoints, draftRecord, plural, rankColor } from '../components/events/ranks';
import { TVCinematicAnimation } from '../components/events/TVCinematicAnimation';
import { eventApi } from '../services/api';
import type { EventRound, PodAssignment, StandingsEntry, TournamentEvent } from '../services/api';
import { Avatar, Icon, IdentityBar, ManaPips } from '../ui';

/*
 * The live view: an event on a TV, for the room to watch. Public, outside the shell, and read
 * from across a room, so everything here is larger than the phone's type scale. Names and titles
 * are in the display face, figures in the condensed one.
 */

// ─── Helpers ────────────────────────────────────────────────────

const playerOf = (event: TournamentEvent, playerId: string) => event.players.find((player) => player.player_id === playerId);
const nameOf = (event: TournamentEvent, playerId: string) => playerOf(event, playerId)?.player_name ?? 'Unknown';
const photoOf = (event: TournamentEvent, playerId: string) => eventPlayerPhoto(playerOf(event, playerId)?.avatar);

/** What the player earned in a round, when the round has their result. */
function roundDelta(event: TournamentEvent, roundNumber: number, playerId: string): number | null {
  const round = event.rounds.find((candidate) => candidate.round_number === roundNumber);
  return round?.results.find((result) => result.player_id === playerId)?.total ?? null;
}

/** "Dec 14, 2026" */
function eventDate(value: string): string {
  const day = parseDay(value);
  return day ? `${monthDay(day)}, ${day.getFullYear()}` : value;
}

function podsInProgress(event: TournamentEvent): { round: EventRound; pod: PodAssignment }[] {
  return event.rounds.flatMap((round) => round.pods.filter((pod) => pod.match_status === 'in_progress').map((pod) => ({ round, pod })));
}

// ─── Small pieces ───────────────────────────────────────────────

/** The live mark with its word. */
function LiveBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`games-tv-chip ${className}`}>
      <span className="games-live-dot games-live-dot--beat" />
      Live
    </span>
  );
}

function StateChip({ state }: { state: 'complete' | 'pending' }) {
  return (
    <span className={state === 'complete' ? 'games-tv-chip games-tv-chip--done' : 'games-tv-chip games-tv-chip--quiet'}>
      <Icon name={state === 'complete' ? 'check' : 'timer'} size={14} />
      {state === 'complete' ? 'Complete' : 'Pending'}
    </span>
  );
}

/** The event's rounds as dots joined by a line: filled as they finish, beating for the one being played. */
function RoundProgress({ event }: { event: TournamentEvent }) {
  if (event.status === 'completed') {
    return <span className="games-tv-name text-lg text-accent">Completed</span>;
  }

  const rounds = Array.from({ length: event.round_count }, (_, index) => {
    const roundNumber = index + 1;
    const round = event.rounds.find((candidate) => candidate.round_number === roundNumber);
    if (round?.status === 'completed') return 'completed' as const;
    if (roundNumber === event.current_round && event.status === 'active') return 'current' as const;
    return 'pending' as const;
  });
  // The line shortens as the rounds multiply, so ten still fit
  const connector = rounds.length <= 5 ? 48 : rounds.length <= 7 ? 32 : 20;

  return (
    <div className="flex items-center" role="img" aria-label={`Round ${event.current_round} of ${event.round_count}`}>
      {rounds.map((status, index) => (
        <div key={index} className="flex items-center">
          {index > 0 && (
            <div
              className={`h-1 rounded-full ${rounds[index - 1] === 'completed' && status !== 'pending' ? 'bg-accent' : 'bg-line-subtle'}`}
              style={{ width: connector }}
            />
          )}
          {status === 'current' ? (
            <span className="relative flex size-7">
              <span className="absolute inline-flex size-full rounded-full bg-accent opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex size-7 rounded-full bg-accent" />
            </span>
          ) : status === 'completed' ? (
            <span className="inline-flex size-7 rounded-full bg-accent" />
          ) : (
            <span className="inline-flex size-6 rounded-full border-[3px] border-line-strong" />
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Header ─────────────────────────────────────────────────────

function LiveHeader({ event }: { event: TournamentEvent }) {
  const active = event.status === 'active';
  const draft = event.event_type === 'draft';
  const sets = draft ? (event.sets ?? []) : [];

  return (
    <header className="relative flex items-center gap-4 overflow-hidden border-b border-line-subtle bg-bg-sunken px-6 py-4">
      {/* The draft's set codes, faint, behind the header */}
      {sets.length > 0 && (
        <div className="games-tv-watermark" aria-hidden="true">
          {sets.map((set) => set.code).join(' ')}
        </div>
      )}

      <div className="games-tv-logo size-12">
        {event.custom_image ? <EventArt src={event.custom_image} /> : <Icon name="events" size={24} className="text-accent" />}
      </div>

      <div className="min-w-0 flex-1">
        <h1 className="games-tv-name truncate text-2xl">{event.name}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-secondary">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <Icon name="calendar" size={14} />
            {eventDate(event.event_date)}
          </span>
          <span className="whitespace-nowrap">{plural(event.players.length, 'player')}</span>
          {draft && event.game_mode ? <span className="games-tv-chip capitalize">{event.game_mode}</span> : null}
          {sets.length > 1 ? <span className="games-tv-chip games-tv-chip--accent">Chaos</span> : null}
        </div>
      </div>

      <div className="flex flex-shrink-0 items-center gap-4">
        {active && (
          <span className="games-tv-name text-lg text-text-tertiary">
            Round {event.current_round} of {event.round_count}
          </span>
        )}
        <RoundProgress event={event} />
        {active ? <span className="games-live-dot games-live-dot--beat" role="img" aria-label="Live" /> : <span className="size-3 rounded-full bg-line-strong" />}
      </div>
    </header>
  );
}

/** A draft's sets, under the header. */
function SetBanner({ event }: { event: TournamentEvent }) {
  if (event.event_type !== 'draft' || !event.sets || event.sets.length === 0) return null;
  const chaos = event.sets.length > 1;

  return (
    <div className="games-tv-scroll flex items-center gap-3 overflow-x-auto border-b border-line-subtle bg-bg-sunken px-6 py-2.5">
      <span className="type-label flex-shrink-0 text-text-tertiary">{chaos ? 'Drafting' : 'Set'}</span>
      <div className="flex flex-shrink-0 items-center gap-2">
        {event.sets.map((set) => (
          <span key={set.code} className="games-tv-chip games-tv-chip--set">
            <img className="games-set-icon games-set-icon--row" src={set.icon_svg_uri} alt="" />
            {set.name}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Standings ──────────────────────────────────────────────────

function StandingsPanel({ event, standings }: { event: TournamentEvent; standings: StandingsEntry[] }) {
  const completed = event.status === 'completed';
  const draft = event.event_type === 'draft';
  const hasResults = event.rounds.some((round) => round.results.length > 0);

  if (!hasResults) {
    return (
      <div className="flex h-full flex-col">
        <h2 className="games-tv-name border-b border-line-subtle px-5 py-4 text-lg">Standings</h2>
        <div className="flex flex-1 items-center justify-center p-6">
          <p className="games-tv-name text-lg text-text-tertiary">No results yet</p>
        </div>
      </div>
    );
  }

  // The round whose points ride beside the totals: the latest with results
  const latest = [...event.rounds].filter((round) => round.results.length > 0).sort((a, b) => b.round_number - a.round_number)[0];
  const champion = completed ? standings[0] : undefined;

  return (
    <div className="flex h-full flex-col">
      {champion && (
        <div className="border-b border-line-subtle bg-accent-soft px-5 py-5 text-center">
          <Icon name="crown" size={32} className="mx-auto mb-2 text-accent" />
          <p className="type-label mb-1 text-text-secondary">Champion</p>
          <p className="games-tv-name text-2xl text-accent">{champion.player_name}</p>
          <p className="games-tv-num mt-1 text-sm font-semibold text-text-secondary">
            {draft
              ? draftRecord(champion)
              : `${plural(champion.total_points, 'point')} · ${plural(champion.wins, 'win')} · ${plural(champion.kills, 'knockout')}`}
          </p>
        </div>
      )}

      <div className="flex items-baseline justify-between border-b border-line-subtle px-6 py-4">
        <h2 className="games-tv-name text-lg">{completed ? 'Final standings' : 'Standings'}</h2>
        <span className="type-label text-text-tertiary">{draft ? 'Record' : 'Points'}</span>
      </div>

      <div className="games-tv-scroll flex-1 overflow-y-auto">
        {standings.map((entry, index) => {
          const rank = index + 1;
          const delta = !draft && latest ? roundDelta(event, latest.round_number, entry.player_id) : null;
          const isChampion = completed && rank === 1;

          return (
            <div
              key={entry.player_id}
              className={`grid grid-cols-[2.5rem_3.5rem_1fr_auto] items-center border-b border-line-subtle px-6 py-4 last:border-b-0 ${
                isChampion ? 'bg-accent-soft' : ''
              }`}
            >
              <span className={`games-tv-num text-2xl ${rankColor(rank)}`}>{rank}</span>
              <Avatar name={entry.player_name} src={photoOf(event, entry.player_id)} size={40} decorative />
              <span className={`games-tv-name truncate text-xl ${isChampion ? 'text-accent' : rank <= 3 ? 'text-text-primary' : 'text-text-secondary'}`}>
                {entry.player_name}
              </span>
              <span className="flex items-center justify-end gap-2">
                <span className={`games-tv-num text-2xl ${isChampion ? 'text-accent' : 'text-text-primary'}`}>
                  {draft ? draftRecord(entry) : entry.total_points}
                </span>
                {delta !== null && delta > 0 && <span className="games-tv-num games-tv-gain text-sm">+{delta}</span>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** What a place in a pod is worth, for the room. */
function ScoringPanel() {
  const places: [string, number][] = [
    ['1st', 4],
    ['2nd', 3],
    ['3rd', 2],
    ['4th', 1],
  ];

  return (
    <div className="border-t border-line-subtle bg-bg-sunken px-6 py-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="games-tv-name text-base">Scoring</h3>
        <span className="type-label text-text-tertiary">Points</span>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {places.map(([place, points], index) => (
          <div key={place} className="rounded-sm bg-bg-surface px-3 py-2.5 text-center">
            <div className={`games-tv-num text-2xl ${rankColor(index + 1)}`}>{points}</div>
            <div className="type-label text-text-secondary">{place}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Pods ───────────────────────────────────────────────────────

/** A player in a pod that is waiting or over: their deck's art, name, deck, and the points they took. */
function PodPlayerCard({
  playerId,
  event,
  round,
  pod,
  isWinner,
}: {
  playerId: string;
  event: TournamentEvent;
  round: EventRound;
  pod: PodAssignment;
  isWinner: boolean;
}) {
  const name = nameOf(event, playerId);
  const deck = pod.player_decks[playerId];
  const hasDeck = Boolean(deck?.deck_name);
  const result = round.results.find((candidate) => candidate.player_id === playerId);
  const over = pod.match_status === 'completed';

  return (
    <div className={`flex items-center gap-4 rounded-sm p-3 ${isWinner ? 'games-tv-winner' : 'bg-bg-surface'}`}>
      {hasDeck && deck.commander_image_url ? (
        <div className="games-tv-art">
          <EventArt src={deck.commander_image_url} />
          <IdentityBar colors={deck.colors} flush className="games-tv-art__identity" />
        </div>
      ) : (
        <Avatar name={name} src={photoOf(event, playerId)} size={64} decorative />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {isWinner && <Icon name="crown" size={22} className="flex-shrink-0 text-accent" title="Winner" />}
          <span className={`games-tv-name truncate text-xl ${isWinner ? 'text-accent' : over ? 'text-text-secondary' : 'text-text-primary'}`}>{name}</span>
        </div>
        {hasDeck ? (
          <div className="mt-1 flex items-center gap-2">
            <span className="truncate text-sm text-text-secondary">{deck.deck_name}</span>
            {deck.colors?.length > 0 && <ManaPips colors={deck.colors} size={13} className="flex-shrink-0" />}
          </div>
        ) : (
          <span className="mt-1 block text-sm text-text-tertiary">Choosing a deck</span>
        )}
      </div>

      {result && event.event_type !== 'draft' && (
        <span className={`games-tv-num flex-shrink-0 text-lg ${isWinner ? 'text-accent' : 'text-signal-gain'}`}>+{result.total}</span>
      )}
    </div>
  );
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function lifeColor(life: number, eliminated: boolean): string {
  if (eliminated) return 'text-text-tertiary';
  if (life > 30) return 'text-signal-gain';
  if (life > 15) return 'text-signal-warn';
  return 'text-signal-loss';
}

/** A pod being played, as the table's phone reports it: the clock, and each player's life. */
function LivePodCard({ event, pod }: { event: TournamentEvent; pod: PodAssignment }) {
  const game = pod.live_game_state;
  if (!game) return null;

  return (
    <div className="space-y-1.5">
      <div className="mb-2 flex items-center justify-end gap-1.5 text-text-tertiary">
        <Icon name="timer" size={14} />
        <span className="games-tv-num text-sm font-semibold">{clock(game.elapsed_seconds)}</span>
      </div>

      {pod.player_ids.map((playerId) => {
        const state = game.player_states[playerId];
        if (!state) return null;
        const name = nameOf(event, playerId);
        const deck = pod.player_decks[playerId];
        const killer = state.eliminated_by_player_id ? nameOf(event, state.eliminated_by_player_id) : null;

        return (
          <div key={playerId} className={`flex items-center gap-3 rounded-sm bg-bg-surface px-3 py-2 ${state.eliminated ? 'opacity-50' : ''}`}>
            {state.eliminated ? (
              <Icon name="skull" size={16} className="flex-shrink-0 text-text-tertiary" title="Out" />
            ) : (
              <span className="games-live-dot flex-shrink-0" role="img" aria-label="Playing" />
            )}

            <Avatar name={name} src={photoOf(event, playerId)} size={32} decorative className={state.eliminated ? 'flex-shrink-0 grayscale' : 'flex-shrink-0'} />

            <div className="min-w-0 flex-1">
              <div className={`truncate text-sm font-semibold ${state.eliminated ? 'text-text-tertiary line-through' : 'text-text-primary'}`}>{name}</div>
              {deck && <div className="truncate text-xs text-text-tertiary">{deck.deck_name}</div>}
            </div>

            <span className={`games-tv-name min-w-10 flex-shrink-0 text-right text-xl tabular-nums ${lifeColor(state.life, state.eliminated)}`}>
              {state.life}
            </span>

            {state.eliminated && (
              <span className="w-24 flex-shrink-0 truncate text-right text-xs text-text-tertiary">
                {state.elimination_type === 'scoop' ? 'Scooped' : killer ? `Out to ${killer}` : 'Out'}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Rounds ─────────────────────────────────────────────────────

function RoundCard({ event, round, isCurrent }: { event: TournamentEvent; round: EventRound; isCurrent: boolean }) {
  const completed = round.status === 'completed';
  const inProgress = round.status === 'in_progress';
  const pending = round.status === 'pending';

  // A round still to come is one line
  if (pending && !isCurrent) {
    return (
      <div className="flex items-center gap-3 rounded-sm bg-bg-sunken px-4 py-2.5 text-text-tertiary">
        <Icon name="timer" size={14} />
        <span className="games-tv-name text-sm">Round {round.round_number}</span>
        <span className="type-caption">Pending</span>
      </div>
    );
  }

  // A round that is over is one line with who won its pods
  if (completed && !isCurrent) {
    const winners = round.pods
      .map((pod) => eventPodWinner(round, pod))
      .filter((id): id is string => id !== null)
      .map((id) => nameOf(event, id));

    return (
      <div className="flex items-center gap-3 rounded-sm bg-bg-sunken px-4 py-3">
        <span className="games-tv-name text-sm text-text-secondary">Round {round.round_number}</span>
        <StateChip state="complete" />
        {winners.length > 0 && <span className="games-tv-name ml-auto max-w-[300px] truncate text-xs text-text-tertiary">{winners.join(' · ')}</span>}
      </div>
    );
  }

  return (
    <div className={`rounded-md bg-bg-surface p-5 ${isCurrent && inProgress ? 'games-tv-round--live' : 'games-tv-round'}`}>
      <div className="mb-4 flex items-center gap-3">
        <h3 className={`games-tv-name text-lg ${isCurrent ? 'text-text-primary' : 'text-text-secondary'}`}>Round {round.round_number}</h3>
        {inProgress && isCurrent && <LiveBadge />}
        {completed && <StateChip state="complete" />}
        {pending && <StateChip state="pending" />}
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {round.pods.map((pod) => {
          const winner = eventPodWinner(round, pod);
          const live = pod.match_status === 'in_progress';
          const over = pod.match_status === 'completed';
          const duel = event.event_type === 'draft' && pod.player_ids.length === 2;

          return (
            <div key={pod.pod_index} className={`rounded-sm p-4 ${live ? 'games-tv-pod--live' : 'games-tv-pod'}`}>
              <div className="mb-3 flex items-center justify-between">
                <span className={`type-label ${isCurrent && !completed ? 'text-accent' : 'text-text-tertiary'}`}>{eventPodName(event, pod.pod_index)}</span>
                {live && <LiveBadge />}
                {over && <StateChip state="complete" />}
                {pod.match_status === 'pending' && <span className="type-caption text-text-tertiary">Pending</span>}
              </div>

              {live && pod.live_game_state ? (
                <LivePodCard event={event} pod={pod} />
              ) : duel ? (
                <div className="flex items-center justify-center gap-4">
                  {pod.player_ids.map((playerId, index) => {
                    const won = winner === playerId;
                    const lost = over && !won;
                    return (
                      <div key={playerId} className="contents">
                        {index === 1 && <span className="games-tv-name text-lg text-text-tertiary">vs</span>}
                        <div className={`flex items-center gap-3 rounded-sm px-4 py-3 ${won ? 'games-tv-winner' : 'bg-bg-surface'} ${lost ? 'opacity-50' : ''}`}>
                          {won && <Icon name="crown" size={22} className="text-accent" title="Winner" />}
                          <Avatar name={nameOf(event, playerId)} src={photoOf(event, playerId)} size={48} decorative />
                          <span className={`games-tv-name text-xl ${won ? 'text-accent' : lost ? 'text-text-tertiary' : 'text-text-primary'}`}>
                            {nameOf(event, playerId)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {pod.player_ids.map((playerId) => (
                    <PodPlayerCard key={playerId} playerId={playerId} event={event} round={round} pod={pod} isWinner={winner === playerId} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RoundTimeline({ event }: { event: TournamentEvent }) {
  if (event.rounds.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="games-tv-name text-lg text-text-tertiary">No rounds yet</p>
      </div>
    );
  }

  return (
    <div className="games-tv-scroll h-full space-y-4 overflow-y-auto p-5">
      {event.rounds.map((round) => (
        <RoundCard key={round.round_number} event={event} round={round} isCurrent={round.round_number === event.current_round && event.status === 'active'} />
      ))}
    </div>
  );
}

/** Along the bottom while games are on: which pods, and who is in them. */
function LiveFooter({ event }: { event: TournamentEvent }) {
  const pods = podsInProgress(event);
  if (pods.length === 0) return null;

  return (
    <footer className="flex items-center gap-4 overflow-x-auto border-t border-line-subtle bg-bg-sunken px-6 py-3">
      <LiveBadge className="flex-shrink-0" />
      <div className="flex min-w-0 flex-1 items-center gap-6">
        {pods.map(({ round, pod }) => (
          <div key={`r${round.round_number}-p${pod.pod_index}`} className="flex flex-shrink-0 items-center gap-2">
            <span className="type-label text-text-tertiary">{eventPodName(event, pod.pod_index)}</span>
            <span className="text-sm text-text-secondary">{pod.player_ids.map((playerId) => nameOf(event, playerId)).join(' vs ')}</span>
          </div>
        ))}
      </div>
    </footer>
  );
}

// ─── Before the event starts ────────────────────────────────────

function TVSplashScreen({ event }: { event: TournamentEvent }) {
  return (
    <div className="games-tv relative flex min-h-screen flex-col items-center justify-center overflow-hidden">
      <div className="games-tv-logo mb-10 size-56">
        {event.custom_image ? <EventArt src={event.custom_image} /> : <Icon name="events" size={96} className="text-accent" />}
      </div>

      <h1 className="games-tv-name games-tv-title mb-5 px-6 text-center">{event.name}</h1>

      <div className="mb-16 flex items-center gap-6 text-2xl text-text-secondary">
        <span className="flex items-center gap-2">
          <Icon name="calendar" size={24} className="text-accent" />
          {eventDate(event.event_date)}
        </span>
        <span>{plural(event.players.length, 'player')}</span>
        <span>{plural(event.round_count, 'round')}</span>
      </div>

      {/* The five colours take turns to glow while the room waits */}
      <div className="mb-6 flex gap-4" aria-hidden="true">
        {['W', 'U', 'B', 'R', 'G'].map((color, index) => (
          <span key={color} className="games-tv-mana" style={{ animationDelay: `${index * 0.2}s` }}>
            <ManaPips colors={color} size={40} />
          </span>
        ))}
      </div>

      <p className="games-tv-name games-tv-waiting text-2xl text-text-tertiary">Starting soon</p>

      <div className="absolute bottom-8 flex items-center gap-2 text-text-secondary">
        <img src="/logo.png" alt="" className="size-8 object-contain" />
        <span className="games-tv-name text-sm">PodPal</span>
      </div>
    </div>
  );
}

// ─── The page ───────────────────────────────────────────────────

export function EventLiveView() {
  const { eventId } = useParams<{ eventId: string }>();
  const [event, setEvent] = useState<TournamentEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initialLoad, setInitialLoad] = useState(true);

  const [animationState, setAnimationState] = useState<'none' | 'shuffle' | 'reseed' | 'closing'>('none');
  const [previousStandings, setPreviousStandings] = useState<StandingsEntry[] | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevRoundRef = useRef<number>(0);

  // Whether a load has ever succeeded: a ref, so the poll's closure reads the truth
  const hasLoadedRef = useRef(false);
  // The latest event, for the poll to read the standings it is about to replace
  const eventRef = useRef<TournamentEvent | null>(null);
  eventRef.current = event;

  // Ask again every three seconds
  useEffect(() => {
    if (!eventId) return;

    const fetchLive = async () => {
      try {
        const data = await eventApi.getLive(eventId);

        // A change of state since the last answer plays its cinematic
        if (prevStatusRef.current !== null) {
          const standingsBefore = () => {
            const current = eventRef.current;
            if (current) setPreviousStandings(byPoints(current.standings));
          };
          if (prevStatusRef.current === 'setup' && data.status === 'active') {
            setAnimationState('shuffle');
          } else if (data.current_round > prevRoundRef.current && prevRoundRef.current > 0) {
            standingsBefore();
            setAnimationState('reseed');
          } else if (prevStatusRef.current === 'active' && data.status === 'completed') {
            standingsBefore();
            setAnimationState('closing');
          }
        }

        prevStatusRef.current = data.status;
        prevRoundRef.current = data.current_round;
        setEvent(data);
        setError(null);
        hasLoadedRef.current = true;
      } catch (err) {
        console.error('Live view polling error:', err);
        // A failed poll after a good one keeps what is on screen
        if (!hasLoadedRef.current) setError('Event not found');
      } finally {
        setInitialLoad(false);
      }
    };

    fetchLive();
    const interval = setInterval(fetchLive, 3000);
    return () => clearInterval(interval);
  }, [eventId]);

  if (initialLoad) {
    return (
      <div className="games-tv flex min-h-screen items-center justify-center" role="status" aria-label="Loading">
        <span className="pp-spinner size-12" />
      </div>
    );
  }

  if (error && !event) {
    return (
      <div className="games-tv flex min-h-screen flex-col items-center justify-center gap-4">
        <Icon name="events" size={48} className="text-text-tertiary" />
        <p className="games-tv-name text-2xl text-text-secondary">{error}</p>
      </div>
    );
  }

  if (!event) return null;

  if (event.status === 'setup' && animationState === 'none') {
    return <TVSplashScreen event={event} />;
  }

  // A cinematic takes the whole screen under the header
  if (animationState !== 'none') {
    return (
      <div className="games-tv flex min-h-screen flex-col overflow-hidden">
        <LiveHeader event={event} />
        <SetBanner event={event} />
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <TVCinematicAnimation
            event={event}
            animationType={animationState}
            previousStandings={previousStandings ?? undefined}
            onComplete={() => setAnimationState('none')}
          />
        </div>
      </div>
    );
  }

  const standings = byPoints(event.standings);

  return (
    <div className="games-tv flex min-h-screen flex-col overflow-hidden">
      <LiveHeader event={event} />
      <SetBanner event={event} />

      {/* Standings beside the rounds on a wide screen; stacked on a phone */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[35%_1fr]">
        <div className="flex flex-col overflow-hidden border-b border-line-subtle md:border-b-0 md:border-r">
          <div className="games-tv-scroll min-h-0 flex-1 overflow-y-auto">
            <StandingsPanel event={event} standings={standings} />
          </div>
          {event.event_type !== 'draft' && <ScoringPanel />}
        </div>

        <div className="games-tv-scroll overflow-y-auto">
          <RoundTimeline event={event} />
        </div>
      </div>

      <LiveFooter event={event} />
    </div>
  );
}
