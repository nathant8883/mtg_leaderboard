/**
 * The kit on one page, in the order of the design's components sheet and with its sample
 * content, then the pieces that sheet does not show. Opened at /kit in development builds.
 */
import { powerLeft } from '@podpal/core';
import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme, type ThemePreference } from '@/theme';
import {
  AddDeckTile,
  Art,
  ArtHero,
  ArtThumb,
  Avatar,
  AvatarStack,
  Award,
  AwardCoin,
  BadgeShelf,
  BracketBand,
  Button,
  CardFace,
  Chip,
  CodeInput,
  ConfirmSheet,
  DeckGrid,
  DeckRail,
  DeckTile,
  Elo,
  EloDelta,
  EmptyState,
  Field,
  Figures,
  Gem,
  Group,
  HeadToHead,
  Icon,
  IconButton,
  IconFigures,
  IdentityBar,
  Input,
  Knot,
  LiveDot,
  LoadFailed,
  Loading,
  ManaPips,
  ManaSymbol,
  PlaceChip,
  PODLESS_TAB_KEYS,
  Podium,
  PulseCard,
  PulseStrip,
  Rank,
  Row,
  Screen,
  SeasonLine,
  Section,
  SectionHead,
  Segmented,
  Select,
  Sheet,
  SheetActions,
  showToast,
  Sparkline,
  Spinner,
  Story,
  StoryItem,
  Switch,
  TabBar,
  Tabs,
  Text,
  Textarea,
  TextField,
  Toast,
  Toasts,
  TopBar,
  WinLossBar,
  type PulseCardData,
  type TabKey,
  type TextVariant,
} from '@/ui';

/* The demo pod's commander art, as the seed has it (tools/v2-check/seed/pod.json). */
const art = (path: string) => `https://cards.scryfall.io/art_crop/front/${path}.jpg`;
const ART = {
  narset: art('f/2/f210adb7-b389-4672-a3eb-0ced9bfe190c'),
  yuriko: art('3/b/3bd81ae6-e628-447a-a36b-597e63ede295'),
  kenrith: art('5/6/56c1227e-bea7-47cb-bbec-389a3d585af5'),
  teysa: art('b/c/bcfaa19e-995e-447d-a0a2-46e5d117d5ec'),
  marath: art('5/7/57afa796-db46-45ff-91bd-f02922e5f33d'),
  xenagos: art('3/1/3184b138-1109-4195-9d96-4f190164e98b'),
  kozilek: art('f/0/f06fc6e0-b22c-40d3-bb53-d5ec400d921c'),
  breya: art('8/b/8bf3929c-957f-4ea2-a27d-7d53979844af'),
};
/* The pod on the band: a few decks at their power, the viewer's two ringed. */
const BAND_POD = [
  { power: 2.2, name: 'Owen', src: ART.marath, me: false },
  { power: 4.1, name: 'Nathan', src: ART.kenrith, me: true },
  { power: 5.5, name: 'Jess', src: ART.kozilek, me: false },
  { power: 7.3, name: 'Nathan', src: ART.yuriko, me: true },
  { power: 9.2, name: 'Theo', src: ART.narset, me: false },
];
const CARD = 'https://cards.scryfall.io/normal/front/f/2/f210adb7-b389-4672-a3eb-0ced9bfe190c.jpg';

/* The home mock's stats strip. */
const PULSE: PulseCardData[] = [
  { kind: 'figure', title: 'Games', value: 43, foot: { before: 'Last one ', strong: '2d', after: ' ago' } },
  { kind: 'avatar', title: 'Most games', name: 'Owen', value: 36, foot: 'Owen' },
  { kind: 'art', title: 'Most played deck', art: ART.narset, headline: 'Extra Turns, Sorry', foot: { strong: 17, after: ' games' } },
  { kind: 'balance', title: 'Pod balance', bars: [0.92, 0.74, 0.7, 0.52, 0.5], headline: 'Even', foot: { before: 'Wins spread across ', strong: '5' } },
  { kind: 'climbing', title: 'Climbing', name: 'Theo', value: 42, foot: 'Theo, last 30 days' },
  { kind: 'mana', title: 'Top colour', color: 'U', value: 31, foot: 'of decks play blue' },
  { kind: 'identity', title: 'Top identity', headline: 'Esper', colors: 'WUB', foot: { strong: 9, after: ' decks' } },
];

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'night', label: 'Night' },
  { value: 'day', label: 'Day' },
];

