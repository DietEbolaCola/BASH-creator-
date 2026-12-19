export const UNLOCK_STORAGE_KEY = "bash-creator-unlock-v1";

export function shouldShowPasswordGate(input: { native: boolean; unlocked: boolean; gateEnabled: boolean }): boolean {
  return input.gateEnabled && !input.native && !input.unlocked;
}

export function readUnlocked(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(UNLOCK_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeUnlocked(storage: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(UNLOCK_STORAGE_KEY, "1");
  } catch {
    // Private mode can reject storage. The sheet still opens for this visit.
  }
}

export function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
