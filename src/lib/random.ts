/**
 * Cryptographically secure randomness helpers.
 * Falls back to Math.random only when the Web Crypto API is unavailable.
 */

export type RandomInt = (maxExclusive: number) => number;

const hasCrypto = (): boolean =>
  typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function';

/**
 * Unbiased integer in [0, maxExclusive) using rejection sampling over a 32-bit source.
 */
export const secureRandomInt: RandomInt = (maxExclusive) => {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`maxExclusive must be a positive integer, got ${maxExclusive}`);
  }
  if (maxExclusive === 1) return 0;
  if (!hasCrypto()) return Math.floor(Math.random() * maxExclusive);
  const range = 0x1_0000_0000; // 2^32
  const limit = range - (range % maxExclusive); // reject values >= limit to avoid modulo bias
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    const v = buf[0];
    if (v < limit) return v % maxExclusive;
  }
};

/** Uniform float in [0, 1). */
export const secureRandom = (): number => secureRandomInt(0x4000_0000) / 0x4000_0000;

/** Fisher–Yates (Durstenfeld) shuffle. Returns a new array; the input is not mutated. */
export function fisherYates<T>(items: readonly T[], rand: RandomInt = secureRandomInt): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

export const uid = (): string => {
  if (hasCrypto() && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${secureRandomInt(0x7fffffff).toString(36)}`;
};
