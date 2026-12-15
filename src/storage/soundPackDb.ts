import {
  ABS_MAX_MIDI,
  ABS_MIN_MIDI,
  BundledSoundPackManifestEntry,
  CustomSoundPackRecord,
  NON_PIANO_TIMBRES,
  SoundPackMeta,
  TIMBRES,
  TimbreId,
} from '../types/psychophysics';

const DB_NAME = 'chromalab_soundpacks_v1';
const DB_VERSION = 1;
const STORE_NAME = 'packs';

// =========================================================================
// IN-MEMORY SOUND PACK METADATA REGISTRY (SYNC ACCESS FOR TELEMETRY & QUEUES)
// =========================================================================

const dynamicPackRegistry = new Map<string, SoundPackMeta>();

export function registerSoundPackMeta(meta: SoundPackMeta): void {
  dynamicPackRegistry.set(meta.id, meta);
}

export function unregisterSoundPackMeta(id: string): void {
  dynamicPackRegistry.delete(id);
}

export function clearDynamicSoundPackRegistry(source?: 'bundled' | 'custom'): void {
  if (!source) {
    dynamicPackRegistry.clear();
    return;
  }
  for (const [id, meta] of dynamicPackRegistry.entries()) {
    if (meta.source === source) {
      dynamicPackRegistry.delete(id);
    }
  }
}

export function getBuiltinSoundPackMetas(): SoundPackMeta[] {
  return TIMBRES.map((t) => ({
    id: t.id,
    label: t.label,
    shortLabel: t.shortLabel,
    isPianoLike: t.isPianoLike,
    source: 'builtin' as const,
    description: t.description,
  }));
}

export function getAllSoundPackMetas(): SoundPackMeta[] {
  return [...getBuiltinSoundPackMetas(), ...Array.from(dynamicPackRegistry.values())];
}

export function getSoundPackMeta(id: TimbreId): SoundPackMeta | undefined {
  const builtin = TIMBRES.find((t) => t.id === id);
  if (builtin) {
    return {
      id: builtin.id,
      label: builtin.label,
      shortLabel: builtin.shortLabel,
      isPianoLike: builtin.isPianoLike,
      source: 'builtin',
      description: builtin.description,
    };
  }
  return dynamicPackRegistry.get(id);
}

export function isPackNonPiano(id: TimbreId): boolean {
  const builtin = TIMBRES.find((t) => t.id === id);
  if (builtin) {
    return (NON_PIANO_TIMBRES as readonly string[]).includes(builtin.id);
  }
  const dyn = dynamicPackRegistry.get(id);
  if (dyn) return !dyn.isPianoLike;
  // Unknown historical custom pack defaults to non-piano unless clearly named piano
  return !id.toLowerCase().includes('piano');
}

// =========================================================================
// FILENAME -> MIDI ROOT PITCH AUTO-DETECTION
// =========================================================================

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'C#': 1,
  CS: 1,
  DB: 1,
  D: 2,
  'D#': 3,
  DS: 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  FS: 6,
  GB: 6,
  G: 7,
  'G#': 8,
  GS: 8,
  AB: 8,
  A: 9,
  'A#': 10,
  AS: 10,
  BB: 10,
  B: 11,
  CB: 11,
};

/**
 * Parses a MIDI note number (e.g. "60") or note label (e.g. "F#3", "Eb5", "Cs4")
 * from a manifest key or uploaded audio filename.
 */
