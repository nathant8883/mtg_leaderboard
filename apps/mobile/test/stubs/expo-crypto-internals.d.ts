// Types for the vitest aliases in vitest.config.ts
declare module 'expo-crypto-web' {
  const ExpoCryptoWeb: {
    digestStringAsync(algorithm: string, data: string, options: { encoding: string }): Promise<string>;
  };
  export default ExpoCryptoWeb;
}

declare module 'expo-crypto-types' {
  export { CryptoDigestAlgorithm, CryptoEncoding } from 'expo-crypto';
}
