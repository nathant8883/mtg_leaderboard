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

**`Screen`**: what a screen sits in: the canvas, safe areas, the gutter, a scroll. `scroll` (default true); `edges` (default `['top','left','right']`, and without `top` under a stack header, which has taken it; leave out `top` under an `ArtHero`); `gutter` (default true); `refreshing` + `onRefresh` (pull to refresh, themed) or `refreshControl` (your own: spread `useRefreshTint()` onto it for the themed colours); `header`, `footer` (pinned above and below the scroll); `scrollProps`, `scrollRef`; `contentStyle`. The scroll ends with room for the tab bar's disc.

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

**`Chip`**: a small label, filter or picker. `children`; `on` (the chosen filter); `variant` `default` | `accent`; `icon`, `iconAfter`; `gem` (a rarity); `pips` (colours); `labelStyle`; `PressTarget`.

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

## Fields

**`TextField`**: a labelled text input with its error. `label`, `error` (the message; also draws the error outline), `icon` (leading), `trailing`, `invalid`, `held="focus"`, `fieldStyle` (the whole field), `style` (the box), `inputStyle` (the text), `ref`, and everything a `TextInput` takes.

```tsx
<TextField label="Pod name" value={name} onChangeText={setName} error={taken ? 'Another pod already has this name' : null} />
<TextField label="Moxfield or ManaBox link" icon="link" placeholder="moxfield.com/decks/…" autoCapitalize="none" />
```

**`Input`**: the input in its box, without a label (search bars, the invite code). Props as `TextField` minus `label`, `error`, `fieldStyle`. Give it an `accessibilityLabel`.

```tsx
<Input icon="search" placeholder="Commander" accessibilityLabel="Commander" value={q} onChangeText={setQ} />
```

**`Field`**: a label and an error around a control of your own. `label`, `error`, `children`.

```tsx
<Field label="Starting life"><Segmented … /></Field>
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

**`Elo`**: a rating in condensed numerals with its change under it, for `trailing`. `value` (number or text, such as event points), `delta?`, `size` `l` 22 (default) | `m` 19 | `s` 17 | any number.

**`EloDelta`**: the signed change alone, in the gain or loss colour. `value` (null draws nothing).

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

**`DeckTile`**: a deck as a card: 63:88, card corners, art under the scrim, name, record, identity bar. `name`, `sub` (commander or owner), `art`, `colors`, `commander` (its initial is the no-art letter), `winRate` (0 to 100; null draws a dash), `wins`, `losses`, `place` (gem and number on the art), `listed` (the list chip), `bracket` (1 to 5, drawn as B3; implies `listed`), `large` (the profile grid's bigger name), `width` (outside a grid or rail); `PressTarget`.

```tsx
<DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={deck.commander_image_url} colors={deck.colors}
  winRate={18} wins={2} losses={9} bracket={4} href={`/deck/${deck.id}`} />
```

**`AddDeckTile`**: the outlined "Add deck" tile. `children` (other words); `PressTarget`.

**`CardFace`**: a card's own picture in the same card shape, for lists of cards. `src`, `name` (read by screen readers; written on the tile when there is no picture), `width`; `PressTarget`. Lay them out with your own grid.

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

**`AvatarStack`**: overlapping faces with "+N". `people` (`{ name, src?, me?, key? }`), `max` (faces shown, default 5; the rest are counted), `more` (people not in the list who belong in the count), `size` (default `s`), `on` `surface` (default) | `canvas` | `raised` (what it sits on).

```tsx
<AvatarStack people={players} max={5} more={event.player_count - players.length} />
```

## Figures

**`Figures`**: a row of two, three or four figures in condensed numerals, each with its word under it. `items` (`{ value, label, lead?, extra?, key? }`), `columns?` (default: one per figure). `lead` sits before the value (a mana symbol); `extra` sits between the value and its word (a bracket gauge).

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

**`Sheet`**: a bottom sheet over a dimmed page. `open`, `onClose` (set `open` false in it), `title` (its heading) or `label` (a name for screen readers), `scroll` (default true: the content scrolls when it is taller than the screen; pass false to bring a list of your own), `contentStyle`, `inline` (draws it in place for previews; not for screens). It slides up, moves above the keyboard, drags down by its head, and closes on a tap outside, the back button and Escape. Focus and screen readers stay inside it. A sheet that is only rendered while open (`{badge && <Sheet open …/>}`) still slides in.

```tsx
<Sheet open={open} onClose={() => setOpen(false)} title="Pods">
  <Group plain>{pods.map((pod) => <Row key={pod.id} flush title={pod.name} onPress={() => pick(pod)} />)}</Group>
