import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { isAxiosError } from 'axios';
import { DeckBracketTab, DeckStatsTab } from './DeckStatsPanels';
import { decklistApi, type Decklist, type DecklistCard, type DecklistChange, type DecklistVersion } from '../services/api';

interface DecklistModalProps {
  deckId: string;
  deckName: string;
  isOwner: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

const SOURCE_NAMES: Record<string, string> = { moxfield: 'Moxfield', manabox: 'ManaBox', archidekt: 'Archidekt' };

const BOARD_TITLES: Record<string, string> = {
  commander: 'Commander',
  companion: 'Companion',
  oathbreaker: 'Oathbreaker',
  signature_spell: 'Signature Spell',
  sideboard: 'Sideboard',
  maybeboard: 'Maybeboard',
};
// Not part of the deck that's played
const LEFT_OFF_LIST = new Set(['maybeboard', 'sideboard']);

const BOARD_ORDER = ['commander', 'oathbreaker', 'signature_spell', 'companion', 'mainboard', 'sideboard', 'maybeboard'];

// Mainboard groups, most specific first ("Artifact Creature" is a creature, "Artifact Land" a land)
const TYPE_GROUPS: [string, string][] = [
  ['Creature', 'Creatures'],
  ['Planeswalker', 'Planeswalkers'],
  ['Battle', 'Battles'],
  ['Land', 'Lands'],
  ['Instant', 'Instants'],
  ['Sorcery', 'Sorceries'],
  ['Artifact', 'Artifacts'],
  ['Enchantment', 'Enchantments'],
];

function typeGroup(card: DecklistCard): string {
  const front = (card.type_line || '').split('//')[0];
  for (const [type, title] of TYPE_GROUPS) {
    if (front.includes(type)) return title;
  }
  return 'Other';
}

function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  // The API sends UTC without a zone marker
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
}

function formatDate(value?: string | null): string {
  const d = parseDate(value);
  return d ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}

function count(cards: DecklistCard[]): number {
  return cards.reduce((sum, c) => sum + c.quantity, 0);
}

interface Section {
  key: string;
  title: string;
  cards: DecklistCard[];
}

type GroupBy = 'type' | 'mana' | 'color' | 'none';
type SortBy = 'name' | 'mana';

