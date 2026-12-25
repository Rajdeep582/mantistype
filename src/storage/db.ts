import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import type { RollingKeyMatrix, SessionResult } from '../types.ts';
import { createEmptyMatrix } from '../workers/analyticsCore.ts';

interface KeyflowDbSchema extends DBSchema {
  sessions: {
    key: string;
    value: SessionResult;
    indexes: { 'by-completedAt': number };
  };
  meta: {
    key: string;
    value: RollingKeyMatrix;
  };
}

const DB_NAME = 'keyflow-db';
const DB_VERSION = 1;
const MATRIX_KEY = 'rolling-matrix';

let dbPromise: Promise<IDBPDatabase<KeyflowDbSchema> | null> | null = null;
let memorySessions: SessionResult[] = [];
let memoryMatrix: RollingKeyMatrix = createEmptyMatrix();

async function getDb(): Promise<IDBPDatabase<KeyflowDbSchema> | null> {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<KeyflowDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sessions')) {
          const store = db.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('by-completedAt', 'completedAt');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    }).catch(() => null);
  }
  return dbPromise;
}

export async function saveSession(result: SessionResult): Promise<void> {
  memorySessions = [result, ...memorySessions.filter((s) => s.id !== result.id)].slice(0, 500);
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('sessions', result);
  } catch {
    /* graceful memory fallback */
  }
}

export async function getAllSessions(limit = 200): Promise<SessionResult[]> {
  const db = await getDb();
  if (!db) return memorySessions.slice(0, limit);
  try {
    const all = await db.getAllFromIndex('sessions', 'by-completedAt');
    return all.reverse().slice(0, limit);
  } catch {
    return memorySessions.slice(0, limit);
  }
}

export async function loadRollingMatrix(): Promise<RollingKeyMatrix> {
  const db = await getDb();
  if (!db) return memoryMatrix;
  try {
    const stored = await db.get('meta', MATRIX_KEY);
    if (stored) {
      memoryMatrix = stored;
      return stored;
    }
    return createEmptyMatrix();
  } catch {
    return memoryMatrix;
  }
}

export async function saveRollingMatrix(matrix: RollingKeyMatrix): Promise<void> {
  memoryMatrix = matrix;
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('meta', matrix, MATRIX_KEY);
  } catch {
    /* ignore */
  }
}

export async function replaceAllData(
  sessions: readonly SessionResult[],
  matrix: RollingKeyMatrix,
): Promise<void> {
  memorySessions = sessions.slice();
  memoryMatrix = matrix;
  const db = await getDb();
  if (!db) return;
  try {
    const tx = db.transaction(['sessions', 'meta'], 'readwrite');
    await tx.objectStore('sessions').clear();
    for (const s of sessions) {
      await tx.objectStore('sessions').put(s);
    }
    await tx.objectStore('meta').put(matrix, MATRIX_KEY);
    await tx.done;
  } catch {
    /* ignore */
  }
}

export async function clearAllStats(): Promise<void> {
  memorySessions = [];
  memoryMatrix = createEmptyMatrix();
  const db = await getDb();
  if (!db) return;
  try {
    const tx = db.transaction(['sessions', 'meta'], 'readwrite');
    await tx.objectStore('sessions').clear();
    await tx.objectStore('meta').clear();
    await tx.done;
  } catch {
    /* ignore */
  }
}
