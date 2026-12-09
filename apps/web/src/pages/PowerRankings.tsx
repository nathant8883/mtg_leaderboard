import { filterRankings, powerFilters, powerText, preconDivider, type PowerFilter } from '@podpal/core';
import { Fragment, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useBack } from '../components/events/useBack';
import { useLoad } from '../components/pod-dynamics/useLoad';
import { PowerStrip } from '../components/power/PowerStrip';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { powerApi } from '../services/api';
import { ArtThumb, Chip, Elo, EmptyState, Group, LoadFailed, Loading, Row, TopBar } from '../ui';

/** The pod's decks by power, highest first; `?deck=` tints the deck it was opened from. */
export function PowerRankings() {
  const [params] = useSearchParams();
  const from = params.get('deck');
  const { currentPlayer } = useAuth();
  const viewerId = currentPlayer?.id ?? null;
  const back = useBack(routes.stats('decks'));

  const [filter, setFilter] = useState<PowerFilter>('all');
  const [season, setSeason] = useState(false);
  const { data, loading, failed, retry } = useLoad(
    () => powerApi.rankings(season ? 'current' : 'all'),
    [season, currentPlayer?.current_pod_id],
    'power-rankings',
  );

  const filters = data ? powerFilters(data.decks) : [];
  // A bracket chip that the season's decks no longer have falls back to every deck
  const active: PowerFilter = filters.some((f) => f.value === filter) ? filter : 'all';
  const rows = data ? filterRankings(data.decks, active, viewerId) : [];
  const divider = preconDivider(rows, data?.precons);
  const preconRow = data?.precons ? (
    <div className="stats-power-precon-row">
      <span>Precon</span>
      <b>{powerText(data.precons.median)}</b>
    </div>
  ) : null;

  return (
    <>
      <TopBar onBack={back} title="Power" />
      {loading ? (
        <Loading className="min-h-0 py-10" />
      ) : failed || !data ? (
        <LoadFailed onRetry={retry} className="mt-5" />
      ) : (
        <>
          <div className="stats-power-chips">
            {filters.map((f) => (
              <Chip key={f.value} on={active === f.value} onClick={() => setFilter(f.value)}>
                {f.label}
              </Chip>
            ))}
            {data.current_season ? (
              <Chip on={season} onClick={() => setSeason((on) => !on)}>
                {data.current_season.label}
              </Chip>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <EmptyState icon="deck" title="No decks yet" className="mt-5" />
          ) : (
            <>
              <PowerStrip
                dots={rows.map(({ deck }) => ({ deck_id: deck.deck_id, player_id: deck.player_id, power: deck.power }))}
                viewerId={viewerId}
                rank
                mark={data.precons?.median}
              />
              <Group className="mt-5">
                {rows.map(({ deck, rank }, index) => (
                  <Fragment key={deck.deck_id}>
                    {index === divider ? preconRow : null}
                    <Row
                      className={deck.deck_id === from ? 'stats-power-row--from' : undefined}
                      rank={rank}
                      leading={<ArtThumb src={deck.commander_image_url} width={56} />}
                      title={deck.deck_name}
                      sub={
                        <>
                          {deck.player_name}
                          {deck.bracket != null ? <span className="stats-power-tag">B{deck.bracket}</span> : null}
                        </>
                      }
                      trailing={<Elo value={powerText(deck.power)} />}
                      to={routes.deck(deck.deck_id, 'power')}
                    />
                  </Fragment>
                ))}
                {divider === rows.length ? preconRow : null}
              </Group>
            </>
          )}
        </>
      )}
    </>
  );
}