</Sheet>
```

## Tab bar

**`TabBar`**: Pod, Stats, the raised orange disc, Events, Me. It only draws and reports taps. `active` (`pod` | `stats` | `events` | `me` | null), `onSelect(tab)`, `onLongPress?(tab)`, `onPlay` (the disc, which is not a tab), `counts` (a number on a tab's icon; 0 draws nothing), `hide` (tabs this person does not have; each keeps its place empty so the disc stays in the middle), `playLabel` (default "New game"), `playDisabled`, `safeAreaBottom` (default: the device's). The disc stands 24 above the bar's top edge, and the bar overlaps the screen above it by that much.

**`RouterTabBar`**: `TabBar` wired to expo-router's JS tabs. Takes the `tabBar` props as they come, plus `routes` (the route name of each tab), `onPlay`, `counts?` (a tab without one takes its screen's `tabBarBadge`), `playLabel`, `playDisabled`. A route missing from the navigator leaves its place empty. `useBottomTabBarHeight()` gives the bar's height without the disc's rise. With `tabBarHideOnKeyboard` on the focused screen it steps aside while the keyboard is up. The app's own use is `src/app/(tabs)/_layout.tsx`.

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

**`PulseStrip`**: titled cards that glide along one at a time and loop; figures count up and bars grow as each card arrives; dots underneath. Every frame comes from `pulseTimeline` in `@podpal/core`. With reduced motion nothing glides, the figures are final and the strip scrolls by hand. `cards`, `bleed` (default true), `label`, `elapsed` (ms: holds it at that moment, for stills and tests).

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

**`Art`**: a box of commander art; size and shape it with `style`. `src`, `position` (`{ top: '30%', left: '50%' }`), `muted` (greyed down), `scrim` (`true` for the token scrim, or a gradient string), `fallback` (in place of a missing picture), `children` (drawn over it), `label`.

**`ArtThumb`**: a small block of commander art for rows. `src`, `width` (44), `height` (the width), `muted`.

```tsx
<Art src={deck.art} scrim style={{ height: 168, borderRadius: radius.md }}>{crown}</Art>
<Row leading={<ArtThumb src={deck.art} />} title={deck.name} />
```

**`ArtHero`**: the head of a deck, game or player page: full-bleed art under a scrim that fades into the page, back and action buttons, a title block. `art`, `height` (230; the deck page uses 300), `onBack`, `actions` (`IconButton`s with `variant="scrim"`), `kicker` (above the title), `title`, `sub` (a string, or a row of your own), `children` (more in the title block), `bleed` (default true). Put it first in a `Screen` with `edges={['left', 'right']}`: it runs under the status bar and keeps its buttons clear of it.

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

**`HeadToHead`**: a panel with a player at each end and a split bar between; the leader is in the accent. `left`, `right` (`{ name, src?, me?, wins }`), `word` ("wins"); `PressTarget`. **`HeadToHeadBar`**: the bar and numbers alone. `left`, `right` (numbers), `word`.

```tsx
<WinLossBar wins={13} losses={22} style={{ width: 120 }} />
<HeadToHead left={{ name: 'Nathan', me: true, wins: 4 }} right={{ name: 'Jess', wins: 7 }} />
```

**`Sparkline`**: a small line of a figure over time. `values` (oldest first), `width` (72), `height` (16), `tone` `gain` | `loss` | `neutral` (default: gain when it ends above where it began), `label`.

```tsx
<Sparkline values={eloHistory} label="Elo over the season" />
```

**`EmptyState`**: what a list shows when it has nothing. `icon`, `title`, `children` (one small primary button).

```tsx
<EmptyState icon="deck" title="No decks yet"><Button size="s" onPress={addDeck}>Add deck</Button></EmptyState>
```

**`showToast(message, { actionLabel?, onAction?, duration?, id? })`**: a toast above the tab bar; returns its id. **`dismissToast(id?)`**. **`Toasts`** is the toaster: the root layout mounts it once (`offset` moves it). **`Toast`** is the look alone (`message`, `actionLabel`, `onAction`).

```tsx
showToast('Game saved', { actionLabel: 'Undo', onAction: undo });
```

## Types

`PressTarget` (`onPress`, `onLongPress`, `href`, `disabled`), `HeldState`, `ManaColors`, `IconName`, `TextVariant`, `TextColor`, `TabKey`, `ArtPosition`, `CoinTone`, and each component's `…Props`. `Rarity` comes from `@podpal/core`.

## What a device still has to show

The kit was checked in the browser preview (see `docs/plans/2026-12-06-design-v2-app-notes/native-preview.md`), not on a phone. Look at these on Android and iOS before relying on them: the sheet above the keyboard and its drag, the tab bar and the sheet against real safe areas, shadows on Android 8 and below (they are left out there), and pull to refresh.
