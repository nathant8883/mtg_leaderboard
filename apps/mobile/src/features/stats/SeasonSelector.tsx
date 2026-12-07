import { seasonTag } from '@podpal/core';
import { useState } from 'react';

import { useSeason, type SeasonSelection } from '@/features/stats/season';
import { makeStyles, useTheme } from '@/theme';
import { Chip, Group, Icon, Row, Sheet } from '@/ui';

/** The season every figure is counted over: a chip ("S1") that opens the seasons in a sheet. */
export function SeasonSelector() {
  const { seasons, currentSeason, selected, setSelected, selectedSeason } = useSeason();
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [open, setOpen] = useState(false);

  // Preseason: nothing to choose yet
  if (seasons.length === 0) return null;

  const name = selected === 'all' ? 'All time' : (selectedSeason?.label ?? 'Season');
  const tag = selected === 'all' ? 'All' : selectedSeason ? seasonTag(selectedSeason.number) : 'Season';

  const choose = (value: SeasonSelection) => {
    setSelected(value);
    setOpen(false);
  };

  const mark = (on: boolean) => (on ? <Icon name="check" size={size.iconS + 2} color={colors.accent} /> : null);

  return (
    <>
      <Chip iconAfter="chevron" accessibilityLabel={`Season: ${name}`} onPress={() => setOpen(true)} style={styles.chip}>
        {tag}
      </Chip>

      <Sheet open={open} onClose={() => setOpen(false)} title="Season">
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
        </Group>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles(() => ({
  // Its own width in a column, as the old pill was
  chip: { alignSelf: 'flex-start' },
}));
