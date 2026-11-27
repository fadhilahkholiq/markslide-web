/**
 * IndexedDB persistence wrapper (`idb`) for multi-deck documents and binary image assets,
 * with automatic graceful fallback to localStorage + in-memory asset map when IDB is unavailable.
 */

import { openDB } from 'idb';

const DB_NAME = 'markslide-db';
const DB_VERSION = 1;

const LS_DECKS_KEY = 'markslide:decks:v1';
const LS_ACTIVE_DECK_KEY = 'markslide:activeDeckId';

let dbPromise = null;
let usingFallback = false;

/** @type {Map<string, object>} */
const memoryAssets = new Map();

function readLocalStorageDecks() {
  try {
    const raw = localStorage.getItem(LS_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalStorageDecks(decks) {
  try {
    localStorage.setItem(LS_DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Ignore quota errors in restricted mode
  }
}

async function getDb() {
  if (usingFallback) return null;
  if (!('indexedDB' in globalThis)) {
    usingFallback = true;
    return null;
  }

  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('decks')) {
          const decksStore = db.createObjectStore('decks', { keyPath: 'id' });
          decksStore.createIndex('updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('assets')) {
          const assetsStore = db.createObjectStore('assets', { keyPath: 'id' });
          assetsStore.createIndex('deckId', 'deckId');
        }
      },
    }).catch(() => {
      usingFallback = true;
      return null;
    });
  }

  return dbPromise;
}

export function isUsingStorageFallback() {
  return usingFallback;
}

export function getActiveDeckId() {
  try {
    return localStorage.getItem(LS_ACTIVE_DECK_KEY);
  } catch {
    return null;
  }
}

export function setActiveDeckId(id) {
  try {
    if (id) localStorage.setItem(LS_ACTIVE_DECK_KEY, id);
    else localStorage.removeItem(LS_ACTIVE_DECK_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * List all saved DeckDocument records ordered by most recently updated.
 * @returns {Promise<Array<{ id: string, title: string, markdown: string, createdAt: number, updatedAt: number }>>}
 */
export async function listDecks() {
  const db = await getDb();
  if (!db) {
    return readLocalStorageDecks().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  const all = await db.getAll('decks');
  return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function getDeck(id) {
  if (!id) return null;
  const db = await getDb();
  if (!db) {
    return readLocalStorageDecks().find((d) => d.id === id) || null;
  }
  return (await db.get('decks', id)) || null;
}

export async function saveDeck(deck) {
  const now = Date.now();
  const record = {
    id: deck.id,
    title: deck.title || 'Untitled Presentation',
    markdown: String(deck.markdown ?? ''),
    createdAt: deck.createdAt || now,
    updatedAt: deck.updatedAt || now,
  };

  const db = await getDb();
  if (!db) {
    const decks = readLocalStorageDecks();
    const idx = decks.findIndex((d) => d.id === record.id);
    if (idx >= 0) decks[idx] = record;
    else decks.push(record);
    writeLocalStorageDecks(decks);
    return record;
  }

  await db.put('decks', record);
  return record;
}

export async function deleteDeck(id) {
  if (!id) return;
  const db = await getDb();
  if (!db) {
    const remaining = readLocalStorageDecks().filter((d) => d.id !== id);
    writeLocalStorageDecks(remaining);
    for (const [assetId, asset] of memoryAssets) {
      if (asset.deckId === id) memoryAssets.delete(assetId);
    }
    return;
  }

  const assets = await db.getAllFromIndex('assets', 'deckId', id);
  const tx = db.transaction(['decks', 'assets'], 'readwrite');
  await tx.objectStore('decks').delete(id);
  for (const asset of assets) {
    await tx.objectStore('assets').delete(asset.id);
  }
  await tx.done;
}

export async function saveAsset(asset) {
  const record = {
    id: asset.id,
    deckId: asset.deckId || 'default',
    name: asset.name || 'image',
    mimeType: asset.mimeType,
    size: asset.size || asset.blob?.size || 0,
    blob: asset.blob,
    createdAt: asset.createdAt || Date.now(),
  };

  const db = await getDb();
  if (!db) {
    memoryAssets.set(record.id, record);
    return record;
  }

  await db.put('assets', record);
  return record;
}

export async function getAsset(id) {
  if (!id) return null;
  const db = await getDb();
  if (!db) {
    return memoryAssets.get(id) || null;
  }
  return (await db.get('assets', id)) || null;
}

export async function deleteAsset(id) {
  if (!id) return;
  const db = await getDb();
  if (!db) {
    memoryAssets.delete(id);
    return;
  }
  await db.delete('assets', id);
}