export function parseNoteOrMidiKey(raw: string): number | null {
  const trimmed = raw.trim();
  if (/^\d{2,3}$/.test(trimmed)) {
    const n = Number(trimmed);
    if (n >= 21 && n <= 108) return n;
  }

  const upper = trimmed.toUpperCase();
  const exact = upper.match(/^([A-G](?:#|B|S)?)(-?\d)$/);
  if (exact) {
    const semi = NOTE_TO_SEMITONE[exact[1]];
    const oct = Number(exact[2]);
    if (semi !== undefined && Number.isFinite(oct)) {
      const midi = (oct + 1) * 12 + semi;
      if (midi >= 21 && midi <= 108) return midi;
    }
  }
  return null;
}

export function detectMidiFromFilename(filename: string): number | null {
  // Remove extension
  const base = filename.replace(/\.[^/.]+$/, '');

  // 1. Look for explicit note tokens like C4, F#3, Fs3, Eb5, Bb3 separated by boundaries/underscores/hyphens
  const noteMatches = base.match(
    /(?:^|[^A-Za-z])([A-Ga-g](?:#|b|s|S)?)(-?[0-8])(?:$|[^0-9A-Za-z])/
  );
  if (noteMatches) {
    const rawNote = noteMatches[1];
    const normalizedKey =
      rawNote.length === 2
        ? rawNote[0].toUpperCase() + (rawNote[1] === '#' ? '#' : rawNote[1].toUpperCase())
        : rawNote.toUpperCase();
    const semi = NOTE_TO_SEMITONE[normalizedKey];
    const oct = Number(noteMatches[2]);
    if (semi !== undefined && Number.isFinite(oct)) {
      const midi = (oct + 1) * 12 + semi;
      if (midi >= ABS_MIN_MIDI && midi <= ABS_MAX_MIDI) return midi;
      if (midi >= 21 && midi <= 108) return midi;
    }
  }

  // 2. Look for standalone 2-3 digit MIDI numbers (e.g., piano_60.wav, 069_violin.mp3)
  const numMatches = base.match(/(?:^|[^0-9])0?(\d{2,3})(?:$|[^0-9])/g);
  if (numMatches) {
    for (const token of numMatches) {
      const digits = token.replace(/[^0-9]/g, '');
      const n = Number(digits);
      if (n >= 21 && n <= 108) return n;
    }
  }

  return null;
}

// =========================================================================
// BUNDLED SOUND PACKS MANIFEST LOADER (`public/soundpacks/manifest.json`)
// =========================================================================

export async function loadBundledSoundPacksManifest(): Promise<
  BundledSoundPackManifestEntry[]
> {
  try {
    const res = await fetch('/soundpacks/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return [];

    const valid: BundledSoundPackManifestEntry[] = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id.trim() : '';
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      const samples =
        rec.samples && typeof rec.samples === 'object' && !Array.isArray(rec.samples)
          ? (rec.samples as Record<string, string>)
          : null;
      if (!id || !name || !samples || Object.keys(samples).length === 0) continue;

      // Reject path traversal in pack id or sample filenames
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) continue;
      const safeSamples: Record<string, string> = {};
      for (const [key, val] of Object.entries(samples)) {
        if (typeof val !== 'string') continue;
        const cleanVal = val.trim();
        if (!cleanVal || cleanVal.includes('..') || cleanVal.startsWith('/')) continue;
        safeSamples[key] = cleanVal;
      }
      if (Object.keys(safeSamples).length === 0) continue;

      valid.push({
        id,
        name,
        isPianoLike: Boolean(rec.isPianoLike),
        description:
          typeof rec.description === 'string' ? rec.description.trim() : undefined,
        samples: safeSamples,
      });
    }

    return valid;
  } catch {
    return [];
  }
}

// =========================================================================
// INDEXEDDB PERSISTENCE (`chromalab_soundpacks_v1`)
// =========================================================================

function openSoundPackDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Failed to open IndexedDB soundpacks store.'));
  });
}

export async function getAllCustomSoundPacks(): Promise<CustomSoundPackRecord[]> {
  try {
    const db = await openSoundPackDb();
    return await new Promise<CustomSoundPackRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result = (req.result as CustomSoundPackRecord[]) ?? [];
        resolve(result.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso)));
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveCustomSoundPack(pack: CustomSoundPackRecord): Promise<void> {
  const db = await openSoundPackDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(pack);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save custom sound pack to IndexedDB.'));
    };
  });
}

export async function updateCustomSoundPackMeta(
  id: string,
  patch: { name?: string; isPianoLike?: boolean }
): Promise<CustomSoundPackRecord | null> {
  const db = await openSoundPackDb();
  return await new Promise<CustomSoundPackRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as CustomSoundPackRecord | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const updated: CustomSoundPackRecord = {
        ...existing,
        name: patch.name !== undefined ? patch.name : existing.name,
        isPianoLike:
          patch.isPianoLike !== undefined ? patch.isPianoLike : existing.isPianoLike,
      };
      store.put(updated);
      tx.oncomplete = () => {
        db.close();
        resolve(updated);
      };
    };
    getReq.onerror = () => {
      db.close();
      reject(getReq.error);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteCustomSoundPack(id: string): Promise<void> {
  const db = await openSoundPackDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete custom sound pack from IndexedDB.'));
    };
  });
}

export function generateCustomPackId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const rand = Math.random().toString(36).slice(2, 7);
  return `custom_${slug || 'pack'}_${rand}`;
}
