/**
 * The PodPal v2 native kit. Screens are built from these and nothing else: README.md in
 * this folder has one entry per component.
 */
export { Icon, type IconName } from '@/ui/Icon';
export { Text, type TextColor, type TextProps, type TextVariant } from '@/ui/Text';
export { Screen, useRefreshTint, type ScreenProps } from '@/ui/Screen';
export { PageStack, StackHeader, useUnderHeader, type PageStackProps, type StackHeaderProps } from '@/ui/StackHeader';

export { Button, IconButton, type ButtonProps, type ButtonSize, type ButtonVariant, type IconButtonProps, type IconButtonVariant } from '@/ui/Button';
export { Chip, PlaceChip, type ChipProps, type PlaceChipProps } from '@/ui/Chip';
export { Select, Switch, type SelectOption, type SelectProps, type SwitchProps } from '@/ui/Controls';
export { Segmented, Tabs, type ChoiceOption, type SegmentedProps, type TabsProps } from '@/ui/Choices';
export { Field, Input, Textarea, TextField, type FieldProps, type InputProps, type TextareaProps, type TextFieldProps } from '@/ui/Field';
export { CodeInput, type CodeInputProps } from '@/ui/CodeInput';
export {
  Elo,
  EloDelta,
  Group,
  Rank,
  Row,
  Section,
  SectionHead,
  type EloDeltaProps,
  type EloProps,
  type GroupProps,
  type RankProps,
  type RowProps,
  type SectionHeadProps,
  type SectionLink,
  type SectionProps,
} from '@/ui/Rows';
export {
  AddDeckTile,
  CardFace,
  DeckGrid,
  DeckRail,
  DeckTile,
  RAIL_TILE_WIDTH,
  type AddDeckTileProps,
  type CardFaceProps,
  type DeckGridProps,
  type DeckRailProps,
  type DeckTileProps,
} from '@/ui/DeckTile';
export { Avatar, AvatarStack, type AvatarProps, type AvatarSize, type AvatarStackPerson, type AvatarStackProps } from '@/ui/Avatar';
export { Figures, IconFigures, type Figure, type FiguresProps, type IconFigure, type IconFiguresProps } from '@/ui/Figures';
export { Award, AwardCoin, BadgeShelf, type AwardCoinProps, type AwardProps, type BadgeShelfProps, type CoinTone } from '@/ui/Award';
export { GameStory, Story, StoryItem, type GameStoryProps, type StoryItemProps, type StoryProps } from '@/ui/Story';
export { Sheet, type SheetProps } from '@/ui/Sheet';
export { ConfirmSheet, SheetActions, useConfirm, type ConfirmOptions, type ConfirmSheetProps, type SheetActionsProps } from '@/ui/Confirm';
export { PODLESS_TAB_KEYS, TAB_KEYS, TabBar, tabBarHeight, type TabBarProps, type TabKey } from '@/ui/TabBar';
export { RouterTabBar, type RouterTabBarProps } from '@/ui/RouterTabBar';
export {
  PulseCard,
  PulseStrip,
  type PulseArtCard,
  type PulseAvatarCard,
  type PulseBalanceCard,
  type PulseCardData,
  type PulseCardProps,
  type PulseClimbingCard,
  type PulseFigureCard,
  type PulseFoot,
  type PulseIdentityCard,
  type PulseManaCard,
  type PulseStripProps,
} from '@/ui/Pulse';
export { Podium, type PodiumPlace, type PodiumProps } from '@/ui/Podium';
export { Gem, IdentityBar, ManaPips, ManaSymbol, rarityColor, type GemProps, type IdentityBarProps, type ManaPipsProps, type ManaSymbolProps } from '@/ui/Mana';
export { Art, ArtHero, ArtThumb, useArt, type ArtHeroProps, type ArtPosition, type ArtProps, type ArtThumbProps } from '@/ui/Art';
export { BracketBand, type BracketBandProps } from '@/ui/BracketBand';
export { EmptyState, SeasonLine, TopBar, type EmptyStateProps, type SeasonLineProps, type TopBarProps } from '@/ui/Page';
export { LiveDot, LoadFailed, Loading, Spinner, type LiveDotProps, type LoadFailedProps, type LoadingProps, type SpinnerProps } from '@/ui/States';
export { Knot, type KnotProps } from '@/ui/Knot';
export {
  HeadToHead,
  HeadToHeadBar,
  Sparkline,
  WinLossBar,
  type HeadToHeadBarProps,
  type HeadToHeadProps,
  type HeadToHeadSide,
  type SparklineProps,
  type WinLossBarProps,
} from '@/ui/Bars';
export { dismissToast, showToast, Toast, Toasts, type ShowToastOptions, type ToastProps, type ToastsProps } from '@/ui/Toast';
export { avatarSrc, manaColorNames, type ManaColors } from '@/ui/helpers';
export { badgeCoinProps, storyItemProps } from '@/ui/fromCore';
export { Press, type HeldState, type PressProps, type PressTarget } from '@/ui/internal/Press';
export { Ring } from '@/ui/internal/Ring';
export { useReducedMotion } from '@/ui/internal/motion';
export { alpha, artInk, artScrim, elevationStyle, mix } from '@/ui/internal/util';
export { RivalRow, type RivalRowProps } from '@/ui/RivalRow';
