/**
 * Maps virtual `markslide-asset://<uuid>` URIs to IndexedDB binary blobs,
 * ObjectURLs for live rendering (with lifecycle revocation), and Base64 Data URIs for exports.
 */

import DOMPurify from 'dompurify';
import { getAsset, saveAsset } from './db.js';

export const ASSET_URI_PREFIX = 'markslide-asset://';
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB soft warning threshold

export const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

/** @type {Map<string, string>} assetId -> ObjectURL */
const objectUrlCache = new Map();

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function extractAssetId(uri) {
  if (typeof uri !== 'string' || !uri.startsWith(ASSET_URI_PREFIX)) return null;
  const id = uri.slice(ASSET_URI_PREFIX.length).trim();
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

/**
 * Validate, optionally sanitize (SVG), and persist an image File/Blob into IndexedDB.
 * @param {File | Blob} file
 * @param {string} deckId
 * @returns {Promise<{ uri: string, id: string, size: number, exceedsSizeWarning: boolean }>}
 */
export async function storeImageAsset(file, deckId) {
  if (!file || !SUPPORTED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error(
      `Unsupported image type "${file?.type || 'unknown'}". Supported: PNG, JPEG, WebP, GIF, SVG.`
    );
  }

  let blobToStore = file;

  // Sanitize SVG uploads strictly before persisting
  if (file.type === 'image/svg+xml') {
    const rawSvg = await file.text();
    const cleanSvg = DOMPurify.sanitize(rawSvg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['script', 'foreignObject'],
    });
    blobToStore = new Blob([cleanSvg], { type: 'image/svg+xml' });
  }

  const id = generateId();
  const exceedsSizeWarning = blobToStore.size > MAX_IMAGE_SIZE_BYTES;

  await saveAsset({
    id,
    deckId,
    name: file.name || `pasted-image.${file.type.split('/')[1] || 'png'}`,
    mimeType: blobToStore.type || file.type,
    size: blobToStore.size,
    blob: blobToStore,
  });

  return {
    id,
    uri: `${ASSET_URI_PREFIX}${id}`,
    size: blobToStore.size,
    exceedsSizeWarning,
  };
}

/**
 * Resolve a `markslide-asset://<id>` URI to a cached ObjectURL for live DOM rendering.
 * @param {string} uri
 * @returns {Promise<string | null>}
 */
export async function resolveAssetToObjectUrl(uri) {
  const id = extractAssetId(uri);
  if (!id) return null;

  if (objectUrlCache.has(id)) {
    return objectUrlCache.get(id);
  }

  const record = await getAsset(id);
  if (!record?.blob) return null;

  const url = URL.createObjectURL(record.blob);
  objectUrlCache.set(id, url);
  return url;
}

/**
 * Resolve all `markslide-asset://` image references inside a rendered slide container.
 * @param {HTMLElement} rootEl
 * @returns {Promise<void>}
 */
export async function resolveAssetUrlsInElement(rootEl) {
  if (!rootEl) return;

  const images = rootEl.querySelectorAll('img');
  const tasks = [];

  for (const img of images) {
    const rawSrc = img.dataset.markslideAsset || img.getAttribute('src') || '';
    if (!rawSrc.startsWith(ASSET_URI_PREFIX)) continue;

    img.dataset.markslideAsset = rawSrc;
    tasks.push(
      resolveAssetToObjectUrl(rawSrc).then((url) => {
        if (url) {
          img.src = url;
        } else {
          img.alt = img.alt || 'Missing local asset';
        }
      })
    );
  }

  await Promise.all(tasks);
}

/**
 * Convert a `markslide-asset://<id>` URI to a Base64 Data URI for standalone HTML/PDF export.
 * @param {string} uri
 * @returns {Promise<string | null>}
 */
export async function resolveAssetToBase64(uri) {
  const id = extractAssetId(uri);
  if (!id) return null;

  const record = await getAsset(id);
  if (!record?.blob) return null;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => reject(reader.error || new Error('Failed to read asset blob'));
    reader.readAsDataURL(record.blob);
  });
}

export function revokeAssetUrl(uriOrId) {
  const id = extractAssetId(uriOrId) || uriOrId;
  const existing = objectUrlCache.get(id);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(id);
  }
}

export function revokeAllAssetUrls() {
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
}
