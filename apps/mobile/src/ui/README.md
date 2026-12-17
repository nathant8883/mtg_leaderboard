# PodPal v2 native kit

Every v2 screen in `apps/mobile` is built from these. Import from `@/ui`. See them all at `/kit` in a development build or the browser preview (`/kit?t=1500` holds the pulse strip at that moment).

```tsx
import { Screen, TopBar, Group, Row, Avatar, Elo } from '@/ui';
```

The names and props follow the web kit (`apps/web/src/ui`) wherever the platform allows: `style` for `className`, `onPress` for `onClick`, `href` for `to`.

## Rules that hold for every component

- **`style`** goes on the component's root and wins over the kit's own style. Lay components out with plain `View`s and `makeStyles` from `@/theme`.
- **Pressing.** Anything that can be pressed takes `onPress`, `onLongPress`, `href` (an expo-router route, pushed on a tap) and `disabled`. With none of them it is plain content. This is `PressTarget` below. Press feedback, the focus ring and reduced motion are handled for you.
- **Art and photos** take an address or `null`. A missing or broken picture falls back by itself (the initial, the deck's colours, a plain block).
- **Colours of a deck** are `["W","U"]` or `"WU"`, in any order; they are drawn W U B R G. No colours draws colourless.
- **Night and day** follow `useTheme()`. Text on commander art stays light in both.
- **Numbers.** Give every figure its word (`label`, `word`, a section title).
- **Android and iOS** draw the same thing: the kit uses no platform shadow, ripple or font fallback. Do not add `elevation`, `shadow*` or `fontWeight` in a screen.
- No component fetches anything.

## Text and Screen

**`Text`**: all text. `variant` is one of the token styles: `displayXl` | `displayL` | `displayM` | `displayS` | `title` | `body` (default) | `bodyS` | `label` | `caption` | `statL` | `statM` | `statS` | `life`. `color` is a colour token by name (default `textPrimary`); `align`; `tabular` (figures of equal width); everything else a React Native `Text` takes. A `Text` inside a `Text` keeps the outer style and only changes what you set on it.

```tsx
<Text variant="displayL">Leaderboard</Text>
<Text variant="bodyS" color="textSecondary">Last one <Text color="textPrimary">2d</Text> ago</Text>
```

**`Screen`**: what a screen sits in: the canvas, safe areas, the gutter, a scroll. `scroll` (default true); `form` (a page of fields: spaced children, room under the header, a drag puts the keyboard away and the focused field stays above it); `edges` (default `['top','left','right']`, and without `top` under a stack header, which has taken it; leave out `top` under an `ArtHero`); `gutter` (default true); `refreshing` + `onRefresh` (pull to refresh, themed) or `refreshControl` (your own: spread `useRefreshTint()` onto it for the themed colours); `header`, `footer` (pinned above and below the scroll); `scrollProps`, `scrollRef`; `contentStyle`. The scroll ends with room for the tab bar's disc.

```tsx
<Screen refreshing={query.isRefetching} onRefresh={query.refetch}>
  <TopBar title="Games" />…
</Screen>
```

## Buttons

**`Button`**: the app's button. `children` (its words); `variant` `primary` (default) | `secondary` | `ghost` | `danger`; `size` `m` 52 high (default) | `s` 36; `block` (full width whatever its parent does; in a column a button fills the width anyway unless the parent aligns its children); `icon`, `iconAfter` (icon names), `iconSize` (18); `loading` (a spinner in place of the words, and it cannot be pressed); `held` `pressed` | `focus` (holds that state, for stills); `accessibilityLabel`; `labelStyle`; `PressTarget`.

```tsx
<Button icon="plus" block onPress={startPod}>Start a pod</Button>
<Button variant="secondary" size="s" href="/seasons">Your recap</Button>
```

**`IconButton`**: a square button that is only an icon. `icon`, `label` (required: its name for screen readers); `variant` `raised` (default) | `plain` (no fill) | `scrim` (over art); `size` `m` 44 | `s` 36 | any number; `iconSize` (24); `held`; `PressTarget`.

```tsx
<IconButton icon="more" label="More" onPress={openMenu} />
<IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" />
```

## Chips

**`Chip`**: a small label, filter or picker. `children`; `on` (the chosen filter); `variant` `default` | `accent`; `icon`, `iconAfter`; `gem` (a rarity); `pips` (colours); `leading`, `trailing` (something of your own before or after the words: a set's symbol); `labelStyle`; `PressTarget`.

```tsx
<Chip on={filter === 'all'} onPress={() => setFilter('all')}>All</Chip>
<Chip variant="accent" icon="crown">Kingmaker</Chip>   <Chip gem="mythic">S</Chip>   <Chip iconAfter="chevron" onPress={pickSeason}>S1</Chip>
```

**`PlaceChip`**: a place on art, gem and number. `place`, `rarity?` (default by place). `DeckTile` draws its own.

```tsx
<PlaceChip place={2} />
```

## Choices

**`Segmented`**: a segmented control. `options` (values, or `{ value, label?, icon?, accessibilityLabel?, disabled? }`), `value`, `onChange`; `big` (the big-numeral form); `kind` `radio` (default, sets a value) | `tabs` (switches what is shown); `label`.

```tsx
<Segmented options={['Decks', 'Games', 'Rivals']} value={view} onChange={setView} kind="tabs" label="Show" />
<Segmented options={[20, 30, 40]} value={life} onChange={setLife} big label="Starting life" />
```

**`Tabs`**: text tabs with an accent underline (Stats, the deck page). `tabs` (as `options` above), `value`, `onChange`, `label`. Scrolls sideways when it runs out of room.

```tsx
<Tabs tabs={['Trends', 'Decks', 'Combat', 'Rivals', 'Insights']} value={tab} onChange={setTab} label="Stats" />
```

**`Switch`**: a labelled on/off switch; the whole line is pressed. `label`, `checked`, `onChange`, `disabled`.

**`Select`**: a picker in the look of the input box: the chosen value and a chevron; a tap opens the choices in a sheet. `label` (its name, and the sheet's heading), `options` (`{ value, label, sub?, leading?, disabled? }`), `value` (or null), `onChange`, `placeholder`, `disabled`, `invalid`. Put it in a `Field` for a written label.

```tsx
<Switch label="Alternative win" checked={altWin} onChange={setAltWin} />
<Field label="Deck"><Select label="Deck" options={decks} value={deckId} onChange={setDeckId} placeholder="Choose a deck" /></Field>
```

## Fields

**`TextField`**: a labelled text input with its error. `label`, `error` (the message; also draws the error outline), `icon` (leading), `trailing`, `invalid`, `held="focus"`, `fieldStyle` (the whole field), `style` (the box), `inputStyle` (the text), `ref`, and everything a `TextInput` takes.

```tsx
<TextField label="Pod name" value={name} onChangeText={setName} error={taken ? 'Another pod already has this name' : null} />
<TextField label="Moxfield, ManaBox or Archidekt link" icon="link" placeholder="moxfield.com/decks/…" autoCapitalize="none" />
```

**`Input`**: the input in its box, without a label (search bars, the invite code). Props as `TextField` minus `label`, `error`, `fieldStyle`. Give it an `accessibilityLabel`.

```tsx
<Input icon="search" placeholder="Commander" accessibilityLabel="Commander" value={q} onChangeText={setQ} />
```

**`Textarea`**: a text area in the input's look: several lines, 88 high. Props as `Input`. Put it in a `Field` for a written label.

```tsx
<Field label="Description"><Textarea accessibilityLabel="Description" value={text} onChangeText={setText} /></Field>
```

**`Field`**: a label and an error around a control of your own. `label`, `error`, `children`.

```tsx
<Field label="Starting life"><Segmented … /></Field>
```

**`CodeInput`**: a code typed one character a box (an invite code). `value` (capitals and digits, no longer than `length`), `onChange`, `length` (the boxes), `accessibilityLabel` (required), `invalid` (every box outlined in the loss colour), `editable`, `autoFocus`, `onSubmit` (the keyboard's Go), `held="focus"`, `style`. One unseen field lies over the boxes, so the keyboard, paste and backspace work as in any field: typing fills the next box, backspace empties the last, anything but letters and digits is dropped (a pasted "KTR-492" fills six boxes), and a whole code pasted over another replaces it. The next box to fill takes the focus outline.

```tsx
<CodeInput value={code} onChange={setCode} length={6} accessibilityLabel="Invite code" onSubmit={join} />
```

## Rows and groups

**`Group`**: the list container; a hairline is drawn between each two children. `attached` (square top corners, under a podium); `plain` (no surface: rows straight on a sheet).

**`Row`**: one line of a group. `rank` (+ `rankVariant` `rank` | `place`), `leading` (avatar, art thumb, icon), `title`, `sub`, `plain` (lighter title, for settings rows), `card` (the title is a card's name, in the display face), `trailing` (an `Elo`, pips, a caption), `value` (quiet text at the end), `chevron`; `children` replace the title and sub line; `flush` (no side padding, on a sheet); `minHeight` (60); `PressTarget`.

```tsx
<Group>
  <Row rank={1} leading={<Avatar name="Jess" decorative />} title="Jess" sub="13–22" trailing={<Elo value={1032} delta={15} />} href={`/players/${id}`} />
  <Row title="Pods" plain value={2} chevron onPress={openPods} />
</Group>
```

**`Rank`**: the number at the head of a row, alone. `place`; `variant` `rank` (rarity colour for 1 to 3) | `place` (larger numeral, first in the accent: a game's finishing order).

**`Elo`**: a rating in condensed numerals with its change under it, for `trailing`. `value` (number or text, such as event points), `delta?`, `size` `l` 22 (default) | `m` 19 | `s` 17 | any number. A number is written in whole points: do not round it yourself.

**`EloDelta`**: the signed change alone, in the gain or loss colour, in whole points. `value` (null draws nothing).

```tsx
<Elo value={1001} delta={-8} size="m" />   <EloDelta value={15} />
```

**`Section`**: a block of a page, spaced from the one above. `title?`, `link?`, `aside?`, `children`.

**`SectionHead`**: a section's title with its link. `title`; `link` (`{ label?, accessibilityLabel?, ...PressTarget }`: with no label it is a chevron); `aside` (a figure with its word, a date).

```tsx
<Section title="Badges" link={{ label: 'All 6', onPress: openBadges }}>…</Section>
<SectionHead title="Mana curve" aside="3.1 average" />
```

## Deck tile

**`DeckTile`**: a deck as a card: 63:88, card corners, art under the scrim, name, record, identity bar. `name`, `sub` (commander or owner), `art`, `colors`, `commander` (its initial is the no-art letter), `winRate` (0 to 100; null draws a dash), `wins`, `losses` (with no `winRate` at all, the record is the tile's figure: a night's decks), `record` (false: the win rate alone, no record beside it: a commander across every pod), `place` (gem and number on the art), `listed` (the list chip), `bracket` (1 to 5, drawn as B3 by `bracketTag` in `@podpal/core`; implies `listed`), `power` (1 to 10, drawn with a bolt in the chip's place), `large` (the profile grid's bigger name), `off` (the deck is switched off: drawn faded with this word on the art, such as "Disabled"; it can still be pressed), `width` (outside a grid or rail); `PressTarget`.

```tsx
<DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={deck.commander_image_url} colors={deck.colors}
  winRate={18} wins={2} losses={9} bracket={4} href={`/deck/${deck.id}`} />
```

**`AddDeckTile`**: the outlined "Add deck" tile. `children` (other words); `PressTarget`.

**`CardFace`**: a card's own picture in the same card shape, for lists of cards. `src`, `name` (read by screen readers; written on the tile when there is no picture), `selected` (the chosen one of several: an accent ring and a check), `width`; `PressTarget`. Lay them out with your own grid.

**`DeckGrid`**: tiles two to a row. **`DeckRail`**: tiles in a row that scrolls sideways, each 148 wide (`RAIL_TILE_WIDTH`); `bleed` (default true) runs it past the page gutter to the screen edges.

```tsx
<DeckGrid>{decks.map((d) => <DeckTile key={d.id} large … />)}<AddDeckTile onPress={addDeck} /></DeckGrid>
<DeckRail>{top.map((d, i) => <DeckTile key={d.id} place={i + 1} … />)}</DeckRail>
```

## Avatar

**`Avatar`**: a person: their photo, or their initial in a ring. `name`, `src` (a photo, or several to try in order), `size` `s` 28 | `m` 40 (default) | `l` 72 | any number, `me` (accent ring), `ring` (a rarity ring; wins over `me`), `tone` `default` | `accent` (filled: the chosen pod) | `plain` (no fill: an icon in a ring), `cutout` `canvas` | `surface` | `raised` (a ring of what it sits on, outside the face: over art or another face) with `cutoutWidth` (2), `decorative` (hidden from screen readers when the name is written beside it), `children` (shown instead of the initial, such as an icon).

```tsx
<Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} me={player.id === myId} />
<Avatar name="Jess" size={64} ring="mythic" />
```

**`avatarSrc(customAvatar, picture)`**: a player's photos in the order to try them: their own, then their Google one.

**`AvatarStack`**: overlapping faces with "+N". `people` (`{ name, src?, me?, key?, ...PressTarget }`: a face with `onPress` or `href` can be pressed, and the stack is then read face by face), `max` (faces shown, default 5; the rest are counted), `more` (people not in the list who belong in the count), `size` (default `s`), `on` `surface` (default) | `canvas` | `raised` (what it sits on), `apart` (faces side by side with a hair between them, not overlapping).

```tsx
<AvatarStack people={players} max={5} more={event.player_count - players.length} />
```

## Figures

**`Figures`**: a row of two, three or four figures in condensed numerals, each with its word under it. `items` (`{ value, label, lead?, extra?, after?, key?, onPress? }`; `onPress` makes the figure a button), `columns?` (default: one per figure). `lead` sits before the value (a mana symbol); `extra` sits between the value and its word (a bracket gauge); `after` sits smaller after the value on its line (a record's win rate).

```tsx
<Figures items={[{ value: 998, label: 'Elo' }, { value: 9, label: 'Wins' }, { value: 34, label: 'Games' }, { value: '26%', label: 'Win rate' }]} />
```

**`IconFigures`**: figures in a line, each led by an icon or followed by its word. `items` (`{ value, word?, icon?, accent?, accessibilityLabel?, key? }`), `size` `m` 20 (default) | `s` 15. A figure with an icon and no word needs an `accessibilityLabel`.

```tsx
<IconFigures items={[{ value: 1032, word: 'Elo' }, { value: 13, word: 'wins' }, { value: 35, word: 'games' }]} />
<IconFigures size="s" items={[{ value: '1h 26m', icon: 'timer', accessibilityLabel: 'Length 1h 26m' }, { value: 2, word: 'knockouts' }]} />
```

## Badges

**`AwardCoin`**: a badge's coin. `tone` `mythic` | `rare` | `uncommon` | `common` | `peak` | `plain`, or `place` (1 to 3 sets the tone); `art` (fills the coin); `icon` (crown, bolt); `children` (a numeral); `shape` `coin` | `card`; `tag` ("S1" under the coin); `medal` (a number at the corner); `size` `m` 60 (default) | `l` 104 (the head of the badge sheet).

**`Award`**: a badge on the shelf: coin, title, one line under. `coin` (the `AwardCoin` props), `title`, `sub`; `PressTarget`.

**`BadgeShelf`**: awards in a row that scrolls sideways. `bleed` (default true).

**`badgeCoinProps(badge)`**: the coin for a `ProfileBadge` from `buildBadges` in `@podpal/core`.

```tsx
<BadgeShelf>{badges.map((b) => <Award key={b.key} coin={badgeCoinProps(b)} title={b.title} sub={b.subtitle} onPress={() => open(b)} />)}</BadgeShelf>
<AwardCoin {...badgeCoinProps(badge)} size="l" />
```

## Story ("How it went")

**`GameStory`**: the whole list from `buildStory(match)` in `@podpal/core`. `steps`.

```tsx
<Section title="How it went"><GameStory steps={buildStory(match)} /></Section>
```

**`Story`** and **`StoryItem`**: the list and one step, for anything `GameStory` does not cover. `StoryItem`: `icon` or `art` (the node), `out` (greyed), `win` (ringed, accent title), `title`, `detail`, `detailIcon`, `tag` (words at the end) or `tagIcon`. **`storyItemProps(step)`** gives the props for one core step.

```tsx
<Story><StoryItem icon="dice" title="Owen" detail="Went first" /><StoryItem art={art} out title="Owen" detail="Out to Jess" detailIcon="swords" tag="3rd" /></Story>
```

## Sheet

**`Sheet`**: a bottom sheet over a dimmed page. `open`, `onClose` (set `open` false in it), `title` (its heading) or `label` (a name for screen readers), `action` (beside the title: its Done or Save button), `scroll` (default true: the content scrolls when it is taller than the screen; pass false to bring a list of your own), `contentStyle`, `inline` (draws it in place for previews; not for screens). It slides up, moves above the keyboard, drags down by its head, and closes on a tap outside, the back button and Escape. Focus and screen readers stay inside it. A sheet that is only rendered while open (`{badge && <Sheet open …/>}`) still slides in.

```tsx
<Sheet open={open} onClose={() => setOpen(false)} title="Pods">
  <Group plain>{pods.map((pod) => <Row key={pod.id} flush title={pod.name} onPress={() => pick(pod)} />)}</Group>
</Sheet>
```

**`SheetActions`**: the buttons at the foot of a sheet or a card. Two `Button`s side by side and equally wide (the one that leaves first); `stacked` puts them one over the other, each full width.

**`ConfirmSheet`**: a sheet that asks before something that cannot be taken back: the question, Cancel and the action. `open`, `title` (the question: "Delete Ninja Tax?"), `action` (the word on the button that goes ahead), `cancel` (default "Cancel"), `variant` (the look of the button that goes ahead; default `danger`), `onConfirm`, `onClose`, `busy` (both buttons wait).

**`useConfirm()`**: `ConfirmSheet` as a question you can await. `confirm({ title, action, cancel?, variant? })` resolves true when the action is pressed and false when the sheet is closed any other way. Draw `sheet` once in the screen.

```tsx
<SheetActions><Button variant="secondary" onPress={close}>Keep playing</Button><Button onPress={end}>End game</Button></SheetActions>
<ConfirmSheet open={asking} title="Delete Ninja Tax?" action="Delete" onConfirm={remove} onClose={() => setAsking(false)} busy={removing} />

const { confirm, sheet } = useConfirm();
if (await confirm({ title: 'Delete Ninja Tax?', action: 'Delete' })) remove();
…{sheet}
```

## Tab bar

**`TabBar`**: Pod, Stats, the raised orange disc, Events, Me; for a player with no pod, Everyone, the disc and Me. It only draws and reports taps. `tabs` (the tabs in order, half each side of the disc; default `TAB_KEYS`, Pod Stats Events Me; `PODLESS_TAB_KEYS` is Everyone and Me), `active` (`everyone` | `pod` | `stats` | `events` | `me` | null), `onSelect(tab)`, `onLongPress?(tab)`, `onPlay` (the disc, which is not a tab), `onPlayLongPress?` (holding the disc), `counts` (a number on a tab's icon; 0 draws nothing), `hide` (tabs this person does not have; each keeps its place empty so the disc stays in the middle), `playLabel` (default "New game"), `playDisabled`, `safeAreaBottom` (default: the device's). The disc stands 24 above the bar's top edge, and the bar overlaps the screen above it by that much.

**`RouterTabBar`**: `TabBar` wired to expo-router's JS tabs. Takes the `tabBar` props as they come, plus `routes` (the route name of each tab the bar has; a tab left out is not drawn, so `{ everyone: '(pod)', me: 'me' }` is the bar with no pod), `onPlay`, `onPlayLongPress?`, `counts?` (a tab without one takes its screen's `tabBarBadge`), `playLabel`, `playDisabled`. A route missing from the navigator leaves its place empty. `useBottomTabBarHeight()` gives the bar's height without the disc's rise. With `tabBarHideOnKeyboard` on the focused screen it steps aside while the keyboard is up. The app's own use is `src/app/(tabs)/_layout.tsx`.

```tsx
<Tabs tabBar={(props) => <RouterTabBar {...props} routes={{ pod: '(pod)', stats: 'stats', events: 'events', me: 'me' }} onPlay={() => router.push('/tracker')} />}>
```

**`tabBarHeight(size.tabBar, bottomInset)`**: the bar's height, for a screen that draws behind it.

## Stack header

**`PageStack`**: a `Stack` with the app's header on every screen; layouts use it in place of `Stack`. `home` (where the back arrow of a page with nothing under it leads: the tab's own address, or `/` above the tabs), `root` (the stack's first page, which gets no arrow; default `index`), `screenOptions`, and `Stack.Screen` children as usual.

**`StackHeader`**: the header it draws: the back arrow from the icon set, the title in the display face, the screen's `headerRight`. It reads the options the system header does (`title`, `headerTitle`, `headerLeft`, `headerRight`, `headerBackVisible`). A stack's first page shows its title large with no arrow; any other page shows it beside the arrow. The arrow goes back when there is something to go back to, and otherwise to `home` (a page opened by a link from outside, or straight from another tab).

**`useUnderHeader()`**: true in a screen with the header above it.

```tsx
// a layout
<PageStack home="/me">
  <Stack.Screen name="index" options={{ headerShown: false }} />
</PageStack>

// a screen
<Stack.Screen options={{ title: 'Games', headerRight: () => <IconButton icon="plus" label="New" onPress={add} /> }} />
<Stack.Screen options={{ headerShown: false }} />   // it draws its own TopBar or ArtHero
```

## Pulse (the home stats strip)

**`PulseStrip`**: titled cards that drift past at a steady speed on the UI thread and loop (the cards are drawn twice for a seamless loop; the second set is hidden from screen readers); figures count up and bars grow once when it appears; a finger on it holds it still. Timing from `pulseFlowLoopMs`, `pulseFlowOffset` and `pulseFlowFrame` in `@podpal/core`. With reduced motion nothing moves, the figures are final and the strip scrolls by hand with dots underneath. `cards`, `bleed` (default true), `label`, `elapsed` (ms: holds it at that moment, for stills and tests).

A card is `{ kind, title, foot?, key?, onPress?, href? }` plus, by `kind`:

| `kind` | Also | Mock card |
|---|---|---|
| `figure` | `value`, `prefix?`, `suffix?` | Games |
| `avatar` | `name`, `src?`, `value`, `prefix?`, `suffix?` | Most games |
| `art` | `art?`, `headline` | Most played deck |
| `balance` | `bars` (each 0 to 1), `headline` | Pod balance |
| `climbing` | `name`, `src?`, `value` (signed) | Climbing |
| `mana` | `color` (one letter), `value`, `suffix?` (default `%`) | Top colour |
| `identity` | `headline`, `colors` | Top identity |

`foot` is a string, or `{ before?, strong, after? }` to set one part in bold; a number in `strong` counts up.

```tsx
<PulseStrip label="Pod stats" cards={[
  { kind: 'figure', title: 'Games', value: 43, foot: { before: 'Last one ', strong: '2d', after: ' ago' } },
  { kind: 'art', title: 'Most played deck', art, headline: 'Extra Turns, Sorry', foot: { strong: 17, after: ' games' } },
]} />
```

**`PulseCard`**: one card by itself, with its final figures. `card`.

## Podium

**`Podium`**: the top three on plinths: ringed avatars, a crown on first, the figure and its change. `places` (first, second, third in that order, each `{ name, src?, value, delta?, ...PressTarget }`; a missing place leaves its step empty); `word` (what the figures are, for screen readers; default "Elo"); `children` are `Row`s for the rest, attached under the plinths (give them `minHeight={50}`).

```tsx
<Podium places={[{ name: 'Jess', value: 1032, delta: 15 }, { name: 'Priya', value: 1007 }, { name: 'Nathan', value: 998 }]}>
  <Row rank={4} leading={<Avatar name="Theo" size="s" decorative />} title="Theo" trailing={<Elo value={982} size="s" />} minHeight={50} />
</Podium>
```

## Small pieces

**`Icon`**: one icon of the set. `name`, `size` (24), `color` (default `textPrimary`), `strokeWidth`.

**`Gem`**: the rarity gem. `rarity` `mythic` | `rare` | `uncommon` | `common`, `size` (9). **`rarityColor(colors, rarity)`** is its colour.

**`IdentityBar`**: a deck's colours as a thin bar. `colors`, `flush` (no gaps: along the bottom edge of art), `height` (3).

**`ManaPips`**: a deck's colours as mana symbols. `colors`, `size` (15). **`ManaSymbol`**: one symbol. `color`, `size`. **`manaColorNames(colors)`** gives "White, Blue".

```tsx
<Gem rarity="rare" />   <IdentityBar colors="WUR" style={{ width: 96 }} />   <ManaPips colors={deck.colors} size={18} />
```

**`Art`**: a box of commander art; size and shape it with `style`. `src`, `position` (`{ top: '30%', left: '50%' }`), `muted` (greyed down), `scrim` (`true` for the token scrim, or a gradient string), `fallback` (in place of a missing picture), `children` (drawn over it), `label`; `PressTarget`.

**`ArtThumb`**: a small block of commander art for rows. `src`, `width` (44), `height` (the width), `muted`, `label`; `PressTarget`.

```tsx
<Art src={deck.art} scrim style={{ height: 168, borderRadius: radius.md }}>{crown}</Art>
<Row leading={<ArtThumb src={deck.art} />} title={deck.name} />
```

**`ArtHero`**: the head of a deck, game, player or night page: full-bleed art under a scrim that fades into the page, back and action buttons, a title block. `art` (one picture, or a list drawn side by side in slices: a night's winners), `height` (230; the deck page uses 300), `onBack`, `actions` (`IconButton`s with `variant="scrim"`), `kicker` (above the title), `title`, `sub` (a string, or a row of your own), `children` (more in the title block), `bleed` (default true). Put it first in a `Screen` with `edges={['left', 'right']}`: it runs under the status bar and keeps its buttons clear of it.

```tsx
<ArtHero art={art} height={300} onBack={router.back} actions={<IconButton icon="edit" label="Edit" variant="scrim" onPress={edit} />}
  title="Extra Turns, Sorry" sub={<><ManaPips colors="WUR" /><Text variant="bodyS" color="textSecondary">Narset, Enlightened Master</Text></>} />
```

**`TopBar`**: the bar at the top of a page. `title`, `size` `l` (default: a page's own big title) | `m` (beside a back arrow), `onBack`, `leading` (a chip at the start), `actions` (chips and icon buttons at the end).

```tsx
<TopBar title="Stats" actions={<Chip iconAfter="chevron" onPress={pickSeason}>S1</Chip>} />
<TopBar onBack={router.back} actions={<IconButton icon="share" label="Share" onPress={share} />} />
```

**`SeasonLine`**: a season's name, a track filled as far as today, what is left. `name` (leave it out beside a heading that says it), `progress` (0 to 1), `left`, `compact` (the small form under the pod's name).

```tsx
<SeasonLine name="S1" progress={0.72} left="26d" compact />
```

**`WinLossBar`**: a record as a bar. `wins`, `losses`, `height` (6). Set its width with `style`.

**`HeadToHead`**: a panel with a player at each end and a split bar between; the leader is in the accent. `left`, `right` (`{ name, src?, me?, wins }`), `word` ("wins"), `singular` (the word after a 1: "win" with the default word, otherwise `word` itself); `PressTarget`. **`HeadToHeadBar`**: the bar and numbers alone. `left`, `right` (numbers), `word`, `singular`.

```tsx
<WinLossBar wins={13} losses={22} style={{ width: 120 }} />
<HeadToHead left={{ name: 'Nathan', me: true, wins: 4 }} right={{ name: 'Jess', wins: 7 }} />
```

**`Sparkline`**: a small line of a figure over time. `values` (oldest first), `width` (72), `height` (16), `tone` `gain` | `loss` | `neutral` (default: gain when it ends above where it began), `label`.

```tsx
<Sparkline values={eloHistory} label="Elo over the season" />
```

**`BracketBand`**: the 1 to 10 power track cut into the five brackets, each with its even share (`POWER_BANDS` in `@podpal/core`: 1 to 3, 3 to 5, 5 to 7, 7 to 9, Bracket 5 9 to 10), with 1 and 10 under its ends. Two uses: Power rankings (the pod's dot chart stands on it, and its brackets are the filter) and a deck's Power tab (a caret at the deck's power over the bracket it plays at, lit, and a landing when the tab opens). `children` (what stands on the band, laid out against its width: place a thing at a power with `powerLeft(power)` as its `left` percentage), `lit` (a bracket, in the accent), `litTone` (`under` red or `over` blue in place of the accent: a deck's power under or over its list's rules bracket), `caret` (a power: a small caret above the band), `mark` + `markLabel` ("Precons": a dotted tick under the track), `selected` (a bracket chosen on the band, a filter: lit, the others plain), `onPressBracket` (each bracket a button with the label "Bracket N"; the 1 to 10 axis is then hidden from screen readers), `size` `s` 22 high (default) | `m` 26 high (the deck's Power tab: lining figures), `elapsed` (the landing the deck's Power tab plays when it opens: the caret runs from 1 with the bracket under it tinted, then the lit one pulses. A number holds it at that moment, a Reanimated shared value plays it on the UI thread as the value runs; leave it out for the band at rest), `style`. With a caret it reads as "Power 7.3, Bracket 4, High-Power"; without one, and without brackets to press, it is hidden from screen readers, so say what it shows in the screen's words. The geometry is `bandSegments`, `powerLeft` and `powerBand` in `@podpal/core`, and the landing's moments `POWER_LAND`.

```tsx
<BracketBand mark={precons.median}>{pins}</BracketBand>
<BracketBand size="m" caret={7.3} lit={powerBand(7.3)} mark={precons?.median} elapsed={clock} />
```

As a filter: `onPressBracket(bracket)` makes each bracket a button, and the band is then read bracket by bracket; `selected` lights the chosen bracket and leaves the others plain.

```tsx
<BracketBand size="m" selected={bracket} onPressBracket={(b) => setBracket(b === bracket ? null : b)} mark={precons.median}>{dotChart}</BracketBand>
```

**`EmptyState`**: what a list shows when it has nothing. `icon` (leave it out for a state that is not about a thing), `title`, `children` (one small primary button).

```tsx
<EmptyState icon="deck" title="No decks yet"><Button size="s" onPress={addDeck}>Add deck</Button></EmptyState>
```

**`Spinner`**: a turning ring: something is under way. `size` `s` (default, in an input) | `m`; `label` (default "Loading"; `null` when words beside it already say so).

**`Loading`**: a block that holds a list's or a page's place while it loads: the spinner in the middle, 120 high. `size`, `label`, `fill` (the whole screen, on the canvas).

**`LoadFailed`**: what a list shows when its request failed and it has nothing from before: "Couldn't load" and Try again. `onRetry`, `title`.

**`LiveDot`**: the live mark, a green dot in a halo, for a game, pod or event being played right now. `onArt` (on a dark disc, over commander art), `label` (default "Live"; `null` when "Live" is written beside it).

**`Knot`**: the mark, on nothing. `size` (40), `label` ("PodPal" where it stands for the name; without one it is decorative), `onDisplay`.

```tsx
{query.isPending ? <Loading /> : query.isError && !query.data ? <LoadFailed onRetry={() => void query.refetch()} /> : …}
<LiveDot />   <Knot size={84} />
```

**`showToast(message, { actionLabel?, onAction?, duration?, id? })`**: a toast above the tab bar; returns its id. `duration` is 4000 ms by default; `null` keeps it until its button is pressed or it is dismissed (the update prompt). **`dismissToast(id?)`**. **`Toasts`** is the toaster: the root layout mounts it once (`offset` moves it). **`Toast`** is the look alone (`message`, `actionLabel`, `onAction`).

```tsx
showToast('Game saved', { actionLabel: 'Undo', onAction: undo });
```

## Pieces for what the kit has no component for

**`Press`**: the kit's pressable, for a card or a cell of your own: press feedback (`scale`, 0.98 for cards and tiles; `pressedStyle`), the focus ring (`focusRing` `outside` | `inside`), `role`, `label`, `state`, `hitSlop`, `disabledStyle`; `PressTarget`. With nothing to press it is a plain `View`.

**`Ring`**: a hairline drawn inside a box's edge without taking room. `color`, `width` (1), `radius`.

**`useReducedMotion()`**: true while the device asks for less motion.

**`alpha(hex, opacity)`**: a token colour at an opacity. **`mix(hex, under, share)`**: two token colours mixed. **`artInk`**: the colours of words, marks and shades on commander art, the same in night and day (`text`, `secondary`, `tertiary`, `inverse`, `accent`, `gain`, `loss`, `canvas`, `raised`, `sunken`, `overlay`, `line`). **`elevationStyle(theme, level)`**: a card's lift, as the kit's panels have it (`useTheme().name`, 1 to 3). **`artScrim(theme)`**: the token scrim over art.

**`ThemeScope`** (from `@/theme`): draws its children in one theme whatever the app is in. `theme` `night` | `day`. The season recap is night in both.

```tsx
<Press href={`/events/${event.id}`} label={event.name} scale={0.98} style={[styles.card, elevationStyle(name, 1)]}>…</Press>
```

## Types

`PressTarget` (`onPress`, `onLongPress`, `href`, `disabled`), `PressProps`, `HeldState`, `ManaColors`, `IconName`, `TextVariant`, `TextColor`, `TabKey`, `ArtPosition`, `CoinTone`, and each component's `…Props`. `Rarity` comes from `@podpal/core`.

## What a device still has to show

The kit was checked in the browser preview (see `docs/plans/2026-12-06-design-v2-app-notes/native-preview.md`), not on a phone. Look at these on Android and iOS before relying on them: the sheet above the keyboard and its drag, the tab bar and the sheet against real safe areas, shadows on Android 8 and below (they are left out there), and pull to refresh.
