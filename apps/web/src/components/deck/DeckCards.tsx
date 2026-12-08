import {
  DECKLIST_GROUP_OPTIONS,
  DECKLIST_SORT_OPTIONS,
  DECKLIST_SOURCE_NAMES,
  buildDecklistSections,
  countCards,
  listedCards,
  normalizeDecklistView,
  type Decklist,
  type DecklistView,
} from '@podpal/core';
import { useMemo, useState } from 'react';

import { Chip, Field, IconButton, Segmented, Sheet } from '../../ui';
import { CardGrid } from './CardGrid';
import { CardList } from './CardList';
import { formatListDate } from './dates';

interface DeckCardsProps {
  decklist: Decklist;
  isOwner: boolean;
  /** Opens the owner's list controls. */
  onManage: () => void;
}

const LIST_VIEW_KEY = 'podpal_decklist_view';

function savedView(): DecklistView {
  try {
    return normalizeDecklistView(JSON.parse(localStorage.getItem(LIST_VIEW_KEY) || '{}'));
  } catch {
    return normalizeDecklistView(null);
  }
}

/** The list as card faces or as lines with their mana costs, grouped and sorted the way the player last chose. */
export function DeckCards({ decklist, isOwner, onManage }: DeckCardsProps) {
  const [view, setView] = useState(savedView);
  const [choosing, setChoosing] = useState(false);

  const updateView = (next: Partial<DecklistView>) => {
    const merged = { ...view, ...next };
    setView(merged);
    try {
      localStorage.setItem(LIST_VIEW_KEY, JSON.stringify(merged));
    } catch {
      // Private mode: the choice lasts as long as the page
    }
  };

  const sections = useMemo(() => {
    const built = buildDecklistSections(listedCards(decklist.cards), view.group, view.sort);
    // Ungrouped, the list is one run of cards from the commander on
    if (view.group !== 'none' || built.length === 0) return built;
    const cards = built.flatMap((section) => section.cards);
    return [{ key: 'deck', title: 'Deck', cards, count: countCards(cards) }];
  }, [decklist, view]);
  const source = DECKLIST_SOURCE_NAMES[decklist.source] || decklist.source;

  return (
    <>
      <div className="mt-[13px] mb-[5px] flex items-center gap-2">
        <IconButton icon="sliders" label="Group and sort" variant="plain" size="s" iconSize={16} className="-ml-2.5 text-text-secondary" onClick={() => setChoosing(true)} />
        <IconButton
          icon={view.show === 'list' ? 'deck' : 'list'}
          label={view.show === 'list' ? 'Show as cards' : 'Show as list'}
          variant="plain"
          size="s"
          iconSize={16}
          className="-ml-2 text-text-secondary"
          onClick={() => updateView({ show: view.show === 'list' ? 'cards' : 'list' })}
        />
        <span className="flex-1" />
        {isOwner && decklist.visibility === 'hidden' ? <Chip className="h-[26px]">Hidden</Chip> : null}
        <Chip icon="link" href={decklist.url} target="_blank" className="h-[26px]">
          {source}
        </Chip>
        {isOwner ? <IconButton icon="more" label="List" variant="plain" size="s" className="-mr-2.5" onClick={onManage} /> : null}
      </div>

      {isOwner && decklist.last_error ? (
        <p className="mb-2 type-caption text-signal-warn">
          Last refresh failed {formatListDate(decklist.last_error_at)}: {decklist.last_error}
        </p>
      ) : null}

      {sections.map((section, index) => (
        <section key={section.key}>
          {/* The commander heads the list as its first card, without a heading of its own; so does an ungrouped list */}
          {index === 0 && (section.key === 'commander' || section.key === 'deck') ? (
            <h3 className="sr-only">{section.title}</h3>
          ) : (
            <h3 className="stats-grp">
              {section.title}
              <b>{section.count}</b>
            </h3>
          )}
          {view.show === 'list' ? (
            <CardList cards={section.cards} />
          ) : (
            <CardGrid cards={section.cards.map((card) => ({ key: `${card.board}-${card.name_key}`, name: card.name, card }))} />
          )}
        </section>
      ))}

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Group and sort">
        <div className="grid gap-4">
          <Field label="Group">
            <Segmented options={DECKLIST_GROUP_OPTIONS} value={view.group} onChange={(group) => updateView({ group })} label="Group" />
          </Field>
          <Field label="Sort">
            <Segmented options={DECKLIST_SORT_OPTIONS} value={view.sort} onChange={(sort) => updateView({ sort })} label="Sort" />
          </Field>
        </div>
      </Sheet>
    </>
  );
}
