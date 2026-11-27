/**
 * Fast FNV-1a 32-bit string hash for incremental per-slide compilation caching.
 */

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * Compute an 8-character lowercase hex FNV-1a 32-bit hash for any string.
 * @param {string} input
 * @returns {string}
 */
export function fnv1a32(input) {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Compute the cache key for a single slide bound to a deck theme.
 * @param {string} rawMarkdown
 * @param {string} [theme='minimal-light']
 * @returns {string}
 */
export function hashSlide(rawMarkdown, theme = 'minimal-light') {
  return fnv1a32(`${theme}\0${rawMarkdown}`);
}
