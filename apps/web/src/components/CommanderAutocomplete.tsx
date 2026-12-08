import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';

import { scryfallApi, type CommanderCard } from '../services/api';
import { ArtThumb, Input, ManaPips, Row, Spinner } from '../ui';

interface CommanderAutocompleteProps {
  value: string;
  onChange: (commander: string, imageUrl?: string, colors?: string[]) => void;
  disabled?: boolean;
  /** Which side of the field the matches open on. */
  dropdownDirection?: 'up' | 'down';
  /** Lists the matches under the field, in the flow of the page, instead of over it (a sheet built around the search). */
  inline?: boolean;
  /** The field takes focus when it is first drawn. */
  autoFocus?: boolean;
  /** The field empties once a commander is picked: it is for searching, and the caller shows who was chosen. */
  clearOnPick?: boolean;
  /** At the end of the field while it is not searching: the chosen commander's pips. */
  trailing?: ReactNode;
}

/** Finds a commander by name: a search field, and the matches as rows of art, name and colours. */
function CommanderAutocomplete({
  value,
  onChange,
  disabled = false,
  dropdownDirection = 'down',
  inline = false,
  autoFocus = false,
  clearOnPick = false,
  trailing = null,
}: CommanderAutocompleteProps) {
  const [inputValue, setInputValue] = useState(value);
  const [suggestions, setSuggestions] = useState<CommanderCard[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Only what is typed is searched for: not the value the field starts with, nor a picked name
  const typed = useRef(false);
  const listId = useId();

  // Close the list on a press outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced search
  useEffect(() => {
    if (!typed.current) return;

    if (inputValue.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    setIsLoading(true);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(async () => {
      try {
        const results = await scryfallApi.searchCommanders(inputValue);
        setSuggestions(results);
        setShowSuggestions(results.length > 0);
        setIsLoading(false);
      } catch (error) {
        console.error('Error searching commanders:', error);
        setSuggestions([]);
        setIsLoading(false);
      }
    }, 300);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [inputValue]);

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    typed.current = true;
    setInputValue(e.target.value);
    setSelectedIndex(-1);
  };

  const selectCommander = (commander: CommanderCard) => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    typed.current = false;
    setIsLoading(false);
    setInputValue(clearOnPick ? '' : commander.name);
    onChange(commander.name, commander.image_art_crop || commander.image_normal, commander.color_identity);
    setShowSuggestions(false);
    setSuggestions([]);
    // Dismiss the mobile keyboard so the layout doesn't shift under the next tap
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          selectCommander(suggestions[selectedIndex]);
        }
        break;
      case 'Escape':
        setShowSuggestions(false);
        break;
    }
  };

  const open = showSuggestions && suggestions.length > 0;
  const over = inline
    ? 'mt-1.5'
    : `absolute inset-x-0 z-20 max-h-80 overflow-y-auto rounded-md bg-bg-surface elevation-2 ${dropdownDirection === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'}`;

  return (
    <div ref={wrapperRef} className="relative">
      <Input
        ref={inputRef}
        icon="search"
        type="text"
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder="Commander"
        aria-label="Commander"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && selectedIndex >= 0 ? `${listId}-${selectedIndex}` : undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        autoComplete="off"
        trailing={isLoading ? <Spinner label="Searching" /> : trailing}
      />

      {open && (
        <div id={listId} role="listbox" aria-label="Commanders" className={over}>
          {suggestions.map((commander, index) => (
            <Row
              key={`${commander.name}-${index}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selectedIndex}
              tabIndex={-1}
              card
              className={`${inline ? 'px-0' : ''} ${index === selectedIndex ? 'bg-bg-raised' : ''}`}
              leading={<ArtThumb src={commander.image_art_crop || commander.image_small} width={64} height={46} />}
              title={commander.name}
              trailing={commander.color_identity.length > 0 ? <ManaPips colors={commander.color_identity} /> : null}
              onClick={() => selectCommander(commander)}
              onMouseEnter={() => setSelectedIndex(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default CommanderAutocomplete;
