import { seasonTag } from '@podpal/core';
import { useState } from 'react';

import { useSeason } from '../contexts/SeasonContext';
import { routes } from '../routes';
import type { SeasonParam } from '../services/api';
import { Chip, Icon, Row, Sheet } from '../ui';

interface SeasonSelectorProps {
  className?: string;
  /** Kept for the screens that still pass it; the choices open in a sheet, so there is nothing to align. */
  alignRight?: boolean;
}

/** The season every figure is counted over: a chip ("S1") that opens the seasons in a sheet. */
function SeasonSelector({ className }: SeasonSelectorProps) {
  const { seasons, selected, selectedSeason } = useSeason();
  const [open, setOpen] = useState(false);

  // Preseason: nothing to choose yet
  if (seasons.length === 0) return null;

  const name = selected === 'all' ? 'All time' : (selectedSeason?.label ?? 'Season');
  const tag = selected === 'all' ? 'All' : selectedSeason ? seasonTag(selectedSeason.number) : 'Season';

  return (
    <>
      <Chip iconAfter="chevron" aria-label={name} aria-haspopup="dialog" className={className} onClick={() => setOpen(true)}>
        {tag}
      </Chip>
      <SeasonSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

interface SeasonSheetProps {
  open: boolean;
  onClose: () => void;
  /** A last row to the Seasons list (the Pod screen's season line opens this sheet) */
  seasonsLink?: boolean;
}

/** The seasons to count over, the current one first, then All time; picking one closes the sheet. */
export function SeasonSheet({ open, onClose, seasonsLink = false }: SeasonSheetProps) {
  const { seasons, currentSeason, selected, setSelected } = useSeason();

  const choose = (value: SeasonParam) => {
    setSelected(value);
    onClose();
  };

  const mark = (on: boolean) => (on ? <Icon name="check" size={20} className="text-accent" /> : null);

  return (
    <Sheet open={open} onClose={onClose} title="Season">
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
      {seasonsLink ? <Row className="pl-0" title="Seasons" chevron to={routes.seasons()} onClick={onClose} /> : null}
    </Sheet>
  );
}

export default SeasonSelector;
