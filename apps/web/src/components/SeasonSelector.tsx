import { seasonTag } from '@podpal/core';
import { useState } from 'react';

import { useSeason } from '../contexts/SeasonContext';
import type { SeasonParam } from '../services/api';
import { Chip, Icon, Row, Sheet } from '../ui';

interface SeasonSelectorProps {
  className?: string;
  /** Kept for the screens that still pass it; the choices open in a sheet, so there is nothing to align. */
  alignRight?: boolean;
}

/** The season every figure is counted over: a chip ("S1") that opens the seasons in a sheet. */
function SeasonSelector({ className }: SeasonSelectorProps) {
  const { seasons, currentSeason, selected, setSelected, selectedSeason } = useSeason();
  const [open, setOpen] = useState(false);

  // Preseason: nothing to choose yet
  if (seasons.length === 0) return null;

  const name = selected === 'all' ? 'All time' : (selectedSeason?.label ?? 'Season');
  const tag = selected === 'all' ? 'All' : selectedSeason ? seasonTag(selectedSeason.number) : 'Season';

  const choose = (value: SeasonParam) => {
    setSelected(value);
    setOpen(false);
  };

  const mark = (on: boolean) => (on ? <Icon name="check" size={20} className="text-accent" /> : null);

  return (
    <>
      <Chip iconAfter="chevron" aria-label={name} aria-haspopup="dialog" className={className} onClick={() => setOpen(true)}>
        {tag}
      </Chip>
      <Sheet open={open} onClose={() => setOpen(false)} title="Season">
        {seasons.map((season) => {
          const on = season.is_current ? selected === 'current' : selected === season.number;
          return (
            <Row
              key={season.number}
              className="pl-0"
              title={season.label}
              sub={season.is_current ? 'Current' : season.quarter_label}
              trailing={mark(on)}
              aria-current={on ? 'true' : undefined}
              onClick={() => choose(season.number === currentSeason?.number ? 'current' : season.number)}
            />
          );
        })}
        <Row
          className="pl-0"
          title="All time"
          trailing={mark(selected === 'all')}
          aria-current={selected === 'all' ? 'true' : undefined}
          onClick={() => choose('all')}
        />
      </Sheet>
    </>
  );
}

export default SeasonSelector;
