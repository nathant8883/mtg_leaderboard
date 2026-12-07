import { makeStyles } from '@/theme';
import { Chip } from '@/ui';

/** The small "Live" tag on the season in progress. */
export function LiveChip() {
  const styles = useStyles();
  return (
    <Chip variant="accent" style={styles.chip}>
      Live
    </Chip>
  );
}

const useStyles = makeStyles(({ space }) => ({
  chip: { height: space[5], paddingHorizontal: space[2] },
}));