const TEXT_VARIANTS: TextVariant[] = ['displayXl', 'displayL', 'displayM', 'displayS', 'title', 'body', 'bodyS', 'label', 'caption', 'statL', 'statM', 'statS'];

const nothing = () => {};

function H2({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text variant="displayM" accessibilityRole="header" style={styles.h2}>
      {children}
    </Text>
  );
}

function H3({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text variant="title" color="textSecondary" style={styles.h3}>
      {children}
    </Text>
  );
}

/** Things side by side, wrapping. */
function Line({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.line, style]}>{children}</View>;
}

/** A box that stands in for a phone, for the pieces that pin themselves to a screen's edge. */
function Frame({ height, children, testID }: { height: number; children: ReactNode; testID?: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.frame, { height }]} testID={testID}>
      {children}
    </View>
  );
}

function Stepper({ value, loss = false }: { value: number; loss?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.stepper}>
      <IconButton icon="minus" label="Less" size={40} iconSize={18} onPress={nothing} />
      <Text variant="displayM" color={loss ? 'signalLoss' : 'textPrimary'} align="center" style={styles.stepperValue}>
        {value}
      </Text>
      <IconButton icon="plus" label="More" size={40} iconSize={18} onPress={nothing} />
    </View>
  );
}

export interface KitGalleryProps {
  /** Holds the pulse strip at this many milliseconds, for stills. */
  pulseAt?: number;
}

