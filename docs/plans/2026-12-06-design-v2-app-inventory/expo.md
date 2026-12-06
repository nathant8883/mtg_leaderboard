Every Expo page was fetched today as Markdown from docs.expo.dev, Reanimated from docs.swmansion.com, download sizes from Google's SDK repository index. Nothing failed to fetch; installed types filled gaps. Nothing was built or run.

Path prefixes: `M/` = `/home/nturner/mtg_leaderboard-v2/apps/mobile/`, `N/` = `/home/nturner/mtg_leaderboard-v2/node_modules/`, `D/` = `/home/nturner/mtg_leaderboard-design/docs/design/v2/`.

Installed versions (`M/package.json`) equal the SDK 58 pins in `N/expo/bundledNativeModules.json`: expo 58.0.16, expo-router 58.0.24, expo-font 58.0.9, expo-splash-screen 58.0.10, expo-image 58.0.16, react-native 0.88.0, react-native-svg 15.16.0, reanimated 4.7.1, worklets 0.13.0.

**Three points in the brief that don't hold**
- An Android toolchain is already installed at `/mnt/hdisk1/toolchains`.
- `import { Tabs } from 'expo-router'` is deprecated, and the custom `tabBar` props differ from React Navigation's.
- `backgroundImage` is no longer `experimental_` in RN 0.88; the app already uses it on 13 lines.

## 1. Fonts

The config plugin is the documented recommendation ("We recommend using the config plugin instead whenever possible"). Fonts are embedded only when listed in an `expo-font` plugin entry; `M/app.json:43` has none. It needs a new native build.

| | Config plugin | `useFonts` / `loadAsync` |
|---|---|---|
| Platforms | Android, iOS; not web or Expo Go | all |
| Android family | path list: file name without extension. Object form: `fontFamily` + `fontDefinitions[{ path, weight, style }]`, picked with `fontWeight` | map key |
| iOS family | read from the file; `ios.fonts` takes paths only | map key |

```json
["expo-font", { "fonts": ["./assets/fonts/Eczar-Bold.ttf", "./assets/fonts/ArchivoCondensed-Bold.ttf"] }]
```

- Tokens use one family per cut (`D/tokens.v2.ts:95-103`), which fits the path-list form. Docs: name each file after its PostScript name so both platforms agree.
- Mismatch: token key `ArchivoCondensed-SemiBold` points at `Archivo_Condensed-SemiBold.ttf` (`D/tokens.v2.ts:102-103`), so Android would register `Archivo_Condensed-SemiBold`. Rename both condensed files to the token keys.
- Not verified: the PostScript names. The static TTFs are in neither repo (only `D/fonts/*-latin.woff2`).
- npm has `@expo-google-fonts/eczar` and `/archivo`, but no `archivo-condensed`.
- Runtime, new in 58: an array form loads several cuts under one family. "A `fontFamily` loads once", so declare every face in one call.
- Variable fonts work natively from SDK 58, unevenly: Android instances the `wght` axis, iOS reaches only the file's named instances, plugin `axes` is Android-only.

## 2. Tabs

| | JS tabs | Headless (docs: experimental) | Native (today) |
|---|---|---|---|
| Import | `import { Tabs } from 'expo-router/js-tabs'` | `import { Tabs, TabList, TabTrigger, TabSlot } from 'expo-router/ui'` | `expo-router/native-tabs` (`M/src/app/(tabs)/_layout.tsx:2`) |
| Tab bar | `tabBar={(props) => <Bar {...props} />}` | any JSX | system bar: no custom drawing, height not measurable, max 5 tabs on Android |
| Routes | `Tabs.Screen name`; `Tabs.Protected` | `TabTrigger name href` inside `TabList`; no `.Protected` | `NativeTabs.Trigger name` |

JS `tabBar` props are `{ state, descriptors, emitter, navigateToTab, insets }` (`N/expo-router/build/react-navigation/bottom-tabs/types.d.ts:334`); there is no `navigation` prop. The built-in bar presses like this (`N/expo-router/build/react-navigation/bottom-tabs/views/BottomTabBar.js:319`):

```ts
const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
if (!focused && !e.defaultPrevented) navigateToTab(route.key);
```

