/**
 * PodPal v2 design tokens ("Command Zone", Graphite), from docs/design/v2/tokens.v2.ts.
 * Flat, semantic, camelCase names so React Native StyleSheets read them directly
 * (theme.colors.bgSurface) and the web maps them to CSS variables (--color-bg-surface).
 * tokens.css and tailwind.css are generated from this file: run `npm run generate -w @podpal/tokens`.
 */

export const nightColors = {
  bgCanvas: '#121315',
  bgSunken: '#0c0d0f',
  bgSurface: '#1b1d20',
  bgRaised: '#25282c',
  bgOverlay: 'rgba(8, 9, 10,0.72)',
  lineSubtle: '#2f3237',
  lineStrong: '#484c53',
  textPrimary: '#eeeeee',
  textSecondary: '#b5b9c0',
  textTertiary: '#888d95',
  textInverse: '#121315',
  actionPrimaryBg: '#eeeeee',
  actionPrimaryFg: '#121315',
  actionPrimaryPressed: '#d4d4d4',
  actionSecondaryBg: '#25282c',
  actionSecondaryFg: '#eeeeee',
  actionDangerFg: '#EF8A73',
  focus: '#ff9a66',
  accent: '#FF7A3D',
  accentSoft: 'rgba(255,122,61,0.14)',
  signalGain: '#93C48B',
  signalLoss: '#EC8069',
  signalWarn: '#E8B85A',
  manaW: '#EFE3B6',
  manaU: '#4D97D8',
  manaB: '#7C6C63',
  manaR: '#DC5A3E',
  manaG: '#4AA36A',
  manaC: '#B8B0A6',
  rarityMythic: '#E4462C',
  rarityRare: '#D8AA4F',
  rarityUncommon: '#A9B9C6',
  rarityCommon: '#7d8188',
  // Badge coins: a metal per placing, lit from the top left. Highlight, body, shade.
  metalGoldHi: '#FBE7A1',
  metalGold: '#D9AA45',
  metalGoldLo: '#8E6519',
  metalSilverHi: '#F4F6F8',
  metalSilver: '#B9C1CA',
  metalSilverLo: '#6B7480',
  metalBronzeHi: '#F2C29A',
  metalBronze: '#BE7845',
  metalBronzeLo: '#6E3D1C',
  metalVioletHi: '#E2D6FF',
  metalViolet: '#9D80EC',
  metalVioletLo: '#553A9E',
} as const;

export type ThemeColors = { [K in keyof typeof nightColors]: string };

export const dayColors: ThemeColors = {
  bgCanvas: '#ececea',
  bgSunken: '#e1e1de',
  bgSurface: '#f7f7f5',
  bgRaised: '#ffffff',
  bgOverlay: 'rgba(20, 21, 23,0.42)',
  lineSubtle: '#d6d6d2',
  lineStrong: '#b3b3ae',
  textPrimary: '#141517',
  textSecondary: '#4a4d53',
  textTertiary: '#5f636a',
  textInverse: '#f7f7f5',
  actionPrimaryBg: '#141517',
  actionPrimaryFg: '#f7f7f5',
  actionPrimaryPressed: '#2e3035',
  actionSecondaryBg: '#dfdfdb',
  actionSecondaryFg: '#141517',
  actionDangerFg: '#B4401F',
  focus: '#ad4512',
  accent: '#AD4512',
  accentSoft: 'rgba(173,69,18,0.12)',
  signalGain: '#346C30',
  signalLoss: '#A63C25',
  signalWarn: '#93690F',
  manaW: '#D9C98A',
  manaU: '#2F7CC2',
  manaB: '#3a3b3f',
  manaR: '#C9442A',
  manaG: '#2F8A52',
  manaC: '#9C958B',
  rarityMythic: '#B8262F',
  rarityRare: '#A9811F',
  rarityUncommon: '#6F8496',
  rarityCommon: '#3a3b3f',
  metalGoldHi: '#F6DC86',
  metalGold: '#C8962F',
  metalGoldLo: '#7A5310',
  metalSilverHi: '#FFFFFF',
  metalSilver: '#AEB7C1',
  metalSilverLo: '#5D6672',
  metalBronzeHi: '#EDB78C',
  metalBronze: '#B06A37',
  metalBronzeLo: '#633416',
  metalVioletHi: '#D9CBFF',
  metalViolet: '#8C6CE3',
  metalVioletLo: '#4A3190',
};

/** The live game always runs on night colours, whatever the app theme. */
export const themes = { night: nightColors, day: dayColors } as const;
export type ThemeName = keyof typeof themes;

