import { legacyColors, legacyFontSizes, legacyRadii, legacySpacing } from '@podpal/tokens';
import { describe, expect, it } from 'vitest';

import { colors, fontSizes, radii, spacing } from '@/features/tracker/liveGameTheme';

// The live game is frozen at its v1 look. While the v1 tokens still exist, prove the
// frozen copy matches them; delete this file with the legacy tokens.
describe('liveGameTheme', () => {
  it.each([
    ['colors', colors, legacyColors],
    ['spacing', spacing, legacySpacing],
    ['radii', radii, legacyRadii],
    ['fontSizes', fontSizes, legacyFontSizes],
  ] as const)('%s keep their v1 values', (_name, frozen, legacy) => {
    expect(Object.keys(frozen).length).toBeGreaterThan(0);
    for (const [key, value] of Object.entries(frozen)) expect(value).toBe(legacy[key as keyof typeof legacy]);
  });
});
