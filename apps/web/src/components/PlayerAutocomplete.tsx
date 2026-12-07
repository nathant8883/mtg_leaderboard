import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { playerApi, type Player } from '../services/api';
import { Avatar, avatarSrc, Input, Row } from '../ui';

interface PlayerAutocompleteProps {
  /** A player was picked, or (null) the search was changed after one was. */
  onSelect: (player: Player | null) => void;
  placeholder?: string;
  disabled?: boolean;
}

/** Finds a player by name: a search field, with the matches listed under it. */
function PlayerAutocomplete({ onSelect, placeholder = 'Player', disabled = false }: PlayerAutocompleteProps) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Player[]>([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Player | null>(null);
  const [active, setActive] = useState(-1);
  const latest = useRef(0);
  const field = useRef<HTMLInputElement>(null);

  // Search a moment after the typing stops, from the second letter on
  useEffect(() => {
    const request = ++latest.current;
    if (picked || query.trim().length < 2) {
      setMatches([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const found = await playerApi.search(query);
        if (request !== latest.current) return;
        setMatches(found);
      } catch (error) {
        console.error('Error searching players:', error);
        if (request === latest.current) setMatches([]);
      } finally {
        if (request === latest.current) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, picked]);

  const pick = (player: Player) => {
    setPicked(player);
    setQuery(player.name);
    setMatches([]);
    setActive(-1);
    onSelect(player);
    // The row that was pressed goes away with the list: the field takes the focus back
    field.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (matches.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.min(matches.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(-1, index - 1));
    } else if (event.key === 'Enter' && active >= 0 && matches[active]) {
      event.preventDefault();
      pick(matches[active]);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setMatches([]);
    }
  };

  return (
    <div>
      <Input
        ref={field}
        icon="search"
        role="combobox"
        aria-label={placeholder}
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
          if (picked) {
            setPicked(null);
            onSelect(null);
          }
        }}
        onKeyDown={onKeyDown}
        disabled={disabled}
        autoComplete="off"
        trailing={searching ? <span className="pp-spinner" aria-hidden="true" /> : null}
      />
      <div id={listId} role="listbox" aria-label={placeholder} className={matches.length > 0 ? 'home-search__results' : undefined}>
        {matches.map((player, index) => (
          <Row
            key={player.id ?? index}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            className={index === active ? 'home-search__picked min-h-12 px-0' : 'min-h-12 px-0'}
            leading={<Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} size="s" decorative />}
            title={player.name}
            plain
            onClick={() => pick(player)}
          />
        ))}
      </div>
    </div>
  );
}

export default PlayerAutocomplete;
