/**
 * Size math for images sent to the API as base64 JPEG data URIs.
 *
 * The profile endpoint rejects avatars whose decoded bytes exceed 2 MB. Pod
 * images travel URL-encoded in the PUT /pods/{id} query string, and uvicorn's
 * h11 parser rejects request heads over 16 KB, so they get a tiny budget.
 */

export const JPEG_DATA_URI_PREFIX = 'data:image/jpeg;base64,';

/** API limit on a custom avatar's decoded size */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
/** Avatars only ever render small; this keeps them light in every player list */
export const AVATAR_MAX_DIMENSION = 512;

/** Room left for the image in a 16 KB request head after the path and headers */
export const POD_IMAGE_MAX_URL_CHARS = 12_000;
export const POD_IMAGE_MAX_DIMENSION = 192;

/** Decoded size of a base64 string (ignores whitespace, accounts for padding) */
export function base64DecodedBytes(base64: string): number {
  const clean = base64.replace(/\s/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

/** Scale (width, height) down to fit inside a square of `max`, never up */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: max, height: max };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface EncodeAttempt {
  /** Longest side in pixels */
  maxDimension: number;
  /** JPEG quality, 0-1 */
  compress: number;
}

const QUALITIES = [0.8, 0.65, 0.5, 0.35];
const SHRINK_STEPS = [1, 0.75, 0.5, 0.25];

/**
 * Encode attempts from best to smallest: each size is tried at falling JPEG
 * quality before the image is shrunk further.
 */
export function encodeAttempts(maxDimension: number): EncodeAttempt[] {
  const dims = [...new Set(SHRINK_STEPS.map((s) => Math.max(64, Math.round(maxDimension * s))))];
  return dims.flatMap((dim) => QUALITIES.map((compress) => ({ maxDimension: dim, compress })));
}

export type DataUriBudget = (dataUri: string) => boolean;

/** Avatar rule: the API decodes the data URI and caps it at 2 MB */
export const avatarBudget: DataUriBudget = (dataUri) =>
  base64DecodedBytes(dataUri.slice(dataUri.indexOf(',') + 1)) <= AVATAR_MAX_BYTES;

/** Pod image rule: the URL-encoded query value must fit the request head */
export const podImageBudget: DataUriBudget = (dataUri) =>
  encodeURIComponent(dataUri).length <= POD_IMAGE_MAX_URL_CHARS;

/** Encode with each attempt in turn; return the first JPEG data URI within budget */
export async function encodeWithinBudget(
  attempts: EncodeAttempt[],
  fits: DataUriBudget,
  encode: (attempt: EncodeAttempt) => Promise<string>,
): Promise<string | null> {
  for (const attempt of attempts) {
    const base64 = await encode(attempt);
    if (!base64) continue;
    const dataUri = JPEG_DATA_URI_PREFIX + base64;
    if (fits(dataUri)) return dataUri;
  }
  return null;
}
