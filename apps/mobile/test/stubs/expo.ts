// Stand-in for the 'expo' package in Node tests (see vitest.config.ts)
export class CodedError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
