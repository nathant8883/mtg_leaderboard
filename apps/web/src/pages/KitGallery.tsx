import { powerLeft } from '@podpal/core';
import { iconNames } from '@podpal/tokens/icons';
import { useState, type CSSProperties, type ReactNode } from 'react';

import { useTheme } from '../theme';
import type { ThemePreference } from '../theme';
import {
  AddDeckTile,
  ArtHero,
  ArtThumb,
  Avatar,
  AvatarStack,
  Award,
  AwardCoin,
  BadgeShelf,
  Banner,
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
  PlaceChip,
  Podium,
  type PulseCardData,
  PulseStrip,
  Row,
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
  Textarea,
  TextField,
  Toast,
  TopBar,
  WinLossBar,
} from '../ui';

/* The demo pod's commander art, as the seed has it (tools/v2-check/seed/pod.json). */
const art = (path: string) => `https://cards.scryfall.io/art_crop/front/${path}.jpg`;
const ART = {
  narset: art('f/2/f210adb7-b389-4672-a3eb-0ced9bfe190c'),
  yuriko: art('3/b/3bd81ae6-e628-447a-a36b-597e63ede295'),
  kenrith: art('5/6/56c1227e-bea7-47cb-bbec-389a3d585af5'),
  teysa: art('b/c/bcfaa19e-995e-447d-a0a2-46e5d117d5ec'),
  marath: art('5/7/57afa796-db46-45ff-91bd-f02922e5f33d'),
  yidris: art('c/2/c219dd22-433c-4f6a-a0c4-fae12239291c'),
  xenagos: art('3/1/3184b138-1109-4195-9d96-4f190164e98b'),
  kozilek: art('f/0/f06fc6e0-b22c-40d3-bb53-d5ec400d921c'),
  breya: art('8/b/8bf3929c-957f-4ea2-a27d-7d53979844af'),
};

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

const PODIUM = [
  { name: 'Jess', value: 1032, delta: 15 },
  { name: 'Priya', value: 1007 },
  { name: 'Nathan', value: 998 },
] as const;

/* The leaderboard mock's five rows. */
const STANDINGS = [
  { name: 'Jess', value: 1032, delta: 15, wins: 13, losses: 22, me: false, elo: [988, 992, 990, 998, 996, 1002, 1000, 1006, 1008, 1012] },
  { name: 'Priya', value: 1007, delta: -5, wins: 9, losses: 26, me: false, elo: [1012, 1010, 1016, 1012, 1008, 1010, 1014, 1012, 1008, 1006] },
  { name: 'Nathan', value: 998, delta: -8, wins: 9, losses: 25, me: true, elo: [1016, 1020, 1022, 1016, 1010, 1012, 1008, 1010, 1006, 1004] },
  { name: 'Theo', value: 982, delta: -8, wins: 6, losses: 29, me: false, elo: [1010, 1008, 1004, 1006, 1010, 1004, 1002, 1004, 1000, 1002] },
  { name: 'Owen', value: 980, delta: -7, wins: 6, losses: 30, me: false, elo: [1004, 1002, 1006, 1000, 1004, 1002, 1006, 1002, 1000, 1000] },
];

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'night', label: 'Night' },
  { value: 'day', label: 'Day' },
];

/* The sheet demos stand on a phone with a home indicator, as the mocks do. */
const HOME_INDICATOR = { '--pp-safe-bottom': '34px' } as CSSProperties;

function H2({ children }: { children: ReactNode }) {
  return <h2 className="type-display-m mt-11 mb-1.5">{children}</h2>;
}

function H3({ children }: { children: ReactNode }) {
  return <h3 className="type-title text-text-secondary mt-6 mb-2.5">{children}</h3>;
}

