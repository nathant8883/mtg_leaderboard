/**
 * Typed Pod Pal API client.
 *
 * Everything under ./generated is produced by `npm run generate` from the
 * backend's OpenAPI schema — never edit it by hand. Apps call
 * configureApiClient() once at startup, then use the generated SDK functions
 * (or the TanStack Query options from "@podpal/api-client/query").
 */
import { client } from './generated/client.gen';

export * from './generated/sdk.gen';
export type * from './generated/types.gen';
export { client };

export interface ApiClientOptions {
  /** API origin: '' for same-origin web, e.g. 'https://podpal.app' for native */
  baseUrl: string;
  /** Current access token, or null when signed out */
  getAccessToken: () => string | null | Promise<string | null>;
  /**
   * Exchange the refresh token for a new access token. Resolve null when the
   * session is gone; reject on network errors. Concurrent calls should share
   * one request (the refresh token rotates on use).
   */
  refreshAccessToken: () => Promise<string | null>;
  /** Sent as X-App-Version / X-Platform (the API gates outdated native builds) */
  appVersion?: string;
  platform?: 'web' | 'ios' | 'android';
  /** Called when the API reports this build is too old (HTTP 426) */
  onUpgradeRequired?: () => void;
  fetch?: typeof fetch;
}

/**
 * Point the shared client at the API and wire auth: bearer token on every
 * request, and one refresh-and-retry when a request comes back 401.
 */
export function configureApiClient(options: ApiClientOptions): void {
  const baseFetch = options.fetch ?? globalThis.fetch.bind(globalThis);

  const send = async (request: Request, token: string | null): Promise<Response> => {
    const headers = new Headers(request.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.appVersion) headers.set('X-App-Version', options.appVersion);
    if (options.platform) headers.set('X-Platform', options.platform);
    return baseFetch(new Request(request, { headers }));
  };

  const authFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    // Keep an unsent copy: a request body can only be read once
    const retry = request.clone();
    let response = await send(request, await options.getAccessToken());

    if (response.status === 401) {
      let token: string | null = null;
      try {
        token = await options.refreshAccessToken();
      } catch {
        // Network trouble while refreshing: surface the original 401
      }
      if (token) {
        response = await send(retry, token);
      }
    }
    if (response.status === 426) {
      options.onUpgradeRequired?.();
    }
    return response;
  };

  client.setConfig({ baseUrl: options.baseUrl, fetch: authFetch });
}
