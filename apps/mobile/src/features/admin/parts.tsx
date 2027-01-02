/** The pieces the admin screens share: the nav bar, row parts, tags, the photo with its pencil. */
import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Avatar, type AvatarSize, Button, Group, Icon, IconButton, type IconName, Knot, Press, Row, Sheet, Text } from '@/ui';

export interface NavBarProps {
  title?: string;
  /** `close` for a full-screen editor, `back` for a page. */
  leading: 'close' | 'back';
  onLeading: () => void;
  /** The words of the primary button at the end. */
  action?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  actionBusy?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The bar on an editor: close or back, the title in the middle, Save. */
export function NavBar({ title, leading, onLeading, action, onAction, actionDisabled, actionBusy, style }: NavBarProps) {
  const styles = useStyles();
  return (
    <View style={[styles.nav, style]}>
      {title ? (
        <View style={styles.navTitleWrap} pointerEvents="none">
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.navTitle}>
            {title}
          </Text>
        </View>
      ) : null}
      <IconButton icon={leading} label={leading === 'close' ? 'Close' : 'Back'} variant="plain" onPress={onLeading} />
      {action ? (
        <Button size="s" style={styles.navAction} onPress={onAction} disabled={actionDisabled} loading={actionBusy}>
          {action}
        </Button>
      ) : null}
    </View>
  );
}

/** A row's leading icon, in the quiet colour. */
export function LeadIcon({ name, color, width = 24 }: { name: IconName; color?: string; width?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width, alignItems: 'center' }}>
      <Icon name={name} size={20} color={color ?? colors.textTertiary} />
    </View>
  );
}

/** A small tag: "Theo's", "Admin". `accent` filled in the accent; `outline` only a hairline. */
export function TagChip({ children, tone = 'default' }: { children: string; tone?: 'default' | 'accent' | 'outline' }) {
  const styles = useStyles();
  return (
    <View style={[styles.tag, tone === 'accent' && styles.tagAccent, tone === 'outline' && styles.tagOutline]}>
      <Text style={[styles.tagText, tone === 'accent' && styles.tagTextAccent, tone === 'outline' && styles.tagTextOutline]}>{children}</Text>
    </View>
  );
}

/** A setting's value at a row's end, before its chevron: "Nathan", "B3 · 100 cards". */
export function SettingValue({ children }: { children?: string | number | null }) {
  const styles = useStyles();
  if (children == null || children === '') return null;
  return (
    <Text variant="body" color="textSecondary" numberOfLines={1} tabular style={styles.settingValue}>
      {children}
    </Text>
  );
}

/** A figure over its word at a row's end: "22" over "games". */
export function CountTrail({ value, word }: { value: number; word: string }) {
  const styles = useStyles();
  return (
    <View style={styles.count} accessible accessibilityLabel={`${value} ${word}`}>
      <Text style={styles.countValue}>{value}</Text>
      <Text variant="caption" color="textTertiary">
        {word}
      </Text>
    </View>
  );
}

/** One of a group of them: the words in the danger colour, in the middle. */
export function DangerItem({ children, onPress, disabled }: { children: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  return (
    <Row minHeight={52} onPress={onPress} disabled={disabled} accessibilityLabel={children}>
      <Text style={styles.danger}>{children}</Text>
    </Row>
  );
}

/** A delete in its own group. */
export function DangerRow({ children, onPress, style }: { children: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Group style={style}>
      <DangerItem onPress={onPress}>{children}</DangerItem>
    </Group>
  );
}

/** A row that adds: an accent plus and the words. */
export function AddRow({ children, onPress, href, lead }: { children: string; onPress?: () => void; href?: Parameters<typeof Row>[0]['href']; lead?: ReactNode }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Row minHeight={52} onPress={onPress} href={href} accessibilityLabel={children} leading={lead ?? <LeadIcon name="plus" color={colors.accent} width={32} />}>
      <Text style={styles.add}>{children}</Text>
    </Row>
  );
}

