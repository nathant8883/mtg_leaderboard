/**
 * Message for a failed generated-client call. With `throwOnError` the client
 * throws the parsed JSON body: `{ detail: string }` for HTTPExceptions,
 * `{ detail: [{ msg }] }` for validation errors. Network failures throw a
 * TypeError instead.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'detail' in error) {
    const { detail } = error as { detail: unknown };
    if (typeof detail === 'string' && detail) return detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => (item && typeof item === 'object' ? (item as { msg?: unknown }).msg : undefined))
        .filter((msg): msg is string => typeof msg === 'string' && !!msg)
        // Pydantic prefixes validator errors with "Value error, "
        .map((msg) => msg.replace(/^Value error, /, ''));
      if (messages.length) return messages.join('\n');
    }
  }
  if (error instanceof TypeError) return 'Check your connection and try again.';
  return fallback;
}
