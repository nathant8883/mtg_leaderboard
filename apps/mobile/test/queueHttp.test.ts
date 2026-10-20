import { classifyHttpError } from '@podpal/core';
import { describe, expect, it } from 'vitest';

import { createQueueHttp, unwrap, type ClientResult } from '@/features/tracker/queue/queueHttp';

const ok = <T>(data: T, status = 200): Promise<ClientResult<T>> =>
  Promise.resolve({ data, response: { status, statusText: 'OK' } });
const fail = (status: number, error?: unknown): Promise<ClientResult<never>> =>
  Promise.resolve({ error, response: { status, statusText: `Status ${status}` } });
const offline = (): Promise<ClientResult<never>> => Promise.resolve({ error: new TypeError('Network request failed') });

async function classified(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    return classifyHttpError(error);
  }
  throw new Error('expected a rejection');
}

describe('unwrap', () => {
  it('returns data on 2xx', async () => {
    expect(await unwrap(ok({ id: 'x' }, 201))).toEqual({ id: 'x' });
  });

  it('throws an HTTP error core classifies by status and detail', async () => {
    expect(await classified(unwrap(fail(400, { detail: 'Bad pair' })))).toEqual({ code: 400, message: 'Bad pair' });
    expect(await classified(unwrap(fail(503)))).toEqual({ code: 503, message: 'Status 503' });
  });

  it('stringifies structured validation details', async () => {
    const result = await classified(unwrap(fail(422, { detail: [{ msg: 'field required' }] })));
    expect(result.code).toBe(422);
    expect(result.message).toContain('field required');
  });

  it("treats a missing response or a thrown fetch as 'network'", async () => {
    expect((await classified(unwrap(offline()))).code).toBe('network');
    expect((await classified(unwrap(Promise.reject(new TypeError('fail'))))).code).toBe('network');
  });
});

describe('createQueueHttp', () => {
  const api = (status: number) => ({
    createMatch: () => ok({ id: 'server-1' }, 201),
    getPlayer: () => (status === 200 ? ok({}) : fail(status)),
    getDeck: () => (status === 200 ? ok({}) : fail(status)),
  });

  it('returns the created id', async () => {
    expect(await createQueueHttp(api(200)).createMatch({} as never)).toEqual({ id: 'server-1' });
  });

  it('resolves false only on 404 and rethrows other failures', async () => {
    expect(await createQueueHttp(api(200)).playerExists('p')).toBe(true);
    expect(await createQueueHttp(api(404)).deckExists('d')).toBe(false);
    await expect(createQueueHttp(api(500)).playerExists('p')).rejects.toMatchObject({ response: { status: 500 } });
  });
});
