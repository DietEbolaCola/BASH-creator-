import { useEffect, useState } from "react";
import { CONTACT_CATEGORIES, CONTACT_RECIPIENT_ADDRESS, CONTACT_RECIPIENT_LABEL } from "../contact/config";
import { browserDraftStorage, readContactDraft, writeContactDraft } from "../contact/draft";
import { buildContactMailto, canSendContact, type ContactDraft } from "../contact/mailto";
import { ThemeButton } from "./bits";
import { go } from "./router";
import { useTheme } from "./theme";

export function ContactScreen() {
  const { theme, scheme } = useTheme();
  const [draft, setDraft] = useState<ContactDraft>(() => readContactDraft(browserDraftStorage()));
  const [copyStatus, setCopyStatus] = useState("");
  const ready = canSendContact(draft.comment);

  useEffect(() => {
    writeContactDraft(browserDraftStorage(), draft);
  }, [draft]);

  const patch = (partial: Partial<ContactDraft>) => setDraft((current) => ({ ...current, ...partial }));

  const send = () => {
    if (!ready) return;
    const href = buildContactMailto(draft, {
      scheme,
      theme,
      userAgent: navigator.userAgent,
      screen: `${window.screen.width}x${window.screen.height}`,
    });
    const link = document.createElement("a");
    link.href = href;
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_RECIPIENT_ADDRESS);
      setCopyStatus(`Copied ${CONTACT_RECIPIENT_LABEL}'s address.`);
    } catch {
      setCopyStatus(`Copy failed. Use ${CONTACT_RECIPIENT_LABEL}'s address from this device's mail app.`);
    }
  };

  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => go("/settings")}>
          Settings
        </button>
        <div className="brand">
          <span className="kicker">Feedback</span>
          <h1 className="top-title">Contact {CONTACT_RECIPIENT_LABEL}</h1>
        </div>
        <ThemeButton />
      </header>
      <main className="main stack">
        <p className="muted">
          Your message opens in your email app addressed to {CONTACT_RECIPIENT_LABEL}. Tap Send there.
        </p>
        <label className="field">
          Name (optional)
          <input
            type="text"
            value={draft.name}
            autoComplete="name"
            onChange={(event) => patch({ name: event.target.value })}
          />
        </label>
        <div className="stack" role="group" aria-label="Category">
          <p className="field-label">Category (optional)</p>
          <div className="contact-categories">
            {CONTACT_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                className="choice contact-choice"
                aria-pressed={draft.category === category}
                onClick={() => patch({ category: draft.category === category ? "" : category })}
              >
                <strong>{category}</strong>
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          Comment
          <textarea
            value={draft.comment}
            rows={7}
            placeholder="What should we know?"
            onChange={(event) => patch({ comment: event.target.value })}
          />
        </label>
        <button type="button" className="primary" disabled={!ready} onClick={send}>
          Send
        </button>
        <button type="button" className="ghost" onClick={() => void copyAddress()}>
          Copy {CONTACT_RECIPIENT_LABEL}'s address
        </button>
        {copyStatus ? <p className="small">{copyStatus}</p> : null}
        <p className="small muted">The email includes the app version, theme, and screen size. It does not include character sheets.</p>
      </main>
    </div>
  );
}
