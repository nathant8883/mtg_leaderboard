import { dayColors, nightColors, type } from '@podpal/tokens';
import { describe, expect, it } from 'vitest';

import { appThemes, parsePreference, resolveThemeName, THEME_PREFERENCES } from '@/theme/theme';

describe('theme preference', () => {
  it('defaults to night for anything not stored as system, night or day', () => {
    expect(parsePreference(null)).toBe('night');
    expect(parsePreference(undefined)).toBe('night');
    expect(parsePreference('')).toBe('night');
    expect(parsePreference('dark')).toBe('night');
    expect(parsePreference('system')).toBe('system');
    expect(parsePreference('night')).toBe('night');
    expect(parsePreference('day')).toBe('day');
  });

  it('round-trips every preference through storage', () => {
    for (const preference of THEME_PREFERENCES) expect(parsePreference(preference)).toBe(preference);
  });

  it('follows the OS scheme on system', () => {
    expect(resolveThemeName('system', 'light')).toBe('day');
    expect(resolveThemeName('system', 'dark')).toBe('night');
    expect(resolveThemeName('system', null)).toBe('night');
    expect(resolveThemeName('system', undefined)).toBe('night');
  });

  it('keeps a picked theme whatever the OS says', () => {
    expect(resolveThemeName('night', 'light')).toBe('night');
    expect(resolveThemeName('day', 'dark')).toBe('day');
  });
});

describe('app themes', () => {
  it('carry the token colours for their name and the shared scales', () => {
    expect(appThemes.night.name).toBe('night');
    expect(appThemes.night.colors).toBe(nightColors);
    expect(appThemes.day.name).toBe('day');
    expect(appThemes.day.colors).toBe(dayColors);
    expect(appThemes.day.type).toBe(type);
    expect(Object.keys(appThemes.night).sort()).toEqual(['colors', 'elevation', 'motion', 'name', 'radius', 'size', 'space', 'type']);
  });
});
