import { coerceCharacter } from "../import/coerce";
import type { Character } from "../model/character";

function hydrate(value: unknown): Character | null {
  return coerceCharacter(value);
}

const DB_NAME = "bash-creator";
const STORE = "characters";
const FALLBACK_KEY = "bash-creator-characters-v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function fallbackRead(): Character[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const character = hydrate(item);
      return character ? [character] : [];
    });
  } catch {
    return [];
  }
}

function fallbackWrite(characters: Character[]) {
  localStorage.setItem(FALLBACK_KEY, JSON.stringify(characters));
}

let useFallback = false;

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = run(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listCharacters(): Promise<Character[]> {
  if (useFallback) return fallbackRead().sort(byUpdated);
  try {
    const all = await withStore<unknown[]>("readonly", (store) => store.getAll());
    return all.flatMap((item) => {
      const character = hydrate(item);
      return character ? [character] : [];
    }).sort(byUpdated);
  } catch {
    useFallback = true;
    return fallbackRead().sort(byUpdated);
  }
}

export async function getCharacter(id: string): Promise<Character | null> {
  const all = await listCharacters();
  return all.find((character) => character.id === id) ?? null;
}

export async function saveCharacter(character: Character): Promise<void> {
  if (useFallback) {
    const all = fallbackRead().filter((item) => item.id !== character.id);
    all.push(character);
    fallbackWrite(all);
    return;
  }
  try {
    await withStore("readwrite", (store) => store.put(character));
  } catch {
    useFallback = true;
    const all = fallbackRead().filter((item) => item.id !== character.id);
    all.push(character);
    fallbackWrite(all);
  }
}

export async function deleteCharacter(id: string): Promise<void> {
  if (useFallback) {
    fallbackWrite(fallbackRead().filter((item) => item.id !== id));
    return;
  }
  try {
    await withStore("readwrite", (store) => store.delete(id));
  } catch {
    useFallback = true;
    fallbackWrite(fallbackRead().filter((item) => item.id !== id));
  }
}

function byUpdated(a: Character, b: Character): number {
  return b.updatedAt.localeCompare(a.updatedAt);
}
