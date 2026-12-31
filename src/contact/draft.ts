import { CONTACT_DRAFT_KEY } from "./config";
import { emptyContactDraft, isContactCategory, type ContactDraft } from "./mailto";

export type DraftStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function readContactDraft(storage: DraftStorage | null | undefined): ContactDraft {
  if (!storage) return emptyContactDraft();
  try {
    const raw = storage.getItem(CONTACT_DRAFT_KEY);
    if (!raw) return emptyContactDraft();
    const parsed = JSON.parse(raw) as Partial<ContactDraft>;
    return {
      name: typeof parsed.name === "string" ? parsed.name : "",
      category: typeof parsed.category === "string" && isContactCategory(parsed.category) ? parsed.category : "",
      comment: typeof parsed.comment === "string" ? parsed.comment : "",
    };
  } catch {
    return emptyContactDraft();
  }
}

export function writeContactDraft(storage: DraftStorage | null | undefined, draft: ContactDraft) {
  if (!storage) return;
  try {
    storage.setItem(CONTACT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* private mode can block sessionStorage */
  }
}

export function browserDraftStorage(): DraftStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
