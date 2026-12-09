/**
 * The colours the API draws with (the night's card it posts to Discord), as JSON in the backend,
 * which ships without this package. Pure; generate/write.ts puts it on disk.
 */
import { dayColors, nightColors } from '../src';

/** Where the file goes, from this package's folder. */
export const BACKEND_TOKENS = '../../backend/app/assets/tokens.json';

export function backendTokens(): string {
  return `${JSON.stringify({ night: nightColors, day: dayColors }, null, 2)}\n`;
}
