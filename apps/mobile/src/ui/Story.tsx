import type { StoryStep } from '@podpal/core';
import { Children, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Art, useArt } from '@/ui/Art';
import { storyItemProps } from '@/ui/fromCore';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';

export interface StoryProps {
  /** `StoryItem`s, top to bottom. A line joins each to the one before. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** "How it went": a game's steps, top to bottom. */
export function Story({ children, style }: StoryProps) {
  const styles = useStyles();
  return (
    <View style={style} accessibilityRole="list">
      {Children.toArray(children).map((child, index) => (
        <View key={(child as { key?: string | null }).key ?? index}>
          {index > 0 ? <View style={styles.line} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

export interface StoryItemProps {
  /** The node's icon: also what shows when `art` is missing or broken. */
  icon?: IconName;
  /** Commander art in the node. */
  art?: string | null;
  /** Greyed: this player is out. */
  out?: boolean;
  /** Ringed in the accent, with the title in the accent: the winner. */
  win?: boolean;
  title: string;
  /** The line under the title: "Went first", "Out to Jess". */
  detail?: string;
  /** A small icon before the detail. */
  detailIcon?: IconName;
  /** Words at the end: "3rd". */
  tag?: string;
  /** An icon at the end, in the accent: the winner's crown. */
  tagIcon?: IconName;
  style?: StyleProp<ViewStyle>;
}

/** One step of a story. */
export function StoryItem({ icon, art, out = false, win = false, title, detail, detailIcon, tag, tagIcon, style }: StoryItemProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const image = useArt(art);
  return (
    <View style={[styles.item, style]} accessible accessibilityLabel={[title, detail, tag].filter(Boolean).join(', ')}>
      <View style={styles.nodeWrap}>
        {win ? <View style={styles.winRing} /> : null}
        {image.shown ? (
          <Art src={art} position={{ top: '25%', left: '50%' }} muted={out} style={styles.node} />
        ) : (
          <View style={[styles.node, styles.nodePlain]}>{icon ? <Icon name={icon} size={20} color={out ? colors.textTertiary : colors.textSecondary} /> : null}</View>
        )}
      </View>
      <View style={styles.what}>
        <Text variant="title" color={win ? 'accent' : 'textPrimary'} numberOfLines={1}>
          {title}
        </Text>
        {detail ? (
          <View style={styles.detail}>
            {detailIcon ? <Icon name={detailIcon} size={13} color={colors.textTertiary} /> : null}
            <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.detailText}>
              {detail}
            </Text>
          </View>
        ) : null}
      </View>
      {tagIcon ? <Icon name={tagIcon} size={16} color={colors.accent} /> : null}
      {tag ? <Text style={styles.tag}>{tag}</Text> : null}
    </View>
  );
}

export interface GameStoryProps {
  /** From `buildStory(match)` in @podpal/core. */
  steps: readonly StoryStep[];
  style?: StyleProp<ViewStyle>;
}

/** The whole "How it went" list for a game. */
export function GameStory({ steps, style }: GameStoryProps) {
  return (
    <Story style={style}>
      {steps.map((step, index) => (
        <StoryItem key={`${step.kind}-${step.player.id}-${index}`} {...storyItemProps(step)} />
      ))}
    </Story>
  );
}

const NODE = 44;

const useStyles = makeStyles(({ colors, radius, type }) => ({
  // Joins this node to the one above, through the gap between them
  line: { position: 'absolute', left: NODE / 2 - 1, top: -9, width: 2, height: 18, backgroundColor: colors.lineStrong },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9 },
  nodeWrap: { width: NODE, height: NODE },
  node: { width: NODE, height: NODE, borderRadius: radius.full },
  nodePlain: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgRaised },
  // A gap of canvas, then the accent
  winRing: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: radius.full, borderWidth: 2, borderColor: colors.accent },
  what: { flex: 1, minWidth: 0 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  detailText: { flexShrink: 1 },
  tag: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 15, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
}));
