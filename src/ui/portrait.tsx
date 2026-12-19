import { useState } from "react";
import { now, type Character } from "../model/character";
import { portraitSrc } from "../model/play";
import { compressPortraitFile } from "../portrait/compress";
import { resolvePortraitUrl } from "../portrait/fetch";
import { Overlay } from "./bits";

export function PortraitCard({
  character,
  onChange,
}: {
  character: Character;
  onChange: (character: Character) => void;
}) {
  const src = portraitSrc(character);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(character.portraitSourceUrl || src);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const savePortrait = (portraitUrl: string, portraitSourceUrl?: string) => {
    onChange({
      ...character,
      portraitUrl,
      imageUrl: portraitUrl.startsWith("data:") ? character.imageUrl : portraitUrl,
      portraitSourceUrl: portraitSourceUrl || undefined,
      updatedAt: now(),
    });
  };

  const lookup = async () => {
    setBusy(true);
    setStatus("Looking up that portrait…");
    const result = await resolvePortraitUrl(draft);
    setBusy(false);
    if (!result.ok) {
      setStatus(result.error);
      return;
    }
    savePortrait(result.imageUrl, result.sourceUrl === result.imageUrl ? undefined : result.sourceUrl);
    setStatus("Portrait saved.");
    setOpen(false);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setStatus("Compressing the image for offline storage…");
    try {
      const dataUrl = await compressPortraitFile(file);
      savePortrait(dataUrl);
      setStatus("Portrait saved on this device.");
      setOpen(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not use that image.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="portrait-frame" onClick={() => setOpen(true)} aria-label={src ? "Change portrait" : "Add portrait"}>
        {src ? <img src={src} alt="" /> : <span>Add portrait</span>}
      </button>
      {open ? (
        <Overlay
          title="Portrait"
          onClose={() => {
            setOpen(false);
            setStatus("");
          }}
        >
          <div className="stack">
            {src ? <img className="portrait-preview" src={src} alt="" /> : <p className="muted">No portrait yet.</p>}
            <label className="field">
              Wiki page or image URL
              <input
                type="text"
                value={draft}
                placeholder="https://your-wiki.miraheze.org/wiki/Hero_Name"
                onChange={(event) => setDraft(event.target.value)}
              />
            </label>
            <p className="small muted">
              Miraheze and Fandom pages are looked up when this device is online. Direct image links work too. A local file stays on this device.
            </p>
            <button type="button" className="primary" disabled={busy} onClick={() => void lookup()}>
              {busy ? "Working…" : "Use this URL"}
            </button>
            <label className="field">
              Upload a local image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={busy}
                onChange={(event) => void upload(event.target.files?.[0])}
              />
            </label>
            {src ? (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  onChange({
                    ...character,
                    portraitUrl: "",
                    portraitSourceUrl: undefined,
                    imageUrl: "",
                    updatedAt: now(),
                  });
                  setDraft("");
                  setStatus("Portrait removed.");
                }}
              >
                Remove
              </button>
            ) : null}
            {status ? <p className="small">{status}</p> : null}
          </div>
        </Overlay>
      ) : null}
    </>
  );
}