/** Mana letter to token key, for identity bars and chart series. */
export const manaKey = { W: 'manaW', U: 'manaU', B: 'manaB', R: 'manaR', G: 'manaG', C: 'manaC' } as const;

/** Tier letter to rarity: S mythic, A rare, B uncommon, C and below common. */
export const tierRarity = { S: 'rarityMythic', A: 'rarityRare', B: 'rarityUncommon', C: 'rarityCommon', D: 'rarityCommon' } as const;

/**
 * Font files (expo-font keys). Web uses the variable fonts; native loads static cuts.
 * Eczar: OFL, Rosetta. Archivo: OFL, Omnibus-Type.
 */
export const fontFiles = {
  'Eczar-SemiBold': 'Eczar-SemiBold.ttf',
  'Eczar-Bold': 'Eczar-Bold.ttf',
  'Eczar-ExtraBold': 'Eczar-ExtraBold.ttf',
  'Archivo-Regular': 'Archivo-Regular.ttf',
  'Archivo-Medium': 'Archivo-Medium.ttf',
  'Archivo-SemiBold': 'Archivo-SemiBold.ttf',
  'ArchivoCondensed-SemiBold': 'ArchivoCondensed-SemiBold.ttf',
  'ArchivoCondensed-Bold': 'ArchivoCondensed-Bold.ttf',
} as const;

type Text = { fontFamily: keyof typeof fontFiles; fontSize: number; lineHeight: number; letterSpacing?: number; fontVariant?: ['tabular-nums'] };

export const type = {
  displayXl: { fontFamily: 'Eczar-Bold', fontSize: 44, lineHeight: 44 },
  displayL: { fontFamily: 'Eczar-Bold', fontSize: 32, lineHeight: 36, letterSpacing: -0.3 },
  displayM: { fontFamily: 'Eczar-Bold', fontSize: 24, lineHeight: 28 },
  displayS: { fontFamily: 'Eczar-SemiBold', fontSize: 19, lineHeight: 24 },
  title: { fontFamily: 'Archivo-SemiBold', fontSize: 17, lineHeight: 22 },
  body: { fontFamily: 'Archivo-Regular', fontSize: 16, lineHeight: 23 },
  bodyS: { fontFamily: 'Archivo-Regular', fontSize: 14, lineHeight: 20 },
  label: { fontFamily: 'Archivo-Medium', fontSize: 13, lineHeight: 16 },
  caption: { fontFamily: 'Archivo-Regular', fontSize: 12, lineHeight: 16 },
  statL: { fontFamily: 'ArchivoCondensed-Bold', fontSize: 26, lineHeight: 26, fontVariant: ['tabular-nums'] },
  statM: { fontFamily: 'ArchivoCondensed-Bold', fontSize: 22, lineHeight: 22, fontVariant: ['tabular-nums'] },
  statS: { fontFamily: 'ArchivoCondensed-SemiBold', fontSize: 15, lineHeight: 18, fontVariant: ['tabular-nums'] },
  /** Life totals: size comes from the panel (about 0.62 of its height), never below 72. */
  life: { fontFamily: 'Eczar-ExtraBold', fontSize: 128, lineHeight: 104, letterSpacing: -2 },
} satisfies Record<string, Text>;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, gutter: 20 } as const;

export const radius = {
  xs: 4, // chips, gems, bars
  sm: 8, // buttons, inputs, list groups
  md: 14, // panels, life panels
  sheet: 24, // sheet top corners
  full: 999, // avatars
  /** Deck tiles use real card corners: width * 0.047. */
  cardRatio: 0.047,
} as const;

export const size = { touch: 44, iconS: 18, iconM: 24, avatarS: 28, avatarM: 40, avatarL: 72, tabBar: 88 } as const;

/** Elevation: lightness does the work; only sheets cast a real shadow. */
export const elevation = {
  0: {},
  1: {},
  2: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  3: { shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: -8 }, elevation: 12 },
} as const;

export const motion = {
  tap: 90,
  quick: 160,
  base: 240,
  slow: 420,
  winnerReveal: 600,
  deltaHold: 1200,
  easeStandard: [0.2, 0.7, 0.2, 1] as const,
  easeExit: [0.4, 0, 1, 1] as const,
  springSnappy: { damping: 20, stiffness: 300, mass: 1 },
  springGentle: { damping: 26, stiffness: 180, mass: 1 },
} as const;

export * from './web';
export * from './icons';
export * from './mana';
