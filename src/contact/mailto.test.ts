import { describe, expect, it } from "vitest";
import { CONTACT_COMMENT_LIMIT, CONTACT_RECIPIENT_ADDRESS, CONTACT_TRIM_NOTE } from "./config";
import { readContactDraft, writeContactDraft } from "./draft";
import { buildContactMailto, canSendContact, contactBody, contactSubject, trimContactComment } from "./mailto";

const meta = {
  version: "0.1.12",
  scheme: "default",
  theme: "dark",
  userAgent: "TestBrowser/1.0",
  screen: "390x844",
};

describe("contact mailto builder", () => {
  it("encodes subject and body, including reserved characters", () => {
    const href = buildContactMailto(
      { name: "Table & Co", category: "Bug", comment: "Line 1\nNeed 50% more room?" },
      meta,
    );
    expect(href.startsWith(`mailto:${CONTACT_RECIPIENT_ADDRESS}?`)).toBe(true);
    expect(href).toContain(`subject=${encodeURIComponent("[Jugal HR] Bug: BASH Creator feedback")}`);
    expect(href).toContain(encodeURIComponent("Line 1\nNeed 50% more room?"));
    expect(href).toContain(encodeURIComponent("Name: Table & Co"));
    expect(href).not.toContain("Need 50% more room?");
    expect(decodeURIComponent(href.split("&body=")[1] ?? "")).toContain("BASH Creator 0.1.12");
    expect(decodeURIComponent(href.split("&body=")[1] ?? "")).toContain("Theme: default / dark");
    expect(decodeURIComponent(href.split("&body=")[1] ?? "")).toContain("Screen: 390x844");
  });

  it("trims a long comment and notes the cut", () => {
    const comment = `Need a fix. ${"x".repeat(CONTACT_COMMENT_LIMIT + 40)}`;
    const trimmed = trimContactComment(comment);
    expect(trimmed.trimmed).toBe(true);
    expect(trimmed.text.startsWith("Need a fix.")).toBe(true);
    expect(trimmed.text.endsWith(CONTACT_TRIM_NOTE)).toBe(true);
    expect(trimmed.text.length).toBeLessThan(comment.length);
    const body = contactBody({ name: "", category: "Suggestion", comment }, meta);
    expect(body).toContain(CONTACT_TRIM_NOTE);
    expect(body).not.toContain("character");
  });

  it("uses Other when no category is chosen", () => {
    expect(contactSubject("")).toBe("[Jugal HR] Other: BASH Creator feedback");
  });
});

describe("contact send guard", () => {
  it("disables Send while the comment is empty", () => {
    expect(canSendContact("")).toBe(false);
    expect(canSendContact("   \n")).toBe(false);
    expect(canSendContact("The Checks jump missed Skills.")).toBe(true);
  });
});

describe("contact draft", () => {
  it("keeps the draft text for the session", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    writeContactDraft(storage, { name: "Pat", category: "Other", comment: "Keep this note." });
    expect(readContactDraft(storage)).toEqual({ name: "Pat", category: "Other", comment: "Keep this note." });
  });
});