export function KitGallery({ pulseAt }: KitGalleryProps) {
  const styles = useStyles();
  const { colors, preference, setPreference } = useTheme();
  const [view, setView] = useState('Decks');
  const [life, setLife] = useState(40);
  const [tab, setTab] = useState('Trends');
  const [filter, setFilter] = useState('All');
  const [nav, setNav] = useState<TabKey>('pod');
  const [sheet, setSheet] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [altWin, setAltWin] = useState(true);
  const [picked, setPicked] = useState<string | null>('ninja');
  const [podName, setPodName] = useState('');
  const [code, setCode] = useState('K7Q');

  return (
    <View style={styles.root}>
      <Screen testID="kit">
        <TopBar title="Components" />
        <Segmented options={THEMES} value={preference} onChange={setPreference} label="Theme" testID="kit-theme" />

        <H2>Buttons</H2>
        <Line>
          <Button onPress={nothing}>Start game</Button>
          <Button onPress={nothing} held="pressed">
            Pressed
          </Button>
          <Button variant="secondary" onPress={nothing}>
            Quick game
          </Button>
          <Button variant="ghost" onPress={nothing}>
            All decks
          </Button>
          <Button variant="danger" onPress={nothing}>
            Discard
          </Button>
        </Line>
        <Line style={styles.gapTop}>
          <Button size="s" onPress={nothing}>
            Create event
          </Button>
          <Button size="s" variant="secondary" onPress={nothing}>
            Your recap
          </Button>
          <IconButton icon="close" label="Close" onPress={nothing} />
          <IconButton icon="more" label="More" onPress={nothing} />
          <Button onPress={nothing} disabled>
            Save
          </Button>
          <Button onPress={nothing} held="focus">
            Focus
          </Button>
          <Button onPress={nothing} loading>
            Saving
          </Button>
        </Line>
        <Button block icon="plus" onPress={nothing} style={styles.gapTop}>
          Start a pod
        </Button>

        <H2>Fields</H2>
        <View style={styles.stack}>
          <TextField label="Deck name" placeholder="Ninja Tax" />
          <TextField label="Commander" defaultValue="Yuriko, the Tig" held="focus" />
          <TextField label="Pod name" defaultValue="Table Two" error="Another pod already has this name" />
          <TextField label="Moxfield, ManaBox or Archidekt link" icon="link" placeholder="moxfield.com/decks/…" />
          <Input icon="search" placeholder="Commander" accessibilityLabel="Commander" />
          <CodeInput value={code} onChange={setCode} length={6} accessibilityLabel="Invite code" held="focus" />
          <CodeInput value="KTR49" onChange={nothing} length={6} accessibilityLabel="Invite code, wrong" invalid />
        </View>

        <H2>Choices</H2>
        <Segmented options={['Decks', 'Games', 'Rivals']} value={view} onChange={setView} kind="tabs" label="Show" />
        <Segmented options={[20, 30, 40]} value={life} onChange={setLife} big label="Starting life" style={styles.gapTop} />
        <Line style={styles.gapTop}>
          {['All', '3 players', '4 players'].map((name) => (
            <Chip key={name} on={filter === name} onPress={() => setFilter(name)}>
              {name}
            </Chip>
          ))}
          <Chip variant="accent" icon="crown">
            Kingmaker
          </Chip>
          <Chip gem="mythic">S</Chip>
          <Chip iconAfter="chevron" onPress={nothing}>
            S1
          </Chip>
          <ManaPips colors="WUB" />
        </Line>
        <Tabs tabs={['Trends', 'Decks', 'Combat', 'Rivals', 'Insights']} value={tab} onChange={setTab} label="Stats" style={styles.gapTop} />

        <H2>Rows</H2>
        <Group>
          <Row rank={1} leading={<Avatar name="Jess" decorative />} title="Jess" sub="13–22" trailing={<Elo value={1032} delta={15} />} onPress={nothing} />
          <Row leading={<ArtThumb src={ART.yuriko} />} title="Ninja Tax" sub="Yuriko, the Tiger's Shadow" trailing={<ManaPips colors="UB" />} onPress={nothing} />
          <Row
            leading={<Icon name="swords" size={20} color={colors.textTertiary} />}
            trailing={
              <Text variant="caption" color="textTertiary" tabular>
                58m
              </Text>
            }
          >
            <Text variant="bodyS">Jess took out Owen</Text>
          </Row>
          <Row title="Pods" plain value={2} chevron onPress={nothing} />
        </Group>
        <SectionHead title="Badges" link={{ label: 'All 6', onPress: nothing }} style={styles.gapTopL} />
        <SectionHead title="Last game" link={{ accessibilityLabel: 'Last game', onPress: nothing }} />
        <SectionHead title="Mana curve" aside="3.1 average" />

        <H2>Deck tiles</H2>
        <DeckGrid>
          <DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={18} wins={2} losses={9} onPress={nothing} />
          <DeckTile name="Counters Matter" sub="Jess" art={ART.marath} colors="WRG" winRate={55} wins={6} losses={5} place={1} onPress={nothing} />
          <DeckTile name="Elemental Surge" sub="Omnath, Locus of the Roil" commander="Omnath, Locus of the Roil" colors="URG" onPress={nothing} />
          <AddDeckTile onPress={nothing} />
        </DeckGrid>
        <H3>Rail, with lists</H3>
        <DeckRail>
          <DeckTile name="Extra Turns, Sorry" sub="Narset, Enlightened Master" art={ART.narset} colors="WUR" winRate={35} wins={6} losses={11} bracket={3} onPress={nothing} />
          <DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={18} wins={2} losses={9} bracket={4} onPress={nothing} />
          <DeckTile name="The Returned King" sub="Kenrith, the Returned King" art={ART.kenrith} colors="WUBRG" winRate={17} wins={1} losses={5} listed onPress={nothing} />
        </DeckRail>
        <H3>Commanders, win rate alone</H3>
        <DeckRail>
          <DeckTile name="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={29} record={false} place={1} />
          <DeckTile name="Kenrith, the Returned King" art={ART.kenrith} colors="WUBRG" winRate={24} record={false} place={2} />
          <DeckTile name="Narset, Enlightened Master" art={ART.narset} colors="WUR" winRate={31} record={false} place={4} />
        </DeckRail>
        <H3>Card face</H3>
        <Line>
          <CardFace src={CARD} name="Narset, Enlightened Master" width={110} />
          <CardFace name="Counterspell" width={110} />
        </Line>

        <H2>Badges</H2>
        <BadgeShelf>
          <Award coin={{ place: 1, icon: 'crown', tag: 'S1' }} title="Champion" sub="Season 1" onPress={nothing} />
          <Award coin={{ place: 2, tag: 'S1', children: 2 }} title="2nd place" sub="Season 1" onPress={nothing} />
          <Award coin={{ place: 3, founder: true, children: 3 }} title="3rd place" sub="Founder's" onPress={nothing} />
          <Award coin={{ tone: 'peak', icon: 'bolt', tag: 'S1' }} title="Peak Elo" sub="1042" onPress={nothing} />
          <Award coin={{ place: 1, art: ART.narset, shape: 'card', tag: 'S1' }} title="Top deck" sub="Extra Turns" onPress={nothing} />
          <Award coin={{ place: 2, art: ART.kozilek, medal: 2 }} title="2nd" sub="Eldrazi Night" onPress={nothing} />
        </BadgeShelf>
        <View style={styles.centre}>
          <AwardCoin place={2} tag="S1" size="l">
            2
          </AwardCoin>
        </View>

        <H2>How it went</H2>
        <Story>
          <StoryItem icon="dice" title="Owen" detail="Went first" />
          <StoryItem art={ART.breya} out title="Owen" detail="Out to Jess" detailIcon="swords" tag="3rd" />
          <StoryItem art={ART.yuriko} out title="Nathan" detail="Scooped" detailIcon="flag" tag="2nd" />
          <StoryItem art={ART.teysa} win title="Jess wins" detail="1 knockout" detailIcon="swords" tagIcon="crown" />
        </Story>

        <H2>Navigation</H2>
        <Frame height={110} testID="kit-nav">
          <View style={styles.pinBottom}>
            <TabBar active={nav} onSelect={setNav} onPlay={nothing} safeAreaBottom={34} />
          </View>
        </Frame>
        <View style={styles.gapTop}>
          <Frame height={110}>
            <View style={styles.pinBottom}>
              <TabBar active="stats" onSelect={nothing} onPlay={nothing} counts={{ me: 2 }} safeAreaBottom={34} />
            </View>
          </Frame>
        </View>
        <H3>With no pod</H3>
        <Frame height={110}>
          <View style={styles.pinBottom}>
            <TabBar tabs={PODLESS_TAB_KEYS} active="everyone" onSelect={nothing} onPlay={nothing} playLabel="Quick game" safeAreaBottom={34} />
          </View>
        </Frame>

        <H2>Sheets</H2>
        <Frame height={470} testID="kit-sheet-pods">
          <Sheet inline open onClose={nothing} title="Pods">
            <Group plain>
              <Row flush leading={<Avatar name="Table Two" tone="accent" decorative />} title="Table Two" sub="6 players" trailing={<Icon name="check" size={20} color={colors.accent} />} onPress={nothing} />
              <Row flush leading={<Avatar name="Cousins" decorative />} title="Cousins" sub="4 players" onPress={nothing} />
              <Row
                flush
                leading={
                  <Avatar name="New pod" tone="plain" decorative>
                    <Icon name="plus" size={20} />
                  </Avatar>
                }
                title="New pod"
                onPress={nothing}
              />
            </Group>
          </Sheet>
        </Frame>
        <View style={styles.gapTop}>
          <Frame height={470} testID="kit-sheet-damage">
            <Sheet inline open onClose={nothing} title="Priya">
              <Text variant="label" color="textSecondary" style={styles.sheetSub}>
                Commander damage taken
              </Text>
              <Group plain>
                <Row flush leading={<ArtThumb src={ART.yuriko} />} title="Nathan" sub="Yuriko" trailing={<Stepper value={6} />} />
                <Row flush leading={<ArtThumb src={ART.teysa} />} title="Jess" sub="Teysa" trailing={<Stepper value={0} />} />
                <Row flush leading={<ArtThumb src={ART.xenagos} />} title="Theo" sub="Xenagos" trailing={<Stepper value={17} loss />} />
              </Group>
            </Sheet>
          </Frame>
        </View>
        <Button variant="secondary" onPress={() => setSheet(true)} style={styles.gapTop} testID="kit-open-sheet">
          Open a sheet
        </Button>

        <H2>Empty and done</H2>
        <View style={styles.stack}>
          <EmptyState icon="deck" title="No decks yet">
            <Button size="s" onPress={nothing}>
              Add deck
            </Button>
          </EmptyState>
          <EmptyState icon="dice" title="No games this season">
            <Button size="s" onPress={nothing}>
              Start a game
            </Button>
          </EmptyState>
          <Toast message="Game saved" actionLabel="Undo" onAction={nothing} style={styles.start} />
          <Button variant="secondary" size="s" onPress={() => showToast('Game saved', { actionLabel: 'Undo', onAction: nothing })} style={styles.start} testID="kit-show-toast">
            Show a toast
          </Button>
        </View>

        <H2>Text</H2>
        <View style={styles.stackS}>
          {TEXT_VARIANTS.map((variant) => (
            <Text key={variant} variant={variant} numberOfLines={1}>
              {variant.startsWith('stat') ? `${variant} 1032` : variant}
            </Text>
          ))}
        </View>

        <H2>Avatars</H2>
        <Line>
          <Avatar name="Theo" size="s" />
          <Avatar name="Jess" />
          <Avatar name="Nathan" me />
          <Avatar name="Owen" size={56} />
          <Avatar name="Nathan" size="l" me />
        </Line>
        <Line style={styles.gapTop}>
          <Avatar name="Jess" size={64} ring="mythic" />
          <Avatar name="Priya" size={64} ring="rare" />
          <Avatar name="Nathan" size={64} ring="uncommon" />
          <Avatar name="Kai" size={64} src={ART.kenrith} />
          <Avatar name="Jess" size="l" ring="mythic" cutout="canvas" cutoutWidth={4} />
          <Avatar name="Table Two" tone="accent" />
          <Avatar name="Invite" tone="plain">
            <Icon name="plus" size={20} />
          </Avatar>
        </Line>
        <View style={[styles.panel, styles.gapTop]}>
          <AvatarStack people={[{ name: 'Jess' }, { name: 'Priya' }, { name: 'Nathan', me: true }, { name: 'Theo' }, { name: 'Owen' }]} more={3} />
        </View>

        <H2>Figures</H2>
        <Figures
          items={[
            { value: 998, label: 'Elo' },
            { value: 9, label: 'Wins' },
            { value: 34, label: 'Games' },
            { value: '26%', label: 'Win rate' },
          ]}
        />
        <Figures
          style={styles.gapTopL}
          items={[
            { value: '14–9', label: 'Record' },
            { value: '61%', label: 'Win rate' },
            { value: 1021, label: 'Elo at the end' },
          ]}
        />
        <Figures
          style={styles.gapTopL}
          items={[
            { value: 6, label: 'Players' },
            { value: 48, label: 'Games' },
          ]}
        />
        <Figures
          style={styles.gapTopL}
          items={[
            { value: '31%', label: 'Blue', lead: <ManaSymbol color="U" size={18} /> },
            { value: '28%', label: 'Red', lead: <ManaSymbol color="R" size={18} /> },
            { value: '26%', label: 'Green', lead: <ManaSymbol color="G" size={18} /> },
            { value: '22%', label: 'White', lead: <ManaSymbol color="W" size={18} /> },
          ]}
        />
        <IconFigures style={styles.gapTopL} items={[{ value: 1032, word: 'Elo' }, { value: 13, word: 'wins' }, { value: 35, word: 'games' }]} />
        <IconFigures
          style={styles.gapTop}
          size="s"
          items={[
            { value: '1h 26m', icon: 'timer', accessibilityLabel: 'Length 1h 26m' },
            { value: 2, word: 'knockouts', icon: 'swords' },
            { value: 4, icon: 'users', accent: true, accessibilityLabel: '4 players' },
          ]}
        />

        <H2>Pulse</H2>
        <PulseStrip cards={PULSE} label="Pod stats" elapsed={pulseAt} testID="kit-pulse" />
        <H3>A card alone</H3>
        <PulseCard card={PULSE[3]} />

        <H2>Podium</H2>
        <Podium
          places={[
            { name: 'Jess', value: 1032, delta: 15, onPress: nothing },
            { name: 'Priya', value: 1007, onPress: nothing },
            { name: 'Nathan', value: 998, onPress: nothing },
          ]}
        >
          <Row rank={4} leading={<Avatar name="Theo" size="s" decorative />} title="Theo" trailing={<Elo value={982} size="s" />} minHeight={50} onPress={nothing} />
          <Row rank={5} leading={<Avatar name="Owen" size="s" decorative />} title="Owen" trailing={<Elo value={980} size="s" />} minHeight={50} onPress={nothing} />
        </Podium>

        <H2>Small pieces</H2>
        <Line>
          <Gem rarity="mythic" />
          <Gem rarity="rare" />
          <Gem rarity="uncommon" />
          <Gem rarity="common" />
          <PlaceChip place={1} />
          <PlaceChip place={2} />
          <PlaceChip place={4} />
          <ManaPips colors="WUBRG" />
          <ManaSymbol color="C" size={24} />
        </Line>
        <Line style={styles.gapTop}>
          <IdentityBar colors="WUR" style={styles.identity} />
          <IdentityBar colors="UB" flush style={styles.identity} />
          <Rank place={1} />
          <Rank place={2} />
          <Rank place={3} />
          <Rank place={4} />
          <Rank place={1} variant="place" />
          <Rank place={2} variant="place" />
        </Line>
        <Line style={styles.gapTop}>
          <ArtThumb src={ART.xenagos} />
          <ArtThumb src={ART.breya} muted />
          <ArtThumb src={ART.narset} width={64} height={46} />
          <ArtThumb />
          <Elo value={1032} delta={15} />
          <Elo value={1001} delta={-8} size="m" />
          <EloDelta value={15} />
          <EloDelta value={-8} />
        </Line>
        <SeasonLine name="S1" progress={0.72} left="26d" style={styles.gapTopL} />
        <SeasonLine name="S1" progress={0.72} left="26d" compact style={styles.gapTop} />
        <SectionHead title="S1" aside={<SeasonLine progress={0.72} left="26d" style={styles.grow} />} style={styles.gapTopL} />
        <Line style={styles.gapTopL}>
          <WinLossBar wins={13} losses={22} style={styles.winLoss} />
          <Sparkline values={[988, 992, 990, 998, 996, 1002, 1000, 1006, 1008, 1012]} label="Jess, Elo over the season" />
          <Sparkline values={[1016, 1020, 1022, 1016, 1010, 1012, 1008, 1010, 1006, 1004]} />
        </Line>
        <HeadToHead left={{ name: 'Nathan', me: true, wins: 4 }} right={{ name: 'Jess', wins: 7 }} style={styles.gapTopL} onPress={nothing} />
        <Art src={ART.kenrith} scrim style={[styles.artBox, styles.gapTopL]}>
          <View style={styles.artBoxOver}>
            <Icon name="crown" size={22} color={colors.accent} />
          </View>
        </Art>

        <H2>Bracket band</H2>
        <BracketBand mark={4.2}>
          <View style={styles.bandPod}>
            {BAND_POD.map(({ power, name, src, me }) => (
              <Avatar key={power} name={name} src={src} size={24} me={me} style={[styles.bandFace, { left: `${powerLeft(power)}%` }]} />
            ))}
          </View>
        </BracketBand>
        <BracketBand size="m" selected={3} onPressBracket={nothing} mark={4.2} style={styles.gapTopL} />
        <BracketBand size="m" caret={7.3} lit={4} mark={4.2} style={styles.gapTopL} />
        <BracketBand size="m" caret={6.1} lit={3} mark={4.2} style={styles.gapTopL} />
        <BracketBand size="m" caret={7.3} lit={4} mark={4.2} elapsed={pulseAt ?? 1200} style={styles.gapTopL} />

        <H2>Page head</H2>
        <TopBar title="Stats" actions={<Chip iconAfter="chevron" onPress={nothing}>S1</Chip>} />
        <TopBar onBack={nothing} actions={<IconButton icon="share" label="Share" onPress={nothing} />} />
        {/* What a stack header draws for a pushed page */}
        <TopBar size="m" title="Edit profile" onBack={nothing} actions={<IconButton icon="plus" label="Add" onPress={nothing} />} />
        <View style={styles.gapTop}>
          <ArtHero
            art={ART.teysa}
            onBack={nothing}
            actions={<IconButton icon="more" label="More" variant="scrim" onPress={nothing} />}
            kicker={<Icon name="crown" size={22} color={colors.accent} />}
            title="Jess"
            sub="Death Taxes Twice"
          />
        </View>
        <View style={styles.gapTop}>
          <ArtHero
            art={[ART.xenagos, ART.teysa, ART.yuriko, null, ART.marath]}
            height={236}
            onBack={nothing}
            actions={<IconButton icon="share" label="Share" variant="scrim" onPress={nothing} />}
            kicker={<Text variant="label" color="textSecondary">Thursday, Dec 4 · Jess&apos;s place</Text>}
            title="Commander at Jess's"
          />
        </View>
        <Section title="How it went">
          <Text variant="bodyS" color="textSecondary">
            Section
          </Text>
        </Section>

        <H2>States</H2>
        <View style={styles.stack}>
          <Loading />
          <LoadFailed onRetry={nothing} />
          <Line>
            <LiveDot />
            <Spinner />
            <Art src={ART.teysa} style={styles.liveArt}>
              <LiveDot onArt style={styles.liveOnArt} />
            </Art>
            <Knot size={46} label="PodPal" />
          </Line>
        </View>

        <H2>Switch, select and text area</H2>
        <View style={styles.stack}>
          <Field label="Description">
            <Textarea accessibilityLabel="Description" placeholder="Thursdays at Kai's" />
          </Field>
          <Switch label="Alternative win" checked={altWin} onChange={setAltWin} />
          <Switch label="Alternative win" checked={false} onChange={nothing} disabled />
          <Select
            label="Deck"
            placeholder="Choose a deck"
            value={picked}
            onChange={setPicked}
            options={[
              { value: 'ninja', label: 'Ninja Tax', sub: "Yuriko, the Tiger's Shadow", leading: <ArtThumb src={ART.yuriko} /> },
              { value: 'taxes', label: 'Death Taxes Twice', sub: 'Teysa Karlov', leading: <ArtThumb src={ART.teysa} /> },
            ]}
          />
        </View>

        <H2>Sheet foot and confirm</H2>
        <View style={styles.stack}>
          <SheetActions>
            <Button variant="secondary" onPress={nothing}>
              Keep playing
            </Button>
            <Button onPress={nothing}>End game</Button>
          </SheetActions>
          <SheetActions stacked>
            <Button variant="danger" block onPress={nothing}>
              Delete game
            </Button>
            <Button variant="secondary" block onPress={nothing}>
              Cancel
            </Button>
          </SheetActions>
          <Button variant="secondary" onPress={() => setConfirming(true)} testID="kit-open-confirm">
            Open a confirm sheet
          </Button>
        </View>

        <H2>More states of a tile, a stack and a bar</H2>
        <DeckGrid>
          <DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={18} wins={2} losses={9} bracket={4} off="Disabled" onPress={nothing} />
          <CardFace src={ART.narset} name="Narset, Enlightened Master" selected onPress={nothing} />
        </DeckGrid>
        <Line style={styles.gapTopL}>
          <AvatarStack
            apart
            people={[
              { name: 'Kai', onPress: nothing },
              { name: 'Owen', onPress: nothing },
            ]}
          />
          <Chip leading={<Gem rarity="rare" />} iconAfter="close" onPress={nothing}>
            Bloomburrow
          </Chip>
        </Line>
        <HeadToHead left={{ name: 'Nathan', me: true, wins: 1 }} right={{ name: 'Jess', wins: 7 }} style={styles.gapTopL} />
      </Screen>

      <ConfirmSheet open={confirming} title="Delete Ninja Tax?" action="Delete" onConfirm={() => setConfirming(false)} onClose={() => setConfirming(false)} />

      <Sheet open={sheet} onClose={() => setSheet(false)} title="New pod" testID="kit-sheet">
        <View style={styles.stack}>
          <TextField label="Pod name" value={podName} onChangeText={setPodName} placeholder="Thursday Night Magic" />
          <Button block onPress={() => setSheet(false)}>
            Start a pod
          </Button>
        </View>
      </Sheet>
      <Toasts offset={16} />
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  root: { flex: 1 },
  h2: { marginTop: 44, marginBottom: space[3] },
  h3: { marginTop: space[5], marginBottom: 10 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[3] },
  stack: { gap: space[4] },
  stackS: { gap: space[2] },
  gapTop: { marginTop: space[3] },
  gapTopL: { marginTop: space[5] },
  bandPod: { height: 28 },
  bandFace: { position: 'absolute', bottom: 0, marginLeft: -12 },
  start: { alignSelf: 'flex-start' },
  centre: { alignItems: 'center', marginTop: space[8] },
  frame: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bgCanvas, borderWidth: 1, borderColor: colors.lineSubtle },
  pinBottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheetSub: { marginBottom: space[2] },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepperValue: { width: 44, fontSize: 26, lineHeight: 32 },
  panel: { padding: space[4], borderRadius: radius.sm, backgroundColor: colors.bgSurface },
  grow: { flex: 1 },
  identity: { width: 96 },
  winLoss: { width: 120 },
  artBox: { height: 168, borderRadius: radius.md },
  liveArt: { width: 64, height: 44, borderRadius: radius.xs, overflow: 'hidden' },
  liveOnArt: { position: 'absolute', top: 6, left: 6 },
  artBoxOver: { position: 'absolute', left: space[4], top: space[4] },
}));
