import { APP_VERSION } from "../version";
import {
  CONTACT_CATEGORIES,
  CONTACT_COMMENT_LIMIT,
  CONTACT_MAILTO_LIMIT,
  CONTACT_RECIPIENT_ADDRESS,
  CONTACT_RECIPIENT_LABEL,
  CONTACT_TRIM_NOTE,
  type ContactCategory,
} from "./config";

export type ContactDraft = {
  name: string;
  category: ContactCategory | "";
  comment: string;
};

export type ContactMeta = {
  version?: string;
  scheme: string;
  theme: string;
  userAgent: string;
  screen: string;
};

export function emptyContactDraft(): ContactDraft {
  return { name: "", category: "", comment: "" };
}

export function canSendContact(comment: string): boolean {
  return comment.trim().length > 0;
}

export function isContactCategory(value: string): value is ContactCategory {
  return (CONTACT_CATEGORIES as readonly string[]).includes(value);
}

export function trimContactComment(comment: string, limit = CONTACT_COMMENT_LIMIT): { text: string; trimmed: boolean } {
  const text = comment.replace(/\s+$/g, "");
  if (text.length <= limit) return { text, trimmed: false };
  return { text: `${text.slice(0, limit).trimEnd()}\n\n${CONTACT_TRIM_NOTE}`, trimmed: true };
}

export function contactSubject(category: ContactCategory | ""): string {
  const label = category || "Other";
  return `[${CONTACT_RECIPIENT_LABEL}] ${label}: BASH Creator feedback`;
}

export function contactBody(draft: ContactDraft, meta: ContactMeta): string {
  const { text } = trimContactComment(draft.comment.trim());
  const lines = [text];
  const name = draft.name.trim();
  if (name) lines.push("", `Name: ${name}`);
  lines.push(
    "",
    "---",
    `BASH Creator ${meta.version ?? APP_VERSION}`,
    `Theme: ${meta.scheme} / ${meta.theme}`,
    meta.userAgent,
    `Screen: ${meta.screen}`,
  );
  return lines.join("\n");
}

export function buildContactMailto(draft: ContactDraft, meta: ContactMeta): string {
  const subject = contactSubject(draft.category);
  let body = contactBody(draft, meta);
  let href = encodeMailto(subject, body);
  if (href.length <= CONTACT_MAILTO_LIMIT) return href;

  const overflow = href.length - CONTACT_MAILTO_LIMIT;
  const tighter = Math.max(200, draft.comment.trim().length - overflow - CONTACT_TRIM_NOTE.length - 8);
  body = contactBody({ ...draft, comment: trimContactComment(draft.comment.trim(), tighter).text }, meta);
  href = encodeMailto(subject, body);
  return href;
}

function encodeMailto(subject: string, body: string): string {
  return `mailto:${CONTACT_RECIPIENT_ADDRESS}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
