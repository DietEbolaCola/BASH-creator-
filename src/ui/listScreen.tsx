import { useEffect, useState } from "react";
import { evaluateCharacter } from "../engine/evaluate";
import { createCharacter, now, slug, uid, type Character } from "../model/character";
import { rules } from "../rules/load";
import { sampleToCharacter } from "../model/sample";
import { canShareFiles, deliverFile, downloadFile, shareFile } from "../export/files";
import { partyBundleFilename, toPartyBundle } from "../import/bundle";
import { toCharacterFile } from "../import/pipeline";
import { deleteCharacter, listCharacters, saveCharacter } from "../storage/db";
import { useHouse } from "./houseContext";
import { Overlay, SettingsButton, ThemeButton } from "./bits";
import { go } from "./router";

export function ListScreen() {
  const { house } = useHouse();
  const [characters, setCharacters] = useState<Character[] | null>(null);
  const [active, setActive] = useState<Character | null>(null);
  const [renaming, setRenaming] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [exportStatus, setExportStatus] = useState("");
  const shareReady = canShareFiles();

  const refresh = async () => setCharacters(await listCharacters());
  useEffect(() => {
    void refresh();
  }, []);

  const create = async () => {
    const character = createCharacter(rules);
    await saveCharacter(character);
    go(`/c/${character.id}/edit/concept`);
  };

  const addSamples = async () => {
    const existing = new Set((characters ?? []).map((character) => character.name));
    for (const sample of rules.samples) {
      if (existing.has(sample.name)) continue;
      const character = sampleToCharacter(sample);
      character.id = uid();
      await saveCharacter(character);
    }
    await refresh();
  };

  const openExport = () => {
    const next: Record<string, boolean> = {};
    for (const character of characters ?? []) next[character.id] = true;
    setSelected(next);
    setExportStatus("");
    setExporting(true);
  };

  const chosen = (characters ?? []).filter((character) => selected[character.id]);

  const bundleBody = () => JSON.stringify(toPartyBundle(chosen, house), null, 2);

  const downloadBundle = async () => {
    if (chosen.length === 0) return;
    await downloadFile({
      filename: partyBundleFilename(),
      mime: "application/json",
      text: bundleBody(),
      copyText: false,
    });
    setExportStatus("Party Bundle downloaded.");
  };

  const shareBundle = async () => {
    if (chosen.length === 0) return;
    const body = bundleBody();
    const result = await shareFile({
      filename: partyBundleFilename(),
      title: "Party Bundle",
      mime: "application/json",
      text: body,
    });
    if (result === "shared") {
      setExportStatus("Share sheet opened.");
      return;
    }
    await downloadFile({
      filename: partyBundleFilename(),
      mime: "application/json",
      text: body,
      copyText: false,
    });
    setExportStatus(result === "cancelled" ? "Share cancelled. Party Bundle downloaded." : "Party Bundle downloaded.");
  };

  const exportOne = async (character: Character, mode: "auto" | "download" | "share") => {
    const body = JSON.stringify(toCharacterFile(character, house), null, 2);
    const filename = `${slug(character.name || "character")}.json`;
    if (mode === "download") {
      await downloadFile({ filename, mime: "application/json", text: body });
      return "downloaded" as const;
    }
    if (mode === "share") {
      const result = await shareFile({ filename, title: character.name || "Character", mime: "application/json", text: body });
      if (result === "shared") return "shared" as const;
      await downloadFile({ filename, mime: "application/json", text: body });
      return "downloaded" as const;
    }
    return deliverFile({
      filename,
      title: character.name || "Character",
      mime: "application/json",
      text: body,
    });
  };

  return (
    <div className="screen">
      <header className="topbar">
        <div className="brand">
          <span className="kicker">Offline</span>
          <h1>BASH Creator</h1>
        </div>
        <SettingsButton />
        <ThemeButton />
      </header>
      <main className="main stack">
        <p className="muted">A phone sheet for one table. Portrait wiki lookup is the only optional network call.</p>
        <button type="button" className="primary" onClick={() => go("/onboarding")}>
          New Player Wizard
        </button>
        <button type="button" className="ghost" onClick={() => void create()}>
          New character
        </button>
        <button type="button" className="ghost" onClick={() => go("/import")}>
          Import
        </button>
        {characters && characters.length > 0 ? (
          <button type="button" className="ghost" onClick={openExport}>
            Export Party Bundle
          </button>
        ) : null}
        {characters && characters.length === 0 ? (
          <div className="empty stack">
            <h2 style={{ fontFamily: "var(--display)" }}>No dossiers yet</h2>
            <p className="muted">Start a character, or drop in the three sample heroes to see a finished sheet.</p>
            <button type="button" className="ghost" onClick={() => void addSamples()}>
              Add sample heroes
            </button>
          </div>
        ) : null}
        {characters?.map((character) => {
          const evaluation = evaluateCharacter(character, rules, house);
          const label = evaluation.totals.setbacks > 0 ? `${evaluation.totals.setbacks} setbacks` : `${evaluation.totals.heroPoints} hero points`;
          return (
            <article key={character.id} className="card stack">
              <button type="button" className="choice" onClick={() => go(`/c/${character.id}/edit/concept`)}>
                <strong>{character.name.trim() || "Unnamed character"}</strong>
                <p className="small muted">{character.concept.trim() || "No concept"}</p>
                <p className="small">
                  {character.powerLevelName} · {evaluation.totals.total} built · {label}
                </p>
              </button>
              <div className="row">
                <button type="button" className="ghost grow" onClick={() => go(`/c/${character.id}/sheet`)}>
                  Sheet
                </button>
                <button
                  type="button"
                  className="ghost grow"
                  onClick={() => {
                    setActive(character);
                    setRenaming(character.name);
                    setConfirmDelete(false);
                  }}
                >
                  More
                </button>
              </div>
            </article>
          );
        })}
        {characters && characters.length > 0 ? (
          <button type="button" className="ghost" onClick={() => void addSamples()}>
            Add sample heroes
          </button>
        ) : null}
        <button type="button" className="text-btn" onClick={() => go("/contact")}>
          Contact Us
        </button>
      </main>
      {active ? (
        <Overlay
          title={active.name.trim() || "Character"}
          onClose={() => {
            setActive(null);
            setConfirmDelete(false);
          }}
        >
          <div className="stack">
            <label className="field">
              Rename
              <input type="text" value={renaming} onChange={(event) => setRenaming(event.target.value)} />
            </label>
            <button
              type="button"
              className="primary"
              onClick={() => {
                const next = { ...active, name: renaming, updatedAt: now() };
                void saveCharacter(next).then(refresh);
                setActive(null);
              }}
            >
              Save name
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                const copy = {
                  ...structuredClone(active),
                  id: uid(),
                  name: `Copy of ${active.name || "character"}`,
                  createdAt: now(),
                  updatedAt: now(),
                };
                void saveCharacter(copy).then(refresh);
                setActive(null);
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                void exportOne(active, "auto");
              }}
            >
              Export JSON
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                void exportOne(active, "download");
              }}
            >
              Download JSON
            </button>
            {shareReady ? (
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  void exportOne(active, "share");
                }}
              >
                Share JSON
              </button>
            ) : null}
            {confirmDelete ? (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  void deleteCharacter(active.id).then(refresh);
                  setActive(null);
                }}
              >
                Delete forever
              </button>
            ) : (
              <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </div>
        </Overlay>
      ) : null}
      {exporting ? (
        <Overlay
          title="Party Bundle"
          onClose={() => {
            setExporting(false);
            setExportStatus("");
          }}
        >
          <div className="stack">
            <p className="muted small">
              Save every selected character in one .json file. Other players can import that file on their phone with no
              network.
            </p>
            <div className="row">
              <button
                type="button"
                className="ghost grow"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  for (const character of characters ?? []) next[character.id] = true;
                  setSelected(next);
                }}
              >
                Select all
              </button>
              <button
                type="button"
                className="ghost grow"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  for (const character of characters ?? []) next[character.id] = false;
                  setSelected(next);
                }}
              >
                Select none
              </button>
            </div>
            {(characters ?? []).map((character) => (
              <label key={character.id} className="check-row card">
                <input
                  type="checkbox"
                  checked={selected[character.id] === true}
                  onChange={(event) => setSelected((current) => ({ ...current, [character.id]: event.target.checked }))}
                />
                <span>
                  <strong>{character.name.trim() || "Unnamed character"}</strong>
                  <span className="small muted"> {character.concept.trim() || "No concept"}</span>
                </span>
              </label>
            ))}
            <button type="button" className="primary" disabled={chosen.length === 0} onClick={() => void downloadBundle()}>
              Download Party Bundle
            </button>
            {shareReady ? (
              <button type="button" className="ghost" disabled={chosen.length === 0} onClick={() => void shareBundle()}>
                Share Party Bundle
              </button>
            ) : null}
            {exportStatus ? <p className="small">{exportStatus}</p> : null}
          </div>
        </Overlay>
      ) : null}
    </div>
  );
}
