/**
 * Stable identifier generation for document nodes.
 *
 * An id is opaque, URL-safe and assigned once: editing a node never changes it, because commands,
 * undo/redo and future persistence all address nodes by id. The generator prefixes the id with the
 * node kind (`txt_…`, `sld_…`) so logs and diffs stay readable.
 *
 * Tests pass explicit ids instead of calling the generator.
 */
export type IdFactory = (prefix?: string) => string;

interface CryptoLike {
  getRandomValues(array: Uint8Array): Uint8Array;
}

const RANDOM_BYTES = 8;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

const readRandomBytes = (): Uint8Array => {
  const bytes = new Uint8Array(RANDOM_BYTES);
  const cryptoLike = (globalThis as { crypto?: CryptoLike }).crypto;

  if (cryptoLike !== undefined) {
    return cryptoLike.getRandomValues(bytes);
  }

  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }

  return bytes;
};

const randomSuffix = (): string => {
  const bytes = readRandomBytes();
  let suffix = '';

  for (let index = 0; index < bytes.length; index += 1) {
    suffix += ALPHABET[(bytes[index] ?? 0) % ALPHABET.length];
  }

  return suffix;
};

/**
 * Creates an id factory. `clock` is injectable so a test (or a replaying session) can produce
 * deterministic ids; the default reads the wall clock.
 */
export const createIdFactory = (clock: () => number = Date.now): IdFactory => {
  let sequence = 0;

  return (prefix = 'id') => {
    const tick = clock().toString(36);
    const counter = sequence.toString(36);
    sequence += 1;

    return `${prefix}_${tick}_${counter}${randomSuffix()}`;
  };
};

/** The process-wide id generator used by the document factories. */
export const createId: IdFactory = createIdFactory();
