import { describe, expect, it } from 'vitest';

import {
  AVATAR_MAX_BYTES,
  avatarBudget,
  base64DecodedBytes,
  encodeAttempts,
  encodeWithinBudget,
  fitWithin,
  JPEG_DATA_URI_PREFIX,
  podImageBudget,
  POD_IMAGE_MAX_BYTES,
} from '@/features/manage/imageEncoding';

const b64 = (bytes: number) => Buffer.alloc(bytes, 7).toString('base64');

describe('base64DecodedBytes', () => {
  it('matches Buffer for every padding case', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 1000, 1001, 1002]) {
      expect(base64DecodedBytes(b64(n))).toBe(n);
    }
  });

  it('ignores whitespace', () => {
    expect(base64DecodedBytes(`${b64(30).slice(0, 20)}\n${b64(30).slice(20)}`)).toBe(30);
  });
});

describe('fitWithin', () => {
  it('scales the longest side down to the max, keeping the ratio', () => {
    expect(fitWithin(4000, 3000, 512)).toEqual({ width: 512, height: 384 });
    expect(fitWithin(1000, 2000, 512)).toEqual({ width: 256, height: 512 });
  });

  it('never scales up', () => {
    expect(fitWithin(300, 200, 512)).toEqual({ width: 300, height: 200 });
  });

  it('falls back to a square for unknown sizes', () => {
    expect(fitWithin(0, 0, 256)).toEqual({ width: 256, height: 256 });
  });
});

describe('encodeAttempts', () => {
  it('tries falling quality at each size before shrinking', () => {
    const attempts = encodeAttempts(512);
    expect(attempts[0]).toEqual({ maxDimension: 512, compress: 0.8 });
    expect(attempts[1]).toEqual({ maxDimension: 512, compress: 0.65 });
    expect(attempts.at(-1)).toEqual({ maxDimension: 128, compress: 0.35 });
    const dims = attempts.map((a) => a.maxDimension);
    expect(dims).toEqual([...dims].sort((a, b) => b - a));
  });

  it('never goes below 64px', () => {
    expect(Math.min(...encodeAttempts(100).map((a) => a.maxDimension))).toBe(64);
  });
});

describe('budgets', () => {
  it('avatar: decoded bytes at most 2 MB, as the API checks', () => {
    expect(avatarBudget(JPEG_DATA_URI_PREFIX + b64(AVATAR_MAX_BYTES))).toBe(true);
    expect(avatarBudget(JPEG_DATA_URI_PREFIX + b64(AVATAR_MAX_BYTES + 1))).toBe(false);
  });

  it('pod image: decoded bytes at most 2 MB, as the API checks', () => {
    expect(podImageBudget(JPEG_DATA_URI_PREFIX + b64(POD_IMAGE_MAX_BYTES))).toBe(true);
    expect(podImageBudget(JPEG_DATA_URI_PREFIX + b64(POD_IMAGE_MAX_BYTES + 1))).toBe(false);
  });
});

describe('encodeWithinBudget', () => {
  it('returns the first encoding that fits, as a JPEG data URI', async () => {
    const sizes = [5000, 3000, 1000];
    const tried: number[] = [];
    const result = await encodeWithinBudget(
      encodeAttempts(512),
      (uri) => base64DecodedBytes(uri.slice(uri.indexOf(',') + 1)) <= 2000,
      async () => {
        const size = sizes[tried.length];
        tried.push(size);
        return b64(size);
      },
    );
    expect(tried).toEqual([5000, 3000, 1000]);
    expect(result).toBe(JPEG_DATA_URI_PREFIX + b64(1000));
  });

  it('returns null when nothing fits', async () => {
    const result = await encodeWithinBudget(encodeAttempts(128), () => false, async () => b64(10));
    expect(result).toBeNull();
  });
});