/** The head of a list's group: its name, and its count at the other end. */
export function ListHead({ label, count }: { label: string; count?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.head}>
      <Text variant="label" color="textTertiary" accessibilityRole="header">
        {label}
      </Text>
      {count != null ? (
        <Text variant="label" color="textTertiary" tabular>
          {count}
        </Text>
      ) : null}
    </View>
  );
}

/** Chips in one line that runs to the screen's edges and scrolls sideways. */
export function ChipRail({ children, label, style }: { children: ReactNode; label: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.rail, style]}
      contentContainerStyle={styles.railContent}
      accessibilityLabel={label}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const AVATAR_SIDES = { s: 28, m: 40, l: 72 } as const;

/** A pod's picture, or the knot when it has none. */
export function PodAvatar({ name, src, size = 'm' }: { name: string; src?: string | null; size?: AvatarSize }) {
  const side = typeof size === 'number' ? size : AVATAR_SIDES[size];
  return (
    <Avatar name={name || ' '} src={src || null} size={size} decorative>
      <Knot size={Math.round(side * 0.62)} />
    </Avatar>
  );
}

/** A photo or picture with a pencil on its corner to change it. */
export function PhotoPencil({
  name,
  src,
  onPress,
  label,
  on = 'canvas',
  size = 72,
  placeholder,
}: {
  name: string;
  src: string | readonly string[] | null;
  onPress: () => void;
  label: string;
  on?: 'canvas' | 'surface';
  size?: number;
  /** In place of the initial when there is no photo. */
  placeholder?: ReactNode;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} label={label} scale={0.98} style={{ width: size, height: size }}>
      <Avatar name={name || ' '} src={src} size={size} decorative>
        {placeholder}
      </Avatar>
      <View style={[styles.pencil, { borderColor: on === 'canvas' ? colors.bgCanvas : colors.bgSurface }]}>
        <Icon name="edit" size={15} color={colors.textSecondary} />
      </View>
    </Press>
  );
}

/** Choose another photo, or take it away: "photo", "picture". */
export function PhotoChoices({ open, noun, onClose, onChoose, onRemove }: { open: boolean; noun: string; onClose: () => void; onChoose: () => void; onRemove: () => void }) {
  const styles = useStyles();
  return (
    <Sheet open={open} onClose={onClose} label={`Change ${noun}`}>
      <Group plain>
        <Row flush plain title={`Choose ${noun}`} onPress={onChoose} />
        <Row flush plain onPress={onRemove} accessibilityLabel={`Remove ${noun}`}>
          <Text variant="title" style={styles.dangerText}>{`Remove ${noun}`}</Text>
        </Row>
      </Group>
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  // Pinned above the scroll, outside the page's gutter: it keeps its own
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingTop: 6, paddingHorizontal: space.gutter },
  navTitleWrap: { position: 'absolute', left: 104, right: 104, top: 6, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  navTitle: { textAlign: 'center' },
  navAction: { minWidth: 64 },
  tag: { height: 20, paddingHorizontal: 6, borderRadius: 5, backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center' },
  tagAccent: { backgroundColor: colors.accentSoft },
  tagOutline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.lineSubtle },
  tagText: { fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 14, color: colors.textSecondary },
  tagTextAccent: { color: colors.accent },
  tagTextOutline: { color: colors.textTertiary },
  count: { alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  countValue: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 14, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  settingValue: { flexShrink: 1, maxWidth: '62%', marginRight: -4 },
  dangerText: { fontFamily: type.label.fontFamily, color: colors.actionDangerFg },
  danger: { textAlign: 'center', fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 20, color: colors.actionDangerFg },
  add: { fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 20, color: colors.textSecondary },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 20, marginBottom: space[2] },
  rail: { marginHorizontal: -space.gutter, flexGrow: 0 },
  railContent: { gap: space[2], paddingHorizontal: space.gutter },
  pencil: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: radius.full,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised,
  },
}));