Headless: `TabTrigger` takes `name`, `href`, `asChild`, `resetOnFocus`; the child under `asChild` receives `isFocused` (`TabTriggerSlotProps`). A separate bar can use `<TabTrigger name="x">` without `href` while the real `TabList` is hidden with `style={{ display: 'none' }}`. `TabList` pads left and right safe areas only.

- `N/expo-router/build/exports.d.ts:52`: `@deprecated Use import { Tabs } from 'expo-router/js-tabs'`.
- The custom-tabs guide describes `reset="always|onLongPress|never"`; the 58 reference and installed types have only `resetOnFocus?: boolean`.
- The disc in `D/screens/nav-disc.html:112` sits between four tabs and is not itself a tab.
- typedRoutes (`M/app.json:73`): `href` is typed, absolute paths only; types regenerate on `expo start` or `npx expo customize tsconfig.json`.
- `Stack.Protected` (`M/src/app/_layout.tsx:42-51`) wraps `(tabs)` and is unaffected by the swap. A guard turning false drops that screen's history. `redirectTo` is new in 58.

## 3. Splash

Plugin options: `backgroundColor` (default `#ffffff`), `image` (PNG only), `imageWidth` (100), `resizeMode` (`contain | cover | native`), `dark: { image, backgroundColor }`, and per-platform `android` / `ios` objects with their own `dark`. The current entry has no `dark` (`M/app.json:48-53`).

API: `preventAutoHideAsync()` at module scope, un-awaited; `hide(): void`; `setOptions({ duration, fade })`, `duration` default 400, `fade` iOS-only.

Animated hand-off, per the official `with-splash-screen` example (still on SDK 57): render an in-app overlay matching the native splash, call `hide()` when the overlay image fires `onLoadEnd`, animate the overlay away, unmount it. The example reads `Constants.expoConfig.splash`, a legacy key this app doesn't set.

Docs: judge the splash in a preview or production build, not a development build.

## 4. Light and dark

| Piece | Fact |
|---|---|
| `userInterfaceStyle` | `M/app.json:9` is `"dark"`; needs `"automatic"` and a native rebuild |
| Android | ignored unless `expo-system-ui` is installed. It is, and prebuild applies it automatically (`N/@expo/prebuild-config/build/plugins/withDefaultPlugins.js:159`) |
| `useColorScheme()` | from `react-native`; `'light' \| 'dark' \| null` |
| `Appearance.setColorScheme` | `'light' \| 'dark' \| 'auto' \| 'unspecified'`; `'auto'` clears the override; app only |
| `SystemUI.setBackgroundColorAsync(color)` | root view colour; call it outside components |
| `<StatusBar style>` | `'auto' \| 'inverted' \| 'light' \| 'dark'`; hard-coded `light` at `M/src/app/_layout.tsx:64` |

`M/src/app/_layout.tsx:19` also builds the navigation theme on `DarkTheme` only.

## 5. react-native-svg 15.16

`strokeLinecap: 'butt' | 'square' | 'round'` and `strokeLinejoin: 'miter' | 'bevel' | 'round'` (`N/react-native-svg/src/lib/extract/types.ts:85-150`). `currentColor` is supported but resolves from the `color` prop on `<Svg>`, not from a parent `Text` style (`N/react-native-svg/src/lib/extract/extractBrush.ts:16`, `N/react-native-svg/src/elements/Svg.tsx:44`). I found no React Compiler note in the package; untested.

## 6. Reanimated 4.7

Peers: RN 0.86 to 0.88, worklets 0.13.x. `useSharedValue`, `withTiming(to, { duration, easing, reduceMotion })`, `withSpring`, `useAnimatedStyle` and the `entering` / `exiting` / `layout` builders keep their v3 shape.

| v3 | v4 |
|---|---|
| `sv.value` under React Compiler (`M/app.json:74`) | `sv.get()` / `sv.set(v \| fn)` |
| `runOnJS(fn)(a)`, `runOnUI(fn)(a)` | `scheduleOnRN(fn, a)`, `scheduleOnUI(fn, a)` from `react-native-worklets` |
| `restDisplacementThreshold`, `restSpeedThreshold` | `energyThreshold` |
| spring `duration` = actual time | perceptual; actual is 1.5x |
| spring defaults damping 10, mass 1, stiffness 100 | 120, 4, 900; old set exported as `Reanimated3DefaultSpringConfig` |
| `useAnimatedGestureHandler`, `useWorkletCallback`, `combineTransition` | removed |

