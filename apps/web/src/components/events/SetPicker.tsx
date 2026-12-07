import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { eventApi } from '../../services/api';
import type { DraftSet } from '../../services/api';
import { Chip, Input, Row, Spinner } from '../../ui';

interface SetPickerProps {
  selectedSets: DraftSet[];
  onChange: (sets: DraftSet[]) => void;
  maxSets?: number;
}

/** The sets a draft is drawn from: search Scryfall's sets by name, pick up to `maxSets`. */
function SetPicker({ selectedSets, onChange, maxSets = 4 }: SetPickerProps) {
  const [inputValue, setInputValue] = useState('');
  const [suggestions, setSuggestions] = useState<DraftSet[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const isAtMax = selectedSets.length >= maxSets;

  // A press anywhere else closes the list
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setShowSuggestions(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Search a moment after the typing stops
  useEffect(() => {
    if (inputValue.length < 2 || isAtMax) {
      setSuggestions([]);
      setShowSuggestions(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    debounceTimer.current = setTimeout(async () => {
      try {
        const results = await eventApi.searchSets(inputValue);
        const chosen = new Set(selectedSets.map((set) => set.code));
        const fresh = results.filter((set) => !chosen.has(set.code));
        setSuggestions(fresh);
        setShowSuggestions(fresh.length > 0);
      } catch (error) {
        console.error('Error searching sets:', error);
        setSuggestions([]);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [inputValue, isAtMax, selectedSets]);

  const selectSet = (set: DraftSet) => {
    if (isAtMax) return;
    onChange([...selectedSets, set]);
    setInputValue('');
    setShowSuggestions(false);
    setSuggestions([]);
    setSelectedIndex(-1);
  };

  const removeSet = (code: string) => {
    onChange(selectedSets.filter((set) => set.code !== code));
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setSelectedIndex((previous) => (previous < suggestions.length - 1 ? previous + 1 : previous));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setSelectedIndex((previous) => (previous > 0 ? previous - 1 : -1));
        break;
      case 'Enter':
        event.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) selectSet(suggestions[selectedIndex]);
        break;
      case 'Escape':
        setShowSuggestions(false);
        break;
    }
  };

  return (
    <div ref={wrapperRef} className="games-sets">
      <Input
        icon="search"
        aria-label="Set"
        placeholder={isAtMax ? `${maxSets} sets` : 'Set'}
        value={inputValue}
        onChange={(event) => {
          setInputValue(event.target.value);
          setSelectedIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        disabled={isAtMax}
        autoComplete="off"
        trailing={isLoading ? <Spinner label={null} /> : undefined}
      />

      {showSuggestions && suggestions.length > 0 && (
        <div className="games-sets__list" role="listbox" aria-label="Sets">
          {suggestions.map((set, index) => (
            <Row
              key={set.code}
              role="option"
              aria-selected={index === selectedIndex}
              className={index === selectedIndex ? 'games-sets__option games-sets__option--on' : 'games-sets__option'}
              leading={<img className="games-set-icon games-set-icon--row" src={set.icon_svg_uri} alt="" />}
              title={set.name}
              value={set.code.toUpperCase()}
              onClick={() => selectSet(set)}
              onMouseEnter={() => setSelectedIndex(index)}
            />
          ))}
        </div>
      )}

      {selectedSets.length > 0 && (
        <div className="games-sets__chosen">
          {selectedSets.map((set) => (
            <Chip key={set.code} className="h-9 px-3" iconAfter="close" aria-label={`Remove ${set.name}`} onClick={() => removeSet(set.code)}>
              <img className="games-set-icon" src={set.icon_svg_uri} alt="" />
              {set.name}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

export default SetPicker;