function Line({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center gap-3 ${className}`}>{children}</div>;
}

/** A phone-wide column with the page gutter, for looking at components in a mock's layout. */
function Phone({ name, children, className = '' }: { name: string; children: ReactNode; className?: string }) {
  return (
    <div data-kit-phone={name} className={`relative w-[390px] overflow-hidden bg-bg-canvas px-gutter pb-6 shadow-[inset_0_0_0_1px_var(--color-line-subtle)] ${className}`}>
      {children}
    </div>
  );
}

function Stepper({ value, tone }: { value: number; tone?: 'loss' }) {
  return (
    <div className="flex items-center gap-1.5">
      <IconButton icon="minus" label="Less" iconSize={18} className="size-10" />
      <b className={`w-11 text-center font-display text-[26px] leading-none font-bold ${tone === 'loss' ? 'text-signal-loss' : ''}`}>{value}</b>
      <IconButton icon="plus" label="More" iconSize={18} className="size-10" />
    </div>
  );
}

function Damage({ name, commander, src, value, tone }: { name: string; commander: string; src: string; value: number; tone?: 'loss' }) {
  return (
    <div className="grid grid-cols-[44px_1fr_auto] items-center gap-3 py-2.5 shadow-[inset_0_-1px_0_var(--color-line-subtle)]">
      <ArtThumb src={src} />
      <div>
        <div className="type-title">{name}</div>
        <div className="type-body-s text-text-secondary">{commander}</div>
      </div>
      <Stepper value={value} tone={tone} />
    </div>
  );
}

/** `/kit?t=1500` holds the pulse strips 1500 ms after they appeared, for stills. */
function heldAt(): number | undefined {
  const t = new URLSearchParams(window.location.search).get('t');
  return t != null && t !== '' && Number.isFinite(Number(t)) ? Number(t) : undefined;
}

/** Every component of the web kit on one page, in the order of the design's components sheet. Dev builds only. */
export function KitGallery() {
  const { preference, setPreference } = useTheme();
  const [held] = useState(heldAt);
  const [view, setView] = useState('Decks');
  const [life, setLife] = useState(40);
  const [filter, setFilter] = useState('All');
  const [tab, setTab] = useState('Trends');
  const [board, setBoard] = useState('Players');
  const [sheet, setSheet] = useState(false);
  const [name, setName] = useState('');
  const [format, setFormat] = useState('draft');
  const [altWin, setAltWin] = useState(true);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('KTR');

  return (
    <div className="relative mx-auto w-full max-w-[780px] px-9 pt-10 pb-14 text-text-primary" data-kit-gallery="">
      <div className="absolute top-10 right-9 w-[220px]">
        <Segmented options={THEMES} value={preference} onChange={setPreference} label="Theme" />
      </div>
      <h1 className="type-display-l">Components</h1>

      <H2>Buttons</H2>
      <Line>
        <Button>Start game</Button>
        <Button className="pp-is-pressed">Pressed</Button>
        <Button variant="secondary">Quick game</Button>
        <Button variant="ghost">All decks</Button>
        <Button variant="danger">Discard</Button>
      </Line>
      <Line className="mt-3">
        <Button size="s">Create event</Button>
        <Button size="s" variant="secondary">
          Your recap
        </Button>
        <IconButton icon="close" label="Close" />
        <IconButton icon="more" label="More" />
        <Button disabled>Save</Button>
        <Button className="pp-is-focus">Focus</Button>
      </Line>

      <H2>Fields</H2>
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Deck name" placeholder="Ninja Tax" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField label="Commander" defaultValue="Yuriko, the Tig" className="pp-is-focus" />
        <TextField label="Pod name" defaultValue="Table Two" error="Another pod already has this name" />
        <TextField label="Moxfield, ManaBox or Archidekt link" icon="link" placeholder="moxfield.com/decks/…" />
      </div>

      <H2>Choices</H2>
      <Segmented options={['Decks', 'Games', 'Rivals']} value={view} onChange={setView} kind="tabs" label="Show" className="w-[360px]" />
      <Segmented options={[20, 30, 40]} value={life} onChange={setLife} big label="Starting life" className="mt-3 w-[420px]" />
      <Line className="mt-3">
        {['All', '3 players', '4 players'].map((label) => (
          <Chip key={label} on={filter === label} onClick={() => setFilter(label)}>
            {label}
          </Chip>
        ))}
        <Chip variant="accent" icon="crown">
          Kingmaker
        </Chip>
        <Chip gem="mythic">S</Chip>
        <ManaPips colors="WUB" />
      </Line>

      <H2>Rows</H2>
      <Group className="w-[400px]">
        <Row rank={1} leading={<Avatar name="Jess" decorative />} title="Jess" sub="13–22" trailing={<Elo value={1032} delta={15} />} />
        <Row leading={<ArtThumb src={ART.yuriko} />} title="Ninja Tax" sub="Yuriko, the Tiger's Shadow" trailing={<ManaPips colors="UB" />} />
        <Row leading={<Icon name="swords" size={20} className="text-text-tertiary" />} trailing={<span className="type-caption text-text-tertiary tabular-nums">58m</span>}>
          <span className="type-body-s">Jess took out Owen</span>
        </Row>
        <Row title="Pods" plain value="2" chevron onClick={() => {}} />
      </Group>

      <H2>Deck tiles</H2>
      <div className="grid grid-cols-4 gap-3">
        <DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={18} wins={2} losses={9} />
        <DeckTile name="Counters Matter" sub="Jess" art={ART.marath} colors="WRG" winRate={55} wins={6} losses={5} place={1} />
        <DeckTile name="Elemental Surge" sub="Omnath, Locus of the Roil" commander="Omnath, Locus of the Roil" colors="URG" wins={0} losses={0} />
        <AddDeckTile onClick={() => {}} />
      </div>
      <p className="type-caption text-text-tertiary mt-2">Normal, ranked, no art yet (the deck's colours stand in), add.</p>

      <H2>Badges</H2>
      <BadgeShelf bleed={false} className="gap-[18px] py-0">
        <Award coin={{ place: 1, icon: 'crown', tag: 'S1' }} title="Champion" sub="Season 1" />
        <Award coin={{ place: 2, tag: 'S1', children: 2 }} title="2nd place" sub="Season 1" />
        <Award coin={{ place: 3, founder: true, children: 3 }} title="3rd place" sub="Founder's" />
        <Award coin={{ tone: 'peak', icon: 'bolt', tag: 'S1' }} title="Peak Elo" sub="1042" />
        <Award coin={{ place: 1, art: ART.narset, shape: 'card', tag: 'S1' }} title="Top deck" sub="Extra Turns" />
        <Award coin={{ place: 2, art: ART.kozilek, medal: 2 }} title="2nd" sub="Eldrazi Night" />
      </BadgeShelf>
      <p className="type-caption text-text-tertiary mt-2.5">
        Season placings, peak Elo, deck placings, event placings. Struck in gold for 1st, silver 2nd, bronze 3rd, violet for peak Elo; the Founder's Season ribbon carries a star.
      </p>

      <H2>How it went</H2>
      <Story className="max-w-[360px]">
        <StoryItem icon="dice" title="Owen" detail="Went first" />
        <StoryItem art={ART.breya} out title="Owen" detail="Out to Jess" detailIcon="swords" tag="3rd" />
        <StoryItem art={ART.yuriko} out title="Nathan" detail="Scooped" detailIcon="flag" tag="2nd" />
        <StoryItem art={ART.teysa} win title="Jess wins" detail="1 knockout" detailIcon="swords" tagIcon="crown" />
      </Story>

      <H2>Navigation</H2>
      <div className="relative h-[110px] overflow-hidden rounded-sm shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
        <TabBar fixed={false} safeAreaBottom={34} active="pod" />
      </div>
      <div data-theme="day" className="relative mt-2.5 h-[110px] overflow-hidden rounded-sm shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
        <TabBar fixed={false} safeAreaBottom={34} active="stats" counts={{ me: 2 }} />
      </div>
      <div className="relative mt-2.5 h-[110px] overflow-hidden rounded-sm shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
        <TabBar fixed={false} safeAreaBottom={34} podless active="everyone" playLabel="Quick game" />
      </div>

      <H2>Sheets</H2>
      <div className="grid grid-cols-2 gap-4">
        <div className="relative h-[470px] overflow-hidden rounded-md bg-bg-canvas shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
          <Sheet inline open onClose={() => {}} title="Pods" style={HOME_INDICATOR}>
            <Row
              className="pl-0"
              leading={<Avatar name="Table Two" decorative className="bg-accent text-text-inverse" />}
              title="Table Two"
              sub="6 players"
              trailing={<Icon name="check" size={20} className="text-accent" />}
            />
            <Row className="pl-0" leading={<Avatar name="Cousins" decorative />} title="Cousins" sub="4 players" />
            <Row
              className="pl-0"
              leading={
                <Avatar name="New pod" decorative className="bg-transparent">
                  <Icon name="plus" size={20} />
                </Avatar>
              }
              title="New pod"
            />
          </Sheet>
        </div>
        <div className="relative h-[470px] overflow-hidden rounded-md bg-bg-canvas shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
          <Sheet inline open onClose={() => {}} title="Priya" style={HOME_INDICATOR}>
            <div className="type-label text-text-secondary -mt-1 mb-2">Commander damage taken</div>
            <Damage name="Nathan" commander="Yuriko" src={ART.yuriko} value={6} />
            <Damage name="Jess" commander="Teysa" src={ART.teysa} value={0} />
            <Damage name="Theo" commander="Xenagos" src={ART.xenagos} value={17} tone="loss" />
          </Sheet>
        </div>
      </div>

      <H2>Empty and done</H2>
      <div className="grid grid-cols-2 gap-4">
        <EmptyState icon="deck" title="No decks yet">
          <Button size="s">Add deck</Button>
        </EmptyState>
        <EmptyState icon="dice" title="No games this season">
          <Button size="s">Start a game</Button>
        </EmptyState>
      </div>
      <div className="mt-4">
        <Toast message="Game saved" actionLabel="Undo" onAction={() => {}} />
      </div>

      {/* ---- Past the design's sheet: the shell's banners, the moving parts, then every small piece ---- */}

      <H2>Banners</H2>
      <div className="grid gap-px overflow-hidden rounded-sm bg-bg-raised">
        <Banner tone="warn">You're offline</Banner>
        <Banner actionLabel="Sync now" onAction={() => {}}>
          2 games unsynced
        </Banner>
        <Banner tone="accent" actionLabel="Update" onAction={() => {}} onDismiss={() => {}}>
          Update available
        </Banner>
      </div>

      <H2>Live</H2>
      <Line>
        <Button variant="secondary" onClick={() => setSheet(true)}>
          Open sheet
        </Button>
        <Button variant="secondary" onClick={() => showToast('Game saved', { actionLabel: 'Undo', onAction: () => {} })}>
          Show toast
        </Button>
      </Line>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Pods">
        <Row className="pl-0" leading={<Avatar name="Table Two" decorative />} title="Table Two" sub="6 players" onClick={() => setSheet(false)} />
        <Row className="pl-0" leading={<Avatar name="Cousins" decorative />} title="Cousins" sub="4 players" onClick={() => setSheet(false)} />
        <Row className="pl-0" title="Terms" plain chevron to="/terms" />
        <TextField label="Pod name" fieldClassName="mt-4" placeholder="Table Two" />
        <Button block className="mt-4" onClick={() => setSheet(false)}>
          Done
        </Button>
      </Sheet>

      <H2>Pulse</H2>
      <div data-kit="pulse">
        <PulseStrip cards={PULSE} bleed={false} label="Pod stats" elapsed={held} />
      </div>

      <H2>Podium</H2>
      <div data-kit="podium" className="w-[350px]">
        <Podium places={PODIUM}>
          <Row rank={4} leading={<Avatar name="Theo" size="s" decorative />} title="Theo" trailing={<Elo value={982} size="s" />} />
          <Row rank={5} leading={<Avatar name="Owen" size="s" decorative />} title="Owen" trailing={<Elo value={980} size="s" />} />
        </Podium>
      </div>

      <H2>In place</H2>
      <H3>Home</H3>
      <Phone name="home" className="pt-4">
        <PulseStrip cards={PULSE} label="Pod stats" elapsed={held} />
        <Podium places={PODIUM} className="mt-[22px]">
          <Row rank={4} leading={<Avatar name="Theo" size="s" decorative />} title="Theo" trailing={<Elo value={982} size="s" />} />
          <Row rank={5} leading={<Avatar name="Owen" size="s" decorative />} title="Owen" trailing={<Elo value={980} size="s" />} />
        </Podium>
        <Section title="Decks" link={{ onClick: () => {} }} className="mt-[26px]">
          <DeckRail>
            <DeckTile name="Counters Matter" sub="Jess" art={ART.marath} colors="WRG" winRate={55} wins={6} losses={5} place={1} />
            <DeckTile name="Cascade Chaos" sub="Priya" art={ART.yidris} colors="UBRG" winRate={40} wins={2} losses={3} place={2} />
            <DeckTile name="Extra Turns, Sorry" sub="Nathan" art={ART.narset} colors="WUR" winRate={35} wins={6} losses={11} place={3} />
          </DeckRail>
        </Section>
      </Phone>

      <H3>Profile</H3>
      <Phone name="profile">
        <TopBar
          leading={
            <Chip iconAfter="chevron" onClick={() => {}}>
              S1
            </Chip>
          }
          actions={<IconButton icon="sliders" label="Settings" variant="plain" />}
        />
        <div className="mt-2 flex items-center gap-4">
          <Avatar name="Nathan" size="l" me decorative />
          <div>
            <h1 className="type-display-l">Nathan</h1>
            <div className="type-body-s text-text-secondary mt-0.5">Thursday Night Magic</div>
          </div>
        </div>
        <Figures
          className="mt-5"
          items={[
            { value: 998, label: 'Elo' },
            { value: 9, label: 'Wins' },
            { value: 34, label: 'Games' },
            { value: '26%', label: 'Win rate' },
          ]}
        />
        <Section title="Badges" link={{ label: 'All 6', onClick: () => {} }} className="mt-6">
          <BadgeShelf>
            <Award coin={{ place: 2, tag: 'S1', children: 2 }} title="2nd place" sub="Season 1" onClick={() => {}} />
            <Award coin={{ tone: 'peak', icon: 'bolt', tag: 'S1' }} title="Peak Elo" sub="1042" onClick={() => {}} />
            <Award coin={{ place: 1, art: ART.narset, shape: 'card', tag: 'S1' }} title="Top deck" sub="Extra Turns" onClick={() => {}} />
            <Award coin={{ place: 1, art: ART.kozilek, medal: 1 }} title="1st" sub="Eldrazi Night" onClick={() => {}} />
            <Award coin={{ place: 3, founder: true, children: 3 }} title="3rd place" sub="Founder's" onClick={() => {}} />
          </BadgeShelf>
        </Section>
        <Segmented options={['Decks', 'Games', 'Rivals']} value={view} onChange={setView} kind="tabs" label="Show" className="mt-[26px]" />
        <DeckGrid className="mt-3.5">
          <DeckTile large name="Extra Turns, Sorry" sub="Narset, Enlightened Master" art={ART.narset} colors="WUR" winRate={35} wins={6} losses={11} bracket={3} onClick={() => {}} />
          <DeckTile large name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={18} wins={2} losses={9} bracket={4} onClick={() => {}} />
          <DeckTile large name="The Returned King" sub="Kenrith, the Returned King" art={ART.kenrith} colors="WUBRG" winRate={17} wins={1} losses={5} onClick={() => {}} />
          <AddDeckTile onClick={() => {}} />
        </DeckGrid>
      </Phone>

      <H3>Game</H3>
      <Phone name="match">
        <ArtHero
          art={ART.teysa}
          onBack={() => {}}
          actions={<IconButton icon="more" label="More" variant="scrim" />}
          kicker={<Icon name="crown" size={22} title="Winner" />}
          title="Jess"
          sub="Death Taxes Twice"
        />
        <Figures
          className="mt-[18px]"
          items={[
            { value: 'Dec 4', label: 'Thursday' },
            { value: '1h 26m', label: 'Length' },
            { value: 3, label: 'Players' },
          ]}
        />
        <Section className="mt-6">
          <Group>
            <Row rank={1} rankVariant="place" leading={<ArtThumb src={ART.teysa} />} title="Jess" sub="Death Taxes Twice" trailing={<Elo value={1033} delta={15} size="m" />} />
            <Row rank={2} rankVariant="place" leading={<ArtThumb src={ART.yuriko} />} title="Nathan" sub="Ninja Tax" trailing={<Elo value={1001} delta={-8} size="m" />} />
            <Row rank={3} rankVariant="place" leading={<ArtThumb src={ART.breya} />} title="Owen" sub="Artifact Storm" trailing={<Elo value={978} delta={-7} size="m" />} />
          </Group>
        </Section>
        <Section title="How it went">
          <Story>
            <StoryItem icon="dice" title="Owen" detail="Went first" />
            <StoryItem art={ART.breya} out title="Owen" detail="Out to Jess" detailIcon="swords" tag="3rd" />
            <StoryItem art={ART.yuriko} out title="Nathan" detail="Scooped" detailIcon="flag" tag="2nd" />
            <StoryItem art={ART.teysa} win title="Jess wins" detail="1 knockout" detailIcon="swords" tagIcon="crown" />
          </Story>
        </Section>
      </Phone>

      <H3>Game night</H3>
      <Phone name="night">
        <ArtHero
          art={[ART.xenagos, ART.teysa, ART.yuriko, ART.teysa, null, ART.marath]}
          height={236}
          onBack={() => {}}
          actions={<IconButton icon="share" label="Share" variant="scrim" />}
          kicker={<span className="text-text-secondary">Thursday, Dec 4 · Jess&apos;s place</span>}
          title="Commander at Jess's"
        />
        <Section title="Decks">
          <DeckRail>
            <DeckTile name="Death Taxes Twice" sub="Teysa Karlov" art={ART.teysa} colors="WB" wins={2} losses={1} />
            <DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" wins={1} losses={3} />
            <DeckTile name="Hasty Fatties" sub="Xenagos, God of Revels" art={ART.xenagos} colors="RG" wins={0} losses={3} />
          </DeckRail>
        </Section>
      </Phone>

      <H3>Leaderboard</H3>
      <Phone name="leaderboard" className="h-[797px]">
        <TopBar
          title="Leaderboard"
          actions={
            <Chip iconAfter="chevron" onClick={() => {}}>
              S1
            </Chip>
          }
        />
        <Segmented options={['Players', 'Decks']} value={board} onChange={setBoard} kind="tabs" label="Leaderboard" className="mt-2" />
        <Group className="mt-4">
          {STANDINGS.map((player, index) => (
            <Row
              key={player.name}
              className="min-h-[68px]"
              rank={index + 1}
              leading={<Avatar name={player.name} me={player.me} decorative />}
              trailing={
                <>
                  <Sparkline values={player.elo} />
                  <Elo value={player.value} delta={player.delta} className="w-14" />
                </>
              }
              onClick={() => {}}
            >
              <span className="type-title block">{player.name}</span>
              <WinLossBar wins={player.wins} losses={player.losses} className="mt-2 w-[120px]" />
            </Row>
          ))}
        </Group>
        <TabBar fixed={false} safeAreaBottom={34} active="pod" />
      </Phone>

      <H3>Stats and a player</H3>
      <Phone name="stats">
        <TopBar
          title="Stats"
          actions={
            <Chip iconAfter="chevron" onClick={() => {}}>
              S1
            </Chip>
          }
        />
        <Tabs tabs={['Trends', 'Decks', 'Combat', 'Rivals', 'Insights']} value={tab} onChange={setTab} label="Stats" className="mt-3.5" />
        <Figures
          className="mt-5"
          items={[
            { value: 43, label: 'Games' },
            { value: 5, label: 'Different winners' },
            { value: '70m', label: 'Average game' },
          ]}
        />
        <div className="mt-8">
          <Avatar name="Jess" size="l" ring="mythic" className="shadow-[0_0_0_4px_var(--color-bg-canvas)]" />
          <h1 className="type-display-l mt-2.5">Jess</h1>
          <IconFigures
            className="mt-3"
            items={[
              { value: 1032, word: 'Elo' },
              { value: 13, word: 'wins' },
              { value: 35, word: 'games' },
            ]}
          />
        </div>
        <SectionHead title="You vs Jess" className="mt-[22px]" />
        <HeadToHead left={{ name: 'Nathan', me: true, wins: 4 }} right={{ name: 'Jess', wins: 7 }} />
      </Phone>

      <H3>Badge sheet</H3>
      <Phone name="badge" className="h-[844px]">
        <Sheet inline open onClose={() => {}} label="2nd place" style={HOME_INDICATOR}>
          <div className="grid justify-items-center text-center">
            <AwardCoin place={2} tag="S1" size="l">
              2
            </AwardCoin>
            <h2 className="type-display-l mt-[22px]">2nd place</h2>
            <div className="type-body-s text-text-secondary mt-0.5">Season 1 · Thursday Night Magic</div>
          </div>
          <Figures
            className="mt-[26px]"
            items={[
              { value: '14–9', label: 'Record' },
              { value: '61%', label: 'Win rate' },
              { value: 1021, label: 'Elo at the end' },
            ]}
          />
          <Group className="mt-6">
            <Row className="min-h-[52px]" title="Season 1 standings" chevron onClick={() => {}} />
          </Group>
        </Sheet>
      </Phone>

      <H2>Small pieces</H2>
      <H3>Top bar and tabs</H3>
      <div className="w-[350px]">
        <TopBar
          title="Stats"
          actions={
            <Chip iconAfter="chevron" onClick={() => {}}>
              S1
            </Chip>
          }
        />
        <Tabs tabs={['Trends', 'Decks', 'Combat', 'Rivals', 'Insights']} value={tab} onChange={setTab} label="Stats" className="mt-3.5" />
        <TopBar onBack={() => {}} actions={<IconButton icon="edit" label="Edit" />} className="mt-3" />
      </div>

      <H3>Avatars</H3>
      <Line>
        <Avatar name="Theo" size="s" />
        <Avatar name="Jess" />
        <Avatar name="Nathan" me />
        <Avatar name="Nathan" size="l" me />
        <Avatar name="Jess" size={64} ring="mythic" />
        <Avatar name="Priya" size={64} ring="rare" />
        <Avatar name="Nathan" size={64} ring="uncommon" />
        <Avatar name="Teysa" src={ART.teysa} />
        <Avatar name="Kozilek" src={ART.kozilek} size="l" ring="mythic" />
        <span className="rounded-sm bg-bg-surface p-3">
          <AvatarStack people={[{ name: 'Jess' }, { name: 'Priya' }, { name: 'Nathan', me: true }, { name: 'Theo' }, { name: 'Owen' }]} more={3} />
        </span>
      </Line>

      <H3>Figures</H3>
      <div className="grid w-[350px] gap-5">
        <Figures
          items={[
            { value: 43, label: 'Games' },
            { value: '70m', label: 'Average game' },
          ]}
        />
        <Figures
          items={[
            { value: 43, label: 'Games' },
            { value: 5, label: 'Different winners' },
            { value: '70m', label: 'Average game' },
          ]}
        />
        <Figures
          items={[
            { value: 17, label: 'Games' },
            { value: '35%', label: 'Win rate' },
            { value: '6–11', label: 'Record' },
            { value: 4, label: 'Bracket' },
          ]}
        />
        <IconFigures
          items={[
            { value: 1032, word: 'Elo' },
            { value: 13, word: 'wins', icon: 'crown', accent: true },
            { value: 35, word: 'games', icon: 'dice' },
          ]}
        />
        <IconFigures size="s" items={[{ value: '1h 26m', icon: 'timer' }, { value: 2, word: 'knockouts' }]} />
      </div>

      <H3>Rarity, identity, mana</H3>
      <Line>
        <Gem rarity="mythic" />
        <Gem rarity="rare" />
        <Gem rarity="uncommon" />
        <Gem rarity="common" />
        <Gem rarity="mythic" size={16} />
        <PlaceChip place={1} />
        <PlaceChip place={2} />
        <PlaceChip place={3} />
        <PlaceChip place={4} />
        <IdentityBar colors="WUBRG" className="w-[120px]" />
        <IdentityBar colors={[]} className="w-[60px]" />
        <ManaPips colors="WUBRG" />
        <ManaPips colors="" />
        <ManaPips colors="U" size={40} />
      </Line>

      <H3>Season, bars, deltas, sparklines</H3>
      <div className="grid w-[350px] gap-4">
        <SeasonLine name="S1" progress={0.72} left="26d" />
        <SeasonLine name="S1" progress={0.72} left="26d" compact />
        <WinLossBar wins={13} losses={22} className="w-[120px]" />
        <HeadToHead left={{ name: 'Nathan', me: true, wins: 4 }} right={{ name: 'Jess', wins: 7 }} />
        <HeadToHead left={{ name: 'Nathan', me: true, wins: 8 }} right={{ name: 'Theo', wins: 5 }} />
        <Line>
          <EloDelta value={15} />
          <EloDelta value={-8} />
          <EloDelta value={0} />
          <Sparkline values={[986, 990, 988, 996, 994, 1002, 1000, 1010, 1017, 1032]} />
          <Sparkline values={[1016, 1012, 1020, 1014, 1008, 1010, 1016, 1014, 1009, 1007]} />
        </Line>
      </div>

      <H3>Bracket band</H3>
      <div className="grid w-[350px] gap-6">
        <BracketBand mark={4.2}>
          <div className="relative h-7">
            {[2.2, 4.1, 5.5, 7.3, 9.2].map((power, index) => (
              <Avatar
                key={power}
                name={['Owen', 'Nathan', 'Jess', 'Nathan', 'Theo'][index]}
                src={[ART.marath, ART.kenrith, ART.kozilek, ART.yuriko, ART.narset][index]}
                size={24}
                me={index === 1 || index === 3}
                className="absolute bottom-0 -translate-x-1/2"
                style={{ left: `${powerLeft(power)}%` }}
              />
            ))}
          </div>
        </BracketBand>
        <BracketBand size="m" selected={3} onPressBracket={() => {}} mark={4.2} />
        <BracketBand size="m" caret={7.3} lit={4} mark={4.2} />
        <BracketBand size="m" caret={6.1} lit={3} mark={4.2} />
        <BracketBand size="m" caret={7.3} lit={4} mark={4.2} elapsed={held ?? 1200} />
      </div>

      <H3>Section head, art, inputs</H3>
      <div className="grid w-[350px] gap-4">
        <SectionHead title="Last game" link={{ onClick: () => {} }} />
        <SectionHead title="Mana curve" aside="3.1 average" />
        <Line>
          <ArtThumb src={ART.xenagos} />
          <ArtThumb src={ART.narset} width={64} height={46} />
          <ArtThumb />
          <CardFace src="https://cards.scryfall.io/normal/front/f/2/f210adb7-b389-4672-a3eb-0ced9bfe190c.jpg" name="Narset, Enlightened Master" className="w-[104px]" />
          <CardFace name="Time Warp" className="w-[104px]" />
        </Line>
        <Input icon="search" placeholder="Commander" aria-label="Commander" />
      </div>

      <H3>Select, text area, switch</H3>
      <div className="grid w-[350px] gap-4">
        <Field label="Format" htmlFor="kit-format">
          <Select id="kit-format" value={format} onChange={(event) => setFormat(event.target.value)}>
            <option value="draft">Draft</option>
            <option value="tournament">Tournament</option>
          </Select>
        </Field>
        <Field label="Description" htmlFor="kit-description">
          <Textarea id="kit-description" rows={2} defaultValue="Thursdays at Theo's" />
        </Field>
        <Switch label="Alternative win" checked={altWin} onChange={setAltWin} />
      </div>

      <H3>Code</H3>
      <div className="grid w-[350px] gap-4">
        <CodeInput length={6} value={code} onChange={setCode} aria-label="Invite code" />
        <CodeInput length={6} value="KTR4" onChange={() => {}} aria-label="Invite code, focused" className="pp-is-focus" />
        <CodeInput length={6} value="KTR492" onChange={() => {}} aria-label="Invite code, wrong" invalid />
      </div>

      <H3>Sheet actions and confirm</H3>
      <div className="grid grid-cols-2 gap-4">
        <div className="relative h-[190px] overflow-hidden rounded-md bg-bg-canvas shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
          <Sheet inline open onClose={() => {}} title="Exit game?" style={HOME_INDICATOR}>
            <SheetActions>
              <Button variant="secondary">Cancel</Button>
              <Button variant="danger">Exit game</Button>
            </SheetActions>
          </Sheet>
        </div>
        <div className="relative h-[250px] overflow-hidden rounded-md bg-bg-canvas shadow-[inset_0_0_0_1px_var(--color-line-subtle)]">
          <Sheet inline open onClose={() => {}} title="Priya" style={HOME_INDICATOR}>
            <SheetActions stacked>
              <Button variant="secondary">Make admin</Button>
              <Button variant="danger">Remove from pod</Button>
            </SheetActions>
          </Sheet>
        </div>
      </div>
      <Line className="mt-3">
        <Button variant="secondary" onClick={() => setAsking(true)}>
          Open confirm
        </Button>
      </Line>
      <ConfirmSheet open={asking} title="Delete Ninja Tax?" action="Delete" onConfirm={() => setAsking(false)} onClose={() => setAsking(false)} />

      <H3>Loading, failed, live, knot</H3>
      <div className="grid w-[350px] gap-4">
        <Line>
          <Spinner />
          <Spinner size="m" />
          <LiveDot />
          <LiveDot beat />
          <span className="relative block h-11 w-16 overflow-hidden rounded-xs">
            <ArtThumb src={ART.narset} width={64} height={44} />
            <LiveDot onArt className="absolute top-2 right-2" />
          </span>
          <Knot size={38} />
          <Knot size={84} label="PodPal" />
        </Line>
        <Loading className="rounded-sm bg-bg-surface" />
        <LoadFailed onRetry={() => {}} />
      </div>

      <H3>Rows with actions, faces you can press, a deck switched off</H3>
      <div className="grid w-[350px] gap-4">
        <Group>
          <Row
            wrap
            title="Today"
            sub="Jess won · Jess, Death Taxes Twice · Nathan, Ninja Tax · Owen, Artifact Storm"
            actions={
              <>
                <IconButton icon="edit" label="Edit" variant="plain" size="s" onClick={() => {}} />
                <Button variant="danger" size="s" icon="bin">
                  Delete
                </Button>
              </>
            }
          />
          <Row flush title="Flush" sub="No side padding" />
          <Row flush title="Flush" sub="The hairline runs the full width" />
        </Group>
        <Line>
          <AvatarStack people={[{ name: 'Jess' }, { name: 'Priya' }, { name: 'Theo' }]} on="canvas" />
          <AvatarStack apart on="canvas" people={[{ name: 'Kai', to: '/kit' }, { name: 'Owen', to: '/kit' }]} />
        </Line>
        <div className="w-[160px]">
          <DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={ART.yuriko} colors="UB" winRate={18} wins={2} losses={9} bracket={4} off="Disabled" />
        </div>
      </div>

      <H3>Icons</H3>
      <div className="grid grid-cols-8 gap-3">
        {iconNames.map((icon) => (
          <div key={icon} className="grid justify-items-center gap-1.5 rounded-sm bg-bg-surface py-3 type-caption text-text-secondary">
            <Icon name={icon} className="text-text-primary" />
            {icon}
          </div>
        ))}
      </div>
    </div>
  );
}