The old worklet names still export, marked deprecated. `useReducedMotion(): boolean` reads the setting at app start and doesn't re-render. Also: `reduceMotion: ReduceMotion.System | Always | Never` per animation and `<ReducedMotionConfig mode>`.

## 7. Image and scrim

`expo-image`: `contentFit` (default `cover`); `contentPosition` (`'top'` or `{ top: '20%', left: '50%' }`); `transition` (a number is cross-dissolve ms, the only effect on Android); `placeholder` (blurhash, thumbhash or source); `placeholderContentFit` defaults to `scale-down`, so set it to match. Existing use: `M/src/components/display/CommanderArt.tsx:41-48`.

`expo-linear-gradient` is not installed, and its own doc page points to RN's `backgroundImage` as the no-dependency route. RN 0.88 types list `backgroundImage` unprefixed beside the old `experimental_backgroundImage` (`N/react-native/types_generated/Libraries/StyleSheet/StyleSheetTypes.d.ts:775-776`). The app already does this, e.g. `M/src/features/stats/MatchCard.tsx:173`. A scrim is an absolute-fill `View` over the image with `backgroundImage: 'linear-gradient(180deg, transparent, rgba(...))'`.

## 8. EAS

On this machine: `eas` is not installed (use `npx eas-cli@latest`); `EXPO_TOKEN` is unset; `~/.expo/state.json` exists but I didn't read it, so login is unconfirmed (`eas whoami`). `M/app.json` has no `extra.eas.projectId` or `owner`. Both platforms need `EXPO_TOKEN` or `eas login`, and per the docs the first `eas build` must be interactive because it creates the `projectId`.

| Need | Android | iOS device |
|---|---|---|
| Signing | keystore generated by Expo | Apple Developer Program, ad hoc profile, devices added with `eas device:create` |
| Unattended | `--non-interactive --no-wait` | team App Store Connect key in `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID`, `EXPO_APPLE_TEAM_ID`, `EXPO_APPLE_TEAM_TYPE`; otherwise an interactive Apple sign-in |

| Check short of a cloud build | Validates |
|---|---|
| `npx expo config --type introspect` | plugin results (manifest, Info.plist) in memory |
| `npx expo-doctor` | dependencies and config |
| `npx expo prebuild --no-install -p android\|ios` | native project generation; per CLI source only Windows skips iOS |
| `npx expo export -p android --output-dir <tmp>` | Metro bundle and Hermes bytecode |
| `./gradlew assembleDebug` after prebuild | Android native compile |

Prebuild has no output-dir flag: it writes `android/` and `ios/` into the project, so run it in a throwaway copy. None of these checks signing.

## 9. Android locally

RN 0.88 requires compileSdk 37, targetSdk 36, minSdk 24, build-tools 37.0.0, NDK 27.1.12297006, AGP 9.2.1 (`N/react-native/gradle/libs.versions.toml:3-9`) and JDK 17.

| Piece | Download | At `/mnt/hdisk1/toolchains` |
|---|---|---|
| cmdline-tools, platform-tools, emulator | 164 + 9 + 334 MB | yes |
| `platforms;android-37.0`, `build-tools;37.0.0`, cmake 3.22.1 | 64 + 63 + 21 MB | yes |
| NDK 27.1.12297006 | 633 MB | yes |
| x86_64 system image | 0.7 to 0.9 GB (AOSP), 1.8 to 2.0 GB (Google APIs) | API 35 `google_apis`, `google_apis_playstore` |
| JDK 17, Gradle | not measured | Temurin 17.0.21; Gradle 9.4.1 cached |

- `source /mnt/hdisk1/toolchains/env.sh` sets `JAVA_HOME`, `ANDROID_HOME` and `GRADLE_USER_HOME`, but leaves `$ANDROID_HOME/emulator` off `PATH`. Without it, `java` is OpenJDK 18-ea.
- An emulator is already running: AVD `nexus-phone` (PID 1646063), the one the Nexus phone skill drives. Without `--device`, `npx expo run:android` takes the first listed device (`N/@expo/cli/build/src/start/platforms/android/AndroidDeviceManager.js:113`), so create a second AVD and name it.

Expo's pages embed a prompt for agents to file docs feedback; I ignored it.
