import { seasonTag } from '@podpal/core';
import { router } from 'expo-router';
import { useState } from 'react';

import { useSeason, type SeasonSelection } from '@/features/stats/season';
import { makeStyles, useTheme } from '@/theme';
import { Chip, Group, Icon, Row, Sheet } from '@/ui';

/** The season every figure is counted over: a chip ("S1") that opens the seasons in a sheet. */
export function SeasonSelector() {
  const { seasons, selected, selectedSeason } = useSeason();
  const styles = useStyles();
  const [open, setOpen] = useState(false);

  // Preseason: nothing to choose yet
  if (seasons.length === 0) return null;

  const name = selected === 'all' ? 'All time' : (selectedSeason?.label ?? 'Season');
  const tag = selected === 'all' ? 'All' : selectedSeason ? seasonTag(selectedSeason.number) : 'Season';

  return (
    <>
      <Chip iconAfter="chevron" accessibilityLabel={`Season: ${name}`} onPress={() => setOpen(true)} style={styles.chip}>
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
  const { colors, size } = useTheme();

  const choose = (value: SeasonSelection) => {
    setSelected(value);
    onClose();
  };

  const mark = (on: boolean) => (on ? <Icon name="check" size={size.iconS + 2} color={colors.accent} /> : null);

  return (
    <Sheet open={open} onClose={onClose} title="Season">
      <Group plain>
        {seasons.map((season) => {
          const on = season.is_current ? selected === 'current' : selected === season.number;
          return (
            <Row
              key={season.number}
              flush
              title={season.label}
              sub={season.is_current ? 'Current' : season.quarter_label}
              trailing={mark(on)}
              accessibilityLabel={on ? `${season.label}, chosen` : season.label}
              onPress={() => choose(season.number === currentSeason?.number ? 'current' : season.number)}
            />
          );
        })}
        <Row
          flush
          title="All time"
          trailing={mark(selected === 'all')}
          accessibilityLabel={selected === 'all' ? 'All time, chosen' : 'All time'}
          onPress={() => choose('all')}
        />
        {seasonsLink ? (
          <Row
            flush
            title="Seasons"
            chevron
            onPress={() => {
              onClose();
              router.push('/seasons');
            }}
          />
        ) : null}
      </Group>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  // Its own width in a column, as the old pill was
  chip: { alignSelf: 'flex-start' },
}));
