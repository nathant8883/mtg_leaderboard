import { makeStyles, useTheme } from '@/theme';
import { Art, Icon, IdentityBar } from '@/ui';
import { Ring } from '@/ui/internal/Ring';

/**
 * Commander art cropped toward the top, where the face usually is, with the deck's colours
 * as a bar along its bottom edge. It takes the room the old framed picture did: `border`
 * was the frame's thickness and is now the bar's. New screens use `Art` and `ArtThumb`.
 */
export function CommanderArt({
  uri,
  deckColors,
  width,
  height = width,
  radius = 8,
  border = 3,
  round = false,
}: {
  uri?: string | null;
  deckColors: string[];
  width: number;
  height?: number;
  radius?: number;
  border?: number;
  round?: boolean;
}) {
  const styles = useStyles();
  const { colors, radius: radii } = useTheme();
  const outerWidth = width + border * 2;
  const outerHeight = height + border * 2;
  const fallback = <Icon name="deck" size={Math.min(outerWidth, outerHeight) * 0.4} color={colors.textTertiary} />;

  if (round) {
    return (
      <Art src={uri} fallback={fallback} style={[styles.art, { width: outerWidth, height: outerHeight, borderRadius: radii.full }]}>
        <Ring color={colors.lineStrong} radius={radii.full} />
      </Art>
    );
  }
  return (
    <Art src={uri} fallback={fallback} style={[styles.art, { width: outerWidth, height: outerHeight, borderRadius: radius + border }]}>
      <IdentityBar colors={deckColors} flush height={Math.max(border, 3)} style={styles.identity} />
    </Art>
  );
}

const useStyles = makeStyles(() => ({
  art: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  identity: { position: 'absolute', left: 0, right: 0, bottom: 0 },
}));