const GROUP_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: 'type', label: 'Type' },
  { value: 'mana', label: 'Mana value' },
  { value: 'color', label: 'Color' },
  { value: 'none', label: 'None' },
];
const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'mana', label: 'Mana value' },
];
const COLOR_GROUPS: [string, string][] = [
  ['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['M', 'Multicolor'], ['C', 'Colorless'],
];

function isLand(card: DecklistCard): boolean {
  return (card.type_line || '').split('//')[0].includes('Land');
}

// One key and title per card for the chosen grouping, and the order the groups come in
function groupOf(card: DecklistCard, group: GroupBy): string {
  if (group === 'type') return typeGroup(card);
  if (group === 'none') return 'Deck';
  if (isLand(card)) return 'Lands';
  if (group === 'mana') {
    const mv = Math.floor(card.mana_value ?? 0);
    return mv >= 7 ? '7+' : String(mv);
  }
  const colors = card.colors || [];
  const key = colors.length > 1 ? 'M' : colors[0] || 'C';
  return COLOR_GROUPS.find(([k]) => k === key)?.[1] || 'Colorless';
}

function groupOrder(group: GroupBy): string[] {
  if (group === 'type') return [...TYPE_GROUPS.map(([, title]) => title), 'Other'];
  if (group === 'mana') return ['0', '1', '2', '3', '4', '5', '6', '7+', 'Lands'];
  if (group === 'color') return [...COLOR_GROUPS.map(([, title]) => title), 'Lands'];
  return ['Deck'];
}

function groupTitle(group: GroupBy, key: string): string {
  return group === 'mana' && key !== 'Lands' ? `Mana value ${key}` : key;
}

function buildSections(cards: DecklistCard[], group: GroupBy = 'type', sort: SortBy = 'name'): Section[] {
  const byName = (a: DecklistCard, b: DecklistCard) => a.name.localeCompare(b.name);
  const compare = sort === 'mana'
    ? (a: DecklistCard, b: DecklistCard) => (a.mana_value ?? 0) - (b.mana_value ?? 0) || byName(a, b)
    : byName;
  const sections: Section[] = [];
  const boards = [...new Set(cards.map(c => c.board))].sort(
    (a, b) => (BOARD_ORDER.indexOf(a) + 1 || 99) - (BOARD_ORDER.indexOf(b) + 1 || 99)
  );
  for (const board of boards) {
    const boardCards = cards.filter(c => c.board === board).sort(compare);
    if (board === 'mainboard') {
      for (const key of groupOrder(group)) {
        const groupCards = boardCards.filter(c => groupOf(c, group) === key);
        if (groupCards.length) sections.push({ key: `main-${key}`, title: groupTitle(group, key), cards: groupCards });
      }
    } else {
      const title = BOARD_TITLES[board] || board.replace(/_/g, ' ').replace(/^\w/, ch => ch.toUpperCase());
      sections.push({ key: board, title, cards: boardCards });
    }
  }
  return sections;
}

function ListSelect<T extends string>({ id, label, value, options, onChange }: {
  id: string; label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-1.5 text-[12px] text-[#909296] font-semibold">
      {label}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="py-1.5 pl-2 pr-1 rounded-[6px] bg-[#25262B] border border-[#2C2E33] text-[#C1C2C5] text-[13px] focus:outline-none focus:border-[#667eea]"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

const LIST_VIEW_KEY = 'podpal_decklist_view';

function savedView(): { group: GroupBy; sort: SortBy } {
  try {
    const v = JSON.parse(localStorage.getItem(LIST_VIEW_KEY) || '{}');
    return {
      group: GROUP_OPTIONS.some(o => o.value === v.group) ? v.group : 'type',
      sort: SORT_OPTIONS.some(o => o.value === v.sort) ? v.sort : 'name',
    };
  } catch {
    return { group: 'type', sort: 'name' };
  }
}

const MANA_SYMBOL = /\{([^}]+)\}/g;

function ManaCost({ card }: { card: DecklistCard }) {
  if (!card.mana_cost) return null;
  // Split cards show both halves; double-faced cards show the face you cast
  const faces = card.layout === 'split' ? card.mana_cost.split(' // ') : [card.mana_cost.split(' // ')[0]];
  if (!faces.some(Boolean)) return null;
  return (
    <span className="ml-auto pl-2 flex-shrink-0 self-center flex items-center gap-[2px] text-[12px] leading-none" aria-label={card.mana_cost}>
      {faces.map((face, i) => (
        <span key={i} className="flex items-center gap-[2px]">
          {i > 0 && <span className="text-[#666] px-0.5">//</span>}
          {[...face.matchAll(MANA_SYMBOL)].map((m, j) => (
            <i key={j} className={`ms ms-cost ms-${m[1].toLowerCase().replace('/', '')}`} title={`{${m[1]}}`} />
          ))}
        </span>
      ))}
    </span>
  );
}

function GameChangerIcon() {
  return (
    <span className="flex-shrink-0 self-center text-[#f59e0b]" title="Game Changer" role="img" aria-label="Game Changer">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
      </svg>
    </span>
  );
}

function ChangeLine({ change, sign }: { change: DecklistChange; sign: '+' | '−' }) {
  const color = sign === '+' ? 'text-[#33D9B2]' : 'text-[#ef4444]';
  const board = change.board !== 'mainboard' ? BOARD_TITLES[change.board] || change.board : null;
  return (
    <div className="flex items-baseline gap-2 text-[13px] leading-6">
      <span className={`${color} font-semibold w-8 flex-shrink-0 text-right`}>{sign}{change.quantity}</span>
      <span className="text-[#C1C2C5]">{change.name}</span>
      {board && <span className="text-[#666] text-[11px] uppercase">{board}</span>}
    </div>
  );
}

type Tab = 'list' | 'stats' | 'bracket' | 'history';

const TAB_TITLES: Record<Tab, string> = { list: 'List', stats: 'Stats', bracket: 'Bracket', history: 'History' };

function TabBar({ tabs, tab, setTab, version }: { tabs: Tab[]; tab: Tab; setTab: (t: Tab) => void; version?: number }) {
  return (
    <div className="flex gap-1 mb-4 border-b border-[#2C2E33] overflow-x-auto">
      {tabs.map(t => (
        <button
          key={t}
          type="button"
          onClick={() => setTab(t)}
          className={`py-2 px-3 text-sm font-semibold bg-transparent border-0 cursor-pointer -mb-px whitespace-nowrap ${
            tab === t ? 'text-white' : 'text-[#909296] hover:text-white'
          }`}
          style={{ borderBottom: `2px solid ${tab === t ? '#667eea' : 'transparent'}` }}
        >
          {t === 'history' && version ? `History (${version})` : TAB_TITLES[t]}
        </button>
      ))}
    </div>
  );
}

function DecklistModal({ deckId, deckName, isOwner, onClose, onChanged }: DecklistModalProps) {
  const [decklist, setDecklist] = useState<Decklist | null>(null);
  const [versions, setVersions] = useState<DecklistVersion[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [editingLink, setEditingLink] = useState(false);
  const [tab, setTab] = useState<Tab>('list');
  const [openVersion, setOpenVersion] = useState<number | null>(null);
  const backdropPressed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await decklistApi.get(deckId);
        if (!cancelled) setDecklist(data);
      } catch {
        if (!cancelled) setError('Couldn’t load the decklist.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [deckId]);

  const [stamp, setStamp] = useState(0);
  const hasList = !!decklist;
  useEffect(() => {
    if (tab !== 'history' || !hasList) return;
    let cancelled = false;
    decklistApi.versions(deckId)
      .then(v => { if (!cancelled) { setVersions(v); setOpenVersion(v[0]?.number ?? null); } })
      .catch(() => { if (!cancelled) setError('Couldn’t load the history.'); });
    return () => { cancelled = true; };
  }, [tab, deckId, hasList, stamp]);

  const [view, setView] = useState(savedView);
  const updateView = (next: Partial<typeof view>) => {
    const merged = { ...view, ...next };
    setView(merged);
    try { localStorage.setItem(LIST_VIEW_KEY, JSON.stringify(merged)); } catch { /* private mode */ }
  };
  const sections = useMemo(
    () => buildSections((decklist?.cards || []).filter(c => !LEFT_OFF_LIST.has(c.board)), view.group, view.sort),
    [decklist, view]
  );

  const run = async (label: string, action: () => Promise<Decklist | null>) => {
    setBusy(label);
    setError('');
    try {
      const result = await action();
      setDecklist(result);
      setVersions(null);
      setStamp(n => n + 1);
      onChanged?.();
      return true;
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : null;
      setError(typeof detail === 'string' ? detail : 'Something went wrong.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const handleLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const ok = await run('link', () => decklistApi.link(deckId, url.trim()));
    if (ok) {
      setUrl('');
      setEditingLink(false);
      setTab('list');
    }
  };

  const handleRefresh = () => run('refresh', () => decklistApi.refresh(deckId));

  const handleVisibility = (visibility: 'shown' | 'hidden') => {
    if (!decklist || decklist.visibility === visibility) return;
    run('visibility', () => decklistApi.setVisibility(deckId, visibility));
  };

  const handleUnlink = async () => {
    if (!window.confirm(`Unlink the decklist from "${deckName}"? Its history goes too.`)) return;
    await run('unlink', async () => { await decklistApi.unlink(deckId); return null; });
  };

  const sourceName = decklist ? SOURCE_NAMES[decklist.source] || decklist.source : '';
  const showLinkForm = isOwner && (!decklist || editingLink);
  const buttonClass = 'py-2 px-3 rounded-[6px] text-[13px] font-semibold border border-[#2C2E33] bg-[#25262B] text-[#C1C2C5] cursor-pointer transition-all hover:border-[#667eea] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed';

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-stretch md:items-start justify-center md:pt-12 bg-black/70 backdrop-blur-[4px]"
      onMouseDown={(e) => { backdropPressed.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        if (backdropPressed.current && e.target === e.currentTarget) onClose();
        backdropPressed.current = false;
      }}
    >
      <div
        className="bg-[#1a1b1e] border border-[#2c2e33] md:rounded-[16px] w-full md:w-[95%] md:max-w-[720px] flex flex-col shadow-[0_8px_32px_rgba(0,0,0,0.5)] max-h-full md:max-h-[calc(100vh-96px)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#2c2e33]">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white m-0 truncate">{deckName}</h2>
            {decklist && (
              <div className="text-[12px] text-[#909296] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <a href={decklist.url} target="_blank" rel="noopener noreferrer" className="text-[#667eea] no-underline hover:underline">
                  {sourceName} ↗
                </a>
                <span>·</span>
                <span>{decklist.card_count} cards</span>
                <span>·</span>
                <span>Checked {formatDate(decklist.last_checked_at)}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="bg-transparent border-none text-[#9ca3af] text-2xl cursor-pointer p-1 leading-none hover:text-white"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Owner controls */}
        {isOwner && !loading && (
          <div className="px-5 py-3 border-b border-[#2c2e33] flex flex-col gap-3">
            {showLinkForm ? (
              <form onSubmit={handleLink} className="flex flex-col gap-2">
                <label htmlFor="decklist-url" className="text-[#C1C2C5] text-sm font-semibold">
                  Moxfield, ManaBox or Archidekt link
                </label>
                <div className="flex gap-2">
                  <input
                    id="decklist-url"
                    type="url"
                    inputMode="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://moxfield.com/decks/…"
                    className="flex-1 min-w-0 p-2.5 rounded-[6px] bg-[#25262B] border border-[#2C2E33] text-[#C1C2C5] text-sm focus:outline-none focus:border-[#667eea]"
                    disabled={!!busy}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="py-2 px-4 rounded-[6px] text-[13px] font-semibold border-none text-white cursor-pointer bg-[linear-gradient(135deg,#667eea_0%,#764ba2_100%)] disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!!busy || !url.trim()}
                  >
                    {busy === 'link' ? 'Linking…' : 'Link'}
                  </button>
                  {decklist && (
                    <button type="button" className={buttonClass} onClick={() => { setEditingLink(false); setUrl(''); }} disabled={!!busy}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            ) : decklist && (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex rounded-[6px] border border-[#2C2E33] overflow-hidden" role="group" aria-label="Who can see the list">
                  {(['shown', 'hidden'] as const).map(v => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => handleVisibility(v)}
                      disabled={!!busy}
                      aria-pressed={decklist.visibility === v}
                      className={`py-2 px-3 text-[13px] font-semibold border-none cursor-pointer transition-all disabled:cursor-not-allowed ${
                        decklist.visibility === v ? 'bg-[#667eea] text-white' : 'bg-[#25262B] text-[#909296] hover:text-white'
                      }`}
                    >
                      {v === 'shown' ? 'Shown' : 'Hidden'}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button type="button" className={buttonClass} onClick={handleRefresh} disabled={!!busy}>
                    {busy === 'refresh' ? 'Refreshing…' : 'Refresh'}
                  </button>
                  <button type="button" className={buttonClass} onClick={() => setEditingLink(true)} disabled={!!busy}>
                    Change link
                  </button>
                  <button type="button" className={`${buttonClass} !text-[#ef4444]`} onClick={handleUnlink} disabled={!!busy}>
                    Unlink
                  </button>
                </div>
              </div>
            )}
            {decklist?.last_error && !error && (
              <div className="text-[13px] text-[#f59e0b]">
                Last refresh failed {formatDate(decklist.last_error_at)}: {decklist.last_error}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mx-5 mt-3 p-3 rounded-[8px] bg-[rgba(239,68,68,0.12)] text-[#ef4444] text-[13px]">{error}</div>
        )}

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 flex-1">
          {loading ? (
            <div className="text-[#909296] text-sm py-8 text-center">Loading…</div>
          ) : !decklist ? (
            !isOwner && (
              <>
                <TabBar tabs={['stats', 'bracket']} tab={tab === 'list' || tab === 'history' ? 'stats' : tab} setTab={setTab} />
                {tab === 'bracket' ? <DeckBracketTab deckId={deckId} /> : <DeckStatsTab deckId={deckId} />}
              </>
            )
          ) : (
            <>
              <TabBar tabs={['list', 'stats', 'bracket', 'history']} tab={tab} setTab={setTab} version={decklist.version} />
              {tab === 'stats' ? (
                <DeckStatsTab key={`s-${decklist.version}`} deckId={deckId} />
              ) : tab === 'bracket' ? (
                <DeckBracketTab key={`b-${decklist.version}`} deckId={deckId} />
              ) : tab === 'list' ? (
                <>
                <div className="flex items-center gap-3 mb-3 flex-wrap">
                  <ListSelect id="decklist-group" label="Group" value={view.group} options={GROUP_OPTIONS} onChange={group => updateView({ group })} />
                  <ListSelect id="decklist-sort" label="Sort" value={view.sort} options={SORT_OPTIONS} onChange={sort => updateView({ sort })} />
                </div>
                <div className="md:columns-2 md:gap-8">
                  {sections.map(section => (
                    <div key={section.key} className="break-inside-avoid mb-4">
                      <div className="flex items-baseline justify-between text-[12px] uppercase tracking-[0.5px] text-[#909296] font-semibold mb-1">
                        <span>{section.title}</span>
                        <span>{count(section.cards)}</span>
                      </div>
                      {section.cards.map(card => (
                        <div key={`${card.board}-${card.name_key}`} className="flex items-baseline gap-2 text-[13px] leading-6">
                          <span className="text-[#666] w-5 flex-shrink-0 text-right">{card.quantity}</span>
                          {card.set_code && card.collector_number ? (
                            <a
                              href={`https://scryfall.com/card/${card.set_code}/${card.collector_number}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#C1C2C5] no-underline hover:text-white truncate min-w-0"
                            >
                              {card.name}
                            </a>
                          ) : (
                            <span className="text-[#C1C2C5] truncate min-w-0">{card.name}</span>
                          )}
                          {card.game_changer && <GameChangerIcon />}
                          <ManaCost card={card} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                </>
              ) : versions === null ? (
                <div className="text-[#909296] text-sm py-8 text-center">Loading…</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {versions.map(v => {
                    const added = v.added.reduce((s, c) => s + c.quantity, 0);
                    const removed = v.removed.reduce((s, c) => s + c.quantity, 0);
                    const open = openVersion === v.number;
                    return (
                      <div key={v.number} className="border border-[#2C2E33] rounded-[8px] bg-[#25262B]">
                        <button
                          type="button"
                          onClick={() => setOpenVersion(open ? null : v.number)}
                          className="w-full flex items-center justify-between gap-3 py-2.5 px-3 bg-transparent border-none cursor-pointer text-left"
                        >
                          <span className="text-white text-sm font-semibold">
                            Version {v.number}
                            <span className="text-[#909296] font-normal ml-2">{formatDate(v.created_at)}</span>
                          </span>
                          <span className="text-[13px] font-semibold flex gap-2">
                            {v.number === 1 && !added && !removed ? (
                              <span className="text-[#909296]">{v.card_count} cards</span>
                            ) : (
                              <>
                                <span className="text-[#33D9B2]">+{added}</span>
                                <span className="text-[#ef4444]">−{removed}</span>
                              </>
                            )}
                          </span>
                        </button>
                        {open && (added > 0 || removed > 0) && (
                          <div className="px-3 pb-3">
                            {v.added.map(c => <ChangeLine key={`a-${c.board}-${c.name}`} change={c} sign="+" />)}
                            {v.removed.map(c => <ChangeLine key={`r-${c.board}-${c.name}`} change={c} sign="−" />)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DecklistModal;
