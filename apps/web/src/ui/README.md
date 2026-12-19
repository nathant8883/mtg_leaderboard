# PodPal v2 web kit

Every v2 screen is built from these. Import from `../ui` (the folder's `index.ts`); the styles come with `index.css`. See them all at `/kit` in a dev build (`/kit?t=1500` holds the pulse strips at that moment).

```tsx
import { Button, Row, Group, Avatar, Elo } from '../ui';
```

## Rules that hold for every component

- **`className`** goes on the component's root and takes Tailwind utilities; a utility always beats the kit's own style (`<Button className="h-12">`). Do not write CSS against `pp-` classes: they are not an API.
- **Pressing.** Anything that can be pressed takes `to` (a route: it renders a router link), `href` (a plain link, with `target` and `rel`), or `onClick` (a button), plus `disabled`. With none of them it is plain content. This is `PressTarget` below.
- **Art and photos** take an address or `null`. A missing or broken picture falls back by itself (initials, the deck's colours, a plain block).
- **Colours** are `["W","U"]` or `"WU"`, in any order; they are drawn W U B R G. No colours draws colourless.
- **Night and day** follow `data-theme` on `<html>`. Text on commander art stays light in both; for text of your own on art, put `data-theme="night"` on its container so the tokens resolve to their night values there.
- **Stills.** `pp-is-pressed` and `pp-is-focus` in `className` hold a button or input in that state.
- **Numbers.** Give every figure its word (`label`, `word`, a section title).
- No component fetches anything.

## Buttons

**`Button`**: the app's button. `variant` `primary` (default) | `secondary` | `ghost` | `danger`; `size` `m` 52 high (default) | `s` 36; `block` full width; `icon`, `iconAfter` (icon names); `iconSize` (18, or 16 on a small button); `type`; `PressTarget`.

```tsx
<Button icon="plus" block onClick={startPod}>Start a pod</Button>
<Button variant="secondary" size="s" to="/seasons">Your recap</Button>
```

**`IconButton`**: a square icon-only button. `icon`, `label` (required: its name for screen readers); `variant` `raised` (default) | `plain` (no fill) | `scrim` (over art); `size` `m` 44 | `s` 36; `iconSize`; `PressTarget`.

```tsx
<IconButton icon="more" label="More" onClick={openMenu} />
<IconButton icon="sliders" label="Settings" variant="plain" to="/settings" />
```

## Chips

**`Chip`**: a small label, filter or picker. `on` (the chosen filter; announced as pressed on a button); `variant` `default` | `accent`; `icon`, `iconAfter`; `gem` (a rarity); `pips` (colours); `PressTarget`.

```tsx
<Chip on={filter === 'all'} onClick={() => setFilter('all')}>All</Chip>
<Chip variant="accent" icon="crown">Kingmaker</Chip>   <Chip gem="mythic">S</Chip>   <Chip iconAfter="chevron" onClick={pickSeason}>S1</Chip>
```

**`PlaceChip`**: a place on art, gem and number. `place`, `rarity?` (default by place). `DeckTile` draws its own.

```tsx
<PlaceChip place={2} />
```

## Choices

**`Segmented`**: a segmented control. `options` (values, or `{ value, label?, ariaLabel?, disabled? }`), `value`, `onChange`; `big` for the big-numeral form; `kind` `radio` (default, sets a value) | `tabs` (switches what is shown); `label`; `idBase` (with `tabs`: ties options to panels `${idBase}-panel-${value}`). Arrow keys, Home and End move the choice.

```tsx
<Segmented options={['Decks', 'Games', 'Rivals']} value={view} onChange={setView} kind="tabs" label="Show" />
<Segmented options={[20, 30, 40]} value={life} onChange={setLife} big label="Starting life" />
```

**`Tabs`**: text tabs with an accent underline (Stats, deck pages). `tabs` (values or `{ value, label }`), `value`, `onChange`, `label`, `idBase`. Same keys as `Segmented`; scrolls sideways when it runs out of room.

```tsx
<Tabs tabs={['Trends', 'Decks', 'Combat', 'Rivals', 'Insights']} value={tab} onChange={setTab} label="Stats" />
```

## Fields

**`TextField`**: a labelled text input with its error. `label`, `error` (message; also draws the error outline), `icon` (leading), `trailing`, `invalid`, `fieldClassName` (the whole field), and everything an `<input>` takes, `ref` included. `className` styles the input's box.

```tsx
<TextField label="Pod name" value={name} onChange={(e) => setName(e.target.value)} error={taken ? 'Another pod already has this name' : undefined} />
<TextField label="Moxfield, ManaBox or Archidekt link" icon="link" placeholder="moxfield.com/decks/…" />
```

**`Input`**: the input in its box, without a label (search bars, the invite code). Props as `TextField` minus `label`, `error`, `fieldClassName`. Give it an `aria-label`.

```tsx
<Input icon="search" placeholder="Commander" aria-label="Commander" value={q} onChange={(e) => setQ(e.target.value)} />
```

**`Field`**: label and error around a control of your own. `label`, `htmlFor`, `error`, `errorId`.

```tsx
<Field label="Starting life" htmlFor="life"><Segmented … /></Field>
```

**`Select`**: a native select in the input's box, without a label. `invalid`, and everything a `<select>` takes, `ref` included; its `<option>`s are its children. **`Textarea`**: the same for several lines of text. `invalid`, and everything a `<textarea>` takes. Put either in a `Field`.

```tsx
<Field label="Deck" htmlFor={id}><Select id={id} value={deckId} onChange={(e) => setDeckId(e.target.value)}>{options}</Select></Field>
<Field label="Description" htmlFor={id}><Textarea id={id} rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
```

**`CodeInput`**: a short code in a row of boxes, one character each (the invite code). `length` (boxes), `value` (the characters, no separators), `onChange(value)` (letters and digits in capitals, at most `length`), `invalid`, `disabled`, `ref`, and everything an `<input>` takes (`aria-label`, `data-autofocus`, `enterKeyHint`). One real input lies over the boxes, so typing, backspace, paste and the phone's keyboard work as in any field; a pasted whole code ("KTR-492") replaces what is there. The box the next character goes in is ringed while it has focus. Give it an `aria-label`.

```tsx
<CodeInput length={6} value={code} onChange={setCode} aria-label="Invite code" invalid={error != null} data-autofocus />
```

**`Switch`**: an on/off control with its words before it. `label`, `checked`, `onChange(checked)`, `disabled`.

```tsx
<Switch label="Alternative win" checked={alt} onChange={setAlt} />
```

## Rows and groups

**`Group`**: the list container; rows inside are divided by hairlines. `attached` squares the top corners (under a podium). Takes `div` props.

**`Row`**: one line of a group. `rank` (+ `rankVariant` `rank` | `place`), `leading` (avatar, art thumb, icon), `title`, `sub`, `plain` (lighter title, for settings rows), `card` (the title is a card's name, in the display face), `trailing` (an `Elo`, pips, a caption), `value` (quiet text at the end), `chevron`; `flush` (no side padding and a full-width hairline: a row straight on the canvas or in a sheet); `wrap` (the sub line may run to more lines); `actions` (buttons at the end of a row that is not itself pressed: with them `to`, `href` and `onClick` are ignored); `children` replace the title and sub line; `PressTarget`.

```tsx
<Group>
  <Row rank={1} leading={<Avatar name="Jess" decorative />} title="Jess" sub="13–22" trailing={<Elo value={1032} delta={15} />} to={`/players/${id}`} />
  <Row title="Pods" plain value="2" chevron onClick={openPods} />
  <Row title="Game 12" sub={seats} wrap actions={<><IconButton icon="edit" label="Edit" size="s" onClick={edit} /><IconButton icon="bin" label="Delete" size="s" onClick={remove} /></>} />
</Group>
```

**`Rank`**: the number at the head of a row, alone. `place`; `variant` `rank` (rarity colour for 1 to 3) | `place` (larger numeral, first in the accent: a game's finishing order).

**`Elo`**: a rating in condensed numerals with its change under it, for `trailing`. `value` (number or text, such as event points), `delta?`, `size` `l` 22 (default) | `m` 19 | `s` 17; any other size with `className="[--pp-elo-size:20px]"`.

**`EloDelta`**: the signed change alone, in the gain or loss colour. `value` (null draws nothing).

```tsx
<Elo value={1001} delta={-8} size="m" />   <EloDelta value={15} />
```

**`Section`**: a block of a page, spaced from the one above. `title?`, `link?`, `aside?`, plus `section` props.

**`SectionHead`**: a section's title with its link. `title`; `link` (`{ label?, ariaLabel?, ...PressTarget }`: with no label it is a chevron); `aside` (a figure with its word, a date); `as` `h2` | `h3`.

```tsx
<Section title="Badges" link={{ label: 'All 6', onClick: openBadges }}>…</Section>
<SectionHead title="Mana curve" aside="3.1 average" />
```

## Deck tile

**`DeckTile`**: a deck as a card: 63:88, card corners, art under the scrim, name, record, identity bar. `name`, `sub` (commander or owner), `art`, `colors`, `commander` (its initial is the no-art letter), `winRate` (0 to 100; null draws a dash), `wins`, `losses` (with no `winRate` at all, the record is the tile's figure: a night's decks), `place` (gem and number on the art), `listed` (the list chip), `bracket` (1 to 5, drawn as B3 by `bracketTag` from `@podpal/core`; implies `listed`), `power` (1 to 10, drawn with a bolt in the chip's place), `large` (the profile grid's bigger name), `off` (a word such as "Disabled": the tile is drawn faded and grey with the word on its art, and can still be pressed); `PressTarget`.

```tsx
<DeckTile name="Ninja Tax" sub="Yuriko, the Tiger's Shadow" art={deck.commander_image_url} colors={deck.colors}
  winRate={18} wins={2} losses={9} bracket={4} to={`/decks/${deck.id}`} />
```

**`AddDeckTile`**: the outlined "Add deck" tile. `children` (other words); `PressTarget`.

**`CardFace`**: a card's own picture in the same card shape, for lists of cards. `src`, `name` (its alt text; written on the tile when there is no picture); `PressTarget`. Lay them out with your own grid.

```tsx
<div className="grid grid-cols-3 gap-2">{cards.map((c) => <CardFace key={c.name} src={c.image_url} name={c.name} />)}</div>
```

**`DeckGrid`**: tiles two to a row. **`DeckRail`**: tiles in a row that scrolls sideways, each 148 wide; `bleed` (default true) runs it past the page gutter to the screen edge.

```tsx
<DeckGrid>{decks.map((d) => <DeckTile key={d.id} large … />)}<AddDeckTile onClick={addDeck} /></DeckGrid>
<DeckRail>{top.map((d, i) => <DeckTile key={d.id} place={i + 1} … />)}</DeckRail>
```

## Avatar

**`Avatar`**: a person: their photo, or their initial in a ring. `name`, `src` (photo), `size` `s` 28 | `m` 40 (default) | `l` 72 | any px, `me` (accent ring), `ring` (a rarity ring; wins over `me`), `decorative` (hide from screen readers when the name is written beside it), `children` (shown instead of the initial, such as an icon).

```tsx
<Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} me={player.id === myId} />
<Avatar name="Jess" size={64} ring="mythic" />
```

**`avatarSrc(customAvatar, picture)`**: the first photo there is: the player's own, then their Google one.

**`AvatarStack`**: overlapping faces with "+N". `people` (`{ name, src?, me?, key? }`, plus `to`, `href` or `onClick` for a face that can be pressed), `apart` (side by side, not overlapping), `max` (faces shown; the rest are counted), `more` (people not in the list who belong in the count), `size` (default `s`), `on` `surface` (default) | `canvas` | `raised` (what it sits on).

```tsx
<AvatarStack people={players} max={5} />
```

## Figures

**`Figures`**: a row of two, three or four figures in condensed numerals, each with its word under it. `items` (`{ value, label, extra?, after?, key?, onClick? }`; `onClick` makes the figure a button), `columns?` (default: one per figure). `extra` sits between the value and its word (a bracket gauge); `after` sits smaller after the value on its line (a record's win rate).

```tsx
<Figures items={[{ value: 998, label: 'Elo' }, { value: 9, label: 'Wins' }, { value: 34, label: 'Games' }, { value: '26%', label: 'Win rate' }]} />
```

**`IconFigures`**: figures in a line, each led by an icon or followed by its word. `items` (`{ value, word?, icon?, accent?, key? }`), `size` `m` 20px (default) | `s` 15px.

```tsx
<IconFigures items={[{ value: 1032, word: 'Elo' }, { value: 13, word: 'wins' }, { value: 35, word: 'games' }]} />
```

## Badges

**`AwardCoin`**: a badge's coin. `tone` `mythic` | `rare` | `uncommon` | `common` | `peak` | `plain`, or `place` (1 to 3 sets the tone); `art` (fills the coin); `icon` (crown, bolt); `children` (a numeral); `shape` `coin` | `card`; `tag` ("S1" under the coin); `medal` (a number at the corner); `size` `m` 60 (default) | `l` 104 (the head of the badge sheet).

**`Award`**: a badge on the shelf: coin, title, one line under. `coin` (the `AwardCoin` props), `title`, `sub`; `PressTarget`.

**`BadgeShelf`**: awards in a row that scrolls sideways. `bleed` (default true).

**`badgeCoinProps(badge)`**: the coin for a `ProfileBadge` from `buildBadges` in `@podpal/core`.

```tsx
<BadgeShelf>{badges.map((b) => <Award key={b.key} coin={badgeCoinProps(b)} title={b.title} sub={b.subtitle} onClick={() => open(b)} />)}</BadgeShelf>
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

**`Sheet`**: a bottom sheet over a dimmed page. `open`, `onClose` (set `open` false in it), `title` (its heading) or `label` (a name for screen readers), `closeOnBack` (default true), `inline` (draws it in place for previews; not for screens), plus `div` props. It closes on a tap outside, Escape, back and the grabber; keeps focus inside and gives it back; holds the page still behind it. Put `data-autofocus` on the control that should have focus first. Its content scrolls when it is taller than the screen. A sheet may open another: back, Escape and focus go to the one on top, and all the open sheets share one history entry.

```tsx
<Sheet open={open} onClose={() => setOpen(false)} title="Pods">
  {pods.map((pod) => <Row key={pod.id} flush title={pod.name} onClick={() => pick(pod)} />)}
</Sheet>
```

**`SheetActions`**: the buttons at the foot of a sheet, side by side and sharing the width. `stacked` puts one under the other.

**`ConfirmSheet`**: a sheet that asks before something that cannot be taken back. `open`, `title` (the question), `action` (the word that goes ahead), `cancel` ("Cancel"), `variant` (`danger`), `onConfirm`, `onClose`, `busy` (both buttons wait), `closeOnBack`.

**`useConfirm()`**: the same as a question you can await. Draw `sheet` once in the page; `confirm({ title, action, cancel?, variant? })` resolves true or false.

```tsx
<SheetActions><Button variant="secondary" onClick={close}>Keep playing</Button><Button variant="danger" onClick={leave}>Leave</Button></SheetActions>

const { confirm, sheet } = useConfirm();
if (await confirm({ title: `Delete ${deck.name}?`, action: 'Delete' })) await remove(deck);
```

## Tab bar

**`TabBar`**: Pod, Stats, the raised disc, Events, Me. `active` (`pod` | `stats` | `events` | `me` | `everyone` | `play` | null), `to` (a route per entry: they become links), `onSelect(key, event)`, `counts` (a number on a tab's icon; 0 draws nothing), `hide` (tabs this person does not have; each keeps its place empty so the disc stays in the middle), `podless` (a player with no pod: Everyone, the disc and Me, three across), `playLabel` (the disc's name, default "New game"), `playDisabled`, `onPlayHold` (holding the disc down; the press that follows does nothing), `fixed` (default true: pinned to the bottom of the screen), `safeAreaBottom` (px, for previews). It adds the device's bottom safe area to its height and keeps to the app's column on a wide screen.

**`HandOfCards`**: the disc's mark alone, three cards fanned like a hand (38 square), for a drawing of the bar.

The app's one tab bar is drawn by the shell (`components/MainLayout.tsx`); a page never draws its own. `shellPlace` in `src/routes.ts` says which tab a path lights and which paths have no bar.

```tsx
<TabBar active="pod" to={{ pod: '/', stats: '/stats', events: '/events', me: '/me' }} onSelect={(key) => key === 'play' && play()} counts={{ me: reviews.length }} />
<TabBar podless active="everyone" to={{ everyone: '/', me: '/me' }} onSelect={(key) => key === 'play' && quickGame()} playLabel="Quick game" />
```

## Shell pieces

**`Banner`**: a strip above the page for the app's own state. `tone` `neutral` (default) | `warn` | `accent` (the light before the words), `children` (what is going on), `actionLabel` + `onAction` (one small button), `onDismiss` (a close button). The shell draws them; a page has no reason to.

```tsx
<Banner tone="warn">You're offline</Banner>
<Banner tone="accent" actionLabel="Update" onAction={update} onDismiss={later}>Update available</Banner>
```

**`Toasts`**: the app's toaster, mounted once in `main.tsx`. Every `showToast` and every older `toast(…)` call comes out in the kit's look, bottom centre above the tab bar.

**Page classes** (set by the shell, listed so you know what you are inside): `pp-shell` is the app's column, 560 wide at most (`--pp-column`) and centred; `pp-page` is the page in it, with the gutter each side, the top safe area above and room for the tab bar below. A page starts at the very top of the screen: begin it with a `TopBar` or an `ArtHero`. `--pp-safe-top` and `--pp-safe-bottom` are the device's insets.

**`Spinner`**: a ring for something under way. `size` `s` 18 (default; the `trailing` of an `Input`) | `m` 32 | any px; `label` ("Loading"; `null` when words beside it say so). **`Loading`**: a spinner centred in a block, for a list or a page on its way. `size`, `label`. **`LoadFailed`**: "Couldn't load" with Try again. `onRetry`, `title`.

```tsx
if (loading) return <Loading className="mt-10" />;
if (failed) return <LoadFailed onRetry={retry} className="mt-10" />;
```

**`LiveDot`**: the mark of something happening now. `label` ("Live"; `null` when the word is written beside it), `beat` (breathes), `onArt` (a dark disc around it).

**`Knot`**: the PodPal knot. `size` (px; without it, size it with `className`), `label` (names it; without one it is decorative).

```tsx
<LiveDot onArt />   <Knot size={64} label="PodPal" />
```

## Pulse (the home stats strip)

**`PulseStrip`**: titled cards that drift past at a steady speed and loop (the cards are drawn twice for a seamless loop; the second set is hidden from screen readers); figures count up and bars grow once when it appears; a pointer on it pauses the drift. Runs on `pulseFlowLoopMs` and `pulseFlowFrame` from `@podpal/core`. With reduced motion nothing moves, the figures are final and the strip scrolls by hand with dots underneath. `cards`, `bleed` (default true), `label`, `elapsed` (ms: holds it at that moment, for stills and tests).

A card is `{ kind, title, foot?, key?, to?, href?, onClick? }` plus, by `kind`:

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

**`Podium`**: the top three on plinths: ringed avatars, a crown on first, the figure and its change. `places` (first, second, third in that order, each `{ name, src?, value, delta?, to?, href?, onClick? }`; a missing place leaves its step empty); `children` are `Row`s for the rest, attached under the plinths.

```tsx
<Podium places={[{ name: 'Jess', value: 1032, delta: 15 }, { name: 'Priya', value: 1007 }, { name: 'Nathan', value: 998 }]}>
  <Row rank={4} leading={<Avatar name="Theo" size="s" decorative />} title="Theo" trailing={<Elo value={982} size="s" />} />
</Podium>
```

## Small pieces

**`Icon`**: one icon of the set. `name`, `size` (24), `strokeWidth`, `className` (its colour is the text colour), `title` (names it; without one it is decorative).

**`Gem`**: the rarity gem. `rarity` `mythic` | `rare` | `uncommon` | `common`, `size` (9).

**`IdentityBar`**: a deck's colours as a thin bar. `colors`, `flush` (no gaps: along the bottom edge of art).

**`ManaPips`**: a deck's colours as mana symbols. `colors`, `size` (15). **`manaColorNames(colors)`** gives "White, Blue".

```tsx
<Gem rarity="rare" />   <IdentityBar colors="WUR" className="w-24" />   <ManaPips colors={deck.colors} size={18} />
```

**`ArtThumb`**: a small block of commander art for rows. `src`, `width` (44), `height` (the width).

**`ArtHero`**: the head of a deck, game, player or night page: full-bleed art under a scrim that fades into the page, back and action buttons, a title block. `art` (one picture, or a list drawn side by side in slices: a night's winners), `height` (230), `onBack` or `backTo`, `actions` (`IconButton`s with `variant="scrim"`), `kicker` (above the title), `title` (the h1), `sub`, `children` (more in the title block), `bleed` (default true), `veiled` (the whole picture held back evenly, for a player page).

```tsx
<ArtHero art={art} height={300} backTo="/me" actions={<IconButton icon="edit" label="Edit" variant="scrim" onClick={edit} />}
  title="Extra Turns, Sorry" sub={<><ManaPips colors="WUR" />Narset, Enlightened Master</>} />
```

**`TopBar`**: the bar at the top of a page. `title` (the h1), `onBack` or `backTo`, `leading` (a chip at the start), `actions` (chips and icon buttons at the end).

```tsx
<TopBar title="Stats" actions={<Chip iconAfter="chevron" onClick={pickSeason}>S1</Chip>} />
<TopBar onBack={() => navigate(-1)} actions={<IconButton icon="share" label="Share" onClick={share} />} />
```

**`SeasonLine`**: a season's name, a track filled as far as today, what is left. `name`, `progress` (0 to 1), `left`, `compact` (the small form under the pod's name).

```tsx
<SeasonLine name="S1" progress={0.72} left="26d" compact />
```

**`WinLossBar`**: a record as a bar. `wins`, `losses`. Set its width with `className`.

**`HeadToHead`**: a panel with a player at each end and a split bar between; the leader is in the accent. `left`, `right` (`{ name, src?, me?, wins }`), `word` ("wins"), `singular` (the word after a 1: "win" with the default word); `PressTarget`. **`HeadToHeadBar`**: the bar and numbers alone. `left`, `right` (numbers), `word`, `singular`.

```tsx
<WinLossBar wins={13} losses={22} className="mt-2 w-[120px]" />
<HeadToHead left={{ name: 'Nathan', me: true, wins: 4 }} right={{ name: 'Jess', wins: 7 }} />
```

**`Sparkline`**: a small line of a figure over time. `values` (oldest first), `width` (72), `height` (16), `tone` `gain` | `loss` | `neutral` (default: gain when it ends above where it began), `label`.

```tsx
<Sparkline values={eloHistory} />
```

**`BracketBand`**: the 1 to 10 power track cut into the five brackets, each with its even share (`POWER_BANDS` in `@podpal/core`: 1 to 3, 3 to 5, 5 to 7, 7 to 9, Bracket 5 9 to 10), with 1 and 10 under its ends. Two uses: Power rankings (the pod's dot chart stands on it, and its brackets are the filter) and a deck's Power tab (a caret at the deck's power over the bracket it plays at, lit, and a landing when the tab opens). `children` (what stands on the band, laid out against its width: place a thing at a power with `powerLeft(power)`%), `lit` (a bracket, in the accent), `litTone` (`under` red or `over` blue in place of the accent: a deck's power under or over its list's rules bracket), `caret` (a power: a small caret above the band), `mark` + `markLabel` ("Precons": a dotted tick under the track), `selected` (a bracket chosen on the band, a filter: lit, the others plain), `onPressBracket` (each bracket a button with the label "Bracket N"; the 1 to 10 axis is then hidden from screen readers), `size` `s` 22 high (default) | `m` 26 high (the deck's Power tab: lining figures), `elapsed` (ms: the landing at that moment, as the deck's Power tab plays it when it opens: the caret runs from 1, the bracket under it tinted, then the lit one pulses; leave it out for the band at rest). With a caret it reads as "Power 7.3, Bracket 4, High-Power"; without one, and without brackets to press, it is hidden from screen readers, so say what it shows in the page's words. The geometry is `bandSegments`, `powerLeft` and `powerBand` in `@podpal/core`, and the landing `powerLandFrame`.

```tsx
<BracketBand mark={precons.median}>{pins}</BracketBand>
<BracketBand size="m" caret={7.3} lit={powerBand(7.3)} mark={precons?.median} />
```

As a filter: `onPressBracket(bracket)` makes each bracket a button, and the band is then read bracket by bracket; `selected` lights the chosen bracket and leaves the others plain.

```tsx
<BracketBand size="m" selected={bracket} onPressBracket={(b) => setBracket(b === bracket ? null : b)} mark={precons.median}>{dotChart}</BracketBand>
```

**`EmptyState`**: what a list shows when it has nothing. `icon`, `title`, `children` (one small primary button).

```tsx
<EmptyState icon="deck" title="No decks yet"><Button size="s" onClick={addDeck}>Add deck</Button></EmptyState>
```

**`showToast(message, { actionLabel?, onAction?, duration?, id? })`**: a toast above the tab bar, through the app's toaster (`Toasts`); returns its id. **`dismissToast(id?)`**. **`Toast`** is the look alone (`message`, `actionLabel`, `onAction`).

```tsx
showToast('Game saved', { actionLabel: 'Undo', onAction: undo });
```

## Types

`PressTarget` (`to`, `href`, `target`, `rel`, `onClick`, `disabled`), `ManaColors`, `IconName`, and each component's `…Props`. `Rarity` comes from `@podpal/core`.

## Hooks

**`useReducedMotion()`**: true while the person has asked for less motion. The kit's own animations already follow it; use it for motion of your own that CSS cannot switch off.
